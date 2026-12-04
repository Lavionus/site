/* Sloup → krabice – stavba dílů přes manifold-3d (bez DOM, běží i v node). Volá ji jadro.js: SLK.postav(w, p, volby).
   Díly: podložka / konzola / klip / skloněná deska, objímka (horní + dolní půlka, případně obě s deskou),
   TPU vložka, rychloupínací adaptér, tištěná DIN lišta, stříška; dělení velké desky na 2 díly (rybiny + kolíky).
   Kontext pro náhled sestavy: sloup (i kuželový / hranatý / mnohoboký), kostra krabice, pásky, třmen, šrouby, magnety.
   Kalibrace: výseky sedla (−1/0/+1 krok, se zkušebním otvorem; u klipu s rameny, u objímky s maticí), vzorek rybiny,
   klíčové dírky a kapes magnetů. Souřadnice viz jadro.js. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const segmenty = r => Math.max(24, Math.min(200, Math.ceil(2 * Math.PI * r / 0.5 / 4) * 4));
  const rad = s => s * Math.PI / 180;

  /** Nástroje nad manifoldem (kk = sběr k uvolnění). */
  function nastroje(w, kk) {
    const { Manifold: M, CrossSection: CS } = w;
    const N = {
      M, CS, kk,
      kruh: (r, x = 0, y = 0, n) => kk(kk(CS.circle(r, n || segmenty(r))).translate([x, y])),
      kruhDira: (r, x = 0, y = 0, n) => { const m = n || segmenty(r); return kk(kk(CS.circle(r / Math.cos(Math.PI / m), m)).translate([x, y])); },
      obdelnik: (x0, y0, x1, y1) => kk(kk(CS.square([x1 - x0, y1 - y0])).translate([x0, y0])),
      poly: body => kk(new CS([body], 'NonZero')),
      vysunZ: (cs, z0, z1) => kk(kk(cs.extrude(Math.abs(z1 - z0))).translate([0, 0, Math.min(z0, z1)])),
      vysunY: (cs, y0, y1) => kk(kk(kk(cs.extrude(y1 - y0)).rotate([90, 0, 0])).translate([0, y1, 0])),
      /** Vysunutí podél Y se škálováním kolem počátku (kuželový sloup): s0 v y0, s1 v y1. */
      vysunYs: (cs, y0, y1, s0, s1) => {
        if (Math.abs(s0 - s1) < 1e-9 && Math.abs(s1 - 1) < 1e-9) return N.vysunY(cs, y0, y1);
        const c = kk(cs.scale([s1, s1]));
        return kk(kk(kk(c.extrude(y1 - y0, 0, 0, [s0 / s1, s0 / s1])).rotate([90, 0, 0])).translate([0, y1, 0]));
      },
      vysunX: (cs, x0, x1) => kk(kk(cs.extrude(x1 - x0)).transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, x0, 0, 0, 1])),
      otoc: (profil, r) => kk(kk(new CS([profil], 'NonZero')).revolve(segmenty(r))),
      kvadr: (x0, y0, z0, x1, y1, z1) => kk(kk(M.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0])),
      spoj: arr => (arr.length === 1 ? arr[0] : kk(M.union(arr))),
    };
    return N;
  }

  /** 2D dutina sedla v rovině (x, z), o kolik zvětšená (drážky), posunutá o dz. Zuby (dřevo) se odečtou. */
  function dutina2D(N, o, zv = 0, dz = 0) {
    const D = o.dutina;
    if (D.typ === 'v') {
      const X = o.Lx + 60, b = D.beta, d0 = zv / Math.sin(b);
      return N.poly([[0, d0 + dz], [-X, d0 + dz - X / Math.tan(b)], [X, d0 + dz - X / Math.tan(b)]]);
    }
    let cs;
    if (D.typ === 'poly') {
      cs = N.poly(D.body.map(([x, z]) => [x, z + dz]));
      if (zv) cs = N.kk(cs.offset(zv, 'Round', 2, 24));
    } else {
      const k = D.kruhy.map(c => N.kruhDira(c.r + zv, 0, c.c + dz));
      cs = k.length === 1 ? k[0] : N.kk(N.CS.union(k));
    }
    if (o.zuby && !zv) {
      const Rs = o.Rs, h = o.hz, del = 1.1 * h / Rs;
      const zuby = o.zuby.map(f => N.poly([
        [(Rs + 0.6) * Math.sin(f - del * 1.05), o.zc + dz + (Rs + 0.6) * Math.cos(f - del * 1.05)],
        [(Rs + 0.6) * Math.sin(f + del * 1.05), o.zc + dz + (Rs + 0.6) * Math.cos(f + del * 1.05)],
        [(Rs - h) * Math.sin(f), o.zc + dz + (Rs - h) * Math.cos(f)]]));
      cs = N.kk(cs.subtract(N.kk(N.CS.union(zuby))));
    }
    return cs;
  }
  /** Dutina vysunutá podél délky (kužel = škálování kolem vrcholu sedla). */
  function vysunDutinu(N, o, cs, y0, y1) {
    if (!o.kuzel) return N.vysunY(cs, y0, y1);
    return N.vysunYs(cs, y0, y1, o.kuzel.sc(y0), o.kuzel.sc(y1));
  }
  /** Obrys desky v modelu (rám desky) jako CrossSection. */
  const obrysCS = (N, o) => N.poly(o.obrysU.map(([u, v]) => o.naModel(u, v)));
  /** Hranol desky (obrys) od z0 do Zt se zkosením líce (sloní noha). */
  function prizmaDesky(N, p, o, z0) {
    const ob = obrysCS(N, o), zk = p.deska.zkoseni, Zt = o.Zt;
    if (zk < 0.05) return N.vysunZ(ob, z0, Zt);
    const vnit = N.kk(ob.offset(-zk, 'Round', 2, 24));
    return N.kk(N.M.union([N.vysunZ(ob, z0, Zt - zk), N.kk(N.M.hull([N.vysunZ(ob, Zt - zk - 0.01, Zt - zk), N.vysunZ(vnit, Zt - 0.01, Zt)]))]));
  }

  /** Obálka (profil x–z) podložky: hrana sedla (±xo, ze) → okraje desky (hR / −hL, Zt − td) → líc. */
  const obalka = (N, o) => N.poly([[-o.xo, o.ze], [o.xo, o.ze], [o.hR, o.zB], [o.hR, o.Zt], [-o.hL, o.Zt], [-o.hL, o.zB]]);

  /** Těleso podložky / konzoly / horní půlky objímky / klipu (bez otvorů). */
  function teloPodlozky(N, p, o) {
    const { Ly, Zt, td, xo, ze } = o;
    const prizma = prizmaDesky(N, p, o, Math.min(ze, o.zSpodek) - 2);
    const env = obalka(N, o);
    let telo;
    if (o.boky === 'plne') telo = N.kk(N.vysunY(env, -Ly / 2, Ly / 2).intersect(prizma));
    else {
      const blok = N.kk(N.vysunZ(N.obdelnik(-xo, -Ly / 2, xo, Ly / 2), ze, Zt).intersect(prizma));
      const casti = [N.kk(prizma.intersect(N.kvadr(-o.Lx, -Ly, Zt - td, o.Lx, Ly, Zt + 1)))];
      const st = o.strecha;
      if (st && st.duto) {
        const X = xo + 5, zz = ze - 5;
        const jadro2 = N.kk(N.CS.union([N.poly([[-X, st.c - st.k * X], [-X, zz], [X, zz], [X, st.c - st.k * X], [0, st.c]]), dutina2D(N, o, st.t), N.obdelnik(-st.t / 2, zz, st.t / 2, Zt)]));
        casti.push(N.kk(N.vysunY(jadro2, -Ly / 2 - 1, Ly / 2 + 1).intersect(blok)));
      } else casti.push(blok);
      const n = p.telo.zeber, tz = p.telo.tlZebra;
      for (let i = 0; i < n; i++) {
        const y = -Ly / 2 + tz / 2 + (Ly - tz) * i / (n - 1);
        casti.push(N.kk(N.vysunY(env, y - tz / 2, y + tz / 2).intersect(prizma)));
      }
      const u = o.upev, pasy = [];
      if (u.druh === 'spona' || u.druh === 'stahovaci') for (const r of u.rady) pasy.push([r.y - u.wt / 2 - 2.5, r.y + u.wt / 2 + 2.5]);
      if (u.druh === 'magnety') for (const r of u.rady) pasy.push([r.y - u.rK - 2.5, r.y + u.rK + 2.5]);
      if (o.deleni) pasy.push([-7, 7]);
      // pod drážkou rychloupínání (hlubší než deska) plný pás, jinak by drážka prořízla desku do dutiny
      if (o.rychlo) {
        const w = o.rychlo.w1 / 2 + 2.5, z0 = Zt - o.rychlo.h - 2.5;
        casti.push(N.kk(prizma.intersect(p.orient.otoceni === 90 ? N.kvadr(-o.Lx, -w, z0, o.Lx, w, Zt) : N.kvadr(-w, -Ly, z0, w, Ly, Zt))));
      }
      for (const [a, b] of pasy) casti.push(N.kk(N.vysunY(env, Math.max(-Ly / 2, a), Math.min(Ly / 2, b)).intersect(prizma)));
      telo = N.spoj(casti);
    }
    // klip: ramena kolem sloupu za 90° až po úhel opásání, s náběhem
    if (o.klip) {
      const K = o.klip, Rs = K.Rs, Ro = Rs + K.tl, zc = o.zc, n = 24, ramena = [];
      for (const sg of [-1, 1]) {
        const a0 = Math.PI / 2 - 0.08, a1 = K.alfa, b = [];
        for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; b.push([sg * Ro * Math.sin(a), zc + Ro * Math.cos(a)]); }
        const aN = a1 - Math.min(0.5, K.nabeh / Rs);
        b.push([sg * (Rs + 0.15) * Math.sin(aN), zc + (Rs + 0.15) * Math.cos(aN)]);
        for (let i = n; i >= 0; i--) { const a = a0 + (aN - a0) * i / n; b.push([sg * (Rs - 0.01) * Math.sin(a), zc + (Rs - 0.01) * Math.cos(a)]); }
        ramena.push(N.poly(b));
      }
      const pr = N.kk(N.CS.union(ramena));
      telo = N.kk(telo.add(N.kk(vysunDutinu(N, o, pr, -Ly / 2, Ly / 2).intersect(N.vysunZ(obrysCS(N, o), o.zSpodek - 5, Zt)))));
    }
    // nálitky pod otvory krabice / zapuštěním třmenu
    if (o.nalitky.length) {
      const prid = o.nalitky.map(nl => {
        let cs = N.kruh(nl.r, nl.x, nl.y);
        if (nl.sl > 0) cs = N.kk(N.CS.hull([N.kruh(nl.r, nl.x - nl.dx * nl.sl, nl.y - nl.dy * nl.sl), N.kruh(nl.r, nl.x + nl.dx * nl.sl, nl.y + nl.dy * nl.sl)]));
        return N.kk(N.vysunZ(cs, nl.z0, Zt - 0.01).intersect(prizma));
      });
      telo = N.spoj([telo, ...prid]);
    }
    return telo;
  }

  /** Skloněná deska: obal (hull) desky v modelu a bloku sedla; nálitky v rámu desky. */
  function teloSklon(N, p, o) {
    const T = o.Tm, Zt = o.Zt;
    const deska = N.kk(prizmaDesky(N, p, o, Zt - o.td).transform(T));
    const blok = N.kvadr(-o.xo, o.ySklon[0], o.ze, o.xo, o.ySklon[1], o.ze + 1);
    let telo = N.kk(N.M.hull([deska, blok]));
    // tělo jen nad obrysem desky (kolmo na desku) – jinak by u šestiúhelníku / oválu / zaoblených rohů trčely rohy bloku přes okraj (převis)
    // (ořez o 0,05 mm uvnitř obrysu a jen za deskou – shodné boční stěny by po průniku nechaly třísky)
    if (p.deska.tvar !== 'obdelnik' || p.deska.r > 0.5 || p.deska.zkoseni >= 0.05) {
      const orez = N.kk(N.vysunZ(N.kk(obrysCS(N, o).offset(-0.05, 'Round', 2, 24)), Zt - o.Ly - 400, Zt - o.td + 0.5).transform(T));
      telo = N.spoj([deska, N.kk(telo.intersect(orez))]);
    }
    const kb = o.krab, prid = [];
    for (const h of kb.otvory) {
      if (p.krab.prvek === 'pruchozi' || (kb.naAdapteru && h.role !== 'striska')) continue;
      prid.push(N.kk(N.kk(N.vysunZ(N.kruh(kb.rN, h.x, h.y), Zt - kb.hloubka - 0.4, Zt - 0.01).intersect(prizmaDesky(N, p, o, Zt - kb.hloubka - 1))).transform(T)));
    }
    if (prid.length) telo = N.spoj([telo, ...prid]);
    return telo;
  }

  /** Prvky v rámu desky (líc v z = Zt): otvory krabice a stříšky, průchod kabelu, rybina, těsnění, štítek. */
  function odebratDeska(N, p, o, zSpod) {
    const out = [], Zt = o.Zt, kb = o.krab;
    for (const h of kb.otvory) {
      if (kb.naAdapteru && h.role !== 'striska') continue;
      const prvek = h.role === 'striska' && p.krab.prvek === 'keyhole' ? 'matice' : p.krab.prvek;
      const sl = h.role === 'krabice' ? kb.drazka / 2 : 0;
      const tvar = fn => (sl > 0 ? N.kk(N.CS.hull([fn(h.x - h.dx * sl, h.y - h.dy * sl), fn(h.x + h.dx * sl, h.y + h.dy * sl)])) : fn(h.x, h.y));
      const dira = r => tvar((x, y) => N.kruhDira(r, x, y));
      if (prvek === 'matice') {
        const S = kb.S || ((SLKm(p).MATICE[p.krab.zavit].s) + p.vule.matice), E = S * 2 / Math.sqrt(3), z1 = Zt - p.krab.stena;
        out.push(N.vysunZ(dira(kb.dS / 2), z1 - 0.5, Zt + 1));
        out.push(N.vysunZ(tvar((x, y) => N.kk(N.kk(N.CS.circle(E / 2, 6)).translate([x, y]))), zSpod - 60, z1));
      } else if (prvek === 'pruchozi') out.push(N.vysunZ(dira(kb.dS / 2), zSpod - 60, Zt + 1));
      else if (prvek === 'keyhole') {
        const [dx, dy] = kb.smerK, L = kb.Lk, rc = kb.dc / 2, z1 = Zt - p.krab.stena, z0 = z1 - kb.kc - 0.6;
        const kon = [h.x + dx * L, h.y + dy * L];
        out.push(N.vysunZ(N.kruhDira(rc, h.x, h.y), z0, Zt + 1));
        out.push(N.vysunZ(N.kk(N.CS.hull([N.kruhDira(kb.wk / 2, h.x, h.y), N.kruhDira(kb.wk / 2, kon[0], kon[1])])), z1 - 0.5, Zt + 1));
        out.push(N.vysunZ(N.kk(N.CS.hull([N.kruhDira(rc, h.x, h.y), N.kruhDira(rc, kon[0], kon[1])])), z0, z1));
      } else {
        const r = kb.D / 2, n = segmenty(r), ro = r / Math.cos(Math.PI / n), z0 = Zt - kb.hl;
        if (sl > 0) {
          out.push(N.vysunZ(dira(r), z0, Zt + 1));
          for (const s2 of [-1, 1]) out.push(N.kk(N.otoc([[0, z0 - ro], [ro, z0], [ro, z0 + 0.01], [0, z0 + 0.01]], r).translate([h.x + s2 * h.dx * sl, h.y + s2 * h.dy * sl, 0])));
          const hreben = N.kk(N.CS.hull([N.kruhDira(0.01, h.x - h.dx * sl, h.y - h.dy * sl, 8), N.kruhDira(0.01, h.x + h.dx * sl, h.y + h.dy * sl, 8)]));
          out.push(N.kk(N.M.hull([N.vysunZ(hreben, z0 - ro, z0 - ro + 0.01), N.vysunZ(dira(r), z0, z0 + 0.01)])));
        } else out.push(N.kk(N.otoc([[0, z0 - ro], [ro, z0], [ro, Zt + 1], [0, Zt + 1]], r).translate([h.x, h.y, 0])));
      }
    }
    if (o.kabel) out.push(N.vysunZ(N.kruhDira(o.kabel.r, o.kabel.x, o.kabel.y), zSpod - 60, Zt + 1));
    if (o.rychlo) {
      const R = o.rychlo, h = R.h;
      const prof = N.poly([[-R.w0 / 2, Zt + 1], [-R.w0 / 2, Zt], [-R.w1 / 2, Zt - h], [R.w1 / 2, Zt - h], [R.w0 / 2, Zt], [R.w0 / 2, Zt + 1]]);
      // drážka podél v; v modelu podél y (otočení 0) nebo x (90)
      const rot = p.orient.otoceni === 90;
      let dr = N.vysunY(prof, R.vDo, R.vOd);
      if (rot) dr = N.kk(dr.rotate([0, 0, 90]));
      out.push(dr);
      const [xz, yz] = o.naModel(0, R.vZapadka);
      out.push(N.vysunZ(N.kruhDira(1.8, xz, yz, 24), Zt - h - 0.9, Zt - h + 0.01));
    }
    if (o.tesneni) {
      const t = o.tesneni, [cx, cy] = o.naModel(0, t.v0), rot = p.orient.otoceni === 90;
      const W = rot ? t.H : t.W, H = rot ? t.W : t.H;
      const vn = N.obdelnik(-W / 2 + t.sirka / 2, -H / 2 + t.sirka / 2, W / 2 - t.sirka / 2, H / 2 - t.sirka / 2);
      const ve = N.obdelnik(-W / 2 - t.sirka / 2, -H / 2 - t.sirka / 2, W / 2 + t.sirka / 2, H / 2 + t.sirka / 2);
      out.push(N.kk(N.vysunZ(N.kk(ve.subtract(vn)), Zt - t.hloubka, Zt + 1).translate([cx, cy, 0])));
    }
    if (o.stitek) {
      const t = o.stitek, PISMO = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
      if (PISMO) {
        const txt = PISMO.text(t.text, t.vyska), rr = Math.max(0.35, t.vyska * 0.07), cary = [];
        for (const l of txt.cary) for (let i = 1; i < l.length; i++) {
          const a = [l[i - 1][0] - txt.sirka / 2 + t.u, l[i - 1][1] - t.vyska / 2 + t.v], b = [l[i][0] - txt.sirka / 2 + t.u, l[i][1] - t.vyska / 2 + t.v];
          const A = o.naModel(a[0], a[1]), B = o.naModel(b[0], b[1]);
          cary.push(N.kk(N.CS.hull([N.kruh(rr, A[0], A[1], 12), N.kruh(rr, B[0], B[1], 12)])));
        }
        if (cary.length) out.push(N.vysunZ(N.kk(N.CS.union(cary)), Zt - t.hloubka, Zt + 1));
      }
    }
    return out;
  }
  let _slk = null;
  const SLKm = () => _slk;

  /** Prvky v rámu sloupu: dutina, drážky, tunely, třmen, vruty / nýty, magnety, kanálek. */
  function odebratSloup(N, p, o, volby = {}) {
    const { Ly, Zt, ze } = o, out = [];
    const zSpod = Math.min(ze, o.zSpodek) - 2;
    const yy = o.sklon ? [o.ySklon[0] - 2, o.ySklon[1] + 2] : [-Ly / 2 - 1, Ly / 2 + 1];
    out.push(vysunDutinu(N, o, dutina2D(N, o), yy[0], yy[1]));
    const s = p.sedlo;
    if (s.drazky !== 'zadne' && !volby.bezDrazek) {
      const vetsi = dutina2D(N, o, s.hlDrazky), pas = N.obdelnik(-o.xe + 0.6, zSpod - 60, o.xe - 0.6, Zt);
      const cut = N.kk(vetsi.intersect(pas));
      if (s.drazky === 'pricne') {
        const krok = 4, w2 = 0.8, n = Math.floor((Ly - 6) / krok);
        for (let i = 0; i <= n; i++) { const y = -n * krok / 2 + i * krok; out.push(vysunDutinu(N, o, cut, y - w2, y + w2)); }
      } else {
        const krok = 3.5, n = Math.floor((o.xe - 1.5) / krok), pruhy = [];
        for (let i = -n; i <= n; i++) pruhy.push(N.obdelnik(i * krok - 0.75, zSpod - 60, i * krok + 0.75, Zt));
        out.push(vysunDutinu(N, o, N.kk(cut.intersect(N.kk(N.CS.union(pruhy)))), -Ly / 2 + 2, Ly / 2 - 2));
      }
    }
    const u = o.upev, t = o.sklon || 0;
    const zFace = (x, y) => (o.sklon ? y * Math.tan(t) + Zt + o.zdvih : Zt);
    if ((u.druh === 'spona' || u.druh === 'stahovaci') && !volby.bezUpevneni) {
      for (const r of u.rady) {
        let b;
        if (u.kulaty) {
          const rr = u.wt / 2, zc = u.zt0 + u.c + rr;
          b = G.obrysDiry(rr, 32, p.diry !== 'kruh').map(([a, c]) => [r.y + a, zc - c]).reverse();
        } else {
          const y0 = r.y - u.wt / 2, y1 = r.y + u.wt / 2, c = u.c;
          b = c > 0 ? [[y0, u.zt0 + c], [y0 + c, u.zt0], [y1 - c, u.zt0], [y1, u.zt0 + c], [y1, u.zt1], [y0, u.zt1]] : [[y0, u.zt0], [y1, u.zt0], [y1, u.zt1], [y0, u.zt1]];
        }
        if (t) {   // profil natočený se skloněnou deskou, aby strop zůstal v tisku 45°
          const yc = r.y, zc = (u.zt0 + u.zt1) / 2, c = Math.cos(t), sn = Math.sin(t);
          b = b.map(([y, z]) => [yc + (y - yc) * c - (z - zc) * sn, zc + (y - yc) * sn + (z - zc) * c]);
        }
        out.push(N.vysunX(N.poly(b), -u.xVen, u.xVen));
      }
    }
    /** Skloněná deska: zahloubení hlavy kolmo na líc (v rámu desky), rozšířené o náklon – v tisku bez převisu. */
    const zahloubeniSklon = (x, yP, r, h) => {
      const c = Math.cos(t), sn = Math.sin(t), Zp = zFace(x, yP) - Zt - o.zdvih, yD = yP * c + Zp * sn;
      const rr = r + h * Math.tan(t) + 0.3, hh = h + r * Math.tan(t);
      return N.kk(N.vysunZ(N.kruhDira(rr, x, yD), Zt - hh, Zt + 1).transform(o.Tm));
    };
    if (!volby.bezUpevneni) {
      if (u.druh === 'trmen') for (const r of u.rady) for (const sx of [-1, 1]) {
        const x = sx * u.xL, zf = zFace(x, r.y);
        out.push(N.vysunZ(N.kruhDira(u.dOtv / 2, x, r.y), zSpod - 2, zf + 30));
        if (p.upev.zapust) out.push(t ? zahloubeniSklon(x, r.y, u.rZap, u.hZap) : N.vysunZ(N.kruhDira(u.rZap, x, r.y), zf - u.hZap, zf + 30));
      }
      if (u.druh === 'vruty' || u.druh === 'nyt') for (const r of u.rady) {
        const zf = zFace(0, r.y);
        out.push(N.vysunZ(N.kruhDira(u.dOtv / 2, 0, r.y), zSpod - 2, zf + 30));
        if (t && (u.druh === 'nyt' || p.upev.zapust)) out.push(zahloubeniSklon(0, r.y, u.rHlavy, u.hZap || u.rHlavy));
        else if (u.druh === 'nyt') out.push(N.vysunZ(N.kruhDira(u.rHlavy, 0, r.y), zf - u.hZap, zf + 30));
        else if (p.upev.zapust) {
          const rh = u.rHlavy, ro = u.dOtv / 2 - 0.01, z0 = zf - u.hZap - (rh - ro);
          out.push(N.kk(N.otoc([[0, z0], [ro, z0], [rh, zf - u.hZap], [rh, zf + 30], [0, zf + 30]], rh).translate([0, r.y, 0])));
        }
      }
      if (u.druh === 'magnety') for (const r of u.rady) for (const m of u.pozice) {
        const valec = N.vysunZ(N.kruhDira(u.rK, 0, 0, 48), -0.8 - (m.sag || 0), u.hK);
        out.push(N.kk(N.kk(valec.rotate([0, m.a * 180 / Math.PI, 0])).translate([m.x, r.y, m.z])));
      }
    }
    if (o.kabel && o.kabel.kanal) {
      const kb = o.kabel, rr = kb.r, prof = N.kk(N.kruhDira(rr, 0, rr).add(N.obdelnik(-rr, zSpod - 60, rr, rr)));
      out.push(vysunDutinu(N, o, prof, Math.min(kb.y, kb.yKonec), Math.max(kb.y, kb.yKonec)));
    }
    return out;
  }

  /** Hlavní díl (podložka / konzola / klip / skloněná / horní půlka objímky) – manifold. */
  function hlavniDil(N, p, o, volby = {}) {
    const zSpod = Math.min(o.ze, o.zSpodek) - 2;
    let telo = o.sklon ? teloSklon(N, p, o) : teloPodlozky(N, p, o);
    let ven = odebratSloup(N, p, o, volby);
    let desk = odebratDeska(N, p, o, zSpod);
    if (o.sklon) desk = desk.map(m => N.kk(m.transform(o.Tm)));
    ven = ven.concat(desk);
    if (o.obj) ven = ven.concat(srouby(N, p, o, true));
    return N.kk(N.M.difference([telo, ...ven]));
  }

  /** Šrouby objímky: horní půlka (matice bokem / vložka), dolní (hlava zespodu). */
  function srouby(N, p, o, horni) {
    const ob = o.obj, out = [], S = ob.S, E = S * 2 / Math.sqrt(3);
    for (const y of ob.ys) for (const sx of [-1, 1]) {
      const x = sx * ob.xs;
      if (horni) {
        if (ob.matice === 'bok' || ob.deskaDole) {
          const z0 = ob.nutZ0, z1 = z0 + ob.M.m + 0.4;
          out.push(N.vysunZ(N.kruhDira(ob.dOtv / 2, x, y), ob.zDel - 2, z1 + 1.5 * ob.d));
          const hex = xx => N.kk(N.kk(N.CS.circle(E / 2, 6)).translate([xx, y]));
          out.push(N.vysunZ(N.kk(N.CS.hull([hex(x), hex(x + sx * 60)])), z0, z1));
        } else {
          const r = (ob.vl.D + p.vule.vlozka) / 2, L = ob.vl.L + 1, n = segmenty(r), ro = r / Math.cos(Math.PI / n);
          out.push(N.kk(N.otoc([[0, ob.zDel - 1], [ro, ob.zDel - 1], [ro, ob.zDel + L], [0, ob.zDel + L + ro]], r).translate([x, y, 0])));
        }
      } else {
        const zb = ob.zTop2 - ob.hU2;
        out.push(N.vysunZ(N.kruhDira(ob.dOtv / 2, x, y), zb - 2, ob.zTop2 + 2));
        out.push(N.vysunZ(N.kruhDira((ob.H.dk + 1) / 2, x, y), zb - 2, zb + ob.H.k + 0.5));
      }
    }
    return out;
  }

  /** Dolní půlka objímky bez desky (oblouk pod sloupem, uši, hlavy šroubů zespodu); tiskne se dělicí plochou dolů. */
  function dolniPulka(N, p, o) {
    const ob = o.obj, tl = p.objimka.tl, Ly = o.Ly;
    let dut = ob.dutDol.typ === 'kruhy' ? N.kruhDira(ob.dutDol.r, 0, ob.dutDol.c) : dutina2D(N, o, 0, ob.dPos);
    // „kapka“ v nejnižším místě (v tisku vrchol oblouku): body pod 45° k vrcholu
    const pts = dut.toPolygons().flat();
    let zA = Infinity;
    for (const [x, z] of pts) zA = Math.min(zA, z - Math.abs(x));
    const dutK = N.kk(N.CS.hull([dut, N.poly([[-0.02, zA - 0.6], [0.02, zA - 0.6], [0, zA - 0.64]])]));
    const vnejsi = N.kk(dutK.offset(tl, 'Round', 2, 48));
    const xs0 = o.xe, xU = o.xo;
    const usi = N.obdelnik(-xU, ob.zTop2 - ob.hU2, xU, ob.zTop2);
    const prof = N.kk(N.kk(N.kk(vnejsi.add(usi)).intersect(N.obdelnik(-xU - 1, -500, xU + 1, ob.zTop2))).subtract(dutK));
    void xs0;
    let telo = vysunDutinu(N, o, prof, -Ly / 2, Ly / 2);
    telo = N.kk(telo.intersect(N.vysunZ(obrysCS(N, o), -600, ob.zTop2 + 1)));
    return N.kk(N.M.difference([telo, ...srouby(N, p, o, false)]));
  }

  /* ---------------- přídavné díly ---------------- */
  /** Rychloupínací adaptér (rám desky u, v; základna z 0..tlA, lišta nahoru). */
  function adapter(N, p, o) {
    const R = o.rychlo, sp = R.sp, kb = o.krab, M = _slk.MATICE[p.krab.zavit];
    const v0 = R.vDo + sp, v1 = v0 + R.Ha, tl = R.tlA, Wa = R.Wa;
    let m = N.kvadr(-Wa / 2, v0, 0, Wa / 2, v1, tl);
    const prof = N.poly([[-(R.w0 / 2 - sp), tl - 0.01], [R.w0 / 2 - sp, tl - 0.01], [R.w1 / 2 - sp, tl + R.h - sp], [-(R.w1 / 2 - sp), tl + R.h - sp]]);
    m = N.kk(m.add(N.vysunY(prof, v0, v1)));
    m = N.kk(m.add(N.vysunZ(N.kruh(1.5, 0, R.vZapadka, 24), tl + R.h - sp - 0.01, tl + R.h - sp + 0.6)));
    const ven = [];
    for (const h of kb.otvory) {
      if (h.role === 'striska') continue;
      ven.push(N.vysunZ(N.kruhDira(kb.dS / 2, h.u, h.v), -1, tl + 1));
      const E = (M.s + p.vule.matice) * 2 / Math.sqrt(3);
      ven.push(N.vysunZ(N.kk(N.kk(N.CS.circle(E / 2, 6)).translate([h.u, h.v])), tl - M.m - 0.3, tl + 1));
    }
    if (ven.length) m = N.kk(N.M.difference([m, ...ven]));
    return m;
  }
  /** Tištěná DIN lišta TS35 × 7,5 (profil x–y, délka z – tiskne se nastojato), otvory kapkou. */
  function dinLista(N, p, o) {
    const L = o.din.delka, tb = 2, tw = 1.6, tf = 1.2, kb = o.krab;
    const prof = N.kk(N.CS.union([N.obdelnik(-13.5, 0, 13.5, tb), N.obdelnik(-13.5, 0, -13.5 + tw, 7.5), N.obdelnik(13.5 - tw, 0, 13.5, 7.5),
      N.obdelnik(-17.5, 7.5 - tf, -13.5 + 0.01, 7.5), N.obdelnik(13.5 - 0.01, 7.5 - tf, 17.5, 7.5)]));
    let m = N.vysunZ(prof, 0, L);
    const ven = [];
    for (const z of [L / 2 - o.din.a / 2, L / 2 + o.din.a / 2]) {
      // otvor podél y (vodorovně v tisku) – kapka se špičkou k +z
      const b = G.obrysDiry(kb.dS / 2, 32, p.diry !== 'kruh');
      const cs = N.poly(b.map(([a, c]) => [a, c + z]));
      ven.push(N.kk(N.kk(N.kk(cs.extrude(tb + 2)).transform([1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, -1, 0, 1]))));
    }
    m = N.kk(N.M.difference([m, ...ven]));
    return m;
  }
  /** Stříška: příruba (x šířka, y výška příruby, z tloušťka) a střecha od horní hrany příruby se sklonem. */
  function striska(N, p, o) {
    const S = o.striska, Ws = S.Ws, hf = S.priruba, t = S.tl, s = rad(S.sklon), D = S.hloubka;
    const dS = o.krab.dS;
    const d = [-Math.sin(s), Math.cos(s)], n = [Math.cos(s), Math.sin(s)];
    const P0 = [hf, 0], P1 = [hf + D * d[0], D * d[1]], P2 = [P1[0] - t * n[0], P1[1] - t * n[1]], P3 = [hf - t * n[0], -t * n[1] + t * 0];
    const strecha = N.poly([[hf, 0], P1, P2, [hf - t, 0]]);
    void P3; void P0;
    const prof = N.kk(N.CS.union([N.obdelnik(0, 0, hf, t), strecha]));
    // profil v (y, z) vysunutý podél x
    let m = N.vysunX(prof, -Ws / 2, Ws / 2);
    const ven = [];
    for (const sx of [-1, 1]) ven.push(N.vysunZ(N.kruhDira(dS / 2, sx * S.uS, hf / 2), -1, t + 1));
    m = N.kk(N.M.difference([m, ...ven]));
    return m;
  }

  /* ---------------- sestavení ---------------- */
  /** Postaví díly. volby.kalibrace = i kalibrační vzorky, volby.obrysy = obrysy pro výkres.
      → {dily, sestava, kontext, kalibrace, obrysy, o, cas} */
  function postav(w, p, volby = {}, K) {
    _slk = K;
    const t0 = Date.now();
    const o = K.odvozene(p);
    const smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const N = nastroje(w, kk);
    try {
      const nazevD = (p.nazev || 'Podložka').trim() || 'Podložka';
      const dily = [], sestava = [], kontext = [];
      const presunSit = (d, f) => { const P = new Float32Array(d.poz.length); for (let i = 0; i < P.length; i += 3) { const q = f(d.poz[i], d.poz[i + 1], d.poz[i + 2]); P[i] = q[0]; P[i + 1] = q[1]; P[i + 2] = q[2]; } return Object.assign({}, d, { poz: P }); };

      let hlavni = hlavniDil(N, p, o);
      const jmH = { podlozka: nazevD, konzola: nazevD, klip: nazevD, sklon: nazevD, objimka: `${nazevD} – horní půlka` }[p.dil];
      // výstup v rámu desky (líc vodorovně nahoře): u skloněné desky zpětná transformace
      const doRamu = m => (o.sklon ? kk(m.transform(o.TmInv)) : m);
      if (o.deleni) {
        const D = o.deleni, Zt = o.Zt, td = o.td, sp = p.vule.spoj;
        // kořen rybiny zasahuje 1 mm do dílu A (překryv 0,01 mm se u velkých těles ztratil v toleranci manifoldu)
        const rybina = sp2 => N.kk(N.CS.union(D.rybiny.map(x => N.poly([[x - 4.75 - sp2, -1], [x + 4.75 + sp2, -1], [x + 7 + sp2, 8 + sp2], [x - 7 - sp2, 8 + sp2]]))));
        const deskaZ = N.kk(N.vysunZ(obrysCS(N, o), Zt - td, Zt + 1));
        const A0 = kk(hlavni.intersect(N.kvadr(-o.Lx - 50, -o.Ly, -600, o.Lx + 50, 0, Zt + 5)));
        const B0 = kk(hlavni.intersect(N.kvadr(-o.Lx - 50, 0, -600, o.Lx + 50, o.Ly, Zt + 5)));
        const jaz = kk(N.vysunZ(rybina(0), Zt - td, Zt).intersect(deskaZ));
        const jazV = N.vysunZ(rybina(sp), Zt - td - 0.01, Zt + 1);
        const koliky = D.koliky.map(x => {
          const b = G.obrysDiry(D.kolik / 2, 32, p.diry !== 'kruh').map(([a, c]) => [x + a, D.zKolik - c]).reverse();
          return N.vysunY(N.poly(b), -11, 11);
        });
        const A = kk(N.M.difference([kk(A0.add(jaz)), ...koliky]));
        const B = kk(N.M.difference([B0, jazV, ...koliky]));
        dily.push(sit(kk, A, 'dil_a', `${jmH} – díl A`, '#4F86D9', true), sit(kk, B, 'dil_b', `${jmH} – díl B`, '#5C9BE6', true));
        sestava.push(dily[0], dily[1]);
      } else {
        const d = sit(kk, doRamu(hlavni), 'podlozka', jmH, '#4F86D9', true);
        dily.push(d);
        sestava.push(o.sklon ? presunSit(d, (x, y, z) => { const c = Math.cos(o.sklon), sn = Math.sin(o.sklon); const zz = z - o.Zt; return [x, y * c - zz * sn, y * sn + zz * c + o.Zt + o.zdvih]; }) : d);
      }
      // dolní půlka objímky
      if (o.obj) {
        let dol;
        if (o.obj.deskaDole) dol = kk(kk(hlavni.mirror([0, 0, 1])).translate([0, 0, 2 * o.obj.zZrc]));
        else dol = dolniPulka(N, p, o);
        const d = sit(kk, dol, 'dolni', `${nazevD} – dolní půlka`, '#5C9BE6', !o.obj.deskaDole);
        dily.push(d); sestava.push(d);
      }
      // TPU vložka
      const tp = p.sedlo.vlozka;
      let vl = null;
      if (tp > 0 && p.sedlo.vlozkaTisk && (o.druh === 'valec' || o.druh === 'v')) {
        const delka = o.druh === 'valec' ? 2 * o.alfa * (o.Rs - p.vule.sedlo / 2 - tp / 2) : 2 * o.xe / Math.sin(o.beta);
        vl = { delka, sirka: o.Ly - 2, tl: tp };
        const m = N.kvadr(-delka / 2, -vl.sirka / 2, 0, delka / 2, vl.sirka / 2, tp);
        dily.push(Object.assign(sit(kk, m, 'vlozka', 'Pryžová vložka (TPU)', '#9C6ADE', false), { vlozka: vl, pozn: `TPU, ${K.fmt(delka, 0)} × ${K.fmt(vl.sirka, 0)} × ${K.fmt(tp, 1)} mm` }));
      }
      // rychloupínací adaptér
      const vModel = (u, v, z) => { const [x, y] = o.naModel(u, v); return o.sklon ? o.doP(x, y, z) : [x, y, z]; };
      if (o.rychlo) {
        const d = sit(kk, adapter(N, p, o), 'adapter', 'Adaptér na záda krabice', '#E0A040', false);
        d.pozn = `${p.tisk.material}, lištou nahoru`;
        dily.push(d);
        const R = o.rychlo;
        sestava.push(presunSit(d, (u, v, z) => vModel(-u, v, o.Zt + R.tlA - z)));
      }
      if (o.din) {
        const d = sit(kk, dinLista(N, p, o), 'din', 'DIN lišta TS35', '#E0A040', false);
        d.pozn = `${p.tisk.material}, tisk nastojato`;
        dily.push(d);
        sestava.push(presunSit(d, (x, y, z) => vModel(z - o.din.delka / 2, x, o.Zt + y)));
      }
      if (o.striska) {
        const d = sit(kk, striska(N, p, o), 'striska', 'Stříška', '#E0A040', false);
        d.pozn = `${p.tisk.material}, přírubou dolů`;
        dily.push(d);
        sestava.push(presunSit(d, (x, y, z) => vModel(x, p.deska.H / 2 - o.striska.priruba + y, o.Zt + z)));
      }

      /* ---- kontext (jen náhled) ---- */
      const ctx = (m, jmeno, nazev2, barva = '#9AA3AD') => { const d = sit(kk, m, jmeno, nazev2, barva, false); d.kontext = true; kontext.push(d); };
      const zO = o.zOsa, Lsl = o.Ly + 100;
      let sloup;
      const sc = o.kuzel ? o.kuzel.sc : null;
      if (o.sloupBody) sloup = N.poly(o.sloupBody.map(([x, z]) => [x, z + zO]));
      else sloup = N.kruh(o.xSloup, 0, zO);
      ctx(o.kuzel ? N.vysunYs(sloup, -Lsl / 2, Lsl / 2, sc(-Lsl / 2), sc(Lsl / 2)) : N.vysunY(sloup, -Lsl / 2, Lsl / 2), 'sloup', 'Sloup', '#8E8A84');
      if (vl && o.druh === 'valec') {
        const pr = N.kk(N.kruh(o.xSloup, 0, zO).subtract(N.kruh(o.xSloup - tp, 0, zO)));
        ctx(N.kk(N.vysunY(N.kk(pr.intersect(N.obdelnik(-o.xe, o.ze, o.xe, 1))), -vl.sirka / 2, vl.sirka / 2)), 'vlozka_s', 'Vložka v sedle', '#9C6ADE');
      }
      {
        // krabice jen jako kostra hran (nezakryje podložku)
        const kb = o.krab, hb = p.krab.hloubkaBox, s = 2.2, z0 = o.Zt + 0.05 + (o.rychlo ? o.rychlo.tlA : 0), z1 = z0 + hb;
        const rot = p.orient.otoceni === 90, [cx, cy] = o.naModel(0, p.krab.posun);
        const a2 = (rot ? kb.Hb : kb.Wb) / 2 - 0.2, b2 = (rot ? kb.Wb : kb.Hb) / 2 - 0.2;
        const tyce = [];
        if (p.deska.tvar === 'kruh' && !(p.krab.sirka || p.krab.vyska)) {
          const rr = Math.min(a2, b2), prsten = N.kk(N.kruh(rr, 0, 0, 96).subtract(N.kruh(rr - s, 0, 0, 96)));
          tyce.push(N.vysunZ(prsten, z0, z0 + s), N.vysunZ(prsten, z1 - s, z1));
          for (let i = 0; i < 4; i++) { const f = Math.PI / 4 + i * Math.PI / 2; tyce.push(N.vysunZ(N.kruh(s / 2, (rr - s / 2) * Math.cos(f), (rr - s / 2) * Math.sin(f), 12), z0, z1)); }
        } else {
          for (const sx of [-1, 1]) for (const sy of [-1, 1]) tyce.push(N.kvadr(sx > 0 ? a2 - s : -a2, sy > 0 ? b2 - s : -b2, z0, sx > 0 ? a2 : -a2 + s, sy > 0 ? b2 : -b2 + s, z1));
          for (const sy of [-1, 1]) tyce.push(N.kvadr(-a2, sy > 0 ? b2 - s : -b2, z1 - s, a2, sy > 0 ? b2 : -b2 + s, z1));
          for (const sx of [-1, 1]) tyce.push(N.kvadr(sx > 0 ? a2 - s : -a2, -b2, z1 - s, sx > 0 ? a2 : -a2 + s, b2, z1));
        }
        let kostra = kk(N.spoj(tyce).translate([cx, cy, 0]));
        if (o.sklon) kostra = kk(kostra.transform(o.Tm));
        ctx(kostra, 'krabice', 'Krabice', '#C9CED6');
        if (o.obj && o.obj.deskaDole) ctx(kk(kk(kostra.mirror([0, 0, 1])).translate([0, 0, 2 * o.obj.zZrc])), 'krabice2', 'Krabice 2', '#C9CED6');
      }
      const u = o.upev;
      const prstenSloupu = (t, zMax) => {
        const pr = o.sloupBody ? N.kk(N.kk(N.poly(o.sloupBody.map(([x, z]) => [x, z + zO])).offset(t, 'Round', 2, 24)).subtract(N.poly(o.sloupBody.map(([x, z]) => [x, z + zO]))))
          : N.kk(N.kruh(o.xSloup + t, 0, zO).subtract(N.kruh(o.xSloup + 0.02, 0, zO)));
        return N.kk(pr.intersect(N.obdelnik(-o.xSloup - 20, zO - o.xSloup * 2 - 20, o.xSloup + 20, zMax)));
      };
      if (u.druh === 'spona' || u.druh === 'stahovaci') {
        const pr = o.klip ? N.kk(N.kk(N.kruh(o.klip.Rs + o.klip.tl + Math.max(0.6, u.t) + 0.1, 0, o.zc).subtract(N.kruh(o.klip.Rs + o.klip.tl + 0.1, 0, o.zc))).intersect(N.obdelnik(-200, -600, 200, o.ze - 0.3)))
          : prstenSloupu(Math.max(0.6, u.t), Math.min(o.ze, zO + o.xSloup) - 0.3);
        for (const r of u.rady) ctx(N.vysunY(pr, r.y - u.w / 2, r.y + u.w / 2), 'paska', 'Páska', '#5B6470');
      } else if (u.druh === 'trmen') {
        for (const r of u.rady) {
          let spodek;
          if (u.hranaty) {
            const zb = zO - (o.sloupBody ? Math.max(...o.sloupBody.map(q => -q[1])) : o.xSloup) - u.d / 2 - 0.5;
            spodek = N.kvadr(-u.xL - u.d / 2, r.y - u.d / 2, zb - u.d / 2, u.xL + u.d / 2, r.y + u.d / 2, zb + u.d / 2);
            spodek = N.spoj([spodek, ...[-1, 1].map(sx => N.vysunZ(N.kruh(u.d / 2, sx * u.xL, r.y, 24), zb, zO))]);
          } else {
            const tor = kk(kk(kk(N.kruh(u.d / 2, u.xL, 0, 24)).revolve(96)).rotate([90, 0, 0]));
            spodek = kk(kk(tor.translate([0, r.y, zO])).intersect(N.kvadr(-u.xL - u.d, r.y - u.d, zO - u.xL - u.d, u.xL + u.d, r.y + u.d, zO)));
          }
          const nohy = [-1, 1].map(sx => N.vysunZ(N.kruh(u.d / 2, sx * u.xL, r.y, 24), zO - 0.01, o.Zt - u.hZap + u.m + 6));
          const matice = [-1, 1].map(sx => N.vysunZ(N.kk(N.kk(N.CS.circle(u.s / Math.sqrt(3), 6)).translate([sx * u.xL, r.y])), o.Zt - u.hZap + 1.6, o.Zt - u.hZap + 1.6 + u.m));
          ctx(N.spoj([spodek, ...nohy, ...matice]), 'trmen', 'U-třmen', '#5B6470');
        }
      } else if (u.druh === 'vruty' || u.druh === 'nyt') {
        for (const r of u.rady) {
          const zh = o.Zt - u.hZap;
          const vr = u.druh === 'vruty' ? N.kk(N.otoc([[0, zO + 4], [u.d / 2, zO + 6], [u.d / 2, zh - u.d / 2], [u.d, zh], [u.d, zh + 0.6], [0, zh + 0.6]], u.d).translate([0, r.y, 0]))
            : N.spoj([N.vysunZ(N.kruh(u.d / 2, 0, r.y, 24), zO + o.xSloup - 12, zh), N.vysunZ(N.kruh(u.rHlavy - 0.6, 0, r.y, 24), zh, zh + u.hZap - 0.6)]);
          ctx(vr, 'vrut', u.druh === 'nyt' ? 'Šroub' : 'Vrut', '#5B6470');
        }
      } else if (u.druh === 'magnety') {
        for (const r of u.rady) for (const m of u.pozice) {
          const valec = N.vysunZ(N.kruh(u.Dm / 2, 0, 0, 32), 0.05, u.hm);
          ctx(N.kk(N.kk(valec.rotate([0, m.a * 180 / Math.PI, 0])).translate([m.x, r.y, m.z])), 'magnet', 'Magnet', '#B0B8C4');
        }
      }
      if (o.obj) for (const y of o.obj.ys) for (const sx of [-1, 1]) {
        const ob = o.obj, x = sx * ob.xs, zb = ob.deskaDole ? 2 * ob.zZrc - (ob.nutZ0 + ob.M.m) : ob.zTop2 - ob.hU2 + 0.4;
        ctx(N.vysunZ(N.kruh(ob.d / 2 - 0.05, x, y, 24), zb, ob.nutZ0 + ob.M.m + 0.4), 'sroub', 'Šroub objímky', '#5B6470');
      }

      /* ---- kalibrační vzorky ---- */
      const kalibrace = volby.kalibrace ? kalibracniVzorky(w, p, o, K) : [];

      /* ---- obrysy pro výkres ---- */
      let obrysy = null;
      if (volby.obrysy) {
        const zakaz = [];
        if (o.boky === 'zebra') {
          const n = p.telo.zeber, tz = p.telo.tlZebra;
          for (let i = 0; i < n; i++) { const y = -o.Ly / 2 + tz / 2 + (o.Ly - tz) * i / (n - 1); zakaz.push([y - tz / 2 - 1, y + tz / 2 + 1]); }
          if (u.druh === 'spona' || u.druh === 'stahovaci') for (const r of u.rady) zakaz.push([r.y - u.wt / 2 - 3.5, r.y + u.wt / 2 + 3.5]);
          if (o.deleni) zakaz.push([-8, 8]);
        }
        if (o.obj) for (const y of o.obj.ys) zakaz.push([y - 0.1, y + 0.1]);
        let yR = 0;
        for (const kand of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7].map(i => i * o.Ly / 16)) if (!zakaz.some(([a2, b2]) => kand > a2 && kand < b2)) { yR = kand; break; }
        if (o.obj) yR = o.obj.ys[0];
        const rezM = m => kk(kk(kk(m.translate([0, -yR, 0])).rotate([-90, 0, 0])).slice(0)).toPolygons();
        const rez = rezM(hlavni);
        const rez2 = o.obj ? rezM(o.obj.deskaDole ? kk(kk(hlavni.mirror([0, 0, 1])).translate([0, 0, 2 * o.obj.zZrc])) : dolniPulka(N, p, o)) : [];
        const pudorys = kk(hlavni.project()).toPolygons();
        obrysy = { rez, rez2, pudorys, yRezu: yR };
      }
      return { dily, sestava: sestava.concat(kontext), kontext, kalibrace, obrysy, o, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Kalibrace: výseky sedla 14 mm s vůlí −krok / 0 / +krok (V-sedlo jeden), zkušební otvor krabice; vzorky spojů. */
  function kalibracniVzorky(w, p, o, K) {
    const smaz = [], kk = x => { smaz.push(x); return x; };
    const N = nastroje(w, kk);
    try {
      const out = [];
      const vule = o.druh === 'v' ? [p.vule.sedlo] : [-1, 0, 1].map(i => Math.round((p.vule.sedlo + i * p.vule.krok) * 1000) / 1000);
      vule.forEach((v, i) => {
        const q = K.kopie(p);
        q.vule.sedlo = Math.max(-0.5, v); q.orient.otoceni = 0;
        if (q.dil === 'sklon' || q.dil === 'konzola') q.dil = 'podlozka';
        q.deska.W = o.Lx; q.deska.H = 14; q.deska.r = Math.min(2, p.deska.r); q.deska.tvar = 'obdelnik';
        if (q.dil === 'objimka') { q.objimka.sroubu = 1; q.objimka.deskaDole = false; }
        if (q.upev.druh !== 'vhb') q.upev.druh = 'zadne';
        q.kabel.pouzit = false; q.sedlo.drazky = 'zadne'; q.telo.boky = 'plne';
        q.rychlo.pouzit = false; q.tesneni.pouzit = false; q.stitek.pouzit = false; q.striska.pouzit = false; q.deleni.pouzit = false;
        q.krab.pocet = 1; q.krab.posun = 0;
        const h0 = o.krab.otvory.find(h => h.role === 'krabice');
        if (h0 && i === Math.floor(vule.length / 2) && !o.rychlo && p.dil !== 'objimka') {
          const x = Math.abs(h0.x - o.bx);
          if (x < 1) q.krab.vzor = 'stred'; else { q.krab.vzor = 'dvaVodor'; q.krab.a = 2 * x; }
          q.krab.drazka = 0;
          if (q.krab.prvek === 'keyhole') q.krab.prvek = 'matice';
        } else q.krab.vzor = 'zadne';
        const oq = K.odvozene(q);
        let m = hlavniDil(N, q, oq, { bezDrazek: true });
        const ven = [];
        const x0 = oq.Lx / 2 - 6;
        for (let j = 0; j <= i; j++) ven.push(N.vysunZ(N.poly([[x0 - j * 1.8 - 0.55, -7.2], [x0 - j * 1.8 + 0.55, -7.2], [x0 - j * 1.8, -6.2]]), oq.zSpodek - 3, oq.Zt + 1));
        m = kk(N.M.difference([m, ...ven]));
        const d = sit(kk, m, 'kalibrace' + (i + 1), `Kalibrace sedla ${i + 1} – vůle ${K.fmt(v, 2)}`, '#2EAD5B', true);
        out.push(Object.assign(d, { vule: v }));
      });
      // vzorek rybiny: kus desky s drážkou + kus adaptéru
      if (o.rychlo) {
        const R = o.rychlo, Wv = R.w1 + 14, Lv = 30, hv = R.h + 3;
        let blok = N.kvadr(-Wv / 2, -Lv / 2, 0, Wv / 2, Lv / 2, hv);
        const prof = N.poly([[-R.w0 / 2, hv + 1], [-R.w0 / 2, hv], [-R.w1 / 2, hv - R.h], [R.w1 / 2, hv - R.h], [R.w0 / 2, hv], [R.w0 / 2, hv + 1]]);
        blok = kk(blok.subtract(N.vysunY(prof, -Lv / 2 + 5, Lv / 2 + 1)));
        out.push(Object.assign(sit(kk, blok, 'kal_rybina', 'Kalibrace rybiny – drážka', '#2EAD5B', true), { vule: R.sp }));
        const sp = R.sp, tl = 3;
        let jaz = N.kvadr(-Wv / 2 + 2, 0, 0, Wv / 2 - 2, Lv - 6, tl);
        const prof2 = N.poly([[-(R.w0 / 2 - sp), tl - 0.01], [R.w0 / 2 - sp, tl - 0.01], [R.w1 / 2 - sp, tl + R.h - sp], [-(R.w1 / 2 - sp), tl + R.h - sp]]);
        jaz = kk(jaz.add(N.vysunY(prof2, 0, Lv - 6)));
        out.push(Object.assign(sit(kk, jaz, 'kal_rybina2', 'Kalibrace rybiny – lišta', '#2EAD5B', false), { vule: sp }));
      }
      // vzorek klíčové dírky
      if (p.krab.prvek === 'keyhole') {
        const kb = o.krab, st = p.krab.stena, hv = st + kb.kc + 0.6 + 2, Lv = kb.Lk + kb.dc + 10;
        let blok = N.kvadr(-12, -Lv / 2, 0, 12, Lv / 2, hv);
        const y0 = Lv / 2 - kb.dc / 2 - 4, z1 = hv - st, z0 = z1 - kb.kc - 0.6;
        blok = kk(N.M.difference([blok, N.vysunZ(N.kruhDira(kb.dc / 2, 0, y0), z0, hv + 1),
          N.vysunZ(N.kk(N.CS.hull([N.kruhDira(kb.wk / 2, 0, y0), N.kruhDira(kb.wk / 2, 0, y0 - kb.Lk)])), z1 - 0.5, hv + 1),
          N.vysunZ(N.kk(N.CS.hull([N.kruhDira(kb.dc / 2, 0, y0), N.kruhDira(kb.dc / 2, 0, y0 - kb.Lk)])), z0, z1)]));
        out.push(Object.assign(sit(kk, blok, 'kal_keyhole', 'Kalibrace klíčové dírky', '#2EAD5B', true), { vule: 0 }));
      }
      // vzorek kapes magnetů (−0,15 / 0 / +0,15)
      if (o.upev.druh === 'magnety') {
        const u = o.upev, rr = [-0.15, 0, 0.15].map(d2 => u.rK + d2), roz = 2 * u.rK + 5, Lv = 3 * roz + 4, hv = u.hK + 1.6;
        let blok = N.kvadr(-Lv / 2, -roz / 2, 0, Lv / 2, roz / 2, hv);
        const ven = rr.map((r, i) => N.vysunZ(N.kruhDira(r, -Lv / 2 + 2 + roz * (i + 0.5), 0, 48), hv - u.hK, hv + 1));
        rr.forEach((r, i) => { for (let j = 0; j <= i; j++) ven.push(N.vysunZ(N.poly([[-Lv / 2 + 2 + roz * (i + 0.5) + (j - i / 2) * 1.6 - 0.5, -roz / 2 - 0.1], [-Lv / 2 + 2 + roz * (i + 0.5) + (j - i / 2) * 1.6 + 0.5, -roz / 2 - 0.1], [-Lv / 2 + 2 + roz * (i + 0.5) + (j - i / 2) * 1.6, -roz / 2 + 0.8]]), -1, hv + 1)); });
        blok = kk(N.M.difference([blok, ...ven]));
        out.push(Object.assign(sit(kk, blok, 'kal_magnet', 'Kalibrace kapes magnetů', '#2EAD5B', false), { vule: 0.15 }));
      }
      return out;
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* */ } }
    }
  }

  /** Manifold → síť pro náhled a export (svaření shodných vrcholů ve float32, kontrola těles). */
  function sit(kk, m0, jmeno, nazev, barva, otocit) {
    let m = kk(m0.simplify(1e-3));
    const st = m.status();
    if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
    if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
    let casti = m.decompose();
    // numerické třísky (< 0,5 mm³ – vznikají na téměř shodných plochách průniků) se zahodí, tiskárna by je stejně nevytiskla
    if (casti.length > 1 && casti.some(c => c.volume() < 0.5)) {
      const velke = casti.filter(c => c.volume() >= 0.5);
      if (velke.length) { for (const c of casti) (c.volume() < 0.5 ? c.delete() : kk(c)); m = velke.reduce((a, b) => kk(a.add(b))); casti = m.decompose(); }
    }
    const teles = casti.filter(c => c.volume() > 1e-6).length;
    const castiInfo = teles > 1 ? casti.map(c => ({ objem: c.volume(), obal: c.boundingBox() })) : null;   // pro ladění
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
    for (let t = 0; t < tv.length; t += 3) {
      const a = novy[tv[t]], b = novy[tv[t + 1]], c = novy[tv[t + 2]];
      if (a !== b && b !== c && a !== c) idx.push(a, b, c);
    }
    let poz = new Float32Array(poz0), ix = new Uint32Array(idx);
    if (!KRAB.kontrolaSite(poz, ix).uzavrena) {
      poz = new Float32Array(vp.length / np * 3);
      for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
      ix = new Uint32Array(tv);
    }
    return { jmeno, nazev, poz, idx: ix, objem: m.volume(), barva, otocit, teles, castiInfo };
  }

  const API = { postav, nastroje, dutina2D, segmenty };
  if (uzel) module.exports = API; else window.SLK_STAVBA = API;
})();
