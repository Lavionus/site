/* Nůžkové zvedáky – stavba dílů přes manifold-3d (bez DOM, běží i v node).
   rozpis(p, o, th)  → seznam kusů sestavy v poloze θ: {klic, typ, M (matice 4×4 po sloupcích, místní → svět), delka, nahled}
                       – z něj se počítají kusy k tisku i sestava (jeden zdroj pravdy).
   postav(wasm, p)   → {dily (jedinečné díly v tiskové poloze, d.kusu), tisk (rozepsané kusy), kalibrace, podleKlice, o, cas}
   sestava(model, p, th) → díly s maticí `mat` pro náhled; presun(d) → síť ve světě; kontrolyModelu(p, model).
   Tiskové polohy: ramena naplocho, desky stěnami nahoru (díry a drážky ve stěnách jako kapka / se stříškou 45°), čepy naležato
   se seříznutými boky, trubky a kolečka nastojato, kluzák naplocho, nosič matice osou nastojato, klika a táhlo naplocho,
   tištěná tyč šestihranem dolů (přírubа s kuželem 45°), tištěná matice nastojato. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.NUZKY;
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const ZG = uzel ? require('../ibc/geometrie.js') : window.IBC_GEOM;
  const PI = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
  const fmt = K.fmt, TAU = 2 * Math.PI;
  /** Barvy dílů – záměrně mimo žlutou (strop/most) a červenou (převis) legendy převisů (G3D.BARVY_TRID). */
  const BARVY = { rameno: '#4F86D9', deska_d: '#7A8794', deska_h: '#5F7FA8', cep: '#8FA7C4', trubka: '#5DAA6B', kluzak: '#B565C9', kolo: '#3FA7A3',
    nosic: '#6C5FD3', klika: '#2E8FB8', tyc: '#2D6CDF', matice: '#8E7CC3', tahlo: '#D07AA8', zapadka: '#5F9EA0', kal: '#8E7CC3', sroub: '#9AA0A6', ocel: '#9AA0A6' };
  const BARVY_MAT = { preklizka: '#D9B98C', hlinik: '#B8C0C8' };
  const NAZVY = {
    rameno: 'Rameno', deska_d: 'Spodní deska se stěnami', deska_h: 'Horní deska (plošina)', cep: 'Čep', trubka: 'Rozpěrka', kluzak: 'Kluzák do drážky', kolo: 'Kolečko',
    nosic: 'Nosič matice', klika: 'Klika', tyc: 'Tištěná závitová tyč', matice: 'Tištěná matice', tahlo: 'Táhlo s hřebínkem', zapadka: 'Západka (pojistka)',
  };

  /* ---------------- matice ---------------- */
  const M4 = K.matice;
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /** Báze kolmá na osu u = ±y: e1 × e2 = u. */
  const baze = u => (u[1] > 0 ? [[0, 0, 1], [1, 0, 0]] : [[1, 0, 0], [0, 0, 1]]);
  /** Rotační díl postavený v ose z (z = 0 … délka): osa z → u (±y), počátek O. */
  const Mosa = (O, u) => { const [e1, e2] = baze(u); return M4(e1, e2, u, O); };
  /** Zacvakávací čep (tištěný naležato, plocha na x = c): osa → u, začátek dříku v O. */
  const Mcep = (O, u, c) => { const [e1, e2] = baze(u); return M4(u, e2, e1.map(x => -x), [O[0] + c * e1[0], O[1] + c * e1[1], O[2] + c * e1[2]]); };
  /** Plochý díl ležící v rovině XY tiskové polohy, v sestavě X → x, Y → z, Z → −y (tloušťka). */
  const Mbok = O => M4([1, 0, 0], [0, 0, 1], [0, -1, 0], O);

  /* ---------------- rozpis sestavy ---------------- */
  function rozpis(p, o, th) {
    const Kj = K.klouby(o, th), out = [], c = Kj.c, z0 = Kj.z[0], zn = Kj.z[o.n];
    const add = (klic, typ, M, extra) => out.push(Object.assign({ klic, typ, M }, extra || {}));
    const rozsah = (a, b) => [Math.min(a, b), Math.max(a, b)];
    const r2 = x => Math.round(x * 100) / 100;
    if (o.druh === 'kalibrace') return out;
    // ramena
    for (const s of o.planes) {
      const v = o.vrstvy(s);
      for (const r of Kj.ramena) {
        const y0 = rozsah(...v[r.vrstva])[0], dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], l = Math.hypot(dx, dz);
        const ex = [dx / l, 0, dz / l], ez = [0, 1, 0];
        add('rameno', 'rameno', M4(ex, cross(ez, ex), ez, [r.a[0], y0, r.a[1]]), { rovina: s, vrstva: r.vrstva, k: r.k, a: r.typ });
      }
    }
    // klouby mezi rameny (2 vrstvy): středy a spoje článků; u modulu i 4 koncové otvory
    const Ls2 = r2(2 * o.t + o.g + 0.25);
    const vnitrni = [];
    for (let k = 1; k <= o.n; k++) vnitrni.push([c / 2, Kj.z[k - 1] + Kj.s / 2]);
    for (let k = 1; k < o.n; k++) vnitrni.push([0, Kj.z[k]], [c, Kj.z[k]]);
    if (!o.desky) vnitrni.push([0, z0], [c, z0], [0, zn], [c, zn]);
    const kloub = (O, u, Ls, kde) => {
      if (o.zac) add(`cep:${Ls}`, 'cep', Mcep(O, u, o.cep.c), { delka: Ls, kde });
      else add(`sroub:${Ls}`, 'sroub', Mosa(O, u), { delka: Ls, nahled: true, kde });
    };
    for (const s of o.planes) {
      const sg = s || 1, yOut = s * o.b / 2 + sg * (o.g / 2 + o.t);
      for (const [x, z] of vnitrni) kloub([x, yOut, z], [0, -sg, 0], Ls2, 'ramena');
    }
    if (!o.desky) return out;
    // spodní a horní deska
    add('deska_d', 'deska_d', M4([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]));
    add('deska_h', 'deska_h', M4([1, 0, 0], [0, -1, 0], [0, 0, -1], [0, 0, o.h0 + Kj.H]));
    // koncové klouby: příčné osy, rozpěrky, kluzáky, kolečka, trubky
    const kolo = o.vedeni === 'kolecko', kluz = o.vedeni === 'kluzak';
    const yMax = Math.max(...o.steny.map(w => Math.max(Math.abs(w.y0), Math.abs(w.y1))));
    const konce = [
      { x: 0, z: z0, l: 0, kluzny: false, kde: 'dole pevný' }, { x: c, z: z0, l: 1, kluzny: true, kde: 'dole kluzný' },
      { x: 0, z: zn, l: 1, kluzny: false, kde: 'nahoře pevný' }, { x: c, z: zn, l: 0, kluzny: true, kde: 'nahoře kluzný' },
    ];
    for (const j of konce) {
      const prot = j.kluzny && kluz ? 0.5 : 0, yL = -yMax - prot;
      kloub([j.x, yL, j.z], [0, 1, 0], r2(2 * (yMax + prot) + 0.25), j.kde);
      // volná vrstva u každé roviny: rozpěrka nebo kolečko
      for (const s of o.planes) {
        const sg = s || 1, v = o.vrstvy(s), volna = 1 - j.l;
        if (j.kluzny && kolo) { const [y0] = rozsah(...v[volna]); add('kolo', 'kolo', Mosa([j.x, y0, j.z], [0, 1, 0]), { kde: j.kde }); continue; }
        if (o.druh === 'stolek' && j.l === 0) continue;   // vrstvu 1 vyplní trubka mezi rovinami
        // rozpěrka mezi ramenem a stěnou na straně volné vrstvy
        const a = s * o.b / 2 + (volna === 0 ? -sg : sg) * o.g / 2;
        const st = o.steny.find(w => w.rovina === s && w.vrstva === volna);
        const [y0, y1] = rozsah(a, st.yIn), L = r2(y1 - y0 - 0.4);
        add(`trubka:${L}`, 'trubka', Mosa([j.x, y0 + 0.2, j.z], [0, 1, 0]), { delka: L, kde: j.kde });
      }
      // kluzáky ve stěnách
      if (j.kluzny && kluz) for (const w of o.steny) {
        const [yi, yo] = Math.abs(w.y0) < Math.abs(w.y1) ? [w.y0, w.y1] : [w.y1, w.y0], ye = yo + Math.sign(yo) * 0.5;
        const [y0, y1] = rozsah(yi, ye);
        add('kluzak', 'kluzak', Mbok([j.x, y1, j.z]), { kde: j.kde, y0, y1 });
      }
      // trubky mezi rovinami (stolek)
      if (o.druh === 'stolek') {
        const yv0 = o.b / 2 + o.g / 2 - 0.2, yv1 = o.b / 2 - o.g / 2 - o.t - 0.2;
        let ye = j.l === 0 ? yv0 : yv1;
        if (j.kluzny && j.l === 0 && kolo) ye = yv1;
        if (j.kluzny && j.l === 1 && o.pohon) {
          const L = r2(ye - o.nosic.cy / 2 - 0.2);
          add(`trubka:${L}`, 'trubka', Mosa([j.x, -ye, j.z], [0, 1, 0]), { delka: L, kde: j.kde });
          add(`trubka:${L}`, 'trubka', Mosa([j.x, o.nosic.cy / 2 + 0.2, j.z], [0, 1, 0]), { delka: L, kde: j.kde });
        } else { const L = r2(2 * ye); add(`trubka:${L}`, 'trubka', Mosa([j.x, -ye, j.z], [0, 1, 0]), { delka: L, kde: j.kde }); }
      }
    }
    // pohon
    if (o.pohon) {
      add('nosic', 'nosic', M4([1, 0, 0], [0, 0, 1], [0, -1, 0], [c, 0, z0]));
      const zr = z0 + o.zr;
      if (o.pohon === 'sroub') {
        const T = o.tyc;
        if (T.tisteny) {
          const xH = o.xB + o.bt / 2 + 0.5 + o.hubH;
          add('tyc', 'tyc', M4([0, 1, 0], [0, 0, -1], [-1, 0, 0], [xH, 0, zr]));
          add('matice', 'matice', M4([0, 0, 1], [0, -1, 0], [1, 0, 0], [c - T.m / 2, 0, zr]));   // vrcholy šestihranu nahoru jako kapsa nosiče
          add('klika', 'klika', M4([0, 1, 0], [0, 0, 1], [1, 0, 0], [o.xB + o.bt / 2 + 0.5, 0, zr]));
        } else {
          add('tycK', 'tycK', M4([0, 1, 0], [0, 0, 1], [1, 0, 0], [o.xTyc0, 0, zr]), { nahled: true });
          for (const x of [c - T.m / 2, o.xB + o.bt / 2 + 1.6, o.xB - o.bt / 2 - 1.6 - T.m]) add('maticeK', 'maticeK', M4([0, 0, 1], [0, -1, 0], [1, 0, 0], [x, 0, zr]), { nahled: true });
          add('klika', 'klika', M4([0, 1, 0], [0, 0, 1], [1, 0, 0], [o.xB + o.bt / 2 + 1.6 + T.m + 0.5, 0, zr]));
        }
      } else {
        const N = o.nosic, xe = c + N.cx / 2 - 6;
        add('tahlo', 'tahlo', Mbok([xe, o.tah.tl / 2, zr]));
        const zap = zapadkaPoloha(o);
        add('zapadka', 'zapadka', Mbok([zap.xP, o.tah.tl / 2, zap.zP]));
        add('sroubM3:tah', 'sroubM3', Mosa([xe, -N.cy / 2 - 0.5, zr], [0, 1, 0]), { delka: N.cy + 1, nahled: true });
        add('sroubM3:zap', 'sroubM3', Mosa([zap.xP, -o.bw / 2 - 0.5, zap.zP], [0, 1, 0]), { delka: o.bw + 1, nahled: true });
      }
    }
    return out;
  }
  /** Západka: čep vpravo v ložisku, zub vlevo dole v zubech táhla. */
  function zapadkaPoloha(o) {
    const zTop = o.zp0 + o.zr + o.tah.h / 2;
    const xP = o.xB + o.bt / 2 - 3.5, zP = o.loziskoVrch - 4;
    return { xP, zP, lp: o.bt - 6, zTop, hl: Math.min(1.5, 0.5 * o.tah.zub) };
  }

  /* ---------------- stavba ---------------- */
  function postav(w, p, volby = {}) {
    const t0 = Date.now(), o = K.odvozene(p);
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const k = x => { smaz.push(x); return x; };
    const seg = (r, min = 24) => Math.max(min, Math.min(128, Math.ceil(2 * Math.PI * r / 0.6 / 4) * 4));
    const kapka = p.diry !== 'kruh';
    try {
      const kruh2 = (r, cx = 0, cy = 0, n, opsany) => { n = n || seg(r); return k(k(CS.circle(opsany ? r / Math.cos(Math.PI / n) : r, n)).translate([cx, cy])); };
      const obd2 = (x0, x1, y0, y1) => k(k(CS.square([x1 - x0, y1 - y0])).translate([x0, y0]));
      const poly2 = b => {
        let a = 0; for (let i = 0; i < b.length; i++) { const [x1, y1] = b[i], [x2, y2] = b[(i + 1) % b.length]; a += x1 * y2 - x2 * y1; }
        return k(new CS([a < 0 ? b.slice().reverse() : b]));
      };
      const vysun = (cs, z0, z1) => k(k(cs.extrude(z1 - z0)).translate([0, 0, z0]));
      const valec = (r, z0, z1, n, r2) => k(k(M.cylinder(z1 - z0, r, r2 === undefined ? r : r2, n || seg(r))).translate([0, 0, z0]));
      const kvadr = (x0, x1, y0, y1, z0, z1) => k(k(M.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
      const rotacni = (prof, n) => k(k(poly2(prof.map(([r, z]) => [Math.max(0, r), z]))).revolve(n || seg(Math.max(...prof.map(q => q[0])), 48)));
      const spoj = a => k(M.union(a.filter(Boolean)));
      /** Profil v rovině (x, z) vysunutý podél y od y0 do y1. */
      const hranolY = (cs, y0, y1) => k(k(k(cs.extrude(y1 - y0)).rotate([90, 0, 0])).translate([0, y1, 0]));
      /** Profil v rovině (y, z) vysunutý podél x od x0 do x1. */
      const hranolX = (cs, x0, x1) => k(k(k(cs.extrude(x1 - x0)).rotate([90, 0, 90])).translate([x0, 0, 0]));
      /** Vodorovný otvor: kapka (špička nahoru) nebo kruh – body (u, v) v rovině kolmé na osu. */
      const diraUV = (r, u0, v0) => poly2(G.obrysDiry(r, seg(r, 24), kapka).map(([a, b]) => [u0 + a, v0 + b]));
      function sit(m0, jmeno, nazev, barva, typ, kusu = 1, extra) {
        const m = k(m0.simplify(1e-4));
        const st = m.status();
        if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
        if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
        const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties, tv = mesh.triVerts;
        const poz = new Float32Array(vp.length / np * 3);
        for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
        return Object.assign({ jmeno, nazev, poz, idx: new Uint32Array(tv), objem: m.volume(), teles: m.decompose().map(k).length, barva, typ, kusu, otocit: false }, extra || {});
      }
      const barvaVyr = typ => (o.vyr && (typ === 'rameno' || typ === 'deska_d' || typ === 'deska_h') ? BARVY_MAT[p.vyroba.material] : BARVY[typ]);

      /* ---------- rameno (naplocho) ---------- */
      function rameno() {
        const pl = k(k(CS.hull([kruh2(o.w / 2, 0, 0), kruh2(o.w / 2, o.L, 0)])).subtract(k(CS.union([0, o.L / 2, o.L].map(x => kruh2(o.dh / 2, x, 0, undefined, true))))));
        return vysun(pl, 0, o.t);
      }
      /* ---------- zacvakávací čep (naležato, boky seříznuté) ---------- */
      function cep(Ls) {
        const c = o.cep, n = seg(c.Rh, 48), nr = seg(c.r, 48);
        let t = spoj([valec(c.Rh, -c.hh, 0, n), valec(c.r, -0.01, Ls + 0.01, nr), valec(c.r + c.lip, Ls, Ls + c.lb, nr, c.r + c.lip - c.lb)]);
        t = k(t.subtract(kvadr(-c.r - 2, c.r + 2, -c.ws / 2, c.ws / 2, Ls + c.lb - c.ls, Ls + c.lb + 1)));
        t = k(t.intersect(kvadr(-c.c, c.c, -c.Rh - 2, c.Rh + 2, -c.hh - 1, Ls + c.lb + 1)));
        return k(k(t.rotate([0, 90, 0])).translate([0, 0, c.c]));
      }
      /** Šroub s hlavou, podložkami a maticí – jen náhled (osa z, dřík od 0 do Ls). */
      function sroubN(Ls, d, S) {
        const s6 = S.s / Math.sqrt(3);
        return spoj([valec(d / 2, -S.podlozka, Ls + S.podlozka + S.pojistna + 1, 16), valec(S.hlava.D / 2, -S.podlozka - S.hlava.k, -S.podlozka + 0.01, 24),
          valec(S.podlozkaD / 2, -S.podlozka, 0, 24), valec(S.podlozkaD / 2, Ls, Ls + S.podlozka, 24), valec(s6, Ls + S.podlozka, Ls + S.podlozka + S.pojistna, 6)]);
      }
      const trubka = L => rotacni([[o.dh / 2, 0], [o.rt, 0], [o.rt, L], [o.dh / 2, L]]);
      const kolo = () => {
        const R = o.kolo.R - 0.05, b = o.kolo.sirka, ch = Math.min(0.6, b / 4);
        return rotacni([[o.dh / 2, 0], [R - ch, 0], [R, ch], [R, b - ch], [R - ch, b], [o.dh / 2, b]]);
      };
      function kluzak() {
        const q = o.kluzak;
        return k(kvadr(-q.l / 2, q.l / 2, -q.h / 2, q.h / 2, 0, q.tl).subtract(valec(o.dh / 2, -1, q.tl + 1)));
      }

      /* ---------- desky se stěnami (tisk stěnami nahoru) ---------- */
      function deska(dolni) {
        const D = dolni ? o.dolni : o.horni, tD = o.tD, zp = o.zp0, hs = o.hDrazky, st = o.stena;
        const casti = [kvadr(D.X0, D.X1, -D.D / 2, D.D / 2, 0, tD)];
        // horní deska se v sestavě otočí kolem osy x (y → −y): stěny vidlice (nesouměrné) proto zrcadlit
        const steny = dolni ? o.steny : o.steny.map(s => Object.assign({}, s, { y0: -s.y0, y1: -s.y1 }));
        for (const s of steny) { const y0 = Math.min(s.y0, s.y1), y1 = Math.max(s.y0, s.y1); casti.push(kvadr(st.x0, st.x1, y0, y1, tD - 0.01, zp + st.nad)); }
        const od = [];
        if (dolni && o.pohon) {
          const bw = o.bw, x0 = o.xB - o.bt / 2, x1 = o.xB + o.bt / 2;
          casti.push(kvadr(x0, x1, -bw / 2, bw / 2, tD - 0.01, o.loziskoVrch));
          if (o.pohon === 'sroub') od.push(hranolX(diraUV(o.dTyc / 2, 0, zp + o.zr), x0 - 1, x1 + 1));
          else {
            const tl = o.tah.tl + 0.6;
            od.push(kvadr(x0 - 1, x1 + 1, -tl / 2, tl / 2, zp + o.zr - o.tah.h / 2 - 0.4, o.loziskoVrch + 1));
            const zap = zapadkaPoloha(o);
            od.push(hranolY(diraUV(1.7, zap.xP, zap.zP), -bw / 2 - 1, bw / 2 + 1));
          }
        }
        let tel = spoj(casti);
        for (const s of steny) {
          const y0 = Math.min(s.y0, s.y1) - 0.01, y1 = Math.max(s.y0, s.y1) + 0.01, ym = (y0 + y1) / 2;
          od.push(hranolY(diraUV(o.dh / 2, 0, zp), y0 - 1, y1 + 1));
          // drážka: obdélník, u kapky se stříškou 45° napříč stěnou (vrchol uprostřed tloušťky)
          const zb = zp - hs / 2, zt = zp + hs / 2;
          const prof = kapka ? [[y0, zb], [y1, zb], [y1, zt], [ym, zt + (y1 - y0) / 2], [y0, zt]] : [[y0, zb], [y1, zb], [y1, zt], [y0, zt]];
          od.push(hranolX(poly2(prof), o.drazka.x0, o.drazka.x1));
        }
        // otvory v rozích (vruty / šrouby M4) – jen mimo stěny
        const yS = o.sirkaNuzek / 2 + 1;
        for (const [x, y] of [[D.X0 + 6, -D.D / 2 + 6], [D.X0 + 6, D.D / 2 - 6], [D.X1 - 6, -D.D / 2 + 6], [D.X1 - 6, D.D / 2 - 6]]) {
          const mimo = Math.abs(y) - 2.5 > yS || x + 2.5 < st.x0 || x - 2.5 > st.x1;
          const mimoBlok = !(dolni && o.pohon && Math.abs(x - o.xB) < o.bt / 2 + 3 && Math.abs(y) < o.bw / 2 + 3);
          if (mimo && mimoBlok && D.D > 30) od.push(k(valec(2.25, -1, tD + 1, 24).translate([x, y, 0])));
        }
        tel = k(tel.subtract(spoj(od)));
        return tel;
      }

      /* ---------- nosič na dolní kluzné ose (tisk: osa nastojato) ---------- */
      function nosic() {
        const N = o.nosic, zr = o.zr;
        let t = kvadr(-N.cx / 2, N.cx / 2, -N.dol, N.hor, -N.cy / 2, N.cy / 2);
        const od = [valec(o.dh / 2, -N.cy / 2 - 1, N.cy / 2 + 1)];
        if (o.pohon === 'sroub') {
          const T = o.tyc, s = T.s + 0.4, e = s * 2 / Math.sqrt(3), m = T.m + 0.4;
          od.push(hranolX(diraUV(o.dTyc / 2, zr, 0), -N.cx / 2 - 1, N.cx / 2 + 1));
          od.push(hranolX(poly2([[zr - e / 2, 0], [zr - e / 4, -s / 2], [zr + e / 4, -s / 2], [zr + e / 2, 0], [zr + e / 4, s / 2], [zr - e / 4, s / 2]]), -m / 2, m / 2));
          od.push(kvadr(-m / 2, m / 2, zr, N.hor + 1, -s / 2, s / 2));
        } else {
          const tl = o.tah.tl + 0.6, h = o.tah.h + 0.6;
          od.push(kvadr(N.cx / 2 - 12, N.cx / 2 + 1, zr - h / 2, zr + h / 2, -tl / 2, tl / 2));
          od.push(k(valec(1.7, -N.cy / 2 - 1, N.cy / 2 + 1, 16).translate([N.cx / 2 - 6, zr, 0])));
        }
        t = k(t.subtract(spoj(od)));
        return k(t.translate([0, 0, N.cy / 2]));   // tisková poloha: Z ≥ 0 (v sestavě se posune zpět)
      }
      /* ---------- klika (naplocho) ---------- */
      function klika() {
        const T = o.tyc, R = p.pohon.klika, hub = o.hubH;
        const Rh = T.tisteny ? o.hexTyc * 0.58 + 4 : (T.s / Math.sqrt(3)) + 3.5;
        const ramenoK = vysun(k(CS.hull([kruh2(Rh, 0, 0), kruh2(7, R, 0)])), 0, 6);
        let t = spoj([valec(Rh, 0, hub), ramenoK, k(valec(5.5, 0, 6 + 28, 32).translate([R, 0, 0]))]);
        if (T.tisteny) {
          const af = o.hexTyc + 0.4, e = af * 2 / Math.sqrt(3);
          t = k(t.subtract(k(k(M.cylinder(hub + 2, e / 2, e / 2, 6)).translate([0, 0, -1]))));
        } else {
          const s = T.s + 0.4, e = s * 2 / Math.sqrt(3);
          t = k(t.subtract(spoj([valec(T.d / 2 + 0.3, -1, hub + 1, 32), k(k(M.cylinder(T.m + 0.6, e / 2, e / 2, 6)).translate([0, 0, hub - T.m - 0.3]))])));
        }
        return t;
      }
      /* ---------- tištěná tyč (šestihran dolů) a matice ---------- */
      /** Závitová tyč od z = 0 do delka (pravý závit) nad IBC_GEOM.profilZavitu; dělení vysunutí = jeden vrchol na vrstvu (bez falešných převisů). */
      function zavit(z, delka, N, srazit) {
        const otacek = delka / z.p, b = [];
        for (let i = 0; i < N; i++) { const t = i / N, a = TAU * t, r = ZG.profilZavitu(t, z); b.push([r * Math.cos(a), r * Math.sin(a)]); }
        const tyc = k(k(new CS([b], 'NonZero')).extrude(delka, Math.max(1, Math.ceil(otacek * N)), 360 * otacek));
        if (!srazit) return tyc;
        const c = Math.min(1.2 * z.h, delka / 3), R = z.rMaj + 0.3, hc = 1.2 * (c + 0.3);
        return k(tyc.intersect(k(k(new CS([[[0, 0], [R, 0], [R, delka - hc], [z.rMaj - c, delka], [0, delka]]], 'NonZero')).revolve(N))));
      }
      const NZ = 32;
      function tyc() {
        const T = o.tyc, d = T.d, Lh = o.hubH, rj = (d - 0.2) / 2, bt = o.bt;
        const zj1 = Lh + bt + 1, rf = d / 2 + 3, zf1 = zj1 + (rf - rj) + 2.5;
        const celk = o.xB + bt / 2 + 0.5 + Lh - o.xTyc0;
        const hex = k(k(M.cylinder(Lh + 0.01, o.hexTyc / Math.sqrt(3), o.hexTyc / Math.sqrt(3), 6)));   // šestihran 0 … Lh (+ přesah do těla)
        const rH = o.hexTyc / Math.sqrt(3);
        const telo = rotacni([[0, Lh], [rH, Lh], [rj, Lh + Math.max(0, rj - rH)], [rj, zj1], [rf, zj1 + (rf - rj)], [rf, zf1], [0, zf1]], 48);
        const z = { p: T.P, h: T.h, bok: T.bok, rMaj: d / 2 - 0.1 };
        const zv = k(zavit(z, celk - zf1 + 0.01, NZ, 'nahore').translate([0, 0, zf1 - 0.01]));
        return spoj([hex, telo, zv]);
      }
      function matice() {
        const T = o.tyc, e = T.s / Math.sqrt(3) * 2, v = Math.max(0.2, p.klouby.vule);
        let t = k(M.cylinder(T.m, e / 2, e / 2, 6));
        const z = { p: T.P, h: T.h, bok: T.bok, rMaj: T.d / 2 + v / 2 };
        const kuz = c => k(k(M.cylinder(c, T.d / 2 + 0.6, T.d / 2 + 0.6 - c, NZ)));
        t = k(t.subtract(spoj([k(zavit(z, T.m + 2, NZ, null).translate([0, 0, -1])), k(kuz(1).translate([0, 0, -0.01])), k(k(kuz(1).rotate([180, 0, 0])).translate([0, 0, T.m + 0.01]))])));
        return t;
      }
      /* ---------- táhlo s hřebínkem a západka (tisk na boku, profil v rovině) ---------- */
      function tahlo() {
        const q = o.tah, L = o.delkaTahla, h = q.h, hl = zapadkaPoloha(o).hl, pz = q.zub;
        const zap = zapadkaPoloha(o), xt = zap.xP - zap.lp;   // x zubu západky (svět)
        const xe0 = o.xMin + o.nosic.cx / 2 - 6, xe1 = o.xMax + o.nosic.cx / 2 - 6;
        const a0 = Math.max(4, xt - xe1 - 2 * pz), a1 = Math.min(L - 26, xt - xe0 + 2 * pz);
        const b = [[-6, -h / 2], [L - 6, -h / 2], [L - 6, h / 2]];
        // zuby: pila stoupající k +x, svislý sraz na +x straně (drží proti posuvu ven)
        const n = Math.max(1, Math.floor((a1 - a0) / pz));
        b.push([a0 + n * pz, h / 2]);
        for (let i = n - 1; i >= 0; i--) { const x = a0 + i * pz; b.push([x + pz, h / 2], [x + pz, h / 2 - hl], [x, h / 2 - hl]); }
        b.push([a0, h / 2], [-6, h / 2]);
        // ořez duplicit
        const c = b.filter((q2, i) => { const r = b[(i + 1) % b.length]; return Math.hypot(q2[0] - r[0], q2[1] - r[1]) > 1e-6; });
        let t = vysun(poly2(c), 0, q.tl);
        t = k(t.add(k(vysun(k(CS.hull([kruh2(h / 2 + 3, L - 14, 0), kruh2(h / 2 + 3, L - 6 + 2, 0)])), 0, q.tl))));   // držadlo
        t = k(t.subtract(valec(1.7, -1, q.tl + 1, 16)));
        return t;
      }
      function zapadka() {
        const zap = zapadkaPoloha(o), dz = zap.zP - (zap.zTop - zap.hl + 0.15), lp = zap.lp;
        const b = [[-lp - 0.01, -dz], [-lp + 1.6, -dz + 0.01], [-lp + 3.2, -dz + 2.2], [-lp + 3.2, -dz + 3.2], [3, -3], [3, 0], [8, 6], [5, 8], [-1, 3.2], [-lp - 0.01, -dz + 3.2]];
        let t = vysun(k(k(poly2(b)).add(kruh2(3.2, 0, 0))), 0, o.tah.tl);
        return k(t.subtract(valec(1.75, -1, o.tah.tl + 1, 16)));
      }

      /* ---------- kalibrace: vůle otvoru a drážky ---------- */
      function text2(s, vyska, sw, x0, y0) {
        const t = PI.text(s, vyska), casti = [];
        for (const l of t.cary) {
          if (l.length === 1) { casti.push(kruh2(sw / 2, x0 - t.sirka / 2 + l[0][0], y0 + l[0][1], 12)); continue; }
          for (let i = 1; i < l.length; i++) casti.push(k(CS.hull([kruh2(sw / 2, x0 - t.sirka / 2 + l[i - 1][0], y0 + l[i - 1][1], 12), kruh2(sw / 2, x0 - t.sirka / 2 + l[i][0], y0 + l[i][1], 12)])));
        }
        return casti.length ? k(CS.union(casti)) : null;
      }
      function kalibrace() {
        const out = [], krok = p.tisk.krok, Tk = 2 * o.t + o.g;
        // destička s 5 otvory
        const dmax = o.d + o.v + 2 * krok, sp = dmax + 5, W = 5 * sp + 4, Hd = dmax + 10;
        let des = kvadr(0, W, 0, Hd, 0, Tk);
        const od = [], ryt = [];
        for (let i = 0; i < 5; i++) {
          const x = 2 + sp * (i + 0.5), d = o.d + o.v + (i - 2) * krok;
          od.push(kruh2(d / 2, x, 1 + dmax / 2 + 1, undefined, true));
          const tx = text2(String(i + 1), 3, 0.7, x, 1 + dmax + 2.2); if (tx) ryt.push(tx);
        }
        des = k(des.subtract(vysun(k(CS.union(od)), -1, Tk + 1)));
        if (ryt.length) des = k(des.subtract(vysun(k(CS.union(ryt)), Tk - 0.6, Tk + 1)));
        out.push(sit(des, 'kal_otvory', `Kalibrace otvoru (vůle ${fmt(o.v - 2 * krok, 2)}…${fmt(o.v + 2 * krok, 2)} mm)`, BARVY.kal, 'kal'));
        // stěna s 5 drážkami (výška drážky = prvek + vůle drážky ± kroky)
        const prvek = o.vedeni === 'kluzak' ? o.kluzak.h : o.dh, lS = (o.vedeni === 'kluzak' ? o.kluzak.l : o.dh) + 6;
        const hmax = prvek + o.vD + 2 * krok, roz = lS + 5, Ws = 5 * roz + 4, tw = o.tw, zc = 3 + hmax / 2 + 2;
        const Hs = zc + hmax / 2 + tw / 2 + 3;
        let st = spoj([kvadr(0, Ws, -8, tw + 8, 0, 3), kvadr(0, Ws, 0, tw, 2.99, Hs)]);
        const ods = [], ryts = [];
        for (let i = 0; i < 5; i++) {
          const x = 2 + roz * (i + 0.5), hs = prvek + Math.max(0, o.vD + (i - 2) * krok), zb = zc - hs / 2, zt = zc + hs / 2, y0 = -0.01, y1 = tw + 0.01;
          const prof = kapka ? [[y0, zb], [y1, zb], [y1, zt], [tw / 2, zt + (y1 - y0) / 2], [y0, zt]] : [[y0, zb], [y1, zb], [y1, zt], [y0, zt]];
          ods.push(hranolX(poly2(prof), x - lS / 2, x + lS / 2));
          const tx = text2(String(i + 1), 3, 0.7, x, -6.5); if (tx) ryts.push(tx);
        }
        st = k(st.subtract(spoj(ods)));
        if (ryts.length) st = k(st.subtract(vysun(k(CS.union(ryts)), 2.4, 4)));
        out.push(sit(st, 'kal_drazky', `Kalibrace drážky (vůle ${fmt(Math.max(0, o.vD - 2 * krok), 2)}…${fmt(o.vD + 2 * krok, 2)} mm)`, BARVY.kal, 'kal'));
        if (o.zac) out.push(sit(cep(r2c(Tk + 0.25)), 'kal_cep', 'Zkušební čep', BARVY.cep, 'cep'));
        if (o.vedeni === 'kluzak') out.push(sit(kluzak(), 'kal_kluzak', 'Zkušební kluzák', BARVY.kluzak, 'kluzak'));
        return out;
      }
      const r2c = x => Math.round(x * 100) / 100;

      /* ---------- sada dílů podle rozpisu ---------- */
      const roz = o.druh === 'kalibrace' ? [] : rozpis(p, o, o.thMin + 0.3 * (o.thMax - o.thMin));
      const pocty = new Map();
      for (const it of roz) { const x = pocty.get(it.klic); if (x) x.kusu++; else pocty.set(it.klic, Object.assign({ kusu: 1 }, it)); }
      const dily = [], podleKlice = {};
      const S = o.S, poradi = ['rameno', 'deska_d', 'deska_h', 'cep', 'trubka', 'kluzak', 'kolo', 'nosic', 'klika', 'tyc', 'matice', 'tahlo', 'zapadka'];
      const nahledy = {};
      const polozky = [...pocty.values()].sort((a, b) => poradi.indexOf(a.typ) - poradi.indexOf(b.typ) || (a.delka || 0) - (b.delka || 0));
      for (const it of polozky) {
        let d = null;
        const vyrobni = o.vyr && (it.typ === 'rameno' || it.typ === 'deska_d' || it.typ === 'deska_h');
        switch (it.typ) {
          case 'rameno': d = sit(rameno(), 'rameno', `Rameno ${fmt(o.L, 1)} mm (3 otvory Ø ${fmt(o.dh, 2)})`, barvaVyr('rameno'), 'rameno', it.kusu, { vyroba: vyrobni }); break;
          case 'deska_d': d = sit(deska(true), 'deska_d', o.druh === 'rameno' ? 'Nástěnný úchyt (vidlice)' : NAZVY.deska_d, barvaVyr('deska_d'), 'deska_d', 1, { vyroba: vyrobni }); break;
          case 'deska_h': d = sit(deska(false), 'deska_h', o.druh === 'rameno' ? 'Koncová deska (vidlice)' : NAZVY.deska_h, barvaVyr('deska_h'), 'deska_h', 1, { vyroba: vyrobni }); break;
          case 'cep': d = sit(cep(it.delka), 'cep_' + String(it.delka).replace('.', '_'), it.delka > Math.round((2 * o.t + o.g + 0.25) * 100) / 100 + 1e-6 ? `Čep příčné osy (${fmt(it.delka, 1)} mm)` : `Čep kloubu ramen (${fmt(it.delka, 1)} mm)`, BARVY.cep, 'cep', it.kusu); break;
          case 'trubka': d = sit(trubka(it.delka), 'trubka_' + String(it.delka).replace('.', '_'), `${it.delka < 3 * o.t + 3 * o.g ? 'Rozpěrka' : 'Trubka příčné osy'} Ø ${fmt(o.Dt, 1)} × ${fmt(it.delka, 1)}`, BARVY.trubka, 'trubka', it.kusu); break;
          case 'kluzak': d = sit(kluzak(), 'kluzak', `Kluzák ${fmt(o.kluzak.l, 1)} × ${fmt(o.kluzak.h, 1)}`, BARVY.kluzak, 'kluzak', it.kusu); break;
          case 'kolo': d = sit(kolo(), 'kolo', `Kolečko Ø ${fmt(2 * o.kolo.R, 1)}`, BARVY.kolo, 'kolo', it.kusu); break;
          case 'nosic': d = sit(nosic(), 'nosic', o.pohon === 'sroub' ? `Nosič matice ${o.tyc.tisteny ? '(tištěná)' : 'M' + o.tyc.d}` : 'Nosič táhla', BARVY.nosic, 'nosic', 1); break;
          case 'klika': d = sit(klika(), 'klika', `Klika R ${fmt(p.pohon.klika, 0)}`, BARVY.klika, 'klika', 1); break;
          case 'tyc': d = sit(tyc(), 'tyc', `Tištěná tyč Ø ${fmt(o.tyc.d, 0)} × ${fmt(o.tyc.P, 1)}`, BARVY.tyc, 'tyc', 1); break;
          case 'matice': d = sit(matice(), 'matice', `Tištěná matice Ø ${fmt(o.tyc.d, 0)} × ${fmt(o.tyc.P, 1)}`, BARVY.matice, 'matice', 1); break;
          case 'tahlo': d = sit(tahlo(), 'tahlo', `Táhlo s hřebínkem (zub ${fmt(p.pohon.zub, 1)} mm)`, BARVY.tahlo, 'tahlo', 1); break;
          case 'zapadka': d = sit(zapadka(), 'zapadka', NAZVY.zapadka, BARVY.zapadka, 'zapadka', 1); break;
          case 'sroub': nahledy[it.klic] = sit(sroubN(it.delka, S.d, S), 'sroub', `Šroub ${p.klouby.sroub} (náhled)`, BARVY.sroub, 'nahled', it.kusu); break;
          case 'sroubM3': nahledy[it.klic] = sit(sroubN(it.delka, 3, K.SROUBY.M3), 'sroubM3', 'Šroub M3 (náhled)', BARVY.sroub, 'nahled', it.kusu); break;
          case 'tycK': nahledy[it.klic] = sit(valec(o.tyc.d / 2, 0, o.delkaTyce, 24), 'tycK', `Závitová tyč M${o.tyc.d} (náhled)`, BARVY.ocel, 'nahled', 1); break;
          case 'maticeK': nahledy[it.klic] = sit(k(k(M.cylinder(o.tyc.m, o.tyc.s / Math.sqrt(3), o.tyc.s / Math.sqrt(3), 6))), 'maticeK', `Matice M${o.tyc.d} (náhled)`, BARVY.ocel, 'nahled', it.kusu); break;
          default: break;
        }
        if (d) { dily.push(d); podleKlice[it.klic] = d; }
      }
      Object.assign(podleKlice, nahledy);
      const tisk = [];
      for (const d of dily) for (let i = 0; i < d.kusu; i++) tisk.push(Object.assign({}, d, { nazev: d.kusu > 1 ? `${d.nazev} ${i + 1}/${d.kusu}` : d.nazev }));
      const kal = o.druh === 'kalibrace' || volby.kalibrace ? kalibrace() : [];
      if (o.druh === 'kalibrace') return { dily: kal, tisk: kal.slice(), kalibrace: [], podleKlice: {}, o, cas: Date.now() - t0 };
      return { dily, tisk, kalibrace: kal, podleKlice, o, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /* ---------------- sestava ---------------- */
  /** Nosič je v tiskové poloze posunutý o cy/2 v Z – v sestavě vrátit. Rameno: výsuv vodorovně (z → x, x → z). */
  function sestava(model, p, th) {
    const o = model.o;
    if (o.druh === 'kalibrace') {
      return G.tiskoveRozlozeni(model.dily, 1, 8, 160).map(d => Object.assign({}, d, { mat: M4([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]) }));
    }
    const R = o.druh === 'rameno' ? M4([0, 0, 1], [0, -1, 0], [1, 0, 0], [0, 0, 0]) : null;
    const out = [];
    for (const it of rozpis(p, o, th)) {
      const d = model.podleKlice[it.klic];
      if (!d) continue;
      let m = it.M;
      if (it.typ === 'nosic') m = nasob(m, M4([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, -o.nosic.cy / 2]));
      if (R) m = nasob(R, m);
      out.push(Object.assign({}, d, { mat: m, nahled: !!it.nahled, kde: it.kde }));
    }
    return out;
  }
  function nasob(a, b) {   // a·b, sloupcově
    const c = new Array(16).fill(0);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let q = 0; q < 4; q++) s += a[q * 4 + i] * b[j * 4 + q]; c[j * 4 + i] = s; }
    return c;
  }
  /** Díl s maticí → síť ve světových souřadnicích. */
  function presun(d) {
    const m = d.mat, P = new Float32Array(d.poz.length);
    for (let i = 0; i < P.length; i += 3) {
      const x = d.poz[i], y = d.poz[i + 1], z = d.poz[i + 2];
      P[i] = m[0] * x + m[4] * y + m[8] * z + m[12]; P[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; P[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    return Object.assign({}, d, { poz: P, mat: null });
  }

  /** Kontroly hotového modelu: síť, počet těles, převisy každého dílu v tiskové poloze, velikost proti podložce. */
  function kontrolyModelu(p, model) {
    const H = [], KR = uzel ? require('../krabicky/jadro.js') : window.KRAB;
    const X = Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY), Y = Math.min(p.tisk.podlozkaX, p.tisk.podlozkaY);
    let nejvic = 0, kde = '';
    for (const d of model.dily.concat(model.kalibrace)) {
      const c = KR.kontrolaSite(d.poz, d.idx);
      if (!c.uzavrena) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť není uzavřená.` });
      if (d.teles !== 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: díl se rozpadl na ${d.teles} tělesa.` });
      if (d.vyroba) continue;   // ramena a desky z překližky / hliníku se netisknou
      const b = G.obal(d.poz), sx = Math.max(b[3] - b[0], b[4] - b[1]), sy = Math.min(b[3] - b[0], b[4] - b[1]);
      if (sx > X + 1e-6 || sy > Y + 1e-6) H.push({ uroven: 'chyba', pole: ['tisk.podlozkaX', 'tisk.podlozkaY'], text: `${d.nazev} (${fmt(sx, 0)} × ${fmt(sy, 0)} mm) se nevejde na podložku ${fmt(p.tisk.podlozkaX, 0)} × ${fmt(p.tisk.podlozkaY, 0)} mm.` });
      const r = G.rozborTisku(d, p.tisk.uhel);
      if (r.previs > 2) H.push({ uroven: 'varovani', pole: ['tisk.uhel'], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(r.previs, 0)} mm² – potřebuje podpory.` });
      if (r.previs > nejvic) { nejvic = r.previs; kde = d.nazev; }
    }
    if (nejvic <= 2) H.push({ uroven: 'info', pole: [], text: `Převisy: žádný díl nepotřebuje podpory (největší převis ${fmt(nejvic, 1)} mm²${kde ? ` – ${kde}` : ''}).` });
    const mosty = model.dily.filter(d => !d.vyroba && G.rozborTisku(d, p.tisk.uhel).most > 0.5).map(d => d.nazev.split(' (')[0]);
    if (mosty.length) H.push({ uroven: 'info', pole: [], text: `Krátké mosty (stropy kapes a drážek): ${[...new Set(mosty)].join(', ')} – tiskárna je přemostí.` });
    return H;
  }

  const API = { rozpis, postav, sestava, presun, nasob, kontrolyModelu, zapadkaPoloha, BARVY, BARVY_MAT, NAZVY };
  if (uzel) module.exports = API; else window.NUZKY_GEOM = API;
})();
