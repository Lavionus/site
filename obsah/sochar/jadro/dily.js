/* ============================================================
   sochar/jadro/dily.js – knihovna dílů k přisazení na sochu (oko, ucho, nos, zub, roh…), bez DOM, i v node.
   Díl = SDF v místním rámci: +Z míří ven z povrchu (normála), +Y nahoru, počátek = bod na povrchu.
   Spodek dílu sahá pod z = 0 (zapustí se do sochy, aby se po sloučení spojil). s = velikost dílu v mm.
   vyrob(id, s, semeno, hustota) → síť v místním rámci; umisti(sit, bod, osy) → do světa.
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};
  const S = SCH.sdf;
  const { koule, elipsoid, kapsle, sjed, odecti, smin, smax } = S;
  const { max, min, sin, cos, PI, hypot, abs } = Math;

  /** Řetěz zužujících se kapslí po křivce bod(t), poloměr r(t), n úseků. */
  const retez = (bod, r, n = 8) => {
    const casti = [];
    for (let i = 0; i < n; i++) casti.push(kapsle(bod(i / n), bod((i + 1) / n), r(i / n), r((i + 1) / n)));
    return (x, y, z) => { let d = Infinity; for (const f of casti) d = min(d, f(x, y, z)); return d; };
  };

  const DILY = {
    oko: { nazev: 'Oko', ikona: '👁', popis: 'Oční bulva s duhovkou (vsadit do důlku)', tvar(s) {
      const f = sjed(0.03 * s, koule([0, 0, -0.05 * s], 0.5 * s), elipsoid([0, 0, 0.38 * s], [0.24 * s, 0.24 * s, 0.1 * s]));
      return { f, obal: [0.55, 0.55, 0.6, -0.6] };
    } },
    okoVicka: { nazev: 'Oko s víčky', ikona: '😑', popis: 'Bulva s horním a dolním víčkem', tvar(s) {
      const bulva = sjed(0.02 * s, koule([0, 0, -0.05 * s], 0.42 * s), elipsoid([0, 0, 0.32 * s], [0.2 * s, 0.2 * s, 0.08 * s]));
      const skor = (x, y, z) => abs(hypot(x, y, z + 0.05 * s) - 0.5 * s) - 0.07 * s;      // slupka víček kolem bulvy
      const horni = (x, y, z) => smax(skor(x, y, z), max(0.12 * s - y, -z - 0.05 * s, abs(x) - 0.62 * s), 0.04 * s);
      const dolni = (x, y, z) => smax(skor(x, y, z), max(y + 0.22 * s, -z - 0.05 * s, abs(x) - 0.62 * s), 0.04 * s);
      return { f: sjed(0.05 * s, bulva, horni, dolni), obal: [0.65, 0.65, 0.65, -0.65] };
    } },
    ucho: { nazev: 'Ucho', ikona: '👂', popis: 'Lidské ušní boltec (s = výška ucha)', tvar(s) {
      const zaklad = sjed(0.06 * s,
        elipsoid([0, 0.05 * s, 0.08 * s], [0.3 * s, 0.45 * s, 0.13 * s]),          // boltec
        elipsoid([0.02 * s, -0.36 * s, 0.07 * s], [0.14 * s, 0.13 * s, 0.09 * s]),   // lalůček
        elipsoid([-0.2 * s, -0.05 * s, 0], [0.12 * s, 0.3 * s, 0.12 * s]));           // přirostlá přední část
      const f = odecti(0.05 * s, zaklad,
        elipsoid([0.04 * s, 0.02 * s, 0.22 * s], [0.18 * s, 0.32 * s, 0.11 * s]),   // miska boltce
        elipsoid([-0.06 * s, -0.08 * s, 0.17 * s], [0.08 * s, 0.1 * s, 0.1 * s]));   // vchod do zvukovodu
      return { f, obal: [0.4, 0.6, 0.35, -0.25] };
    } },
    nos: { nazev: 'Nos', ikona: '👃', popis: 'Nos s chřípím (s = délka)', tvar(s) {
      const g = sjed(0.06 * s, kapsle([0, 0.42 * s, -0.08 * s], [0, -0.22 * s, 0.32 * s], 0.11 * s, 0.13 * s),
        koule([0.12 * s, -0.3 * s, 0.14 * s], 0.11 * s), koule([-0.12 * s, -0.3 * s, 0.14 * s], 0.11 * s));
      const f = odecti(0.03 * s, g, koule([0.09 * s, -0.41 * s, 0.16 * s], 0.05 * s), koule([-0.09 * s, -0.41 * s, 0.16 * s], 0.05 * s));
      return { f, obal: [0.35, 0.6, 0.55, -0.25] };
    } },
    zub: { nazev: 'Zub', ikona: '🦷', popis: 'Řezák / stolička (s = délka zubu)', tvar(s) {
      const f = sjed(0.04 * s, kapsle([0, 0, -0.2 * s], [0, 0, 0.55 * s], 0.2 * s, 0.17 * s), elipsoid([0, 0, 0.6 * s], [0.22 * s, 0.13 * s, 0.25 * s]));
      return { f, obal: [0.35, 0.3, 0.9, -0.45] };
    } },
    tesak: { nazev: 'Tesák', ikona: '🐺', popis: 'Špičatý tesák, mírně zahnutý', tvar(s) {
      const f = retez(t => [0, -0.18 * s * t * t, -0.15 * s + 1.1 * s * t], t => 0.17 * s * (1 - t) + 0.015 * s, 6);
      return { f, obal: [0.3, 0.35, 1.05, -0.4] };
    } },
    roh: { nazev: 'Roh', ikona: '🦏', popis: 'Zahnutý roh, zužuje se ke špičce', tvar(s) {
      const R = 0.75 * s, a = PI * 0.6;
      const f = retez(t => [0, R * (1 - cos(a * t)), -0.15 * s + R * sin(a * t) * 1.3], t => 0.2 * s * (1 - t) + 0.015 * s, 10);
      return { f, obal: [0.3, 1.1, 1.2, -0.45] };
    } },
    bodlina: { nazev: 'Bodlina', ikona: '🌵', popis: 'Rovný trn, osten, hrot', tvar(s) {
      return { f: kapsle([0, 0, -0.15 * s], [0, 0, s], 0.22 * s, 0.01 * s), obal: [0.3, 0.3, 1.1, -0.45] };
    } },
    hrbolek: { nazev: 'Hrbolek', ikona: '🟤', popis: 'Bradavice, uzlík, puchýř', tvar(s) {
      return { f: elipsoid([0, 0, -0.12 * s], [0.5 * s, 0.5 * s, 0.36 * s]), obal: [0.55, 0.55, 0.35, -0.55] };
    } },
    nyt: { nazev: 'Nýt', ikona: '🔩', popis: 'Nýt / knoflík s kulatou hlavou (brnění)', tvar(s) {
      const f = sjed(0.03 * s, elipsoid([0, 0, 0], [0.5 * s, 0.5 * s, 0.22 * s]), kapsle([0, 0, -0.3 * s], [0, 0, 0], 0.22 * s));
      return { f, obal: [0.55, 0.55, 0.3, -0.6] };
    } },
    kaminek: { nazev: 'Kamínek', ikona: '🪨', popis: 'Nepravidelný kámen (každý jiný)', tvar(s, r) {
      const n = S.fbm(S.smichej(r.semeno, 31), 3), e = [0.5 * s * r.mezi(0.75, 1), 0.42 * s * r.mezi(0.7, 1), 0.33 * s * r.mezi(0.75, 1)];
      const g = elipsoid([0, 0, 0], e), f = (x, y, z) => g(x, y, z) + 0.06 * s * n(x * 3 / s, y * 3 / s, z * 3 / s);
      return { f, obal: [0.65, 0.6, 0.5, -0.5] };
    } },
  };

  /** Síť dílu v místním rámci. hustota = buňky přes velikost dílu. */
  function vyrob(id, s, semeno = 1, hustota = 56) {
    const d = DILY[id]; if (!d) throw new Error('neznámý díl ' + id);
    const r = S.rng(S.smichej(semeno, 77)); r.semeno = semeno;
    const t = d.tvar(s, r), [ox, oy, oz, oz0] = t.obal;
    const o = { min: [-ox * s, -oy * s, oz0 * s], max: [ox * s, oy * s, oz * s] };
    if (SCH.generator && SCH.generator.rozsirObal) SCH.generator.rozsirObal(t.f, o, false);
    const ext = max(o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]), h = ext / hustota;
    const sit = SCH.remesh.situjBezpecne(p => SCH.remesh.mrizkaZSdf(t.f, o, h, { posun: p }), false);
    if (!sit.nT) return sit;
    if (SCH.generator) SCH.generator.vyrovnejSdf(sit, t.f, 2, h);
    SCH.topologie.opravDegenerovane(sit, null); SCH.topologie.kompaktuj(sit, []);
    sit.normaly();
    return sit;
  }

  /**
   * Rámec dílu na povrchu: normála n (ven), směr „nahoru“ nah (vektor obrazovky) promítnutý do tečné roviny,
   * natočení kolem normály (rad). Vrátí {x, y, z} – ortonormální osy.
   */
  function ramec(n, nah, natoceni = 0) {
    const N = norm(n); let Y = sub(nah, mul(N, dot(nah, N)));
    if (len(Y) < 1e-6) { const alt = abs(N[1]) < 0.9 ? [0, 1, 0] : [0, 0, -1]; Y = sub(alt, mul(N, dot(alt, N))); }
    Y = norm(Y); let X = cross(Y, N);
    if (natoceni) { const c = cos(natoceni), sn = sin(natoceni), X2 = add(mul(X, c), mul(Y, sn)), Y2 = add(mul(Y, c), mul(X, -sn)); X = X2; Y = Y2; }
    return { x: X, y: Y, z: N };
  }
  /** Kopie místní sítě posunutá do bodu b s osami r (+ zapuštění podél −z o hloubku zap). */
  function umisti(sit, b, r, zap = 0) {
    const n = sit.kopie(), P = n.poz;
    for (let i = 0; i < n.nV; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2] - zap;
      for (let k = 0; k < 3; k++) P[i * 3 + k] = b[k] + x * r.x[k] + y * r.y[k] + z * r.z[k];
    }
    n.normaly();
    return n;
  }
  /** Kopie sítě zobrazená afinní mapou zrcadla (zrc.bod), u odrazu s obrácenými trojúhelníky. */
  function zobraz(sit, zrc, m) {
    const n = sit.kopie(), P = n.poz;
    for (let i = 0; i < n.nV; i++) { const q = zrc.bod([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], m); P[i * 3] = q[0]; P[i * 3 + 1] = q[1]; P[i * 3 + 2] = q[2]; }
    const a = zrc.vektor([1, 0, 0], m), b = zrc.vektor([0, 1, 0], m), c = zrc.vektor([0, 0, 1], m);
    if (dot(cross(a, b), c) < 0) {
      const T = n.tri; for (let t = 0; t < n.nT; t++) { const x = T[t * 3 + 1]; T[t * 3 + 1] = T[t * 3 + 2]; T[t * 3 + 2] = x; }
      n.sousednosti();
    }
    n.normaly();
    return n;
  }

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = a => hypot(a[0], a[1], a[2]);
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  SCH.dily = { DILY, vyrob, ramec, umisti, zobraz, retez };
})();
