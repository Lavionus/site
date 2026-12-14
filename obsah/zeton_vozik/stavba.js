/* Žeton do nákupního vozíku – stavba dílů přes manifold-3d (bez DOM, běží i v node). Volá ji jadro.js: ZETV.postav(w, p, volby).
   Všechny díly vznikají rovnou v tiskové poloze: lícem nahoru, z ≥ 0, celou spodní plochou na podložce, převisy ≤ 45°.
   - žeton (obyčejný, s očkem, sada): obrys vytažený do tloušťky Tz, horní hrana sražená/zaoblená, spodní sražení 45° (sloní noha);
     jazýček s okem (díra svisle), volitelně zesílený až za zámkem – náběh 45° roste nahoru, nic nepřevisá;
     nápis/symbol vyrytý do líce (nebo kapsa + vložka v úrovni povrchu), na rubu vyrytý zrcadlově (krátké mosty);
   - vyjímatelný klíč: hák (celá hlava, výkus podle předlohy 1Euro.stl, sbíhavé držadlo s okem) nebo pružný dutý rám
     (kapka, otevřený háček s mezerou v rameni, kost = dva kroužky s můstkem), otvory svisle skrz;
   - karabina: rám na konci jazýčku, pružná závora (konzola) se špičkou pod nosem – mezera v rovině podložky, svislé stěny;
   - pouzdro: kapsa na minci s římsou a otvorem pro palec, dva pružné oblouky (štěrbina za nimi) s výstupky 45°/45°.
   Hrany (vysunHrany) převzaty z vymackavac_tuby/stavba.js (stejný algoritmus pokosů). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const PISMO = () => (uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO);
  const segmenty = r => Math.max(16, Math.min(128, Math.ceil(2 * Math.PI * r / 0.6 / 4) * 4));
  const SEG_MINCE = 192;   // obrys žetonu a kapsy (chyba průměru < 0,004 mm)
  const KONTEXT = { mince: '#B4BAC3', kal: '#2EAD5B' };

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
      kvadr: (x0, y0, z0, x1, y1, z1) => kk(kk(M.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0])),
      valec: (r0, r1, z0, z1, x = 0, y = 0, n) => kk(kk(M.cylinder(z1 - z0, r0, r1, n || segmenty(Math.max(r0, r1)))).translate([x, y, z0])),
      spoj: arr => { const a = arr.filter(Boolean); return a.length === 1 ? a[0] : kk(M.union(a)); },
      sjednot2: arr => { const a = arr.filter(Boolean); return a.length === 1 ? a[0] : kk(CS.union(a)); },
      rozdil: (a, arr) => { const b = arr.filter(Boolean); return b.length ? kk(M.difference([a, ...b])) : a; },
      rozdil2: (a, arr) => { const b = arr.filter(Boolean); return b.length ? kk(CS.difference([a, ...b])) : a; },
      prunik2: (a, b) => kk(CS.intersection([a, b])),
      prunik: (a, b) => kk(M.intersection([a, b])),
      /** Uzavření: zaoblí vnitřní (vydutá) nároží poloměrem r – přechod jazýčku do mince. */
      zaoblitVnitrni: (cs, r) => (r > 0.02 ? kk(kk(cs.offset(r, 'Round', 2, 48)).offset(-r, 'Round', 2, 48)) : cs),
      /** Otevření: zaoblí vnější nároží poloměrem r (dno výřezu). */
      zaoblitVnejsi: (cs, r) => (r > 0.02 ? kk(kk(cs.offset(-r, 'Round', 2, 48)).offset(r, 'Round', 2, 48)) : cs),
      omezeni: [],
    };
    N.hrany = (cs, z0, z1, hore, dole, nazev) => {
      const v = vysunHrany(N, cs, z0, z1, hore, dole);
      if (nazev && hore && hore.r - v.rT > 0.05) N.omezeni.push({ nazev, chteno: hore.r, je: v.rT });
      if (nazev && dole && dole.r - v.rB > 0.05) N.omezeni.push({ nazev: nazev + ' (sražení dole)', chteno: dole.r, je: v.rB });
      return v.m;
    };
    return N;
  }
  const zaoblObd = (N, x0, y0, x1, y1, r) => {
    const rr = Math.max(0, Math.min(r, (x1 - x0) / 2 - 0.01, (y1 - y0) / 2 - 0.01));
    return rr > 0.05 ? N.kk(N.obdelnik(x0 + rr, y0 + rr, x1 - rr, y1 - rr).offset(rr, 'Round', 2, 24)) : N.obdelnik(x0, y0, x1, y1);
  };
  /** Stadion (úsečka s poloměrem r) z (x0, 0) do (x1, 0). */
  const stadion = (N, x0, x1, r) => N.kk(N.CS.hull([N.kruh(r, x0, 0, 48), N.kruh(r, x1, 0, 48)]));

  /* ---------------- hrany: sražení / zaoblení (převzato z vymackavac_tuby/stavba.js) ---------------- */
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
    return soucet > 0 && Math.abs(cs.area() - soucet / 2) < 1e-6 * soucet / 2 + 1e-3;
  }
  function urovne(druh, r, nahoru) {
    const L = [], m = Math.max(3, Math.min(10, Math.ceil(r * 5)));
    if (nahoru) {
      if (druh === 'zaobleni') for (let k = 0; k <= m; k++) { const f = k / m * Math.PI / 2; L.push([r * Math.sin(f), r * (1 - Math.cos(f))]); }
      else L.push([0, 0], [r, r]);
      return L;
    }
    if (druh === 'zaobleni') {
      const a = r * (1 - Math.SQRT1_2), mm = Math.max(2, Math.ceil(m / 2));
      L.push([0, 2 * a]);
      for (let k = mm; k >= 0; k--) { const f = k / mm * Math.PI / 4; L.push([r - r * Math.sin(f), r - r * Math.cos(f)]); }
    } else L.push([0, r], [r, 0]);
    return L;
  }
  const maxPosun = L => L.reduce((s, x) => Math.max(s, x[1]), 0);
  /** Profil cs vytažený z0…z1 s hranou nahoře (hore) a dole (dole) = {druh, r} | null. → {m, rT, rB} */
  function vysunHrany(N, cs0, z0, z1, hore, dole) {
    const H = z1 - z0;
    let rT = hore && hore.r > 0.05 ? hore.r : 0, rB = dole && dole.r > 0.05 ? dole.r : 0;
    if (rT + rB > H - 0.2) { const k = Math.max(0, H - 0.2) / (rT + rB); rT *= k; rB *= k; }
    if (rT < 0.05 && rB < 0.05) return { m: N.vysunZ(cs0, z0, z1), rT: 0, rB: 0 };
    let cs = cs0;
    const rO = Math.max(hore && hore.druh === 'zaobleni' ? rT : 0, dole && dole.druh === 'zaobleni' ? rB : 0);
    if (rO > 0.05) {
      const pocet = cs.toPolygons().length;
      for (const ro of [1.3 * rO + 0.2, rO + 0.2]) {
        const ot = N.kk(N.kk(cs.offset(-ro, 'Round', 2, 48)).offset(ro, 'Round', 2, 48));
        if (ot.area() > 0.9 * cs.area() && ot.toPolygons().length === pocet) { cs = ot; break; }
      }
    }
    cs = N.kk(cs.simplify(0.005));
    const polys = cs.toPolygons(), mit = pokosy(polys);
    const zmensi = (r, druh, nahoru) => {
      if (!r) return 0;
      const f = maxPosun(urovne(druh, 1, nahoru));
      let x = r; while (x >= 0.1 && !posunPlatny(N, polys, mit, x * f)) x *= 0.8; return x >= 0.1 ? x : 0;
    };
    rT = zmensi(rT, hore && hore.druh, true); rB = zmensi(rB, dole && dole.druh, false);
    if (!rT && !rB) return { m: N.vysunZ(cs0, z0, z1), rT: 0, rB: 0 };
    const L = [];
    if (rB) L.push(...urovne(dole.druh, rB, false)); else L.push([0, 0]);
    if (rT) {
      const T = urovne(hore.druh, rT, true).map(([h, d]) => [H - rT + h, d]);
      if (T[0][0] - L[L.length - 1][0] < 1e-6) T.shift();
      L.push(...T);
    } else L.push([H, 0]);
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
    for (const [x, y, z] of N.w.triangulate(posunuty(polys, mit, L[0][1]))) tri.push(x, z, y);
    for (const [x, y, z] of N.w.triangulate(posunuty(polys, mit, L[n][1]))) tri.push(n * V + x, n * V + y, n * V + z);
    let m;
    try { m = N.kk(N.M.ofMesh(new N.w.Mesh({ numProp: 3, vertProperties: poz, triVerts: new Uint32Array(tri) }))); }
    catch (e) { return { m: N.vysunZ(cs0, z0, z1), rT: 0, rB: 0 }; }
    if (m.status() !== 'NoError' || m.isEmpty()) return { m: N.vysunZ(cs0, z0, z1), rT: 0, rB: 0 };
    return { m, rT, rB };
  }
  /** Hrany podle projektu: nahoře sražení/zaoblení, dole sražení 45° proti sloní noze. */
  function hranyP(p) {
    const h = p.hrana;
    return {
      hore: h.druh === 'ostra' ? null : { druh: h.druh, r: h.r },
      dole: p.vule.slon > 0.05 ? { druh: 'srazeni', r: p.vule.slon } : null,
    };
  }

  /* ---------------- 2D tvary ---------------- */
  /** Obrys žetonu: kruh o poloměru R, nebo pravidelný n-úhelník (R přes rohy) s plochou čelem k +x (jazýček). */
  function obrysMince(N, R, n) {
    if (!n) return N.kk(N.CS.circle(R, SEG_MINCE));
    return N.poly(Array.from({ length: n }, (_, i) => { const a = Math.PI / n + 2 * Math.PI * i / n; return [R * Math.cos(a), R * Math.sin(a)]; }));
  }
  /** Tahy a plochy rozvrhu (jadro.rozvrh) jako CS. */
  function rozvrhCS(N, rz) {
    if (!rz || rz.prazdny) return null;
    const casti = [];
    for (const t of rz.tahy) {
      const b = t.body;
      if (b.length === 1) { casti.push(N.kruh(t.r, b[0][0], b[0][1], 12)); continue; }
      for (let i = 1; i < b.length; i++) casti.push(N.kk(N.CS.hull([N.kruh(t.r, b[i - 1][0], b[i - 1][1], 12), N.kruh(t.r, b[i][0], b[i][1], 12)])));
    }
    for (const pl of rz.plochy) casti.push(N.kk(new N.CS([pl], 'Positive')));
    return casti.length ? N.sjednot2(casti) : null;
  }
  /** Čísla kalibrace (jednotahové písmo) jako CS se středem (cx, cy). */
  function cisloCS(N, K, s, h, cx, cy) {
    const t = PISMO().text(String(s), h), r = K.tahPisma(h);
    return rozvrhCS(N, { tahy: t.cary.map(l => ({ body: l.map(([x, y]) => [cx - t.sirka / 2 + x, cy - h / 2 + y]), r })), plochy: [] });
  }

  /* ---------------- tělo dílu (žeton, klíč, karabina) ---------------- */
  /** spec: {obrys, rezy (CS skrz), vroubky: {R, n, h, uhelJaz} | null, lice, rub (rozvrhy)} → {telo, vlozka} */
  function teleso(N, K, p, o, spec, nazev) {
    const { hore, dole } = hranyP(p);
    let m = N.hrany(spec.obrys, 0, o.Tz, hore, dole, nazev);
    if (o.zes) {
      const z = o.zes, xmax = 400;
      const cz = N.prunik2(spec.obrys, N.obdelnik(z.xz, -200, xmax, 200));
      if (cz.area() > 0.5) {
        const mz = vysunHrany(N, cz, 0, z.T, hore, dole).m;
        const rampa = N.vysunY(N.poly([[z.xz, -1], [xmax + 1, -1], [xmax + 1, z.T], [z.xp, z.T], [z.xz, o.Tz]]), -201, 201);
        m = N.spoj([m, N.prunik(mz, rampa)]);
      }
    }
    const H = o.vyska + 1;
    const rezy = [];
    if (spec.vroubky) {
      const v = spec.vroubky, sir = Math.PI * 2 * v.R / v.n * 0.45, g = [];
      for (let i = 0; i < v.n; i++) {
        const a = 2 * Math.PI * i / v.n;
        const odJaz = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
        if (v.uhelJaz && odJaz < v.uhelJaz) continue;
        const c = Math.cos(a), s = Math.sin(a), r0 = v.R - v.h, r1 = v.R + 1;
        g.push(N.poly([[r0 * c - sir / 2 * s, r0 * s + sir / 2 * c], [r1 * c - sir / 2 * s, r1 * s + sir / 2 * c], [r1 * c + sir / 2 * s, r1 * s - sir / 2 * c], [r0 * c + sir / 2 * s, r0 * s - sir / 2 * c]]));
      }
      if (g.length) rezy.push(N.vysunZ(N.sjednot2(g), -1, H));
    }
    if (spec.rezy) rezy.push(N.vysunZ(spec.rezy, -1, H));
    const hl = p.text.hloubka;
    const lc = spec.lice && spec.lice.cislo ? cisloCS(N, K, spec.lice.cislo[0], 4, spec.lice.cislo[1], 0) : rozvrhCS(N, spec.lice), rb = rozvrhCS(N, spec.rub);
    if (lc) rezy.push(N.vysunZ(lc, spec.lice.z - hl, spec.lice.z + 1));
    if (rb) rezy.push(N.vysunZ(rb, -1, hl));
    m = N.rozdil(m, rezy);
    const vlozka = lc && p.text.styl === 'vlozka' ? N.vysunZ(lc, spec.lice.z - hl, spec.lice.z) : null;
    return { telo: m, vlozka };
  }
  /** Obrys žetonu s jazýčkem a okem (očko, sada s očkem) nebo bez (obyčejný). */
  function specZetonu(N, K, p, o, obsah) {
    let obrys = obrysMince(N, o.R, o.n), rezy = null, uhelJaz = 0;
    if (o.jaz) {
      const jz = o.jaz;
      obrys = N.zaoblitVnitrni(N.sjednot2([obrys, stadion(N, 0, jz.xc, jz.w / 2)]), p.jazycek.zaobleni);
      rezy = N.kruh(jz.ro, jz.xc, 0, segmenty(jz.ro) * 2);
      uhelJaz = Math.asin(Math.min(1, (jz.w / 2 + p.jazycek.zaobleni + 0.6) / o.R)) + Math.PI / 90;
    }
    const vroubky = p.hrana.vroubky && !o.n ? { R: o.R, n: p.hrana.pocet, h: p.hrana.hloubka, uhelJaz } : null;
    return { obrys, rezy, vroubky, lice: K.rozvrh(p, o, 'lice', obsah), rub: K.maRub(p) ? K.rozvrh(p, o, 'rub') : null };
  }
  function specKlice(N, K, p, o) {
    const k = p.klic, kl = o.kl, R = o.R;
    if (k.vyrez === 'hak') {
      // hák podle předlohy: hlava bez výkusu (volná křivka z jadra), držadlo = obal úseček na obvodu a oka konce (rovné, sbíhavé boky)
      const h = kl.hak, wH = k.drzadloS, wK = k.drzadloK;
      const naObvodu = y => [Math.sqrt(Math.max(0, R * R - y * y)), y];
      const yA = kl.yc - wH / 2, yB = kl.yc + wH / 2;
      const drz = N.kk(N.CS.hull([N.poly([naObvodu(yA), naObvodu(yB), [0, yB], [0, yA]]), N.kruh(wK / 2, kl.xc, kl.yc, 64)]));
      // plynulý přechod hlavy do držadla na straně bez háku (k.prechod) – zaoblení koutů celku, na straně háku se pak výkusem a pásem za ním zase odřízne
      const zaklad = N.sjednot2([obrysMince(N, R, o.n), drz]);
      let obrys = zaklad;
      if (k.prechod > 0.02) {
        // výplň koutů jen na straně bez háku: polorovina za osou držadla (na straně háku zůstane kout přesně jako předloha)
        const vypln = N.rozdil2(N.zaoblitVnitrni(zaklad, k.prechod), [zaklad]);
        const druha = h.s < 0 ? N.obdelnik(-R - 5, kl.yc, kl.xk + 40, R + 40) : N.obdelnik(-R - 5, -R - 40, kl.xk + 40, kl.yc);
        obrys = N.sjednot2([zaklad, N.prunik2(vypln, druha)]);
      }
      if (h.lze) {
        const ven = h.s * (R + 5);
        const vykus = [...h.body, [h.P2[0], ven], [h.P1[0], ven]];
        obrys = N.rozdil2(obrys, [N.kk(new N.CS([h.s < 0 ? vykus : vykus.slice().reverse()], 'NonZero'))]);
      }
      const rezy = N.kruh(kl.ro, kl.xc, kl.yc, 40);
      return { obrys, rezy, vroubky: null, lice: K.rozvrh(p, o, 'lice'), rub: null };
    }
    const st = k.stena;
    if (k.vyrez === 'kost') {
      // dva kroužky spojené můstkem, uvnitř jeden souvislý otvor (stěna st všude)
      const zaob = Math.max(1.5, p.jazycek.zaobleni);
      const n2 = kl.n2, kruh2 = n2 ? N.poly(Array.from({ length: n2 }, (_, i) => { const a = Math.PI + Math.PI / n2 + 2 * Math.PI * i / n2; return [kl.xE + kl.R2 * Math.cos(a), kl.R2 * Math.sin(a)]; }))
        : N.kruh(kl.R2, kl.xE, 0, SEG_MINCE);   // druhý konec tvaru druhé mince (1 £, loonie – mnohoúhelník)
      const obrys = N.zaoblitVnitrni(N.sjednot2([obrysMince(N, R, o.n), kruh2, N.obdelnik(0, -kl.wB / 2, kl.xE, kl.wB / 2)]), zaob);
      const otvor = N.kk(obrys.offset(-st, 'Round', 2, 48));
      return { obrys, rezy: otvor, vroubky: null, lice: null, rub: null };
    }
    // kapka / háček: obal hlavy a konce s okem, otvor = obrys zmenšený o stěnu bez okolí oka
    const obrys = N.kk(N.CS.hull([obrysMince(N, R, o.n), N.kruh(kl.rE, kl.xE, 0, 64)]));
    // za středem oka plno (široký konec by jinak nechal kolem oka prstenec otvoru a oko by se oddělilo jako ostrůvek)
    let otvor = N.rozdil2(N.kk(obrys.offset(-st, 'Round', 2, 48)), [N.kruh(kl.ro + st, kl.xE, 0, 64), N.obdelnik(kl.xE, -kl.rE - 1, kl.xE + kl.rE + 1, kl.rE + 1)]);
    otvor = N.zaoblitVnejsi(otvor, 1);
    const rezy = [otvor, N.kruh(kl.ro, kl.xE, 0, segmenty(kl.ro) * 2)];
    if (k.vyrez === 'hacek') rezy.push(kl.s < 0 ? N.obdelnik(kl.xg - k.mezera / 2, -R - 5, kl.xg + k.mezera / 2, 0) : N.obdelnik(kl.xg - k.mezera / 2, 0, kl.xg + k.mezera / 2, R + 5));
    return { obrys, rezy: N.sjednot2(rezy), vroubky: null, lice: null, rub: null };
  }
  function specKarabiny(N, K, p, o) {
    const k = p.karabina, kb = o.kb, jz = o.jaz;
    const ram = zaoblObd(N, kb.x0, -k.sirka / 2, kb.x1, k.sirka / 2, kb.rc);
    let obrys = N.sjednot2([obrysMince(N, o.R, o.n), stadion(N, 0, kb.x0 + jz.w / 2, jz.w / 2), ram]);
    obrys = N.zaoblitVnitrni(obrys, p.jazycek.zaobleni);
    const X = u => kb.xf + u, L2 = k.delka / 2;
    const vnitrek = zaoblObd(N, X(-L2 + kb.wb), -k.sirka / 2 + kb.wb, X(L2 - kb.wb), kb.yi, 1.2);
    const R1 = N.obdelnik(X(kb.ua), kb.yi + k.zavora, X(kb.un), k.sirka / 2 + 1);          // otvor nad závorou
    const R2 = N.obdelnik(X(kb.ua), kb.yi - 0.6, X(L2 - kb.wb), kb.yn);                     // pruh závory a mezera pod nosem
    const zavora = N.obdelnik(X(kb.ua - 0.6), kb.yi, X(kb.ug), kb.yi + k.zavora);
    const rezy = N.rozdil2(N.sjednot2([vnitrek, R1, R2]), [zavora]);
    const vroubky = p.hrana.vroubky && !o.n ? { R: o.R, n: p.hrana.pocet, h: p.hrana.hloubka, uhelJaz: Math.asin(Math.min(1, (jz.w / 2 + p.jazycek.zaobleni + 0.6) / o.R)) + Math.PI / 90 } : null;
    return { obrys, rezy, vroubky, lice: K.rozvrh(p, o, 'lice'), rub: K.rozvrh(p, o, 'rub') };
  }

  /* ---------------- pouzdro na minci ---------------- */
  function postavPouzdro(N, K, p, o) {
    const pz = o.pz, P = p.pouzdro, jz = o.jaz;
    const { hore, dole } = hranyP(p);
    const obrys = N.zaoblitVnitrni(N.sjednot2([N.kk(N.CS.circle(pz.Ro, SEG_MINCE)), stadion(N, 0, jz.xc, jz.w / 2)]), p.jazycek.zaobleni);
    let m = N.hrany(obrys, 0, pz.H, hore, dole, 'Pouzdro');
    const krok = 360 / SEG_MINCE, uhel = Math.round(P.uhel / krok) * krok;   // úhly na mřížce segmentů kapsy (shodné vrcholy)
    const kapsa = N.kk(N.CS.circle(pz.rp, SEG_MINCE));
    /** Klín (výseč) od úhlu a0 o rozpětí da (stupně) do poloměru r. */
    const klin = (a0, da, r) => {
      const b = [[0, 0]], n = Math.max(2, Math.ceil(da / 3));
      for (let i = 0; i <= n; i++) { const a = (a0 + da * i / n) * Math.PI / 180; b.push([r * Math.cos(a), r * Math.sin(a)]); }
      return N.poly(b);
    };
    const stredy = [90, 270];
    const rezy = [N.vysunZ(kapsa, pz.zf, pz.H + 1)];
    if (pz.rh > 0.5) rezy.push(N.valec(pz.rh, pz.rh, -1, pz.H + 1, 0, 0, segmenty(pz.rh) * 2));
    rezy.push(N.valec(jz.ro, jz.ro, -1, pz.H + 1, jz.xc, 0, segmenty(jz.ro) * 2));   // oko na kroužek
    for (const s of stredy) {
      const a0 = s - uhel / 2;
      // štěrbina za pružným obloukem (konce zaoblené) a odříznutá římsa pod obloukem
      const pas = N.rozdil2(klin(a0, uhel, pz.r2), [N.kk(N.CS.circle(pz.r1, SEG_MINCE))]);
      const sir = pz.r2 - pz.r1, rk = (pz.r1 + pz.r2) / 2, ks = [];
      for (const a of [a0, a0 + uhel]) ks.push(N.kruh(sir / 2, rk * Math.cos(a * Math.PI / 180), rk * Math.sin(a * Math.PI / 180), 24));
      rezy.push(N.vysunZ(N.sjednot2([pas, ...ks]), -1, pz.H + 1));
      rezy.push(N.vysunZ(N.prunik2(kapsa, klin(a0, uhel, pz.Ro + 5)), -1, pz.zf + 0.01));
    }
    m = N.rozdil(m, rezy);
    // výstupky na obloucích: profil (r, z) – spodek 45° (drží minci), vršek 45° (náběh při zacvaknutí)
    const e = pz.e, rp = pz.rp, zc = pz.zc;
    const prof = N.poly([[rp + 0.4, zc], [rp + 0.4, zc + 2 * e], [rp, zc + 2 * e], [rp - e, zc + e], [rp, zc]]);
    const rozpeti = Math.max(krok * 4, Math.round((uhel - 24) / krok) * krok);
    const vys = [];
    for (const s of stredy) vys.push(N.kk(N.kk(prof.revolve(SEG_MINCE, rozpeti)).rotate([0, 0, s - rozpeti / 2])));
    m = N.spoj([m, ...vys]);
    return m;
  }

  /* ---------------- síť ---------------- */
  function sit(kk, m0, jmeno, nazev, barva) {
    let m = kk(m0.simplify(1e-4));
    const st = m.status();
    if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
    if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
    let casti = m.decompose();
    if (casti.length > 1 && casti.some(c => c.volume() < 0.05)) {
      const velke = casti.filter(c => c.volume() >= 0.05);
      if (velke.length) { for (const c of casti) (c.volume() < 0.05 ? c.delete() : kk(c)); m = velke.reduce((a, b) => kk(a.add(b))); casti = m.decompose(); }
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
  /** Posun sítě (kopie) o (dx, dy, dz). */
  function posun(d, dx, dy, dz = 0) {
    const P = new Float32Array(d.poz.length);
    for (let i = 0; i < P.length; i += 3) { P[i] = d.poz[i] + dx; P[i + 1] = d.poz[i + 1] + dy; P[i + 2] = d.poz[i + 2] + dz; }
    return Object.assign({}, d, { poz: P });
  }

  /* ---------------- kalibrační vzorky ---------------- */
  function kalibrace(N, K, p, o, kk) {
    const vys = [], R = K.kalibrace(p), barva = KONTEXT.kal;
    const { hore, dole } = hranyP(p);
    for (const r of R) {
      if (r.id === 'tloustka') {
        const sir = 8, hl = 14, casti = [], cisla = [];
        r.hodnoty.forEach((t, i) => {
          casti.push(N.kvadr(i * sir, 0, 0, (i + 1) * sir, hl, t));
          const c = cisloCS(N, K, i + 1, 3.2, i * sir + sir / 2, hl - 3);
          if (c) cisla.push(N.vysunZ(c, t - Math.min(0.3, t / 4), t + 1));
        });
        const m = N.rozdil(N.spoj(casti), cisla);
        vys.push(Object.assign(sit(kk, m, 'kal_tloustka', 'Kalibrace – pásek tlouštěk', barva), { rada: r.id, pozn: `schody ${r.hodnoty.map(x => K.fmt(x, 2)).join(' / ')} mm` }));
      } else if (r.id === 'prumer') {
        r.hodnoty.forEach((D, i) => {
          const Rk = D / 2;   // jmenovitý průměr vzorku = hodnota řady (Použít z něj nastaví vůli)
          let m = N.hrany(obrysMince(N, Rk, o.n), 0, o.Tz, hore, dole);
          const c = cisloCS(N, K, i + 1, Math.min(4, Rk * 0.32), 0, Rk * 0.42);
          m = N.rozdil(m, [N.valec(2.2, 2.2, -1, o.Tz + 1, 0, -Rk * 0.25, 32), c && N.vysunZ(c, o.Tz - Math.min(0.3, o.Tz / 4), o.Tz + 1)]);
          vys.push(Object.assign(sit(kk, m, 'kal_prumer' + (i + 1), `Kalibrace – kroužek ${i + 1}`, barva), { rada: r.id, pozn: `Ø ${K.fmt(D, 2)} mm (mince ${K.fmt(p.mince.D, 2)}, vůle ${K.fmt(D - p.mince.D, 2)})` }));
        });
      } else if (r.id === 'vyrez') {
        r.hodnoty.forEach((v, i) => {
          const q = K.kopie(p);
          K.poloz(q, r.pole, v); q.text.obsah = String(i + 1); q.text.vyska = 4;
          if (q.klic.vyrez === 'hak') q.klic.drzadloL = Math.min(q.klic.drzadloL, 20);
          const oq = K.odvozene(q);
          const sp = specKlice(N, K, q, oq);
          if (q.klic.vyrez !== 'hak') {
            // rám nemá plochu na číslo – za konec se přidá štítek s vyrytým číslem (mimo zámek)
            const x0 = oq.kl.xk - 1, x1 = x0 + 9;
            sp.obrys = N.sjednot2([sp.obrys, zaoblObd(N, x0, -4.5, x1, 4.5, 1.5)]);
            sp.lice = { tahy: [], plochy: [], z: oq.zes && x0 >= oq.zes.xp ? oq.zes.T : oq.Tz, prazdny: false, cislo: [i + 1, (x0 + x1) / 2 + 0.5] };
          }
          const t = teleso(N, K, q, oq, sp);
          vys.push(Object.assign(sit(kk, t.telo, 'kal_vyrez' + (i + 1), `Kalibrace – výřez ${i + 1}`, barva), { rada: r.id, pozn: r.pole === 'klic.stena' ? `stěna ${K.fmt(v, 2)} mm` : `krček ${K.fmt(v, 2)} mm` }));
        });
      } else if (r.id === 'kapsa') {
        const Dmax = Math.max(...r.hodnoty), rozt = Dmax + 4, n = r.hodnoty.length, tl = 2;
        let m = N.kvadr(0, 0, 0, n * rozt, Dmax + 10, tl);
        const rezy = [];
        r.hodnoty.forEach((D, i) => {
          rezy.push(N.valec(D / 2, D / 2, -1, tl + 1, i * rozt + rozt / 2, Dmax / 2 + 2, SEG_MINCE));
          const c = cisloCS(N, K, i + 1, 3.5, i * rozt + rozt / 2, Dmax + 6.5);
          if (c) rezy.push(N.vysunZ(c, tl - 0.4, tl + 1));
        });
        m = N.rozdil(m, rezy);
        vys.push(Object.assign(sit(kk, m, 'kal_kapsa', 'Kalibrace – lišta děr', barva), { rada: r.id, pozn: `otvory ${r.hodnoty.map(x => K.fmt(x, 2)).join(' / ')} mm` }));
      }
    }
    return vys;
  }

  /* ---------------- sestavení ---------------- */
  /** Postaví díly. volby.kalibrace = i kalibrační vzorky, volby.pohledy = průměty pro výkres. → {dily, sestava, kalibrace, pohledy, o, hrany, cas} */
  function postav(w, p, volby = {}, K) {
    const t0 = Date.now(), smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const N = nastroje(w, kk);
    try {
      const o = K.odvozene(p), barva = K.BARVY[p.vzhled.barva].hex, barvaV = K.BARVY[p.vzhled.barvaVlozky].hex;
      const dily = [], pohledy = [];
      const prumet = (m, jak, nazev) => {
        if (!volby.pohledy) return;
        const T = { shora: null, zepredu: [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1] }[jak];
        const cs = kk(kk((T ? kk(m.transform(T)) : m).project()).simplify(0.01));
        pohledy.push({ nazev, polys: cs.toPolygons().map(pl => pl.map(q => [q[0], q[1]])) });
      };
      const dil = (m, jmeno, nazev, b, pozn, extra) => {
        const d = Object.assign(sit(kk, m, jmeno, nazev, b), { pozn: pozn || '' }, extra || {});
        dily.push(d);
        return d;
      };
      const dr = p.druh, rozmer = `Ø ${K.fmt(o.Dz, 2)} × ${K.fmt(o.Tz, 2)} mm`;
      const pridejTeleso = (t, jmeno, nazev, pozn, prvni) => {
        dil(t.telo, jmeno, nazev, barva, pozn, { skupina: jmeno, zamek: o.zamek });
        if (t.vlozka) dil(t.vlozka, jmeno + '_vlozka', nazev + ' – vložka', barvaV, `vložka ${K.fmt(p.text.hloubka, 2)} mm, jiný filament`, { skupina: jmeno, vlozka: true });
        if (prvni) { prumet(t.telo, 'shora', 'Shora'); prumet(t.telo, 'zepredu', 'Zepředu (tloušťka)'); }
      };
      if (dr === 'obycejny' || dr === 'ocko') {
        pridejTeleso(teleso(N, K, p, o, specZetonu(N, K, p, o), 'Žeton'), 'zeton', K.NAZVY.druh[dr], rozmer, true);
      } else if (dr === 'klic') {
        const tvar = K.NAZVY.vyrez[p.klic.vyrez];   // celé šablony – kvůli překladu
        const pozn = p.klic.vyrez === 'kost' ? `${tvar}, hlava ${rozmer}, druhý konec Ø ${K.fmt(o.kl.D2, 2)} mm` : p.klic.vyrez === 'hak' ? `${tvar}, hlava ${rozmer}` : `${tvar}, hlava ${rozmer}, stěna ${K.fmt(p.klic.stena, 2)} mm`;
        pridejTeleso(teleso(N, K, p, o, specKlice(N, K, p, o), 'Klíč'), 'klic', 'Vyjímatelný klíč', pozn, true);
      } else if (dr === 'karabina') {
        pridejTeleso(teleso(N, K, p, o, specKarabiny(N, K, p, o), 'Žeton s karabinkou'), 'zeton', 'Žeton s karabinkou', `mezera závory ${K.fmt(p.karabina.mezera, 2)} mm, žeton ${rozmer}`, true);   // nezačínat „Ø …“ – šablonu „Ø {D} × {T} mm“ by překlad vzal za celý text
      } else if (dr === 'pouzdro') {
        const m = postavPouzdro(N, K, p, o);
        dil(m, 'pouzdro', 'Pouzdro na minci', barva, `kapsa Ø ${K.fmt(2 * o.pz.rp, 2)} mm, výstupky ${K.fmt(p.pouzdro.vystupek, 2)} mm`, { skupina: 'pouzdro' });
        prumet(m, 'shora', 'Shora'); prumet(m, 'zepredu', 'Zepředu (výška)');
      } else {
        const jm = K.jmenaSady(p);
        for (let i = 0; i < p.sada.pocet; i++) {
          const obsah = jm[i] !== undefined ? jm[i] : p.text.obsah;
          const t = teleso(N, K, p, o, specZetonu(N, K, p, o, obsah), `Žeton ${i + 1}`);
          const c = K.cisty(obsah).s;
          pridejTeleso(t, 'zeton' + (i + 1), `Žeton ${i + 1}` + (c ? ` – ${c}` : ''), rozmer, i === 0);
        }
      }
      // náhled: díly vedle sebe (vložka v těle) a skutečná mince vlevo pro srovnání
      const sestava = K.rozlozeni(dily, 1, dr === 'sada' ? p.sada.rozestup : 6, 200);
      const B = [Infinity, Infinity, -Infinity, -Infinity];
      for (const d of sestava) { const q = G.obal(d.poz); B[0] = Math.min(B[0], q[0]); B[1] = Math.min(B[1], q[1]); B[2] = Math.max(B[2], q[3]); B[3] = Math.max(B[3], q[4]); }
      const rm = p.mince.D / 2, mn = obrysMince(N, rm, o.nM);
      if (dr === 'pouzdro') {
        const pd = sestava[0], q = G.obal(dily[0].poz), qq = G.obal(pd.poz);
        const dx = qq[0] - q[0], dy = qq[1] - q[1];
        sestava.push(Object.assign(sit(kk, kk(N.vysunZ(mn, 0, p.mince.T).translate([dx, dy, o.pz.zf + 0.02])), 'mince', 'Mince v kapse', KONTEXT.mince), { kontext: true }));
      } else {
        const cy = dr === 'sada' ? (B[1] + B[3]) / 2 : 0;
        sestava.push(Object.assign(sit(kk, kk(N.vysunZ(mn, 0, p.mince.T).translate([B[0] - 5 - rm, cy, 0])), 'mince', 'Mince pro srovnání', KONTEXT.mince), { kontext: true }));
      }
      const kal = volby.kalibrace ? kalibrace(N, K, p, o, kk) : [];
      const hrany = N.omezeni.filter((h, i, a) => a.findIndex(x => x.nazev === h.nazev) === i);
      return { dily, sestava, kalibrace: kal, pohledy, o, hrany, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Nejvyšší bod dílu v kruhu o průměru D kolem (0, 0) – část, která jde do zámku. Přesně: kromě vrcholů uvnitř
      i průsečíky hran s kružnicí a bod kružnice ve směru spádu roviny trojúhelníku (náběh bez vrcholu v kruhu). */
  function maxZVKruhu(d, D) {
    const P = d.poz, I = d.idx, R = D / 2, r2 = R * R;
    let z = -Infinity;
    for (let i = 0; i < P.length; i += 3) if (P[i] * P[i] + P[i + 1] * P[i + 1] <= r2 && P[i + 2] > z) z = P[i + 2];
    if (!I) return z;
    for (let t = 0; t < I.length; t += 3) {
      const A = [], q = [3 * I[t], 3 * I[t + 1], 3 * I[t + 2]];
      for (const k of q) A.push([P[k], P[k + 1], P[k + 2]]);
      if (Math.max(A[0][2], A[1][2], A[2][2]) <= z + 1e-6) continue;
      if (Math.min(A[0][0], A[1][0], A[2][0]) > R || Math.max(A[0][0], A[1][0], A[2][0]) < -R || Math.min(A[0][1], A[1][1], A[2][1]) > R || Math.max(A[0][1], A[1][1], A[2][1]) < -R) continue;   // obal mimo kruh
      // hrany × kružnice
      for (let e = 0; e < 3; e++) {
        const a = A[e], b = A[(e + 1) % 3], dx = b[0] - a[0], dy = b[1] - a[1];
        const qa = dx * dx + dy * dy, qb = 2 * (a[0] * dx + a[1] * dy), qc = a[0] * a[0] + a[1] * a[1] - r2, di = qb * qb - 4 * qa * qc;
        if (qa < 1e-12 || di < 0) continue;
        for (const u of [(-qb - Math.sqrt(di)) / (2 * qa), (-qb + Math.sqrt(di)) / (2 * qa)]) if (u >= 0 && u <= 1) z = Math.max(z, a[2] + u * (b[2] - a[2]));
      }
      // nejvyšší bod roviny na kružnici, leží-li v trojúhelníku
      const ux = A[1][0] - A[0][0], uy = A[1][1] - A[0][1], uz = A[1][2] - A[0][2], vx = A[2][0] - A[0][0], vy = A[2][1] - A[0][1], vz = A[2][2] - A[0][2];
      const det = ux * vy - uy * vx;
      if (Math.abs(det) < 1e-9) continue;
      const gx = (uz * vy - vz * uy) / det, gy = (vz * ux - uz * vx) / det, g = Math.hypot(gx, gy);   // spád z = z0 + gx·x + gy·y
      if (g < 1e-9) continue;
      const X = R * gx / g, Y = R * gy / g, px = X - A[0][0], py = Y - A[0][1];
      const s1 = (px * vy - py * vx) / det, s2 = (ux * py - uy * px) / det;
      if (s1 >= -1e-9 && s2 >= -1e-9 && s1 + s2 <= 1 + 1e-9) z = Math.max(z, A[0][2] + s1 * uz + s2 * vz);
    }
    return z;
  }
  /** Největší |y| dílu v pásu x ≤ D/2 (u hlavy) – část v zámku nesmí být širší než mince. */
  function maxSirkaUHlavy(d, D) {
    const P = d.poz, I = d.idx, R = D / 2;
    let y = 0;
    for (let i = 0; i < P.length; i += 3) if (P[i] <= R) y = Math.max(y, Math.abs(P[i + 1]));
    if (I) for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) {
      const a = 3 * I[t + e], b = 3 * I[t + (e + 1) % 3];
      if ((P[a] - R) * (P[b] - R) < 0) y = Math.max(y, Math.abs(P[a + 1] + (R - P[a]) / (P[b] - P[a]) * (P[b + 1] - P[a + 1])));
    }
    return y;
  }
  /** Kontroly hotového modelu: těsná síť, jedno těleso, převisy v tiskové poloze, tloušťka v zámku ≤ T. */
  function kontrolyModelu(p, model) {
    const H = [], f = (x, d) => G.fmt(x, d), o = model.o;
    for (const d of model.dily.concat(model.kalibrace || [])) {
      const k = KRAB.kontrolaSite(d.poz, d.idx);
      if (!k.uzavrena) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť není uzavřená – export by sliceru vadil.` });
      if (d.teles > 1 && !d.vlozka) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: díl se rozpadl na ${d.teles} kusy.` });
      const r = G.rozborTisku(d, p.tisk.uhel);
      if (r.previs > 2) H.push({ uroven: 'varovani', pole: ['tisk.uhel'], text: `${d.nazev}: v tiskové poloze převisá ${f(r.previs, 0)} mm² – zkontrolujte převisy (P).` });
      if (r.most > 3 && !d.vlozka) H.push({ uroven: 'info', pole: ['text.zadni'], text: `${d.nazev}: krátké mosty ${f(r.most, 0)} mm² (strop písma na rubu) – tisknou se bez podpor.` });
      if (d.zamek && !d.vlozka) {
        const z = maxZVKruhu(d, p.mince.D);
        if (z > o.Tz + 1e-3) H.push({ uroven: 'chyba', pole: ['jazycek.zesileniOd'], text: `${d.nazev}: v části, která jde do zámku, je díl silný ${f(z, 2)} mm – víc než ${f(o.Tz, 2)} mm.` });
        const y = maxSirkaUHlavy(d, p.mince.D);
        if (y > p.mince.D / 2 + 0.01) H.push({ uroven: 'chyba', pole: p.druh === 'klic' ? ['klic.posun', 'klic.drzadloS'] : ['jazycek.sirka'], text: `${d.nazev}: u hlavy vyčnívá do strany (${f(2 * y, 2)} mm) – v zámku je širší než mince (${f(p.mince.D, 2)} mm).` });
      }
    }
    for (const h of model.hrany || []) {
      const text = h.je > 0 ? `${h.nazev}: hrana ${f(h.chteno, 1)} mm se nevejde – zmenšena na ${f(h.je, 1)} mm.` : `${h.nazev}: hrana ${f(h.chteno, 1)} mm se nevejde – zůstane ostrá.`;
      H.push({ uroven: 'info', pole: ['hrana.r'], text });
    }
    return H;
  }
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

  const API = { postav, kontrolyModelu, plochaNaPodlozce, maxZVKruhu, maxSirkaUHlavy, sit, posun, KONTEXT };
  if (uzel) module.exports = API; else window.ZETV_STAVBA = API;
})();
