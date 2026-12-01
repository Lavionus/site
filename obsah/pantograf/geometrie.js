/* Pantograf – stavba dílů přes manifold-3d (bez DOM, běží i v node).
   postav(wasm, p, {kalibrace}) → {dily, tisk, kalibrace, nahled, o, deleni, cas}
     dily  – jedinečné tištěné díly v tiskové poloze (místní souřadnice), d.kusu = počet kusů, d.druh = co to je;
     tisk  – seznam kusů k tisku (díly rozepsané po kusech) pro G3D.tiskoveRozlozeni;
     nahled – jen pro náhled (tužka, šrouby, papíry).
   sestava(model, p, X, smer) → díly s maticí `mat` (místní → svět) pro náhled sestavy v poloze X (PANTO.poloha);
     d.nahled = kupovaný díl (kovově), d.jenNahled = tužka a papíry – do exportu nejdou.
   Tiskové polohy: ramena naplocho (popisky nahoře), čepy naležato se seříznutými boky (bez podpor), nožky plochou dolů,
   hrot, dutý čep, držák a ukazovátko nastojato (kužel nahoru), kotva podstavou dolů, sponka a kalibrační destička naplocho. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.PANTO;
  const PI = uzel ? require('./pismo.js') : window.PANTO_PISMO;
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = K.fmt;
  /** Barvy dílů – záměrně mimo žlutou (strop/most) a červenou (převis) z legendy tiskové polohy (G3D.BARVY_TRID). */
  const BARVY = { 1: '#4F86D9', 2: '#D07AA8', 3: '#5DAA6B', 4: '#B565C9', kotva: '#7A8794', cep: '#8FA7C4', nozka: '#9AA0A6', hrot: '#6C5FD3', tuha: '#2E8FB8',
    drzak: '#3FA7A3', ukaz: '#5F7FA8', sponka: '#7FB08A', kal: '#8E7CC3', pero: '#2D6CDF', papir: '#EDEDE6', sroub: '#9AA0A6' };
  /** Barvy dílů podle materiálu výroby (bez tiskárny). */
  const BARVY_MAT = { preklizka: '#D9B98C', lista: '#C99B68', hlinik: '#B8C0C8', ocel: '#7F8791' };
  const NAZEV_RAMENE = { 1: 'Rameno 1 – kotevní (V–A–O)', 2: 'Rameno 2 – tužkové (V–B–P)', 3: 'Rameno 3 – krátké (A–C)', 4: 'Rameno 4 – krátké (B–C)' };

  /** Odvozené výšky hrotu (svět, z nahoru) – sdílí stavba i sestava. */
  function vysky(o, p) {
    const zg1 = o.h - 1.5, ct = 1.6, zg0 = zg1 - 0.6 - (ct + 0.3) - 0.6;
    const prodl = p.hrot.prodlouzeni;
    const Lc = (o.rC - 0.4) / Math.tan(30 * Math.PI / 180);
    return { zg1, zg0, ct, prodl, Lc, zClip: zg1 - 0.6 - (ct + 0.3) + 0.15, kuzelOk: -prodl + Lc < zg0 - 0.3 };
  }
  /** Držák tužky (tisková poloha jazýčky dolů): z' kolmo podložky. */
  function drzakRozmery(o, p) {
    const Hu = p.drzak.delka, zb = Hu + (o.Rcol - o.Rs), konec = zb + (o.Ztop - 3);
    return { Hu, zb, konec, rbump: Math.max(0.6, (p.drzak.min - 0.3) / 2), Rbore: o.Db / 2 };
  }

  function postav(w, p, volby = {}) {
    const t0 = Date.now(), o = K.odvozene(p);
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const k = x => { smaz.push(x); return x; };
    const seg = (r, min = 24) => Math.max(min, Math.min(128, Math.ceil(2 * Math.PI * r / 0.6 / 4) * 4));
    try {
      /* ---------- základní tvary ---------- */
      const kruh2 = (r, cx = 0, cy = 0, n, opsany) => { n = n || seg(r); return k(k(CS.circle(opsany ? r / Math.cos(Math.PI / n) : r, n)).translate([cx, cy])); };
      const obd2 = (x0, x1, y0, y1) => k(k(CS.square([x1 - x0, y1 - y0])).translate([x0, y0]));
      const poly2 = b => {
        let a = 0; for (let i = 0; i < b.length; i++) { const [x1, y1] = b[i], [x2, y2] = b[(i + 1) % b.length]; a += x1 * y2 - x2 * y1; }
        return k(new CS([a < 0 ? b.slice().reverse() : b]));
      };
      const vysun = (cs, z0, z1) => k(k(cs.extrude(z1 - z0)).translate([0, 0, z0]));
      const valec = (r, z0, z1, n, r2) => k(k(M.cylinder(z1 - z0, r, r2 === undefined ? r : r2, n || seg(r))).translate([0, 0, z0]));
      const kvadr = (x0, x1, y0, y1, z0, z1) => k(k(M.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
      /** Rotační těleso z profilu [[r, z]…] (osa z). */
      const rotacni = (prof, n) => k(k(poly2(prof.map(([r, z]) => [Math.max(0, r), z]))).revolve(n || seg(Math.max(...prof.map(q => q[0])), 48)));
      const spoj = a => k(M.union(a.filter(Boolean)));
      /** Rytý text (2D) – tahy jako obálky dvou kroužků. */
      function text2(s, vyska, sw, x0, y0, stred) {
        const t = PI.text(s, vyska), casti = [];
        const dx = stred ? -t.sirka / 2 : 0;
        for (const l of t.cary) {
          if (l.length === 1) { casti.push(kruh2(sw / 2, x0 + dx + l[0][0], y0 + l[0][1], 12)); continue; }
          for (let i = 1; i < l.length; i++) casti.push(k(CS.hull([kruh2(sw / 2, x0 + dx + l[i - 1][0], y0 + l[i - 1][1], 12), kruh2(sw / 2, x0 + dx + l[i][0], y0 + l[i][1], 12)])));
        }
        return casti.length ? k(CS.union(casti)) : null;
      }
      /** Manifold → síť. */
      function sit(m0, jmeno, nazev, barva, druh, kusu = 1) {
        const m = k(m0.simplify(1e-4));
        const st = m.status();
        if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
        if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
        const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties, tv = mesh.triVerts;
        const poz = new Float32Array(vp.length / np * 3);
        for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
        return { jmeno, nazev, poz, idx: new Uint32Array(tv), objem: m.volume(), teles: m.decompose().map(k).length, barva, druh, kusu, otocit: false };
      }

      /* ---------- výroba bez tiskárny (překližka, lišta, hliník, ocel) ---------- */
      if (o.vyr) return postavVyroba();
      function postavVyroba() {
        const S = o.S, pz = S.podlozka, mb = BARVY_MAT[p.vyroba.material] || '#C99B68';
        const zaobleny2 = (x0, x1, y0, y1, rr) => {
          rr = Math.max(0, Math.min(rr, (x1 - x0) / 2 - 0.01, (y1 - y0) / 2 - 0.01));
          if (rr < 0.05) return obd2(x0, x1, y0, y1);
          return k(CS.hull([kruh2(rr, x0 + rr, y0 + rr), kruh2(rr, x1 - rr, y0 + rr), kruh2(rr, x1 - rr, y1 - rr), kruh2(rr, x0 + rr, y1 - rr)]));
        };
        const dily = [];
        for (const j of [1, 2, 3, 4]) {
          const ot = o.otvory[j], [x0, x1] = o.konec[j];
          const pl = k(zaobleny2(x0, x1, -o.w / 2, o.w / 2, o.roh).subtract(k(CS.union(ot.map(q => kruh2(q.d / 2, q.x, 0, undefined, true))))));
          dily.push(sit(vysun(pl, 0, o.t), `r${j}`, NAZEV_RAMENE[j], mb, 'rameno'));
        }
        // kotevní destička: otvor se zahloubením zespodu (zápustný šroub), svěrka na druhém konci
        const A = o.destA, Ld = o.destL;
        let des = vysun(zaobleny2(-A / 2, Ld - A / 2, -A / 2, A / 2, Math.min(o.roh, 5)), 0, o.tb);
        des = k(des.subtract(spoj([valec(o.dO / 2, -1, o.tb + 1, 32), valec(S.d, -0.01, Math.min(S.d / 2, o.tb - 0.6), 32, S.d / 2 + 0.01)])));
        dily.push(sit(des, 'kotva', 'Kotevní destička (O)', mb, 'kotva'));
        // špalík držáku tužky: svislý otvor pro tužku, z boku otvor pro tlačný šroub M4
        const a = o.spalik.a, hs = o.spalik.h, db = o.mat.kov ? 3.3 : 4.5;
        let sp = kvadr(-a / 2, a / 2, -a / 2, a / 2, 0, hs);
        sp = k(sp.subtract(spoj([valec(o.dP / 2, -1, hs + 1), k(k(valec(db / 2, 0, a / 2 + 1, 24)).rotate([-90, 0, 0])).translate([0, 0, hs / 2])])));
        dily.push(sit(sp, 'spalik', 'Špalík držáku tužky (P)', mb, 'spalik'));
        // jen náhled: šrouby, matice, trubičky, tužka, papíry
        const n6 = x => valec(x, 0, 1, 6);
        const hex = (r6, z0, z1) => k(k(M.cylinder(z1 - z0, r6, r6, 6)).translate([0, 0, z0]));
        const hlavaZ = o.Ztop + pz, zMat = o.h - pz;
        const sroubK = spoj([valec(S.d / 2, zMat - S.pojistna - 1.5, hlavaZ, 16), valec(S.hlava.D / 2, hlavaZ, hlavaZ + S.hlava.k, 24), valec(S.podlozkaD / 2, o.Ztop, hlavaZ, 24),
          valec(S.podlozkaD / 2, zMat, o.h, 24), hex(S.s / Math.sqrt(3), zMat - S.pojistna, zMat)]);
        const zKl = zMat - S.klobouk.h;   // = 0 pro nožky z kloboučkových matic
        const sroubN = spoj([valec(S.d / 2, zMat - S.klobouk.zavit + 0.5, hlavaZ, 16), valec(S.hlava.D / 2, hlavaZ, hlavaZ + S.hlava.k, 24), valec(S.podlozkaD / 2, o.Ztop, hlavaZ, 24),
          valec(S.podlozkaD / 2, zMat, o.h, 24), hex(S.s / Math.sqrt(3), zMat - 0.55 * S.klobouk.h, zMat), valec(S.s / Math.sqrt(3) * 0.3, zKl, zMat - 0.55 * S.klobouk.h + 0.01, 16, S.s / Math.sqrt(3))]);
        const zO = o.Z0 + o.t;
        const sroubO = spoj([valec(S.d / 2, 0.01, zO + pz + S.pojistna + 1.5, 16), valec(S.trubka.D / 2, o.tb, o.h, 24), valec(S.podlozkaD / 2, zO, zO + pz, 24), hex(S.s / Math.sqrt(3), zO + pz, zO + pz + S.pojistna)]);
        void n6;
        const nahled = {
          sroubK: sit(sroubK, 'sroubK', `Šroub ${p.klouby.sroub} s pojistnou maticí (náhled)`, BARVY.sroub, 'nahled'),
          sroubN: sit(sroubN, 'sroubN', `Šroub ${p.klouby.sroub} s kloboučkovou maticí (náhled)`, BARVY.sroub, 'nahled'),
          sroubO: sit(sroubO, 'sroubO', `Šroub kotvy ${p.klouby.sroub} (náhled)`, BARVY.sroub, 'nahled'),
          pero: sit(spoj([valec(o.dP / 2 - 0.25, 3, o.Ztop + hs + 45), valec(o.dP / 2 - 0.25, 0.4, 3.01, 24, 0.6)]), 'pero', 'Tužka (náhled)', BARVY.pero, 'nahled'),
        };
        if (p.vyroba.nozka === 'kluzak') nahled.kluzak = sit(valec(o.Rf, 0, Math.max(1, o.h - 0.01), 32), 'kluzak', 'Kluzák (náhled)', BARVY.nozka, 'nahled');
        const kS = p.sestaveni.pomer, rz = o.rozsahy.find(x => Math.abs(x.k - kS) < 1e-9);
        if (rz && rz.ok) {
          const u = K.umisteni(o.list[0], o.list[1], rz.r0, rz.r1);
          nahled.papirP = sit(kvadr(u.x0, u.x0 + u.rad, -u.tan / 2, u.tan / 2, -0.3, 0), 'papirP', 'List u tužky (náhled)', BARVY.papir, 'nahled');
          nahled.papirC = sit(kvadr(u.x0 / kS, (u.x0 + u.rad) / kS, -u.tan / 2 / kS, u.tan / 2 / kS, -0.3, 0), 'papirC', 'List u hrotu (náhled)', BARVY.papir, 'nahled');
        }
        return { dily, tisk: dily.slice(), kalibrace: [], nahled, o, deleni: K.deleni(p, o), popisky: {}, vysky: null, drzak: null, Dp: o.dP, cas: Date.now() - t0 };
      }

      /* ---------- ramena ---------- */
      const sw = 0.7, th = K.popiskaVyska(o), popisky = p.tisk.popisky && th >= 2.4, hl = p.tisk.hloubka;
      const ry = K.rybina(o.w), vs = p.tisk.vuleSpoje, del = K.deleni(p, o);
      const rMax = Math.max(o.dh, o.dC) / 2;
      /** Popisky ramene: [{text, x, strana(+1/−1/0)}] – střídání stran, když by se popisky sousedních otvorů překryly. */
      function popiskyRamene(j) {
        const out = [], konec = { 1: -Infinity, '-1': -Infinity };
        for (const q of o.otvory[j]) {
          const txt = q.k ? fmt(q.k, 2) : q.typ;
          const sir = PI.text(txt, th).sirka + sw;
          if (q.typ === 'P') { out.push({ txt, x: q.x - o.dP / 2 - 1.6 - sir / 2, strana: 0, sir }); continue; }
          let s = 1;
          if (q.x - sir / 2 < konec[1] + 0.8) s = -1;
          if (s === -1 && q.x - sir / 2 < konec[-1] + 0.8) s = 1;
          konec[s] = q.x + sir / 2;
          out.push({ txt, x: q.x, strana: s, sir });
        }
        return out;
      }
      const ramena = {}, popiskyR = {};
      for (const j of [1, 2, 3, 4]) {
        const ot = o.otvory[j], x0 = ot[0].x, x1 = ot[ot.length - 1].x;
        const obrys = j === 2 ? k(CS.hull([kruh2(o.w / 2, x0, 0), kruh2(o.Rpe, x1, 0)])) : k(CS.hull([kruh2(o.w / 2, x0, 0), kruh2(o.w / 2, x1, 0)]));
        const diry = k(CS.union(ot.map(q => kruh2(q.d / 2, q.x, 0, undefined, true))));
        const plocha = k(obrys.subtract(diry));
        // rytí
        let ryti = null;
        popiskyR[j] = popisky ? popiskyRamene(j) : [];
        if (popisky) {
          const c = popiskyR[j].map(l => (l.strana === 0 ? text2(l.txt, th, sw, l.x, -th / 2, true)
            : text2(l.txt, th, sw, l.x, l.strana > 0 ? rMax + 0.8 + sw / 2 : -(rMax + 0.8 + sw / 2) - th, true))).filter(Boolean);
          if (c.length) ryti = vysun(k(CS.union(c)), o.t - hl, o.t + 1);
        }
        // díly podle řezů (rybina)
        const rezy = del[j].rezy, hr = [o.konec[j][0] - 5].concat(rezy).concat([o.konec[j][1] + 5]);
        const kusy = [];
        for (let i = 0; i < hr.length - 1; i++) {
          let reg = obd2(hr[i], hr[i + 1], -o.Rpe - 5, o.Rpe + 5);
          if (i < rezy.length) { const xc = hr[i + 1]; reg = k(reg.add(poly2([[xc - 0.01, -ry.a / 2], [xc + ry.ld, -ry.b / 2], [xc + ry.ld, ry.b / 2], [xc - 0.01, ry.a / 2]]))); }
          if (i > 0) { const xc = hr[i]; reg = k(reg.subtract(poly2([[xc - 1, -ry.a / 2 - vs - 0.2], [xc, -ry.a / 2 - vs], [xc + ry.ld + vs, -ry.b / 2 - vs], [xc + ry.ld + vs, ry.b / 2 + vs], [xc, ry.a / 2 + vs], [xc - 1, ry.a / 2 + vs + 0.2]]))); }
          let tel = vysun(k(plocha.intersect(reg)), 0, o.t);
          if (ryti) tel = k(tel.subtract(ryti));
          const n = hr.length - 1;
          kusy.push(sit(tel, `r${j}${n > 1 ? '_' + (i + 1) : ''}`, NAZEV_RAMENE[j] + (n > 1 ? `, díl ${i + 1}/${n}` : ''), BARVY[j], 'rameno'));
        }
        ramena[j] = kusy;
      }

      /* ---------- zacvakávací čep (naležato, boky seříznuté) ---------- */
      const c = o.cep;
      function cep(Ls, jmeno, nazev, kusu) {
        const n = seg(c.Rh, 48), nr = seg(c.r, 48);
        let t = spoj([valec(c.Rh, -c.hh, 0.01, n), valec(c.r, 0, Ls + 0.01, nr), valec(c.r + c.lip, Ls, Ls + c.lb, nr, c.r + c.lip - c.lb)]);
        t = k(t.subtract(kvadr(-c.r - 2, c.r + 2, -c.ws / 2, c.ws / 2, Ls + c.lb - c.ls, Ls + c.lb + 1)));
        t = k(t.intersect(kvadr(-c.c, c.c, -c.Rh - 2, c.Rh + 2, -c.hh - 1, Ls + c.lb + 1)));
        t = k(k(t.rotate([0, 90, 0])).translate([0, 0, c.c]));
        return sit(t, jmeno, nazev, BARVY.cep, 'cep', kusu);
      }
      /* ---------- nožka (plochou dolů, v použití obráceně) ---------- */
      function nozka(kusu) {
        const ch = Math.min(2, o.h / 3), e = c.ledge;
        if (o.zac) {
          const rcav = c.r + c.lip + 0.6;
          const t = rotacni([[o.dh / 2, 0], [o.Rf, 0], [o.Rf, o.h - ch], [o.Rf - ch, o.h], [rcav, o.h], [rcav, e], [o.dh / 2, e]]);
          return sit(t, 'nozka', 'Kluzná nožka', BARVY.nozka, 'nozka', kusu);
        }
        const S = o.S, hex = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, R = (S.s + 0.3) / Math.sqrt(3); hex.push([R * Math.cos(a), R * Math.sin(a)]); }
        let t = rotacni([[0, 0], [o.Rf, 0], [o.Rf, o.h - ch], [o.Rf - ch, o.h], [0, o.h]]);
        t = k(t.subtract(spoj([valec((S.d + 0.3) / 2, -1, o.h + 1), vysun(poly2(hex), e, o.h + 1)])));
        return sit(t, 'nozka', `Kluzná nožka s maticí ${p.klouby.sroub}`, BARVY.nozka, 'nozka', kusu);
      }
      /* ---------- hrot a dutý čep pro tuhu (nastojato, knoflík na podložce) ---------- */
      const vy = vysky(o, p);
      const zp = zw => o.Ztop + o.hk - zw;   // svět → tisková poloha
      function profilHrotu(dutyR) {
        const rC = o.rC, Rk = o.Rk, top = o.Ztop + o.hk, b = [];
        const r0 = dutyR || 0;
        b.push([r0, top], [Rk - 1, top], [Rk, top - 1]);
        if (dutyR) b.push([Rk, top - o.hk / 2 + 0.8], [Rk - 0.8, top - o.hk / 2], [Rk, top - o.hk / 2 - 0.8]);
        b.push([Rk, o.Ztop], [rC, o.Ztop], [rC, vy.zg1], [rC - 0.6, vy.zg1 - 0.6], [rC - 0.6, vy.zg0 + 0.6], [rC, vy.zg0]);
        if (dutyR) {
          const rt = dutyR + 0.8, zt = 1.5, Lc = Math.min((rC - rt) / Math.tan(30 * Math.PI / 180), vy.zg0 - zt - 0.3);
          b.push([rC, zt + Lc], [rt, zt], [r0, zt]);
        } else {
          const Lc = Math.min(vy.Lc, vy.zg0 + vy.prodl - 0.3);
          b.push([rC, -vy.prodl + Lc], [0.4, -vy.prodl], [0, -vy.prodl]);
        }
        return b.map(([r, z]) => [r, zp(z)]);
      }
      function hrot() { return sit(rotacni(profilHrotu(0)), 'hrot', 'Vodicí hrot (do C)', BARVY.hrot, 'hrot', 1); }
      function tuha() {
        const rt = (p.tuha.prumer + 0.3) / 2;
        let t = rotacni(profilHrotu(rt));
        const Lx = o.Rk + 2, hs = o.hk - 2;
        t = k(t.subtract(spoj([kvadr(-Lx, Lx, -0.6, 0.6, -1, hs), kvadr(-0.6, 0.6, -Lx, Lx, -1, hs)])));
        return sit(t, 'tuha', `Dutý čep na tuhu Ø ${fmt(p.tuha.prumer, 2)} (do C)`, BARVY.tuha, 'tuha', 1);
      }
      function sponka() {
        const Ri = o.rC - 0.6 + 0.05, Ro = o.rC + 2.5;
        const prs = k(k(kruh2(Ro).subtract(kruh2(Ri))).subtract(obd2(0, Ro + 1, -Ri * 0.85, Ri * 0.85)));
        return sit(vysun(prs, 0, vy.ct), 'sponka', 'Pojistná sponka hrotu', BARVY.sponka, 'sponka', 1);
      }
      /* ---------- držák tužky (jazýčky na podložce) a ukazovátko ---------- */
      const dr = drzakRozmery(o, p);
      function drzak() {
        const { Hu, zb, konec, rbump, Rbore } = dr, Rs = o.Rs;
        let t = rotacni([[rbump, 0], [Rs, 0], [Rs, 2], [Rs - 0.8, 2.8], [Rs, 3.6], [Rs, Hu], [o.Rcol, zb], [Rs, zb], [Rs, konec], [Rbore, konec], [Rbore, 2 + (Rbore - rbump)], [rbump, 2]]);
        const sl = [];
        for (let i = 0; i < 3; i++) sl.push(k(kvadr(0, Rs + 2, -0.6, 0.6, -1, Hu - 2).rotate([0, 0, 90 + i * 120])));
        t = k(t.subtract(spoj(sl)));
        return sit(t, 'drzak', `Držák tužky Ø ${fmt(p.drzak.min, 1)}–${fmt(p.drzak.max, 1)} (do P)`, BARVY.drzak, 'drzak', 1);
      }
      const Dp = (p.drzak.min + p.drzak.max) / 2;
      function ukazovatko() {
        const R = Dp / 2, Ltot = vy.prodl + o.Ztop + dr.zb + 20, Lc = (R - 0.4) / Math.tan(30 * Math.PI / 180);
        return sit(rotacni([[0, 0], [R - 1, 0], [R, 1], [R, Ltot - Lc], [0.4, Ltot], [0, Ltot]]), 'ukazovatko', `Ukazovátko Ø ${fmt(Dp, 1)} do držáku (zmenšení)`, BARVY.ukaz, 'ukaz', 1);
      }
      /* ---------- kotva ---------- */
      function kotva() {
        const Rb = o.Rb, tb = o.tb, Rp = o.Rp, rO = p.kotva.cep / 2, h = o.h, t = o.t, f = Math.min(2, h - tb - 0.5);
        const vrch = [[Rp, h], [rO, h], [rO, h + t - 0.9], [rO - 0.6, h + t - 0.3], [0, h + t - 0.3]];
        const prof = p.kotva.typ === 'zavazi'
          ? [[0, 0], [Rb, 0], [Rb, tb], [Rb - 2.4, tb], [Rb - 2.4, 1.6], [Rp + 2, 1.6], [Rp, 3.6]].concat(vrch)
          : [[0, 0], [Rb, 0], [Rb, tb - 0.6], [Rb - 0.6, tb], [Rp + f, tb], [Rp, tb + f]].concat(vrch);
        let tel = rotacni(prof, seg(Rb, 64));
        const od = [];
        if (p.kotva.typ === 'sroub') {
          const rr = Math.max(Rp + 6, Rb - 8);
          for (let i = 0; i < 3; i++) {
            const a = (90 + i * 120) * Math.PI / 180, x = rr * Math.cos(a), y = rr * Math.sin(a);
            od.push(k(valec(2.2, -1, tb + 1).translate([x, y, 0])), k(valec(2.2, tb - 2.1, tb + 0.01, 32, 4.3).translate([x, y, 0])));
          }
        } else if (p.kotva.typ === 'pripinacky') {
          for (let i = 0; i < 4; i++) { const a = (45 + i * 90) * Math.PI / 180, rr = Rb - 5; od.push(k(valec(0.8, -1, tb + 1, 12).translate([rr * Math.cos(a), rr * Math.sin(a), 0]))); }
        } else if (p.kotva.typ === 'prisavka') {
          const rr = Math.max(Rp + 9, Rb - 12);
          for (let i = 0; i < 3; i++) {
            const a = (90 + i * 120) * Math.PI / 180, x = rr * Math.cos(a), y = rr * Math.sin(a);
            const kl = k(CS.union([kruh2(5.25, 0, 0), obd2(0, 9, -3.2, 3.2), kruh2(3.2, 9, 0)]));
            od.push(k(vysun(k(kl.rotate(90 + i * 120 + 90)), -1, tb + 1).translate([x, y, 0])));
          }
        }
        if (od.length) tel = k(tel.subtract(spoj(od)));
        return sit(tel, 'kotva', `Kotva – ${K.NAZVY.kotva[p.kotva.typ]}`, BARVY.kotva, 'kotva', 1);
      }

      /* ---------- sada dílů podle režimu ---------- */
      const nozkyKde = p.nozky.kde.split('');
      const nNoz = nozkyKde.length, nCep = 3 - nNoz;
      const dily = [];
      for (const j of [1, 2, 3, 4]) dily.push(...ramena[j]);
      dily.push(kotva());
      if (o.zac) {
        if (nCep) dily.push(cep(c.Ls, 'cep', `Čep kloubu (${['V', 'A', 'B'].filter(x => !nozkyKde.includes(x)).join(', ')})`, nCep));
        dily.push(cep(c.Ls + c.ledge, 'cepN', `Čep s nožkou (${nozkyKde.join(', ')})`, nNoz));
      }
      dily.push(nozka(nNoz));
      if (p.rezim !== 'zmenseni') dily.push(hrot());
      if (p.rezim !== 'zvetseni') dily.push(tuha());
      dily.push(sponka());
      dily.push(drzak());
      if (p.rezim !== 'zvetseni') dily.push(ukazovatko());
      const tisk = [];
      for (const d of dily) for (let i = 0; i < d.kusu; i++) tisk.push(Object.assign({}, d, { nazev: d.kusu > 1 ? `${d.nazev} ${i + 1}/${d.kusu}` : d.nazev }));

      /* ---------- jen náhled ---------- */
      const nahled = {};
      nahled.pero = sit(spoj([valec(Dp / 2, 3, o.Ztop + dr.zb + 45), valec(Dp / 2, 0.4, 3.01, 24, 0.6)]), 'pero', 'Tužka (náhled)', BARVY.pero, 'nahled');
      if (!o.zac) {
        const S = o.S;
        nahled.sroub = sit(spoj([valec(S.d / 2, o.h - S.podlozka - S.pojistna - 0.5, o.Ztop + 0.1, 16), valec(S.d * 0.9, o.Ztop + S.podlozka, o.Ztop + S.podlozka + S.d * 0.55, 6), valec(S.podlozkaD / 2, o.Ztop, o.Ztop + S.podlozka, 24),
          valec(S.podlozkaD / 2, o.h - S.podlozka, o.h, 24), valec(S.s / Math.sqrt(3), o.h - S.podlozka - S.pojistna, o.h - S.podlozka, 6)]), 'sroub', `Šroub ${p.klouby.sroub} (náhled)`, BARVY.sroub, 'nahled');
      }
      // papíry: list na konci ramene a list u hrotu (poměr sestavení)
      const kS = p.sestaveni.pomer, rz = o.rozsahy.find(r => Math.abs(r.k - kS) < 1e-9);
      if (rz && rz.ok) {
        const u = K.umisteni(o.list[0], o.list[1], rz.r0, rz.r1);
        nahled.papirP = sit(kvadr(u.x0, u.x0 + u.rad, -u.tan / 2, u.tan / 2, -0.3, 0), 'papirP', 'List u tužky (náhled)', BARVY.papir, 'nahled');
        nahled.papirC = sit(kvadr(u.x0 / kS, (u.x0 + u.rad) / kS, -u.tan / 2 / kS, u.tan / 2 / kS, -0.3, 0), 'papirC', 'List u hrotu (náhled)', BARVY.papir, 'nahled');
        nahled.umisteni = u;
      }

      /* ---------- kalibrace ---------- */
      const kalibrace = volby.kalibrace ? postavKalibraci() : [];
      function postavKalibraci() {
        const out = [], krok = p.tisk.krok, Tk = 2 * o.t + o.g;
        const rady = [{ d: o.dKloub, nazev: o.zac ? 'čep kloubu' : `šroub ${p.klouby.sroub}` }];
        if (Math.abs(p.hrot.cep - o.dKloub) > 1e-6) rady.push({ d: p.hrot.cep, nazev: 'hrot C' });
        const dmax = Math.max(...rady.map(r => r.d)) + p.klouby.vule + 2 * krok, sp = dmax + 5, vyR = dmax + 7.5;
        const W = 5 * sp + 4, Hd = rady.length * vyR + 2;
        let des = kvadr(0, W, 0, Hd, 0, Tk);
        const od = [], ryt = [];
        rady.forEach((r, ri) => {
          const y0 = 1 + ri * vyR + dmax / 2 + 1;
          for (let i = 0; i < 5; i++) {
            const x = 2 + sp * (i + 0.5), d = r.d + p.klouby.vule + (i - 2) * krok;
            od.push(kruh2(d / 2, x, y0, undefined, true));
            const tx = text2(String(i + 1), 3, 0.7, x, y0 + dmax / 2 + 0.9, true); if (tx) ryt.push(tx);
          }
        });
        des = k(des.subtract(vysun(k(CS.union(od)), -1, Tk + 1)));
        if (ryt.length) des = k(des.subtract(vysun(k(CS.union(ryt)), Tk - 0.6, Tk + 1)));
        out.push(sit(des, 'kal_deska', `Kalibrace vůle otvorů (${fmt(p.klouby.vule - 2 * krok, 2)}…${fmt(p.klouby.vule + 2 * krok, 2)} mm)`, BARVY.kal, 'kal'));
        if (o.zac) out.push(cep(c.Ls, 'kal_cep', 'Zkušební čep ke kalibraci', 1));
        return out;
      }
      return { dily, tisk, kalibrace, nahled, o, deleni: del, popisky: popiskyR, vysky: vy, drzak: dr, Dp, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /* ---------------- sestava ---------------- */
  const M4 = K.matice;
  /** Díly sestavy v poloze X; smer = 'zvetsit' (hrot v C, tužka v P) | 'zmensit' (tuha v C, ukazovátko v P). */
  function sestava(model, p, X, smer) {
    const o = model.o, out = [], c = o.cep, vy = model.vysky, dr = model.drzak;
    const najdi = j => model.dily.find(d => d.jmeno === j);
    const rotZ = (dir, t) => M4([dir[0], dir[1], 0], [-dir[1], dir[0], 0], [0, 0, 1], t);
    const dolu = (q, z) => M4([1, 0, 0], [0, -1, 0], [0, 0, -1], [q[0], q[1], z]);
    const pridej = (d, mat, extra) => { if (d) out.push(Object.assign({}, d, { mat }, extra || {})); };
    const pocatek = { 1: [X.V, X.u, o.Z0], 2: [X.V, X.w, o.Z1], 3: [X.A, X.w, o.Z1], 4: [X.B, X.u, o.Z0] };
    for (const d of model.dily) if (d.druh === 'rameno') { const j = Number(d.jmeno[1]), [q, dir, z] = pocatek[j]; pridej(d, rotZ(dir, [q[0], q[1], z])); }
    pridej(najdi('kotva'), M4([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]));
    if (o.vyr) {
      const N = model.nahled, posun = q => M4([1, 0, 0], [0, 1, 0], [0, 0, 1], [q[0], q[1], 0]), noz = p.nozky.kde.split(''), kl = p.vyroba.nozka === 'matice';
      pridej(najdi('spalik'), rotZ(X.w, [X.P[0], X.P[1], o.Ztop]));
      for (const j of ['V', 'A', 'B']) {
        pridej(kl && noz.includes(j) ? N.sroubN : N.sroubK, posun(X[j]), { nahled: true });
        if (!kl && noz.includes(j) && N.kluzak) { const dir = j === 'B' ? X.u : X.u, s = o.rHang + o.Rf + 1; pridej(N.kluzak, posun([X[j][0] + dir[0] * s, X[j][1] + dir[1] * s]), { nahled: true }); }
      }
      if (X.C) pridej(N.sroubN, posun(X.C), { nahled: true });
      pridej(N.sroubO, posun(X.O), { nahled: true });
      pridej(N.pero, posun(X.P), { jenNahled: true });
      if (N.papirP) { pridej(N.papirP, posun([0, 0]), { jenNahled: true }); pridej(N.papirC, posun([0, 0]), { jenNahled: true }); }
      return out;
    }
    const noz = p.nozky.kde.split('');
    for (const j of ['V', 'A', 'B']) {
      const q = X[j], maN = noz.includes(j);
      if (o.zac) pridej(najdi(maN ? 'cepN' : 'cep'), M4([0, 0, -1], [1, 0, 0], [0, -1, 0], [q[0], q[1] + c.c, o.Ztop]));
      else pridej(model.nahled.sroub, M4([1, 0, 0], [0, 1, 0], [0, 0, 1], [q[0], q[1], 0]), { nahled: true });
      if (maN) pridej(najdi('nozka'), dolu(q, o.h));
    }
    const zmensit = smer === 'zmensit' && p.rezim !== 'zvetseni' || p.rezim === 'zmenseni';
    if (X.C) {
      pridej(najdi(zmensit ? 'tuha' : 'hrot'), dolu(X.C, o.Ztop + o.hk));
      pridej(najdi('sponka'), M4([1, 0, 0], [0, 1, 0], [0, 0, 1], [X.C[0], X.C[1], vy.zClip]));
    }
    pridej(najdi('drzak'), dolu(X.P, o.Ztop + dr.zb));
    if (zmensit) pridej(najdi('ukazovatko'), dolu(X.P, -vy.prodl + (vy.prodl + o.Ztop + dr.zb + 20)));
    else pridej(model.nahled.pero, M4([1, 0, 0], [0, 1, 0], [0, 0, 1], [X.P[0], X.P[1], 0]), { jenNahled: true });
    if (model.nahled.papirP) {
      pridej(model.nahled.papirP, M4([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]), { jenNahled: true });
      pridej(model.nahled.papirC, M4([1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]), { jenNahled: true });
    }
    return out;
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

  /** Kontroly hotového modelu: síť, počet těles, převisy, velikost dílů proti podložce. */
  function kontrolyModelu(p, model) {
    const H = [], KR = uzel ? require('../krabicky/jadro.js') : window.KRAB;
    if (model.o.vyr) {   // bez tiskárny: jen síť (převisy a podložka se netýkají)
      for (const d of model.dily) {
        const c = KR.kontrolaSite(d.poz, d.idx);
        if (!c.uzavrena) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť není uzavřená.` });
        if (d.teles !== 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: díl se rozpadl na ${d.teles} tělesa.` });
      }
      return H;
    }
    const X = Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY), Y = Math.min(p.tisk.podlozkaX, p.tisk.podlozkaY);
    for (const d of model.dily.concat(model.kalibrace)) {
      const c = KR.kontrolaSite(d.poz, d.idx);
      if (!c.uzavrena) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť není uzavřená.` });
      if (d.teles !== 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: díl se rozpadl na ${d.teles} tělesa.` });
      const b = G.obal(d.poz), sx = Math.max(b[3] - b[0], b[4] - b[1]), sy = Math.min(b[3] - b[0], b[4] - b[1]);
      if (sx > X + 1e-6 || sy > Y + 1e-6) H.push({ uroven: 'chyba', pole: ['tisk.podlozkaX', 'tisk.podlozkaY'], text: `${d.nazev} (${fmt(sx, 0)} × ${fmt(sy, 0)} mm) se nevejde na podložku ${fmt(p.tisk.podlozkaX, 0)} × ${fmt(p.tisk.podlozkaY, 0)} mm.` });
      const r = G.rozborTisku(d, p.tisk.uhel);
      if (r.previs > 2) H.push({ uroven: 'varovani', pole: ['tisk.uhel'], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(r.previs, 0)} mm² – potřebuje podpory.` });
    }
    // převisy na každý díl v tiskové poloze (díly tak, jak jdou do exportu)
    let nejvic = 0, kde = '';
    for (const d of model.dily.concat(model.kalibrace)) { const r = G.rozborTisku(d, p.tisk.uhel); if (r.previs > nejvic) { nejvic = r.previs; kde = d.nazev; } }
    if (nejvic <= 2) H.push({ uroven: 'info', pole: [], text: `Převisy: žádný díl nepotřebuje podpory (největší převis ${fmt(nejvic, 1)} mm²${kde ? ` – ${kde}` : ''}).` });
    const mosty = model.dily.filter(d => G.rozborTisku(d, p.tisk.uhel).most > 0.5).map(d => d.nazev.split(' (')[0]);
    if (mosty.length) H.push({ uroven: 'info', pole: [], text: `Krátké mosty (stropy štěrbin a kapes): ${mosty.join(', ')} – tiskárna je přemostí.` });
    return H;
  }

  const API = { postav, sestava, presun, kontrolyModelu, vysky, drzakRozmery, BARVY, BARVY_MAT, NAZEV_RAMENE };
  if (uzel) module.exports = API; else window.PANTO_GEOM = API;
})();
