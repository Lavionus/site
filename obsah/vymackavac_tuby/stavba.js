/* Vymačkávač tuby – stavba dílů přes manifold-3d (bez DOM, běží i v node). Volá ji jadro.js: VYTU.postav(w, p, volby).
   Všechny díly vznikají rovnou v tiskové poloze (z ≥ 0, ležící celou plochou na podložce, převisy ≤ 45°):
   - spona: deska naplocho, štěrbina svisle skrz, rty sražené 45° nahoře (náběh) i dole (vchod),
   - klíč: nastojato, rukojeť dole, vidlice otevřená shora (hrany vidlice zaoblené),
   - klíč s držákem: klíč nastojato (čepy šestihranu, přechody kužely 45°, okénko se stříškou 45°),
     držák nastojato (deska se štěrbinou dole, ramena svisle, lůžka s vrcholy vlevo/vpravo → horní šikminy 30° od svislice),
   - lis: rám U nastojato (díry os vodorovné: kapka/kruh podle p.diry), válečky nastojato, osy šestihranné naležato
     (plocha dole → šikminy 30° od svislice), klika a pojistky naplocho.
   Sestava (pohled „jak se používá“) = díly převedené vlastní rotací + kontext (tuba, role, šrouby). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const S3 = Math.sqrt(3);
  const segmenty = r => Math.max(16, Math.min(128, Math.ceil(2 * Math.PI * r / 0.6 / 4) * 4));
  const KONTEXT = { tuba: '#AEB7C3', vicko: '#59616D', kov: '#9AA1AB', kal: '#2EAD5B' };
  /** Odstín druhého dílu (o něco světlejší), aby se díly v sestavě rozlišily. */
  function svetlejsi(hex, k = 0.22) {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    return '#' + c.map(x => Math.round(x + (255 - x) * k).toString(16).padStart(2, '0')).join('').toUpperCase();
  }

  /* ---------------- nástroje ---------------- */
  function nastroje(w, kk) {
    const { Manifold: M, CrossSection: CS } = w;
    const N = {
      M, CS, kk, w,
      kruh: (r, x = 0, y = 0, n) => kk(kk(CS.circle(r, n || segmenty(r))).translate([x, y])),
      obdelnik: (x0, y0, x1, y1) => kk(kk(CS.square([x1 - x0, y1 - y0])).translate([x0, y0])),
      poly: body => kk(new CS([body], 'NonZero')),
      vysunZ: (cs, z0, z1) => kk(kk(cs.extrude(Math.abs(z1 - z0))).translate([0, 0, Math.min(z0, z1)])),
      /** CS v (x, z) vytažený podél y od y0 do y1. */
      vysunY: (cs, y0, y1) => kk(kk(kk(cs.extrude(y1 - y0)).rotate([90, 0, 0])).translate([0, y1, 0])),
      /** CS v (y, z) vytažený podél x od x0 do x1. */
      vysunX: (cs, x0, x1) => kk(kk(cs.extrude(x1 - x0)).transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, x0, 0, 0, 1])),
      kvadr: (x0, y0, z0, x1, y1, z1) => kk(kk(M.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0])),
      valec: (r0, r1, z0, z1, x = 0, y = 0, n) => kk(kk(M.cylinder(z1 - z0, r0, r1, n || segmenty(Math.max(r0, r1)))).translate([x, y, z0])),
      spoj: arr => { const a = arr.filter(Boolean); return a.length === 1 ? a[0] : kk(M.union(a)); },
      sjednot2: arr => { const a = arr.filter(Boolean); return a.length === 1 ? a[0] : kk(CS.union(a)); },
      rozdil: (a, arr) => { const b = arr.filter(Boolean); return b.length ? kk(M.difference([a, ...b])) : a; },
      zaobli: (cs, r) => (r > 0.02 ? kk(kk(cs.offset(-r, 'Round', 2, 24)).offset(r, 'Round', 2, 24)) : cs),
      omezeni: [],   // hrany, které se musely zmenšit (díl, chtěno, skutečně) – Kontrola je ukáže
    };
    /** Vytažení s hranami (vysunHrany) + záznam, když se hrana na díle nevešla v plné velikosti. */
    N.hrany = (cs, z0, z1, hore, dole, nazev) => {
      const v = vysunHrany(N, cs, z0, z1, hore, dole);
      if (nazev && hore && hore.r - v.rT > 0.05) N.omezeni.push({ nazev, chteno: hore.r, je: v.rT });
      return v.m;
    };
    return N;
  }
  const zaoblObd = (N, x0, y0, x1, y1, r) => {
    const rr = Math.max(0, Math.min(r, (x1 - x0) / 2 - 0.01, (y1 - y0) / 2 - 0.01));
    return rr > 0.05 ? N.kk(N.obdelnik(x0 + rr, y0 + rr, x1 - rr, y1 - rr).offset(rr, 'Round', 2, 24)) : N.obdelnik(x0, y0, x1, y1);
  };
  /** Šestiúhelník (rozměr přes plochy s) se středem (cx, cy); vrcholy na ose x (vrcholy vlevo a vpravo, plochy nahoře a dole). */
  const sestiuhelnik = (N, s, cx = 0, cy = 0, natoc = 0) => {
    const R = s / S3;
    return N.poly(Array.from({ length: 6 }, (_, i) => { const a = Math.PI / 3 * i + natoc; return [cx + R * Math.cos(a), cy + R * Math.sin(a)]; }));
  };
  /** Kapka (špička k +v) nebo kruh v rovině (u, v). */
  const diraCS = (N, r, cu, cv, kapka) => N.poly(G.obrysDiry(r, segmenty(r), kapka).map(([x, y]) => [x + cu, y + cv]));
  /** Tenká deska průřezu cs ve výšce z (pro hull komolých tvarů). */
  const plat = (N, cs, z) => N.vysunZ(cs, z, z + 0.01);

  /* ---------------- hrany: sražení / zaoblení ---------------- */
  /* Profil se vytáhne po vrstvách (extrude s děleními) a vrcholy každé vrstvy se posunou dovnitř o d(h) po ose rohu
     (pokos – obě sousední hrany se posunou rovnoběžně právě o d). Tím vznikne přesné sražení (d lineárně) nebo zaoblení
     (čtvrtkruh) podél celého obrysu, i nekonvexního a s otvory. U podložky jen sražení strmější než 45° (bez převisu). */
  /** Pro každý vrchol každého obrysu jednotkový posun dovnitř (materiál je vlevo od hrany: vnější obrysy CCW, otvory CW). */
  function pokosy(polys) {
    return polys.map(pl => {
      const n = pl.length;
      return pl.map((B, i) => {
        const A = pl[(i + n - 1) % n], C = pl[(i + 1) % n];
        let ax = B[0] - A[0], ay = B[1] - A[1], bx = C[0] - B[0], by = C[1] - B[1];
        const la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1;
        ax /= la; ay /= la; bx /= lb; by /= lb;
        const n1x = -ay, n1y = ax, n2x = -by, n2y = bx, den = 1 + n1x * n2x + n1y * n2y;
        return den > 0.05 ? [(n1x + n2x) / den, (n1y + n2y) / den] : [n1x, n1y];
      });
    });
  }
  const posunuty = (polys, mit, d) => polys.map((pl, a) => pl.map(([x, y], i) => [x + d * mit[a][i][0], y + d * mit[a][i][1]]));
  /** Lze profil posunout o d bez převrácených hran a bez samoprotnutí? */
  function posunPlatny(N, polys, mit, d) {
    const nove = posunuty(polys, mit, d);
    let soucet = 0;
    for (let a = 0; a < polys.length; a++) {
      const pl = polys[a], q = nove[a];
      for (let i = 0; i < pl.length; i++) {
        const j = (i + 1) % pl.length;
        const ex = pl[j][0] - pl[i][0], ey = pl[j][1] - pl[i][1], fx = q[j][0] - q[i][0], fy = q[j][1] - q[i][1];
        if (fx * ex + fy * ey <= 0.05 * (ex * ex + ey * ey)) return false;
        soucet += q[i][0] * q[j][1] - q[j][0] * q[i][1];
      }
    }
    const cs = N.kk(new N.CS(nove, 'Positive'));
    return soucet > 0 && Math.abs(cs.area() - soucet / 2) < 1e-6 * soucet / 2 + 1e-3;   // smyčka = rozdíl ploch
  }
  /** Úrovně [výška od spodku pásu, posun dovnitř] pro pás hrany velikosti r.
      Nahoře: 'srazeni' (45°) | 'zaobleni' (čtvrtkruh). Dole u podložky: 'srazeni' (45° – Kontrola převisů má u 45° rezervu)
      | 'zaobleni' = stejný oblouk jako nahoře, ale jen do sklonu 45°, zbytek rovné sražení 45° k podložce (bez převisu). */
  function urovne(druh, r, nahoru) {
    const L = [], m = Math.max(3, Math.min(10, Math.ceil(r * 5)));
    if (nahoru) {   // od začátku pásu (svislá stěna, d = 0) k horní ploše (d = r)
      if (druh === 'zaobleni') for (let k = 0; k <= m; k++) { const f = k / m * Math.PI / 2; L.push([r * Math.sin(f), r * (1 - Math.cos(f))]); }
      else L.push([0, 0], [r, r]);
      return L;
    }
    if (druh === 'zaobleni') {
      const a = r * (1 - Math.SQRT1_2), mm = Math.max(2, Math.ceil(m / 2));
      L.push([0, 2 * a]);                                                   // sražení 45° od podložky
      for (let k = mm; k >= 0; k--) { const f = k / mm * Math.PI / 4; L.push([r - r * Math.sin(f), r - r * Math.cos(f)]); }   // oblouk 45° → svislá stěna
    } else L.push([0, r], [r, 0]);
    return L;
  }
  const maxPosun = L => L.reduce((s, x) => Math.max(s, x[1]), 0);
  /** Profil cs vytažený z0…z1 s hranou nahoře (hore) a dole (dole) = {druh, r} | null. → {m, rT, rB} (skutečné velikosti). */
  function vysunHrany(N, cs0, z0, z1, hore, dole) {
    const H = z1 - z0;
    let rT = hore && hore.r > 0.05 ? hore.r : 0, rB = dole && dole.r > 0.05 ? dole.r : 0;
    if (rT + rB > H - 0.2) { const k = Math.max(0, H - 0.2) / (rT + rB); rT *= k; rB *= k; }
    if (rT < 0.05 && rB < 0.05) return { m: N.vysunZ(cs0, z0, z1), rT: 0, rB: 0 };
    let cs = cs0;
    const rO = Math.max(hore && hore.druh === 'zaobleni' ? rT : 0, dole && dole.druh === 'zaobleni' ? rB : 0);
    if (rO > 0.05) {   // svislé rohy zaoblit aspoň na r – jinak by zaoblení na ostrém rohu zkolabovalo do bodu
      // s rezervou (po posunu o r zbude oblouk ≥ 0,3·r + 0,2 mm), u drobných dílů menší; nesmí zmizet žádný prvek
      const pocet = cs.toPolygons().length;
      for (const ro of [1.3 * rO + 0.2, rO + 0.2]) {
        const ot = N.kk(N.kk(cs.offset(-ro, 'Round', 2, 48)).offset(ro, 'Round', 2, 48));
        if (ot.area() > 0.9 * cs.area() && ot.toPolygons().length === pocet) { cs = ot; break; }
      }
    }
    cs = N.kk(cs.simplify(0.005));   // pryč s téměř shodnými vrcholy (hrana 1e-8 mm by se při posunu „převrátila“)
    const polys = cs.toPolygons(), mit = pokosy(polys);
    const zmensi = (r, druh, nahoru) => {
      if (!r) return 0;
      const f = maxPosun(urovne(druh, 1, nahoru));   // největší posun na jednotku velikosti hrany
      let x = r; while (x >= 0.1 && !posunPlatny(N, polys, mit, x * f)) x *= 0.8; return x >= 0.1 ? x : 0;
    };
    rT = zmensi(rT, hore && hore.druh, true); rB = zmensi(rB, dole && dole.druh, false);
    if (!rT && !rB) return { m: N.vysunZ(cs0, z0, z1), rT: 0, rB: 0 };
    const L = [];
    if (rB) L.push(...urovne(dole.druh, rB, false)); else L.push([0, 0]);
    if (rT) {
      const T = urovne(hore.druh, rT, true).map(([h, d]) => [H - rT + h, d]);   // [výška, posun]
      if (T[0][0] - L[L.length - 1][0] < 1e-6) T.shift();
      L.push(...T);
    } else L.push([H, 0]);
    // síť ručně: prstence vrstev, stěny mezi nimi, víčka triangulovaná až z posunutých obrysů (nic se nepřevrátí)
    const V = polys.reduce((s, pl) => s + pl.length, 0), n = L.length - 1;
    const poz = new Float32Array(3 * V * (n + 1)), tri = [];
    L.forEach(([h, d], k) => {
      let v = k * V;
      posunuty(polys, mit, d).forEach(pl => pl.forEach(([x, y]) => { poz[3 * v] = x; poz[3 * v + 1] = y; poz[3 * v + 2] = z0 + h; v++; }));
    });
    let zac = 0;
    for (const pl of polys) {
      for (let i = 0; i < pl.length; i++) {
        const a = zac + i, b = zac + (i + 1) % pl.length;
        for (let k = 0; k < n; k++) tri.push(k * V + a, k * V + b, (k + 1) * V + b, k * V + a, (k + 1) * V + b, (k + 1) * V + a);
      }
      zac += pl.length;
    }
    for (const [x, y, z] of N.w.triangulate(posunuty(polys, mit, L[0][1]))) tri.push(x, z, y);              // dno (normála dolů)
    for (const [x, y, z] of N.w.triangulate(posunuty(polys, mit, L[n][1]))) tri.push(n * V + x, n * V + y, n * V + z);
    let m;
    try { m = N.kk(N.M.ofMesh(new N.w.Mesh({ numProp: 3, vertProperties: poz, triVerts: new Uint32Array(tri) }))); }
    catch (e) { return { m: N.vysunZ(cs0, z0, z1), rT: 0, rB: 0 }; }
    if (m.status() !== 'NoError' || m.isEmpty()) return { m: N.vysunZ(cs0, z0, z1), rT: 0, rB: 0 };
    return { m, rT, rB };
  }
  /** Hrany podle projektu: hore = horní hrany (a čela bočnic), dole = hrana u podložky (stejná jako horní / vlastní sražení / ostrá).
      rMax = strop velikosti pro díl (rukojeť klíče). */
  function hranyP(p, rMax = Infinity) {
    const h = p.hrany, r = Math.min(h.r, rMax);
    const hore = h.druh === 'zadne' ? null : { druh: h.druh, r };
    let dole = null;
    if (h.spodni === 'stejna') dole = hore && { druh: hore.druh, r };
    else if (h.spodni === 'vlastni' && h.dole > 0.05) dole = { druh: 'srazeni', r: Math.min(h.dole, rMax) };
    return { hore, dole };
  }

  /** Text (jednotahové písmo pantografu) jako CS tahů; mapa(u, v, sirka) → [x, y]. */
  function textCS(N, K, s, h, mapa) {
    const P2 = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
    const t = P2.text(s, h), rr = Math.max(0.42, h * 0.085), cary = [];
    for (const l of t.cary) for (let i = 1; i < l.length; i++) {
      const A = mapa(l[i - 1][0], l[i - 1][1], t.sirka), B = mapa(l[i][0], l[i][1], t.sirka);
      cary.push(N.kk(N.CS.hull([N.kruh(rr, A[0], A[1], 12), N.kruh(rr, B[0], B[1], 12)])));
    }
    return cary.length ? { cs: N.sjednot2(cary), sirka: t.sirka } : null;
  }
  /** Text na horní ploše z = zh: vystouplý (přidá) nebo vyražený (odečte). */
  function textNaPlochu(N, K, p, m, zh, mapa) {
    const tx = K.textPro(p);
    if (!p.text.pouzit || !tx.obsah) return m;
    if (tx.nevejde) return m;
    const h = Math.min(tx.prilisDlouhy ? tx.vyskaVejde : p.text.vyska, tx.maxVyska);   // nevejde se → zmenšit (Kontrola hlásí)
    const t = textCS(N, K, tx.obsah, h, (u, v, w) => mapa(u, v, w, h));
    if (!t) return m;
    const hl = p.text.hloubka;
    // vystouplé písmo zapuštěné o hranu dílu: přečnívá-li přes rovnou plochu na zaoblení/sražení, nevisí (svislé boky)
    if (p.text.styl === 'vystouply') return N.spoj([m, N.vysunZ(t.cs, Math.max(0.2, zh - K.hranyR(p) - 0.01), zh + hl)]);
    return N.rozdil(m, [N.vysunZ(t.cs, zh - hl, zh + 1)]);
  }

  /** Řez štěrbinou: hranol |x| ≤ g/2, y0…y1, svisle skrz desku 0…H; dole vchod (sražení 45° velikosti v), nahoře náběh c. */
  function sterbinaRez(N, g, y0, y1, H, c, v) {
    const r = (a) => N.obdelnik(-g / 2 - a, y0 - a, g / 2 + a, y1 + a);
    const casti = [N.vysunZ(r(0), -1, H + 1)];
    if (v > 0.01) casti.push(N.kk(N.M.hull([plat(N, r(v + 1), -1), plat(N, r(0), v)])));
    if (c > 0.01) casti.push(N.kk(N.M.hull([plat(N, r(0), H - c - 0.01), plat(N, r(c + 1), H + 1)])));
    return N.spoj(casti);
  }

  /* ---------------- síť ---------------- */
  /** Manifold → síť pro náhled a export (svaření shodných vrcholů ve float32, kontrola těles, plocha). */
  function sit(kk, m0, jmeno, nazev, barva) {
    let m = kk(m0.simplify(1e-4));
    const st = m.status();
    if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
    if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
    let casti = m.decompose();
    if (casti.length > 1 && casti.some(c => c.volume() < 0.5)) {
      const velke = casti.filter(c => c.volume() >= 0.5);
      if (velke.length) { for (const c of casti) (c.volume() < 0.5 ? c.delete() : kk(c)); m = velke.reduce((a, b) => kk(a.add(b))); casti = m.decompose(); }
    }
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
  /** Díl do sestavy: R = matice 3 × 3 po řádcích (vlastní rotace, det = +1), pak posun t. */
  function preved(d, R, t) {
    const P = new Float32Array(d.poz.length), Q = d.poz;
    for (let i = 0; i < P.length; i += 3) {
      const x = Q[i], y = Q[i + 1], z = Q[i + 2];
      P[i] = R[0] * x + R[1] * y + R[2] * z + t[0];
      P[i + 1] = R[3] * x + R[4] * y + R[5] * z + t[1];
      P[i + 2] = R[6] * x + R[7] * y + R[8] * z + t[2];
    }
    return Object.assign({}, d, { poz: P });
  }
  const ROT = {
    xz: [0, 0, 1, 0, -1, 0, 1, 0, 0],        // (x, y, z) → (z, −y, x)
    yzx: [0, 1, 0, 0, 0, 1, 1, 0, 0],        // (x, y, z) → (y, z, x)
    drzak: [0, 0, -1, 0, 1, 0, 1, 0, 0],     // (x, y, z) → (−z, y, x)
    zY: [1, 0, 0, 0, 0, 1, 0, -1, 0],        // (x, y, z) → (x, z, −y)
    xY: [0, -1, 0, 1, 0, 0, 0, 0, 1],        // (x, y, z) → (−y, x, z)
    zYm: [-1, 0, 0, 0, 0, -1, 0, -1, 0],     // (x, y, z) → (−x, −z, −y)
  };

  /* ---------------- spona ---------------- */
  function obrysSpony(N, p, o) {
    const sp = p.spona, { bx, by } = o.sp;
    let ob;
    if (sp.tvar === 'oval') {
      const ax = bx * 1.2, okr = o.g / 2 + 0.6 * sp.celist;
      const ay = Math.max(by + 0.6 * sp.celist, (o.Ls / 2) / Math.sqrt(Math.max(0.05, 1 - (okr / ax) ** 2)));
      const n = 96;
      ob = N.poly(Array.from({ length: n }, (_, i) => { const a = 2 * Math.PI * i / n; return [ax * Math.cos(a), ay * Math.sin(a)]; }));
    } else {
      ob = zaoblObd(N, -bx, -by, bx, by, sp.zaobleni);
      if (sp.tvar === 'kost') {
        const rl = bx * 1.45;
        ob = N.sjednot2([ob, N.kruh(rl, 0, by - rl * 0.75), N.kruh(rl, 0, -by + rl * 0.75)]);
      }
    }
    return ob;
  }
  function postavSponu(N, K, p, o, kk) {
    const sp = p.spona, st = p.sterbina, H = sp.tl, bx = o.sp.bx;
    let ob = obrysSpony(N, p, o);
    const b = ob.bounds(), yMin = b.min[1], yMax = b.max[1];
    const otvory = [];
    if (sp.doplnek === 'ucho') {
      const Ru = sp.uchoD / 2 + 3, cy = yMin - Ru + 2.5;
      ob = N.sjednot2([ob, N.kk(N.CS.hull([N.kruh(Ru, 0, cy), N.obdelnik(-Math.min(bx, Ru), cy, Math.min(bx, Ru), yMin + 3)]))]);
      otvory.push(N.vysunZ(N.kruh(sp.uchoD / 2, 0, cy), -1, H + 1));
    } else if (sp.doplnek === 'hacek') {
      const hm = sp.hacekMezera, hw = Math.max(bx, hm / 2 + 4), y0 = yMin - 14;
      ob = N.sjednot2([ob, zaoblObd(N, -hw, y0, hw, yMin + 3, 2)]);
      const zar = N.sjednot2([N.obdelnik(-hm / 2, y0 - 1, hm / 2, yMin - 3), N.poly([[-hm / 2 - 1.5, y0 - 0.01], [hm / 2 + 1.5, y0 - 0.01], [hm / 2, y0 + 1.5], [-hm / 2, y0 + 1.5]])]);
      otvory.push(N.vysunZ(zar, -1, H + 1));
    }
    const hp = hranyP(p);
    let m = N.hrany(ob, 0, H, hp.hore, hp.dole, 'Spona');
    // štěrbina: zavřená, nebo otevřená k +y (s rozšířeným ústím v rovině desky)
    const otevrena = sp.vstup === 'otevrena';
    const y1 = otevrena ? yMax + 6 : o.Ls / 2;
    otvory.push(sterbinaRez(N, o.g, -o.Ls / 2, y1, H, st.nabeh, st.vchod));
    if (otevrena) {
      const yk = yMax, f = 2.5, g2 = o.g / 2;
      otvory.push(N.vysunZ(N.poly([[-g2, yk - f], [g2, yk - f], [g2 + f + 1, yk + 1], [-g2 - f - 1, yk + 1]]), -1, H + 1));
    }
    m = N.rozdil(m, otvory);
    // text na čelisti +x, čte se podél y, písmo „nahoru“ k −x (vlastní pohled shora)
    const x0 = o.g / 2 + st.nabeh + 0.8;   // za sražením štěrbiny
    m = textNaPlochu(N, K, p, m, H, (u, v, w, h) => [x0 + h - v, u - w / 2]);
    return m;
  }

  /* ---------------- klíč ---------------- */
  function rukojet(N, K, k) {
    const pl = K.plochaRukojeti(k);
    if (k.rukojet === 'kolecko') {
      const n = Math.max(8, Math.round(2 * Math.PI * pl.rw / 8));
      const zub = [];
      for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n; zub.push(N.kruh(2, (pl.rw + 0.6) * Math.cos(a), (pl.rw + 0.6) * Math.sin(a), 16)); }
      return N.kk(N.kruh(pl.rw).subtract(N.sjednot2(zub)));
    }
    if (k.rukojet === 'klika') return N.kk(N.CS.hull([N.kruh(pl.rc), N.kruh(7, pl.rw - 7, 0)]));
    const a = pl.rw - pl.rl;
    return N.sjednot2([N.kk(N.CS.hull([N.kruh(pl.rc), N.kruh(pl.rl, a, 0)])), N.kk(N.CS.hull([N.kruh(pl.rc), N.kruh(pl.rl, -a, 0)]))]);
  }
  /** Rukojeť dole (z 0…tl) + případně knoflík kliky + text na horní ploše. */
  function rukojetTeleso(N, K, p) {
    const k = p.klic, hr = K.hranyRukojeti(p), pl = K.plochaRukojeti(k, hr), tl = k.rukojetTl, hp = hranyP(p, Math.max(hr, 0.01));
    const casti = [N.hrany(rukojet(N, K, k), 0, tl, hp.hore, hp.dole, 'Rukojeť klíče')];
    if (k.rukojet === 'klika') casti.push(N.hrany(N.kruh(5, pl.rw - 7, 0), tl - 0.01, tl + 12, hp.hore, null, 'Knoflík kliky'));
    let m = N.spoj(casti);
    m = textNaPlochu(N, K, p, m, tl, (u, v, w, h) => [pl.x0 + u + Math.max(0, (pl.x1 - pl.x0 - w) / 2), v - h / 2]);
    return m;
  }
  const prurezTyce = (N, k) => (k.prurez === 'sestihran' ? N.zaobli(sestiuhelnik(N, k.d, 0, 0, Math.PI / 6), Math.min(1.2, k.d * 0.1)) : N.kruh(k.d / 2));
  function postavKlic(N, K, p, o) {
    const k = p.klic, tl = k.rukojetTl, zs = tl + k.spod, zTop = o.kl.zTop, gk = o.gk;
    const sec = prurezTyce(N, k);
    // náběh tyče do rukojeti (kužel 45°) – stojí jen na rovné části horní plochy (za zaoblením/sražením hrany)
    const rk = Math.min(k.d / 2 + 2.5, k.d / 2 + 3 - K.hranyRukojeti(p) - 0.3), hk = rk - k.d / 2;
    const casti = [rukojetTeleso(N, K, p), hk > 0.3 ? N.valec(rk, k.d / 2, tl - 0.01, tl + hk) : null, N.vysunZ(sec, tl, zs)];
    // vidlice: průřez bez pásu štěrbiny, zaoblené hrany štěrbiny
    const vid = N.kk(N.zaobli(N.kk(sec.subtract(N.obdelnik(-gk / 2, -k.d, gk / 2, k.d))), 0.6).intersect(sec));   // nikdy nepřesáhne tyč pod sebou
    casti.push(N.hrany(vid, zs - 0.01, zTop, hranyP(p).hore, null, 'Vidlice klíče'));
    let m = N.spoj(casti);
    // náběh ústí vidlice shora (45°)
    const c = 1, pas = a => N.obdelnik(-gk / 2 - a, -k.d, gk / 2 + a, k.d);
    m = N.rozdil(m, [N.kk(N.M.hull([plat(N, pas(0), zTop - c), plat(N, pas(c + 1), zTop + 1)]))]);
    return m;
  }

  /* ---------------- klíč s držákem ---------------- */
  function postavKlicDrzaku(N, K, p, o) {
    const k = p.klic, d = o.dr, tl = k.rukojetTl, s = d.s, gk = o.gk;
    const zc0 = d.zc0, zTopCone = d.zTopCone, zw = d.zw;
    const hex = sestiuhelnik(N, s);
    const sec = prurezTyce(N, k);
    const casti = [rukojetTeleso(N, K, p), N.vysunZ(hex, tl - 0.01, zc0 + 0.01)];
    // spodní kužel 45° končí kousek za kružnicí tyče (mnohoúhelníky tyče a kužele nemají stejné vrcholy – žádné lemy dolů)
    const hc1 = d.hc, r1 = s / 2 + hc1;
    const zTop0 = zTopCone - d.hT;   // horní přechod tyč → čep 2 (kužel 45°, zúžení i rozšíření)
    if (d.hc > 0.05) {
      casti.push(N.valec(s / 2, r1, zc0, zc0 + hc1));
    }
    // horní přechod: začíná uvnitř tyče, končí za opsanou kružnicí čepu (bez lemů dolů)
    casti.push(N.valec(d.rA, d.rB, zTop0, zTopCone));
    casti.push(N.vysunZ(sec, zc0 + (d.hc > 0.05 ? hc1 : 0) - 0.01, zTop0 + 0.01));
    const hpc = hranyP(p).hore;   // čelo čepu – menší hrana, aby čep v lůžku nosil celou délkou
    casti.push(N.hrany(hex, zTopCone - 0.01, d.kTop, hpc && { druh: hpc.druh, r: Math.min(hpc.r, 0.8) }, null));
    let m = N.spoj(casti);
    // okénko pro tubu: pás |x| ≤ gk/2 skrz v y, nahoře stříška 45° (žádný vodorovný strop)
    const z0 = zw - o.Ls / 2, z1 = zw + o.Ls / 2;
    const okno = N.poly([[-gk / 2, z0], [gk / 2, z0], [gk / 2, z1], [0, z1 + gk / 2], [-gk / 2, z1]]);
    m = N.rozdil(m, [N.vysunY(okno, -k.d, k.d)]);
    return m;
  }
  function postavDrzak(N, K, p, o) {
    const d = o.dr, st = p.sterbina, H = d.hd, sb = d.s + 2 * p.drzak.vule;
    const hp = hranyP(p);
    const casti = [N.hrany(zaoblObd(N, -d.bx, -d.by, d.bx, d.by, 2), 0, H, hp.hore, hp.dole, 'Deska držáku')];
    // náběh mezi deskou a ramenem končí před sražením štěrbiny (rovnoběžné plochy 45° se neprotnou)
    const f = Math.max(0, Math.min(3, d.Lr / 2 - o.Ls / 2 - st.nabeh - 0.4));
    for (const sg of [-1, 1]) {
      const ya = sg * d.Lr / 2, yb = sg * (d.Lr / 2 + d.ta);
      casti.push(N.hrany(N.obdelnik(-d.wa / 2, Math.min(ya, yb), d.wa / 2, Math.max(ya, yb)), 0, d.zArmTop, hp.hore, hp.dole, 'Rameno držáku'));
      // náběh mezi deskou a ramenem (45°, plocha míří nahoru)
      // šířka náběhu = rovná část ramene a desky (bez pásu zaoblené/sražené hrany), jinak by jeho spodek visel nad hranou
      const xn = d.wa / 2 - K.hranyR(p) - 0.05;
      // spodek náběhu pod pásem hrany desky (tam má deska plný obrys i v zaoblených rozích) – nikde nevisí
      const zn = H - Math.min(K.hranyR(p), H - 0.5) - 0.01, yn0 = sg * d.Lr / 2 - sg * f, yn1 = sg * d.Lr / 2 + sg * 0.01;
      if (f > 0.3) casti.push(N.vysunX(N.poly([[yn0, zn], [yn1, zn], [yn1, H + f], [yn0, H]]), -xn, xn));
    }
    let m = N.spoj(casti);
    // lůžka: šestiúhelník s vrcholy vlevo/vpravo (rovina x–z), vstup shora o šířce e, náběh nahoře
    const vrch = d.zArmTop;
    const luzko = N.sjednot2([
      sestiuhelnik(N, sb, 0, d.zA),
      N.obdelnik(-d.e / 2, d.zA, d.e / 2, vrch + 1),
      N.poly([[-d.e / 2, vrch - 1.2], [d.e / 2, vrch - 1.2], [d.e / 2 + 2.2, vrch + 1], [-d.e / 2 - 2.2, vrch + 1]]),
    ]);
    const rez = [N.vysunY(luzko, -d.by - 1, d.by + 1), sterbinaRez(N, o.g, -o.Ls / 2, o.Ls / 2, H, st.nabeh, st.vchod)];
    m = N.rozdil(m, rez);
    return m;
  }

  /* ---------------- lis ---------------- */
  function bocniceCS(N, l, zb = 0) {
    const r = l.wx / 2;
    return N.sjednot2([N.obdelnik(-r, zb, r, l.zt - r), N.kruh(r, 0, l.zt - r)]);
  }
  function postavRam(N, K, p, o) {
    const l = o.ls, ls = p.lis, kapka = p.diry !== 'kruh';
    const tx = K.textPro(p), sText = p.text.pouzit && tx.obsah;
    const bxl = Math.max(l.wx / 2, ls.valecD / 2 + (sText ? p.text.vyska + 4 + K.hranyR(p) : 2));
    const hp = hranyP(p);
    const casti = [N.hrany(zaoblObd(N, -bxl, -l.yOut, bxl, l.yOut, hp.hore ? hp.hore.r : 0), 0, l.z0, hp.hore, hp.dole, 'Základna rámu')];
    // bočnice sahá pod podložku (zaoblení čel na spodní hraně by visela) – rám se pak sřízne rovinou z = 0
    const bc = bocniceCS(N, l, hp.hore ? -hp.hore.r - 1 : 0);
    // bočnice: čela (líce ±y) se zaoblí/srazí z obou stran – jsou svislá, převis nevzniká; profil (x, z) vytažený podél y
    const bocnice = (y0, y1) => N.kk(N.kk(N.hrany(bc, 0, y1 - y0, hp.hore, hp.hore, 'Bočnice rámu').rotate([90, 0, 0])).translate([0, y1, 0]));
    casti.push(bocnice(l.yIn, l.yOut), bocnice(-l.yOut, -l.yIn));
    let m = N.spoj(casti);
    if (hp.hore) m = N.kk(m.intersect(N.kvadr(-1e3, -1e3, 0, 1e3, 1e3, 1e3)));
    const dir = N.sjednot2([diraCS(N, l.rh, 0, l.z1, kapka), diraCS(N, l.rh, 0, l.z2, kapka)]);
    m = N.rozdil(m, [N.vysunY(dir, -l.yOut - 1, l.yOut + 1)]);
    // text na přední části základny, čte se podél y
    const x0 = ls.valecD / 2 + 1.5;
    m = textNaPlochu(N, K, p, m, l.z0, (u, v, w, h) => [x0 + h - v, u - w / 2]);
    return m;
  }
  function postavValec(N, K, p, o) {
    const l = o.ls, ls = p.lis, r = ls.valecD / 2, Lv = l.Lv, c = 0.6;
    let sec = N.kruh(r);
    if (ls.povrch === 'vroubky') {
      const n = Math.max(12, Math.round(2 * Math.PI * r / 3)), dr = 0.5, bw = 0.6;
      const zub = [];
      for (let i = 0; i < n; i++) {
        const a = 2 * Math.PI * i / n, ca = Math.cos(a), sa = Math.sin(a);
        const P = (rr, t) => [rr * ca - t * sa, rr * sa + t * ca];
        zub.push(N.poly([P(r + 1, -bw - 1), P(r + 1, bw + 1), P(r - dr, 0)]));
      }
      sec = N.kk(sec.subtract(N.sjednot2(zub)));
    }
    sec = N.kk(sec.subtract(l.bor.hex ? sestiuhelnik(N, l.bor.s) : N.kruh(l.bor.r)));
    let m = N.vysunZ(sec, 0, Lv);
    const obal = N.spoj([N.valec(r - c, r + 0.01, -0.001, c), N.valec(r + 0.01, r + 0.01, c - 0.01, Lv - c + 0.01), N.valec(r + 0.01, r - c, Lv - c, Lv + 0.001)]);
    m = N.kk(N.M.intersection([m, obal]));
    return m;
  }
  /** Tištěná osa naležato: šestihran s plochou dole (šikminy 30° od svislice), hlava na začátku (také plochou dole). */
  function postavOsu(N, K, p, o) {
    const l = o.ls, s = p.lis.osaS, sh = s + 6, L = 2 * l.yOut + 0.3 + 6;
    const hex = (ss) => sestiuhelnik(N, ss, 0, ss / 2, 0);
    // v rovině (y, z): vrcholy vlevo/vpravo, plocha dole na z = 0
    const m = N.spoj([N.vysunX(hex(sh), 0, 4), N.vysunX(hex(s), 3.99, 4 + L)]);
    // sražení konce 0,5 mm kvůli navlékání
    return m;
  }
  function postavKliku(N, K, p, o) {
    const l = o.ls, ls = p.lis, rn = Math.max(l.ra + 4, 7), tk = 5;
    // konec ramene větší o hranu, aby knoflík Ø 10 stál na rovné ploše
    const ram = N.kk(N.CS.hull([N.kruh(rn), N.kruh(5.5 + K.hranyR(p), ls.klikaR, 0)]));
    const hp = hranyP(p);
    let m = N.spoj([N.hrany(ram, 0, tk, hp.hore, hp.dole, 'Klika'), N.hrany(N.kruh(5, ls.klikaR, 0), tk - 0.01, tk + 14, hp.hore, null)]);
    m = N.rozdil(m, [N.vysunZ(sestiuhelnik(N, ls.osaS + 2 * ls.vuleNaboj), -1, tk + 1)]);
    return m;
  }
  function postavPojistku(N, K, p, o) {
    const l = o.ls, ls = p.lis;
    const hp = hranyP(p);
    return N.rozdil(N.hrany(N.kruh(l.dPoj / 2), 0, l.tPoj, hp.hore, hp.dole), [N.vysunZ(sestiuhelnik(N, ls.osaS + 2 * ls.vuleNaboj), -1, l.tPoj + 1)]);
  }

  /* ---------------- kontext sestavy: tuba ---------------- */
  /** Průřez tuby (stadion šířky w a tloušťky h) v rovině (y, z) se středem zc. */
  const stadion = (N, w, h, zc) => N.kk(N.CS.hull([N.kruh(h / 2, -(w / 2 - h / 2), zc, 16), N.kruh(h / 2, w / 2 - h / 2, zc, 16)]));
  /** Tuba podél x: plochá od xa do xb (tloušťka t), přechod do kulata, válec, rameno, hrdlo a víčko. */
  function tubaKontext(N, kk, p, xa, xb, zc) {
    const tb = p.tuba, D = tb.prumer, t = Math.max(0.3, tb.tloustka), W = tb.sirka;
    const obvod = Math.PI * D;
    const rez = (h, x) => { const w = (obvod - Math.PI * h) / 2 + h; return N.vysunX(stadion(N, Math.max(w, h + 0.1), h, zc), x, x + 0.05); };
    const casti = [N.vysunX(stadion(N, W, t, zc), xa, xb)];
    const Lp = 0.9 * D, kroky = 6;
    for (let i = 0; i < kroky; i++) {
      const h0 = t + (D - t) * (i / kroky) ** 0.8, h1 = t + (D - t) * ((i + 1) / kroky) ** 0.8;
      casti.push(kk(N.M.hull([rez(h0, xb + Lp * i / kroky), rez(h1, xb + Lp * (i + 1) / kroky - 0.05)])));
    }
    const xr = xb + Lp, zbyva = Math.max(10, tb.delka - (xb - xa) - Lp);
    const valec = (r0, r1, x0, x1) => kk(kk(kk(N.M.cylinder(x1 - x0, r0, r1, 48)).rotate([0, 90, 0])).translate([x0, 0, zc]));
    casti.push(valec(D / 2, D / 2, xr - 0.05, xr + zbyva));
    const xh = xr + zbyva, hr = 0.22 * D, dh = Math.max(6, 0.3 * D);
    casti.push(valec(D / 2, dh / 2, xh - 0.01, xh + hr), valec(dh / 2, dh / 2, xh + hr - 0.01, xh + hr + 4));
    const tuba = N.spoj(casti);
    const vicko = valec(Math.max(dh / 2 + 3, 0.42 * D), Math.max(dh / 2 + 3, 0.42 * D), xh + hr + 1.5, xh + hr + 1.5 + Math.max(10, 0.4 * D));
    return [sit(kk, tuba, 'tuba', 'Tuba', KONTEXT.tuba), sit(kk, vicko, 'vicko', 'Víčko', KONTEXT.vicko)].map(d => Object.assign(d, { kontext: true }));
  }
  /** Navinutá role kolem osy y ve výšce zc na x = xc. */
  function role(N, kk, r, W, xc, zc) {
    const m = kk(kk(kk(N.M.cylinder(W, r, r, 64)).rotate([90, 0, 0])).translate([xc, W / 2, zc]));
    return Object.assign(sit(kk, m, 'role', 'Navinutá tuba', KONTEXT.tuba), { kontext: true });
  }

  /* ---------------- kalibrační vzorky ---------------- */
  function cislaNaPlochu(N, K, m, cisla, h, zh, mapaI) {
    const P2 = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
    const cs = [];
    cisla.forEach((c, i) => { const t = textCS(N, K, String(c), h, mapaI(i)); if (t) cs.push(t.cs); void P2; });
    return cs.length ? N.rozdil(m, [N.vysunZ(N.sjednot2(cs), zh - 0.6, zh + 1)]) : m;
  }
  function kalibrace(N, K, p, o, kk) {
    const vys = [], R = K.kalibrace(p);
    for (const r of R) {
      if (r.id === 'sterbiny') {
        const pt = 7.5, n = r.hodnoty.length, Ly = o.Ls + 14, H = 4;
        let m = N.kvadr(0, 0, 0, n * pt, Ly, H);
        m = N.rozdil(m, r.hodnoty.map((g, i) => {
          const rez = sterbinaRez(N, g, 9, 9 + o.Ls, H, 0.4, 0.4);
          return N.kk(rez.translate([(i + 0.5) * pt, 0, 0]));
        }));
        m = cislaNaPlochu(N, K, m, r.hodnoty.map((_, i) => i + 1), 4, H, i => (u, v, w) => [(i + 0.5) * pt + u - w / 2, 2.5 + v]);
        vys.push(Object.assign(sit(kk, m, 'kal_sterbiny', 'Kalibrace – lišta štěrbin', KONTEXT.kal), { rada: r.id, pozn: `mezery ${r.hodnoty.map(x => K.fmt(x, 1)).join(' / ')} mm` }));
      }
      if (r.id === 'sestihran' || r.id === 'osy') {
        const hexa = r.id === 'sestihran';
        const d = o.dr, l = o.ls;
        const tl = hexa ? d.ta : p.lis.stena;
        const rr = hexa ? (d.s + 2 * p.drzak.vule) / S3 : l.ra + 0.6;
        const pw = 2 * rr + 9, n = r.hodnoty.length, pat = 3, fy = Math.max(tl / 2 + 5, 7.5);
        const zc = pat + 3.5 + rr, vrch = zc + rr + 3;
        let m = N.spoj([N.kvadr(0, -fy, 0, n * pw, fy, pat), N.kvadr(0, -tl / 2, 0, n * pw, tl / 2, vrch)]);
        const rez = [];
        r.hodnoty.forEach((h, i) => {
          const cx = (i + 0.5) * pw;
          if (hexa) {
            const e = 2 * d.s / S3 - h;
            rez.push(N.sjednot2([sestiuhelnik(N, d.s + 2 * p.drzak.vule, cx, zc), N.obdelnik(cx - e / 2, zc, cx + e / 2, vrch + 1),
              N.poly([[cx - e / 2, vrch - 1.2], [cx + e / 2, vrch - 1.2], [cx + e / 2 + 2.2, vrch + 1], [cx - e / 2 - 2.2, vrch + 1]])]));
          } else rez.push(diraCS(N, l.ra + h, cx, zc, p.diry !== 'kruh'));
        });
        m = N.rozdil(m, [N.vysunY(N.sjednot2(rez), -tl, tl)]);
        const hc = Math.min(3.6, fy - tl / 2 - 1.2);
        m = cislaNaPlochu(N, K, m, r.hodnoty.map((_, i) => i + 1), hc, pat, i => (u, v, w) => [(i + 0.5) * pw + u - w / 2, tl / 2 + 0.6 + v]);
        vys.push(Object.assign(sit(kk, m, 'kal_' + r.id, hexa ? 'Kalibrace – lůžka šestihranu' : 'Kalibrace – díry os', KONTEXT.kal), { rada: r.id, pozn: `${r.jednotka} ${r.hodnoty.map(x => K.fmt(x, 2)).join(' / ')}` }));
        if (hexa) {
          const cep = N.spoj([N.vysunZ(sestiuhelnik(N, d.s), 0, d.ta + 6), N.valec(d.s / 2, d.s / 2 - 0.8, d.ta + 5.99, d.ta + 6.8)]);
          vys.push(Object.assign(sit(kk, cep, 'kal_cep', 'Kalibrace – čep šestihranu', svetlejsi(KONTEXT.kal)), { rada: r.id, pozn: `šestihran ${K.fmt(d.s, 1)} mm` }));
        } else {
          const s = p.lis.osaS;
          const osa = N.vysunX(sestiuhelnik(N, s, 0, s / 2, 0), 0, 2 * tl + 24);
          vys.push(Object.assign(sit(kk, osa, 'kal_osa', 'Kalibrace – krátká osa', svetlejsi(KONTEXT.kal)), { rada: r.id, pozn: `šestihran ${K.fmt(s, 1)} mm` }));
        }
      }
    }
    return vys;
  }

  /* ---------------- sestavení ---------------- */
  /** Postaví díly. volby.kalibrace = i kalibrační vzorky. → {dily, sestava, kalibrace, o, cas} */
  function postav(w, p, volby = {}, K) {
    const t0 = Date.now(), smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const N = nastroje(w, kk);
    try {
      const o = K.odvozene(p), barva = K.BARVY[p.vzhled.barva].hex, barva2 = svetlejsi(barva);
      const dily = [], sestava = [];
      const pohledy = [];
      /** Průmět dílu do roviny pro výkres (shora = x–y, zepredu = x–z, zboku = y–z). */
      const prumet = (m, jak, nazev) => {
        if (!volby.pohledy) return;
        const T = { shora: null, zepredu: [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1], zboku: [0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1] }[jak];
        const cs = kk(kk((T ? kk(m.transform(T)) : m).project()).simplify(0.01));
        pohledy.push({ nazev, polys: cs.toPolygons().map(pl => pl.map(q => [q[0], q[1]])) });
      };
      const dil = (m, jmeno, nazev, b, pozn, pr) => {
        const d = sit(kk, m, jmeno, nazev, b); d.pozn = pozn || ''; dily.push(d);
        for (const [jak, n] of pr || []) prumet(m, jak, n);
        return d;
      };
      const druh = p.druh;
      if (druh === 'spona') {
        const d = dil(postavSponu(N, K, p, o, kk), 'spona', 'Posuvná spona', barva, `štěrbina ${K.fmt(o.Ls, 1)} × ${K.fmt(o.g, 2)} mm`, [['shora', 'Spona – shora'], ['zepredu', 'Spona – zepředu']]);
        sestava.push(preved(d, ROT.xz, [-p.spona.tl / 2, 0, 0]));
        sestava.push(...tubaKontext(N, kk, p, -0.45 * p.tuba.delka, 0, 0));
      } else if (druh === 'klic') {
        const d = dil(postavKlic(N, K, p, o), 'klic', 'Navíjecí klíč', barva, `štěrbina ${K.fmt(o.gk, 2)} × ${K.fmt(o.Ls, 1)} mm`, [['zepredu', 'Klíč – zepředu'], ['shora', 'Klíč – shora']]);
        const yc = p.klic.rukojetTl + p.klic.spod + (o.Ls + 1) / 2;
        sestava.push(preved(d, ROT.yzx, [0, -yc, 0]));
        const rr = Math.sqrt((p.klic.d / 2) ** 2 + 0.35 * p.tuba.delka * (p.tuba.tloustka + 0.2) / Math.PI);
        sestava.push(role(N, kk, rr, p.tuba.sirka, 0, 0));
        sestava.push(...tubaKontext(N, kk, p, 0, 0.35 * p.tuba.delka, rr - p.tuba.tloustka / 2));
      } else if (druh === 'drzak') {
        const d = o.dr;
        const kl = dil(postavKlicDrzaku(N, K, p, o), 'klic', 'Klíč s čepy', barva, `čepy šestihran ${K.fmt(d.s, 1)} mm, okénko ${K.fmt(o.gk, 2)} × ${K.fmt(o.Ls, 1)} mm`, [['zepredu', 'Klíč – zepředu']]);
        const dr = dil(postavDrzak(N, K, p, o), 'drzak', 'Držák (jezdec s rameny)', barva2, `štěrbina ${K.fmt(o.Ls, 1)} × ${K.fmt(o.g, 2)} mm, lůžka po 60°`, [['zboku', 'Držák – zboku'], ['zepredu', 'Držák – zepředu (lůžko)']]);
        const xs = 0;   // horní plocha desky držáku v sestavě
        sestava.push(preved(dr, ROT.drzak, [xs + d.hd, 0, 0]));
        const yc = d.zw;
        sestava.push(preved(kl, ROT.yzx, [xs - d.zA + d.hd, -yc, 0]));
        const rr = Math.min(p.drzak.rameno - 2, Math.sqrt((p.klic.d / 2) ** 2 + 0.35 * p.tuba.delka * (o.g) / Math.PI));
        sestava.push(role(N, kk, rr, p.tuba.sirka, xs - d.zA + d.hd, 0));
        sestava.push(...tubaKontext(N, kk, p, xs - d.zA + d.hd, xs + d.hd + 4, 0));
      } else {
        const l = o.ls, ls = p.lis;
        const ram = dil(postavRam(N, K, p, o), 'ram', 'Rám (bočnice se základnou)', barva, (p.diry === 'kruh' ? `kruhové díry os Ø ${K.fmt(2 * l.rh, 2)} mm` : `díry os Ø ${K.fmt(2 * l.rh, 2)} mm jako kapka`), [['zepredu', 'Rám – zboku (díry os)'], ['zboku', 'Rám – zepředu']]);
        const valec = postavValec(N, K, p, o);
        const v1 = dil(valec, 'valec_horni', 'Váleček horní', barva2, `Ø ${K.fmt(ls.valecD, 1)} × ${K.fmt(l.Lv, 1)} mm${ls.povrch === 'vroubky' ? ', vroubky' : ''}`, [['shora', 'Váleček – shora']]);
        const v2 = dil(valec, 'valec_dolni', 'Váleček dolní', barva2, `mezera mezi válečky ${K.fmt(l.gl, 2)} mm`);
        sestava.push(ram);
        sestava.push(preved(v1, ROT.zY, [0, -l.Lv / 2, l.z2]), preved(v2, ROT.zY, [0, -l.Lv / 2, l.z1]));
        if (ls.osa === 'tistena') {
          const osa = postavOsu(N, K, p, o), s = ls.osaS;
          const o1 = dil(osa, 'osa_horni', 'Osa horní', barva, `šestihran ${K.fmt(s, 1)} mm, tisk naležato`);
          const o2 = dil(osa, 'osa_dolni', 'Osa dolní', barva, `šestihran ${K.fmt(s, 1)} mm, tisk naležato`);
          const yHlava = -(l.yOut + 0.3 + 4);
          sestava.push(preved(o1, ROT.xY, [0, yHlava, l.z2 - s / 2]), preved(o2, ROT.xY, [0, yHlava, l.z1 - s / 2]));
          const kon = l.yOut + 0.3;
          if (l.klika) {
            const kl = dil(postavKliku(N, K, p, o), 'klika', 'Klika', barva2, `rameno ${K.fmt(ls.klikaR, 0)} mm, převod ${K.fmt(ls.klikaR / (ls.valecD / 2), 1)}:1`);
            sestava.push(preved(kl, ROT.zY, [0, kon, l.z2]));
          }
          const poj = postavPojistku(N, K, p, o);
          const pocet = l.klika ? 1 : 2;
          for (let i = 0; i < pocet; i++) {
            const horni = i === 0 && !l.klika;
            const pj = dil(poj, 'pojistka' + (i + 1), horni ? 'Pojistka horní osy' : 'Pojistka dolní osy', barva2, 'nasadí se na konec osy za bočnicí');
            sestava.push(preved(pj, ROT.zY, [0, kon, horni ? l.z2 : l.z1]));
          }
        } else {
          // šrouby / hřebíky jako kontext
          const r = l.dOsy / 2, Ld = 2 * l.yOut + 6;
          for (const z of [l.z1, l.z2]) {
            const m = N.spoj([kk(kk(kk(N.M.cylinder(Ld, r, r, 24)).rotate([90, 0, 0])).translate([0, Ld / 2, z])),
              kk(kk(kk(N.M.cylinder(r * 0.9, r * 1.8, r * 1.8, 24)).rotate([90, 0, 0])).translate([0, -l.yOut - 0.2, z]))]);
            sestava.push(Object.assign(sit(kk, m, 'osa', 'Šroub', KONTEXT.kov), { kontext: true }));
          }
        }
        const zc = l.z1 + ls.valecD / 2 + l.gl / 2;
        sestava.push(...tubaKontext(N, kk, p, -0.5 * p.tuba.delka, 0, zc));
      }
      const kal = volby.kalibrace ? kalibrace(N, K, p, o, kk) : [];
      const hrany = N.omezeni.filter((h, i, a) => a.findIndex(x => x.nazev === h.nazev) === i);
      return { dily, sestava, kalibrace: kal, pohledy, o, hrany, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Kontroly hotového modelu: těsná síť, jedno těleso, převisy v tiskové poloze, díl leží na podložce. */
  function kontrolyModelu(p, model) {
    const H = [], f = (x, d) => G.fmt(x, d);
    for (const d of model.dily.concat(model.kalibrace || [])) {
      const k = KRAB.kontrolaSite(d.poz, d.idx);
      if (!k.uzavrena) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť není uzavřená – export by sliceru vadil.` });
      if (d.teles > 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: díl se rozpadl na ${d.teles} kusy.` });
      const r = G.rozborTisku(d, p.tisk.uhel);
      if (r.previs > 2 && p.diry === 'kruh') H.push({ uroven: 'varovani', pole: ['diry'], text: `${d.nazev}: v tiskové poloze převisá ${f(r.previs, 0)} mm² (strop kruhových děr) – zapněte díry jako kapky (K).`, oprava: { text: 'díry jako kapka', pole: 'diry', hodnota: 'kapka' } });
      else if (r.previs > 2) H.push({ uroven: 'varovani', pole: ['tisk.uhel'], text: `${d.nazev}: v tiskové poloze převisá ${f(r.previs, 0)} mm² – zkontrolujte převisy (P).` });
      if (r.most > 3) H.push({ uroven: 'info', pole: [], text: `${d.nazev}: krátké mosty ${f(r.most, 0)} mm² (strop vyraženého písma nebo kruhové díry) – tisknou se bez podpor.` });
    }
    for (const h of model.hrany || []) {
      const text = h.je > 0 ? `${h.nazev}: hrana ${f(h.chteno, 1)} mm se nevejde – zmenšena na ${f(h.je, 1)} mm.`
        : `${h.nazev}: hrana ${f(h.chteno, 1)} mm se nevejde – díl zůstane s ostrou hranou.`;
      H.push({ uroven: 'info', pole: ['hrany.r'], text });
    }
    return H;
  }
  /** Plocha dílu na podložce (mm²) – trojúhelníky v nejnižší rovině s normálou dolů. */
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

  // nástroje stavby používá i obsah/radlo/stavba.js
  const API = { postav, kontrolyModelu, plochaNaPodlozce, sit, preved, ROT, svetlejsi, KONTEXT, nastroje, segmenty, zaoblObd, sestiuhelnik, diraCS, hranyP, textCS, textNaPlochu, cislaNaPlochu };
  if (uzel) module.exports = API; else window.VYTU_STAVBA = API;
})();
