/* Peristaltické čerpadlo – stavba dílů přes manifold-3d (bez DOM, běží i v node). Volá ji jadro.js: PERI.postav(w, p, volby).
   Většina dílů se staví v poloze sestavy (viz jadro.js) a do tiskové polohy se jen otočí:
   - skříň: dnem na podložce; kapsa, dráha, přívody i odtok jsou otevřené nahoru, zahloubení pod hlavy se zužuje dolů (nahoře široké),
   - rotor: kotoučem dolů, zahloubení hlav zespodu je kužel 45°, sloupky a náboj svisle nahoru,
   - horní kotouč, víko a klička: vnější stranou dolů; kladky lemem dolů; nožky naležato na boku (otvory = kapky).
   Nikde není vodorovný strop ani tenký sloupek. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const PISMO = () => (uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO);
  const segmenty = r => Math.max(32, Math.min(200, Math.ceil(2 * Math.PI * r / 0.8 / 4) * 4));   // tětiva ≤ 0,8 mm
  const PI = Math.PI;

  /* ---------------- nástroje ---------------- */
  /** Body mnohoúhelníku opsaného kružnici r (n stran, vrcholy v polovině kroku → plochy na osách). */
  function kruhBody(r, cx = 0, cy = 0, n = segmenty(r)) {
    const ro = r / Math.cos(Math.PI / n);
    return Array.from({ length: n }, (_, i) => { const a = (i + 0.5) * 2 * Math.PI / n; return [cx + ro * Math.cos(a), cy + ro * Math.sin(a)]; });
  }
  /** Body obdélníku se zaoblenými rohy (proti směru hodinových ručiček). */
  function obdBody(x0, y0, x1, y1, r, n) {
    r = Math.max(0, Math.min(r, (x1 - x0) / 2 - 1e-3, (y1 - y0) / 2 - 1e-3));
    if (r < 0.05) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const B = [];
    n = n || Math.max(4, Math.ceil(r * 2));   // vrstvy jednoho hullu musí mít stejné n (stejné úhly) – jinak zkroucené plošky strmější než 45°
    const roh = (cx, cy, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + Math.PI / 2 * i / n; B.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
    roh(x1 - r, y0 + r, -Math.PI / 2); roh(x1 - r, y1 - r, 0); roh(x0 + r, y1 - r, Math.PI / 2); roh(x0 + r, y0 + r, Math.PI);
    return B;
  }
  function nastroje(w, kk) {
    const { Manifold: M, CrossSection: CS } = w;
    const N = {
      M, CS, kk, w,
      cs: polys => kk(new CS(polys, 'Positive')),
      vysunZ: (cs, z0, z1) => kk(kk(cs.extrude(Math.abs(z1 - z0))).translate([0, 0, Math.min(z0, z1)])),
      valec: (r, z0, z1, x = 0, y = 0) => N.vysunZ(N.cs([kruhBody(r, x, y)]), z0, z1),
      /** Komolý kužel (hull dvou kružnic) – náběhy a sražení. */
      kuzel: (r0, z0, r1, z1, x = 0, y = 0) => {
        const n = segmenty(Math.max(r0, r1));
        return kk(M.hull(kruhBody(r0, x, y, n).map(q => [q[0], q[1], z0]).concat(kruhBody(r1, x, y, n).map(q => [q[0], q[1], z1]))));
      },
      /** Deska se zaoblenými rohy a sraženými hranami dole (cB) a nahoře (cT) – hull vrstev obrysu. */
      deska: (ob, r, z0, z1, cB, cT) => {
        const [x0, y0, x1, y1] = ob, H = z1 - z0;
        if (cB + cT > H - 0.2) { const k = Math.max(0, H - 0.2) / (cB + cT); cB *= k; cT *= k; }
        r = Math.max(r, cB, cT);   // roh aspoň jako sražení: vrstvy jsou soustředné oblouky → kužel 45°, ne strmější plošky
        const n = Math.max(4, Math.ceil(r * 2));
        const vrstva = (c, z) => obdBody(x0 + c, y0 + c, x1 - c, y1 - c, r - c, n).map(q => [q[0], q[1], z]);
        const pts = [];
        if (cB > 0.02) pts.push(...vrstva(cB, z0), ...vrstva(0, z0 + cB)); else pts.push(...vrstva(0, z0));
        if (cT > 0.02) pts.push(...vrstva(0, z1 - cT), ...vrstva(cT, z1)); else pts.push(...vrstva(0, z1));
        return kk(M.hull(pts));
      },
      /** Kotouč se sraženými hranami dole a nahoře. */
      deskaKruh: (r, z0, z1, cB, cT) => N.rotacni([[0, z0], [r - cB, z0], [r, z0 + cB], [r, z1 - cT], [r - cT, z1], [0, z1]]),
      spoj: arr => { const a = arr.filter(Boolean); return a.length === 1 ? a[0] : kk(M.union(a)); },
      rozdil: (a, arr) => { const b = arr.filter(Boolean); return b.length ? kk(M.difference([a, ...b])) : a; },
      /** Rotační těleso z profilu [[r, z]…] (proti směru hodinových ručiček v rovině r–z); mnohoúhelník opsaný
          jako kruhBody (plochy na osách) – jeden kus místo sjednocení válců a kuželů (rychlejší booleovské operace). */
      rotacni: profil => {
        const n = segmenty(Math.max(...profil.map(q => q[0]))), k = 1 / Math.cos(Math.PI / n);
        return kk(kk(N.cs([profil.map(([r, z]) => [r * k, z])]).revolve(n)).rotate([0, 0, 180 / n]));
      },
    };
    return N;
  }

  /** Text (jednotahové písmo pantografu) jako průřez tahů; mapa(u, v, sirka) → [x, y]. */
  function textCS(N, s, h, mapa) {
    const P2 = PISMO(), t = P2.text(s, h), rr = Math.max(0.42, h * 0.085), cary = [];
    for (const l of t.cary) for (let i = 1; i < l.length; i++) {
      const A = mapa(l[i - 1][0], l[i - 1][1], t.sirka), B = mapa(l[i][0], l[i][1], t.sirka);
      cary.push(N.kk(N.CS.hull([N.cs([kruhBody(rr, A[0], A[1], 12)]), N.cs([kruhBody(rr, B[0], B[1], 12)])])));
    }
    return cary.length ? N.kk(N.CS.union(cary)) : null;
  }
  /** Ražená čísla 1…n na místa (x, y) do plochy z = zh. */
  function cisla(N, m, mista, h, zh) {
    const cs = [];
    mista.forEach(([x, y], i) => { const c = textCS(N, String(i + 1), h, (u, v, w) => [x + u - w / 2, y - h / 2 + v]); if (c) cs.push(c); });
    return cs.length ? N.rozdil(m, [N.vysunZ(N.kk(N.CS.union(cs)), zh - 0.6, zh + 1)]) : m;
  }
  /** Tuhý pohyb bodů: řádky matice R (vlastní otočení) a posun t. */
  function pohni(P, R, t) {
    const Q = new Float32Array(P.length);
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) Q[i + k] = R[k][0] * P[i] + R[k][1] * P[i + 1] + R[k][2] * P[i + 2] + t[k];
    return Q;
  }
  const E3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], OBRAT = [[1, 0, 0], [0, -1, 0], [0, 0, -1]], NALEZATO = [[0, 1, 0], [0, 0, 1], [1, 0, 0]];
  /** Šestihran (klíč ok) jako obrys; plocha kolmo na osu x. */
  const sestihran = (ok, x = 0, y = 0) => Array.from({ length: 6 }, (_, i) => { const a = (i + 0.5) * PI / 3, r = ok / 2 / Math.cos(PI / 6); return [x + r * Math.cos(a), y + r * Math.sin(a)]; });
  /** Zápustná hlava: válec průchozí + kužel 90°; plocha = z, kam hlava lícuje, smer +1 = hlava se zužuje nahoru. */
  function zapust(N, S, z, smer, zKonec, x, y, volno = 1, dira) {
    const rd = (dira || S.dira) / 2, rh = S.hlava / 2, z1 = z + smer * 0.3, z2 = z1 + smer * (rh - rd);
    const P = smer > 0 ? [[0, z - volno], [rh, z - volno], [rh, z1], [rd, z2], [rd, zKonec], [0, zKonec]]
      : [[0, zKonec], [rd, zKonec], [rd, z2], [rh, z1], [rh, z + volno], [0, z + volno]];
    return N.kk(N.rotacni(P).translate([x, y, 0]));
  }
  /** Vodorovná díra poloměru r od bodu A směrem a (rad v rovině xy), délka L; kapka má špičku nahoru. */
  function vodorovna(N, r, A, a, L, kapka) {
    const v = N.kk(N.cs([G.obrysDiry(r, 32, kapka)]).extrude(L));   // osa z, špička +y
    return N.kk(N.kk(N.kk(v.rotate([90, 0, 0])).rotate([0, 0, a * 180 / PI + 90])).translate(A));
  }

  /* ---------------- skříň ---------------- */
  /** Pás po tečně pravého přívodu: t0…t1 po délce, q0…q1 od stěny dovnitř; strana −1 = vlevo. */
  function pas(o, strana, t0, t1, q0, q1) {
    const w = K0(o), P = (t, q) => { const x = o.Rt * w.c - t * w.s - q * w.c, y = -o.Rt * w.s - t * w.c + q * w.s; return [strana * x, y]; };
    const b = [P(t0, q0), P(t1, q0), P(t1, q1), P(t0, q1)];
    let A = 0; for (let i = 0; i < 4; i++) { const u = b[i], v = b[(i + 1) % 4]; A += u[0] * v[1] - v[0] * u[1]; }
    return A < 0 ? b.reverse() : b;
  }
  const K0 = o => ({ c: Math.cos(o.beta), s: Math.sin(o.beta) });
  /** Půdorys prostoru hadičky a kladek: oblouk dráhy + kruh obálky kladek + začátky přívodů, ostré výběžky zaoblené. */
  function dutina(N, o) {
    const n = Math.ceil(segmenty(o.Rt) * o.A / (2 * PI)), ro = o.Rt / Math.cos(o.A / n / 2), B = [];
    const w = K0(o);
    B.push([o.Rt * w.c, -o.Rt * w.s]);
    for (let i = 0; i < n; i++) { const a = -o.beta + o.A * (i + 0.5) / n; B.push([ro * Math.cos(a), ro * Math.sin(a)]); }
    B.push([-o.Rt * w.c, -o.Rt * w.s]);
    const cs = N.kk(N.CS.union([N.cs([B]), N.cs([kruhBody(o.Rf)]), N.cs([pas(o, 1, -0.05, o.t0 + 0.4, 0, o.Wk)]), N.cs([pas(o, -1, -0.05, o.t0 + 0.4, 0, o.Wk)])]));
    return N.kk(N.kk(cs.offset(1.2, 'Round', 2, 48)).offset(-1.2, 'Round', 2, 48));
  }
  function postavSkrin(N, K, p, o) {
    let m = N.deska([-o.X, o.yf, o.X, o.yb], 5, 0, o.zb, 0.4, 0.4);
    if (o.priruba) m = N.spoj([m, ...[-1, 1].map(s => N.deska(s > 0 ? [o.X - 4, -o.usiY, o.X + o.usiS, o.usiY] : [-o.X - o.usiS, -o.usiY, -o.X + 4, o.usiY], 4, 0, o.usiT, 0.4, 0.4))]);
    const rez = [N.vysunZ(dutina(N, o), o.zl, o.zb + 1), N.valec(o.Rp, o.zp, o.zb + 1)];
    for (const s of [1, -1]) rez.push(N.vysunZ(N.cs([pas(o, s, 0, o.tF + 20, 0, o.Wk)]), o.zkan, o.zb + 1));
    if (o.odtok || o.stavak) rez.push(N.vysunZ(N.cs([obdBody(-o.slot / 2, o.yf - 2, o.slot / 2, 0, 0)]), o.odtok ? o.zp : o.zD1 + 1, o.zb + 1));
    m = N.rozdil(m, rez);
    // střed dna: lem proti zatékání k motoru, nebo kluzná plocha rotoru kolem osy
    if (o.rucni) m = N.spoj([m, N.rozdil(N.valec(11.6, o.zp - 0.5, o.zD0), [N.valec(8.2, o.zp - 1, o.zD0 + 1)])]);
    else if (o.rOs > 0) m = N.spoj([m, N.valec(o.rOs + 1.4, o.zp - 0.5, o.zp + 0.9)]);
    // žebírka v přívodech drží hadičku
    if (o.zubDrzeni > 0.03) {
      const cz = o.Rt - o.Wk - 0.65, t1 = Math.sqrt(Math.max(0, o.Rf * o.Rf - cz * cz));   // žebírka až tam, kde je za nimi plná stěna
      const z = [], b = o.tF + Math.min(0, o.Wk * Math.tan(o.beta)) - 2.2, a = Math.min(t1 + 1.8, b), w = K0(o), e = o.zubDrzeni;
      for (const s of [1, -1]) for (let i = 0; i < 3; i++) for (const strana of [0, 1]) {
        const t = a + (b - a) * i / 2, q0 = strana ? o.Wk : 0, sm = strana ? -1 : 1;
        const P = (tt, q) => [s * (o.Rt * w.c - tt * w.s - q * w.c), -o.Rt * w.s - tt * w.c + q * w.s];
        const T = [P(t - 1.4, q0 - sm * 0.6), P(t - 1.4, q0), P(t - 0.3, q0 + sm * e), P(t + 0.3, q0 + sm * e), P(t + 1.4, q0), P(t + 1.4, q0 - sm * 0.6)];
        z.push(N.kk(N.M.hull(T.map(x => [x[0], x[1], o.zkan - 0.3]).concat(T.map(x => [x[0], x[1], o.zb - 0.4])))));
      }
      m = N.spoj([m, ...z]);
    }
    const diry = [];
    if (o.rucni) diry.push(zapust(N, K.SROUBY.M6, 0, 1, o.zD0 + 2, 0, 0));
    else if (o.rOs > 0) diry.push(N.valec(o.rOs, -1, o.zD0 + 1));
    for (const [x, y] of o.otvoryM) diry.push(zapust(N, o.sm, o.zp, -1, -1, x, y, o.zb - o.zp + 1));
    if (o.tv) for (const [x, y] of o.sroubyVika) diry.push(N.valec(o.rv, o.zb - o.hOtvoruVika, o.zb + 1, x, y), N.kuzel(o.rv, o.zb - 0.5, o.rv + 1.5, o.zb + 1, x, y));
    if (o.priruba) for (const [x, y] of o.otvoryU) diry.push(N.valec(o.usiD / 2, -1, o.usiT + 1, x, y));
    return N.rozdil(m, diry);
  }

  /* ---------------- rotor, kladky, víko ---------------- */
  /** Hvězdice rotoru: náboj a plné sloupky mezi kladkami; výběžky užší než 2,4 mm se vynechají. */
  function hvezdice(N, o) {
    const kl = Array.from({ length: o.N }, (_, i) => { const a = 2 * PI * i / o.N; return N.cs([kruhBody(o.r + 1, o.Rc * Math.cos(a), o.Rc * Math.sin(a))]); });
    let cs = N.kk(N.kk(N.CS.difference([N.cs([kruhBody(o.Rs)]), ...kl])).offset(-1.2, 'Round', 2, 48));
    cs = N.kk(cs.offset(1.2, 'Round', 2, 48));
    const casti = cs.decompose(); casti.forEach(c => N.kk(c));
    if (casti.length < 2) return cs;
    const stred = N.cs([kruhBody(1)]);
    return casti.find(c => { const x = N.kk(c.intersect(stred)); return !x.isEmpty(); }) || casti[0];
  }
  const mista = o => Array.from({ length: o.N }, (_, i) => { const a = 2 * PI * i / o.N; return [o.Rc * Math.cos(a), o.Rc * Math.sin(a)]; });
  /** Průřez otvoru na hřídel (plocha míří do +x), v = vůle na průměr. */
  function hridelCS(N, m, v) {
    if (m.tvar === 'sest') return N.cs([sestihran(m.hridel + v)]);
    const k = N.cs([kruhBody((m.hridel + v) / 2)]);
    if (m.tvar !== 'D') return k;
    const x = m.ploska - m.hridel / 2 + v / 2;
    return N.kk(k.intersect(N.cs([[[-50, -50], [x, -50], [x, 50], [-50, 50]]])));
  }
  function postavRotor(N, K, p, o) {
    const rb = o.S.d / 2 + 1.3, al = PI / o.N, um = m => N.kk(m.rotate([0, 0, al * 180 / PI]));
    let m = N.spoj([N.deskaKruh(o.Rd, o.zD0, o.zD1, 0.4, 0.2), N.vysunZ(hvezdice(N, o), o.zD1 - 0.5, o.zb),
      ...mista(o).map(([x, y]) => N.valec(rb, o.zD1 - 0.5, o.zl + o.lem, x, y))]);
    const rez = mista(o).map(([x, y]) => zapust(N, o.S, o.zD0, 1, o.zb + 1, x, y));
    if (o.rucni) {
      const r = (6 + p.vule.cep) / 2, h = 5.2 - o.vz + 0.8;       // kapsa na matici osy, strop kužel 45°
      rez.push(N.rotacni([[0, o.zD0 - 1], [6.4, o.zD0 - 1], [6.4, o.zD0 + h], [r, o.zD0 + h + 6.4 - r], [r, o.zb + 1], [0, o.zb + 1]]));
    } else {
      const v = p.vule.hridel, q = o.rs0;
      rez.push(um(N.vysunZ(hridelCS(N, p.motor, v), o.zD0 - 1, o.zb + 1)));
      rez.push(um(N.vysunZ(N.cs([obdBody(q, -2.9, q + 2.8, 2.9, 0)]), o.zs - 3.4, o.zb + 1)));      // kapsa na matici, otevřená nahoru
      rez.push(vodorovna(N, 1.7, [0, 0, o.zs], al, o.Rt + 2, p.diry !== 'kruh'));
    }
    return N.rozdil(m, rez);
  }
  const patky = (N, o) => mista(o).map(([x, y]) => N.valec(o.S.d / 2 + 1.3, o.zk1, o.zb + 0.5, x, y));
  function postavKotouc(N, K, p, o) {
    const m = N.spoj([N.deskaKruh(o.Rdh, o.zb, o.zb + o.th, 0.2, 0.4), ...patky(N, o)]);
    const rs = Math.min(p.motor.hridel / 2 / (p.motor.tvar === 'sest' ? 0.866 : 1) + 0.8, o.Rc - o.S.dira / 2 - 2);
    return N.rozdil(m, [N.valec(rs, o.zb - 1, o.zb + o.th + 1), ...mista(o).map(([x, y]) => N.valec(o.S.dira / 2, o.zk1 - 1, o.zb + o.th + 1, x, y))]);
  }
  function postavKlicku(N, K, p, o) {
    const a = PI / o.N, R = [o.rameno * Math.cos(a), o.rameno * Math.sin(a)], z0 = o.zr, z1 = o.zr + o.tr, c = 0.6;
    const vr = (r0, r1, z) => kruhBody(r0, 0, 0, 96).concat(kruhBody(r1, R[0], R[1], 48)).map(q => [q[0], q[1], z]);
    const ram = N.kk(N.M.hull([...vr(o.Rdh - c, 11 - c, z0), ...vr(o.Rdh, 11, z0 + c), ...vr(o.Rdh, 11, z1 - c), ...vr(o.Rdh - c, 11 - c, z1)]));
    const m = N.spoj([ram, N.valec(o.Rdh * Math.cos(PI / 96), o.zb, z0 + c + 0.5), ...patky(N, o)]);
    return N.rozdil(m, [N.valec(K.SROUBY.M6.dira / 2, o.zb - 1, z1 + 1), zapust(N, K.SROUBY.M5, z0, 1, z1 + 1, R[0], R[1]),
      ...mista(o).map(([x, y]) => N.valec(o.S.dira / 2, o.zk1 - 1, z1 + 1, x, y))]);
  }
  /** Rukojeť v tiskové poloze (z od 0, kapsa na matici nahoře). */
  function postavRukojet(N, K, p, o) {
    const h = o.hRuk;
    return N.rozdil(N.rotacni([[0, 0], [8, 0], [9.5, 1.5], [9.5, h - 2.5], [7.5, h - 0.5], [7.5, h], [0, h]]),
      [N.valec((5 + p.vule.cep) / 2, -1, h + 1), N.vysunZ(N.cs([sestihran(8.3)]), h - 5.4, h + 1)]);
  }
  /** Kladka nebo plášť v tiskové poloze (z od 0; lem pod ložiskem dole). */
  function postavKladku(N, K, p, o) {
    const e = 0.5, r = o.r, h = o.hr;
    const vnejsi = N.rotacni([[0, 0], [r - e, 0], [r, e], [r, h - e], [r - e, h], [0, h]]);
    if (!o.L) return N.rozdil(vnejsi, [N.valec((o.S.d + p.vule.cep) / 2, -1, h + 1)]);
    const rl = (o.L.D + p.vule.lozisko) / 2;
    return N.rozdil(vnejsi, [N.valec(o.L.D / 2 - 1, -1, h + 1), N.valec(rl, o.lem, h + 1), N.kuzel(rl, h - 0.4, rl + 1.4, h + 1)]);
  }
  function postavViko(N, K, p, o) {
    const z0 = o.zb, z1 = o.zb + o.tv, R = o.Rdh + 1;
    const m = N.deska([-o.X, o.yf, o.X, o.yb], 5, z0, z1, 0.4, 0.4);
    const rez = [o.viko === 'plne' ? N.valec(R, z0 - 1, z0 + o.hKapsa) : N.valec(R, z0 - 1, z1 + 1)];
    for (const [x, y] of o.sroubyVika) rez.push(zapust(N, o.sv, z1, -1, z0 - 1, x, y));
    return N.rozdil(m, rez);
  }

  /* ---------------- nožka, zarážka ---------------- */
  const TN = 6;
  /** Nožka v poloze sestavy pro pravou stranu (levá je stejná, jen posunutá): profil y–z vytažený po x. */
  function postavNozku(N, K, p, o) {
    const y0 = o.nozY, zz = -o.nozVzadu, zp = o.nozVpredu, x0 = o.usiX - 6.5, x1 = o.usiX + 6.5;
    const v = Math.min(22, (o.yf - y0) * 0.8 + 6, o.nozVzadu - TN - 1, zp - 1);
    const tvar = N.kk(N.CS.union([N.cs([obdBody(y0, -TN, o.usiY, 0, 0)]), N.cs([obdBody(y0, zz, y0 + TN, zp, 2)]),
      N.cs([[[y0 + TN - 0.5, -0.5], [y0 + TN + v, -0.5], [y0 + TN - 0.5, v]].reverse()].map(b => plusOr(b))), N.cs([[[y0 + TN - 0.5, -TN - v], [y0 + TN + v, -TN + 0.5], [y0 + TN - 0.5, -TN + 0.5]]].map(b => plusOr(b)))]));
    // tvar je v rovině (y, z) → otočit na osu x: (a, b, c) → (c, a, b)
    let m = N.kk(N.kk(N.kk(tvar.extrude(x1 - x0)).transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 1])).translate([x0, 0, 0]));
    const ob = G.obrysDiry(o.usiD / 2, 32, p.diry !== 'kruh'), L = 40;   // špička k +x (= nahoru při tisku)
    const poZ = N.kk(N.cs([ob.map(([a, b]) => [b, -a])]).extrude(L));
    const poY = N.kk(poZ.rotate([90, 0, 0]));
    const rez = [];
    for (const y of [-1, 1]) rez.push(N.kk(poZ.translate([o.usiX, y * (o.usiY - 6), -L / 2])));
    for (const z of [zz + 8, zp - 8]) rez.push(N.kk(poY.translate([o.usiX, y0 + TN + 12, z])));
    return N.rozdil(m, rez);
  }
  const plusOr = b => { let A = 0; for (let i = 0; i < b.length; i++) { const u = b[i], v = b[(i + 1) % b.length]; A += u[0] * v[1] - v[0] * u[1]; } return A < 0 ? b.slice().reverse() : b; };
  /** Zarážka: rozříznutý kroužek na hadičku (osa z). */
  function postavZarazku(N, K, p, o) {
    const ri = o.D / 2 * 0.94, re = ri + 2.6, h = 8, w = o.D * 0.6;
    return N.rozdil(N.deskaKruh(re, 0, h, 0.4, 0.4), [N.valec(ri, -1, h + 1), N.vysunZ(N.cs([obdBody(0, -w / 2, re + 2, w / 2, 0)]), -1, h + 1)]);
  }

  /* ---------------- kalibrační vzorky ---------------- */
  function kalibrace(N, K, p, o, kk) {
    const vys = [], f = K.fmt;
    for (const r of K.kalibrace(p)) {
      const n = r.hodnoty.length, pozn = `${r.hodnoty.map((x, i) => `${i + 1} = ${f(x, 2)}`).join(', ')} ${r.jednotka}`;
      const pridej = (m, jm, nazev, barva, po) => vys.push(Object.assign(sit(kk, m, jm, nazev, barva || K.BARVY.kalibrace), { rada: r.id, pozn: po || pozn }));
      if (r.id === 'draha') {
        const tb = Math.max(4, K.hloubkaHlavy(o.M) + 1.2), Ri = r.hodnoty.map(x => o.Rc + o.r + 2 * o.s * (1 - x / 100)), Rm = Math.max(...Ri), Ro = Rm + 7;
        const ku = 24 * PI / 180, a0 = PI / 2 + 2.5 * ku, zt = tb + o.td + 0.5 + o.hr + 0.5;   // 1 vlevo … 5 vpravo
        const obl = (R, a, b) => { const q = Math.max(3, Math.ceil(Math.abs(b - a) * R / 0.8)); return Array.from({ length: q + 1 }, (_, i) => { const x = a + (b - a) * i / q; return [R * Math.cos(x), R * Math.sin(x)]; }); };
        const kraj = 0.06;
        const zakl = N.kk(N.CS.union([N.cs([plusOr([[0, 0], ...obl(Ro, a0 + kraj, a0 - 5 * ku - kraj)])]), N.cs([kruhBody(12)])]));
        let m = N.vysunZ(zakl, 0, tb);
        const st = Ri.map((R, i) => N.cs([plusOr([...obl(R / Math.cos(0.4 / R), a0 - i * ku + (i ? 0 : kraj), a0 - (i + 1) * ku - (i === n - 1 ? kraj : 0)), ...obl(Ro, a0 - (i + 1) * ku - (i === n - 1 ? kraj : 0), a0 - i * ku + (i ? 0 : kraj))])]));
        m = N.spoj([m, N.vysunZ(N.kk(N.CS.union(st)), tb - 0.5, zt)]);
        m = N.rozdil(m, [zapust(N, o.S, 0, 1, tb + 1, 0, 0)]);
        const Rt = Ro - 3.1;
        m = cisla(N, m, Ri.map((_, i) => { const a = a0 - (i + 0.5) * ku; return [Rt * Math.cos(a), Rt * Math.sin(a)]; }), 3.4, zt);
        pridej(m, 'kal_draha', 'Kalibrace – oblouk dráhy');
        const ra = Math.min(o.S.hlava / 2 + 1.8, Math.min(...Ri) - o.Rc - 0.6), vr = (c, z) => kruhBody(ra - c, 0, 0, 48).concat(kruhBody(ra - c, o.Rc, 0, 48)).map(q => [q[0], q[1], z]);
        let a = kk(N.M.hull([...vr(0.4, 0), ...vr(0, 0.4), ...vr(0, o.td)]));
        a = N.spoj([a, N.valec(o.S.d / 2 + 1.3, o.td - 0.5, o.td + 0.5 + o.lem, o.Rc, 0)]);
        a = N.rozdil(a, [N.valec(o.S.dira / 2, -1, o.td + 5, 0, 0), zapust(N, o.S, 0, 1, o.td + 5, o.Rc, 0)]);
        pridej(a, 'kal_rameno', 'Kalibrace – rameno s kladkou', K.BARVY.kalibrace2, `střed i kladka na šroubu ${o.M}, stejná kladka jako v čerpadle`);
        continue;
      }
      // lišty s pěti otvory
      const v = r.hodnoty, vm = Math.max(...v);
      const D = r.id === 'hridel' ? p.motor.hridel * (p.motor.tvar === 'sest' ? 1.155 : 1) : r.id === 'lozisko' ? o.L.D : o.rucni ? 6 : o.S.d;
      const pk = Math.max(D + vm + 4, 7), wy = D + vm + 6, ty = 6, H = r.id === 'lozisko' ? o.L.B + 1 : 8;
      const rez = v.map((x, i) => {
        const cx = (i + 0.5) * pk, cy = wy / 2;
        if (r.id === 'hridel') return kk(N.vysunZ(hridelCS(N, p.motor, x), -1, H + 1).translate([cx, cy, 0]));
        if (r.id === 'lozisko') return N.spoj([N.valec(D / 2 - 1, -1, H + 1, cx, cy), N.valec((D + x) / 2, 1, H + 1, cx, cy)]);
        return N.valec((D + x) / 2, -1, H + 1, cx, cy);
      });
      let m = N.rozdil(N.deska([0, -ty, n * pk, wy], 2, 0, H, 0.3, 0.3), rez);
      m = cisla(N, m, v.map((_, i) => [(i + 0.5) * pk, -ty / 2 + 0.3]), 3.6, H);
      pridej(m, 'kal_' + r.id, 'Kalibrace – ' + r.nazev.charAt(0).toLowerCase() + r.nazev.slice(1));
    }
    return vys;
  }

  /* ---------------- kontext náhledu: motor, ložiska, šrouby ---------------- */
  function motorTeleso(N, K, p, o) {
    const T = K.MOTORY[p.pohon].telo, m = p.motor, d = 0.02;
    const telo = T.a ? N.deska([-T.a / 2, -T.a / 2, T.a / 2, T.a / 2], 4, -T.L, -d, 0.5, 0.5) : N.valec(T.D / 2, -T.L, -d, 0, m.posun);
    const os = m.osazeni > 0 ? Math.min(2, o.dno - 0.5) : 0;
    // hřídel zvlášť – točí se s rotorem
    return [os ? N.spoj([telo, N.valec(m.osazeni / 2, -1, os)]) : telo, N.vysunZ(N.kk(hridelCS(N, m, 0).rotate(180 / o.N)), os + 0.02, m.delka)];
  }
  function sroubTeleso(N, S, z0, L, zMat, M) {
    const r = S.d / 2 - 0.02, rh = S.hlava / 2 - 0.25;
    const casti = [N.rotacni([[0, z0], [rh, z0], [r, z0 + rh - r], [r, z0 + L], [0, z0 + L]])];
    if (zMat != null) casti.push(N.vysunZ(N.cs([sestihran(S.ok)]), zMat + 0.02, zMat + (M || S.m)));
    return N.spoj(casti);
  }

  /* ---------------- sestavení ---------------- */
  /** volby: kalibrace, pohledy (průměty a řezy pro výkres), kontext (motor, ložiska, šrouby; výchozí ano),
      telesa(obj) – zavolá se s tělesy v poloze sestavy (testy průniků).
      → {dily: [{…síť v tiskové poloze, ks}], sestava: [{…síť v sestavě, rotor, kontext, vybuch}], kalibrace, pohledy, o, cas} */
  function postav(w, p, volby = {}, K) {
    const t0 = Date.now(), smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const N = nastroje(w, kk);
    try {
      const o = K.odvozene(p), B = K.BARVY, f = K.fmt, dily = [], sestava = [], T = {};
      /** Díl postavený v sestavě (R: sestava → tisk) nebo v tiskové poloze (tisk = true, kopie = [[R, t]…] do sestavy). */
      const dil = (m, jmeno, nazev, v) => {
        const d = sit(kk, m, jmeno, nazev, B[v.barva || jmeno]);
        d.pozn = v.pozn || ''; d.ks = v.ks || 1;
        const kam = v.kopie || [[E3, [0, 0, 0]]];
        kam.forEach(([R, t], i) => sestava.push(Object.assign({}, d, { poz: R === E3 && !t[0] && !t[1] && !t[2] ? d.poz : pohni(d.poz, R, t), nazev: kam.length > 1 ? `${nazev} ${i + 1}` : nazev, rotor: !!v.rotor, vybuch: v.vybuch || 0, kryti: v.kryti })));
        if (v.tisk) { const P = pohni(d.poz, v.tisk, [0, 0, 0]), b = G.obal(P); d.poz = pohni(P, E3, [0, 0, -b[2]]); }
        dily.push(d);
        return d;
      };
      const vyb = 22 + o.hr;
      T.skrin = postavSkrin(N, K, p, o);
      dil(T.skrin, 'skrin', 'Skříň s dráhou', { tisk: E3, pozn: `${f(2 * o.X, 1)} × ${f(o.DD, 1)} × ${f(o.zb, 1)} mm, dráha R ${f(o.Rt, 2)} mm` });
      T.rotor = postavRotor(N, K, p, o);
      dil(T.rotor, 'rotor', 'Rotor s nábojem', { tisk: E3, rotor: true, vybuch: vyb, pozn: `Ø ${f(2 * o.Rd, 1)} mm, osy kladek na Ø ${f(2 * o.Rc, 1)} mm` });
      const tk = mista(o).map(([x, y]) => [E3, [x, y, o.zl]]);
      if (p.kladka.druh !== 'lozisko') {
        const k = postavKladku(N, K, p, o);
        T.kladky = tk.map(([, t]) => kk(k.translate(t)));
        dil(k, 'kladka', o.L ? 'Plášť kladky' : 'Kladka', { ks: o.N, rotor: true, kopie: tk, vybuch: vyb * 1.8, pozn: o.L ? `Ø ${f(2 * o.r, 1)} × ${f(o.hr, 1)} mm na ložisko ${p.kladka.lozisko}` : `Ø ${f(2 * o.r, 1)} × ${f(o.hr, 1)} mm, otvor Ø ${f(o.S.d + p.vule.cep, 2)} mm` });
      }
      if (o.rucni) {
        T.kotouc = postavKlicku(N, K, p, o);
        dil(T.kotouc, 'klicka', 'Klička s horním kotoučem', { tisk: OBRAT, rotor: true, vybuch: vyb * 3.4, pozn: `rameno ${f(o.rameno, 0)} mm` });
        const a = PI / o.N, t = [o.rameno * Math.cos(a), o.rameno * Math.sin(a), o.zr + o.tr + 0.3], r = postavRukojet(N, K, p, o);
        T.rukojet = kk(r.translate(t));
        dil(r, 'rukojet', 'Rukojeť', { rotor: true, kopie: [[E3, t]], vybuch: vyb * 4, pozn: 'volně otočná na šroubu M5' });
      } else {
        T.kotouc = postavKotouc(N, K, p, o);
        dil(T.kotouc, 'kotouc', 'Horní kotouč', { tisk: OBRAT, rotor: true, vybuch: vyb * 2.6, pozn: `Ø ${f(2 * o.Rdh, 1)} × ${f(o.th, 1)} mm` });
      }
      if (o.tv) {
        T.viko = postavViko(N, K, p, o);
        dil(T.viko, 'viko', o.viko === 'plne' ? 'Víko' : 'Víko s okénkem', { tisk: OBRAT, vybuch: vyb * (o.rucni ? 2.6 : 3.4), pozn: `tloušťka ${f(o.tv, 1)} mm` });
      }
      if (o.nozky) {
        const n = postavNozku(N, K, p, o);
        T.nozky = [n, kk(n.translate([-2 * o.usiX, 0, 0]))];
        dil(n, 'nozka', 'Nožka', { ks: 2, tisk: NALEZATO, kopie: [[E3, [0, 0, 0]], [E3, [-2 * o.usiX, 0, 0]]], pozn: `výška pod čerpadlem ${f(p.skrin.nozka, 0)} mm` });
      }
      if (p.hadicka.zarazka) {
        const c = Math.cos(o.beta), s = Math.sin(o.beta), kam = [];
        for (const st of [-1, 1]) {
          // osa kroužku = směr přívodu ven, rozříznutí nahoru (+z sestavy)
          const e = [st * -s, -c, 0], x = [0, 0, 1], y = [e[1] * x[2] - e[2] * x[1], e[2] * x[0] - e[0] * x[2], e[0] * x[1] - e[1] * x[0]], t = o.tF + 2 + o.D * Math.abs(s);
          kam.push([[[x[0], y[0], e[0]], [x[1], y[1], e[1]], [x[2], y[2], e[2]]], [st * (o.Rh * c - t * s), -o.Rh * s - t * c, o.zc]]);
        }
        const z = postavZarazku(N, K, p, o);
        T.zarazky = kam.map(([R, t]) => kk(z.transform([R[0][0], R[1][0], R[2][0], 0, R[0][1], R[1][1], R[2][1], 0, R[0][2], R[1][2], R[2][2], 0, t[0], t[1], t[2], 1])));
        dil(z, 'zarazka', 'Zarážka hadičky', { ks: 2, kopie: kam, pozn: 'nacvakne se na hadičku těsně před skříní' });
      }
      if (volby.kontext !== false) {
        const kon = (m, jm, nazev, barva, dal) => sestava.push(Object.assign(sit(kk, m, jm, nazev, barva), { kontext: true }, dal));
        if (!o.rucni) { [T.motor, T.hridel] = motorTeleso(N, K, p, o); kon(T.motor, 'motor', 'Motor', B.motor, { vybuch: -vyb * 0.6 }); kon(T.hridel, 'hridel', 'Hřídel motoru', B.motor, { rotor: true, vybuch: -vyb * 0.6 }); }
        if (o.L) {
          const e = 0.02, l = N.rozdil(N.valec(o.L.D / 2 - e, 0, o.L.B - e), [N.valec(o.L.d / 2 + e, -1, o.L.B + 1)]), v = [];
          for (const [x, y] of mista(o)) for (let i = 0; i < o.nl; i++) v.push(kk(l.translate([x, y, o.zl + o.lem + i * o.L.B + e / 2])));
          T.loziska = v.length > 1 ? kk(N.M.compose(v)) : v[0];
          kon(T.loziska, 'loziska', 'Ložiska', B.lozisko, { rotor: true, vybuch: vyb * 1.8 });
        }
        const s = sroubTeleso(N, o.S, o.zD0 + K.ZAPUST, o.Los, o.zMatice);
        T.srouby = kk(N.M.compose(mista(o).map(([x, y]) => kk(s.translate([x, y, 0])))));
        kon(T.srouby, 'srouby', 'Osy kladek', B.sroub, { rotor: true, vybuch: vyb });
        if (o.rucni) { T.osa = N.spoj([sroubTeleso(N, K.SROUBY.M6, K.ZAPUST, o.LosaM6, o.zMatice), N.vysunZ(N.cs([sestihran(10)]), o.zp + 0.02, o.zp + 5.2)]); kon(T.osa, 'osa', 'Osa rotoru', B.sroub, {}); }
      }
      const pohledy = [];
      if (volby.pohledy) {
        const pl = cs => cs.toPolygons().map(q => q.map(b => [b[0], b[1]]));
        const naRez = m => kk(kk(m.transform([1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1])).slice(0));   // řez y = 0 → (x, z)
        pohledy.push({ jmeno: 'skrin', polys: pl(kk(kk(T.skrin.project()).simplify(0.01))), vnitrni: pl(kk(kk(T.skrin.slice(o.zb - 0.6)).simplify(0.01))).concat(pl(kk(T.skrin.slice(o.zp + 1)).simplify(0.01))) });
        pohledy.push({ jmeno: 'rotor', polys: pl(kk(kk(T.rotor.project()).simplify(0.01))), vnitrni: pl(kk(kk(T.rotor.slice(o.zb - 0.6)).simplify(0.01))) });
        const rez = [['skrin', T.skrin], ['rotor', T.rotor], ['kotouc', T.kotouc], ['viko', T.viko], ['kladky', T.kladky && kk(N.M.compose(T.kladky))], ['loziska', T.loziska], ['srouby', T.srouby]];
        pohledy.push({ jmeno: 'rez', casti: rez.filter(x => x[1]).map(([jm, m]) => ({ jm, polys: pl(kk(naRez(m).simplify(0.005))) })) });
      }
      const kal = volby.kalibrace ? kalibrace(N, K, p, o, kk) : [];
      if (volby.telesa) volby.telesa(T, N, o);
      return { dily, sestava, kalibrace: kal, pohledy, o, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /* ---------------- síť ---------------- */
  /** Manifold → síť pro náhled a export (svaření shodných vrcholů ve float32, kontrola těles, plocha). */
  function sit(kk, m0, jmeno, nazev, barva) {
    let m = kk(m0.simplify(1e-4));
    const st = m.status();
    if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
    if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
    const casti = m.decompose();
    const teles = casti.filter(c => c.volume() > 1e-6).length;
    for (const c of casti) c.delete();
    const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties, tv = mesh.triVerts;
    const f32 = new Float32Array(3), mapa = new Map(), novy = new Int32Array(vp.length / np), poz0 = [];
    for (let i = 0, v = 0; i < vp.length; i += np, v++) {
      f32[0] = vp[i]; f32[1] = vp[i + 1]; f32[2] = vp[i + 2];
      const kl = f32[0] + ',' + f32[1] + ',' + f32[2];
      let j = mapa.get(kl);
      if (j === undefined) { j = poz0.length / 3; mapa.set(kl, j); poz0.push(f32[0], f32[1], f32[2]); }
      novy[v] = j;
    }
    const idx = [];
    for (let q = 0; q < tv.length; q += 3) {
      const a = novy[tv[q]], b = novy[tv[q + 1]], c = novy[tv[q + 2]];
      if (a !== b && b !== c && a !== c) idx.push(a, b, c);
    }
    let poz = new Float32Array(poz0), ix = new Uint32Array(idx);
    if (!KRAB.kontrolaSite(poz, ix).uzavrena) {
      poz = new Float32Array(vp.length / np * 3);
      for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
      ix = new Uint32Array(tv);
    }
    let plocha = 0;
    for (let q = 0; q < ix.length; q += 3) {
      const a = 3 * ix[q], b = 3 * ix[q + 1], c = 3 * ix[q + 2];
      const ux = poz[b] - poz[a], uy = poz[b + 1] - poz[a + 1], uz = poz[b + 2] - poz[a + 2], vx = poz[c] - poz[a], vy = poz[c + 1] - poz[a + 1], vz = poz[c + 2] - poz[a + 2];
      plocha += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
    }
    return { jmeno, nazev, poz, idx: ix, objem: m.volume(), plocha, barva, otocit: false, teles };
  }

  /** Kontroly hotového modelu: těsná síť, jedno těleso, převisy v tiskové poloze. */
  function kontrolyModelu(p, model) {
    const H = [], f = (x, d) => G.fmt(x, d);
    for (const d of model.dily.concat(model.kalibrace || [])) {
      const k = KRAB.kontrolaSite(d.poz, d.idx);
      if (!k.uzavrena) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť není uzavřená – export by sliceru vadil.` });
      if (d.teles > 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: díl se rozpadl na ${d.teles} kusy.` });
      const r = G.rozborTisku(d, p.tisk.uhel);
      if (r.previs > 2) H.push({ uroven: 'varovani', pole: ['tisk.uhel'], text: `${d.nazev}: v tiskové poloze převisá ${f(r.previs, 0)} mm² – zkontrolujte převisy (P).` });
      if (r.most > 3) H.push({ uroven: 'info', pole: [], text: `${d.nazev}: vodorovné stropy ${f(r.most, 0)} mm² – tisknou se jako mosty.` });
    }
    return H;
  }
  /** Plocha dílu na podložce (mm²) – trojúhelníky v nejnižší rovině. */
  function plochaNaPodlozce(d) {
    const P = d.poz, I = d.idx;
    let zmin = Infinity;
    for (let i = 2; i < P.length; i += 3) zmin = Math.min(zmin, P[i]);
    let A = 0;
    for (let t = 0; t < I.length; t += 3) {
      const a = 3 * I[t], b = 3 * I[t + 1], c = 3 * I[t + 2];
      if (Math.max(P[a + 2], P[b + 2], P[c + 2]) > zmin + 0.01) continue;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1];
      A += Math.abs(ux * vy - uy * vx) / 2;
    }
    return A;
  }

  const API = { postav, kontrolyModelu, plochaNaPodlozce, sit, pohni };
  if (uzel) module.exports = API; else window.PERI_STAVBA = API;
})();
