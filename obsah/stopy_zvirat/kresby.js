/* ============================================================
   stopy_zvirat/kresby.js – vlastní vektorové kresby stop ve skutečné velikosti (bez DOM)

   Každá stopa se navrhuje v jednotkách „100 = délka stopy“, osa y míří dopředu (ke špičkám prstů),
   LEVÁ noha při pohledu shora na otisk: vnitřní prst (palec) je vpravo, vnější vlevo.
   Pak se roztáhne tak, aby měřená část (bez drápů a paspárků) přesně odpovídala délce × šířce v mm.

   STOPY_KRESBY.stopa(druh, noha, strana, volby) →
     { prvky: [{typ, body: [[x, y]…] v mm (y dolů), prst?}], mira: {x, y, w, h}, obal: {x, y, w, h} }
     typ: mozol · plocha (slabší otisk paty) · drap · sparek · patka · pasparek · blana · srst · prst (ptačí)
   ============================================================ */
(function () {
  'use strict';
  const PI = Math.PI, rad = u => u * PI / 180;

  /* ---------- tvary (vracejí uzavřený mnohoúhelník) ---------- */
  /** Hladká uzavřená křivka přes body (Catmull–Rom). */
  function hladce(B, m = 7) {
    const V = [], n = B.length;
    for (let i = 0; i < n; i++) {
      const a = B[(i + n - 1) % n], b = B[i], c = B[(i + 1) % n], d = B[(i + 2) % n];
      for (let j = 0; j < m; j++) {
        const t = j / m, t2 = t * t, t3 = t2 * t;
        V.push([0, 1].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3)));
      }
    }
    return V;
  }
  const otoc = (B, u, cx = 0, cy = 0) => { const s = Math.sin(rad(u)), c = Math.cos(rad(u)); return B.map(([x, y]) => [cx + (x - cx) * c + (y - cy) * s, cy - (x - cx) * s + (y - cy) * c]); };   // kladný úhel = doprava
  const zrcadlo = B => B.map(([x, y]) => [-x, y]);
  /** Ovál; spic > 0 = vpředu užší (vejčitý). */
  function oval(cx, cy, rx, ry, u = 0, spic = 0, m = 30) {
    const B = [];
    for (let i = 0; i < m; i++) { const t = 2 * PI * i / m, s = Math.sin(t), c = Math.cos(t); B.push([cx + rx * s * (1 - spic * c) / (1 + 0.12 * spic), cy + ry * c]); }
    return otoc(B, u, cx, cy);
  }
  /** Dráp: kapka se špičkou vpřed, (x, y) = pata drápu. */
  function drap(x, y, l, w, u = 0) {
    return otoc(hladce([[x, y + l], [x + w * 0.3, y + l * 0.62], [x + w * 0.5, y + l * 0.2], [x, y], [x - w * 0.5, y + l * 0.2], [x - w * 0.3, y + l * 0.62]], 4), u, x, y);
  }
  /** Pruh podél osy: osa(t) → [x, y], sirka(t) = celá šířka. */
  function pruh(osa, sirka, m = 34) {
    const L = [], P = [];
    for (let i = 0; i <= m; i++) {
      const t = i / m, a = osa(Math.max(0, t - 0.01)), b = osa(Math.min(1, t + 0.01)), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, p = osa(t), w = sirka(t) / 2;
      const nx = (b[1] - a[1]) / d, ny = -(b[0] - a[0]) / d;
      P.push([p[0] + nx * w, p[1] + ny * w]); L.push([p[0] - nx * w, p[1] - ny * w]);
    }
    return P.concat(L.reverse());
  }
  /** Osa z bodu pod úhlem (0 = vpřed, kladný doprava) s prohnutím. */
  const osaPrstu = (x, y, u, l, ohyb = 0) => t => { const a = rad(u + ohyb * (t - 0.5)); return [x + Math.sin(a) * l * t, y + Math.cos(a) * l * t]; };
  const zaobl = (t, z = 0.12) => Math.min(1, Math.sqrt(Math.max(0, Math.min(t, 1 - t) / z)));

  const P = (typ, body, prst) => prst ? { typ, body, prst } : { typ, body };

  /* ---------- kopytníci ---------- */
  /** o: hrot (0 tupý – 1 ostrý), mezera [vpředu, vzadu], vnitrni (prohnutí vnitřní hrany: + do spárku), pata (podíl patky), siroke (kde je největší šířka 0 vzadu – 1 vpředu), pas {y, dx, l, w, u} */
  function kopyto(o) {
    const h = o.hrot, [mp, mz] = o.mezera, w = 34, sy = 18 + 34 * o.siroke, v = o.vnitrni || 0;
    const kopytko = () => {   // pravý (vnitřní) spárek
      const spX = w * (0.52 - 0.40 * h), B = [
        [mp + spX * 0.55, 100], [mp + spX + w * 0.10 * (1 - h), 96 - 3 * h], [mp + w * (0.80 - 0.26 * h), 82],
        [w * 0.98, sy + 22], [w * 1.02, sy], [w * 0.92, 10], [w * 0.55, 0.5], [mz + w * 0.16, 3],
        [mz, 14], [mz + (mp - mz) * 0.35 + v * 0.8, 36], [mp + v, 64], [mp + 0.6, 88]];
      return hladce(B, 6);
    };
    const sp = kopytko(), pr = [P('sparek', zrcadlo(sp), 'IV'), P('sparek', o.mensi ? sp.map(([x, y]) => [x * o.mensi, 4 + (y - 4) * o.mensi]) : sp, 'III')];   // mensi = vnitřní spárek menší (koza)
    if (o.pata) {
      const yp = 100 * o.pata, zf = 0.86, B = hladce([[mz + 2.5, 8], [mz + 3, yp * 0.72], [w * 0.38, yp], [w * 0.78, yp * 0.82], [w * 0.90, yp * 0.42], [w * 0.72, 7], [w * 0.4, 4]], 6);
      const p = B.map(([x, y]) => [x * zf + 2.4, y]);
      pr.push(P('patka', zrcadlo(p), 'IV'), P('patka', p, 'III'));
    }
    if (o.pas) {
      const q = o.pas, B = otoc(hladce([[q.dx, q.y + q.l / 2], [q.dx + q.w * 0.5, q.y + q.l * 0.2], [q.dx + q.w * 0.42, q.y - q.l * 0.36], [q.dx, q.y - q.l / 2], [q.dx - q.w * 0.42, q.y - q.l * 0.2], [q.dx - q.w * 0.3, q.y + q.l * 0.28]], 6), q.u, q.dx, q.y);
      pr.push(P('pasparek', zrcadlo(B), 'V'), P('pasparek', B, 'II'));
    }
    return pr;
  }

  /** Kůň: jedno kopyto se zářezem vzadu, uvnitř klín střelky oddělený rýhami. */
  function kun() {
    const O = hladce([[0, 100], [24, 96], [42, 80], [50, 54], [47, 26], [37, 4], [27, 0], [17, 8], [0, 40], [-17, 8], [-27, 0], [-37, 4], [-47, 26], [-50, 54], [-42, 80], [-24, 96]], 6);
    return [P('sparek', O, 'III'), P('patka', hladce([[0, 60], [5, 44], [12, 22], [15, 7], [7, 5], [0, 14], [-7, 5], [-15, 7], [-12, 22], [-5, 44]], 6), 'střelka')];
  }

  /* ---------- tlapy s mozoly ---------- */
  /** prsty: [[název, x, y, rx, ry, úhel, spic, délka drápu, mezera k drápu, šířka drápu]] */
  function prstyMozoly(T) {
    const V = [];
    for (const [jm, x, y, rx, ry, u, sp, dl, dm, dw] of T) {
      V.push(P('mozol', oval(x, y, rx, ry, u, sp), jm));
      if (dl) { const a = rad(u), k = ry + dm; V.push(P('drap', drap(x + Math.sin(a) * k, y + Math.cos(a) * k, dl, dw || rx * 0.62, u * 0.75), jm)); }
    }
    return V;
  }
  const souměrně = B => B.concat(B.slice().reverse().filter(([x]) => Math.abs(x) > 0.01).map(([x, y]) => [-x, y]));   // pravá půlka shora dolů → celý obrys

  const PSI = {
    // střed prostředních prstů, vnějších prstů, mozol; liška a vlk: mezi prostředními a vnějšími prsty se vejde čára, pes: překrývají se
    liska: { s: [11.5, 82, 9.5, 17.5, 4], k: [30, 46, 9, 16.5, 13], d: [10, 3, 4.4], mozol: [[0, 29], [8, 27], [14, 18], [17.5, 7], [12, 0.5], [5, 3], [0, 4]] },
    vlk: { s: [13.5, 80.5, 11.5, 19, 5], k: [33, 44, 10.5, 17.5, 15], d: [11, 3, 5.6], mozol: [[0, 33], [9, 30], [17, 19], [25, 8], [19, 0.5], [9, 3.5], [0, 5]] },
    pes: { s: [14, 78, 12.5, 19.5, 5], k: [35, 53, 11.5, 18.5, 17], d: [8, 2.5, 5.4], mozol: [[0, 41], [11, 37], [20, 25], [29, 11], [22, 1], [10, 3], [0, 4]] },
    sakal: { s: [10.4, 80.5, 9.6, 18, 3], k: [31, 47, 9.4, 16.5, 13], d: [10, 3, 4.4], srust: 1, mozol: [[0, 31], [8, 29], [14.5, 19], [18.5, 7], [13, 0.5], [5, 3], [0, 4]] },
    psik: { s: [17, 82, 10.5, 16.5, 11], k: [42, 52, 10, 16, 33], d: [11, 3, 4.6], mozol: [[0, 40], [11, 37], [19, 25], [26, 12], [19, 1], [9, 3], [0, 4]] },
  };
  function psovita(typ, zadni) {
    const q = PSI[typ], z = zadni ? 0.92 : 1, [sx, sy, srx, sry, su] = q.s, [kx, ky, krx, kry, ku] = q.k, [dl, dm, dw] = q.d;
    return [P('mozol', hladce(souměrně(q.mozol.map(([x, y]) => [x * z, y * z])), 6), 'dlaň')].concat(q.srust ? [P('mozol', hladce([[-13 * z, 74], [-8 * z, 64.5], [0, 61.5], [8 * z, 64.5], [13 * z, 74], [5 * z, 72], [0, 70], [-5 * z, 72]], 6), 'srůst')] : [], prstyMozoly([   // srůst: bříška III. a IV. prstu spojená vzadu do podkovy
      ['V', -kx * z, ky, krx * z, kry, -ku, 0.12, dl * 0.9, dm, dw], ['IV', -sx * z, sy, srx * z * z, sry, -su, 0.14, dl, dm, dw],
      ['III', sx * z, sy, srx * z * z, sry, su, 0.14, dl, dm, dw], ['II', kx * z, ky, krx * z, kry, ku, 0.12, dl * 0.9, dm, dw]]));
  }
  function kockovita(typ, zadni) {
    const r = typ === 'rys', a = r ? 1 : 1.06, z = zadni ? 0.94 : 1;
    // levá noha: nejvíc vpředu je III. prst (na levé noze vpravo od osy) → nesouměrná stopa
    const M = r ? [[-13, 37.5], [-6, 38], [1, 36], [8, 38.6], [15, 37.5], [23, 26], [30.5, 13], [27, 2], [14, 1], [1, 5], [-13, 0], [-27, 1], [-31.5, 12], [-22, 26]]
      : [[-13, 40], [-6, 41], [1, 39.5], [8, 41.8], [15, 40], [23, 29], [31, 15], [27, 2], [14, 1.5], [1, 6], [-13, 0], [-27, 1], [-32, 14], [-22, 29]];
    return [P('mozol', hladce(M.map(([x, y]) => [x * z, y]), 6), 'dlaň')].concat(prstyMozoly([
      ['V', -39 * z, 47, 9.6 * a, 14.5, -20, 0.1], ['IV', -16.5 * z, 77, 10 * a, 15.5, -6, 0.1],
      ['III', 11.5 * z, 84, 10 * a, 16, 5, 0.1], ['II', 37 * z, 57, 9.6 * a, 14.8, 17, 0.1]]));
  }
  /** Kunovité: pět prstů v oblouku, palec (I) nejmenší a vzadu na vnitřní straně, podkovovitý mozol. */
  function kunovita(o, zadni) {
    const rx = o.rx || 7.5, ry = o.ry || 11, d = o.d || [9, 2.5, 4.2], V = [];
    if (o.srst) V.push(P('srst', hladce([[0, 103], [22, 97], [40, 74], [46, 44], [36, 16], [16, -1], [0, -3], [-16, -1], [-36, 16], [-46, 44], [-40, 74], [-22, 97]], 6)));
    const T = [['V', -38, 50, rx, ry, -30, 0.1, ...d], ['IV', -20, 76, rx, ry * 1.06, -13, 0.1, ...d], ['III', 2, 86, rx, ry * 1.08, 1, 0.1, ...d], ['II', 23, 75, rx, ry * 1.04, 15, 0.1, ...d], ['I', 38, 43, rx * 0.82, ry * 0.84, 34, 0.1, d[0] * 0.85, d[1], d[2] * 0.9]];
    const mz = zadni
      ? [[-2, 49], [10, 46], [21, 35], [27, 20], [22, 9], [13, 13], [6, 22], [-2, 24], [-10, 21], [-17, 11], [-26, 6], [-30, 17], [-24, 34], [-13, 46]]
      : [[-2, 50], [9, 47], [20, 37], [26, 23], [21, 13], [12, 17], [5, 26], [-2, 28], [-10, 24], [-17, 14], [-26, 11], [-29, 21], [-23, 36], [-12, 47]];
    V.push(P('mozol', hladce(mz, 6), 'dlaň'));
    V.push(zadni ? P('plocha', hladce([[-2, 18], [7, 14], [11, 6], [6, 0], [-4, 0], [-11, 5], [-9, 13]], 6), 'pata') : P('mozol', oval(-8, 5.5, 8, 5.5, 0), 'zápěstí'));
    return V.concat(prstyMozoly(T));
  }
  function vydra(zadni) {
    const V = [], T = [['V', -41, 55, 8.5, 11, -38, 0.18, 7, 2, 5], ['IV', -24, 81, 8.8, 12, -17, 0.18, 7, 2, 5], ['III', 1, 88, 8.8, 12, 0, 0.18, 7, 2, 5], ['II', 25, 78, 8.8, 12, 19, 0.18, 7, 2, 5], ['I', 39, 48, 7.8, 10, 42, 0.18, 6, 2, 4.6]];
    // plovací blána mezi prsty, okraj prohnutý dovnitř
    const S = T.map(([, x, y]) => [x, y]), B = [[-24, 24]];
    S.forEach((p, i) => { B.push(p); if (i < 4) { const q = S[i + 1]; B.push([(p[0] + q[0]) / 2 * 0.9, (p[1] + q[1]) / 2 * 0.9 + 1]); } }); B.push([26, 24]);
    V.push(P('blana', hladce(B, 5)));
    V.push(P('mozol', hladce(zadni ? [[-2, 55], [10, 52], [21, 41], [25, 27], [18, 14], [6, 9], [-6, 8], [-19, 13], [-26, 26], [-22, 42], [-13, 52]] : [[-2, 53], [10, 50], [22, 40], [27, 26], [19, 16], [7, 19], [-3, 17], [-13, 13], [-25, 16], [-28, 28], [-22, 42], [-13, 50]], 6), 'dlaň'));
    V.push(zadni ? P('plocha', hladce([[-6, 14], [10, 14], [14, 7], [8, 0], [-8, 0], [-15, 6]], 6), 'pata') : P('mozol', oval(-10, 5.5, 9, 5.5, 0), 'zápěstí'));
    return V.concat(prstyMozoly(T));
  }
  function jezevec(zadni) {
    const dl = zadni ? 10 : 17, dm = zadni ? 5 : 11, V = [];
    V.push(P('mozol', hladce([[-1, 56], [18, 54], [35, 45], [43, 30], [36, 15], [19, zadni ? 20 : 14], [0, zadni ? 23 : 17], [-19, zadni ? 19 : 13], [-37, 13], [-44, 28], [-36, 45], [-19, 54]], 6), 'dlaň'));
    V.push(P('plocha', hladce(zadni ? [[-20, 20], [0, 23], [20, 21], [25, 12], [17, 2], [0, -0.2], [-16, 2], [-25, 11]] : [[-22, 13], [-6, 14], [-2, 6], [-9, 0], [-21, 1], [-26, 7]], 6), 'pata'));
    return V.concat(prstyMozoly([['V', -37, 71, 8, 12, -9, 0.1, dl, dm, 4.6], ['IV', -18.5, 83, 8.4, 13.5, -4, 0.1, dl, dm, 4.6], ['III', 0.5, 86.5, 8.6, 13.5, 0, 0.1, dl, dm, 4.6], ['II', 19.5, 82, 8.4, 13.5, 4, 0.1, dl, dm, 4.6], ['I', 36.5, 67, 7.4, 11, 10, 0.1, dl * 0.9, dm, 4.2]]));
  }
  function medved(zadni) {
    if (!zadni) return [P('mozol', hladce([[0, 55], [20, 54], [38, 44], [46, 28], [40, 8], [22, 1], [0, 8], [-22, 3], [-41, 8], [-47, 28], [-39, 46], [-20, 55]], 6), 'dlaň')].concat(prstyMozoly([
      ['V', -41, 66, 9.6, 12.5, -20, 0.05, 11, 13, 5], ['IV', -22, 82, 9.8, 13, -9, 0.05, 12, 14, 5], ['III', -0.5, 87, 9.8, 13, 0, 0.05, 12, 14, 5], ['II', 20.5, 83, 9.4, 12.5, 8, 0.05, 12, 14, 5], ['I', 39.5, 68, 8, 10.5, 20, 0.05, 10, 12, 4.6]]));
    const V = [P('plocha', hladce([[-1, 73], [18, 71], [30, 62], [32, 48], [27, 30], [20, 13], [8, 1], [-5, 0], [-17, 7], [-25, 24], [-32, 45], [-34, 60], [-24, 70]], 6), 'pata'),
      P('mozol', hladce([[-1, 73], [18, 71], [30, 62], [31, 51], [20, 45], [4, 47], [-14, 43], [-30, 46], [-34, 58], [-25, 70]], 6), 'dlaň')];
    return V.concat(prstyMozoly([['V', -32.5, 78, 7, 7.8, -14, 0, 7, 5, 3.6], ['IV', -17, 87, 6.8, 8, -6, 0, 7.5, 5.5, 3.6], ['III', -1, 91, 6.6, 8, 0, 0, 7.5, 5.5, 3.6], ['II', 14, 89, 6.2, 7.6, 5, 0, 7.5, 5.5, 3.6], ['I', 27.5, 81, 5.4, 6.6, 12, 0, 6.5, 5, 3.2]]));
  }

  /* ---------- tlapky s dlouhými prsty (hlodavci, ježek, mýval) ---------- */
  /** prsty: [[název, x, y, úhel, délka, šířka, dráp]] ; hlavička prstu je širší, jako bříško */
  function dlouhePrsty(T, hlava = 1.25) {
    const V = [];
    for (const [jm, x, y, u, l, w, dl, ohyb] of T) {
      const osa = osaPrstu(x, y, u, l, ohyb || 0);
      V.push(P('mozol', pruh(osa, t => w * (0.82 + (hlava - 0.82) * Math.exp(-(((t - 0.86) / 0.13) ** 2)) - 0.12 * Math.exp(-(((t - 0.6) / 0.14) ** 2))) * zaobl(t, 0.1)), jm));
      if (dl) { const k = osa(1), a = osa(0.95), un = Math.atan2(k[0] - a[0], k[1] - a[1]) * 180 / PI; V.push(P('drap', drap(k[0] + Math.sin(rad(un)) * 1.2, k[1] + Math.cos(rad(un)) * 1.2, dl, w * 0.55, un), jm)); }
    }
    return V;
  }
  const mozolky = L => L.map(([x, y, rx, ry, u]) => P('mozol', oval(x, y, rx, ry, u || 0), 'dlaň'));
  const blanaMezi = (spicky, zaklad, hl = 0.8) => { const B = [zaklad[0]]; spicky.forEach((p, i) => { B.push(p); if (i < spicky.length - 1) { const q = spicky[i + 1], c = [(zaklad[0][0] + zaklad[1][0]) / 2, zaklad[0][1]]; B.push([c[0] + ((p[0] + q[0]) / 2 - c[0]) * hl, c[1] + ((p[1] + q[1]) / 2 - c[1]) * hl]); } }); B.push(zaklad[1]); return P('blana', hladce(B, 5)); };

  /** Krtek: z přední tlapy hlavně pět velkých drápů v oblouku (počítají se do míry), dlaň jen slabě. */
  function krtekPredni() {
    const T = [['V', -33, 30, -40, 24, 8], ['IV', -20, 52, -20, 36, 10], ['III', -1, 60, -1, 40, 10.5], ['II', 18, 53, 18, 35, 10], ['I', 32, 34, 40, 22, 7.5]], V = [P('plocha', hladce([[-26, 40], [0, 50], [26, 41], [31, 22], [18, 3], [0, 0], [-18, 3], [-31, 21]], 6), 'dlaň')];
    for (const [jm, x, y, u, l, w] of T) { const q = P('drap', drap(x, y, l, w, u), jm); q.merit = true; V.push(q); }
    return V;
  }

  const RUKA = {
    krtek_p: krtekPredni,
    krtek_z: () => [P('plocha', hladce([[-13, 46], [0, 51], [12, 46], [13, 30], [9, 10], [2, 0], [-5, 1], [-11, 12], [-14, 30]], 6), 'pata'), ...mozolky([[-6, 38, 5, 6], [6, 38, 5, 6]]),
      ...dlouhePrsty([['V', -12, 42, -34, 36, 7, 9], ['IV', -6, 50, -13, 48, 7.4, 10], ['III', 0, 52, 0, 48, 7.4, 10], ['II', 6, 50, 13, 46, 7.4, 10], ['I', 12, 41, 36, 33, 7, 9]], 1.1)],
    myval_p: () => [P('mozol', hladce([[-2, 47], [13, 45], [24, 36], [27, 21], [20, 6], [4, 0], [-14, 2], [-26, 13], [-28, 30], [-17, 44]], 6), 'dlaň'),
      ...dlouhePrsty([['V', -22, 30, -47, 47, 10, 7], ['IV', -13, 40, -20, 55, 10.5, 7], ['III', -1, 43, 0, 57, 10.5, 7], ['II', 12, 40, 20, 54, 10.5, 7], ['I', 21, 28, 50, 43, 9.5, 6]], 1.15)],
    myval_z: () => [P('plocha', hladce([[-16, 40], [0, 43], [17, 39], [20, 24], [13, 5], [3, 0], [-8, 3], [-17, 20]], 6), 'pata'), P('mozol', hladce([[-2, 60], [13, 57], [23, 46], [22, 34], [8, 33], [-6, 31], [-21, 32], [-25, 44], [-16, 56]], 6), 'dlaň'),
      ...dlouhePrsty([['V', -19, 44, -34, 40, 8.4, 6], ['IV', -11, 54, -14, 44, 8.8, 6], ['III', -1, 56, 0, 44, 8.8, 6], ['II', 10, 54, 14, 42, 8.8, 6], ['I', 18, 41, 36, 35, 8, 5.5]], 1.15)],
    bobr_p: () => [P('plocha', hladce([[-18, 44], [0, 48], [18, 42], [23, 24], [14, 5], [0, 0], [-15, 5], [-24, 24]], 6), 'dlaň'), ...mozolky([[-9, 14, 8, 10, 12], [9, 16, 7.5, 9, -10], [0, 35, 11, 7]]),
      ...dlouhePrsty([['V', -19, 34, -38, 42, 10, 9], ['IV', -10, 42, -15, 52, 10.5, 10], ['III', 1, 45, 2, 55, 10.5, 10], ['II', 12, 40, 19, 48, 10.5, 10], ['I', 20, 27, 48, 27, 9, 6]], 1.2)],
    bobr_z: () => { const T = [['V', -20, 36, -34, 63, 10, 6], ['IV', -12, 42, -17, 60, 10.5, 6], ['III', 0, 44, -1, 56, 10.5, 6], ['II', 11, 41, 15, 51, 10, 6], ['I', 18, 33, 33, 42, 9, 5]];
      return [blanaMezi(T.map(([, x, y, u, l]) => [x + Math.sin(rad(u)) * l * 0.93, y + Math.cos(rad(u)) * l * 0.93]), [[-18, 14], [15, 14]], 0.97), P('plocha', hladce([[-19, 44], [0, 48], [17, 43], [22, 27], [16, 8], [4, 0], [-8, 1], [-19, 12], [-24, 30]], 6), 'pata'), ...mozolky([[-6, 20, 11, 15, 10], [8, 32, 9, 9]]), ...dlouhePrsty(T, 1.35)]; },
    nutrie_p: () => [P('plocha', hladce([[-17, 42], [0, 46], [17, 41], [20, 24], [13, 5], [0, 0], [-14, 5], [-21, 24]], 6), 'dlaň'), ...mozolky([[-8, 13, 7.5, 10, 8], [8, 14, 7, 9, -8], [0, 33, 11, 7]]),
      ...dlouhePrsty([['V', -16, 33, -30, 46, 9.5, 9], ['IV', -8, 41, -11, 56, 10, 10], ['III', 2, 42, 5, 57, 10, 10], ['II', 11, 38, 22, 49, 9.5, 9], ['I', 17, 24, 52, 16, 7, 3]], 1.2)],
    nutrie_z: () => { const T = [['V', -13, 38, -36, 50, 7.4, 5], ['IV', -9, 47, -19, 54, 7.8, 5], ['III', -1, 50, -3, 50, 7.8, 5], ['II', 8, 47, 13, 44, 7.6, 5], ['I', 13, 38, 34, 33, 7, 4.5]], s = T.map(([, x, y, u, l]) => [x + Math.sin(rad(u)) * l * 0.88, y + Math.cos(rad(u)) * l * 0.88]);
      return [blanaMezi(s.slice(1), [[-13, 30], [14, 30]], 0.84), P('plocha', hladce([[-14, 47], [-1, 54], [13, 47], [16, 32], [11, 14], [3, 0], [-5, 1], [-13, 16], [-17, 33]], 6), 'pata'), ...mozolky([[-3, 40, 9, 8], [1, 22, 6.5, 9]]), ...dlouhePrsty(T, 1.35)]; },   // blána u nutrie nespojuje V. (vnější) prst
    ondatra_p: () => [P('plocha', hladce([[-14, 40], [0, 44], [14, 39], [16, 22], [9, 4], [0, 0], [-10, 4], [-17, 22]], 6), 'dlaň'), ...mozolky([[-6, 13, 5.5, 8], [6, 14, 5.5, 8], [0, 32, 8, 6]]),
      ...dlouhePrsty([['V', -13, 31, -43, 44, 7.5, 9], ['IV', -6, 40, -14, 58, 8, 10], ['III', 5, 40, 12, 57, 8, 10], ['II', 12, 31, 42, 43, 7.5, 9]], 1.15)],
    ondatra_z: () => [P('plocha', hladce([[-13, 48], [0, 54], [12, 48], [13, 34], [8, 15], [2, 0], [-4, 1], [-11, 17], [-15, 34]], 6), 'pata'), ...mozolky([[-6, 40, 5, 6], [5, 42, 5, 6], [0, 24, 4.5, 8]]),
      ...dlouhePrsty([['V', -11, 40, -24, 46, 6, 6], ['IV', -6, 49, -9, 51, 6.4, 6], ['III', 0, 51, 0, 49, 6.4, 6], ['II', 7, 48, 11, 46, 6.2, 6], ['I', 11, 38, 27, 33, 5.6, 5]], 1.1)],
    veverka_p: () => [P('mozol', hladce([[-13, 41], [-4, 45], [5, 45], [14, 40], [15, 29], [6, 26], [-6, 26], [-15, 30]], 6), 'dlaň'), ...mozolky([[-9, 11, 7, 11, 8], [9, 11, 7, 11, -8]]),
      ...dlouhePrsty([['V', -13, 36, -30, 42, 7.6, 9], ['IV', -6, 43, -8, 56, 8, 10], ['III', 6, 43, 7, 57, 8, 10], ['II', 13, 36, 29, 42, 7.6, 9]], 1.3)],
    veverka_z: () => [P('plocha', hladce([[-13, 50], [0, 55], [13, 50], [14, 35], [9, 14], [2, 0], [-4, 1], [-11, 16], [-15, 35]], 6), 'pata'), ...mozolky([[-9, 40, 4.6, 6], [-3, 48, 4.6, 5.5], [5, 47, 4.6, 5.5], [10, 38, 4.4, 6]]),
      ...dlouhePrsty([['V', -12, 45, -28, 37, 6.4, 7], ['IV', -6, 53, -7, 45, 6.8, 7], ['III', 0, 55, 0, 45, 6.8, 7], ['II', 6, 53, 7, 44, 6.8, 7], ['I', 12, 44, 28, 32, 6.2, 6.5]], 1.25)],
    mys_p: () => [...mozolky([[-9, 11, 6.5, 8, 8], [9, 11, 6.5, 8, -8], [-13, 32, 5.5, 6], [0, 38, 6, 6], [13, 32, 5.5, 6]]),
      ...dlouhePrsty([['V', -14, 34, -58, 40, 6.8, 6], ['IV', -5, 41, -16, 56, 7, 7], ['III', 6, 41, 17, 57, 7, 7], ['II', 14, 34, 58, 40, 6.8, 6]], 1.25)],
    mys_z: () => [P('plocha', hladce([[-11, 48], [0, 53], [11, 48], [11, 33], [6, 13], [1, 0], [-4, 1], [-9, 15], [-13, 34]], 6), 'pata'), ...mozolky([[-9, 40, 4, 4.6], [-3, 49, 4, 4.6], [5, 48, 4, 4.6], [9, 38, 3.8, 4.6], [-4, 24, 3.4, 5], [4, 22, 3.4, 5]]),
      ...dlouhePrsty([['V', -11, 42, -50, 34, 5.4, 5], ['IV', -5, 52, -13, 46, 5.6, 6], ['III', 0, 54, 0, 46, 5.6, 6], ['II', 6, 52, 13, 45, 5.6, 6], ['I', 10, 41, 50, 27, 5.2, 5]], 1.2)],
    hrabos_p: () => [...mozolky([[-9, 11, 6.5, 8, 8], [9, 11, 6.5, 8, -8], [-13, 32, 5.5, 6], [0, 38, 6, 6], [13, 32, 5.5, 6]]),
      ...dlouhePrsty([['V', -14, 34, -48, 40, 7.4, 6], ['IV', -5, 41, -13, 57, 7.6, 7], ['III', 6, 41, 14, 58, 7.6, 7], ['II', 14, 34, 48, 40, 7.4, 6]], 1.25)],
    hrabos_z: () => [P('plocha', hladce([[-14, 47], [0, 52], [14, 47], [14, 31], [8, 11], [1, 0], [-5, 1], [-12, 13], [-16, 32]], 6), 'pata'), ...mozolky([[-10, 39, 4.4, 5], [-3, 48, 4.4, 5], [6, 47, 4.4, 5], [11, 37, 4.2, 5], [0, 25, 4, 5]]),
      ...dlouhePrsty([['V', -13, 41, -42, 37, 6.4, 5], ['IV', -6, 51, -12, 47, 6.6, 6], ['III', 1, 53, 1, 47, 6.6, 6], ['II', 8, 50, 14, 45, 6.6, 6], ['I', 12, 40, 44, 28, 6, 5]], 1.2)],
    krecek_p: () => [P('mozol', hladce([[-14, 38], [0, 43], [14, 38], [14, 28], [0, 25], [-14, 28]], 6), 'dlaň'), ...mozolky([[-8, 11, 7.5, 10, 8], [9, 11, 7.5, 10, -8]]),
      ...dlouhePrsty([['V', -14, 33, -36, 42, 8, 8], ['IV', -6, 40, -11, 58, 8.4, 9], ['III', 6, 40, 11, 58, 8.4, 9], ['II', 14, 33, 36, 42, 8, 8]], 1.25)],
    krecek_z: () => [P('plocha', hladce([[-15, 48], [0, 53], [15, 48], [15, 33], [9, 12], [2, 0], [-5, 1], [-13, 14], [-17, 33]], 6), 'pata'), ...mozolky([[-10, 41, 4.8, 5.6], [-3, 49, 4.8, 5.4], [6, 48, 4.8, 5.4], [11, 38, 4.6, 5.6], [0, 24, 4.4, 6]]),
      ...dlouhePrsty([['V', -14, 43, -33, 38, 7, 6], ['IV', -7, 51, -9, 47, 7.2, 7], ['III', 1, 53, 0, 47, 7.2, 7], ['II', 8, 51, 10, 45, 7.2, 7], ['I', 13, 41, 34, 30, 6.6, 6]], 1.2)],
    jezek_p: () => [P('mozol', hladce([[-14, 47], [0, 52], [14, 47], [18, 34], [9, 27], [-9, 27], [-18, 34]], 6), 'dlaň'), ...mozolky([[-9, 11, 7.5, 10.5, 10], [8, 9, 6.5, 8.5, -8]]),
      ...dlouhePrsty([['V', -17, 40, -46, 36, 9.6, 9], ['IV', -8, 48, -17, 48, 10, 10], ['III', 1, 50, 0, 50, 10, 10], ['II', 10, 47, 18, 46, 10, 10], ['I', 18, 36, 56, 28, 8.8, 7]], 1.2)],
    jezek_z: () => [P('plocha', hladce([[-13, 44], [0, 47], [13, 43], [14, 27], [8, 7], [0, 0], [-8, 5], [-14, 22]], 6), 'pata'), P('mozol', hladce([[-13, 53], [0, 58], [13, 52], [15, 42], [4, 37], [-8, 37], [-16, 43]], 6), 'dlaň'),
      ...dlouhePrsty([['V', -14, 46, -31, 36, 8, 9], ['IV', -7, 54, -11, 44, 8.4, 10], ['III', 0, 56, 0, 44, 8.4, 10], ['II', 8, 53, 11, 43, 8.4, 10], ['I', 13, 42, 40, 22, 7.2, 6]], 1.15)],
  };

  /* ---------- zajíc a králík: chlupaté chodidlo bez dlaňového mozolu ---------- */
  function zajic(zadni, kralik) {
    const z = zadni, V = [];
    const obr = z ? [[2, 100], [15, 94], [23, 80], [22, 62], [18, 42], [17, 20], [9, 2], [-2, 0], [-13, 5], [-18, 24], [-20, 46], [-24, 64], [-23, 82], [-12, 95]]
      : [[2, 101], [19, 93], [30, 74], [31, 50], [25, 22], [12, 3], [0, 0], [-14, 4], [-26, 24], [-31, 50], [-29, 74], [-17, 94]];
    V.push(P('srst', hladce(obr, 6)));
    // u levé nohy je nejdelší III. prst (blíž k vnitřní straně)
    const T = z ? [['V', -15.5, 73, 4.2, 7.5, -10], ['IV', -7, 85, 4.4, 8.5, -4], ['III', 3, 89, 4.4, 8.8, 1], ['II', 13, 79, 4.2, 7.8, 9]]
      : [['V', -20, 57, 5.6, 11, -13], ['IV', -8.5, 76, 6, 12.5, -5], ['III', 5, 82, 6, 12.8, 2], ['II', 18, 66, 5.6, 11.5, 12]];
    const dl = z ? 7 : 10;
    for (const [jm, x, y, rx, ry, u] of T) { V.push(P('mozol', oval(x, y - (z ? 4 : 6), rx, ry, u, 0.38), jm)); const a = rad(u), k = ry - (z ? 3.2 : 4.8); V.push(P('drap', drap(x + Math.sin(a) * k, y + Math.cos(a) * k, dl, kralik ? 3.2 : 3.8, u), jm)); }
    if (z) V.push(P('plocha', hladce([[0, 58], [10, 50], [9, 28], [6, 12], [-2, 8], [-9, 14], [-11, 32], [-10, 50]], 6), 'pata'));
    return V;
  }

  /* ---------- ptáci ---------- */
  /** o: prsty [[název, úhel, délka, šířka u kořene, ohyb]], zadni [úhel, délka, šířka, odsazení, styl], blana, laloky, clanky (zřetelnost článků), dlan (poloměr) */
  function ptak(o) {
    const V = [], cl = o.clanky == null ? 0.16 : o.clanky, POCET = { II: 2, III: 3, IV: 4, I: 1 }, konce = [];
    const osy = o.prsty.map(([jm, u, l, w, oh]) => ({ jm, l, w, osa: osaPrstu(0, 0, u, l, oh || 0) }));
    if (o.blana) {
      const B = [[-4, -1]]; const k = osy.slice().sort((a, b) => a.osa(1)[0] - b.osa(1)[0]);
      k.forEach((p, i) => { B.push(p.osa(0.55), p.osa(0.97)); if (i < k.length - 1) { const a = p.osa(0.97), b = k[i + 1].osa(0.97); B.push([(a[0] + b[0]) / 2 * o.blana, (a[1] + b[1]) / 2 * o.blana]); } }); B[B.length] = [4, -1];
      // obrys jde vnějšími prsty; prostřední body „0.55“ vnitřních prstů by dělaly smyčky
      const C = [[-4, -1], k[0].osa(0.5), k[0].osa(0.97)]; for (let i = 0; i < k.length - 1; i++) { const a = k[i].osa(0.97), b = k[i + 1].osa(0.97); C.push([(a[0] + b[0]) / 2 * o.blana, (a[1] + b[1]) / 2 * o.blana], b); } C.push(k[k.length - 1].osa(0.5), [4, -1]);
      V.push(P('blana', mezikruh(C)));
    }
    for (const { jm, l, w, osa } of osy) {
      const m = POCET[jm] + 0.0, del = 1;
      if (o.laloky) V.push(P('blana', pruh(osa, t => w * (0.8 + o.laloky * Math.abs(Math.sin(PI * m * Math.min(1, t * 1.02))) * (1 - 0.35 * t)) * zaobl(t, 0.06), 60), jm));
      V.push(P('prst', pruh(t => osa(t * del), t => w * (1 - 0.42 * t) * (1 - cl + 2 * cl * Math.abs(Math.sin(PI * m * t))) * zaobl(t, 0.05), 46), jm));
      const k = osa(1), a = osa(0.94), un = Math.atan2(k[0] - a[0], k[1] - a[1]) * 180 / PI, dl = o.drap || 9;
      V.push(P('drap', drap(k[0] + Math.sin(rad(un)) * 0.8, k[1] + Math.cos(rad(un)) * 0.8, dl * (jm === 'III' ? 1 : 0.85), w * 0.5, un), jm)); konce.push(k);
    }
    if (o.dlan) V.push(P('prst', oval(0, 0.5, o.dlan, o.dlan * 0.95), 'střed'));
    if (o.zadni) {
      const [u, l, w, od, styl] = o.zadni, a = rad(u), x = Math.sin(a) * od, y = Math.cos(a) * od;
      if (styl === 'tecka') V.push(P('prst', oval(x, y, w * 0.6, l / 2, u, 0.2), 'I'));
      else { const osa = osaPrstu(x, y, u, l, 0); V.push(P('prst', pruh(osa, t => w * (1 - 0.4 * t) * (1 - cl + 2 * cl * Math.abs(Math.sin(PI * 1.5 * t + 0.4))) * zaobl(t, 0.07), 30), 'I')); const k = osa(1); V.push(P('drap', drap(k[0], k[1], (o.drapZ || o.drap || 9), w * 0.5, u), 'I')); }
    }
    return V;
  }
  /** Obrys blány: rovně podél prstů, mezi špičkami prohnutý (kvadratická křivka). C = [kořen, prst, špička, střed, špička, …, prst, kořen] */
  function mezikruh(C) {
    const V = [C[0], C[1], C[2]];
    for (let i = 2; i < C.length - 3; i += 2) { const a = C[i], m = C[i + 1], b = C[i + 2], r = [2 * m[0] - (a[0] + b[0]) / 2, 2 * m[1] - (a[1] + b[1]) / 2]; for (let j = 1; j <= 10; j++) { const t = j / 10, u = 1 - t; V.push([u * u * a[0] + 2 * u * t * r[0] + t * t * b[0], u * u * a[1] + 2 * u * t * r[1] + t * t * b[1]]); } }
    V.push(C[C.length - 2], C[C.length - 1]); return V;
  }
  // levá noha: II. prst (vnitřní, kratší) vpravo, IV. (vnější, delší) vlevo
  const PTACI = {
    // výr: II. a III. prst dopředu, IV. (vratiprst) a slabý I. dozadu; okraj rozmazaný opeřením
    vyr: () => { const L = ptak({ prsty: [['III', -9, 60, 15, 2], ['II', 13, 55, 15, -2], ['IV', -140, 48, 13.5, 4]], dlan: 11, drap: 11, zadni: [138, 30, 9.5, 4], drapZ: 8, clanky: 0.2 }); const s = 1.75, F = [[0, 0, -9, 62, 15], [0, 0, 13, 57, 15], [0, 0, -140, 50, 13.5], [0, 0, 138, 33, 10]].map(([x, y, u, l, w]) => P('srst', pruh(osaPrstu(x, y, u, l), q => w * s * (1 - 0.3 * q) * zaobl(q, 0.16)))); return F.concat(L); },
    bazant: () => ptak({ prsty: [['IV', -62, 56, 9.5, 6], ['III', 0, 78, 10.5], ['II', 58, 50, 9.5, -6]], dlan: 7, zadni: [168, 9, 6, 13, 'tecka'], drap: 10, clanky: 0.2 }),
    koroptev: () => ptak({ prsty: [['IV', -46, 62, 7, 10], ['III', 0, 84, 7.4], ['II', 44, 56, 7, -10]], dlan: 5, drap: 9, clanky: 0.12, zadni: [172, 6, 4.4, 10, 'tecka'] }),
    jerabek: () => ptak({ prsty: [['IV', -46, 60, 8.6, 8], ['III', 0, 78, 9.2], ['II', 45, 54, 8.6, -8]], dlan: 6.5, drap: 8, zadni: [158, 13, 6.4, 7], drapZ: 5 }),
    tetrivek: () => ptak({ prsty: [['IV', -62, 60, 10, 4], ['III', 0, 80, 11], ['II', 60, 54, 10, -4]], dlan: 8, drap: 9, zadni: [170, 8, 7, 13, 'tecka'] }),
    tetrev: () => ptak({ prsty: [['IV', -42, 62, 11, 8], ['III', 2, 76, 12.5], ['II', 40, 55, 11, -8]], dlan: 9, drap: 9, zadni: [160, 16, 8, 9], drapZ: 5, clanky: 0.18 }),
    volavka: () => ptak({ prsty: [['IV', -52, 46, 4.6, 6], ['III', -2, 52, 5], ['II', 40, 43, 4.6, -4]], dlan: 4, drap: 6.5, zadni: [174, 32, 4.6, 2], drapZ: 7, clanky: 0.2 }),
    cap: () => ptak({ prsty: [['IV', -52, 74, 10, 8], ['III', 0, 84, 10.5], ['II', 50, 68, 10, -8]], dlan: 7.5, drap: 4.5, zadni: [160, 7, 6, 11, 'tecka'], clanky: 0.22 }),
    kachna: () => ptak({ prsty: [['IV', -36, 80, 5.4, 18], ['III', 0, 88, 5.8], ['II', 36, 71, 5.4, -14]], dlan: 4.5, drap: 6, blana: 0.88, zadni: [150, 7, 4.6, 9, 'tecka'], clanky: 0.12 }),
    husa: () => ptak({ prsty: [['IV', -38, 82, 8, 16], ['III', 0, 89, 8.6], ['II', 38, 70, 8, -14]], dlan: 6.5, drap: 5, blana: 0.86, clanky: 0.12 }),
    racek: () => ptak({ prsty: [['IV', -37, 80, 6.4, 8], ['III', 0, 88, 6.8], ['II', 36, 74, 6.4, -6]], dlan: 6.5, drap: 4, blana: 0.88, clanky: 0.1 }),
    labut: () => ptak({ prsty: [['IV', -37, 88, 7.4, 16], ['III', 0, 92, 7.8], ['II', 38, 78, 7.4, -14]], dlan: 6, drap: 5, blana: 0.9, clanky: 0.12 }),
    lyska: () => ptak({ prsty: [['IV', -38, 64, 4.4, 6], ['III', 0, 76, 4.8], ['II', 36, 58, 4.4, -6]], dlan: 4, drap: 7, laloky: 2.6, zadni: [168, 15, 3.6, 3], drapZ: 4, clanky: 0.08 }),
    holub: () => ptak({ prsty: [['IV', -52, 44, 8.6, 4], ['III', 5, 58, 9, 6], ['II', 47, 41, 8.6, -4]], dlan: 6, drap: 6, zadni: [166, 27, 8, 4], drapZ: 5, clanky: 0.24 }),
    vrana: () => ptak({ prsty: [['IV', -26, 50, 6.8, 4], ['III', 0, 58, 7], ['II', 22, 46, 6.8, -4]], dlan: 4.6, drap: 8, zadni: [178, 30, 6.6, 2], drapZ: 9, clanky: 0.26 }),
    krkavec: () => ptak({ prsty: [['IV', -29, 50, 7.4, 4], ['III', 0, 58, 7.8], ['II', 26, 46, 7.4, -4]], dlan: 5.4, drap: 8, zadni: [178, 29, 7.6, 3], drapZ: 9, clanky: 0.27 }),
    straka: () => ptak({ prsty: [['IV', -24, 50, 5.4, 4], ['III', 0, 58, 5.6], ['II', 21, 46, 5.4, -4]], dlan: 3.8, drap: 8, zadni: [178, 31, 5.4, 2], drapZ: 9, clanky: 0.24 }),
    sluka: () => ptak({ prsty: [['IV', -66, 60, 5.4, 4], ['III', 0, 78, 5.8], ['II', 62, 50, 5.4, -4]], dlan: 4, drap: 5, zadni: [168, 10, 4.4, 6], drapZ: 2.5, clanky: 0.08 }),
    cejka: () => ptak({ prsty: [['IV', -58, 60, 7, 10], ['III', 0, 84, 7.4], ['II', 56, 54, 7, -10]], dlan: 6, drap: 5, clanky: 0.16 }),
  };

  /* ---------- druh → kresba ---------- */
  const KOPYTA = {
    skot: { hrot: 0.18, mezera: [4, 2.2], pata: 0, siroke: 0.46, vnitrni: -1, pas: { y: -19, dx: 24, l: 14, w: 12, u: 14 } },
    ovce: { hrot: 0.42, mezera: [2.8, 2.6], pata: 0, siroke: 0.4, vnitrni: 0.8, pas: { y: -18, dx: 20, l: 12, w: 9, u: 16 } },
    koza: { hrot: 0.14, mezera: [9, 1.4], pata: 0, siroke: 0.42, vnitrni: -1.6, mensi: 0.88, pas: { y: -18, dx: 21, l: 12, w: 9, u: 16 } },
    jelen: { hrot: 0.28, mezera: [1.6, 1.6], pata: 0.34, siroke: 0.45, vnitrni: 1.2, pas: { y: -17, dx: 24, l: 15, w: 11, u: 24 } },
    sika: { hrot: 0.5, mezera: [1.8, 1.6], pata: 0.3, siroke: 0.4, vnitrni: 2, slaba: true, pas: { y: -17, dx: 22, l: 14, w: 10, u: 22 } },
    danek: { hrot: 0.78, mezera: [1.8, 1.6], pata: 0.5, siroke: 0.32, vnitrni: 2.4, pas: { y: -18, dx: 21, l: 14, w: 9, u: 20 } },
    srnec: { hrot: 0.95, mezera: [2, 3], pata: 0.24, siroke: 0.34, vnitrni: 4, slaba: true, pas: { y: -19, dx: 20, l: 14, w: 9, u: 18 } },
    muflon: { hrot: 0.32, mezera: [7, 1.8], pata: 0, siroke: 0.34, vnitrni: -2, pas: { y: -20, dx: 20, l: 13, w: 10, u: 20 } },
    kamzik: { hrot: 0.34, mezera: [6.4, 5], pata: 0, siroke: 0.42, vnitrni: 3.4, pas: { y: -20, dx: 23, l: 14, w: 10, u: 18 } },
    prase: { hrot: 0.2, mezera: [3.6, 2.4], pata: 0.38, siroke: 0.42, vnitrni: 2, pas: { y: -21, dx: 46, l: 27, w: 13, u: 46 } },
    los: { hrot: 0.8, mezera: [3, 2.2], pata: 0.3, siroke: 0.34, vnitrni: 3, pas: { y: -25, dx: 30, l: 21, w: 14, u: 22 } },
  };
  const TVAR = {
    ...Object.fromEntries(Object.keys(KOPYTA).map(k => [k, () => kopyto(KOPYTA[k])])),
    vlk: z => psovita('vlk', z), pes: z => psovita('pes', z), liska: z => psovita('liska', z), psik: z => psovita('psik', z), sakal: z => psovita('sakal', z), kun, krtek: z => z ? RUKA.krtek_z() : RUKA.krtek_p(),
    rys: z => kockovita('rys', z), kocka_domaci: z => kockovita('kocka', z), kocka_divoka: z => kockovita('kocka', z),
    medved, jezevec, vydra,
    kuna_lesni: z => kunovita({ srst: true, rx: 6.4, ry: 9.6 }, z), kuna_skalni: z => kunovita({}, z), tchor: z => kunovita({ rx: 7.2, ry: 10.5, d: [11, 3, 4] }, z), norek: z => kunovita({ rx: 7, ry: 11.5, d: [9, 1, 4.2] }, z),
    hranostaj: z => kunovita({ rx: 7, ry: 10, d: [8, 2.5, 3.8] }, z), kolcava: z => kunovita({ rx: 6.8, ry: 10, d: [8, 2.5, 3.6] }, z),
    zajic: z => zajic(z), kralik: z => zajic(z, true),
    myval: z => z ? RUKA.myval_z() : RUKA.myval_p(), bobr: z => z ? RUKA.bobr_z() : RUKA.bobr_p(), nutrie: z => z ? RUKA.nutrie_z() : RUKA.nutrie_p(), ondatra: z => z ? RUKA.ondatra_z() : RUKA.ondatra_p(),
    veverka: z => z ? RUKA.veverka_z() : RUKA.veverka_p(), potkan: z => z ? RUKA.mys_z() : RUKA.mys_p(), mysice: z => z ? RUKA.mys_z() : RUKA.mys_p(), hrabos: z => z ? RUKA.hrabos_z() : RUKA.hrabos_p(), krecek: z => z ? RUKA.krecek_z() : RUKA.krecek_p(), jezek: z => z ? RUKA.jezek_z() : RUKA.jezek_p(),
    ...PTACI,
  };
  const obal = L => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const p of L) for (const [x, y] of p.body) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return { x: a, y: b, w: c - a, h: d - b }; };

  /** Co se počítá do délky a šířky: savci bez drápů (a paspárků), ptáci s drápy, zajíc celé chlupaté chodidlo. */
  const merene = (p, ptaci) => p.typ !== 'pasparek' && p.typ !== 'blana' && (ptaci || p.typ !== 'drap' || p.merit) && (p.typ !== 'srst' || p.merit);

  /** @param druh záznam z druhy.js (id, skupina, kresba.p / kresba.z = [délka, šířka] v cm) */
  function stopa(druh, noha = 'p', strana = 'L', o = {}) {
    const f = TVAR[druh.id], ptaci = druh.skupina === 'ptaci', roz = druh.kresba[noha] || druh.kresba.p, dl = (o.delka || roz[0]) * 10, si = (o.sirka || (o.delka ? o.delka * roz[1] / roz[0] : roz[1])) * 10;
    let L = f(noha === 'z').map(p => Object.assign({}, p));
    if (druh.skupina === 'zajici') for (const p of L) if (p.typ === 'srst') p.merit = true;
    if (o.pasparky === false) L = L.filter(p => p.typ !== 'pasparek');
    const M = L.filter(p => merene(p, ptaci)), b = obal(M), kx = si / b.w, ky = dl / b.h, cx = b.x + b.w / 2, cy = b.y + b.h / 2, s = strana === 'P' ? -1 : 1;
    L = L.map(p => { const q = { typ: p.typ, body: p.body.map(([x, y]) => [(x - cx) * kx * s, -(y - cy) * ky]) }; if (p.prst) q.prst = p.prst; if (p.merit) q.merit = true; return q; });
    return { druh: druh.id, noha, strana, prvky: L, mira: { x: -si / 2, y: -dl / 2, w: si, h: dl }, obal: obal(L) };
  }

  /* ---------- SVG ---------- */
  const n = x => Math.round(x * 100) / 100;
  const cesta = B => 'M' + B.map(([x, y]) => n(x) + ' ' + n(y)).join('L') + 'Z';
  const PORADI = { srst: 0, blana: 1, plocha: 2, pasparek: 3, sparek: 3, mozol: 4, prst: 4, patka: 5, drap: 6 };
  /** Vnitřek SVG: plasticky (světlá hrana + tmavá prohlubeň + světlejší dno), barvy přes třídy CSS. */
  function svgVnitrek(st, o = {}) {
    const L = st.prvky.slice().sort((a, b) => PORADI[a.typ] - PORADI[b.typ]), h = Math.min(1.1, Math.max(0.12, st.mira.w * 0.012)), V = [];
    if (o.obrys) return L.map(p => `<path class="so so-${p.typ}" d="${cesta(p.body)}"/>`).join('');
    for (const p of L) if (p.typ !== 'patka' && p.typ !== 'srst' && p.typ !== 'blana') V.push(`<path class="sh" transform="translate(${n(h)} ${n(h * 1.3)})" d="${cesta(p.body)}"/>`);
    for (const p of L) {
      V.push(`<path class="s s-${p.typ}" d="${cesta(p.body)}"/>`);
      if (p.typ === 'mozol' || p.typ === 'sparek' || p.typ === 'pasparek' || p.typ === 'plocha') {   // dno otisku
        let cx = 0, cy = 0; for (const [x, y] of p.body) { cx += x; cy += y; } cx /= p.body.length; cy /= p.body.length;
        V.push(`<path class="sd sd-${p.typ}" d="${cesta(p.body.map(([x, y]) => [cx + (x - cx) * 0.76 + h * 0.7, cy + (y - cy) * 0.82 + h * 0.9]))}"/>`);
      }
    }
    return V.join('');
  }

  const API = { stopa, svgVnitrek, cesta, obal, hladce, oval, drap, pruh, osaPrstu, otoc, TVAR, merene };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.STOPY_KRESBY = API;
})();
