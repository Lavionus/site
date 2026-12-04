/* Harmonograf a elipsograf – stavba dílů přes manifold-3d (bez DOM, běží i v node).
   postav(wasm, p, {kalibrace}) → {dily, tisk, kalibrace, nahled, cas}
     dily – jedinečné tištěné díly v TISKOVÉ poloze (místní souřadnice, z nahoru = tisk), d.kusu, d.druh;
     tisk – kusy k tisku pro G3D.tiskoveRozlozeni; nahled – jen pro náhled sestavy (dřevo, pero, papír, šrouby).
   sestava(model, p, stav) → díly s maticí `mat` (místní → svět); elipsograf stav.theta, harmonograf v klidu.
   Vodorovné díry jsou kapka se špičkou nahoru (p.diry = 'kapka') nebo kruh; svislé díry a sedla ložisek kruhové.
   Tiskové polohy (vše bez podpor): deska elipsografu drážkami nahoru (rybina 45°), kluzák na široké základně,
   čep límcem dolů, rameno naplocho; ložiskový domek na boku (sedlo svisle), náboj, rámeček, miska a spojky jak stojí,
   příruba stolku a hlava ramene deskou dolů, objímka lištou svisle, držák pera jak stojí (kanál se stříškou 45°). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.HARMO;
  const PI = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = K.fmt;
  /** Barvy dílů – záměrně mimo žlutou (strop/most) a červenou (převis) legendy tiskové polohy (G3D.BARVY_TRID). */
  const BARVY = {
    deska: '#4F86D9', kluzak: '#5DAA6B', cep: '#8FA7C4', rameno: '#B565C9',
    domek: '#3FA7A3', naboj: '#6C5FD3', ram: '#5F7FA8', priruba: '#2E8FB8', miska: '#7A8794', hlava: '#8E7CC3',
    vidlice: '#4F9D8F', objimka: '#9C6FB8', drzak: '#2D6CDF', oko: '#5A8FD0', spojka: '#7FB08A', kal: '#8E7CC3',
    drevo: '#C99B68', preklizka: '#D9B98C', papir: '#EDEDE6', pero: '#2D6CDF', kov: '#9AA0A6', stopa: '#1f5fbf',
  };

  function postav(w, p, volby = {}) {
    const t0 = Date.now();
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const k = x => { smaz.push(x); return x; };
    const seg = (r, min = 24) => Math.max(min, Math.min(128, Math.ceil(2 * Math.PI * r / 0.6 / 4) * 4));
    const kapka = p.diry !== 'kruh';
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
      const valecXY = (r, x, y, z0, z1, n) => k(valec(r, z0, z1, n).translate([x, y, 0]));
      const kvadr = (x0, x1, y0, y1, z0, z1) => k(k(M.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
      const rotacni = (prof, n) => k(k(poly2(prof.map(([r, z]) => [Math.max(0, r), z]))).revolve(n || seg(Math.max(...prof.map(q => q[0])), 48)));
      const spoj = a => k(M.union(a.filter(Boolean)));
      /** Hranol podél osy x z průřezu v rovině (y, z) – cs zadaný v souřadnicích (−z, y). */
      const hranolX = (cs, x0, x1) => k(k(k(cs.extrude(x1 - x0)).rotate([0, 90, 0])).translate([x0, 0, 0]));
      /** Hranol podél osy y z průřezu v rovině (x, z) – cs zadaný v souřadnicích (x, −z). */
      const hranolY = (cs, y0, y1) => k(k(k(cs.extrude(y1 - y0)).rotate([-90, 0, 0])).translate([0, y0, 0]));
      const profilX = pts => poly2(pts.map(([y, z]) => [-z, y]));       // body (y, z) → průřez pro hranolX
      const profilY = pts => poly2(pts.map(([x, z]) => [x, -z]));       // body (x, z) → průřez pro hranolY
      /** Vodorovná díra podél x (kapka se špičkou nahoru, nebo kruh). */
      const diraX = (r, y0, z0, x0, x1) => k(hranolX(profilX(G.obrysDiry(r, seg(r, 24), kapka)), x0, x1).translate([0, y0, z0]));
      /** Vodorovná díra podél y. */
      const diraY = (r, x0, z0, y0, y1) => k(hranolY(profilY(G.obrysDiry(r, seg(r, 24), kapka)), y0, y1).translate([x0, 0, z0]));
      /** Rytý text (2D) – tahy jako obálky dvou kroužků. */
      function text2(s, vyska, sw, x0, y0, stred, rot) {
        const t = PI.text(s, vyska), casti = [];
        const dx = stred ? -t.sirka / 2 : 0, dy = stred === 'v' ? -vyska / 2 : 0;
        for (const l of t.cary) {
          const q = l.map(([x, y]) => [x + dx, y + dy]);
          if (q.length === 1) { casti.push(kruh2(sw / 2, q[0][0], q[0][1], 12)); continue; }
          for (let i = 1; i < q.length; i++) casti.push(k(CS.hull([kruh2(sw / 2, q[i - 1][0], q[i - 1][1], 12), kruh2(sw / 2, q[i][0], q[i][1], 12)])));
        }
        if (!casti.length) return null;
        let u = k(CS.union(casti));
        if (rot) u = k(u.rotate(rot));
        return k(u.translate([x0, y0]));
      }
      /** Manifold → síť (díl v tiskové poloze, spodek na z = 0). */
      function sit(m0, jmeno, nazev, barva, druh, kusu = 1, extra) {
        const m = k(m0.simplify(1e-4));
        const st = m.status();
        if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
        if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
        const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties, tv = mesh.triVerts;
        const poz = new Float32Array(vp.length / np * 3);
        for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
        return Object.assign({ jmeno, nazev, poz, idx: new Uint32Array(tv), objem: m.volume(), teles: m.decompose().map(k).length, barva, druh, kusu, otocit: false }, extra || {});
      }
      const sw = 0.7, hl = p.tisk.hloubka;

      /* ======================= ELIPSOGRAF ======================= */
      const e = p.el, oe = K.rozmeryEl(p);
      /** Průřez drážky (y, z) s dnem v zf – hrdlo w1, rybina 45° o lem, kanál w2. */
      function profilDrazky(w1, w2, zf, h2, lem, top) {
        if (lem < 0.05) return [[-w1 / 2, zf], [w1 / 2, zf], [w1 / 2, top], [-w1 / 2, top]];
        return [[-w2 / 2, zf], [w2 / 2, zf], [w2 / 2, zf + h2], [w1 / 2, zf + h2 + lem], [w1 / 2, top], [-w1 / 2, top], [-w1 / 2, zf + h2 + lem], [-w2 / 2, zf + h2]];
      }
      /** Průřez kluzáku (y, z), spodek z = 0: o vůli v (celkem na šířku) užší, rybina posunutá kolmo o v/2. */
      function profilKluzaku(v, Hs) {
        const c = v / 2, d = c * (Math.SQRT2 - 1), a1 = oe.w1 / 2 - c, a2 = oe.w2 / 2 - c;
        if (oe.lem < 0.05) return [[-a1, 0], [a1, 0], [a1, Hs], [-a1, Hs]];
        return [[-a2, 0], [a2, 0], [a2, oe.h2 - d], [a1, oe.h2 + oe.lem - d], [a1, Hs], [-a1, Hs], [-a1, oe.h2 + oe.lem - d], [-a2, oe.h2 - d]];
      }
      function deskaEl() {
        const R = oe.R, T = oe.T, ch = Math.min(0.8, T / 6);
        let t = rotacni([[0, 0], [R - ch, 0], [R, ch], [R, T - ch], [R - ch, T], [0, T]], seg(R, 96));
        const prof = profilDrazky(oe.w1, oe.w2, T - oe.H, oe.h2, oe.lem, T + 1);
        const od = [hranolX(profilX(prof), -R - 1, R + 1), hranolY(profilY(prof), -R - 1, R + 1)];
        if (e.pripinacky) for (let i = 0; i < 4; i++) { const a = (45 + 90 * i) * Math.PI / 180, r = R - 6; od.push(valecXY(0.8, r * Math.cos(a), r * Math.sin(a), -1, T + 1, 12)); }
        if (p.tisk.popisky) {   // rytá písmena drážek: X u konce drážky v ose x, Y v ose y
          const th = 4, ryt = [text2('X', th, sw, R - 9, oe.w1 / 2 + 3 + th / 2, true, 0), text2('Y', th, sw, oe.w1 / 2 + 3 + 2, R - 9, true, 0)].filter(Boolean);
          if (ryt.length) od.push(vysun(k(CS.union(ryt)), T - hl, T + 1));
        }
        t = k(t.subtract(spoj(od)));
        return sit(t, 'deska', `Deska s drážkami Ø ${fmt(e.deska, 0)}`, BARVY.deska, 'deska', 1);
      }
      function kluzak(Ls, v, jmeno, nazev, kusu) {
        let t = hranolX(profilX(profilKluzaku(v, oe.Hs)), -Ls / 2, Ls / 2);
        // sražené hrany čel (snadný vstup do drážky)
        t = k(t.subtract(valec(oe.dcO / 2, -1, oe.Hs + 1)));
        return sit(t, jmeno, nazev, BARVY.kluzak, 'kluzak', kusu);
      }
      function cep(jmeno, nazev, kusu) {
        const r = oe.dc / 2, Lc = oe.Lcep, ch = Math.min(0.6, r / 3);
        let t = rotacni([[0, 0], [oe.Dk / 2, 0], [oe.Dk / 2, oe.hk], [r, oe.hk], [r, oe.hk + Lc - ch], [r - ch, oe.hk + Lc], [0, oe.hk + Lc]], seg(oe.Dk / 2, 48));
        t = k(t.subtract(valec(oe.S.predvrt / 2, -1, oe.hk + Lc + 1, 24)));
        return sit(t, jmeno, nazev, BARVY.cep, 'cep', kusu);
      }
      function ramenoEl() {
        const tA = oe.tA, wA = oe.wA, Rr = oe.Rr, Hr = oe.Hr, xe = oe.konec - wA / 2;
        let t = vysun(k(CS.hull([kruh2(Rr, 0, 0), kruh2(wA / 2, xe, 0)])), 0, tA);
        t = spoj([t, valec(Rr, 0, Hr, seg(Rr, 48))]);
        const od = [valec(oe.dP / 2, -1, Hr + 1, seg(oe.dP / 2, 48))];
        od.push(diraX(1.3, 0, Hr - 4, -Rr - 1, -oe.dP / 2 + 0.5));      // stavěcí šroub pera M3
        const rd = oe.dOtvor / 2, ryt = [];
        const th = Math.min(3.5, wA / 2 - rd - 1.8);
        if (e.nastaveni === 'otvory') {
          for (const x of oe.poz) od.push(vysun(kruh2(rd, x, 0, undefined, true), -1, tA + 1));
          if (p.tisk.popisky && th >= 2) {
            const kazdy = Math.max(1, Math.ceil(PI.text('888', th).sirka / e.krok + 0.3));
            oe.poz.forEach((x, i) => { if (i % kazdy === 0) { const tx = text2(fmt(x, 0), th, sw, x, rd + 0.9, true); if (tx) ryt.push(tx); } });
          }
        } else {
          od.push(vysun(k(CS.hull([kruh2(rd + 0.05, oe.bStart, 0), kruh2(rd + 0.05, oe.aMax, 0)])), -1, tA + 1));
          if (p.tisk.popisky && th >= 2) {
            const y0 = rd + 0.8;
            for (let x = Math.ceil(oe.bStart / 5) * 5; x <= oe.aMax + 1e-9; x += 5) {
              const dl = x % 10 === 0 ? 2.6 : 1.4;
              ryt.push(obd2(x - 0.25, x + 0.25, y0, y0 + dl));
            }
            for (let x = Math.ceil(oe.bStart / 10) * 10; x <= oe.aMax + 1e-9; x += 10) { const tx = text2(fmt(x, 0), Math.min(th, 3), sw, x, -(rd + 0.9 + Math.min(th, 3)), true); if (tx) ryt.push(tx); }
          }
        }
        if (ryt.length) od.push(vysun(k(CS.union(ryt)), tA - hl, tA + 1));
        t = k(t.subtract(spoj(od)));
        return sit(t, 'rameno', `Rameno s ${e.nastaveni === 'otvory' ? 'řadou otvorů' : 'stupnicí'} a držákem pera`, BARVY.rameno, 'rameno', 1);
      }

      /* ======================= HARMONOGRAF ======================= */
      const h = p.hg, o = K.rozmeryHg(p);
      /** Ložiskový domek 608 na boku: profil (u, v) v rovině xy, osa ložiska = z, sedlo na horní ploše. */
      function domek(kusu) {
        const L = K.LOZISKO, Hd = o.HdD;
        const prof = k(CS.union([obd2(-o.Lf / 2, o.Lf / 2, 0, o.tf), k(CS.hull([obd2(-o.Ru, o.Ru, 0, Hd), kruh2(o.Ru, 0, Hd)]))]));
        let t = vysun(prof, 0, o.Bz);
        const od = [k(valec(o.Dl / 2, o.Bz - L.B, o.Bz + 1, seg(o.Dl / 2, 96)).translate([0, Hd, 0])), k(valec(7.5, -1, o.Bz + 1, 48).translate([0, Hd, 0]))];
        for (const sx of [-1, 1]) od.push(diraY(2.25, sx * (o.Lf / 2 - 6), o.Bz / 2, -1, o.tf + 1));
        t = k(t.subtract(spoj(od)));
        return sit(t, 'domek', `Ložiskový domek ${L.oznaceni}`, BARVY.domek, 'domek', kusu, { Hd });
      }
      /** Náboj kyvadla: svislý otvor pro kulatinu, boční čepy M8 do matic v kapsách, svěrka M5 na uchu. */
      function naboj(kusu) {
        const Lh = o.Lh, Wh = o.Wh, Hh = o.Hh, r = o.dT / 2, M8 = o.M8;
        let t = spoj([kvadr(-Lh / 2, Lh / 2, -Wh / 2, Wh / 2, 0, Hh), kvadr(-10, 10, Wh / 2 - 1, Wh / 2 + 10, 0, Hh)]);
        const od = [valec(r, -1, Hh + 1, seg(r, 64))];
        const xk = r + 2.5, sl = M8.m + 0.6, ns = M8.s + 0.4;
        for (const sx of [-1, 1]) {
          od.push(sx < 0 ? diraX(M8.otvor / 2, 0, Hh / 2, -Lh / 2 - 1, -r - 1.5) : diraX(M8.otvor / 2, 0, Hh / 2, r + 1.5, Lh / 2 + 1));
          const xa = sx < 0 ? -xk - sl : xk;
          od.push(kvadr(xa, xa + sl, -ns / 2, ns / 2, Hh / 2 - (M8.s / Math.sqrt(3)) - 0.3, Hh + 1));   // kapka na matici shora
        }
        od.push(kvadr(-0.9, 0.9, r - 0.5, Wh / 2 + 11, -1, Hh + 1));                                   // štěrbina svěrky
        for (const zf of [0.27, 0.73]) od.push(diraX(o.M5.otvor / 2, Wh / 2 + 4.5, Hh * zf, -11, 11));
        t = k(t.subtract(spoj(od)));
        return sit(t, 'naboj', `Náboj kyvadla (kulatina Ø ${fmt(h.tyc, 0)})`, BARVY.naboj, 'naboj', kusu);
      }
      /** Kardanový rámeček: domky osy X na bočnicích (předvrty), osa Y = šrouby M8 v čelech. */
      function ram(kusu) {
        let t = kvadr(-o.LoX / 2, o.LoX / 2, -o.LoY / 2, o.LoY / 2, 0, o.Tf);
        const od = [kvadr(-o.LiX / 2, o.LiX / 2, -o.LiY / 2, o.LiY / 2, -1, o.Tf + 1)];
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) od.push(valecXY(1.7, sx * o.xDomX, sy * (o.Lf / 2 - 6), o.Tf - 14, o.Tf + 1, 16));
        od.push(diraY(o.M8.otvor / 2, 0, o.Tf / 2, -o.LoY / 2 - 1, -o.LiY / 2 + 1), diraY(o.M8.otvor / 2, 0, o.Tf / 2, o.LiY / 2 - 1, o.LoY / 2 + 1));
        t = k(t.subtract(spoj(od)));
        return sit(t, 'ram', 'Kardanový rámeček', BARVY.ram, 'ram', kusu);
      }
      /** Ucho svěrky na trubce (x ±7, y od r0 ven o 10 mm, z od z0 do z1) se štěrbinou a šroubem M5 podél x. */
      function svorka(rIn, rOut, z0, z1, podepri) {
        const y0 = rOut - 1.5, y1 = rOut + 9, plny = [];
        if (podepri) plny.push(hranolX(profilX([[y0, z0 - (y1 - y0)], [y1, z0], [y1, z1], [y0, z1]]), -7, 7));
        else plny.push(kvadr(-7, 7, y0, y1, z0, z1));
        const od = [kvadr(-0.9, 0.9, rIn - 0.5, y1 + 1, z0 - (podepri ? 2 : 0), z1 + 1), diraX(o.M5.otvor / 2, rOut + 4, (z0 + z1) / 2, -8, 8)];
        return { plny, od };
      }
      function priruba(kusu) {
        const r = o.dT / 2, z0 = o.tFl, z1 = o.tFl + o.hTr, sv = svorka(r, o.Rtr, z0, z1);
        let t = spoj([valec(o.Df / 2, 0, o.tFl, 96), valec(o.Rtr, o.tFl - 0.01, z1, 64)].concat(sv.plny));
        const od = [valec(r, o.tFl, z1 + 1, 64)].concat(sv.od);
        for (let i = 0; i < 4; i++) { const a = (45 + 90 * i) * Math.PI / 180, rr = o.Df / 2 - 8; od.push(valecXY(2.25, rr * Math.cos(a), rr * Math.sin(a), -1, o.tFl + 1, 20)); }
        t = k(t.subtract(spoj(od)));
        return sit(t, 'priruba', 'Příruba stolku (na vrchol tyče 1)', BARVY.priruba, 'priruba', kusu);
      }
      function miska(kusu) {
        const r = o.dT / 2, Rm = o.Rm, Hm = o.Hm, top = Hm + 25;
        let t = rotacni([[r, 0], [Rm - 1, 0], [Rm, 1], [Rm, Hm], [Rm - o.sm, Hm], [Rm - o.sm, o.dnoM], [o.trM, o.dnoM], [o.trM, top], [r, top]], seg(Rm, 128));
        const sv = svorka(r, o.trM, Hm + 2, top, true);
        t = spoj([t].concat(sv.plny));
        t = k(t.subtract(spoj(sv.od)));
        return sit(t, 'miska', `Miska závaží Ø ${fmt(2 * Rm, 0)} (${fmt(o.objemMisky / 1e6, 2)} l)`, BARVY.miska, 'miska', kusu);
      }
      function hlavaRamene(kusu) {
        const r = o.dT / 2, z0 = o.tHl, z1 = o.tHl + o.hTr, sv = svorka(r, o.Rtr, z0, z1), M6 = o.M6;
        let t = spoj([valec(o.Dhl / 2, 0, o.tHl, 96), valec(o.Rtr, o.tHl - 0.01, z1, 64)].concat(sv.plny));
        const hex = []; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, R = (M6.s + 0.4) / Math.sqrt(3); hex.push([R * Math.cos(a), R * Math.sin(a)]); }
        const od = [valec(r, o.tHl, z1 + 1, 64), valec(M6.otvor / 2, -1, o.tHl + 1, 24), vysun(poly2(hex), o.tHl - M6.m - 0.3, o.tHl + 0.01), valecXY(o.M4.predvrt / 2, -22, 0, -1, o.tHl + 1, 16)].concat(sv.od);
        t = k(t.subtract(spoj(od)));
        return sit(t, 'hlava', 'Hlava ramene (na vrchol tyče 2' + (h.sestava === 'tri' ? ' a 3)' : ')'), BARVY.hlava, 'hlava', kusu);
      }
      function vidlice(kusu) {
        const g = o.tab + 0.6, te = 5, xc = o.xKloub, zc = o.zKloub;
        const pr = k(CS.hull([obd2(xc - 10, xc + 10, -18, -6), kruh2(10, xc, -zc)]));   // (x, −z)
        const usi = [hranolY(pr, g / 2, g / 2 + te), hranolY(pr, -g / 2 - te, -g / 2)];
        let t = spoj([valec(o.Dhl / 2, 0, 6, 96)].concat(usi));
        const od = [valec(o.M6.otvor / 2, -1, 7, 24), valecXY(o.M4.otvor / 2, -22, 0, -1, 7, 16), diraY(o.M5.otvor / 2, xc, zc, -g / 2 - te - 1, g / 2 + te + 1)];
        t = k(t.subtract(spoj(od)));
        return sit(t, 'vidlice', 'Vidlice kloubu ramene', BARVY.vidlice, 'vidlice', kusu);
      }
      /** Objímka lišty s uchem kloubu: lišta svisle (z), ucho nahoře, osa kloubu podél x. */
      function objimka(kusu) {
        const bx = o.ls / 2 + o.so, by = o.lv / 2 + o.so, Ls = o.Lobj, zc = Ls + 9;
        const pr = k(CS.hull([obd2(-Ls - 9, -Ls + 0.01, -by, by), kruh2(by, -zc, 0)]));   // (−z, y)
        let t = spoj([kvadr(-bx, bx, -by, by, 0, Ls), hranolX(pr, -o.tab / 2, o.tab / 2)]);
        // kanál zdola, nahoře stříška 45° (kapka) nebo rovný strop (most) – 3 mm pod koncem objímky
        const ky = o.lv / 2 + 0.2, z1 = Ls - 3 - (kapka ? ky : 0);
        const kan = [kvadr(-o.ls / 2 - 0.2, o.ls / 2 + 0.2, -ky, ky, -1, z1)];
        if (kapka) kan.push(hranolX(profilX([[-ky, z1 - 0.01], [ky, z1 - 0.01], [0, z1 + ky]]), -o.ls / 2 - 0.2, o.ls / 2 + 0.2));
        const od = kan.concat([diraX(o.M5.otvor / 2, 0, zc, -o.tab / 2 - 1, o.tab / 2 + 1),
          diraY(1.6, 0, Ls / 2, o.lv / 2 - 1, by + 1)]);
        t = k(t.subtract(spoj(od)));
        return sit(t, 'objimka', `Objímka lišty ${fmt(o.ls, 0)} × ${fmt(o.lv, 0)} s kloubem`, BARVY.objimka, 'objimka', kusu);
      }
      /** Rukáv na lištu podél −x (od x0 do x1), kanál se stříškou 45° (kapka) nebo plochým stropem (kruh). */
      /** Rukáv na lištu: tělo x0…x1, kanál (otevřený na straně x0) do xk; strop kanálu stříška 45° (kapka) nebo rovný (kruh). */
      function rukav(x0, x1, xk) {
        const by = o.ls / 2 + o.so, zt = o.so + o.lv + 0.4, hR = o.hRukav, a = o.ls / 2 + 0.2;
        const plny = kvadr(x0, x1, -by, by, 0, hR);
        const kan = kapka ? [[-a, o.so], [a, o.so], [a, zt], [0, zt + a], [-a, zt]] : [[-a, o.so], [a, o.so], [a, zt], [-a, zt]];
        const od = [hranolX(profilX(kan), x0 - 1, xk)];
        od.push(valecXY(1.6, (x0 + xk) / 2, 0, o.so + o.lv / 2, hR + 1, 16));    // vrut do lišty shora
        return { plny, od };
      }
      function drzakPera(kusu) {
        const Rb = o.Rpero, Hp = o.Hpero, Ls = o.Lobj, ru = rukav(-Rb - Ls, -Rb + 1.5, -Rb - 1);
        let t = spoj([valec(Rb, 0, Hp, 64), ru.plny]);
        const od = [valec(o.dPero / 2, -1, Hp + 1, 64), diraX(1.3, 0, Hp - 5, o.dPero / 2 - 0.5, Rb + 1)].concat(ru.od);
        t = k(t.subtract(spoj(od)));
        return sit(t, 'drzak', `Držák pera Ø ${fmt(h.pero, 1)} na lištu`, BARVY.drzak, 'drzak', kusu);
      }
      function oko(kusu) {
        const Ri = o.Rpero + 0.3, Ro = Ri + 3, hr = Math.min(10, o.Hpero - o.hRukav - 2), Ls = o.Lobj, ru = rukav(-Ro - Ls, -Ro + 1.5, -Ro - 0.5);
        let t = spoj([valec(Ro, 0, hr, 64), ru.plny]);
        t = k(t.subtract(spoj([valec(Ri, -1, Math.max(hr, o.hRukav) + 1, 64)].concat(ru.od))));
        return sit(t, 'oko', 'Oko ramene 3 (na držák pera)', BARVY.oko, 'oko', kusu);
      }
      function spojka(kusu) {
        const a = o.noha, s = 3, Fl = a + 2 * s + 28, tf = 5, Hs = 40;
        let t = spoj([kvadr(-Fl / 2, Fl / 2, -Fl / 2, Fl / 2, 0, tf), kvadr(-a / 2 - s, a / 2 + s, -a / 2 - s, a / 2 + s, tf - 0.01, tf + Hs)]);
        const od = [kvadr(-a / 2 - 0.3, a / 2 + 0.3, -a / 2 - 0.3, a / 2 + 0.3, tf, tf + Hs + 1)];
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) od.push(valecXY(2.25, sx * (Fl / 2 - 7), sy * (Fl / 2 - 7), -1, tf + 1, 20));
        od.push(diraX(2.25, 0, tf + 14, -a / 2 - s - 1, a / 2 + s + 1), diraY(2.25, 0, tf + 30, -a / 2 - s - 1, a / 2 + s + 1));
        t = k(t.subtract(spoj(od)));
        return sit(t, 'spojka', `Spojka nohy ${fmt(a, 0)} × ${fmt(a, 0)} pod desku`, BARVY.spojka, 'spojka', kusu);
      }

      /* ======================= KALIBRACE ======================= */
      function kalibrace() {
        const out = [], krok = p.tisk.krok, T = oe.T, w2 = oe.w2, roz = w2 + 2 * 1 + 6;
        // deska s 5 drážkami (vůle e.vule − 2k … + 2k) a 5 otvory čepu
        const W = 5 * roz + 6, Dg = 24, D = Dg + oe.dc + 14 + 6;
        let t = kvadr(0, W, 0, D, 0, T);
        const od = [], ryt = [];
        for (let i = 0; i < 5; i++) {
          const x = 3 + roz * (i + 0.5), dv = (i - 2) * krok;
          // drážka pro kluzák s nominální vůlí: šířka kluzáku + (vůle + dv)
          const v = e.vule + dv, c = v / 2;
          const w1 = oe.w1 - e.vule + v, ww2 = oe.w2 - e.vule + v;
          void c;
          od.push(k(hranolY(profilY(profilDrazky(w1, ww2, T - oe.H, oe.h2, oe.lem, T + 1)), -1, Dg).translate([x, 0, 0])));
          const d = oe.dc + e.vuleCepu + dv;
          od.push(valecXY(d / 2, x, Dg + 3 + oe.dc / 2 + 1, -1, T + 1, seg(d / 2, 48)));
          const tx = text2(String(i + 1), 3.5, sw, x, D - 3.5, true, 0); if (tx) ryt.push(k(tx.translate([0, -1.75])));
        }
        od.push(vysun(k(CS.union(ryt)), T - 0.6, T + 1));
        t = k(t.subtract(spoj(od)));
        out.push(sit(t, 'kal_deska', `Kalibrace drážky (vůle ${fmt(e.vule - 2 * krok, 2)}…${fmt(e.vule + 2 * krok, 2)}) a čepu (${fmt(e.vuleCepu - 2 * krok, 2)}…${fmt(e.vuleCepu + 2 * krok, 2)})`, BARVY.kal, 'kal'));
        out.push(kluzak(Math.max(oe.w2 + 6, 20), e.vule, 'kal_kluzak', 'Zkušební kluzák', 1));
        out.push(cep('kal_cep', 'Zkušební čep', 1));
        // uložení ložiska 608: tři sedla −0,1 / 0 / +0,1 mm
        const L = K.LOZISKO, rs = L.D / 2 + 5, W8 = 3 * 2 * rs + 4, B = L.B + 1.5;
        let t8 = kvadr(0, W8, 0, 2 * rs + 8, 0, B);
        const o8 = [], r8 = [];
        for (let i = 0; i < 3; i++) {
          const x = 2 + rs * (2 * i + 1), y = rs + 1, d = L.D + p.tisk.uloz608 + (i - 1) * 0.1;
          o8.push(valecXY(d / 2, x, y, B - L.B, B + 1, 96), valecXY(7.5, x, y, -1, B + 1, 48));
          const tx = text2(String(i + 1), 3.5, sw, x, 2 * rs + 4.2, true, 0); if (tx) r8.push(k(tx.translate([0, -1.75])));
        }
        o8.push(vysun(k(CS.union(r8)), B - 0.6, B + 1));
        t8 = k(t8.subtract(spoj(o8)));
        out.push(sit(t8, 'kal_608', `Uložení ložiska 608 (${fmt(p.tisk.uloz608 - 0.1, 2)}…${fmt(p.tisk.uloz608 + 0.1, 2)} mm)`, BARVY.kal, 'kal'));
        return out;
      }

      /* ======================= sada dílů ======================= */
      const dily = [], nahled = {};
      if (p.druh === 'elipsograf') {
        dily.push(deskaEl(), kluzak(oe.Ls, e.vule, 'kluzak', 'Kluzák', 2), cep('cep', 'Čep kluzáku', 2), ramenoEl());
        // náhled: pero, papír, šroub, stopa elipsy
        nahled.pero = sit(spoj([valec(e.pero / 2, 3, 120), valec(e.pero / 2, 0.3, 3.01, 24, 0.5)]), 'pero', 'Pero (náhled)', BARVY.pero, 'nahled');
        nahled.sroub = sit(spoj([valec(oe.S.d / 2, -Math.min(oe.Lcep, 3 * oe.S.d), 0.01, 16), valec(oe.S.d * 0.95, 0, oe.S.d * 0.55, 24)]), 'sroub', 'Šroub (náhled)', BARVY.kov, 'nahled');
        const [Lp, Sp] = K.FORMATY.A4, a = e.a, b = e.b;
        const W = Math.max(Lp, 2 * a + 30), Hh = Math.max(Sp, 2 * b + 30);
        nahled.papir = sit(kvadr(-W / 2, W / 2, -Hh / 2, Hh / 2, -0.3, 0), 'papir', 'Papír (náhled)', BARVY.papir, 'nahled');
        const el = (aa, bb) => { const b0 = []; for (let i = 0; i < 180; i++) { const t = 2 * Math.PI * i / 180; b0.push([aa * Math.cos(t), bb * Math.sin(t)]); } return poly2(b0); };
        nahled.stopa = sit(vysun(k(el(a + 0.35, b + 0.35).subtract(el(a - 0.35, b - 0.35))), 0, 0.05), 'stopa', 'Kresba (náhled)', BARVY.stopa, 'nahled');
      } else if (p.druh === 'harmonograf') {
        const ky = K.kyvadlaSestavy(p), nK = ky.filter(x => x.kard).length, nR = ky.length - 1;
        dily.push(domek(4 * nK + 2 * (ky.length - nK)), naboj(ky.length));
        if (nK) dily.push(ram(nK));
        dily.push(priruba(1), miska(ky.length), hlavaRamene(nR), vidlice(nR), objimka(nR), drzakPera(1));
        if (h.sestava === 'tri') dily.push(oko(1));
        dily.push(spojka(4));
      } else dily.push(...kalibrace());
      const kal = volby.kalibrace && p.druh !== 'kalibrace' ? kalibrace() : [];
      const tisk = [];
      for (const d of dily) for (let i = 0; i < d.kusu; i++) tisk.push(Object.assign({}, d, { nazev: d.kusu > 1 ? `${d.nazev} ${i + 1}/${d.kusu}` : d.nazev }));

      /* ---------- náhled harmonografu: dřevo, pero, papír ---------- */
      if (p.druh === 'harmonograf') {
        const ram0 = K.ramHg(p), V = K.vyskyHg(p);
        let desk = kvadr(ram0.x0, ram0.x1, ram0.y0, ram0.y1, 0, h.deska);
        desk = k(desk.subtract(spoj(ram0.js.map(j => valecXY(ram0.dira(j) / 2, ram0.poz[j][0], ram0.poz[j][1], -1, h.deska + 1, 48)))));
        nahled.deska = sit(desk, 'deska_ramu', 'Deska rámu (dřevo)', BARVY.preklizka, 'nahled');
        nahled.noha = sit(kvadr(-h.noha / 2, h.noha / 2, -h.noha / 2, h.noha / 2, 0, ram0.noha), 'noha', 'Noha (dřevo)', BARVY.drevo, 'nahled');
        for (const j of ram0.js) { const kk = h['k' + j]; nahled['tyc' + j] = sit(valec(h.tyc / 2, -kk.pod, kk.nad, 32), 'tyc' + j, `Tyč kyvadla ${j} (dřevo)`, BARVY.drevo, 'nahled'); }
        nahled.stolek = sit(kvadr(-h.stolek / 2, h.stolek / 2, -h.stolek / 2, h.stolek / 2, 0, h.stolekTl), 'stolek', 'Stolek (překližka)', BARVY.preklizka, 'nahled');
        const [Lp, Sp] = K.FORMATY[p.sim.papir];
        nahled.papir = sit(kvadr(-Lp / 2, Lp / 2, -Sp / 2, Sp / 2, 0, 0.3), 'papir', 'Papír (náhled)', BARVY.papir, 'nahled');
        const dl = K.delkaRamenePera(p);
        nahled.lista = sit(kvadr(0, dl, -o.ls / 2, o.ls / 2, -o.lv / 2, o.lv / 2), 'lista', 'Lišta ramene (dřevo)', BARVY.drevo, 'nahled');
        const delkaPera = Math.max(60, V[2].zBoss + o.Hpero - V.zPapir + 25);
        nahled.pero = sit(spoj([valec(h.pero / 2, 3, delkaPera), valec(h.pero / 2, 0.3, 3.01, 24, 0.5)]), 'pero', 'Pero (náhled)', BARVY.pero, 'nahled');
      }
      return { dily, tisk, kalibrace: kal, nahled, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /* ---------------- sestava ---------------- */
  const M4 = K.matice;
  const posun = (x, y, z) => M4([1, 0, 0], [0, 1, 0], [0, 0, 1], [x, y, z]);
  const dolu = (x, y, z) => M4([1, 0, 0], [0, -1, 0], [0, 0, -1], [x, y, z]);     // díl obrácený (tisk deskou dolů)
  const rotZ = (u, t) => M4([u[0], u[1], 0], [-u[1], u[0], 0], [0, 0, 1], t);
  /** Domek s osou A (jednotkový vektor ve vodorovné rovině), vnitřní čelo v bodě q (z = podklad). */
  const domekMat = (A, q) => { const Y = [0, 0, 1], X = [Y[1] * A[2] - Y[2] * A[1], Y[2] * A[0] - Y[0] * A[2], Y[0] * A[1] - Y[1] * A[0]]; return M4(X, Y, A, q); };

  function sestava(model, p, stav = {}) {
    const out = [], najdi = j => model.dily.find(d => d.jmeno === j);
    const pridej = (d, mat, extra) => { if (d) out.push(Object.assign({}, d, { mat }, extra || {})); };
    const N = model.nahled;
    if (p.druh === 'elipsograf') {
      const oe = K.rozmeryEl(p), a = p.el.a, b = p.el.b, X = K.polohaEl(a, b, stav.theta || 0);
      pridej(najdi('deska'), posun(0, 0, 0));
      const zf = oe.T - oe.H;
      pridej(najdi('kluzak'), posun(X.X[0], 0, zf));
      pridej(najdi('kluzak'), rotZ([0, 1], [0, X.Y[1], zf]));
      for (const q of [X.X, X.Y]) { pridej(najdi('cep'), dolu(q[0], q[1], oe.zR)); pridej(N.sroub, posun(q[0], q[1], oe.zR + oe.tA), { nahled: true }); }
      pridej(najdi('rameno'), rotZ(X.u, [X.P[0], X.P[1], oe.zR]));
      pridej(N.pero, posun(X.P[0], X.P[1], 0), { jenNahled: true });
      pridej(N.papir, posun(0, 0, 0), { jenNahled: true });
      pridej(N.stopa, posun(0, 0, 0), { jenNahled: true });
      return out;
    }
    if (p.druh !== 'harmonograf') return out;
    const h = p.hg, o = K.rozmeryHg(p), ram = K.ramHg(p), V = K.vyskyHg(p), Zb = V.Zb;
    // rám: deska a nohy se spojkami
    pridej(N.deska, posun(0, 0, Zb - h.deska), { jenNahled: true });
    for (const [x, y] of ram.rohy) { pridej(N.noha, posun(x, y, 0), { jenNahled: true }); pridej(najdi('spojka'), dolu(x, y, Zb - h.deska)); }
    const P1 = ram.poz[1];
    for (const j of ram.js) {
      const k = h['k' + j], [px, py] = ram.poz[j], Z = V[j].Z, kard = k.zaves === 'kardan';
      const osaX = !kard && j === 3, A = osaX ? [1, 0, 0] : [0, 1, 0];      // osa závěsu „osa“: kyvadlo 3 kývá v y (osa x), ostatní v x (osa y)
      if (kard) {
        const zr = Zb + o.zRamB;
        for (const s of [-1, 1]) pridej(najdi('domek'), domekMat([0, s, 0], [px, py + s * (o.LoY / 2 + 2), Zb]));
        pridej(najdi('ram'), posun(px, py, zr));
        for (const s of [-1, 1]) pridej(najdi('domek'), domekMat([s, 0, 0], [px + s * o.LiX / 2, py, zr + o.Tf]));
        pridej(najdi('naboj'), posun(px, py, Z - o.Hh / 2));
      } else {
        for (const s of [-1, 1]) pridej(najdi('domek'), domekMat(A.map(c => c * s), [px + s * A[0] * (o.Lh / 2 + 2), py + s * A[1] * (o.Lh / 2 + 2), Zb]));
        pridej(najdi('naboj'), osaX ? posun(px, py, Z - o.Hh / 2) : rotZ([0, 1], [px, py, Z - o.Hh / 2]));
      }
      pridej(N['tyc' + j], posun(px, py, Z), { jenNahled: true });
      pridej(najdi('miska'), posun(px, py, Z - k.s - o.Hm / 2));
      const top = V[j].top;
      if (j === 1) {
        pridej(najdi('priruba'), dolu(px, py, top + o.tFl));
        pridej(N.stolek, posun(px, py, top + o.tFl), { jenNahled: true });
        pridej(N.papir, posun(px, py, V.zPapir), { jenNahled: true });
        continue;
      }
      // rameno: hlava, vidlice natočená ke stolku, objímka, lišta, držák pera (oko u ramene 3)
      const d = [P1[0] - px, P1[1] - py], l = Math.hypot(d[0], d[1]), u = [d[0] / l, d[1] / l];
      pridej(najdi('hlava'), dolu(px, py, top + o.tHl));
      pridej(najdi('vidlice'), rotZ(u, [px, py, top + o.tHl]));
      const H = [px + u[0] * o.xKloub, py + u[1] * o.xKloub, V[j].zH];
      pridej(najdi('objimka'), M4([u[1], -u[0], 0], [0, 0, 1], [-u[0], -u[1], 0], [H[0] + u[0] * (o.Lobj + 9), H[1] + u[1] * (o.Lobj + 9), H[2]]));
      pridej(N.lista, rotZ(u, [H[0] + u[0] * 10, H[1] + u[1] * 10, H[2]]), { jenNahled: true });
      if (j === 2) {
        pridej(najdi('drzak'), rotZ(u, [P1[0], P1[1], V[j].zBoss]));
        pridej(N.pero, posun(P1[0], P1[1], V.zPapir), { jenNahled: true });
      } else pridej(najdi('oko'), rotZ(u, [P1[0], P1[1], V[j].zBoss]));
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

  /** Kontroly hotového modelu: síť, počet těles, velikost proti podložce, převisy v tiskové poloze. */
  function kontrolyModelu(p, model) {
    const H = [], KR = uzel ? require('../krabicky/jadro.js') : window.KRAB;
    const X = Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY), Y = Math.min(p.tisk.podlozkaX, p.tisk.podlozkaY);
    let nejvic = 0, kde = '';
    const mosty = [];
    for (const d of model.dily.concat(model.kalibrace)) {
      const c = KR.kontrolaSite(d.poz, d.idx);
      if (!c.uzavrena) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť není uzavřená.` });
      if (d.teles !== 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: díl se rozpadl na ${d.teles} tělesa.` });
      const b = G.obal(d.poz), sx = Math.max(b[3] - b[0], b[4] - b[1]), sy = Math.min(b[3] - b[0], b[4] - b[1]);
      const diag = Math.hypot(sx, sy) <= Math.hypot(X, Y) - 6 && sy <= Y * 0.6;
      if ((sx > X + 1e-6 || sy > Y + 1e-6) && !diag) H.push({ uroven: 'chyba', pole: ['tisk.podlozkaX', 'tisk.podlozkaY'], text: `${d.nazev} (${fmt(sx, 0)} × ${fmt(sy, 0)} mm) se nevejde na podložku ${fmt(p.tisk.podlozkaX, 0)} × ${fmt(p.tisk.podlozkaY, 0)} mm.` });
      const r = G.rozborTisku(d, p.tisk.uhel);
      if (r.previs > 2) H.push({ uroven: 'varovani', pole: ['tisk.uhel', 'diry'], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(r.previs, 0)} mm² – potřebuje podpory${p.diry === 'kruh' ? ' (díry jsou kruhové – přepněte na kapku)' : ''}.` });
      if (r.previs > nejvic) { nejvic = r.previs; kde = d.nazev; }
      if (r.most > 0.5) mosty.push(d.nazev.split(' (')[0]);
    }
    if (nejvic <= 2) H.push({ uroven: 'info', pole: [], text: `Převisy: žádný díl nepotřebuje podpory (největší převis ${fmt(nejvic, 1)} mm²${kde ? ` – ${kde}` : ''}).` });
    if (mosty.length) H.push({ uroven: 'info', pole: [], text: `Krátké mosty (stropy kapes a děr): ${[...new Set(mosty)].join(', ')} – tiskárna je přemostí.` });
    return H;
  }

  const API = { postav, sestava, presun, kontrolyModelu, BARVY };
  if (uzel) module.exports = API; else window.HARMO_GEOM = API;
})();
