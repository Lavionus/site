/* ============================================================
   Dřevěné mlýnské převody – listy výkresů nad vykres.js (bez DOM, běží i v node).
   listy(p, o, {datum, hmotnost}) → [list…]: sestava, kolo, loukotě, palec, ramena a klíny, pastorek, hřídele, kusovník, postup.
   sablony(p, o) → tvary 1:1 (palec, loukotě / kotouč, čelo pastorku) pro dlazdice() a dxf().
   Čelní pohled na kolo je z líce (od pastorku): x = a, y = b; bod v úhlu α od svislice po směru hodin = (r·sin α, r·cos α).
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined', PI = Math.PI;
  const K = uzel ? require('./jadro.js') : window.DPREV, V = uzel ? require('./vykres.js') : window.DPREV_VYK, D = uzel ? require('./dokumentace.js') : window.DPREV_DOK, f = K.fmt;
  const bod = (r, a) => [r * Math.sin(a), r * Math.cos(a)];
  const BILA = '#fff';

  /* ---------- společné kresby ---------- */
  const obrysH = (h, cx = 0, cy = 0) => { const n = h.tvar === 'osmihran' ? 8 : 4, R = K.opsany(h); return Array.from({ length: n }, (_, i) => { const u = PI / n + 2 * PI * i / n; return [cx + R * Math.cos(u), cy + R * Math.sin(u)]; }); };
  function hridelPrurez(P, h, s = 'obrys', v = BILA, cx = 0, cy = 0) { if (h.tvar === 'kulaty') P.k(cx, cy, h.d / 2, s, v); else P.c(obrysH(h, cx, cy), s, true, v); return P; }
  /** Obrys hlavy palce v rovině (u, h) od čela věnce po špičku. */
  const hlava = o => [[-o.t0, -o.s], [o.t0, -o.s]].concat(o.prof.body.map(([h, t]) => [t, h]), o.prof.body.slice().reverse().map(([h, t]) => [-t, h]));

  /** Konce čepů hřídele h (h1 od středu cév, h2 od čela věnce); bez stolice jen železné čepy naznačené u hranatého hřídele. */
  function cepyH(p, o, h) {
    if (o.st) return o.st.cepy[h];
    if (h === 'h1' || p.h2.tvar === 'kulaty') return [];
    const r = 0.13 * p.h2.d, l = 0.7 * o.p; return [{ z0: o.h2z[0] - l, z1: o.h2z[0], r }].concat(o.h2predni ? [{ z0: o.h2z[1], z1: o.h2z[1] + l, r }] : []);
  }
  const rozsah = (p, o, h) => cepyH(p, o, h).reduce((R, c) => [Math.min(R[0], c.z0), Math.max(R[1], c.z1)], o[h + 'z'].slice());

  function koloZepredu(P, p, o, volby = {}) {
    const k = p.kolo, aP = 2 * PI / o.N2, celo = o.loukote ? k.vrstvy - 1 : 0;
    // palce po obvodu za věncem patří pod něj
    if (o.celni) for (let i = 0; i < o.N2; i++) { const a = (i + 0.5) * aP, c = Math.cos(a), s = Math.sin(a), na = ([u, h]) => [u * c + (o.R2 + h) * s, -u * s + (o.R2 + h) * c]; P.c(hlava(o).map(na), 'obrys', true, BILA); }
    P.k(0, 0, o.Ro, 'obrys', BILA);
    if (o.loukote) {
      P.k(0, 0, o.Ri, 'obrys', BILA);
      const r = o.ram, S2 = r.S / 2, kon = x => Math.sqrt(Math.max(0, o.Ri ** 2 - x * x)), konR = x => Math.sqrt(Math.max(0, o.Ro ** 2 - x * x));
      const osy = r.typ === 'objimka' ? [-r.osa, r.osa] : [0], od = r.typ === 'objimka' ? 0 : p.h2.d / 2;
      for (const x0 of osy) for (const x of [x0 - S2, x0 + S2]) {
        const e = kon(x), e2 = konR(x);
        for (const z of [-1, 1]) { P.c([[z * od, x], [z * e, x]], 'obrys'); P.c([[z * e, x], [z * e2, x]], 'skryta'); P.c([[x, z * e], [x, z * e2]], 'skryta'); }
        const zar = r.typ === 'objimka' ? [-e, -r.osa - S2, -r.osa + S2, r.osa - S2, r.osa + S2, e] : [-e, -od, od, e];   // svislé trámy jsou v křížení vzadu
        for (let i = 0; i < zar.length; i += 2) if (zar[i + 1] > zar[i]) P.c([[x, zar[i]], [x, zar[i + 1]]], 'obrys');
      }
      if (o.celni) for (const x0 of osy) for (const z of [-1, 1]) { P.c([[x0 - S2, z * r.odX], [x0 + S2, z * r.odX]], 'obrys'); P.c([[z * r.odX, x0 - S2], [z * r.odX, x0 + S2]], 'obrys'); }
      if (r.typ === 'objimka') for (let i = 0; i < 4; i++) { const c = [1, 0, -1, 0][i], s = [0, 1, 0, -1][i], q = ([x, y]) => [x * c - y * s, x * s + y * c], a = r.sedlo / 2, b = a + k.klin, m = r.klinB / 2; P.c([[a, -m], [b, -m], [b, m], [a, m]].map(q), 'obrys', true, BILA); P.c([[(a + b) / 2, -m], [(a + b) / 2, m]].map(q), 'tenka'); }
      for (const j of o.spary[celo % 2]) P.c([bod(o.Ri, j * aP), bod(o.Ro, j * aP)], 'obrys');
      for (const j of o.spary[(celo + 1) % 2]) P.c([bod(o.Ri, j * aP), bod(o.Ro, j * aP)], 'skryta');
      if (!volby.hrube) for (const q of o.koliky2) P.k(...bod(q.r, q.a), k.kolikD / 2, 'tenka', BILA);
    }
    for (let i = 0; i < o.N2; i++) {
      const a = (i + 0.5) * aP, c = Math.cos(a), s = Math.sin(a), na = ([u, v]) => [u * c + v * s, -u * s + v * c];
      if (o.celni) {
        if (!volby.hrube) for (const z of [-1, 1]) P.c([na([z * o.ts / 2, o.Ro]), na([z * o.ts / 2, o.slepy ? o.Ro - o.hloubka : Math.max(o.Ri, 0)])], 'skryta');
        if (o.presah) P.c([[-o.ts / 2, o.Ri - 0.2], [-o.ts / 2, o.Ri - o.presah], [o.ts / 2, o.Ri - o.presah], [o.ts / 2, o.Ri - 0.2]].map(na), 'obrys');
      } else if (o.kulaty) P.k(...na([0, o.R2]), o.t0, 'obrys', BILA);
      else {
        P.c([[-o.t0, o.R2 - o.b / 2], [o.t0, o.R2 - o.b / 2], [o.t0, o.R2 + o.b / 2], [-o.t0, o.R2 + o.b / 2]].map(na), 'obrys', true, BILA);
        const e = o.prof.body[o.prof.body.length - 1][1]; if (!volby.hrube) for (const z of [-e, e]) P.c([na([z, o.R2 - o.b / 2]), na([z, o.R2 + o.b / 2])], 'tenka');
      }
    }
    hridelPrurez(P, p.h2);
    P.k(0, 0, o.R2, 'osa');
    return P;
  }

  /** Pastorek při pohledu ze strany (osa svislá v listu): střed (cx, cy), polohy cév xs, volby.vodorovne = osa vodorovně. */
  function pastorekZboku(P, p, o, cx, cy, vod, krok = 1, posunFaze = 0) {
    const s = p.past, v2 = o.volna / 2, q = vod ? ([x, z]) => [cx + z, cy + x] : ([x, z]) => [cx + x, cy + z], obd = (x0, z0, x1, z1, st = 'obrys') => P.c([[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(q), st, true, BILA);
    const dh = p.h1.d / 2, hR = rozsah(p, o, 'h1'); for (const c of cepyH(p, o, 'h1')) obd(-c.r, c.z0, c.r, c.z1); obd(-dh, o.h1z[0], dh, o.h1z[1]);
    const xs = Array.from({ length: o.N1 }, (_, i) => { const a = 2 * PI * i / o.N1 + posunFaze; return [o.R1 * Math.sin(a), Math.cos(a)]; }).sort((a, b) => b[1] - a[1]);
    for (const [x] of xs) {
      if (o.koliky) obd(x - o.r, -v2, x + o.r, v2);
      else { const e = v2 + s.celo + o.presahCevy; obd(x - o.cepD / 2, -e, x + o.cepD / 2, e); if (o.cepD < s.ceva) obd(x - o.r, -v2, x + o.r, v2); }
    }
    const Rd = o.Rc - o.obruc;
    for (const z of o.koliky ? [1] : [-1, 1]) {
      const a = z > 0 ? v2 : -v2 - s.celo; obd(-Rd, a, Rd, a + s.celo);
      if (o.obruc) obd(-o.Rc, a + 0.25 * s.celo, o.Rc, a + 0.75 * s.celo);
    }
    P.c([[0, hR[0] - 3 / P.M], [0, hR[1] + 3 / P.M]].map(q), 'osa');
    return P;
  }

  /* ============================================================ 1 – sestava ============================================================ */
  function sestava(p, o, meta) {
    const L = V.novyList(p.vykres.format, 'Sestava převodu'), z = L.z, k = p.kolo, r1 = rozsah(p, o, 'h1'), r2 = rozsah(p, o, 'h2');
    const horeP = o.celni ? o.R1 + o.R2 + o.Rc : o.zc + r1[1], kr = o.celni ? o.R2 + o.ha : Math.max(o.Ro, o.R2 + o.b / 2), dole = -Math.max(kr, o.celni ? 0 : 0);
    const xm = Math.max(kr, o.Rc), z0 = r2[0], z1 = o.celni ? Math.max(r2[1], -k.B / 2 + r1[1]) : Math.max(r2[1], o.s + o.R1 + o.Rc), zl = o.celni ? Math.min(z0, -k.B / 2 + r1[0]) : z0;
    const sir = L.W - 28, vys = L.H - 20 - 25 * z - 26 * z, okr = { l: 20 * z, m: 32 * z, p: (o.celni ? 32 : 26) * z, n: 11 * z, d: 19 * z };
    const M = V.meritko(2 * xm + (z1 - zl), horeP - dole, sir - okr.l - okr.m - okr.p, vys - okr.n - okr.d);
    const wA = (2 * xm + z1 - zl) * M, x0 = 14 + okr.l + (sir - okr.l - okr.m - okr.p - wA) / 2, yT = 22 * z + okr.n + (vys - okr.n - okr.d - (horeP - dole) * M) / 2, y0 = yT + horeP * M;
    const A = L.pohled(x0 + xm * M, y0, M), B = L.pohled(x0 + 2 * xm * M + okr.m - zl * M, y0, M), hrube = M < 0.16;
    // pohled zepředu
    koloZepredu(A, p, o, { hrube });
    if (o.celni) {
      const cy = o.R1 + o.R2; A.k(0, cy, o.Rc, 'obrys', BILA); if (o.obruc) A.k(0, cy, o.Rc - o.obruc, 'tenka');
      for (let i = 0; i < o.N1; i++) { const a = 2 * PI * i / o.N1; A.k(o.R1 * Math.sin(a), cy - o.R1 * Math.cos(a), o.cepD / 2, 'obrys', BILA); }
      hridelPrurez(A, p.h1, 'obrys', BILA, 0, cy); A.k(0, cy, o.R1, 'osa'); A.osy(0, cy, o.Rc);
    } else pastorekZboku(A, p, o, 0, o.zc, false);
    A.osy(0, 0, kr);
    // pohled z boku
    const dh2 = p.h2.d / 2; for (const c of cepyH(p, o, 'h2')) B.obdelnik(c.z0, -c.r, c.z1, c.r, 'obrys', BILA);
    B.obdelnik(o.h2z[0], -dh2, o.h2z[1], dh2, 'obrys', BILA);
    if (o.loukote && o.ram.typ === 'objimka') for (const s of [-1, 1]) B.obdelnik(o.ram.klinZ[0], s * o.ram.sedlo / 2, o.ram.klinZ[1], s * (o.ram.sedlo / 2 + k.klin), 'obrys', BILA);
    const poradi = Array.from({ length: o.N2 }, (_, i) => (i + 0.5) * 2 * PI / o.N2).sort((a, b) => Math.sin(b) - Math.sin(a));
    const palecBok = a => {
      const c = Math.cos(a), s = Math.abs(Math.sin(a));
      if (o.celni) { const b0 = -k.B / 2 - o.b / 2, h = t => (o.R2 + t) * c, dt = o.t0 * s; const y = [h(-o.s) - dt, h(-o.s) + dt, h(o.ha) - dt * 0.6, h(o.ha) + dt * 0.6]; B.obdelnik(b0, Math.min(...y), b0 + o.b, Math.max(...y), 'obrys', BILA); return; }
      const h = o.kulaty ? o.t0 : o.b / 2 * Math.abs(c) + o.t0 * s; B.obdelnik(0, o.R2 * c - h, o.s + o.ha, o.R2 * c + h, 'obrys', BILA);
      if (o.presah) { const g = o.kulaty ? o.t0 : o.bs / 2 * Math.abs(c) + o.ts / 2 * s; B.obdelnik(-k.B - o.presah, o.R2 * c - g, -k.B, o.R2 * c + g, 'obrys', BILA); }
    };
    if (o.celni) { poradi.filter(a => Math.sin(a) > 0).forEach(palecBok); }
    else poradi.forEach(palecBok);
    B.obdelnik(-k.B, -o.Ro, 0, o.Ro, 'obrys', BILA);
    if (o.celni) poradi.filter(a => Math.sin(a) <= 0 && Math.abs((o.R2 - o.s) * Math.cos(a)) < o.Ro).forEach(a => { const c = Math.cos(a), dt = o.t0 * Math.abs(Math.sin(a)); if (dt > 0.05 * o.p) B.obdelnik(-k.B / 2 - o.b / 2, (o.R2 + o.ha) * c - dt, -k.B / 2 + o.b / 2, (o.R2 + o.ha) * c + dt, 'tenka', BILA); });
    if (o.loukote && !o.celni) for (let i = 1; i < k.vrstvy; i++) B.c([[-k.B + i * o.tv, -o.Ro], [-k.B + i * o.tv, o.Ro]], 'tenka');
    if (o.celni) pastorekZboku(B, p, o, -k.B / 2, o.R1 + o.R2, true, 1, PI / 2); else pastorekZboku(B, p, o, o.s + o.R1, o.zc, false, 1, PI / 2);
    B.c([[z0 - 4 / M, 0], [r2[1] + 4 / M, 0]], 'osa');
    // kóty
    A.kh(-o.R2, o.R2, dole, -9 * z, `Ø ${f(2 * o.R2)} roztečná`, 0); if (!o.celni) A.kh(-o.Ro, o.Ro, dole, -15.5 * z, `Ø ${f(2 * o.Ro)}`, 0); else A.kh(-kr, kr, dole, -15.5 * z, `Ø ${f(2 * kr)} přes palce`, 0);
    if (o.celni) { A.kv(0, o.R1 + o.R2, -xm, -8 * z, f(o.a), 0); B.kh(-k.B, 0, dole, -9 * z, f(k.B), -o.Ro); B.kv(o.R1 + o.R2 - o.Rc, o.R1 + o.R2 + o.Rc, z1, 9 * z, `Ø ${f(2 * o.Rc)}`, -k.B / 2 + o.volna / 2 + p.past.celo); }
    else {
      A.kv(0, o.zc, -xm, -8 * z, f(o.zc), 0);
      B.kh(0, o.s + o.R1, dole, -9 * z, f(o.s + o.R1), -o.Ro, o.zc + r1[0]); B.kh(0, -k.B, dole, -9 * z, f(k.B), -o.Ro);
      B.kh(o.s + o.R1 - o.Rc, o.s + o.R1 + o.Rc, o.zc + r1[1], 6 * z, `Ø ${f(2 * o.Rc)}`, o.zNahore + p.past.celo);
    }
    // pozice
    const xp = B.X(z1) + (o.celni ? 21 : 14) * z, kus = D.kusovnik(p, o), poz = {}; kus.forEach(x => { poz[x.id] = poz[x.id] || String(x.poz).replace(/[ab]$/, ''); });
    const cile = o.celni
      ? [['hridel1', -k.B / 2 + o.h1z[1] * 0.92, o.a], ['ceva', -k.B / 2 + o.volna * 0.3, o.a - o.R1 * 0.72], ['celo', -k.B / 2 + o.volna / 2 + p.past.celo / 2, o.a - o.Rc * 0.86], ['palec', -k.B / 2 + o.b * 0.3, o.R2 * 0.93], [o.loukote ? 'loukot' : 'kotouc', -k.B * 0.12, o.Ro * 0.45], ['hridel2', o.h2z[1] * 0.8, dh2 * 0.4]]
      : [['hridel1', o.s + o.R1 + p.h1.d * 0.3, o.zc + o.h1z[1] * 0.85], ['celo', o.s + o.R1 + o.Rc * 0.8, o.zNahore + p.past.celo * 0.5], ['ceva', o.s + o.R1 + o.R1 * Math.sin(2 * PI * Math.round(o.N1 / 4) / o.N1), o.zc], ['palec', o.s * 0.5, o.R2 * Math.cos(PI / o.N2 * (1 + 2 * Math.round(0.14 * o.N2)))], [o.loukote ? 'loukot' : 'kotouc', -k.B * 0.12, -o.Ro * 0.3], ['hridel2', o.h2predni ? o.h2z[1] * 0.75 : -0.1 * k.B, -dh2 * 0.4]];
    if (o.obruc) cile.push(o.celni ? ['obruc', -k.B / 2 + o.volna / 2 + p.past.celo / 2, o.a + o.Rc * 0.93] : ['obruc', o.s + o.R1 + o.Rc * 0.9, o.zDole - p.past.celo * 0.5]);
    if (o.koliky && o.obruc) cile[cile.length - 1][2] = o.zNahore + p.past.celo * 0.5;
    cile.sort((a, b) => b[2] - a[2]);
    const ys = cile.map(c => B.Y(c[2])); for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + 8.5 * z);
    cile.forEach(([id, x, y], i) => B.poz(x, y, xp, ys[i], poz[id]));
    if (o.loukote) {   // ramena a klíny jsou vidět jen zepředu
      const r = o.ram, xq = A.X(xm) + 11 * z, y1 = r.typ === 'objimka' ? -r.osa : 0; A.poz(o.Ri * 0.72, y1 - r.S * 0.2, xq, A.Y(-kr * 0.72), poz.rameno);
      if (r.typ === 'objimka') A.poz(r.sedlo / 2 + k.klin * 0.5, -r.klinB * 0.3, xq, A.Y(-kr * 0.72) + 9 * z, poz.klin);
    }
    if (o.presah && !o.celni) B.poz(-k.B - o.presah * 0.5, -o.R2 * Math.cos(PI / o.N2 * (1 + 2 * Math.round(0.1 * o.N2))), B.X(zl) - 9 * z, B.Y(-kr * 0.75), poz.kolik_palce);
    L.meritka.push(M);
    // údaje
    const h = D.hodnoty(p, o), w = (L.W - 2 * V.OK - 128 * z - 12) / 3;
    for (let i = 0; i < 3; i++) h.slice(5 * i, 5 * i + 5).forEach(([a, b], j) => { const y = L.H - V.OK - 25 * z + 4.9 * z * j + 2 * z, x = 14 + i * (w + 2); L.t(x, y, a, 2.2, 'l', 0, { max: w * 0.6 }); L.t(x + w - 2, y, b, 2.4, 'r', 0, { max: w * 0.4 - 1, b: true }); L.c([[x, y + 1.3], [x + w - 2, y + 1.3]], 'tenka'); });
    L.t(A.X(0), L.H - V.OK - 25 * z - 11 * z, 'Pohled od pastorku', 3, 'c', 0, { b: true }); L.t(B.X((z1 + zl) / 2), L.H - V.OK - 25 * z - 11 * z, 'Pohled z boku', 3, 'c', 0, { b: true });
    return L;
  }

  /* ============================================================ 2 – kolo ============================================================ */
  function kolo(p, o) {
    const L = V.novyList(p.vykres.format, o.loukote ? 'Palečné kolo – věnec a ramena' : 'Palečné kolo – kotouč'), z = L.z, k = p.kolo, kr = o.celni ? o.R2 + o.ha : Math.max(o.Ro, o.R2 + o.b / 2), aP = 2 * PI / o.N2;
    const wl = L.W * 0.56, A = L.misto([14, 20 * z, wl, L.H - 34 * z - 8], [-kr, -kr, kr, kr], [20 * z, 12 * z, 10 * z, 24 * z]);
    koloZepredu(A, p, o); A.osy(0, 0, kr); L.nadpisPohledu(A.X(0), A.Y(-kr) + 21 * z, 'Pohled na líc (od pastorku)', A.M);
    A.kh(-o.R2, o.R2, -kr, -6 * z, `Ø ${f(2 * o.R2)}`, 0); A.kh(-o.Ro, o.Ro, -kr, -12 * z, `Ø ${f(2 * o.Ro)}`, 0);
    // tětiva mezi palci nahoře
    const c1 = bod(o.R2, -aP / 2), c2 = bod(o.R2, aP / 2); A.ks(c1, c2, (kr - o.R2 * Math.cos(aP / 2)) * A.M + 6 * z, `${f(o.tetivaPalcu, 2)} (${o.N2}×)`);
    if (o.loukote) {
      const r = o.ram;
      if (r.typ === 'objimka') { A.kv(-r.osa, r.osa, -kr, -7 * z, f(2 * r.osa), -Math.sqrt(o.Ro ** 2 - r.osa ** 2)); A.kv(r.osa - r.S / 2, r.osa + r.S / 2, -kr, -14 * z, f(r.S), -Math.sqrt(o.Ro ** 2 - (r.osa + r.S / 2) ** 2)); }
      else A.kv(-r.S / 2, r.S / 2, -kr, -7 * z, f(r.S), -o.Ro);
    }
    // řez věncem
    const bx = 14 + wl + 4, bw = L.W - 14 - bx;
    const hd = o.loukote ? Math.max((o.celni ? Math.min(o.ram.odX, o.Ri - o.presah) - 0.5 * o.p : o.Ri - 0.9 * o.p), 0.3 * o.opsH2) : Math.max(0.2 * o.Ro, Math.min(o.Ro - k.W - 0.6 * o.p, o.R2 - o.bs)), hore = o.celni ? o.R2 + o.ha : o.Ro, zp = o.celni ? 0 : o.s + o.ha, zz = -k.B - (o.celni ? 0 : o.presah);
    const B = L.misto([bx, 20 * z, bw, L.H - 25 * z - 44 * z - 26 * z], [zz, hd, zp, hore], [16 * z, (o.celni ? 23 : 17) * z, 17 * z, 20 * z]);
    const vene = [[-k.B, o.loukote ? o.Ri : hd], [0, o.loukote ? o.Ri : hd], [0, o.Ro], [-k.B, o.Ro]], drik = o.celni ? [[-k.B / 2 - o.bs / 2, o.Ro - o.hloubka], [-k.B / 2 + o.bs / 2, o.Ro - o.hloubka], [-k.B / 2 + o.bs / 2, o.Ro], [-k.B / 2 - o.bs / 2, o.Ro]] : [[-k.B, o.R2 - o.bs / 2], [0, o.R2 - o.bs / 2], [0, o.R2 + o.bs / 2], [-k.B, o.R2 + o.bs / 2]];
    const r = o.ram, plat = o.loukote ? [[-k.B, o.Ri], [-k.B + r.zap, o.Ri], [-k.B + r.zap, o.Ro], [-k.B, o.Ro]] : null;
    // věnec bez dříku a plátu: šrafuje se po částech (sudá–lichá odečte vnořené obrysy, plát a dřík se u kolmého převodu překrývají)
    if (o.celni) B.sraf([vene, drik].concat(plat ? [plat] : []), 45);
    else if (plat) { const x = -k.B + r.zap; B.sraf([[[x, o.Ri], [0, o.Ri], [0, o.R2 - o.bs / 2], [x, o.R2 - o.bs / 2]]], 45); B.sraf([[[x, o.R2 + o.bs / 2], [0, o.R2 + o.bs / 2], [0, o.Ro], [x, o.Ro]]], 45); } else B.sraf([vene, drik], 45);
    if (plat) {
      const tp = o.celni ? [plat] : [[[-k.B, o.Ri], [-k.B + r.zap, o.Ri], [-k.B + r.zap, o.R2 - o.bs / 2], [-k.B, o.R2 - o.bs / 2]], [[-k.B, o.R2 + o.bs / 2], [-k.B + r.zap, o.R2 + o.bs / 2], [-k.B + r.zap, o.Ro], [-k.B, o.Ro]]];
      for (const t of tp) B.sraf([t], -45, 1.7);
      const ry = o.celni ? Math.min(r.odX, o.Ri) : o.Ri; B.sraf([[[-k.B, hd], [-k.B + r.T, hd], [-k.B + r.T, ry], [-k.B, ry]]], -45, 1.7); if (ry < o.Ri) B.sraf([[[-k.B, ry], [-k.B + r.zap, ry], [-k.B + r.zap, o.Ri], [-k.B, o.Ri]]], -45, 1.7);
      B.c([[-k.B, hd], [-k.B, o.Ro]], 'obrys').c([[-k.B + r.T, hd], [-k.B + r.T, ry], [-k.B + r.zap, ry], [-k.B + r.zap, o.Ro]], 'obrys');
      B.c([[-k.B - 3 / B.M, hd], [-k.B + r.T * 0.4, hd], [-k.B + r.T * 0.47, hd + 2 / B.M], [-k.B + r.T * 0.53, hd - 2 / B.M], [-k.B + r.T * 0.6, hd], [-k.B + r.T + 3 / B.M, hd]], 'tenka');
    }
    B.c(vene, 'silna', true);
    for (let i = 1; i < k.vrstvy && o.loukote; i++) { const x = -k.B + i * o.tv, u = o.celni ? Math.abs(x + k.B / 2) < o.bs / 2 : true; if (!u) B.c([[x, o.Ri], [x, o.Ro]], 'obrys'); else if (!o.celni) B.c([[x, o.Ri], [x, o.R2 - o.bs / 2]], 'obrys').c([[x, o.R2 + o.bs / 2], [x, o.Ro]], 'obrys'); }
    B.c(drik, 'obrys', true, BILA);
    // palec v řezu (neřezaný)
    const sp = o.prof.body.map(([h, t]) => [h, o.kulaty ? t : o.b / 2]);
    if (o.celni) {
      const c = -k.B / 2; B.c([[c - o.b / 2, o.Ro]].concat(sp.map(([h, t]) => [c - t, o.R2 + h]), sp.slice().reverse().map(([h, t]) => [c + t, o.R2 + h]), [[c + o.b / 2, o.Ro]]), 'obrys', true, BILA);
      if (o.presah) { B.obdelnik(c - o.bs / 2, o.Ri - o.presah, c + o.bs / 2, o.Ri, 'obrys', BILA); B.k(c, o.Ri - p.palec.kolik / 2, p.palec.kolik / 2, 'obrys', BILA); }
      B.c([[-k.B - 5 / B.M, o.R2], [5 / B.M, o.R2]], 'osa').c([[c, hd], [c, o.R2 + o.ha + 4 / B.M]], 'osa');
    } else {
      B.c([[0, o.R2 - o.b / 2]].concat(sp.map(([h, t]) => [o.s + h, o.R2 - t]), sp.slice().reverse().map(([h, t]) => [o.s + h, o.R2 + t]), [[0, o.R2 + o.b / 2]]), 'obrys', true, BILA);
      if (o.presah) { B.obdelnik(-k.B - o.presah, o.R2 - o.bs / 2, -k.B, o.R2 + o.bs / 2, 'obrys', BILA); B.k(-k.B - p.palec.kolik / 2, o.R2, p.palec.kolik / 2, 'obrys', BILA); }
      B.c([[zz - 4 / B.M, o.R2], [zp + 4 / B.M, o.R2]], 'osa').c([[o.s, o.R2 - o.b / 2 - 4 / B.M], [o.s, o.R2 + o.b / 2 + 4 / B.M]], 'osa');
    }
    B.kh(-k.B, 0, hd, -14 * z, f(k.B)); if (o.loukote) { B.kh(-k.B, -k.B + r.T, hd, -8 * z, f(r.T)); B.kh(-k.B, -k.B + r.zap, hore, (o.celni ? 17.5 : 5) * z, f(r.zap), o.Ro); B.kh(-k.B, 0, hore, 11.5 * z, `${k.vrstvy} × ${f(o.tv)}`, o.Ro); }
    if (!o.celni) { B.kh(0, o.s, hd, -8 * z, f(o.s), o.R2 - o.b / 2); B.kh(o.s, o.s + o.ha, hd, -14 * z, f(o.ha), o.R2 - o.b / 2); if (o.presah) B.kh(-k.B - o.presah, -k.B, hd, -14 * z, f(o.presah), o.R2 - o.bs / 2, hd); }
    if (o.celni) {
      const c = -k.B / 2; B.kh(c - o.b / 2, c + o.b / 2, hore, 5 * z, f(o.b)); B.kv(o.Ro, o.R2 + o.ha, zp, 7 * z, f(o.s + o.ha), 0, c + sp[sp.length - 1][1]);
      B.kv(o.Ro - o.hloubka, o.Ro, zp, 7 * z, f(o.hloubka), o.loukote ? 0 : c + o.bs / 2, 0); if (o.presah) B.kv(o.Ri - o.presah, o.Ri, zp, 7 * z, f(o.presah), c + o.bs / 2, 0);
      const yb = o.Ro - o.hloubka * 0.6; B.kh(c - o.bs / 2, c + o.bs / 2, yb, 0, f(o.bs));
    } else {
      if (o.loukote) B.kv(o.Ri, o.Ro, zp, 14 * z, f(k.W), 0); else B.kv(o.R2, o.Ro, zp, 14 * z, f(o.Ro - o.R2), o.s + o.ha, 0);
      B.kv(o.R2 - o.bs / 2, o.R2 + o.bs / 2, zz, -5 * z, f(o.bs), zz); if (!o.kulaty) B.kv(o.R2 - o.b / 2, o.R2 + o.b / 2, zp, 6 * z, f(o.b));
    }
    L.nadpisPohledu(B.X((zz + zp) / 2), B.Y(hd) + 22 * z, o.loukote ? 'Řez věncem a ramenem' : 'Řez kotoučem', B.M);
    // poznámky
    const yn = Math.max(L.H - 25 * z - 44 * z, B.Y(hd) + 31 * z); let y = yn; const pis = t => { y = L.odstavec(bx, y, bw, t, 2.6) + 0.8; };
    if (o.loukote) { pis(`Věnec: ${k.vrstvy} vrstvy po ${f(o.tv)} mm, v každé ${o.dilu} loukotí. Plné spáry = přední vrstva, čárkované = sousední vrstva, posunutá o půl loukotě.`); pis(`Vnitřní průměr věnce Ø ${f(2 * o.Ri)} mm, kolíky Ø ${f(k.kolikD)} mm (${o.koliky2.length} ks).`); }
    else pis(`Otvor pro hřídel: ${K.NAZVY.hridel[p.h2.tvar]} ${f(p.h2.d)} mm.`);
    pis(o.kulaty ? `Díry pro kolíky Ø ${f(o.ts)} mm (${o.N2}×).` : `Dlaby ${f(o.bs)} × ${f(o.ts)} mm (${o.N2}×), delší strana ${o.celni ? 'podél osy' : 'ke středu kola'}.`);
    pis(`Dřevo: ${K.DREVA[k.drevo].nazev}.${o.loukote ? ' Dlaby se dělají až na sestaveném věnci.' : ''}`);
    return L;
  }

  /* ============================================================ 3 – loukotě ============================================================ */
  /** Tvar loukotě s počtem palců c: střed nahoře, souřadnice od středu kola. */
  function tvarLoukote(o, c) {
    const aP = 2 * PI / o.N2, u = c * aP / 2, obl = (r, a, b) => Array.from({ length: 41 }, (_, i) => bod(r, a + (b - a) * i / 40));
    const dlab = Array.from({ length: c }, (_, i) => {
      const a = (i + 0.5) * aP - u, cc = Math.cos(a), s = Math.sin(a), na = ([x, y]) => [x * cc + y * s, -x * s + y * cc];
      if (o.celni) return { b: [[-o.ts / 2, o.Ri], [o.ts / 2, o.Ri], [o.ts / 2, o.Ro], [-o.ts / 2, o.Ro]].map(na), a };
      return o.kulaty ? { k: [...bod(o.R2, a), o.ts / 2], a } : { b: [[-o.ts / 2, o.R2 - o.bs / 2], [o.ts / 2, o.R2 - o.bs / 2], [o.ts / 2, o.R2 + o.bs / 2], [-o.ts / 2, o.R2 + o.bs / 2]].map(na), a };
    });
    return { u, obrys: obl(o.Ro, -u, u).concat(obl(o.Ri, u, -u)), roztec: obl(o.R2, -u, u), dlab };
  }
  function loukote(p, o) {
    const L = V.novyList(p.vykres.format, 'Loukotě věnce'), z = L.z, k = p.kolo, wl = L.W * 0.6, vh = (L.H - 34 * z - 14) / o.louk.length;
    o.louk.forEach((l, i) => {
      const t = tvarLoukote(o, l.palcu), yd = o.Ri * Math.cos(t.u), A = L.misto([14, 20 * z + i * vh, wl, vh], [-l.tetiva / 2, yd, l.tetiva / 2, o.Ro], [16 * z, 12 * z, 12 * z, 24 * z], o.louk.length > 1 ? V.meritko(o.louk[0].tetiva, o.louk[0].vyska, wl - 28 * z, vh - 36 * z) : Infinity);
      A.obdelnik(-l.tetiva / 2, yd, l.tetiva / 2, o.Ro, 'skryta'); A.c(t.obrys, 'silna', true, BILA); if (!o.celni) A.c(t.roztec, 'osa');
      for (const q of t.dlab) { if (q.k) A.k(...q.k, 'tenka'); else A.c(q.b, 'tenka', true); A.c([bod(o.Ri - 2 / A.M, q.a), bod(o.Ro + 2 / A.M, q.a)], 'osa'); }
      A.kh(-l.tetiva / 2, l.tetiva / 2, yd, -13 * z, f(l.tetiva), o.Ro * Math.cos(t.u)); A.kh(-l.tetivaVnitrni / 2, l.tetivaVnitrni / 2, yd, -7 * z, f(l.tetivaVnitrni)); A.kv(yd, o.Ro, -l.tetiva / 2, -8 * z, f(l.vyska), -l.tetiva / 2, 0);
      const e1 = bod(o.Ro, t.u), e2 = bod(o.Ri, t.u); A.ks(e1, e2, 6 * z, f(k.W));
      A.od(...bod(o.Ro, -t.u * 0.55), -8 * z, -7 * z, `R ${f(o.Ro)}`); A.od(...bod(o.Ri, t.u * 0.3), 5 * z, 7 * z, `R ${f(o.Ri)}`);
      L.nadpisPohledu(A.X(0), A.Y(yd) + 19 * z, `Loukoť na ${l.palcu} palců – ${l.kusu} ks`, A.M);
    });
    // schéma vrstev
    const x0 = 14 + wl + 6, w = L.W - 14 - x0, n = 2, sw = w / n, R = Math.min(sw / 2 - 8 * z, 32 * z), aP = 2 * PI / o.N2;
    for (let v = 0; v < 2; v++) {
      const cx = x0 + sw * (v + 0.5), cy = 34 * z + R, M = R / o.Ro, A = L.pohled(cx, cy, M), sp = o.spary[v];
      A.k(0, 0, o.Ro, 'obrys').k(0, 0, o.Ri, 'obrys'); for (const j of sp) A.c([bod(o.Ri, j * aP), bod(o.Ro, j * aP)], 'obrys');
      sp.forEach((j, i) => { const c = o.pocty[v][i], a = (j + c / 2) * aP, [x, y] = bod(o.Ri - 4.5 * z / M, a); L.t(A.X(x), A.Y(y) + 1, String(c), 2.7, 'c'); });
      L.t(cx, cy + 1, `${o.dilu} ks`, 3, 'c'); L.t(cx, 26 * z, v ? 'Vrstvy 2, 4' : 'Vrstvy 1, 3', 3, 'c', 0, { b: true }); if (k.vrstvy === 2 || (k.vrstvy === 3 && v)) { L.prvky.pop(); L.t(cx, 26 * z, `Vrstva ${v + 1}`, 3, 'c', 0, { b: true }); }
    }
    let y = 42 * z + 2 * R; L.t(x0 + w / 2, y, 'Čísla = počet palců na loukoti. Vrstva 1 je zadní.', 2.5, 'c'); y += 5 * z;
    y = L.tabulka(x0, y, [{ s: w * 0.34 }, { s: w * 0.16, a: 'r' }, { s: w * 0.5, a: 'r' }], [['Loukoť', 'Kusů', 'Prkno š × d × tl']].concat(o.louk.map(l => { const [dl, ds, dt] = D.pridavky(o.p); return [`na ${l.palcu} palců`, l.kusu, `${Math.ceil(l.vyska + ds)} × ${Math.ceil(l.tetiva + dl)} × ${Math.ceil(o.tv + dt)}`]; }))) + 6 * z;
    for (const t of ['Čárkovaný obdélník je nejmenší prkno bez přídavku. Léta veďte podél loukotě.', 'Konce loukotí řežte přesně podle paprsku ke středu kola. Spára leží uprostřed mezi dvěma palci.', o.celni ? 'Tenké čáry jsou polohy dlabů, procházejí spárou mezi vrstvami.' : 'Tenké obrysy jsou polohy dlabů. Dlabou se až na sestaveném věnci s rameny.', `Zadní vrstva má navíc zářezy pro konce ramen, hluboké ${f(o.ram.zap)} mm.`]) y = L.odstavec(x0, y, w, t, 2.6) + 1.4;
    return L;
  }

  /* ============================================================ 4 – palec ============================================================ */
  function palec(p, o) {
    const L = V.novyList(p.vykres.format, o.kulaty ? 'Kolík palečného kola' : 'Palec'), z = L.z, h0 = -o.s - o.hloubka - o.presah, c = p.palec, d = o.kulaty ? 2 * o.t0 : o.b;
    const maxM = V.meritko(3 * d + 2 * o.t0, o.delkaPalce, L.W * 0.5, L.H - 80 * z), sl = (L.W * 0.56) / (o.kulaty ? 1 : 2);
    const nakresli = (x, sirka, tl, dt, prof, nazev, kota1, kota2, plny) => {
      const A = L.misto([x, 20 * z, sirka, L.H - 32 * z - 10], [-tl, h0, tl, o.ha], [30 * z, 12 * z, 20 * z, 22 * z], maxM);
      A.c([[-dt, h0], [dt, h0], [dt, -o.s], [tl, -o.s]].concat(prof, [[-tl, -o.s], [-dt, -o.s]]), 'silna', true, BILA);
      if (dt < tl - 0.05) A.c([[-dt, -o.s], [dt, -o.s]], 'obrys');
      A.c([[0, h0 - 4 / A.M], [0, o.ha + 4 / A.M]], 'osa').c([[-tl - 5 / A.M, 0], [tl + 5 / A.M, 0]], 'osa');
      A.c([[-tl - 4 / A.M, -o.s - o.hloubka], [-dt, -o.s - o.hloubka]], 'pomocna').c([[dt, -o.s - o.hloubka], [tl + 4 / A.M, -o.s - o.hloubka]], 'pomocna');
      if (o.presah) { const hk = -o.s - o.hloubka - c.kolik / 2; if (plny) A.k(0, hk, c.kolik / 2, 'obrys'); else { A.c([[-dt, hk - c.kolik / 2], [dt, hk - c.kolik / 2]], 'skryta').c([[-dt, hk + c.kolik / 2], [dt, hk + c.kolik / 2]], 'skryta'); } }
      A.kh(-dt, dt, h0, -8 * z, kota2); if (dt < tl - 0.05) A.kh(-tl, tl, o.ha, 6 * z, kota1, -o.s);
      L.nadpisPohledu(A.X(0), A.Y(h0) + 18 * z, nazev, A.M);
      return A;
    };
    const pr = o.prof.body, uu = pr.map(([h, t]) => [t, h]).concat(pr.slice().reverse().map(([h, t]) => [-t, h]));
    const A = nakresli(14, sl, o.t0, o.ts / 2, uu, o.kulaty ? 'Pohled z boku' : 'Čelní pohled (tvar záběru)', f(2 * o.t0), o.kulaty ? `Ø ${f(o.ts)}` : f(o.ts), o.kulaty);
    A.kv(h0, o.ha, -o.t0, -22 * z, f(o.delkaPalce), -o.ts / 2, -pr[pr.length - 1][1]); A.kv(-o.s, o.ha, -o.t0, -14 * z, f(o.s + o.ha), -o.t0, -pr[pr.length - 1][1]); A.kv(-o.s - o.hloubka, -o.s, -o.t0, -14 * z, f(o.hloubka), -o.ts / 2, -o.t0); if (o.presah) A.kv(h0, -o.s - o.hloubka, -o.t0, -14 * z, f(o.presah), -o.ts / 2);
    A.kv(0, o.ha, o.t0, 8 * z, f(o.ha), o.t0, pr[pr.length - 1][1]); A.kv(-o.s, 0, o.t0, 8 * z, f(o.s));
    if (!o.kulaty) {
      const b2 = o.b / 2, B = nakresli(14 + sl, sl, b2, o.bs / 2, [[b2, o.ha], [-b2, o.ha]], 'Pohled z boku', f(o.b), f(o.bs), true);
      if (o.presah) B.od(c.kolik * 0.35, -o.s - o.hloubka - c.kolik / 2 - c.kolik * 0.35, 12 * z + (o.bs / 2) * B.M, 5 * z, `Ø ${f(c.kolik)}`);
      B.c([[-b2, 0], [b2, 0]], 'tenka');
    } else if (o.presah) A.od(c.kolik * 0.35, -o.s - o.hloubka - c.kolik * 0.85, 10 * z + o.t0 * A.M, 5 * z, `Ø ${f(c.kolik)}`);
    // profil hlavy zvětšený
    const x0 = 14 + L.W * 0.56 + 4, w = L.W - 14 - x0, hT = L.H - 25 * z - 20 * z - 20 * z - 6 * 4.6 * z - 14 * z;
    const C = L.misto([x0, 20 * z, w, hT], [-o.t0, -0.25 * o.p, o.t0, o.ha], [12 * z, 6 * z, 12 * z, 10 * z]);
    C.c([[-o.t0, -0.25 * o.p]].concat(uu.slice().reverse().map(q => q), [[o.t0, -0.25 * o.p]]), 'silna'); C.c([[0, -0.25 * o.p], [0, o.ha + 4 / C.M]], 'osa').c([[-o.t0 - 6 / C.M, 0], [o.t0 + 6 / C.M, 0]], 'osa');
    const kr = 9; for (let i = 1; i <= kr; i++) { const h = o.ha * i / kr, t = K.tlPalce(pr, h); C.c([[-t, h], [t, h]], 'tenka'); if (i % 2 === 0 || C.M * o.ha / kr > 4) C.t(o.t0 + 3 / C.M, h - 1 / C.M, f(h), 2.3, 'l'); }
    L.nadpisPohledu(C.X(0), C.Y(-0.25 * o.p) + 5 * z, 'Tvar hlavy', C.M);
    const ty = 20 * z + hT + 6 * z, sl2 = w * 0.235;
    const rad = [['Výška', 'Šířka', '', 'Výška', 'Šířka']]; for (let i = 0; i <= 4; i++) { const h1 = o.ha * i / kr, h2 = o.ha * (i + 5) / kr; rad.push([f(h1), f(2 * K.tlPalce(pr, h1)), '', f(h2), f(2 * K.tlPalce(pr, h2))]); }
    let y = L.tabulka(x0, ty, [{ s: sl2, a: 'r' }, { s: sl2, a: 'r' }, { s: w * 0.06 }, { s: sl2, a: 'r' }, { s: sl2, a: 'r' }], rad, { v: 4.6 }) + 5 * z;
    y = L.odstavec(x0, y, w, `Výška od roztečné čáry (0 = ${f(o.s)} mm nad věncem). ${o.N2} ks + ${Math.ceil(o.N2 * 0.1)} do zásoby, ${K.DREVA[c.drevo].nazev}, léta po délce. Hrany hlavy lehce srazit.`, 2.5);
    return L;
  }

  /* ============================================================ 5 – ramena ============================================================ */
  function ramena(p, o) {
    const L = V.novyList(p.vykres.format, o.ram.typ === 'objimka' ? 'Ramena a klíny' : 'Ramena skrz hřídel'), z = L.z, k = p.kolo, r = o.ram, h = r.L / 2, S2 = r.S / 2, obj = r.typ === 'objimka';
    const w = L.W - 28, okr = 20 * z, M = V.meritko(r.L, 2 * r.S + 2 * r.T, w - 2 * okr, L.H - 25 * z - 20 * z - 4 * 21 * z - 12 * z - (obj ? 50 : 24) * z), kr = obj ? [-r.osa, r.osa] : [0];
    let y = 30 * z;
    ['a', 'b'].forEach((typ, i) => {
      const hore = i === 1, ks = r.kusu / 2;   // hore = v křížení zůstává přední polovina
      // nárys (tloušťka), líc nahoře
      const A = L.pohled(L.W / 2, y + r.T * M + 12 * z, M), body = [[-h, 0], [h, 0], [h, r.zap], [r.odX, r.zap], [r.odX, r.T]];
      const zar = kr.slice().reverse();
      if (!hore) for (const c of zar) body.push([c + S2, r.T], [c + S2, r.T / 2], [c - S2, r.T / 2], [c - S2, r.T]);
      body.push([-r.odX, r.T], [-r.odX, r.zap], [-h, r.zap]);
      if (hore) { body.splice(1, 0); const spod = [[-h, 0]]; for (const c of kr) spod.push([c - S2, 0], [c - S2, r.T / 2], [c + S2, r.T / 2], [c + S2, 0]); body.splice(0, 1, ...spod); }
      A.c(body, 'silna', true, BILA); A.c([[0, -3 / M], [0, r.T + 3 / M]], 'osa');
      A.kv(0, r.T, -h, -13 * z, f(r.T), -h, -r.odX); A.kv(0, r.zap, -h, -6 * z, f(r.zap)); A.kv(hore ? 0 : r.T / 2, hore ? r.T / 2 : r.T, h, 8 * z, f(r.T / 2), kr[kr.length - 1] + S2);
      // půdorys
      const yB = y + (r.T + r.S) * M + 22 * z, B = L.pohled(L.W / 2, yB - S2 * M, M), ko = x => Math.sqrt(Math.max(0, o.Ro ** 2 - (obj ? r.osa + x : x) ** 2)), obl = Array.from({ length: 13 }, (_, j) => -S2 + r.S * j / 12);
      B.c(obl.map(x => [ko(x), x]).concat(obl.slice().reverse().map(x => [-ko(x), x])), 'silna', true, BILA);
      for (const s of [-1, 1]) B.c([[s * r.odX, -S2], [s * r.odX, S2]], 'obrys'); for (const c of kr) for (const s of [-1, 1]) B.c([[c + s * S2, -S2], [c + s * S2, S2]], hore ? 'skryta' : 'obrys');
      B.c([[-h - 4 / M, 0], [h + 4 / M, 0]], 'osa').c([[0, -S2 - 3 / M], [0, S2 + 3 / M]], 'osa');
      B.kv(-S2, S2, -h, -8 * z, f(r.S), -Math.min(ko(-S2), ko(S2))); B.kh(-h, h, -S2, -13 * z, f(r.L), -S2); if (obj) B.kh(-r.osa, r.osa, -S2, -7 * z, f(2 * r.osa)); else B.kh(-S2, S2, -S2, -7 * z, f(r.S));
      B.kh(r.odX, h, -S2, -7 * z, f(h - r.odX)); B.kh(-r.odX, r.odX, S2, 5 * z, f(2 * r.odX));
      L.t(16, y + 1, obj ? (hore ? `Trám B – ${ks} ks, výřezy zezadu` : `Trám A – ${ks} ks, výřezy z líce`) : (hore ? 'Trám B – vkládá se druhý, výřez zezadu' : 'Trám A – vkládá se první, výřez z líce'), 3, 'l', 0, { b: true });
      y = yB + 21 * z;
    });
    L.meritka.push(M); L.t(L.W - 16, 27 * z, `(${V.nazevM(M)})`, 2.6, 'r');
    // klíny / vložka
    const dW = L.W - 2 * V.OK - 128 * z - 10, y0 = y + 2 * z, vyk = L.H - V.OK - 5 * z - y0;
    if (obj) {
      const kl = k.klin, u = 0.32 * kl, LK = r.klinL, sK = dW * 0.62, m = V.meritko(LK, kl + r.klinB, sK - 34 * z, vyk - 36 * z), A = L.pohled(14 + 16 * z, y0 + 13 * z + kl * m, m);
      A.c([[0, 0], [LK, 0], [LK, u], [0, kl - u]], 'silna', true, BILA); A.c([[0, kl - u], [LK, u], [LK, kl], [0, kl]], 'silna', true, BILA);
      A.kv(0, kl, LK, 9 * z, f(kl)); A.kv(0, kl - u, 0, -8 * z, f(kl - u));
      const B = L.pohled(14 + 16 * z, A.Y(0) + 12 * z + r.klinB * m, m); B.obdelnik(0, 0, LK, r.klinB, 'silna', BILA); B.kh(0, LK, 0, -6 * z, f(LK)); B.kv(0, r.klinB, 0, -8 * z, f(r.klinB));
      L.t(16, y0 + 1, `Klíny – 4 dvojice (${V.nazevM(m)})`, 3, 'l', 0, { b: true });
      L.odstavec(14 + sK + 4, y0 + 13 * z, dW * 0.38, `Dvojice se zatlouká z obou stran proti sobě, jejich tloušťka spolu dá ${f(kl)} mm. Tenčí konec ${f(u)} mm. Otvor mezi trámy ${f(r.sedlo + 2 * kl)} mm, hřídel ${f(r.sedlo)} mm.`, 2.6);
    } else L.odstavec(16, L.H - V.OK - 18 * z, dW - 6, `Otvory v hřídeli: pro trám A ${f(r.S)} × ${f(r.T)} mm, pro trám B ${f(r.S)} × ${f(1.5 * r.T)} mm (o půl tloušťky delší k líci). Nad trám B přijdou z obou stran vložky ${f(r.S)} × ${f(r.T / 2)} mm.`, 2.7);
    return L;
  }

  /* ============================================================ 6 – pastorek ============================================================ */
  function pastorek(p, o) {
    const L = V.novyList(p.vykres.format, o.koliky ? 'Malé kolíkové kolo' : 'Cévník'), z = L.z, s = p.past, v2 = o.volna / 2, e = v2 + s.celo + (o.koliky ? 0 : o.presahCevy), dn = o.koliky ? -v2 : -e, Rd = o.Rc - o.obruc;
    const H = L.H - 25 * z - 34 * z, M = V.meritko(4 * o.Rc + 2 * s.ceva, Math.max(2 * o.Rc, e - dn), L.W - 28 - 118 * z, H - 34 * z);
    // řez osou
    const A = L.pohled(14 + 22 * z + o.Rc * M, 24 * z + 8 * z + (H - 30 * z) / 2 + (e + dn) / 2 * M, M);
    for (const q of o.koliky ? [1] : [-1, 1]) {
      const a = q > 0 ? v2 : -v2 - s.celo, dira = o.cepD / 2, sq = p.h1.d / 2;
      for (const x of [-1, 1]) { const ob = [[x * sq, a], [x * Rd, a], [x * Rd, a + s.celo], [x * sq, a + s.celo]], di = [[x * (o.R1 - dira), a], [x * (o.R1 + dira), a], [x * (o.R1 + dira), a + s.celo], [x * (o.R1 - dira), a + s.celo]]; A.sraf([ob, di], x * q > 0 ? 45 : 45); if (o.obruc) A.c([[x * Rd, a + 0.25 * s.celo], [x * o.Rc, a + 0.25 * s.celo], [x * o.Rc, a + 0.75 * s.celo], [x * Rd, a + 0.75 * s.celo]], 'obrys', true, '#000'); }
      A.c([[-Rd, a], [Rd, a], [Rd, a + s.celo], [-Rd, a + s.celo]], 'silna', true);
    }
    const presH = 8 / M, sq = p.h1.d / 2; A.obdelnik(-sq, dn - presH, sq, e + presH, 'obrys', BILA);
    for (const x of [-1, 1]) { const cx = x * o.R1; if (o.koliky) A.obdelnik(cx - o.r, -v2, cx + o.r, v2 + s.celo, 'obrys', BILA); else { A.obdelnik(cx - o.cepD / 2, -e, cx + o.cepD / 2, e, 'obrys', BILA); if (o.cepD < s.ceva) A.obdelnik(cx - o.r, -v2, cx + o.r, v2, 'obrys', BILA); } A.c([[cx, dn - 4 / M], [cx, e + 4 / M]], 'osa'); }
    A.c([[0, dn - presH - 4 / M], [0, e + presH + 4 / M]], 'osa');
    A.kh(-o.R1, o.R1, dn, -14 * z, `Ø ${f(2 * o.R1)}`); A.kh(-o.Rc, o.Rc, dn, -20 * z, `Ø ${f(2 * o.Rc)}`, o.koliky ? v2 : -v2 - s.celo);
    A.kv(-v2, v2, -o.Rc, -7 * z, f(o.volna), o.koliky ? -o.R1 - o.r : -Rd, -Rd); A.kv(v2, v2 + s.celo, -o.Rc, -7 * z, f(s.celo), -Rd); if (!o.koliky) A.kv(-e, e, -o.Rc, -15 * z, f(2 * e), -o.R1 - o.cepD / 2);
    L.nadpisPohledu(A.X(0), 24 * z, 'Řez osou', M);
    // plán čela
    const xB = 14 + 22 * z + 2 * o.Rc * M + 26 * z + o.Rc * M, B = L.pohled(xB, A.Y((e + dn) / 2), M);
    B.k(0, 0, o.Rc, 'silna', BILA); if (o.obruc) B.k(0, 0, Rd, 'tenka'); hridelPrurez(B, p.h1); B.k(0, 0, o.R1, 'osa');
    for (let i = 0; i < o.N1; i++) { const a = 2 * PI * i / o.N1, [x, y] = bod(o.R1, a); B.k(x, y, o.cepD / 2, 'obrys', BILA); B.c([bod(o.R1 - o.cepD * 0.7, a), bod(o.R1 + o.cepD * 0.7, a)], 'osa'); }
    B.osy(0, 0, o.Rc); B.kh(-p.h1.d / 2, p.h1.d / 2, -o.Rc, -7 * z, (p.h1.tvar === 'kulaty' ? 'Ø ' : '') + f(p.h1.d), 0);
    const u = 2 * PI / o.N1, b1 = bod(o.R1, 0), b2 = bod(o.R1, u); B.ks(b1, b2, (o.Rc - o.R1 * Math.cos(u / 2)) * M + 6 * z, `${f(o.tetivaCev, 2)} (${o.N1}×)`);
    B.od(...bod(o.R1 + o.cepD / 2, u * Math.max(1, Math.round(o.N1 * 0.62))), -10 * z - (o.Rc - o.R1) * M, 8 * z, `${o.N1}× Ø ${f(o.cepD)}`);
    L.nadpisPohledu(xB, 24 * z, o.koliky ? 'Kotouč – vrtací plán' : 'Čelo – vrtací plán (2 ks)', M);
    // céva
    const xC = L.W - 14 - 24 * z, C = L.misto([xC - 26 * z, 30 * z, 50 * z, H - 8 * z], [-o.r, dn, o.r, e], [16 * z, 6 * z, 8 * z, 12 * z], M * 1.0001 > 1 ? M : V.meritko(s.ceva, e - dn, 22 * z, H - 30 * z));
    if (!o.koliky && o.cepD < s.ceva) { C.obdelnik(-o.cepD / 2, -e, o.cepD / 2, e, 'silna', BILA); C.obdelnik(-o.r, -v2, o.r, v2, 'silna', BILA); C.kh(-o.cepD / 2, o.cepD / 2, e, 5 * z, `Ø ${f(o.cepD)}`); C.kv(-v2, v2, -o.r, -6 * z, f(o.volna)); } else C.obdelnik(-o.r, dn, o.r, e, 'silna', BILA);
    C.c([[0, dn - 3 / C.M], [0, e + 3 / C.M]], 'osa'); C.kh(-o.r, o.r, dn, -6 * z, `Ø ${f(s.ceva)}`, !o.koliky && o.cepD < s.ceva ? -v2 : dn); C.kv(dn, e, -o.r, -13 * z, f(e - dn), o.koliky ? -o.r : -o.cepD / 2);
    L.nadpisPohledu(C.X(0), 24 * z, o.koliky ? `Kolík (${o.N1} ks)` : `Céva (${o.N1} ks)`, C.M);
    const sir = L.W - 2 * V.OK - 128 * z - 12; let y = L.H - V.OK - 20 * z;
    y = L.odstavec(15, y, sir, `${o.koliky ? 'Kolíky' : 'Cévy'}: ${K.DREVA[s.drevo].nazev}. ${o.koliky ? 'Kotouč' : 'Čela'}: ${K.DREVA[s.dreveCela].nazev}.${o.obruc ? ` Obruč ${f(0.5 * s.celo)} × ${f(o.obruc)} mm z pásoviny.` : ''}`, 2.7) + 1;
    L.odstavec(15, y, sir, o.koliky ? 'Kolíky zalepte, volný konec lehce zaoblete.' : `Čela vrtejte sešroubovaná k sobě. Mezi čely musí zůstat ${f(o.volna)} mm. Cévy se nelepí, aby šly vyměnit.`, 2.7);
    return L;
  }

  /* ============================================================ 7 – hřídele ============================================================ */
  function hridele(p, o) {
    const L = V.novyList(p.vykres.format, 'Hřídele'), z = L.z, k = p.kolo;
    const rad = [{ h: p.h2, z: o.h2z, nazev: 'Hřídel kola', kolo: [-k.B, 0], popis: o.loukote ? 'kolo' : 'kotouč' }, { h: p.h1, z: o.h1z, nazev: 'Hřídel pastorku' }];
    const vh = (L.H - 25 * z - 32 * z) / 2;
    rad.forEach((r, i) => {
      const d = r.h.d, jm = i ? 'h1' : 'h2', R0 = rozsah(p, o, jm), st = o.st, A = L.misto([14, 22 * z + i * vh, (L.W - 28) * 0.7, vh], [st ? R0[0] : r.z[0], -d / 2, st ? R0[1] : r.z[1], d / 2], [18 * z, 16 * z, 10 * z, 24 * z]);
      if (st) { for (const c of st.cepy[jm]) { A.obdelnik(c.z0, -c.r, c.z1, c.r, 'obrys', BILA); if (c.mat === 'kov') { const u = D.zaraz(o, jm, c.r), s = Math.abs(c.z1 - r.z[0]) < 0.01 ? 1 : -1, x = s > 0 ? r.z[0] : r.z[1]; A.c([[x, -c.r], [x + s * u, -c.r], [x + s * u, c.r], [x, c.r]], 'skryta'); } } A.c([[r.z[0], -d / 2], [r.z[0], d / 2]], 'silna').c([[r.z[1], -d / 2], [r.z[1], d / 2]], 'silna'); }
      for (const y of [-d / 2, d / 2]) A.c([[r.z[0], y], [r.z[1], y]], 'silna');
      if (r.h.tvar === 'osmihran') { const q = d / 2 * Math.tan(PI / 8); for (const y of [-q, q]) A.c([[r.z[0], y], [r.z[1], y]], 'tenka'); }
      if (st) for (const c of st.krky[jm]) { A.obdelnik(c.z0, -d / 2 - 1 / A.M, c.z1, d / 2 + 1 / A.M, 'zadna', BILA); A.obdelnik(c.z0, -c.r, c.z1, c.r, 'obrys', BILA); for (const x of [c.z0, c.z1]) A.c([[x, -d / 2], [x, d / 2]], 'silna'); A.od((c.z0 + c.z1) / 2, -c.r, 6 * z, (d / 2 - c.r) * A.M + 14 * z, `krk Ø ${f(2 * c.r)} × ${f(c.z1 - c.z0)}`); }
      A.c([[(st ? R0[0] : r.z[0]) - 5 / A.M, 0], [(st ? R0[1] : r.z[1]) + 5 / A.M, 0]], 'osa');
      if (st) { A.kh(r.z[0], r.z[1], -d / 2, -19 * z, f(r.z[1] - r.z[0])); st.cepy[jm].forEach((c, j) => { const vl = Math.abs(c.z1 - r.z[0]) < 0.01, x = vl ? c.z0 : c.z1; A.kv(-c.r, c.r, x, (vl ? -5 : 5) * z, `Ø ${f(2 * c.r)}`); A.kh(c.z0, c.z1, d / 2, 6 * z, f(c.z1 - c.z0), c.r); void j; }); }
      else for (const x of r.z) { const q = 2 / A.M; A.c([[x, -d / 2 - q], [x, -2 * q], [x + q, -q], [x - q, q], [x, 2 * q], [x, d / 2 + q]], 'tenka'); }
      const pas = (a, b, t, od = 6) => { for (const x of [a, b]) A.c([[x, -d / 2], [x, d / 2]], 'skryta'); A.kh(a, b, -d / 2, -od * z, f(b - a)); L.t(A.X((a + b) / 2), A.Y(d / 2) - 2.5 * z, t, 2.6, 'c'); };
      if (i === 0) {
        if (o.loukote && o.ram.typ === 'pruchozi') {
          const q = o.ram; A.obdelnik(-k.B, -q.S / 2, -k.B + q.T, q.S / 2, 'obrys', BILA); A.c([[-k.B, -d / 2], [-k.B, d / 2]], 'skryta').c([[-k.B + 1.5 * q.T, -d / 2], [-k.B + 1.5 * q.T, d / 2]], 'skryta');
          A.kh(-k.B, -k.B + q.T, -d / 2, -6 * z, f(q.T), -q.S / 2); A.kh(-k.B, -k.B + 1.5 * q.T, -d / 2, -13 * z, f(1.5 * q.T)); A.kv(-q.S / 2, q.S / 2, r.z[1], 8 * z, f(q.S), -k.B + q.T);
          L.t(A.X(-k.B / 2), A.Y(d / 2) - 2.5 * z, 'otvory pro ramena', 2.6, 'c');
        } else pas(-k.B, o.loukote ? -k.B + o.ram.T : 0, o.loukote ? 'kříž ramen' : 'kotouč');
      } else {
        const v2 = o.volna / 2, c = p.past.celo; pas(v2, v2 + c, o.koliky ? 'kotouč' : 'čelo'); if (!o.koliky) { pas(-v2 - c, -v2, 'čelo'); A.kh(-v2, v2, -d / 2, -6 * z, f(o.volna)); }
      }
      const B = L.pohled(14 + (L.W - 28) * 0.86, A.Y(0), Math.min(A.M, V.meritko(2 * K.opsany(r.h), 2 * K.opsany(r.h), (L.W - 28) * 0.18, vh - 34 * z))), R = K.opsany(r.h);
      if (r.h.tvar === 'kulaty') { B.sraf([Array.from({ length: 60 }, (_, j) => [d / 2 * Math.cos(PI * j / 30), d / 2 * Math.sin(PI * j / 30)])]); B.k(0, 0, d / 2, 'silna'); } else { B.sraf([obrysH(r.h)]); B.c(obrysH(r.h), 'silna', true); }
      B.osy(0, 0, R); B.kh(-d / 2, d / 2, -d / 2, -8 * z, (r.h.tvar === 'kulaty' ? 'Ø ' : '') + f(d)); if (r.h.tvar === 'osmihran') { const q = d / 2 * Math.tan(PI / 8); B.kv(-q, q, d / 2, 7 * z, f(2 * q)); }
      L.nadpisPohledu(A.X((r.z[0] + r.z[1]) / 2), 22 * z + i * vh + 3 * z, r.nazev, A.M); L.nadpisPohledu(B.X(0), 22 * z + i * vh + 3 * z, 'Průřez', B.M);
    });
    const w = L.W - 2 * V.OK - 128 * z - 12, y = L.odstavec(15, L.H - V.OK - 19 * z, w, o.st ? (o.st.cepy.h2.concat(o.st.cepy.h1).some(c => c.mat === 'kov') ? V.pre('Čárkovaně je část železného čepu zaražená do hřídele.') + ' ' : '') + V.pre(`Dřevo: ${K.DREVA[K.drevoHridele(p)].nazev}, bez dřeně, konce stáhnout obručí proti trhání.`) : `Délku, ložiska a čepy určí stavba, výkres ukazuje jen místa kol. Dřevo: ${K.DREVA[K.drevoHridele(p)].nazev}, bez dřeně, konce stáhnout obručí proti trhání.`, 2.7);
    if (o.sila.M2 > 0) L.odstavec(15, y + 1, w, `Krouticí moment kola ${f(o.sila.M2, 0)} Nm, pastorku ${f(o.sila.M1, 0)} Nm.`, 2.7);
    return L;
  }

  /* ============================================================ 8, 9 – kusovník a postup ============================================================ */
  function kusovnikListy(p, o, meta) {
    const kus = D.kusovnik(p, o), A4 = p.vykres.format === 'A4', na = A4 ? 21 : 27, jeden = A4 ? 17 : 23, out = [];   // tabulka se souhrnem na posledním listu
    const n = kus.length > jeden ? Math.min(na, kus.length - 5) : 0;
    if (n) { const L = V.novyList(p.vykres.format, 'Kusovník'); kusTabulka(L, kus.slice(0, n)); out.push(L); }
    out.push(kusovnikList(p, o, meta, kus.slice(n), kus)); return out;
  }
  function kusTabulka(L, kus) {
    const z = L.z, W = L.W - 28, s = [0.05, 0.19, 0.06, 0.07, 0.1, 0.2, 0.14, 0.19].map(x => x * W);
    return L.tabulka(14, 22 * z, s.map((x, i) => ({ s: x, a: [0, 2, 3].includes(i) ? 'c' : 'l' })), [['Poz.', 'Díl', 'Ks', 'Zásoba', 'Materiál', 'Čistý rozměr (mm)', 'Hrubý řez (mm)', 'Poznámka']].concat(kus.map(x => [String(x.poz), x.nazev, String(x.ks), x.zasoba ? `+${x.zasoba}` : '', x.drevo, x.cisty, x.hruby, x.pozn])), { v: L.format === 'A4' ? 7 : 8, h: 2.8 }) + 9 * z;
  }
  function kusovnikList(p, o, meta, cast, kus) {
    const L = V.novyList(p.vykres.format, 'Kusovník a řezivo'), z = L.z; let y = cast.length ? kusTabulka(L, cast) : 26 * z;
    const m = D.rezivo(kus), klice = Object.keys(m);
    L.t(14, y, 'Řezivo', 3.4, 'l', 0, { b: true });
    const y2 = L.tabulka(14, y + 3 * z, [{ s: 50 * z }, { s: 34 * z, a: 'r' }, { s: 44 * z, a: 'r' }], [['Dřevo', 'Hrubý řez (m³)', 'S prořezem 40 % (m³)']].concat(klice.map(q => [q, f(m[q], 4), f(m[q] * 1.4, 4)])), { v: 6 });
    let yy = y; const xx = 14 + 138 * z, ww = L.W - 14 - xx, hm = meta.hmotnost;
    for (const t of [hm ? V.pre(`Vyschlé dřevo váží asi ${f(hm.drevo, hm.drevo < 10 ? 1 : 0)} kg.`) + (hm.kov > 0.05 ? ' ' + V.pre(`Železo asi ${f(hm.kov, hm.kov < 10 ? 1 : 0)} kg.`) : '') + ' ' + V.pre(o.st ? 'Počítá se i stolice.' : 'Hřídele se počítají jen v nakreslené délce.') : '', o.st ? 'Hrubý řez má přídavek na opracování. Rozložení na fošny a hranoly je v nářezovém plánu.' : 'Hrubý řez má přídavek na opracování. Hřídele v součtu nejsou, jejich délku určí stavba.', 'Palce, cévy a kolíky štípejte, neřežte napříč léty. Do zásoby dělejte aspoň desetinu.']) if (t) yy = L.odstavec(xx, yy, ww, t, 2.7) + 1.5;
    void y2; return L;
  }
  function postupListy(p, o) {
    const kroky = D.postup(p, o), out = []; let L, x, y, sl;
    const novy = () => { L = V.novyList(p.vykres.format, out.length ? 'Postup stavby (pokračování)' : 'Postup stavby'); out.push(L); sl = 0; x = 15; y = 24 * L.z; };
    const w = () => (L.W - 30 - 10) / 2, dno = () => L.H - V.OK - (sl === 1 ? 25 * L.z + 4 : 5);
    const vyska = (t, h, s) => { let r = 1, rad = ''; const hz = h * L.z; for (const q of String(t).split(' ')) { const n = rad ? rad + ' ' + q : q; if (V.sirkaTextu(n, hz) > s && rad) { r++; rad = q; } else rad = n; } return r * hz * 1.45; };
    const misto = v => { if (y + v > dno()) { if (sl === 0) { sl = 1; x = 15 + w() + 10; y = 24 * L.z; } else novy(); } };
    novy(); let c = 1;
    for (const s of kroky) {
      misto(10 * L.z + vyska(s.kroky[0], 2.9, w() - 7 * L.z)); y += 2 * L.z; L.t(x, y, s.nadpis, 3.5, 'l', 0, { b: true }); y += 6 * L.z;
      for (const t of s.kroky) { misto(vyska(t, 2.9, w() - 7 * L.z)); L.t(x, y, `${c++}.`, 2.9); y = L.odstavec(x + 7 * L.z, y, w() - 7 * L.z, t, 2.9) + 1.2 * L.z; }
      y += 2.5 * L.z;
    }
    return out;
  }


  /* ============================================================ stolice ============================================================ */
  const krat = (T, v) => T.mista.map(q => v(q.m));
  /** Obrys trámu v průmětu: osy = indexy souřadnic rámu [vodorovná, svislá], hl = hloubka pro pořadí kreslení. */
  function prumety(T, osy, hlOsa) {
    const roh = T.obrys ? T.obrys.flatMap(([x, y]) => [[x, y, 0], [x, y, T.h]]) : [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1 ? T.L : 0, i & 2 ? T.b : 0, i & 4 ? T.h : 0]);
    return krat(T, m => {
      const R = q => [0, 1, 2].map(j => m[j] * q[0] + m[4 + j] * q[1] + m[8 + j] * q[2] + m[12 + j]), B = roh.map(R), hl = B.reduce((a, q) => a + q[hlOsa], 0) / B.length;
      if (T.obrys && Math.abs(m[8 + osy[0]]) < 0.5) return { hl, b: T.obrys.map(([x, y]) => R([x, y, 0])).map(q => osy.map(j => q[j])) };
      const u = B.map(q => q[osy[0]]), v = B.map(q => q[osy[1]]), a = Math.min(...u), b = Math.max(...u), c = Math.min(...v), d = Math.max(...v);
      return { hl, b: [[a, c], [b, c], [b, d], [a, d]] };
    });
  }
  function stoliceSestava(p, o) {
    const L = V.novyList(p.vykres.format, 'Stolice – sestava'), z = L.z, st = o.st, t = st.t, k = p.kolo, kr = o.celni ? o.R2 + o.ha : Math.max(o.Ro, o.R2 + o.b / 2), r1 = rozsah(p, o, 'h1'), r2 = rozsah(p, o, 'h2');
    const hore = Math.max(st.vrch, o.celni ? o.a + o.Rc : o.zc + r1[1]), xm = Math.max(kr, st.w + 1.2 * t), zl = Math.min(st.zMin, r2[0], o.celni ? -k.B / 2 + r1[0] : 0, st.klika ? st.klika.z - st.klika.tl - st.klika.drz : 0), zp = Math.max(st.zMax, r2[1]);
    const okr = { l: 40 * z, m: 40 * z, p: 20 * z, n: 8 * z, d: 28 * z }, sir = L.W - 28, vys = L.H - 20 - 25 * z - 14 * z;
    const M = V.meritko(2 * xm + zp - zl, hore - st.zem, sir - okr.l - okr.m - okr.p, vys - okr.n - okr.d), vol = sir - okr.l - okr.m - okr.p - (2 * xm + zp - zl) * M, y0 = 22 * z + okr.n + (vys - okr.n - okr.d - (hore - st.zem) * M) / 2 + hore * M;
    const A = L.pohled(14 + okr.l + vol * 0.4 + xm * M, y0, M), B = L.pohled(14 + okr.l + vol * 0.6 + 2 * xm * M + okr.m - zl * M, y0, M);
    const nakresli = (P, osy, hlOsa, sm, navic) => { const X = st.tramy.flatMap(T => prumety(T, osy, hlOsa).map(q => ({ hl: q.hl * sm, f: () => P.c(q.b, 'obrys', true, BILA) }))).concat(navic); X.sort((a, b) => a.hl - b.hl).forEach(q => q.f()); };
    const zem = P => { const a = P === A ? -xm - 0.6 * t : zl - 0.6 * t, b = P === A ? xm + 0.6 * t : zp + 0.6 * t; P.c([[a, st.zem], [b, st.zem]], 'silna'); };
    // od pastorku: kolo jen obrysem, aby byl rám čitelný
    nakresli(A, [0, 1], 2, 1, [
      { hl: -k.B, f: () => { A.k(0, 0, kr, 'tenka', BILA); if (o.loukote) A.k(0, 0, o.Ri, 'tenka'); A.k(0, 0, o.R2, 'osa'); hridelPrurez(A, p.h2, 'tenka'); } },
      { hl: o.celni ? 0 : o.s + o.R1 - 0.1, f: () => { if (o.celni) A.k(0, o.a, o.Rc, 'tenka', BILA); else { const c = p.past.celo, v = o.volna / 2; for (const q of cepyH(p, o, 'h1')) A.obdelnik(-q.r, o.zc + q.z0, q.r, o.zc + q.z1, 'obrys', BILA); A.obdelnik(-p.h1.d / 2, o.zc + o.h1z[0], p.h1.d / 2, o.zc + o.h1z[1], 'obrys', BILA); A.obdelnik(-o.Rc, o.koliky ? o.zc - v : o.zc - v - c, o.Rc, o.zc + v + c, 'tenka', BILA); if (!o.koliky) A.c([[-o.Rc, o.zc - v], [o.Rc, o.zc - v]], 'tenka'); A.c([[-o.Rc, o.zc + v], [o.Rc, o.zc + v]], 'tenka'); } } },
    ]);
    // čepy a díry v ložiskách předního stojanu
    const pr = st.stojany[0]; for (const q of pr.lz) A.k(0, q.y, q.l.r, 'obrys', BILA);
    for (const q of pr.svisle || []) for (const s of [-1, 1]) A.c([[s * st.rP, q.dole ? q.y - q.hl : q.y], [s * st.rP, q.dole ? q.y : q.y + st.hp]], 'skryta');
    A.osy(0, 0, kr); if (o.celni) A.osy(0, o.a, o.Rc); zem(A);
    // z boku
    nakresli(B, [2, 1], 0, -1, [{ hl: 0, f: () => {
      B.obdelnik(o.h2z[0], -p.h2.d / 2, o.h2z[1], p.h2.d / 2, 'obrys', BILA); for (const q of cepyH(p, o, 'h2')) B.obdelnik(q.z0, -q.r, q.z1, q.r, 'obrys', BILA);
      if (st.klika) { const q = st.klika; B.obdelnik(q.z - q.tl, -q.bw / 2, q.z, q.Rk + q.bw / 2, 'obrys', BILA); B.obdelnik(q.z - q.tl - q.drz, q.Rk - q.rd, q.z - q.tl, q.Rk + q.rd, 'obrys', BILA); }
      B.obdelnik(0, o.celni ? -kr : -o.R2 - o.b / 2, o.celni ? -k.B : o.s + o.ha, o.celni ? kr : o.R2 + o.b / 2, 'tenka', BILA); if (!o.celni) B.obdelnik(-k.B, -o.Ro, 0, o.Ro, 'tenka', BILA); if (o.st.krky.h2.length) for (const q of o.st.krky.h2) B.obdelnik(q.z0, -q.r, q.z1, q.r, 'obrys', BILA);
      const v = o.volna / 2, c = p.past.celo, cx = o.celni ? -k.B / 2 : o.s + o.R1, d1 = p.h1.d / 2, ob = (x, za, zb, s) => (o.celni ? B.obdelnik(cx + za, o.a - x, cx + zb, o.a + x, s, BILA) : B.obdelnik(cx - x, o.zc + za, cx + x, o.zc + zb, s, BILA));
      ob(d1, o.h1z[0], o.h1z[1], 'obrys'); for (const q of cepyH(p, o, 'h1')) ob(q.r, q.z0, q.z1, 'obrys'); ob(o.R1 + o.r, -v, v, 'tenka'); for (const s of o.koliky ? [1] : [-1, 1]) ob(o.Rc, s > 0 ? v : -v - c, s > 0 ? v + c : -v, 'tenka');
    } }]);
    B.c([[Math.min(zl, st.zMin) - 3 / M, 0], [zp + 3 / M, 0]], 'osa'); if (o.celni) B.c([[st.zMin, o.a], [st.zMax, o.a]], 'osa'); else B.c([[pr.z, st.zem], [pr.z, hore + 3 / M]], 'osa'); for (const s of st.stojany.slice(o.celni ? 0 : 1)) B.c([[s.z, st.zem], [s.z, s.vrch + 1.4 * t]], 'osa'); zem(B);
    // kóty
    A.kh(-st.w, st.w, st.zem, -7 * z, f(2 * st.w)); A.kh(-st.w - t / 2, st.w + t / 2, st.zem, -13.5 * z, f(2 * st.w + t));
    const vys2 = [...new Set([-st.zem].concat(pr.pric.map(q => q.dole - st.zem), o.celni ? [o.a - st.zem] : [], [st.vrch - st.zem]).filter(x => x > 0).map(x => Math.round(x * 10) / 10))].sort((a, b) => a - b), pop = x => (Math.abs(x + st.zem) < 0.06 ? 'osa kola ' : o.celni && Math.abs(x - o.a + st.zem) < 0.06 ? 'osa pastorku ' : '');
    vys2.forEach((x, i) => A.kv(st.zem, st.zem + x, -xm, -(6 + 5.8 * i) * z, pop(x) + f(x), -xm, -st.w - t / 2));
    const Z = st.stojany.map(s => s.z).sort((a, b) => a - b); for (let i = 1; i < Z.length; i++) B.kh(Z[i - 1], Z[i], st.zem, -7 * z, f(Z[i] - Z[i - 1])); B.kh(st.zMin, st.zMax, st.zem, -13.5 * z, f(st.delka)); if (!o.celni) B.kh(-k.B, st.stojany[0].z, st.zem, -20 * z, f(st.stojany[0].z + k.B), -o.Ro); else B.kh(-k.B, 0, st.zem, -20 * z, f(k.B), -kr);
    // pozice
    const T = (id, i = 0) => st.tramy.filter(q => q.id === id)[i], stred = (q, i, osy) => { const b = prumety(q, osy, 0)[i].b; return [0, 1].map(j => b.reduce((a, x) => a + x[j], 0) / b.length); }, xp = A.X(xm) + 10 * z, cA = [];
    for (const id of ['pricnikH', 'pricnikP', 'pricnikD', 'pricka']) for (const q of st.tramy.filter(x => x.id === id)) { const i = q.mista.findIndex(y => Math.abs(y.m[14] - pr.z - t / 2) < 0.1); if (i >= 0) { const c = stred(q, i, [0, 1]); cA.push([c[0] + 0.33 * q.L, c[1], q.poz]); } }
    { const q = st.loziska.find(x => x.z === pr.z); if (q) cA.push([q.l.sirka * 0.36, q.y - q.l.hs * 0.5, st.tramy.find(x => x.id === 'lozisko').poz]); }
    const sl = st.tramy.find(q => q.id === 'sloupek' && q.predni); cA.push([st.w, st.zp + sl.L * 0.2, sl.poz]);
    const radky = (P, C, x) => { C.sort((a, b) => b[1] - a[1]); const ys = C.map(c => P.Y(c[1])); for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + 8.5 * z); const pres = ys[ys.length - 1] - P.Y(st.zem); if (pres > 0) ys.forEach((_, i) => { ys[i] -= pres; }); C.forEach((c, i) => P.poz(c[0], c[1], x, ys[i], c[2])); };
    radky(A, cA, xp);
    const cB = [[st.zMax - 0.3 * t, st.zp - t / 2, T('prah').poz], [st.zMax - 0.4 * t - 0.42 * st.e, st.zp + 0.36 * st.e, T('vzpera').poz]];
    radky(B, cB, B.X(zp) + 11 * z);
    { const C = []; const zz = st.stojany.filter(s => s.s < 1); if (!o.celni) zz.slice(0, 1).forEach(s => { const q = st.tramy.find(x => x.id === 'pricnikZ'), u = st.tramy.filter(x => x.id === 'sloupek' && !x.predni)[0]; C.push([s.z, s.vrch + s.pric.find(x => x.horni).hb * 0.6, q.poz], [s.z, st.zp + s.H * 0.45, u.poz]); }); if (st.klika) C.push([st.klika.z - st.klika.tl / 2, st.klika.Rk * 0.6, '17a']); if (C.length) radky(B, C, B.X(zl) - 9 * z); }
    L.meritka.push(M); const yn = L.H - V.OK - 25 * z - 6 * z; L.t(A.X(0), yn, 'Pohled od pastorku', 3, 'c', 0, { b: true }); L.t(B.X((zl + zp) / 2), yn, 'Pohled z boku', 3, 'c', 0, { b: true });
    let y = L.H - V.OK - 20 * z; const w = L.W - 2 * V.OK - 128 * z - 12; y = L.odstavec(15, y, w, `Kolo a cévník jsou nakreslené jen tence. Trámy ${f(t)} × ${f(t)} mm, ${K.DREVA[p.ulozeni.drevo].nazev}. Celá stolice ${f(st.sirka, 0)} × ${f(st.delka, 0)} mm, výška ${f(st.vyska, 0)} mm.`, 2.7) + 1;
    L.odstavec(15, y, w, 'Horní příčníky se nelepí. Leží na čepech sloupků a snímají se, když se vkládají hřídele.', 2.7);
    return L;
  }

  /** Poznámka k trámu: rozměry čepů, dlabů a děr. */
  function popisTramu(p, o, T) {
    const t = o.st.t, c3 = f(o.st.cT), c7 = f(t - 2 * o.st.mz), out = [], r = q => (q[1] - q[0]);
    if (T.id === 'sloupek') { out.push(`Čepy ${c3} × ${c7} mm: dole ${f(-T.cepy[0][0])}, nahoře ${f(r(T.cepy[1]))} mm.`); if (T.rezy.length) out.push(`Dlaby ${c3} × ${f(r(T.rezy[0]))} mm skrz${T.rezy.some(q => Math.abs(r(q) - r(T.rezy[0])) > 0.05) ? `, pro rozpěru jen ${f(Math.min(...T.rezy.map(r)))} mm` : ''}.`); }
    else if (T.id === 'prah') out.push(`Dlaby shora ${c3} × ${c7} mm, hluboké ${f(t - T.rezy[0][4])} mm.`);
    else if (T.horni) out.push(`Dlaby zespodu ${c3} × ${c7} mm, hluboké ${f(T.rezy[0][5])} mm.`);
    else out.push(`Čepy ${c3} × ${f(T.cepy[0][5] - T.cepy[0][4])} mm procházejí sloupkem.`);
    for (const d of T.diry) out.push(d.osa === 'z' && d.od > 0 ? `Díra Ø ${f(2 * d.r)} mm shora, hluboká ${f(d.do - d.od)} mm.` : `Díra Ø ${f(2 * d.r)} mm skrz.`);
    return out.map(V.pre).join(' ');   // překládá se po větách
  }
  /** Trám ve dvou pohledech se základnovými kótami od osazení; box = [x, y, šířka, výška] na listu. */
  function tram(L, p, o, T, box) {
    const z = L.z, [bx, by, bw, bh] = box, x0 = Math.min(0, ...T.cepy.map(q => q[0])), x1 = Math.max(T.L, ...T.cepy.map(q => q[1]));
    L.t(bx, by + 4 * z, `${T.poz}  ${V.pre(T.nazev)} – ${V.pre(`${T.mista.length} ks`)}`, 3, 'l', 0, { b: true, max: bw * 0.62 });
    const yN = L.odstavec(bx, by + 8.6 * z, bw - 4, popisTramu(p, o, T), 2.5) - 1.5 * z;
    const st = [...new Set(T.rezy.map(q => q[0]).concat(T.diry.map(d => d.c[0]), [T.L]).map(x => Math.round(x * 100) / 100))].sort((a, b) => a - b), kot = 5.6 * z, mez = 5 * z, sz = Math.max(0, ...T.cepy.length ? [5 * z] : [0]);
    const vol = bh - (yN - by) - sz - 3 * z - mez - st.length * kot - 5 * z, M = V.meritko(x1 - x0, T.b + T.h, bw - 30 * z, vol), X0 = bx + 15 * z + (bw - 30 * z - (x1 - x0) * M) / 2 - x0 * M;
    const yA = yN + sz + 2 * z + T.h * M, yB = yA + mez + T.b * M, A = L.pohled(X0, yA, M), B = L.pohled(X0, yB, M);
    L.meritka.push(M); L.t(bx + bw - 4, by + 4 * z, `(${V.nazevM(M)})`, 2.5, 'r');
    for (const q of T.cepy) { A.obdelnik(q[0], q[4], q[1], q[5], 'obrys', BILA); B.obdelnik(q[0], q[2], q[1], q[3], 'obrys', BILA); }
    A.obdelnik(0, 0, T.L, T.h, 'silna', BILA); B.obdelnik(0, 0, T.L, T.b, 'silna', BILA);
    for (const q of T.rezy) { A.obdelnik(q[0], Math.max(0, q[4]), q[1], Math.min(T.h, q[5]), q[2] <= 0.01 ? 'obrys' : 'skryta'); B.obdelnik(q[0], q[2], q[1], q[3], q[5] >= T.h - 0.01 ? 'obrys' : 'skryta'); }
    for (const d of T.diry) {
      const [x, y] = d.c; if (d.osa === 'y') { A.k(x, y, d.r, 'obrys', BILA); A.osy(x, y, d.r); for (const s of [-1, 1]) B.c([[x + s * d.r, 0], [x + s * d.r, T.b]], 'skryta'); B.c([[x, -2 / M], [x, T.b + 2 / M]], 'osa'); }
      else { B.k(x, y, d.r, 'obrys', BILA); B.osy(x, y, d.r); A.c([[x - d.r, d.do], [x - d.r, d.od], [x + d.r, d.od], [x + d.r, d.do]], 'skryta'); A.c([[x, -2 / M], [x, T.h + 2 / M]], 'osa'); }
    }
    if (T.cepy.length) for (const q of T.cepy) A.kh(q[0], q[1], T.h, 4.5 * z, f(q[1] - q[0]), q[5], q[5]);
    A.kv(0, T.h, x0, -5 * z, f(T.h), 0); B.kv(0, T.b, x0, -5 * z, f(T.b), 0);
    st.forEach((x, i) => B.kh(0, x, 0, -(4.5 * z + i * kot), f(x)));
  }
  function vzpera(L, o, T, box) {
    const z = L.z, [bx, by, bw, bh] = box; L.t(bx, by + 4 * z, `${T.poz}  ${V.pre(T.nazev)} – ${V.pre(`${T.mista.length} ks`)}`, 3, 'l', 0, { b: true }); L.odstavec(bx, by + 8.6 * z, bw - 4, `Tloušťka ${f(T.h)} mm, konce seříznuté pod 45°. Na prahu i sloupku začíná ${f(o.st.e)} mm od rohu.`, 2.5);
    const A = L.misto([bx, by + 14 * z, bw, bh - 14 * z], [0, 0, T.L, T.b], [16 * z, 8 * z, 10 * z, 14 * z]); L.meritka.push(A.M); L.t(bx + bw - 4, by + 4 * z, `(${V.nazevM(A.M)})`, 2.5, 'r');
    A.c(T.obrys, 'silna', true, BILA); A.kh(0, T.L, 0, -6 * z, f(T.L)); A.kh(T.b, T.L - T.b, T.b, 4 * z, f(T.L - 2 * T.b)); A.kv(0, T.b, 0, -7 * z, f(T.b), 0, T.b);
  }
  function lozisko(L, p, o, S, W, box) {
    const z = L.z, [bx, by, bw, bh] = box, d = S.diry[0], lw = S.L, t = S.b; L.t(bx, by + 4 * z, `${S.poz}, ${W.poz}  ${V.pre('Ložisko')} – ${V.pre(`${S.mista.length} ks`)}`, 3, 'l', 0, { b: true, max: bw * 0.7 });
    L.odstavec(bx, by + 8.6 * z, bw - 4, V.pre(`Díra Ø ${f(2 * d.r)} mm, vrtat v sevřené dvojici. Žlábek vytřít lojem s grafitem.`) + (S.krk ? ' ' + V.pre('Pro krk hřídele.') : ''), 2.5);
    const A = L.misto([bx, by + 14 * z, bw * 0.98, bh - 14 * z], [0, -S.h, lw + t + 0.5 * t, W.h], [18 * z, 4 * z, 14 * z, 14 * z]), x2 = lw + 0.5 * t; L.meritka.push(A.M); L.t(bx + bw - 4, by + 4 * z, `(${V.nazevM(A.M)})`, 2.5, 'r');
    const obl = (a, b) => Array.from({ length: 25 }, (_, i) => { const u = a + (b - a) * i / 24; return [lw / 2 + d.r * Math.cos(u), d.r * Math.sin(u)]; });
    A.c([[0, -S.h], [lw, -S.h], [lw, 0]].concat(obl(0, -PI), [[0, 0]]), 'silna', true, BILA); A.c([[0, W.h], [lw, W.h], [lw, 0]].concat(obl(0, PI), [[0, 0]]), 'silna', true, BILA);
    A.obdelnik(x2, -S.h, x2 + t, 0, 'silna', BILA); A.obdelnik(x2, 0, x2 + t, W.h, 'silna', BILA); for (const s of [-1, 1]) A.c([[x2, s * d.r], [x2 + t, s * d.r]], 'skryta');
    A.osy(lw / 2, 0, d.r); A.kv(-S.h, 0, 0, -6 * z, f(S.h)); A.kv(0, W.h, 0, -6 * z, f(W.h)); A.kh(0, lw, -S.h, -7 * z, f(lw)); A.kh(x2, x2 + t, -S.h, -7 * z, f(t));
  }
  function klika(L, p, o, box) {
    const z = L.z, [bx, by, bw, bh] = box, q = o.st.klika, h = q.bw / 2, x2 = q.Rk + q.bw + 0.6 * q.bw; L.t(bx, by + 4 * z, `17a, 17b  ${V.pre('Klika')}`, 3, 'l', 0, { b: true });
    L.odstavec(bx, by + 8.6 * z, bw - 4, `Rameno tlusté ${f(q.tl)} mm, na hřídeli zajistit kolíkem napříč. Držadlo zalepit.`, 2.5);
    const A = L.misto([bx, by + 14 * z, bw * 0.98, bh - 14 * z], [-h, -h, x2 + q.tl + q.drz, h], [14 * z, 5 * z, 8 * z, 14 * z]); L.meritka.push(A.M); L.t(bx + bw - 4, by + 4 * z, `(${V.nazevM(A.M)})`, 2.5, 'r');
    A.obdelnik(-h, -h, q.Rk + h, h, 'silna', BILA); A.k(0, 0, p.h2.d / 2, 'obrys').k(q.Rk, 0, q.rd, 'obrys'); A.osy(0, 0, p.h2.d / 2); A.osy(q.Rk, 0, q.rd); A.obdelnik(x2, -q.rd, x2 + q.tl + q.drz, q.rd, 'silna', BILA);
    A.kh(0, q.Rk, -h, -6 * z, f(q.Rk), 0); A.kv(-h, h, -h, -6 * z, f(q.bw)); A.kh(x2, x2 + q.tl + q.drz, -h, -6 * z, f(q.tl + q.drz), -q.rd); A.od(p.h2.d / 2 * 0.7, p.h2.d / 2 * 0.7, 3 * z, -(h - p.h2.d * 0.35) * A.M - 3 * z, `Ø ${f(p.h2.d)}`); A.kv(-q.rd, q.rd, x2 + q.tl + q.drz, 4 * z, `Ø ${f(2 * q.rd)}`);
  }
  function stoliceDily(p, o) {
    const st = o.st, out = [], tr = st.tramy.slice().sort((a, b) => parseInt(a.poz, 10) - parseInt(b.poz, 10) || String(a.poz).localeCompare(String(b.poz))), X = [];
    for (const T of tr) { if (T.id === 'viko') continue; if (T.id === 'vzpera') X.push((L, b) => vzpera(L, o, T, b)); else if (T.id === 'lozisko') { const W = tr.find(q => q.id === 'viko' && Math.abs(q.L - T.L) < 1e-6 && q.diry[0].r === T.diry[0].r); X.push((L, b) => lozisko(L, p, o, T, W, b)); } else X.push((L, b) => tram(L, p, o, T, b)); }
    if (st.klika) X.push((L, b) => klika(L, p, o, b));
    const nr = p.vykres.format === 'A4' ? 2 : 3;
    for (let i = 0; i < X.length; i += 2 * nr) { const L = V.novyList(p.vykres.format, i ? 'Stolice – díly (pokračování)' : 'Stolice – díly'), z = L.z, w = (L.W - 32) / 2, h = (L.H - 21 * z - 25 * z - 13) / nr; X.slice(i, i + 2 * nr).forEach((fce, j) => fce(L, [16 + (j % 2) * w, 21 * z + Math.floor(j / 2) * h, w, h])); out.push(L); }
    return out;
  }

  /* ============================================================ přípravky ============================================================ */
  /** Tvary přípravků 1:1: měrka palce (negativ hlavy), dělicí šablona na tři palce, příložník na výšku, pevné kružítko. */
  function tvaryPripravku(p, o) {
    const P = o.p, pr = o.prof.body, v = Math.max(0.15, 0.004 * P), out = {};
    { const y0 = -Math.min(o.s, 0.45 * P), x = o.t0 + Math.max(8, 0.35 * P), yh = o.ha + Math.max(6, 0.22 * P), b = pr.map(([h, t]) => [t + v, h]), e = b[b.length - 1];
      out.merka = { v, prvky: [{ b: [[-x, y0], [-o.t0 - v, y0]].concat(b.map(([a, h]) => [-a, h]), [[-e[0], o.ha + v], [e[0], o.ha + v]], b.slice().reverse(), [[o.t0 + v, y0], [x, y0], [x, yh], [-x, yh]]), z: true }, { b: [[0, y0], [0, yh]], s: 'osa' }, { b: [[-x, 0], [-o.t0 - v, 0]], s: 'tenka' }, { b: [[o.t0 + v, 0], [x, 0]], s: 'tenka' }], bb: [-x, y0, x, yh] }; }
    { const kr = Math.max(4, 0.28 * P), q = [], a1 = 2 * PI / o.N2; let bb;
      if (o.celni) { const d = o.Ro * a1, x = 1.5 * d + 0.12 * P, y = o.bs / 2 + kr; q.push({ b: [[-x, -y], [x, -y], [x, y], [-x, y]], z: true }); for (const i of [-1, 0, 1]) { if (o.kulaty) q.push({ k: [i * d, 0, o.ts / 2] }); else q.push({ b: [[i * d - o.ts / 2, -o.bs / 2], [i * d + o.ts / 2, -o.bs / 2], [i * d + o.ts / 2, o.bs / 2], [i * d - o.ts / 2, o.bs / 2]], z: true }); q.push({ b: [[i * d, -y], [i * d, y]], s: 'osa' }); } q.push({ b: [[-x, 0], [x, 0]], s: 'osa' }); bb = [-x, -y, x, y]; out.delici = { d, sir: o.bs + 2 * kr }; }
      else { const u = 1.5 * a1 + 0.1 * P / o.R2, r0 = o.R2 - o.bs / 2 - kr, r1 = Math.min(o.Ro, o.R2 + o.bs / 2 + kr), obl = (r, a, b) => Array.from({ length: 25 }, (_, i) => bod(r, a + (b - a) * i / 24)); q.push({ b: obl(r1, -u, u).concat(obl(r0, u, -u)), z: true }, { b: obl(o.R2, -u, u), s: 'osa' });
        for (const i of [-1, 0, 1]) { const a = i * a1, c = Math.cos(a), s = Math.sin(a), na = ([x, y]) => [x * c + y * s, -x * s + y * c]; if (o.kulaty) q.push({ k: [...bod(o.R2, a), o.ts / 2] }); else q.push({ b: [[-o.ts / 2, o.R2 - o.bs / 2], [o.ts / 2, o.R2 - o.bs / 2], [o.ts / 2, o.R2 + o.bs / 2], [-o.ts / 2, o.R2 + o.bs / 2]].map(na), z: true }); q.push({ b: [bod(r0, a), bod(r1, a)], s: 'osa' }); }
        const X = q[0].b.map(k => k[0]), Y = q[0].b.map(k => k[1]); bb = [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; out.delici = { d: o.tetivaPalcu, sir: r1 - r0, r0, r1 }; }
      Object.assign(out.delici, { prvky: q, bb }); }
    { const s2 = (o.kulaty ? 2 * o.t0 : o.b) / 2 + 0.15 * P, n = Math.max(8, 0.45 * P), v2 = o.s + o.ha, d = Math.max(6, 0.35 * P); out.priloznik = { v: v2, s: 2 * s2, prvky: [{ b: [[-s2 - n, 0], [-s2, 0], [-s2, v2], [s2, v2], [s2, 0], [s2 + n, 0], [s2 + n, v2 + d], [-s2 - n, v2 + d]], z: true }], bb: [-s2 - n, 0, s2 + n, v2 + d] }; }
    { const a = o.tetivaPalcu, b = o.tetivaCev, x = Math.max(a, b) / 2 + 0.2 * P, y = Math.max(5, 0.16 * P), r = P >= 25 ? 1.5 : 0.75; out.kruzitko = { a, b, prvky: [{ b: [[-x, -2 * y], [x, -2 * y], [x, 2 * y], [-x, 2 * y]], z: true }].concat([[-a / 2, y], [a / 2, y], [-b / 2, -y], [b / 2, -y]].map(([m, n]) => ({ k: [m, n, r] }))), bb: [-x, -2 * y, x, 2 * y], y, r }; }
    return out;
  }
  function pripravky(p, o) {
    const L = V.novyList(p.vykres.format, 'Dílenské přípravky'), z = L.z, T = tvaryPripravku(p, o), w = (L.W - 32) / 2, h = (L.H - 21 * z - 25 * z - 13) / 2;
    const misto = (i, nazev, text, Q, okr) => {
      const x = 16 + (i % 2) * w, y = 21 * z + Math.floor(i / 2) * h; L.t(x, y + 4 * z, nazev, 3.1, 'l', 0, { b: true }); const y2 = L.odstavec(x, y + 9 * z, w - 6, text, 2.6);
      const A = L.misto([x, y2, w - 4, y + h - y2], Q.bb, okr.map(q => q * z), 2); L.meritka.push(A.M); L.t(x + w - 6, y + 4 * z, `(${V.nazevM(A.M)})`, 2.5, 'r');
      for (const q of Q.prvky) if (q.k) A.k(q.k[0], q.k[1], q.k[2], q.s || 'obrys', q.s ? null : BILA); else A.c(q.b, q.s || (q === Q.prvky[0] ? 'silna' : 'obrys'), !!q.z, q === Q.prvky[0] ? BILA : null); return A;
    };
    { const q = T.merka, A = misto(0, 'Měrka palce', `Z plechu nebo překližky 3–4 mm. Hotový palec do ní zapadne po čáru roztečné kružnice; proti světlu nesmí být vidět mezera větší než ${f(Math.max(0.3, 0.01 * o.p), 1)} mm.`, q, [12, 6, 12, 14]); A.kh(-o.t0 - q.v, o.t0 + q.v, q.bb[1], -6 * z, f(2 * (o.t0 + q.v))); A.kv(0, o.ha + q.v, q.bb[2], 6 * z, f(o.ha + q.v), q.bb[2], o.prof.body[o.prof.body.length - 1][1] + q.v); }
    { const q = T.delici, y0 = q.bb[1], A = misto(1, 'Dělicí šablona', o.celni ? 'Z ohebné překližky nebo plechu, ohne se po obvodu věnce. Dvě okna se nasadí na hotové otvory, třetí ukáže další.' : 'Krajním oknem se nasadí na hotový otvor, ostatní ukážou další dva. Rysku veďte po roztečné kružnici, po celém obvodu musí vyjít.', q, [16, 6, 12, 14]);
      if (o.celni) { A.kh(-q.d, 0, y0, -5 * z, f(q.d, 2), y0); A.kh(0, q.d, y0, -5 * z, f(q.d, 2), y0); A.kv(-q.sir / 2, q.sir / 2, q.bb[0], -6 * z, f(q.sir)); } else { const a1 = 2 * PI / o.N2; A.ks(bod(o.R2, 0), bod(o.R2, a1), (q.r1 - o.R2 * Math.cos(a1 / 2)) * A.M + 3 * z, f(q.d, 2)); A.od(...bod(q.r0, -a1 * 1.1), -4 * z, 7 * z, `R ${f(q.r0)}`); A.od(...bod(q.r0, a1 * 1.1), 4 * z, 7 * z, `R ${f(q.r1)} / R ${f(o.R2)}`); } }
    { const q = T.priloznik, A = misto(2, 'Příložník na výšku palců', o.celni ? 'Přiloží se na věnec přes palec. Dotkne-li se špičky dřív než věnce, palec je vysoký.' : 'Přiloží se na čelo věnce přes palec. Dotkne-li se špičky dřív než věnce, palec je vysoký.', q, [14, 5, 14, 14]); A.kv(0, q.v, q.bb[0], -5 * z, f(q.v), q.bb[0], -q.s / 2); A.kh(-q.s / 2, q.s / 2, 0, -6 * z, f(q.s)); }
    { const q = T.kruzitko, A = misto(3, 'Pevné kružítko', `Lať se dvěma páry hrotů (hřebíky Ø ${f(2 * q.r)} mm). Horní pár odměřuje palce na kružnici ${f(o.R2)} mm, dolní díry pro ${o.koliky ? 'kolíky' : 'cévy'} na kružnici ${f(o.R1)} mm.`, q, [12, 12, 12, 12]); A.kh(-q.a / 2, q.a / 2, q.bb[3], 4 * z, f(q.a, 2), q.y); A.kh(-q.b / 2, q.b / 2, q.bb[1], -5 * z, f(q.b, 2), -q.y); }
    L.odstavec(16, L.H - V.OK - 14 * z, L.W - 2 * V.OK - 128 * z - 14, 'Měrka palce a dělicí šablona jsou v PDF šablon v měřítku 1 : 1.', 2.7);
    return L;
  }

  /* ============================================================ nářezový plán ============================================================ */
  function narezListy(p, o) {
    const G = D.narez(p, o, D.kusovnik(p, o)), out = [], maxD = Math.max(...G.flatMap(g => g.tyce.map(t => t.delka))); let L, y;
    const novy = () => { L = V.novyList(p.vykres.format, out.length ? 'Nářezový plán (pokračování)' : 'Nářezový plán'); out.push(L); y = 22 * L.z; if (out.length === 1) y = L.odstavec(14, y + 2 * L.z, L.W - 28, `Díly v hrubých rozměrech poskládané na řezivo dlouhé ${f(p.vykres.rezivo)} mm. Čísla v pruzích jsou pozice z kusovníku a délky v mm. Kotouče a čela se slepují z desek zvlášť.`, 2.7) + 2 * L.z; };
    novy(); const z = L.z, x0 = 14 + 13 * z, sw = L.W - 28 - 13 * z - 44 * z, vr = 5.2 * z, dno = () => L.H - V.OK - 25 * z - 4;
    const metr = x => `${f(x / 1000, 2)} m`;
    for (const g of G) {
      let i = 0; const hlava = pok => { L.t(14, y + 3.4 * z, `${V.pre(g.drevo)} ${f(g.s)} × ${f(g.t)} mm${pok ? '' : ` – ${V.pre(`${g.ks} ks, celkem ${f(g.metru, 1)} m`)}`}`, 3, 'l', 0, { b: true }); y += 5 * z; };
      if (y + 5 * z + vr + 2 > dno()) novy(); hlava(false);
      for (const T of g.tyce) {
        if (y + vr > dno()) { novy(); hlava(true); }
        L.t(14, y + vr * 0.7, `${T.ks}×`, 2.7); const m = sw / maxD, w = T.delka * m; let x = x0;
        for (const u of T.useky) { const s = u.l * u.n * m; L.c([[x, y], [x + s, y], [x + s, y + vr], [x, y + vr]], 'obrys', true, BILA); if (u.l * m > 1.2) for (let j = 1; j < u.n; j++) L.c([[x + u.l * m * j, y], [x + u.l * m * j, y + vr]], 'tenka'); const txt = `${u.poz}${u.n > 1 ? ` (${u.n}×)` : ''} ${f(u.l)}`, st = V.sirkaTextu(txt, 2.5 * z); if (st < s - 1) { L.prvky.push({ t: 'l', b: [[x + s / 2 - st / 2 - 0.5, y + 0.5], [x + s / 2 + st / 2 + 0.5, y + 0.5], [x + s / 2 + st / 2 + 0.5, y + vr - 0.5], [x + s / 2 - st / 2 - 0.5, y + vr - 0.5]], s: 'zadna', z: true, v: BILA }); L.t(x + s / 2, y + vr * 0.68, txt, 2.5, 'c'); } else if (V.sirkaTextu(String(u.poz), 2.1 * z) < s - 0.4) L.t(x + s / 2, y + vr * 0.66, String(u.poz), 2.1, 'c'); x += s; }
        L.c([[x, y], [x0 + w, y], [x0 + w, y + vr], [x, y + vr]], 'pomocna', true); if (x0 + w - x > 6) L.sraf([[[x, y], [x0 + w, y], [x0 + w, y + vr], [x, y + vr]]], 45, 3.4);
        const uz = T.delka - T.zbytek; L.t(x0 + sw + 2, y + vr * 0.7, uz < 0.7 * T.delka ? `z ${metr(T.delka)} stačí ${metr(uz)}` : metr(T.delka), 2.5, 'l', 0, { max: 42 * z });
        y += vr + 1.4 * z; void i;
      }
      y += 2.6 * z;
    }
    return out;
  }

  function listy(p, o, meta = {}) {
    const S = [sestava(p, o, meta), kolo(p, o)];
    if (o.loukote) S.push(loukote(p, o));
    S.push(palec(p, o)); if (o.loukote) S.push(ramena(p, o));
    S.push(pastorek(p, o), hridele(p, o)); if (o.st) { D.kusovnik(p, o); S.push(stoliceSestava(p, o), ...stoliceDily(p, o)); }
    S.push(pripravky(p, o), ...kusovnikListy(p, o, meta), ...narezListy(p, o), ...postupListy(p, o));
    S.forEach((L, i) => V.ramecek(L, { projekt: p.nazev || 'Dřevěný mlýnský převod', kdo: p.vykres.kdo, cislo: i + 1, celkem: S.length, datum: meta.datum, pomer: `${o.N2} : ${o.N1}` }));
    return S;
  }

  /* ============================================================ šablony 1:1 ============================================================ */
  function sablony(p, o, jen) {
    const T = [], pr = o.prof.body, h0 = -o.s - o.hloubka - o.presah;
    const uu = pr.map(([h, t]) => [t, h]).concat(pr.slice().reverse().map(([h, t]) => [-t, h])), dt = o.ts / 2;
    const pal = { id: 'palec', nazev: o.kulaty ? 'Kolík palečného kola' : 'Palec – bok a šířka', prvky: [{ b: [[-dt, h0], [dt, h0], [dt, -o.s], [o.t0, -o.s]].concat(uu, [[-o.t0, -o.s], [-dt, -o.s]]), z: true }, { b: [[0, h0], [0, o.ha]], s: 'osa' }, { b: [[-o.t0 - 6, 0], [o.t0 + 6, 0]], s: 'osa' }, { b: [[-dt, -o.s - o.hloubka], [dt, -o.s - o.hloubka]], s: 'pomocna' }] };
    if (!o.kulaty) { const x = o.t0 + 12 + o.b / 2, b2 = o.b / 2, bs = o.bs / 2; pal.prvky.push({ b: [[x - bs, h0], [x + bs, h0], [x + bs, -o.s], [x + b2, -o.s], [x + b2, o.ha], [x - b2, o.ha], [x - b2, -o.s], [x - bs, -o.s]], z: true }, { b: [[x, h0], [x, o.ha]], s: 'osa' }, { b: [[x - b2, 0], [x + b2, 0]], s: 'osa' }, { b: [[x - bs, -o.s - o.hloubka], [x + bs, -o.s - o.hloubka]], s: 'pomocna' }); if (o.presah) pal.prvky.push({ k: [x, -o.s - o.hloubka - p.palec.kolik / 2, p.palec.kolik / 2] }); }
    T.push(pal);
    if (o.loukote) for (const l of o.louk) {
      const t = tvarLoukote(o, l.palcu), q = [{ b: t.obrys, z: true }]; if (!o.celni) q.push({ b: t.roztec, s: 'osa' });
      for (const d of t.dlab) { q.push(d.k ? { k: d.k, s: 'tenka' } : { b: d.b, z: true, s: 'tenka' }, { b: [bod(o.Ri, d.a), bod(o.Ro, d.a)], s: 'osa' }); }
      T.push({ id: 'loukot' + l.palcu, nazev: `Loukoť na ${l.palcu} palců (${l.kusu} ks)`, prvky: q });
    } else if (!o.celni) {
      const q = [{ k: [0, 0, o.Ro] }, { k: [0, 0, o.R2], s: 'osa' }];
      for (let i = 0; i < o.N2; i++) { const a = (i + 0.5) * 2 * PI / o.N2, c = Math.cos(a), s = Math.sin(a), na = ([u, v]) => [u * c + v * s, -u * s + v * c]; q.push(o.kulaty ? { k: [...bod(o.R2, a), o.ts / 2] } : { b: [[-o.ts / 2, o.R2 - o.bs / 2], [o.ts / 2, o.R2 - o.bs / 2], [o.ts / 2, o.R2 + o.bs / 2], [-o.ts / 2, o.R2 + o.bs / 2]].map(na), z: true }, { b: [bod(o.R2 - o.bs / 2 - 3, a), bod(o.R2 + o.bs / 2 + 3, a)], s: 'osa' }); }
      q.push(p.h2.tvar === 'kulaty' ? { k: [0, 0, p.h2.d / 2] } : { b: obrysH(p.h2), z: true }, { b: [[-10, 0], [10, 0]], s: 'osa' }, { b: [[0, -10], [0, 10]], s: 'osa' });
      T.push({ id: 'kotouc', nazev: 'Kotouč kola', prvky: q });
    } else {
      // čelní plný kotouč: pohled na bok s osami děr po obvodu
      const q = [{ k: [0, 0, o.Ro] }]; for (let i = 0; i < o.N2; i++) { const a = (i + 0.5) * 2 * PI / o.N2; q.push({ b: [bod(o.Ro - o.hloubka, a), bod(o.Ro, a)], s: 'osa' }); }
      q.push(p.h2.tvar === 'kulaty' ? { k: [0, 0, p.h2.d / 2] } : { b: obrysH(p.h2), z: true }, { b: [[-10, 0], [10, 0]], s: 'osa' }, { b: [[0, -10], [0, 10]], s: 'osa' });
      T.push({ id: 'kotouc', nazev: 'Kotouč kola – osy děr', prvky: q });
    }
    const q = [{ k: [0, 0, o.Rc - o.obruc] }, { k: [0, 0, o.R1], s: 'osa' }];
    for (let i = 0; i < o.N1; i++) { const a = 2 * PI * i / o.N1, [x, y] = bod(o.R1, a); q.push({ k: [x, y, o.cepD / 2] }, { b: [[x - 4, y], [x + 4, y]], s: 'tenka' }, { b: [[x, y - 4], [x, y + 4]], s: 'tenka' }); }
    q.push(p.h1.tvar === 'kulaty' ? { k: [0, 0, p.h1.d / 2] } : { b: obrysH(p.h1), z: true }, { b: [[-10, 0], [10, 0]], s: 'osa' }, { b: [[0, -10], [0, 10]], s: 'osa' });
    T.push({ id: 'celo', nazev: o.koliky ? 'Kotouč malého kola' : 'Čelo cévníku (2 ks)', prvky: q });
    const pp = tvaryPripravku(p, o); T.push({ id: 'merka', nazev: 'Měrka palce', prvky: pp.merka.prvky }, { id: 'delici', nazev: 'Dělicí šablona', prvky: pp.delici.prvky });
    return jen ? T.filter(t => t.id === jen) : T;
  }

  const API = { listy, sablony, koloZepredu, pastorekZboku, tvarLoukote };
  if (uzel) module.exports = API; else window.DPREV_LISTY = API;
})();
