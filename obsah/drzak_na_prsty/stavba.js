/* Držák telefonu na prsty – stavba dílů přes manifold-3d (bez DOM, běží i v node). Volá ji jadro.js: DRZP.postav(w, p, volby).
   Profil z jádra (kroužky + ouško → uzavření „pas“, hlavní mnohoúhelník patky s háčkem, díry pro prsty a malé otvory)
   se vytáhne o tloušťku desky T s horními a spodními hranami (vysunHrany – převzato ze zeton_vozik/stavba.js, kopie
   z vymackavac_tuby), volitelně se patka rozšíří do výšky W (svislý schod, při tisku nahoru) a do horní plochy se vyryje nápis.
   Díl vzniká rovnou v tiskové poloze (naplocho, z ≥ 0, min x = min y = 0): všechny otvory svislé, převisy jen hrany ≤ 45°.
   Sestava pro náhled = držák postavený „do ruky“ (profil svisle) + průsvitný telefon v úhlu α.
   Kalibrace: hřebínek (nebo jednotlivé) kroužky na prsty s vyrytým průměrem a měrky tloušťky telefonu (kanál jako na držáku). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const PISMO = () => (uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO);
  const BARVY = { telefon: '#2B3038', displej: '#141A22', kal: '#2EAD5B', spejle: '#8A6A4F', stul: '#7A828C', pojistky: '#2EAD5B' };

  /* ---------------- nástroje ---------------- */
  function nastroje(w, kk) {
    const { Manifold: M, CrossSection: CS } = w;
    const N = {
      M, CS, kk, w,
      poly: body => kk(new CS([body], 'Positive')),
      polys: arr => kk(new CS(arr, 'Positive')),
      obdelnik: (x0, y0, x1, y1) => kk(kk(CS.square([x1 - x0, y1 - y0])).translate([x0, y0])),
      vysunZ: (cs, z0, z1) => kk(kk(cs.extrude(Math.abs(z1 - z0))).translate([0, 0, Math.min(z0, z1)])),
      kvadr: (x0, y0, z0, x1, y1, z1) => kk(kk(M.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0])),
      spoj: arr => { const a = arr.filter(Boolean); return a.length === 1 ? a[0] : kk(M.union(a)); },
      sjednot2: arr => { const a = arr.filter(Boolean); return a.length === 1 ? a[0] : kk(CS.union(a)); },
      rozdil: (a, arr) => { const b = arr.filter(Boolean); return b.length ? kk(M.difference([a, ...b])) : a; },
      rozdil2: (a, arr) => { const b = arr.filter(Boolean); return b.length ? kk(CS.difference([a, ...b])) : a; },
      prunik2: (a, b) => kk(CS.intersection([a, b])),
      /** Uzavření: zaoblí vnitřní (vydutá) nároží poloměrem r – pas mezi kroužky. */
      uzavri: (cs, r) => (r > 0.02 ? kk(kk(cs.offset(r, 'Round', 2, 64)).offset(-r, 'Round', 2, 64)) : cs),
      omezeni: [],
    };
    return N;
  }

  /* ---------------- hrany: sražení / zaoblení (převzato ze zeton_vozik/stavba.js) ---------------- */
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
  /** Profil cs vytažený z0…z1 s hranou nahoře (hore) a dole (dole) = {druh, r} | null. → {m, rT, rB}
      Obrys z jádra už má vypuklá nároží zaoblená větším poloměrem, proto bez „otevření“ (to by ubralo tenké výstupky – zobáček). */
  function vysunHrany(N, cs0, z0, z1, hore, dole) {
    const H = z1 - z0;
    let rT = hore && hore.r > 0.05 ? hore.r : 0, rB = dole && dole.r > 0.05 ? dole.r : 0;
    if (rT + rB > H - 0.2) { const k = Math.max(0, H - 0.2) / (rT + rB); rT *= k; rB *= k; }
    if (rT < 0.05 && rB < 0.05) return { m: N.vysunZ(cs0, z0, z1), rT: 0, rB: 0 };
    const cs = N.kk(cs0.simplify(0.005));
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
  function hranyP(p, r) {
    const h = p.hrany;
    if (h.druh === 'ostra' || r < 0.05) return { hore: null, dole: h.dole === 'srazeni' ? { druh: 'srazeni', r: 0.4 } : null };
    return { hore: { druh: h.druh, r }, dole: h.dole === 'stejna' ? { druh: h.druh, r } : h.dole === 'srazeni' ? { druh: 'srazeni', r: Math.min(0.4, r) } : null };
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
  /** Kopie sítě s transformací bodů f([x, y, z]) → [x, y, z]. */
  function preved(d, f) {
    const P = new Float32Array(d.poz.length);
    for (let i = 0; i < P.length; i += 3) { const q = f([d.poz[i], d.poz[i + 1], d.poz[i + 2]]); P[i] = q[0]; P[i + 1] = q[1]; P[i + 2] = q[2]; }
    return Object.assign({}, d, { poz: P });
  }

  /* ---------------- písmo ---------------- */
  function tahyCS(N, tahy) {
    const casti = [];
    for (const t of tahy) {
      const b = t.body;
      if (b.length === 1) { casti.push(N.poly(kruhB(b[0], t.r))); continue; }
      for (let i = 1; i < b.length; i++) casti.push(N.kk(N.CS.hull([N.poly(kruhB(b[i - 1], t.r)), N.poly(kruhB(b[i], t.r))])));
    }
    return casti.length ? N.sjednot2(casti) : null;
  }
  const kruhB = (c, r, n = 14) => Array.from({ length: n }, (_, i) => [c[0] + r * Math.cos(2 * Math.PI * i / n), c[1] + r * Math.sin(2 * Math.PI * i / n)]);
  /** Číslo (jednotahové písmo) vycentrované na (cx, cy), výška h. */
  function cisloTahy(K, s, h, cx, cy) {
    const t = PISMO().text(String(s), h), r = K.tahPisma(h);
    return t.cary.map(l => ({ body: l.map(([x, y]) => [cx - t.sirka / 2 + x, cy - h / 2 + y]), r }));
  }

  /* ---------------- profil držáku ---------------- */
  /** 2D profil (CS) v souřadnicích jádra: tělo s pasem + hlavní mnohoúhelník − díry. */
  function profil(N, K, g, p) {
    const kruhy = g.kruhy.map(k => k.body);
    if (g.ousko) kruhy.push(g.ousko.body);
    const telo = N.uzavri(N.sjednot2(kruhy.map(b => N.poly(b))), p.prsty.pas);
    const hlavni = N.poly(g.obrys);
    const diry = g.diry.map(d => d.body).concat(g.male.map(o => o.body), g.odlehceni.map(o => o.body));
    const operka = g.operka && g.operka.body ? N.poly(g.operka.body) : null;
    if (!operka) return N.rozdil2(N.sjednot2([telo, hlavni]), diry.map(b => N.poly(b)));
    // mezi opěrkou, krkem a kroužky nesmí zůstat ostrý zářez ani malá dutina (hrany by se v nich převrátily do převisu):
    // morfologické uzavření, ale jen za rovinou zad telefonu, nad patkou a v okolí opěrky
    const { pridej, sk } = K.nastroje2D, r = Math.max(1.5, 1.5 * g.rHran), O = g.operka;
    const spolu = N.sjednot2([telo, hlavni, operka]);
    const c = g.telefon.s - p.operka.mezera, nv = g.telefon.nv, uv = g.telefon.uv, A = pridej([0, 0], nv, c);
    const zada = N.poly([pridej(A, uv, -500), pridej(A, uv, 500), pridej(pridej(A, uv, 500), nv, -500), pridej(pridej(A, uv, -500), nv, -500)]);
    const h0 = p.pata.vyska - 0.5, h1 = p.pata.vyska + O.vyska + 2 * r + 2, s0 = Math.min(O.sB, sk(O.Cz, g.df)) - 2 * r - 2, s1 = Math.max(O.sF, sk(O.Dz, g.df)) + 2;
    const bod = (s, h) => pridej(pridej([0, 0], g.df, s), g.nf, h);
    const okoli = N.poly([bod(s0, h0), bod(s1, h0), bod(s1, h1), bod(s0, h1)]);
    let cele = N.sjednot2([spolu, N.prunik2(N.prunik2(N.uzavri(spolu, r), zada), okoli)]);
    const dutiny = cele.toPolygons().filter(q => K.nastroje2D.plocha(q) < 0).map(q => N.poly(q.slice().reverse()));
    // opěrka „až ke krku“ je plná; u užší opěrky smí zůstat jen pořádné okno
    const male = dutiny.filter(d => { if (O.auto) return true; const z = d.offset(-2.5, 'Round', 2, 32), prazdna = z.isEmpty(); z.delete(); return prazdna; });
    if (male.length) cele = N.sjednot2([cele, ...male]);
    return N.rozdil2(cele, diry.map(b => N.poly(b)));
  }

  /* ---------------- kalibrační díly ---------------- */
  /** Průřez rozříznutého pojistného kroužku. */
  function prstenec(N, K, x, y, R, r, sterbina) {
    const kruh = K.nastroje2D.kruh;
    return N.rozdil2(N.poly(kruh(x, y, R, true, 48)), [N.poly(kruh(x, y, r, true, 48)), N.obdelnik(x, y - sterbina / 2, x + R + 1, y + sterbina / 2)]);
  }
  function kalibrace(N, K, p, kk, rHran) {
    const vys = [], R = K.kalibrace(p), wk = 3, Tk = 4;
    const hr = hranyP(p, Math.min(rHran, wk / 2 - 0.4, Tk / 2 - 0.4));
    const fmtC = x => K.fmt(x, 2);
    // 1) kroužky na prsty – číslo = průměr
    const rk = R.find(r => r.id === 'prsty'), skupiny = [];
    {
      let sk = [], delka = 0;
      for (const D of rk.hodnoty) {
        const s = D + 2 * wk + 2;
        if (p.kalibrace.spojit && sk.length && delka + s > p.tisk.podlozka - 20) { skupiny.push(sk); sk = []; delka = 0; }
        sk.push(D); delka += s;
        if (!p.kalibrace.spojit) { skupiny.push(sk); sk = []; delka = 0; }
      }
      if (sk.length) skupiny.push(sk);
    }
    skupiny.forEach((sk, gi) => {
      let x = 0;
      const casti = [], diry = [], tahy = [];
      for (const D of sk) {
        const Ro = D / 2 + wk;
        x += Ro;
        casti.push(N.poly(K.nastroje2D.kruh(x, Ro, Ro)));
        diry.push(N.poly(K.nastroje2D.kruh(x, Ro, D / 2, true, 128)));
        const sir = Math.max(12, Math.min(2 * Ro, 16));
        casti.push(N.obdelnik(x - sir / 2, -8, x + sir / 2, 1.5));
        tahy.push(...cisloTahy(K, fmtC(D), 4, x, -3.6));
        x += Ro + 2;
      }
      if (sk.length > 1) casti.push(N.obdelnik(sk[0] / 2 + wk - 6, -8, x - 2 - (sk[sk.length - 1] / 2 + wk) + 6, -1));
      const prof = N.rozdil2(N.sjednot2(casti), diry);
      let m = vysunHrany(N, prof, 0, Tk, hr.hore, hr.dole).m;
      const pis = tahyCS(N, tahy);
      if (pis) m = N.rozdil(m, [N.vysunZ(pis, Tk - 0.6, Tk + 1)]);
      const jm = sk.length > 1 ? `Kalibrace – kroužky Ø ${fmtC(sk[0])}–${fmtC(sk[sk.length - 1])}` : `Kalibrace – kroužek Ø ${fmtC(sk[0])}`;
      vys.push(Object.assign(sit(kk, m, 'kal_prsty' + (gi + 1), jm, BARVY.kal), { rada: 'prsty', pozn: sk.length > 1 ? `hřebínek ${sk.length} kroužků, deska ${Tk} mm` : `deska ${Tk} mm` }));
    });
    // 2) měrky tloušťky telefonu: kanál jako na držáku (dno, zadní stěna, lem), číslo = tloušťka telefonu
    const rt = R.find(r => r.id === 'telefon'), b = Math.max(2.5, Math.min(p.hak.tloustka, 4)), hb = 7, hw = Math.min(10, p.hak.vyska), Wg = 10;
    rt.hodnoty.forEach((tv, i) => {
      const sir = tv + p.telefon.vule;
      const x0 = 0, x1 = b, x2 = b + sir, x3 = 2 * b + sir;
      const bodyU = [[x0, 0], [x3, 0], [x3, hb + hw], [x2, hb + hw], [x2, hb], [x1, hb], [x1, hb + hw], [x0, hb + hw]];
      const rr = [Math.min(2, b - 0.3), Math.min(2, b - 0.3), Math.min(1, b / 2 - 0.2), Math.min(1, b / 2 - 0.2), p.hak.kout, p.hak.kout, Math.min(1, b / 2 - 0.2), Math.min(1, b / 2 - 0.2)];
      const z = K.nastroje2D.zaobli(bodyU, rr);
      const hr2 = hranyP(p, Math.min(rHran, b / 2 - 0.4, Wg / 2 - 0.4));
      let m = vysunHrany(N, N.poly(z.body), 0, Wg, hr2.hore, hr2.dole).m;
      const hc = Math.min(4, hb - 2.2, (x3 - 2) / (String(fmtC(tv)).length * 0.95 + 0.2));
      const pis = tahyCS(N, cisloTahy(K, fmtC(tv), hc, x3 / 2, hb / 2));
      if (pis) m = N.rozdil(m, [N.vysunZ(pis, Wg - 0.6, Wg + 1)]);
      vys.push(Object.assign(sit(kk, m, 'kal_tel' + (i + 1), `Kalibrace – měrka telefonu ${fmtC(tv)} mm`, BARVY.kal), { rada: 'telefon', pozn: `kanál ${fmtC(sir)} mm (telefon ${fmtC(tv)} + vůle ${fmtC(p.telefon.vule)})` }));
    });
    // 3) pojistné kroužky s různým sevřením, rozlišené výškou
    const rs = R.find(r => r.id === 'spejle');
    if (rs) rs.hodnoty.forEach((sev, i) => {
      const Ro = p.soustava.spejle / 2 + 1.8, h = 4 + i;
      vys.push(Object.assign(sit(kk, N.vysunZ(prstenec(N, K, Ro, Ro, Ro, (p.soustava.spejle - sev) / 2, K.sterbina(sev)), 0, h), 'kal_spejle' + (i + 1), `Kalibrace – pojistný kroužek ${i + 1}`, BARVY.kal), { rada: 'spejle', pozn: `sevření ${fmtC(sev)} mm, výška ${h} mm` }));
    });
    return vys;
  }

  /* ---------------- sestavení ---------------- */
  /** volby.kalibrace = i kalibrační díly, volby.pohledy = profil a řez pro výkres. → {dily, sestava, kalibrace, profil, o, hrany, cas} */
  function postav(w, p, volby = {}, K) {
    const t0 = Date.now(), smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const N = nastroje(w, kk);
    try {
      const g = K.odvozene(p), T = p.deska.tloustka, barva = K.BARVY[p.vzhled.barva].hex;
      const hr = hranyP(p, g.rHran);
      const prof = profil(N, K, g, p);
      const v = vysunHrany(N, prof, 0, T, hr.hore, hr.dole);
      let m = v.m;
      const hrany = [];
      if (hr.hore && hr.hore.r - v.rT > 0.05) hrany.push({ nazev: 'Horní hrany', chteno: hr.hore.r, je: v.rT });
      if (hr.dole && hr.dole.r - v.rB > 0.05) hrany.push({ nazev: 'Spodní hrany', chteno: hr.dole.r, je: v.rB });
      // rozšíření patky (od krku po konec háčku) do výšky W
      const W = p.pata.sirka > T + 0.5 ? p.pata.sirka : 0;
      let rozsireni = null;
      if (W) {
        const lam0 = K.nastroje2D.sk(g.K, g.df) + p.pata.koutKrku;
        let ymax = -Infinity;
        for (const q of [g.hak.Q2o, g.hak.Q2, g.hak.zub ? g.hak.zub.Bk : g.hak.Q2]) ymax = Math.max(ymax, K.nastroje2D.sk(q, g.nf));
        const velky = 1000, df = g.df, nf = g.nf;
        const dn = g.kruhy[g.n - 1], zaklad = m;
        // začátek rozšíření těsně u boku nebo čela opěrky by nechal tenký proužek se zborcenými hranami → posunout o kousek
        let nejPrevis = Infinity;
        for (const posun of g.operka || g.odlehceni.length ? [0, 1.5, 3, -1.5, 4.5, -3] : [0]) {
        const lam = lam0 + posun;
        const P0 = K.nastroje2D.pridej(K.nastroje2D.pridej([0, 0], df, lam), nf, -50);
        const pul = N.poly([P0, K.nastroje2D.pridej(P0, df, velky), K.nastroje2D.pridej(K.nastroje2D.pridej(P0, df, velky), nf, ymax + 51), K.nastroje2D.pridej(P0, nf, ymax + 51)]);
        // bez kroužků: ořez o kruh spodního kroužku zvětšený o 1 mm
        const oblast = N.rozdil2(N.prunik2(prof, pul), [N.poly(K.nastroje2D.kruh(dn.c[0], dn.c[1], dn.r + 1))]);
        if (oblast.area() > 1) {
          const v2 = vysunHrany(N, oblast, 0, W, hr.hore, hr.dole);
          const zk = N.spoj([zaklad, v2.m]);
          const previs = g.operka || g.odlehceni.length ? G.rozborTisku(sit(kk, zk, 'zkouska', '', barva), p.tisk.uhel).previs : 0;
          if (previs < nejPrevis - 0.05) { nejPrevis = previs; m = zk; rozsireni = { W, lam }; }
          if (nejPrevis < 0.05) break;
        }
        }
      }
      // nápis
      const nap = K.rozvrhNapisu(p, g);
      if (nap && !nap.nevejde && nap.tahy.length) {
        const zTop = rozsireni && p.napis.kde === 'patka' ? W : T;
        const cs = tahyCS(N, nap.tahy);
        if (cs) m = N.rozdil(m, [N.vysunZ(cs, zTop - p.napis.hloubka, zTop + 1)]);
      }
      // tisková poloha: min x = min y = 0
      const [dx, dy] = g.posun;
      m = kk(m.translate([dx, dy, 0]));
      const drzak = Object.assign(sit(kk, m, 'drzak', 'Držák telefonu', barva), {
        pozn: `${g.n} × Ø ${K.prumery(p).map(d => K.fmt(d, 1)).join('/')} mm, α ${K.fmt(g.alfa, 1)}°, telefon ${K.fmt(p.telefon.tloustka, 1)} mm`,
      });
      const dily = [drzak];
      // sestava: držák svisle (profil v rovině XZ, „do ruky“), telefon v kanálu
      const zc = T / 2, doSestavy = q => [q[0], -(q[2] - zc), q[1]];
      // soustava: kusu držáků vedle sebe (rozestup osa–osa), uprostřed telefon/tablet, špejle otvory
      const so = K.soustava(p, g), kusu = so ? so.kusu : 1, rozestup = p.soustava.rozestup;
      const sestava = [];
      for (let k = 0; k < kusu; k++) {
        const off = (k - (kusu - 1) / 2) * rozestup;
        sestava.push(Object.assign(preved(drzak, q => { const r = doSestavy(q); return [r[0], r[1] + off, r[2]]; }), k ? { jmeno: 'drzak' + (k + 1), kopie: true } : {}));
      }
      if (so && so.otvory.length) {
        const rs = p.soustava.spejle / 2, L = so.delkaSpejle, W2 = so.W / 2, A2 = K.nastroje2D;
        const tycky = so.otvory.map(o => N.vysunZ(N.poly(A2.kruh(o.c[0] + dx, o.c[1] + dy, rs, false, 24)), W2 - L / 2, W2 + L / 2));
        sestava.push(Object.assign(preved(sit(kk, N.spoj(tycky), 'spejle', 'Špejle', BARVY.spejle), doSestavy), { kontext: true, spejle: true }));
      }
      // pojistné kroužky: rozříznutý prstenec, na sestavě z obou stran každého držáku
      let pojistka = null;
      if (so && so.pojistky) {
        const pj = so.pojistky, A2 = K.nastroje2D;
        const prst = (x, y) => prstenec(N, K, x, y, pj.R, pj.r, pj.sterbina);   // na schodu rozšířené patky sedí na vyšším líci
        pojistka = Object.assign(sit(kk, N.vysunZ(prst(pj.R, pj.R), 0, pj.h), 'pojistka', 'Pojistný kroužek na špejli', barva), { ks: pj.ks, pozn: `na špejli Ø ${K.fmt(p.soustava.spejle, 1)} mm, otvor Ø ${K.fmt(2 * pj.r, 2)} mm` });
        const casti = [];
        for (let k = 0; k < kusu; k++) for (const o of so.otvory) {
          const off = (k - (kusu - 1) / 2) * rozestup, horni = rozsireni && A2.sk(o.c, g.df) > rozsireni.lam - pj.R ? W : T, cs = prst(o.c[0] + dx, o.c[1] + dy);
          // osa Y sestavy je proti směru tisku: posun držáku +off = −off podél osy špejle
          casti.push(N.vysunZ(cs, horni - off, horni + pj.h - off), N.vysunZ(cs, -pj.h - off, -off));
        }
        sestava.push(Object.assign(preved(sit(kk, N.spoj(casti), 'pojistky', 'Pojistné kroužky', BARVY.pojistky), doSestavy), { kontext: true, spejle: true }));
      }
      const tel = g.telefon, A = K.nastroje2D;
      const sirT = tel.W;
      {
        const o = tel.obdelnik.map(q => [q[0] + dx, q[1] + dy]);
        const telo = N.vysunZ(N.poly(o), zc - sirT / 2, zc + sirT / 2);
        const ins = 3;
        const Pd = A.pridej(A.pridej([tel.P[0] + dx, tel.P[1] + dy], tel.nv, tel.t), tel.uv, ins);
        const disp = [Pd, A.pridej(Pd, tel.nv, 0.4), A.pridej(A.pridej(Pd, tel.nv, 0.4), tel.uv, tel.L - 2 * ins), A.pridej(Pd, tel.uv, tel.L - 2 * ins)];
        const displ = N.vysunZ(N.poly(disp), zc - sirT / 2 + ins, zc + sirT / 2 - ins);
        sestava.push(Object.assign(preved(sit(kk, telo, 'telefon', 'Telefon', BARVY.telefon), doSestavy), { kontext: true }));
        sestava.push(Object.assign(preved(sit(kk, displ, 'displej', 'Displej', BARVY.displej), doSestavy), { kontext: true }));
      }
      // profil pro výkres (v souřadnicích tisku)
      const profilPolys = volby.pohledy ? kk(prof.translate([dx, dy])).toPolygons().map(pl => pl.map(q => [q[0], q[1]])) : null;
      const kal = volby.kalibrace ? kalibrace(N, K, p, kk, g.rHran) : [];
      return { dily, pojistka, sestava, kalibrace: kal, profil: profilPolys, o: g, hrany, rozsireni, napis: nap, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Sestava položená naležato na stůl (hřbetem dolů, telefon spodní hranou na stole) + deska stolu. */
  function naStul(p, model) {
    const K = uzel ? require('./jadro.js') : window.DRZP, g = model.o, lz = K.nalezato(p, g), { a, e, n } = lz;
    const otoc = q => { const x = q[0] - g.posun[0] - a[0], y = q[2] - g.posun[1] - a[1]; return [-(x * e[0] + y * e[1]), -q[1], x * n[0] + y * n[1]]; };
    const dily = model.sestava.map(d => preved(d, otoc));
    let x0 = Infinity, x1 = -Infinity, y1 = 0;
    for (const d of dily) for (let i = 0; i < d.poz.length; i += 3) { x0 = Math.min(x0, d.poz[i]); x1 = Math.max(x1, d.poz[i]); y1 = Math.max(y1, Math.abs(d.poz[i + 1])); }
    x0 -= 15; x1 += 15; y1 += 15;
    const poz = new Float32Array([x0, -y1, -2, x1, -y1, -2, x1, y1, -2, x0, y1, -2, x0, -y1, -0.05, x1, -y1, -0.05, x1, y1, -0.05, x0, y1, -0.05]);
    const idx = new Uint32Array([0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7]);
    dily.push({ jmeno: 'stul', nazev: 'Stůl', barva: BARVY.stul, poz, idx, kontext: true, stul: true });
    return dily;
  }

  /** Kontroly hotového modelu: těsná síť, jedno těleso, převisy v tiskové poloze, omezené hrany. */
  function kontrolyModelu(p, model) {
    const H = [], f = (x, d) => G.fmt(x, d);
    for (const d of model.dily.concat(model.pojistka || [], model.kalibrace || [])) {
      const k = KRAB.kontrolaSite(d.poz, d.idx);
      if (!k.uzavrena) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť není uzavřená – export by sliceru vadil.` });
      if (d.teles > 1) H.push({ uroven: 'chyba', pole: ['prsty.pas', 'hrbet.tvar'], text: `${d.nazev}: díl se rozpadl na ${d.teles} kusy.`, oprava: { text: 'rovný hřbet', pole: 'hrbet.tvar', hodnota: 'rovny' } });
      const r = G.rozborTisku(d, p.tisk.uhel);
      if (r.previs > 2) H.push({ uroven: 'varovani', pole: ['tisk.uhel'], text: `${d.nazev}: v tiskové poloze převisá ${f(r.previs, 0)} mm² – zkontrolujte převisy (P).` });
    }
    for (const h of model.hrany || []) {
      H.push({ uroven: 'info', pole: ['hrany.r'], text: h.je > 0 ? `${h.nazev}: hrana ${f(h.chteno, 1)} mm se nevejde – zmenšena na ${f(h.je, 1)} mm.` : `${h.nazev}: hrana ${f(h.chteno, 1)} mm se nevejde – zůstane ostrá.` });
    }
    return H;
  }

  const API = { postav, naStul, kontrolyModelu, sit, preved, vysunHrany, BARVY };
  if (uzel) module.exports = API; else window.DRZP_STAVBA = API;
})();
