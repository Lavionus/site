/* Plnička kapslí – stavba dílů přes manifold-3d (bez DOM, běží i v node). Volá ji jadro.js: PLKA.postav(w, p, volby).
   Díly se staví v pracovní poloze (spodek desky těl z = 0) a do tiskové polohy se převedou:
   - deska těl: tak jak je (zúžení dole, otvory a vana nahoru, kolíky svisle nahoru),
   - deska víček a pěchovadlo: obrácené (horní plocha na podložce, otvory víček / kolíky pěchovadla nahoru),
   - zavírací lis a podložka: deska dole, kolíky svisle nahoru; stěrka naplocho.
   Žádný díl nepřevisá: zúžení a strop otvorů jsou v tisku podlahy, náběhy a sražení se rozšiřují nahoru.
   Otvory jsou mnohoúhelníky opsané kružnici (nejužší místo = jmenovitý průměr, plochy leží na osách x a y). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const PISMO = () => (uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO);
  const segmenty = r => Math.max(32, Math.min(160, Math.ceil(2 * Math.PI * r / 0.8 / 4) * 4));   // tětiva ≤ 0,8 mm (průhyb oblouku < 0,03 mm)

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
      spoj: arr => { const a = arr.filter(Boolean); return a.length === 1 ? a[0] : kk(M.union(a)); },
      rozdil: (a, arr) => { const b = arr.filter(Boolean); return b.length ? kk(M.difference([a, ...b])) : a; },
      /** Kopie tělesa m na místa (disjunktní – compose bez booleovských operací). */
      kopie: (m, mista) => (mista.length === 1 ? kk(m.translate([mista[0][0], mista[0][1], 0])) : kk(M.compose(mista.map(([x, y]) => kk(m.translate([x, y, 0])))))),
      /** Válce na všech místech najednou (jeden průřez, jedno vytažení). */
      valce: (r, mista, z0, z1) => N.vysunZ(N.cs(mista.map(([x, y]) => kruhBody(r, x, y))), z0, z1),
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
  /** Vyražený nápis do plochy z = zh (shora, hloubka hl); obraceny = čte se po obrácení dílu (tisková poloha). */
  function vyraz(N, K, p, m, dil, zh, yc, obraceny, dolu) {
    if (!p.text.pouzit) return m;
    const tx = K.textPro(p, dil);
    if (!tx.obsah || tx.nevejde) return m;
    const h = tx.prilisDlouhy ? tx.vyskaVejde : tx.vyska;
    const cs = textCS(N, tx.obsah, h, (u, v, w) => [u - w / 2, obraceny ? yc + h / 2 - v : yc - h / 2 + v]);
    if (!cs) return m;
    const hl = p.text.hloubka;
    return N.rozdil(m, [dolu ? N.vysunZ(cs, zh - 1, zh + hl) : N.vysunZ(cs, zh - hl, zh + 1)]);
  }
  /** Ražená čísla 1…n nad místy (x, y) do plochy z = zh. */
  function cisla(N, m, mista, h, zh) {
    const cs = [];
    mista.forEach(([x, y], i) => { const c = textCS(N, String(i + 1), h, (u, v, w) => [x + u - w / 2, y - h / 2 + v]); if (c) cs.push(c); });
    return cs.length ? N.rozdil(m, [N.vysunZ(N.kk(N.CS.union(cs)), zh - 0.6, zh + 1)]) : m;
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
  /** Díl převedený z tiskové polohy do sestavy: obraceny = otočení o 180° kolem osy x, pak posun t. */
  function preved(d, obraceny, t) {
    const P = new Float32Array(d.poz.length), Q = d.poz, s = obraceny ? -1 : 1;
    for (let i = 0; i < P.length; i += 3) { P[i] = Q[i] + t[0]; P[i + 1] = s * Q[i + 1] + t[1]; P[i + 2] = s * Q[i + 2] + t[2]; }
    return Object.assign({}, d, { poz: P });
  }
  /** Těleso v pracovní poloze → tisková poloha (obrácené: z → −z, y → −y; spodek na z = 0). */
  function doTisku(N, m, obraceny, zTop, zBot) {
    return obraceny ? N.kk(N.kk(m.rotate([180, 0, 0])).translate([0, 0, zTop])) : N.kk(m.translate([0, 0, -zBot]));
  }

  /* ---------------- díly ---------------- */
  /** Řezné těleso otvorů těl (pracovní poloha): zúžení dole, otvor těla, náběh 45° na lícové ploše. */
  function otvorTela(N, Dw, Dn, dno, Zl, nabeh) {
    const rw = Dw / 2, P = [[0, -1]];
    if (Dn) P.push([Dn / 2, -1], [Dn / 2, dno], [rw, dno]); else P.push([rw, -1]);
    if (nabeh > 0.02) P.push([rw, Zl - nabeh], [rw + nabeh + 1, Zl + 1]); else P.push([rw, Zl + 1]);
    P.push([0, Zl + 1]);
    return N.rotacni(P);
  }
  function otvoryTel(N, o, p, mista, Dw) {
    return [N.kopie(otvorTela(N, Dw, o.zuzeni ? o.Dn : 0, p.telo.dno, o.Zl, p.telo.nabeh), mista)];
  }
  /** Kolík svisle z výšky z0 (s přesahem dolů o 0,5 mm do desky) do z1, špička sražená c. */
  const kolikTvar = (N, r, z0, z1, c) => N.rotacni([[0, z0 - 0.5], [r, z0 - 0.5], [r, z1 - c], [Math.max(0.3, r - c), z1], [0, z1]]);
  const kolik = (N, r, z0, z1, x, y, c) => N.kk(kolikTvar(N, r, z0, z1, c).translate([x, y, 0]));
  /** Otvory na vodicí kolíky (průchozí, náběh na spodní ploše z0). */
  function otvoryKoliku(N, o, p, z0, z1) {
    return o.kolky.map(([x, y], i) => {
      const r = (o.dk[i] + p.koliky.vule) / 2;
      return N.spoj([N.valec(r, z0 - 1, z1 + 1, x, y), N.kuzel(r + 1.6, z0 - 1, r, z0 + 0.6, x, y)]);
    });
  }
  const yTextu = o => o.obrys[3] - o.th / 2;

  function postavDeskuTel(N, K, p, o) {
    const h = p.hrany;
    let m = N.deska(o.obrys, o.zaobleni, 0, o.Hb, h.dolni, h.horni);
    const rez = otvoryTel(N, o, p, o.stredy, o.Dw);
    if (p.vana.pouzit) {
      const [x0, y0, x1, y1] = o.pole, s = Math.min(p.vana.srazeni, o.hv - 0.2), rp = 3;
      const nr = Math.ceil((rp + 1 + Math.max(0, s)) * 2), vrstva = (c, z) => obdBody(x0 - c, y0 - c, x1 + c, y1 + c, rp + c, nr).map(q => [q[0], q[1], z]);
      const pts = [...vrstva(0, o.Zl)];
      if (s > 0.02) pts.push(...vrstva(0, o.Hb - s), ...vrstva(1 + s, o.Hb + 1)); else pts.push(...vrstva(0, o.Hb + 1));
      rez.push(N.kk(N.M.hull(pts)));
      if (o.vylevka) rez.push(N.vysunZ(N.cs([obdBody(x0, o.obrys[1] - 1, x1, (y0 + y1) / 2, 0)]), o.Zl, o.Hb + 1));
    }
    m = N.rozdil(m, rez);
    m = N.spoj([m, ...o.kolky.map(([x, y], i) => kolik(N, o.dk[i] / 2, o.Hb, o.Hb + p.koliky.vyska, x, y, 0.8))]);
    return vyraz(N, K, p, m, 'deska_tel', o.Hb, yTextu(o), false);
  }
  /** Deska víček v pracovní poloze (spodní plocha z = Zi). */
  function postavDeskuVicek(N, K, p, o) {
    const h = p.hrany, v = p.vicka, z0 = o.Zi, z1 = o.Zi + o.Hv;
    let m = N.deska(o.obrys, o.zaobleni, z0, z1, h.horni, h.dolni);
    const rv = o.Dv / 2, P = [[0, z0 - 1]];
    if (v.nabeh > 0.02) P.push([rv + v.nabeh + 1, z0 - 1], [rv, z0 + v.nabeh]); else P.push([rv, z0 - 1]);
    P.push([rv, z0 + o.hc]);
    if (v.vytlacovaci) P.push([o.Dvent / 2, z0 + o.hc], [o.Dvent / 2, z1 + 1], [0, z1 + 1]); else P.push([0, z0 + o.hc]);
    const rez = [N.kopie(N.rotacni(P), o.stredy)];
    rez.push(...otvoryKoliku(N, o, p, z0, z1));
    m = N.rozdil(m, rez);
    return vyraz(N, K, p, m, 'deska_vicek', z0, yTextu(o), true, true);
  }
  /** Pěchovadlo v pracovní poloze: deska leží na desce těl (z = Zi), kolíky dolů do těl. */
  function postavPechovadlo(N, K, p, o) {
    const h = p.hrany, z0 = o.Zi, z1 = o.Zi + p.pech.tl, c = Math.min(0.5, o.Dp / 6);
    let m = N.deska(o.obrys, o.zaobleni, z0, z1, h.horni, h.dolni);
    m = N.rozdil(m, otvoryKoliku(N, o, p, z0, z1));
    const zt = o.Zl - p.pech.hloubka;
    const rp = o.Dp / 2, kol = N.rotacni([[0, zt], [Math.max(0.3, rp - c), zt], [rp, zt + c], [rp, z0 + 0.5], [0, z0 + 0.5]]);
    m = N.spoj([m, N.kopie(kol, o.stredy)]);
    return vyraz(N, K, p, m, 'pechovadlo', z0, yTextu(o), true, true);
  }
  /** Zavírací lis (nebo podložka) v pracovní poloze: deska z −tl…0, kolíky 0…H do zúžení/otvorů desky těl. */
  function postavLis(N, K, p, o, H, dil) {
    const h = p.hrany, tl = p.lis.tl, c = Math.min(0.4, o.Dl / 8);
    let m = N.deska(o.obrys, o.zaobleni, -tl, 0, h.dolni, Math.min(h.horni, 0.6));
    const kol = kolikTvar(N, o.Dl / 2, 0, H, c);
    m = N.spoj([m, N.kopie(kol, o.stredy)]);
    return vyraz(N, K, p, m, dil, 0, yTextu(o), false);
  }
  function postavSterku(N, K, p, o) {
    const L = o.sterkaL, W = o.sterkaW, t = p.sterka.tl, e = Math.min(0.5, t * 0.4), bev = (t - e) * 2.5;
    let m = N.vysunZ(N.cs([obdBody(-L / 2, -W / 2, L / 2, W / 2, 3)]), 0, t);
    const y0 = -W / 2, X = L / 2 + 1;
    const klin = N.kk(N.M.hull([[-X, y0 - 0.01, e], [X, y0 - 0.01, e], [-X, y0 + bev, t + 0.001], [X, y0 + bev, t + 0.001], [-X, y0 - 1, t + 1], [X, y0 - 1, t + 1], [-X, y0 + bev, t + 1], [X, y0 + bev, t + 1]]));
    m = N.rozdil(m, [klin, N.valec(3, -1, t + 1, L / 2 - 8, W / 2 - 8)]);
    return m;
  }

  /* ---------------- kalibrační vzorky ---------------- */
  function kalibrace(N, K, p, o, kk) {
    const vys = [], R = K.kalibrace(p), f = K.fmt;
    for (const r of R) {
      const n = r.hodnoty.length;
      if (r.id === 'tela') {
        // vždy se zúžením (doraz) – vzorek ukáže i lícování okraje
        const Dn = o.zuzeni ? o.Dn : o.DnAuto, ds = K.vrchlik(o.R, Dn / 2), dno = o.zuzeni ? p.telo.dno : Math.max(2, ds + 0.6);
        const Zl = dno - ds + o.Lt, Dmax = p.kapsle.telo + Math.max(...r.hodnoty) + 2 * p.telo.nabeh;
        const pk = Dmax + 3, wy = Dmax + 4, ty = 6;
        let m = N.deska([0, -ty, n * pk, wy], 2, 0, Zl, 0.3, 0.4);
        const rez = [];
        r.hodnoty.forEach((vu, i) => rez.push(N.kk(otvorTela(N, p.kapsle.telo + vu, Dn, dno, Zl, p.telo.nabeh).translate([(i + 0.5) * pk, wy / 2, 0]))));
        m = cisla(N, N.rozdil(m, rez), r.hodnoty.map((_, i) => [(i + 0.5) * pk, -ty / 2]), 3.5, Zl);
        vys.push(Object.assign(sit(kk, m, 'kal_tela', 'Kalibrace – otvory těl', K.BARVY.kalibrace), { rada: r.id, pozn: `vůle ${r.hodnoty.map(x => f(x, 2)).join(' / ')} mm` }));
      }
      if (r.id === 'vicka') {
        const Dmax = p.kapsle.vicko + Math.max(...r.hodnoty) + 2 * p.vicka.nabeh, pk = Dmax + 3, wy = Dmax + 4, ty = 6, H = o.hc + 2;
        let m = N.deska([0, -ty, n * pk, wy], 2, 0, H, 0.3, 0.4);
        const rez = [];
        r.hodnoty.forEach((vu, i) => {
          const D = p.kapsle.vicko + vu, x = (i + 0.5) * pk, y = wy / 2;
          rez.push(N.valec(D / 2, H - o.hc, H + 1, x, y));
          if (p.vicka.nabeh > 0.02) rez.push(N.kuzel(D / 2, H - p.vicka.nabeh, D / 2 + p.vicka.nabeh + 1, H + 1, x, y));
        });
        m = cisla(N, N.rozdil(m, rez), r.hodnoty.map((_, i) => [(i + 0.5) * pk, -ty / 2]), 3.5, H);
        vys.push(Object.assign(sit(kk, m, 'kal_vicka', 'Kalibrace – otvory víček', K.BARVY.kalibrace), { rada: r.id, pozn: `vůle ${r.hodnoty.map(x => f(x, 2)).join(' / ')} mm` }));
      }
      if (r.id === 'koliky') {
        const dk = p.koliky.prumer, Dmax = dk + Math.max(...r.hodnoty) + 3.2, pk = Dmax + 3, wy = Dmax + 4, ty = 6, H = Math.max(4, p.koliky.vyska);
        let m = N.deska([0, -ty, n * pk, wy], 2, 0, H, 0.3, 0.4);
        const rez = [];
        r.hodnoty.forEach((vu, i) => {
          const rr = (dk + vu) / 2, x = (i + 0.5) * pk, y = wy / 2;
          rez.push(N.valec(rr, -1, H + 1, x, y), N.kuzel(rr + 1.6, H + 1, rr, H - 0.6, x, y));
        });
        m = cisla(N, N.rozdil(m, rez), r.hodnoty.map((_, i) => [(i + 0.5) * pk, -ty / 2]), 3.5, H);
        vys.push(Object.assign(sit(kk, m, 'kal_koliky', 'Kalibrace – otvory kolíku', K.BARVY.kalibrace), { rada: r.id, pozn: `vůle ${r.hodnoty.map(x => f(x, 2)).join(' / ')} mm` }));
        const s = dk + 8, cep = N.spoj([N.deska([-s / 2, -s / 2, s / 2, s / 2], 2, 0, 3, 0.3, 0.4), kolik(N, dk / 2, 3, 3 + p.koliky.vyska, 0, 0, 0.8)]);
        vys.push(Object.assign(sit(kk, cep, 'kal_kolik', 'Kalibrace – vodicí kolík', K.BARVY.kalibrace2), { rada: r.id, pozn: `kolík Ø ${f(dk, 1)} mm` }));
      }
    }
    return vys;
  }

  /* ---------------- kapsle (kontext sestavy) ---------------- */
  function tela(N, o, mista, zt, kk) {
    const R = o.R, n = 24;
    const t = N.spoj([kk(kk(N.M.sphere(R, n)).translate([0, 0, zt + R])), kk(kk(N.M.cylinder(o.Lt - R, R, R, n)).translate([0, 0, zt + R]))]);
    return N.kopie(t, mista);
  }

  /* ---------------- sestavení ---------------- */
  /** Postaví díly. volby.kalibrace = i kalibrační vzorky, volby.pohledy = průměty a řezy pro výkres.
      → {dily, sestava, kalibrace, pohledy, o, cas} */
  function postav(w, p, volby = {}, K) {
    const t0 = Date.now(), smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const N = nastroje(w, kk);
    try {
      const o = K.odvozene(p), B = K.BARVY, f = K.fmt, dily = [], sestava = [], pohledy = [];
      const prumet = (m, nazev) => pohledy.push({ nazev, druh: 'shora', polys: kk(kk(m.project()).simplify(0.01)).toPolygons().map(pl => pl.map(q => [q[0], q[1]])) });
      /** Řez rovinou y = y0 (pracovní poloha) kolem prvních dvou otvorů řady → mnohoúhelníky v (x, z). */
      const yRada = o.stredy[0][1], x0r = o.stredy[0][0] - Math.min(0.75 * o.a, o.rMax + 0.5 * p.vana.okraj), x1r = o.stredy[0][0] + (o.sloupce > 1 ? 1.75 : 0.75) * o.a;
      const rez = (m, y0, nazev) => {
        const T = kk(m.transform([1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, y0, 1]));
        const okno = N.cs([[[x0r, -50], [x1r, -50], [x1r, 200], [x0r, 200]]]);
        const cs = kk(kk(T.slice(0)).intersect(okno));
        pohledy.push({ nazev, druh: 'rez', x0: x0r, x1: x1r, polys: kk(cs.simplify(0.005)).toPolygons().map(pl => pl.map(q => [q[0], q[1]])) });
      };
      const dil = (m, obraceny, zTop, zBot, jmeno, nazev, barva, pozn) => {
        const d = sit(kk, doTisku(N, m, obraceny, zTop, zBot), jmeno, nazev, barva);
        d.pozn = pozn || ''; d.obraceny = obraceny; d.posun = obraceny ? zTop : zBot;
        dily.push(d);
        return d;
      };
      // deska těl
      const mT = postavDeskuTel(N, K, p, o);
      const dT = dil(mT, false, 0, 0, 'deska_tel', 'Deska těl', B.deska_tel, `${o.N} otvorů Ø ${f(o.Dw, 2)} mm${o.zuzeni ? `, zúžení Ø ${f(o.Dn, 2)}` : ', průchozí'}`);
      sestava.push(dT);
      if (volby.pohledy) { prumet(mT, 'Deska těl – shora'); rez(mT, yRada, 'Řez A–A deskou těl'); }
      // deska víček (o kus výš – rozložená sestava)
      const mV = postavDeskuVicek(N, K, p, o);
      const dV = dil(mV, true, o.Zi + o.Hv, 0, 'deska_vicek', 'Deska víček', B.deska_vicek, `otvory Ø ${f(o.Dv, 2)} × ${f(o.hc, 2)} mm`);
      const vys = Math.max(25, o.Hv + 12);
      sestava.push(preved(dV, true, [0, 0, o.Zi + o.Hv + vys]));
      if (volby.pohledy) rez(mV, yRada, 'Řez B–B deskou víček');
      // pěchovadlo vpravo
      const dx = o.W + 15;
      if (p.pech.pouzit) {
        const mP = postavPechovadlo(N, K, p, o);
        const dP = dil(mP, true, o.Zi + p.pech.tl, 0, 'pechovadlo', 'Pěchovadlo', B.pechovadlo, `kolíky Ø ${f(o.Dp, 2)} mm, ${f(p.pech.hloubka, 1)} mm pod okraj`);
        sestava.push(preved(dP, true, [dx, 0, o.Zi + p.pech.tl]));
      }
      // zavírací lis a podložka pod deskou
      const pod = Math.max(o.Hl, o.Hpod) + 10;
      if (!o.zuzeni) {
        const mD = postavLis(N, K, p, o, o.Hpod, 'podlozka');
        const dD = dil(mD, false, 0, -p.lis.tl, 'podlozka', 'Podložka těl', B.podlozka, `podpěry Ø ${f(o.Dl, 2)} × ${f(o.Hpod, 2)} mm`);
        sestava.push(preved(dD, false, [0, 0, -p.lis.tl - pod]));
      }
      if (p.lis.pouzit) {
        const mL = postavLis(N, K, p, o, o.Hl, 'lis');
        const dL = dil(mL, false, 0, -p.lis.tl, 'lis', 'Zavírací lis', B.lis, `kolíky Ø ${f(o.Dl, 2)} × ${f(o.Hl, 2)} mm, zdvih ${f(o.zdvih, 2)} mm`);
        sestava.push(preved(dL, false, o.zuzeni ? [0, 0, -p.lis.tl - pod] : [-dx, 0, -p.lis.tl]));
      }
      if (p.sterka.pouzit) {
        const dS = dil(postavSterku(N, K, p, o), false, 0, 0, 'sterka', 'Stěrka', B.sterka, `${f(o.sterkaL, 0)} × ${f(o.sterkaW, 0)} × ${f(p.sterka.tl, 1)} mm`);
        sestava.push(preved(dS, false, [0, o.obrys[1] - o.sterkaW / 2 - 12, 0]));
      }
      // kapsle v otvorech (jen náhled)
      sestava.push(Object.assign(sit(kk, tela(N, o, o.stredy, o.zt0, kk), 'tela', 'Těla kapslí', B.telo), { kontext: true }));
      const kal = volby.kalibrace ? kalibrace(N, K, p, o, kk) : [];
      return { dily, sestava, kalibrace: kal, pohledy, o, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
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

  const API = { postav, kontrolyModelu, plochaNaPodlozce, sit, preved, kruhBody, obdBody };
  if (uzel) module.exports = API; else window.PLKA_STAVBA = API;
})();
