/* Kardanový kloub – stavba těles přes manifold-3d (bez DOM, běží i v node).
   postav(wasm, p, {kalibrace}) → {casti, tisk, kalibrace, betaMax, info, cas}
     casti  – díly v místních souřadnicích (vidlice A, B, kříž K1, u dvojitého M a K2, u kovových čepů šedé čepy) pro sestavu a pohyb,
     tisk   – díly v tiskové poloze (tisk vcelku = jeden díl s několika tělesy),
     betaMax – největší lom jednoho kloubu bez kolize vidlic (stupně, hledaný půlením na zjednodušených tělesech).
   sestava(model, p, beta, psi, rozlozit) → díly s maticí `mat` (místní → zobrazení) pro náhled.
   Souřadnice a tisková poloha viz jadro.js. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.KARDAN;
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = K.fmt, R2 = Math.SQRT1_2, RAD = Math.PI / 180;
  const BARVY = { A: '#4F86D9', B: '#E08A3C', K1: '#D9C24F', K2: '#D9C24F', M: '#5DAA6B', cep: '#9AA0A6' };

  function postav(w, p, volby = {}) {
    const t0 = Date.now(), o = K.odvozene(p);
    if (o.chyba) throw new Error('rozměry nejdou sestavit (' + o.chyba + ')');
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const k = x => { smaz.push(x); return x; };
    const lezi = p.ulozeni === 'tisk', kapky = p.diry !== 'kruh';
    const seg = r => Math.max(28, Math.min(120, Math.ceil(2 * Math.PI * r / 0.7 / 4) * 4));
    try {
      /* ---------- základní tvary ---------- */
      const kruh2 = (r, n, opsany) => { n = n || seg(r); return k(CS.circle(opsany ? r / Math.cos(Math.PI / n) : r, n)); };
      const obd2 = (x0, x1, y0, y1) => k(k(CS.square([x1 - x0, y1 - y0])).translate([x0, y0]));
      const poly2 = b => k(new CS([b]));
      const vysun = (cs, z0, z1) => k(k(cs.extrude(z1 - z0)).translate([0, 0, z0]));
      const kvadr = (x0, x1, y0, y1, z0, z1) => k(k(M.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
      const nul = v => Math.hypot(...v) < 1e-12;
      /** Hranol z 2D profilu: profil (u, v) se vysune podél osy `a` od a0 do a1; v → `vSmer`, u = v × a, posun `t`. */
      function hranol(cs, a, vSmer, a0, a1, t = [0, 0, 0]) {
        const u = K.krizV(vSmer, a);
        return k(k(cs.extrude(a1 - a0)).transform(K.matice(u, vSmer, a, [t[0] + a[0] * a0, t[1] + a[1] * a0, t[2] + a[2] * a0])));
      }
      /** Libovolný směr kolmý k a (pro kruhové díry, kde na natočení nezáleží). */
      const kolmy = a => K.normV(Math.abs(a[2]) < 0.9 ? K.krizV(a, [0, 0, 1]) : K.krizV(a, [1, 0, 0]));
      /** Díra podél osy a: kapka se špičkou ke `spicka` (když je vodorovná a p.diry = kapka), jinak opsaný kruh. */
      function dira(r, a, spicka, a0, a1, t) {
        const kap = !!(spicka && kapky);
        const n = seg(r), cs = poly2(G.obrysDiry(r, n, kap));
        return hranol(cs, a, kap ? spicka : kolmy(a), a0, a1, t);
      }
      /** Šestihran přes plošky s, plošky kolmo k vSmer. */
      const sest2 = s => { const R = s / Math.sqrt(3), b = []; for (let i = 0; i < 6; i++) b.push([R * Math.cos(i * Math.PI / 3), R * Math.sin(i * Math.PI / 3)]); return poly2(b); };
      /** Válec podél osy x (pro zaoblení špičky ucha). */
      const valecX = (r, x0, x1, n) => hranol(kruh2(r, n || seg(r), true), [1, 0, 0], [0, 1, 0], x0, x1);
      const valecOsa = (r, a, a0, a1, t, n) => hranol(kruh2(r, n || seg(r)), a, kolmy(a), a0, a1, t);
      /** 2D kýl: profil prodloužený dolů (−nahoru) do klínu se stěnami 45° (jako kapka špičkou dolů) až na rovinu podložky
          ve vzdálenosti dB od osy; když by klín podložky nedosáhl, je strmější a končí ploškou 1,2 mm. */
      function kyl2(cs, nahoru) {
        const d = [-nahoru[0], -nahoru[1]], s = [-nahoru[1], nahoru[0]];
        const n1 = [(d[0] + s[0]) * R2, (d[1] + s[1]) * R2], n2 = [(d[0] - s[0]) * R2, (d[1] - s[1]) * R2];
        let h1 = -Infinity, h2 = -Infinity;
        for (const pl of cs.toPolygons()) for (const [x, y] of pl) { h1 = Math.max(h1, x * n1[0] + y * n1[1]); h2 = Math.max(h2, x * n2[0] + y * n2[1]); }
        let hd = (h1 + h2) * R2;
        const hs = (h1 - h2) * R2, body = [];
        const bod = (a, b) => body.push(k(k(CS.square([0.02, 0.02], true)).translate([a * d[0] + b * s[0], a * d[1] + b * s[1]])));
        if (hd > o.dB) bod(hd, hs); else { hd = o.dB + 0.01; bod(hd, hs - 0.6); bod(hd, hs + 0.6); }
        const h = k(CS.hull([cs].concat(body)));
        const D = 4 * (o.Ry + o.dB) + 50;
        const pol = k(k(k(CS.square([2 * D, 2 * D])).translate([-D, -o.dB])).rotate(Math.atan2(nahoru[1], nahoru[0]) / RAD - 90));
        return k(h.intersect(pol));
      }
      /** Kulatý prvek kolem osy z (most, náboj, tyč): vstoje válec, vleže s kýlem na podložku. */
      function kotouc(r, z0, z1, nahoru) {
        if (!(z1 > z0)) return null;
        if (!nahoru) return k(k(M.cylinder(z1 - z0, r, r, seg(r))).translate([0, 0, z0]));
        return vysun(kyl2(kruh2(r), nahoru), z0, z1);
      }
      /** Kuželový přechod 45° z poloměru r1 (nahoře, z1) na r0 (dole, z0). */
      function kuzel(r0, z0, r1, z1, nahoru) {
        if (!(z1 > z0 + 1e-6)) return null;
        if (!nahoru) return k(k(M.cylinder(z1 - z0, r0, r1, seg(Math.max(r0, r1)))).translate([0, 0, z0]));
        return k(M.hull([vysun(kyl2(kruh2(r0), nahoru), z0, z0 + 0.01), vysun(kyl2(kruh2(r1), nahoru), z1 - 0.01, z1)]));
      }
      const otocZ = deg => (Math.abs(deg) < 1e-9 ? x => x : x => k(x.rotate(deg)));

      /* ---------- ucha ---------- */
      /** Obě ucha vidlice (místní souřadnice), bez otvorů; zkratit = seříznout špičku na 0,707·we (stojící střední díl). */
      function ucha(nEnv, zkratit) {
        const env = kruh2(o.Ry, nEnv, nEnv !== undefined), x1 = o.Ry + 2;
        const sek = k(env.intersect(obd2(o.xi, x1, -o.we, o.we)));
        const rovna = vysun(sek, -o.H - 0.05, 0);
        let spicka = k(vysun(sek, -0.01, o.we + 0.5).intersect(valecX(o.we, o.xi - 1, x1 + 1, nEnv)));
        if (zkratit) spicka = k(spicka.trimByPlane([0, 0, -1], -R2 * o.we));
        const u = k(rovna.add(spicka));
        return k(u.add(k(u.mirror([1, 0, 0]))));
      }
      /** Otvory v uších podle způsobu uložení. strana = 'A' | 'B' | 'M' (pro šrouby: A má matici, B dva krátké šrouby). */
      function otvoryUch(strana, tipSmer) {
        const out = [], X = [1, 0, 0];
        if (lezi) {
          for (const sg of [1, -1]) out.push(dira(o.rh, [sg, 0, 0], null, o.xi - 1, o.xi + o.Lp + o.ga));
          return out;
        }
        for (const sg of [1, -1]) out.push(dira(o.rh, [sg, 0, 0], tipSmer, o.xi - 1, o.Ry + 2));
        if (p.ulozeni === 'kovove' && p.kov.typ === 'sroub') {
          const S = o.S, rh = S.dh / 2 + 0.4;
          if (strana === 'A') {
            out.push(hranol(sest2(S.s + 0.3), [-1, 0, 0], tipSmer, o.Ry - S.m - 0.3, o.Ry + 2));   // kapsa matice na vnější straně ucha −x
            out.push(dira(rh, X, tipSmer, o.Ry - 0.6, o.Ry + 2));                               // dosedací plocha hlavy na +x
          } else for (const sg of [1, -1]) out.push(dira(rh, [sg, 0, 0], tipSmer, o.Ry - 0.6, o.Ry + 2));
        }
        void X;
        return out;
      }

      /* ---------- náboj ---------- */
      /** Profil otvoru v kanonické poloze (prvek míří k +y). */
      function profilOtvoru(ot, kapkaNahoru) {
        const zaklad = () => (kapkaNahoru && kapky ? poly2(G.obrysDiry(ot.r, seg(ot.r), true)) : kruh2(ot.r, undefined, true));
        if (ot.typ === 'd') return k(zaklad().intersect(obd2(-ot.r - 1, ot.r + 1, -ot.r - 1, ot.f)));
        if (ot.typ === 'sestihran') return sest2(ot.s);
        if (ot.typ === 'ctyrhran') { const a = ot.s * R2; return poly2([[0, a], [-a, 0], [0, -a], [a, 0]]); }
        const kr = zaklad();
        if (ot.typ === 'pero' && ot.pero) return k(kr.add(obd2(-ot.pero.b / 2, ot.pero.b / 2, 0, ot.pero.x)));
        return kr;
      }
      /** Vidlice A / B (místní souřadnice). nahoru = 2D směr podložky vleže (tisk vcelku), jinak null. */
      function vidlice(strana, nahoru, kolizni) {
        const h = o[strana], ot = h.ot;
        const smer = nahoru || [R2, R2], s3 = [smer[0], smer[1], 0], tip = nahoru ? s3 : [0, 0, 1];
        const nEnv = kolizni ? 48 : undefined, ny = kolizni ? null : nahoru;
        const casti = [ucha(nEnv), kotouc(o.Ry, o.zTop, -o.H, ny)];
        if (kolizni) {   // zjednodušené těleso pro hledání dorazu: opsané mnohoúhelníky, bez otvorů a kýlů
          casti[1] = k(k(M.cylinder(o.tb + 0.05, o.Ry / Math.cos(Math.PI / 48), o.Ry / Math.cos(Math.PI / 48), 48)).translate([0, 0, o.zTop]));
          if (h.tr > 0) casti.push(k(k(M.cylinder(h.tr, h.Rh, o.Ry, 48)).translate([0, 0, o.zTop - h.tr])));
          casti.push(k(k(M.cylinder(Math.min(h.zTop - h.tr - h.zKonec, 8) + 0.01, h.Rh / Math.cos(Math.PI / 48), h.Rh / Math.cos(Math.PI / 48), 48)).translate([0, 0, Math.max(h.zKonec, h.zTop - h.tr - 8)])));
          return k(M.union(casti.filter(Boolean)));
        }
        const otoc = otocZ(Math.atan2(smer[1], smer[0]) / RAD - 90);
        if (ot.plny) {
          casti.push(kuzel(h.Rh, o.zTop - h.tr, o.Ry, o.zTop, ny));
          const pr = ot.typ === 'cepHex' ? otoc(sest2(ot.s)) : kruh2(ot.r);
          casti.push(nahoru ? vysun(kyl2(pr, nahoru), h.zKonec, o.zTop - h.tr + 0.01) : vysun(pr, h.zKonec, o.zTop - h.tr + 0.01));
        } else {
          casti.push(kuzel(h.Rh, o.zTop - h.tr, o.Ry, o.zTop, ny));
          casti.push(kotouc(h.Rh, h.zKonec, o.zTop - h.tr + 0.01, ny));
          if (h.svera) {
            const sv = h.svera, n3 = K.krizV([0, 0, 1], s3);
            casti.push(k(k(M.cube([sv.top, 2 * sv.Ll, h.Lvalec])).transform(K.matice(s3, n3, [0, 0, 1], [-n3[0] * sv.Ll, -n3[1] * sv.Ll, h.zKonec]))));
          }
        }
        let t = k(M.union(casti.filter(Boolean)));
        const odeb = otvoryUch(strana, tip);
        if (!ot.plny) {
          const pr = otoc(profilOtvoru(ot, !!nahoru));
          const rk = Math.max(ot.rMax, ot.r);
          if (nahoru) odeb.push(vysun(pr, h.zKonec - 1, o.zTop));   // vleže je dno otvoru svislá stěna
          else {   // vstoje: místo stropu jehlan se stěnami ≥ 45° (výška = největší poloměr profilu)
            const hk = rk + 0.1;
            odeb.push(vysun(pr, h.zKonec - 1, o.zTop - hk));
            odeb.push(k(M.hull([vysun(pr, o.zTop - hk - 0.01, o.zTop - hk), k(k(M.cube([0.02, 0.02, 0.02], true)).translate([0, 0, o.zTop - 0.05]))])));
          }
          if (h.stavec) {
            const st = h.stavec;
            odeb.push(dira(st.rd, s3, nahoru ? null : [0, 0, 1], 0, h.Rh + 2, [0, 0, h.zs]));
            const mat = hranol(sest2(st.s), s3, [0, 0, 1], st.r0, st.r1, [0, 0, h.zs]);
            odeb.push(k(M.hull([mat, k(mat.translate([0, 0, h.zKonec - 1 - h.zs]))])));
          }
          if (h.svera) {
            const sv = h.svera, n3 = K.krizV([0, 0, 1], s3), stred = [s3[0] * sv.hs, s3[1] * sv.hs, h.zs];
            odeb.push(k(k(M.cube([sv.top + 2, sv.sterbina, h.Lvalec + 0.5])).transform(K.matice(s3, n3, [0, 0, 1], [-n3[0] * sv.sterbina / 2, -n3[1] * sv.sterbina / 2, h.zKonec - 1]))));
            odeb.push(dira(sv.rd, n3, nahoru ? s3 : [0, 0, 1], -sv.Ll - 1, sv.Ll + 1, stred));
            odeb.push(hranol(sest2(sv.matS), [-n3[0], -n3[1], 0], nahoru ? s3 : [0, 0, 1], sv.Ll - sv.matM, sv.Ll + 1, stred));
          }
        }
        t = k(t.subtract(k(M.union(odeb))));
        if (nahoru) t = k(t.trimByPlane([smer[0], smer[1], 0], -o.dB));
        return t;
      }
      /** Střední díl dvojitého kardanu: dvě vidlice zády k sobě (ve fázi), tyč s kužely; střed v počátku. */
      function stredni(nahoru, kolizni) {
        const L2 = o.Lm / 2, ny = kolizni ? null : nahoru, zkr = !lezi && !kolizni;
        /** Vidlice středního dílu v místních souřadnicích vidlice; tip = směr špičky kapek (po zrcadlení musí mířit ke +z). */
        const yoke = tip => {
          const c = [ucha(kolizni ? 48 : undefined, zkr), kotouc(o.Ry, o.zTop, -o.H, ny), kuzel(o.Rm, o.zTop - (o.Ry - o.Rm), o.Ry, o.zTop, ny)];
          let y = k(M.union(c.filter(Boolean)));
          if (!kolizni) y = k(y.subtract(k(M.union(otvoryUch('M', tip)))));
          return y;
        };
        const s3 = nahoru ? [nahoru[0], nahoru[1], 0] : null;
        const y2 = k(yoke(s3 || [0, 0, 1]).translate([0, 0, L2]));
        const y1 = k(k(yoke(s3 || [0, 0, -1]).mirror([0, 0, 1])).translate([0, 0, -L2]));
        const zb = L2 - o.H - o.tb - (o.Ry - o.Rm);
        const tyc = kotouc(o.Rm, -zb - 0.01, zb + 0.01, ny);
        let t = k(M.union([y1, y2, tyc].filter(Boolean)));
        if (nahoru && !kolizni) t = k(t.trimByPlane([nahoru[0], nahoru[1], 0], -o.dB));
        return t;
      }
      /** Kříž (místní: čepy A podél x, čepy B podél y). nahoru (3D, tisk vcelku) = seříznutí podložkou. */
      function kriz(nahoru) {
        const hc = o.hc, hz = o.hz;
        let t = kvadr(-hc, hc, -hc, hc, -hz, hz);
        if (p.ulozeni === 'kovove') {
          const odeb = [dira(o.rKx, [1, 0, 0], null, -hc - 1, hc + 1), dira(o.rKy, [0, 1, 0], [1, 0, 0], -hc - 1, hc + 1)];
          return k(t.subtract(k(M.union(odeb))));
        }
        const cepy = [];
        for (const a of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0]]) {
          if (p.ulozeni === 'zacvak') {
            const c = o.srazeni, L = o.dosah - c;
            cepy.push(valecOsa(o.rp, a, 0, L), k(k(M.cylinder(c, o.rp, o.rp - c, seg(o.rp))).transform(K.matice(kolmy(a), K.krizV(a, kolmy(a)), a, [a[0] * L, a[1] * L, a[2] * L]))));
          } else cepy.push(valecOsa(o.rp, a, 0, o.dosah));
        }
        t = k(M.union([t].concat(cepy)));
        if (p.ulozeni === 'zacvak') t = k(t.trimByPlane([0, 0, 1], -R2 * o.rp));   // leží naplocho, spodek čepů srovnaný 45°
        if (nahoru) t = k(t.trimByPlane(nahoru, -o.dB));
        return t;
      }
      /** Kovové čepy (jen náhled, šedě): dlouhý podél x, dva krátké podél y. */
      function kovoveCepy() {
        const Lx = o.Ry - 0.3, ry = o.rp;
        const dl = valecOsa(o.rp, [1, 0, 0], -Lx, Lx);
        const kr = [1, -1].map(sg => valecOsa(ry, [0, sg, 0], p.kov.typ === 'sroub' ? o.hc - Math.min(o.hc - o.rKx - 0.5, 1.5 * o.d) : o.rKx + 0.2, o.Ry - 0.3));
        return k(M.union([dl].concat(kr)));
      }

      /** Manifold → síť. */
      function sit(m0, jmeno, nazev, barva) {
        const m = k(m0.simplify(1e-4));
        const st = m.status();
        if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
        if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
        const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties, tv = mesh.triVerts;
        const poz = new Float32Array(vp.length / np * 3);
        for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
        return { jmeno, nazev, poz, idx: new Uint32Array(tv), objem: m.volume(), teles: m.decompose().map(k).length, barva, otocit: false };
      }

      /* ---------- polohy a tisková orientace ---------- */
      const dv = p.druh === 'dvojity';
      const P0 = K.poloha(p, o, 0, 0);
      const jmena = dv ? ['A', 'K1', 'M', 'K2', 'B'] : ['A', 'K1', 'B'];
      /** Směr „nahoru“ tisku vcelku v místních souřadnicích dílu (3. řádek rotace TISK · P0). */
      const nahoruL = j => { const m = K.nasob(K.TISK, P0[j]); return [m[2], m[6], m[10]]; };
      const NZ = {}; for (const j of jmena) NZ[j] = nahoruL(j);
      const n2 = j => (lezi ? K.normV([NZ[j][0], NZ[j][1], 0]).slice(0, 2) : null);
      const telesa = {
        A: vidlice('A', n2('A')), B: vidlice('B', n2('B')),
        K1: kriz(lezi ? NZ.K1 : null),
      };
      if (dv) { telesa.M = stredni(n2('M')); telesa.K2 = kriz(lezi ? NZ.K2 : null); }
      const NAZEV = { A: dv ? 'Vidlice A (vstup)' : 'Vidlice A (vstup)', B: 'Vidlice B (výstup)', K1: dv ? 'Kříž 1' : 'Kříž', K2: 'Kříž 2', M: 'Střední díl (dvojitá vidlice)' };
      const casti = {};
      for (const j of jmena) casti[j] = sit(telesa[j], j, NAZEV[j], BARVY[j]);
      if (p.ulozeni === 'kovove') {
        casti.cep1 = Object.assign(sit(kovoveCepy(), 'cep1', p.kov.typ === 'sroub' ? 'Šrouby (kupované, jen náhled)' : 'Kovové čepy (jen náhled)', BARVY.cep), { nahled: true });
        if (dv) casti.cep2 = Object.assign({}, casti.cep1, { jmeno: 'cep2' });
      }

      /* ---------- tisk ---------- */
      let tisk;
      const info = {};
      if (lezi) {
        const kusy = jmena.map(j => k(telesa[j].transform(K.nasob(K.TISK, P0[j]))));
        const vse = k(k(M.compose(kusy)).translate([0, 0, o.dB]));
        tisk = [sit(vse, 'kloub', (p.nazev || '').trim() || 'Kardanový kloub', '#4F86D9')];
        tisk[0].ocekavanoTeles = jmena.length;
        // nejmenší mezera mezi díly v tiskové poloze (při β = 0)
        let mez = Infinity;
        for (let i = 0; i < kusy.length; i++) for (let j = i + 1; j < kusy.length; j++) {
          if (Math.abs(i - j) > 1) continue;
          mez = Math.min(mez, kusy[i].minGap(kusy[j], 2));
        }
        info.mezera = mez;
      } else {
        tisk = [];
        const naPodlozku = (m, nazev, jm, barva, mat) => { let x = mat ? k(m.transform(mat)) : m; const b = x.boundingBox(); x = k(x.translate([0, 0, -b.min[2]])); return sit(x, jm, nazev, barva); };
        tisk.push(naPodlozku(telesa.A, NAZEV.A, 'A', BARVY.A));
        if (dv) tisk.push(naPodlozku(telesa.M, NAZEV.M, 'M', BARVY.M));
        tisk.push(naPodlozku(telesa.B, NAZEV.B, 'B', BARVY.B));
        const mk = p.ulozeni === 'kovove' ? K.matice([0, 0, 1], [1, 0, 0], [0, 1, 0]) : null;   // kovový kříž stojí na čele s otvorem osy A (x → z)
        for (const j of dv ? ['K1', 'K2'] : ['K1']) tisk.push(naPodlozku(telesa[j], NAZEV[j], j, BARVY[j], mk));
      }

      /* ---------- doraz (největší lom jednoho kloubu) ---------- */
      const kolA = vidlice('A', null, true), kolB = vidlice('B', null, true);
      const narazi = (beta, psi) => {
        const P = K.poloha(Object.assign({}, p, { druh: 'jednoduchy' }), o, beta, psi);
        const a = kolA.transform(P.A), b = kolB.transform(P.B), x = a.intersect(b), v = x.volume();
        a.delete(); b.delete(); x.delete();
        return v > 1e-3;
      };
      let betaMax = 89, faze = 0;
      if (narazi(0, 0)) betaMax = 0;
      else {
        for (let psi = 0; psi <= 90 + 1e-9; psi += 15) {
          if (!narazi(betaMax, psi)) continue;
          let lo = 0, hi = betaMax;
          for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (narazi(m, psi)) hi = m; else lo = m; }
          if (lo < betaMax) { betaMax = lo; faze = psi; }
        }
      }
      info.fazeDorazu = faze;

      /* ---------- kalibrace ---------- */
      const kalibrace = volby.kalibrace ? postavKalibraci() : [];
      function postavKalibraci() {
        const out = [], n = 5, krok = p.tisk.krok;   // číslo vzorku = počet značek (1–5)
        if (lezi) {
          // replika spodního ucha s čepem pod 45° (stejná poloha jako ve kloubu), vůle čepu −2…+2 kroky
          const vzorky = [];
          const rg = Math.max(o.rp + 0.6, Math.min(o.we - o.ga, o.tu + o.ga) - 0.3), z0 = o.rp + 2.2, z1 = rg + 2.8, krokZ = z0 + z1 + 4;
          for (let i = 0; i < n; i++) {
            const v = Math.max(0.05, p.kriz.vule + (i - 2) * krok), rh = o.rp + v / 2;
            const sek = k(obd2(-o.Ry - 1, -o.xi, -o.we, o.we).intersect(kruh2(o.Ry, undefined, true)));
            let blok = vysun(sek, -z0, z1);
            blok = k(blok.subtract(dira(rh, [-1, 0, 0], null, o.xi - 1, o.xi + o.Lp + o.ga)));
            const znacky = []; for (let j = 0; j <= i; j++) znacky.push(kvadr(-o.xi - 0.01, -o.xi + 0.7, -3.6 + j * 1.6, -2.8 + j * 1.6, rg + 0.8, rg + 2.2));
            blok = k(M.union([blok].concat(znacky)));
            blok = k(blok.trimByPlane([R2, R2, 0], -o.dB));
            let cep = valecOsa(o.rp, [-1, 0, 0], o.xi - o.ga - 0.5, o.xi + o.Lp);
            cep = k(M.union([cep, valecOsa(rg, [1, 0, 0], -o.xi + o.ga, -o.xi + o.ga + 2), kvadr(-o.xi + o.ga + 1.5, -o.xi + o.ga + 4.5, -rg, rg, -0.8, 0.8)]));
            cep = k(cep.trimByPlane([R2, R2, 0], -o.dB));
            const m = K.matice([0, R2, R2], [0, -R2, R2], [1, 0, 0], [i * krokZ, 0, o.dB]);
            vzorky.push(k(blok.transform(m)), k(cep.transform(m)));
          }
          out.push(sit(k(M.compose(vzorky)), 'kalibrace', `Kalibrace vůle čepu (${fmt(p.kriz.vule - 2 * krok, 2)}…${fmt(p.kriz.vule + 2 * krok, 2)} mm)`, '#8E7CC3'));
        } else {
          // stojící destička (ucho) s vodorovnými otvory: průměr čepu + vůle −2…+2 kroky; zacvak: i zkušební čep
          const vule0 = p.ulozeni === 'kovove' ? p.kov.vule : p.kriz.vule, d = 2 * o.rp, roz = Math.max(d + 4, 2 * o.rh + 2 * krok * 2 + 3.5);
          const W = n * roz + 2, Hd = d + 7;
          let des = kvadr(0, W, 0, o.tu, 0, Hd);
          const odeb = [], pridej = [];
          for (let i = 0; i < n; i++) {
            const v = vule0 + (i - 2) * krok, x0 = 1 + roz * (i + 0.5);
            odeb.push(dira(d / 2 + v / 2, [0, 1, 0], [0, 0, 1], -1, o.tu + 1, [x0, 0, 3 + d / 2]));
            for (let j = 0; j <= i; j++) pridej.push(kvadr(x0 - (i * 1.2) / 2 + j * 1.2 - 0.35, x0 - (i * 1.2) / 2 + j * 1.2 + 0.35, -0.01, o.tu + 0.01, Hd - 0.01, Hd + 0.8));
          }
          des = k(k(M.union([des].concat(pridej))).subtract(k(M.union(odeb))));
          out.push(sit(des, 'kalibrace', `Kalibrace vůle (${fmt(vule0 - 2 * krok, 2)}…${fmt(vule0 + 2 * krok, 2)} mm)`, '#8E7CC3'));
          if (p.ulozeni === 'zacvak') {
            let c = M.union([kvadr(-4, 4, -o.rp - 1.5, o.rp + 1.5, -o.hz, o.hz), valecOsa(o.rp, [1, 0, 0], 3, 4 + 2 * o.tu + 4)]);
            c = k(k(c).trimByPlane([0, 0, 1], -R2 * o.rp));
            out.push(sit(c, 'kalibrace_cep', `Zkušební čep Ø ${fmt(d, 2)}`, '#8E7CC3'));
          }
        }
        return out;
      }
      return { casti, jmena, tisk, kalibrace, betaMax, info, o, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Díly sestavy pro lom beta (celkový) a natočení psi; rozlozit = díly odsunuté podél osy. Matice místní → zobrazení. */
  function sestava(model, p, beta, psi, rozlozit) {
    const o = model.o, P = K.poloha(p, o, rozlozit ? 0 : beta, rozlozit ? 0 : psi), out = [];
    const e = rozlozit ? o.Ry + o.we + 6 : 0, posun = { A: -e, K1: 0, M: e, K2: 2 * e, B: p.druh === 'dvojity' ? 3 * e : e };
    if (rozlozit) posun.cep1 = 0;
    const kde = { cep1: 'K1', cep2: 'K2' };
    for (const j of Object.keys(model.casti)) {
      const d = model.casti[j], rodic = kde[j] || j;
      let m = P[rodic];
      if (rozlozit) { m = m.slice(); m[14] += posun[rodic] || 0; }
      out.push(Object.assign({}, d, { mat: K.nasob(K.POHLED, m) }));
    }
    return out;
  }
  /** Díl s maticí → síť v souřadnicích zobrazení (pro export sestavy, testy). */
  function presun(d) {
    const m = d.mat, P = new Float32Array(d.poz.length);
    for (let i = 0; i < P.length; i += 3) {
      const x = d.poz[i], y = d.poz[i + 1], z = d.poz[i + 2];
      P[i] = m[0] * x + m[4] * y + m[8] * z + m[12]; P[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; P[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    }
    return Object.assign({}, d, { poz: P, mat: null });
  }

  /** Kontroly hotového modelu: síť, srůst dílů, převisy, doraz proti pracovnímu úhlu. */
  function kontrolyModelu(p, model) {
    const H = [], o = model.o, KR = uzel ? require('../krabicky/jadro.js') : window.KRAB;
    for (const d of model.tisk) {
      const c = KR.kontrolaSite(d.poz, d.idx);
      if (!c.uzavrena) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť není uzavřená.` });
      if (d.ocekavanoTeles && d.teles !== d.ocekavanoTeles) H.push({ uroven: 'chyba', pole: ['kriz.vule', 'kriz.vuleOsova'], text: `Tisk vcelku: díly srostly (${d.teles} těles místo ${d.ocekavanoTeles}) – zvětšete vůle.` });
      if (!d.ocekavanoTeles && d.teles > 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: díl se rozpadl na ${d.teles} tělesa.` });
      const r = G.rozborTisku(d, p.tisk.uhel);
      if (r.previs > 2) H.push({ uroven: 'varovani', pole: ['tisk.uhel'], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(r.previs, 0)} mm² – potřebuje podpory.` });
      if (r.most > 0.5) H.push({ uroven: 'info', pole: [], text: `${d.nazev}: tiskárna přemostí ${fmt(r.most, 0)} mm² (stropy kapes matic, dno otvorů).` });
    }
    if (model.info.mezera !== undefined && model.info.mezera < 0.12) H.push({ uroven: 'chyba', pole: ['kriz.vule', 'kriz.vuleOsova'], text: `Tisk vcelku: nejmenší mezera mezi díly je ${fmt(model.info.mezera, 2)} mm – díly se slijí.` });
    else if (model.info.mezera !== undefined) H.push({ uroven: 'info', pole: [], text: `Tisk vcelku: nejmenší mezera mezi díly ${fmt(model.info.mezera, 2)} mm.` });
    const nas = p.druh === 'dvojity' ? 2 : 1, bmax = model.betaMax * nas;
    if (model.betaMax < 5) H.push({ uroven: 'chyba', pole: ['vidlice.hloubka'], text: `Vidlice se dotýkají už v ose (doraz ${fmt(bmax, 1)}°) – prohlubte vidlici.`, oprava: { zmeny: { 'vidlice.hloubka': Math.ceil(o.H + 3) }, text: K.textOpravy({ 'vidlice.hloubka': Math.ceil(o.H + 3) }) } });
    else if (p.mech.uhel > bmax - 1) {
      const bj = p.mech.uhel / nas + 3, Hn = Math.ceil((o.we * Math.cos(bj * RAD) + o.Ry * Math.sin(bj * RAD) + 0.8) * 2) / 2;
      H.push({ uroven: 'varovani', pole: ['mech.uhel', 'vidlice.hloubka'], text: `Pracovní úhel ${fmt(p.mech.uhel, 0)}° je za dorazem vidlic (${fmt(bmax, 1)}°) – prohlubte vidlici nebo zmenšete úhel.`,
        oprava: Hn > o.H ? { zmeny: { 'vidlice.hloubka': Hn }, text: K.textOpravy({ 'vidlice.hloubka': Hn }) } : undefined });
    }
    return H;
  }

  const API = { postav, sestava, presun, kontrolyModelu, BARVY };
  if (uzel) module.exports = API; else window.KARDAN_GEOM = API;
})();
