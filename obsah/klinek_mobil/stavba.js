/* Klínek pod mobil – stavba dílů přes manifold-3d (bez DOM, běží i v node). Volá ji jadro.js: KLIN.postav(w, p, volby).
   Postup: profil (pohled z boku, rovina x–z) → zaoblení vypouklých rohů → příčná drážka, drážkování horní plochy
   → otvory odlehčení (vzory.js, oříznuté oblastí bez okrajového rámu, plochy pod telefonem a zón prvků)
   → vytažení přes šířku se sražením boků (schody po 0,2 mm = vrstvy tisku) → 3D prvky: kapsy nožiček, podélná drážka,
   výřez a žlab konektoru, kanál úhlového konektoru, kapsa nabíječky a kanál jejího kabelu, vybrání TPU vložky,
   text a čísla úhlů na boku, spona na kabel, příčka dvou podložek.
   Díly jsou v tiskové poloze (na boku: y sestavy → z tisku; spodkem dolů beze změny), sestava a kontext (telefon,
   kabel, nabíječka, nožičky) v souřadnicích sestavy. Kalibrační vzorek drážky kabelu na požádání (volby.kalibrace). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const VZ = uzel ? require('./vzory.js') : window.KLIN_VZORY;
  const segmenty = r => Math.max(16, Math.min(160, Math.ceil(2 * Math.PI * r / 0.6 / 4) * 4));
  const BARVY = { kamera: '#59616D', dil: '#4F86D9', dil2: '#5C9BE6', tpu: '#9C6ADE', telefon: '#2B3038', displej: '#141A22', kabel: '#DADDE2', konektor: '#8A929C', nabijecka: '#3A3F47', nozicka: '#1E1E1E', kal: '#2EAD5B' };

  /** Nástroje nad manifoldem (kk = sběr k uvolnění). */
  function nastroje(w, kk) {
    const { Manifold: M, CrossSection: CS } = w;
    const N = {
      M, CS, kk,
      kruh: (r, x = 0, y = 0, n) => kk(kk(CS.circle(r, n || segmenty(r))).translate([x, y])),
      obdelnik: (x0, y0, x1, y1) => kk(kk(CS.square([x1 - x0, y1 - y0])).translate([x0, y0])),
      poly: body => kk(new CS([body], 'NonZero')),
      polys: bb => kk(new CS(bb, 'NonZero')),
      vysunZ: (cs, z0, z1) => kk(kk(cs.extrude(Math.abs(z1 - z0))).translate([0, 0, Math.min(z0, z1)])),
      /** CS v (x, z) vytažený podél y od y0 do y1. */
      vysunY: (cs, y0, y1) => kk(kk(kk(cs.extrude(y1 - y0)).rotate([90, 0, 0])).translate([0, y1, 0])),
      /** CS v (y, z) vytažený podél x. */
      vysunX: (cs, x0, x1) => kk(kk(cs.extrude(x1 - x0)).transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, x0, 0, 0, 1])),
      /** CS v (u, v) vytažený podél h v rámu: bod = O + u·eu + v·ev + h·eh (eu, ev, eh pravotočivě). */
      vysunRam: (cs, O, eu, ev, eh, h0, h1) => {
        if (!(h1 - h0 > 1e-3)) return null;   // prázdný prvek (např. kanál kratší než nic)
        const m = kk(cs.extrude(h1 - h0));
        return kk(m.transform([eu[0], eu[1], eu[2], 0, ev[0], ev[1], ev[2], 0, eh[0], eh[1], eh[2], 0, O[0] + h0 * eh[0], O[1] + h0 * eh[1], O[2] + h0 * eh[2], 1]));
      },
      kvadr: (x0, y0, z0, x1, y1, z1) => kk(kk(M.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0])),
      spoj: arr => (arr.length === 1 ? arr[0] : kk(M.union(arr))),
      sjednot2: arr => (arr.length === 1 ? arr[0] : kk(CS.union(arr))),
    };
    return N;
  }
  /** Kapka (špička ve směru `smer` v rovině u–v: 'u+', 'v+') nebo kruh. */
  function diraCS(N, r, cu, cv, kapka, smer) {
    let b = G.obrysDiry(r, segmenty(r), kapka);
    if (kapka && smer === 'u+') b = b.map(([x, y]) => [y, -x]);
    if (kapka && smer === 'u-') b = b.map(([x, y]) => [-y, x]);
    if (kapka && smer === 'v-') b = b.map(([x, y]) => [-x, -y]);
    return N.poly(b.map(([x, y]) => [x + cu, y + cv]));
  }
  /** Zaoblený obdélník v (u, v). */
  const zaoblObd = (N, u0, v0, u1, v1, r) => {
    const rr = Math.max(0, Math.min(r, (u1 - u0) / 2 - 0.01, (v1 - v0) / 2 - 0.01));
    return rr > 0.05 ? N.kk(N.obdelnik(u0 + rr, v0 + rr, u1 - rr, v1 - rr).offset(rr, 'Round', 2, 24)) : N.obdelnik(u0, v0, u1, v1);
  };
  /** Text (polylinie) jako CS tahů: mapa(u, v) → [x, z]. */
  function textCS(N, K, s, h, mapa, rr) {
    const t = K.textCary(s, h), cary = [];
    for (const l of t.cary) for (let i = 1; i < l.length; i++) {
      const A = mapa(l[i - 1][0], l[i - 1][1], t.sirka), B = mapa(l[i][0], l[i][1], t.sirka);
      cary.push(N.kk(N.CS.hull([N.kruh(rr, A[0], A[1], 12), N.kruh(rr, B[0], B[1], 12)])));
    }
    return cary.length ? N.sjednot2(cary) : null;
  }
  /** Text na boku +y (pohled zvenku: osa u míří k −x). Vrací {cs, box: [x0, z0, x1, z1]}. */
  function textBok(N, K, s, h, xc, zc, rr, smerU, smerV) {
    // smerU / smerV = jednotkové vektory písma v rovině (x, z) při pohledu zvenku na stěnu +y
    const su = smerU || [-1, 0], sv = smerV || [0, 1], t = K.textCary(s, h);
    const mapa = (u, v, w) => [xc + (u - w / 2) * su[0] + (v - h / 2) * sv[0], zc + (u - w / 2) * su[1] + (v - h / 2) * sv[1]];
    const cs = textCS(N, K, s, h, mapa, rr);
    const rohy = [mapa(-rr, -rr - 0.2 * h, t.sirka), mapa(t.sirka + rr, -rr - 0.2 * h, t.sirka), mapa(t.sirka + rr, h + rr, t.sirka), mapa(-rr, h + rr, t.sirka)];
    return { cs, rohy, sirka: t.sirka };
  }

  /* ---------------- profil a otvory ---------------- */
  /** Plná oblast profilu pod horním obrysem (pro plochy pod telefonem): obrys prodloužený do stran a dolů. */
  function podHornim(N, horni) {
    const a = horni[0], b = horni[horni.length - 1];
    return N.poly([[a[0] - 500, a[1]], ...horni, [b[0] + 500, b[1]], [b[0] + 500, -2000], [a[0] - 500, -2000]]);
  }
  /** Tvar drážky kabelu (oblouk, případně zacvakávací s užším ústím) v rovině (u, v), dno v = v0, osa u = cu. */
  function drazkaCS(N, kb, cu, v0, kapka, smer) {
    const r = kb.r;
    if (kb.zacvak) {
      const vc = v0 + kb.lem + r;
      return N.sjednot2([diraCS(N, r, cu, vc, kapka, smer), N.obdelnik(cu - kb.usti / 2, v0 - 2, cu + kb.usti / 2, vc)]);
    }
    return N.sjednot2([diraCS(N, r, cu, v0 + r, kapka, smer), N.obdelnik(cu - r, v0 - 2, cu + r, v0 + r)]);
  }

  /** Profil (CS v rovině x–z) se zaoblením, 2D prvky a otvory odlehčení. → {prof, diry, oblast, stitky} */
  function profil(N, p, o, K) {
    const v = p.vypln, bok = o.poloha === 'bok', kapka = p.diry !== 'kruh';
    let prof = N.poly(o.P);
    const r = p.tvar.zaobleni;
    let rPouzito = 0;
    for (const rr of (p.druh === 'vlastni' ? [r, r / 2, r / 4] : [r])) {
      if (!(rr > 0.05)) break;
      const z = N.kk(N.kk(prof.offset(-rr, 'Round', 2, 24)).offset(rr, 'Round', 2, 24));
      // vlastní profil: zaoblení (otevření o poloměr) by smazalo stěny tenčí než 2 r a zkrátilo ostré špičky – co po něm
      // chybí, smí být jen tenké srpky v rozích (do 1,2 mm); jinak se zkusí menší poloměr
      if (p.druh === 'vlastni') {
        const zbytek = z.isEmpty() ? null : N.kk(N.kk(prof.subtract(z)).offset(-0.6, 'Round', 2, 12));
        if (!zbytek || (!zbytek.isEmpty() && zbytek.area() > 0.05)) continue;
        // úzký krček (údolí těsně nad základnou) nesmí zaoblení přetrhnout – díl musí zůstat z jednoho kusu
        const kusu = cs => cs.decompose().map(c => (c.delete(), 1)).length;
        if (kusu(z) > kusu(prof)) continue;
      }
      rPouzito = rr;
      if (!z.isEmpty() && z.area() > 0.6 * prof.area()) {
        // tisk spodkem dolů: spodní hrany nezaoblovat (zaoblení by viselo nad podložkou)
        prof = o.poloha === 'bok' || p.druh === 'otocny' ? z : N.kk(z.add(N.kk(prof.intersect(N.obdelnik(-1e4, -1e4, 1e4, o.zDno + rr + 0.01)))));
      }
      break;
    }
    // zóny, kde musí zůstat plný materiál (otvory se jim vyhnou o šířku okraje)
    const zony = [];
    const kb = o.kabel;
    if (kb && kb.pricna) {
      const d = drazkaCS(N, kb, kb.x, o.zDno, kapka && !bok, 'v+');
      prof = N.kk(prof.subtract(d));
      zony.push(d);
    }
    // drážkování horní plochy (příčné drážky V) – klínek a rampa
    if (p.protiskluz.povrch === 'drazky' && (p.druh === 'klinek' || p.druh === 'rampa' || p.druh === 'stupne')) {
      const dr = [];
      const pridejUsek = (A, B, odkraje) => {
        const dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz), t = [dx / l, dz / l], n = [-t[1], t[0]];
        const krok = 3, hl = 0.5, sir = 1.2;
        for (let s = odkraje; s <= l - odkraje; s += krok) {
          const c = [A[0] + t[0] * s, A[1] + t[1] * s];
          dr.push(N.poly([[c[0] - t[0] * sir / 2 + n[0] * 0.5, c[1] - t[1] * sir / 2 + n[1] * 0.5], [c[0] - n[0] * hl, c[1] - n[1] * hl], [c[0] + t[0] * sir / 2 + n[0] * 0.5, c[1] + t[1] * sir / 2 + n[1] * 0.5]]));
        }
      };
      if (p.druh === 'klinek') pridejUsek([o.x0, o.h0], [o.kontakt.xb, o.kontakt.xb * Math.tan(o.alfa)], 3);
      else if (p.druh === 'rampa') pridejUsek(o.C, o.B, 3);
      else for (const s2 of o.stupne) pridejUsek([s2.a, s2.hA], [s2.b, s2.hB], 2.5);
      if (dr.length) prof = N.kk(prof.subtract(N.sjednot2(dr)));
    }
    // štítky: text na boku (klínek, rampa) / čísla úhlů (stupně, otočný)
    const stitky = [];
    const rr = Math.max(p.tisk.stopa * 1.05, (p.text.vyska) * 0.085);
    if (o.text) {
      const h = o.text.h, xc = (o.x0 + o.x1) / 2, zc = o.zDno + Math.max(v.okraj, 1.5) + 0.8 + h / 2 + 0.2 * h;
      stitky.push(Object.assign(textBok(N, K, o.text.obsah, h, xc, zc, rr), { text: o.text.obsah }));
    }
    if (o.stitky && p.druh === 'stupne') {
      for (const s2 of o.stupne) {
        const t = `${K.fmt(s2.uhel, s2.uhel % 1 ? 1 : 0)}°`;
        let h = p.text.vyska;
        const sir0 = K.textSirka(t, h), maxS = (s2.b - s2.a) - 2 * rr - 1.2;
        if (sir0 > maxS) h = h * maxS / sir0;
        const zTop = s2.hA - Math.max(v.kuze, 1.5) - 1.2;
        stitky.push(Object.assign(textBok(N, K, t, h, (s2.a + s2.b) / 2, zTop - h / 2 - 0.2 * h, rr), { text: t }));
      }
    }
    if (o.stitky && p.druh === 'otocny') {
      for (const c of o.konfig) for (const v2 of [c, c.druha]) {
        if (v2 !== c && !v2.platna) continue;
        const hr = o.op.hrany[v2.dole], t = `${K.fmt(c.uhel, c.uhel % 1 ? 1 : 0)}°`;
        const ex = hr.b[0] - hr.a[0], ez = hr.b[1] - hr.a[1], l = Math.hypot(ex, ez), e = [ex / l, ez / l], nin = [-e[1], e[0]];
        let h = p.text.vyska;
        const sir0 = K.textSirka(t, h);
        if (sir0 > l - 3) h = h * (l - 3) / sir0;
        const gap = Math.max(1.4, Math.min(v.okraj, 2.5));
        const mid = [(hr.a[0] + hr.b[0]) / 2 + nin[0] * (gap + h * 0.6), (hr.a[1] + hr.b[1]) / 2 + nin[1] * (gap + h * 0.6)];
        // při pohledu zvenku na +y je osa x zrcadlená: „nahoru“ = dovnitř (nin), „doprava“ = nin otočené o +90° v rovině (x, z)
        stitky.push(Object.assign(textBok(N, K, t, h, mid[0], mid[1], rr, [-nin[1], nin[0]], nin), { text: t }));
      }
    }
    for (const s of stitky) zony.push(N.poly(s.rohy));
    // pás pod kapsou fotoaparátu a pod výřezem na prst: otvory se mu vyhnou (o šířku okraje), jinde zůstane tenká kůže
    const pas = (O, a, s0, s1, d) => {
      const ca = Math.cos(a), sa = Math.sin(a), Q = (s2, nn) => [O[0] + ca * s2 - sa * nn, O[1] + sa * s2 + ca * nn];
      return N.poly([Q(s0, 0.5), Q(s1, 0.5), Q(s1, -d), Q(s0, -d)]);
    };
    // (poloha z druhé strany vlastního profilu: pás zrcadlit zpět do souřadnic profilu)
    if (p.druh !== 'otocny') for (const kp of o.kapsy) zony.push(kp.c.flip ? N.kk(N.kk(pas(kp.O, kp.alfa, kp.s0, kp.s1, kp.d).mirror([1, 0])).translate([kp.c.dx, 0])) : pas(kp.O, kp.alfa, kp.s0, kp.s1, kp.d));
    if (o.prst) zony.push(pas([o.Cp[0], o.Cp[1]], o.alfa, o.prst.s - o.prst.R - 1, o.prst.s + o.prst.R + 1, o.prst.hl));
    // oblast pro otvory
    let diry = null, oblastCS = null;
    if (v.vzor !== 'plny') {
      const zonaOkraj = v.okraj;
      let R = N.kk(prof.offset(-v.okraj, 'Round', 2, 24));
      let kuze = v.kuze;
      if (o.nab) kuze = Math.max(kuze, o.nab.hl + v.okraj, o.nab.kabel ? o.nab.hl + v.okraj : 0);
      if (o.tpu) kuze = Math.max(kuze, o.tpu.hl + v.okraj);
      // otočný klín: kapsy jsou na různých čelech → silnější kůže všude (ostatní druhy chrání jen pás pod kapsou – viz zóny)
      if (o.kapsy.length && p.druh === 'otocny') kuze = Math.max(kuze, Math.max(...o.kapsy.map(k => k.d)) + v.okraj);
      // otočný klín a vlastní profil: zařízení se může opírat o kteroukoli stěnu → kůže kolem dokola
      if (p.druh === 'otocny' || p.druh === 'vlastni') R = N.kk(prof.offset(-Math.max(v.okraj, kuze), 'Round', 2, 24));
      else if (o.horni) R = N.kk(R.intersect(N.kk(podHornim(N, o.horni).offset(-kuze, 'Round', 2, 24))));
      if (p.druh === 'rampa') R = N.kk(R.intersect(N.obdelnik(o.C[0] + Math.max(kuze, v.okraj), -1000, 1e4, 1000)));
      // spodní pás (nožičky, podélná drážka)
      let pas = 0;
      if (o.noz) pas = Math.max(pas, p.protiskluz.nH);
      if (kb && kb.podelna) pas = Math.max(pas, kb.h);
      if (pas > 0) R = N.kk(R.intersect(N.obdelnik(-1e4, o.zDno + pas + v.okraj, 1e4, 1e4)));
      // příčka dvou podložek
      if (o.pricka) R = N.kk(R.subtract(N.obdelnik(o.x1 - o.sir.prickaD - v.okraj, -1000, 1e4, o.zDno + o.sir.prickaH + v.okraj)));
      for (const z of zony) R = N.kk(R.subtract(N.kk(z.offset(zonaOkraj, 'Round', 2, 16))));
      if (!R.isEmpty() && R.area() > 4) {
        oblastCS = R;
        const polys = R.toPolygons().map(b => b.map(q => [q[0], q[1]]));
        const bb = R.bounds();
        const oblast = { polys, box: [bb.min[0], bb.min[1], bb.max[0], bb.max[1]], plocha: R.area() };
        const nat = p.druh === 'klinek' || p.druh === 'rampa' ? o.alfa : 0;
        const vol = { bunka: v.bunka, zebro: v.zebro, seed: v.seed, relaxace: v.relaxace, natoceni: nat };
        let H = null;
        const rz = Math.max(0, Math.min(v.zaobleni, (v.bunka - v.zebro) / 4));
        if (v.vzor === 'kruhy') {
          const rk = Math.max(0.8, (v.bunka - v.zebro) / 2);
          const Rin = N.kk(R.offset(-rk, 'Round', 2, 16));
          const vnit = Rin.isEmpty() ? [] : Rin.toPolygons().map(b => b.map(q => [q[0], q[1]]));
          const kr = vnit.length ? VZ.kruhy(oblast, vol, vnit) : [];
          if (kr.length) H = N.sjednot2(kr.map(c => (bok || !kapka ? N.kruh(c.r, c.x, c.z) : diraCS(N, c.r, c.x, c.z, true, 'v+'))));
        } else {
          const cells = VZ.bunky(v.vzor, oblast, vol);
          const zm = v.zebro / 2 + rz, Rr = rz > 0.05 ? N.kk(R.offset(-rz, 'Round', 2, 16)) : R;
          const kusy = [];
          for (const c of cells) {
            const cs = N.kk(N.poly(c).offset(-zm, 'Miter', 2));
            if (cs.isEmpty()) continue;
            const q = N.kk(cs.intersect(Rr));
            if (!q.isEmpty()) kusy.push(q);
          }
          if (kusy.length) {
            let U = N.sjednot2(kusy);
            if (rz > 0.05) U = N.kk(U.offset(rz, 'Round', 2, 16));
            // drobné zbytky pryč: plocha a nejužší místo
            const minA = Math.max(3, v.zebro * v.zebro * 1.2), dobre = [];
            for (const c of U.decompose()) {
              N.kk(c);
              if (c.area() < minA) continue;
              const t = N.kk(c.offset(-0.75, 'Round', 2, 12));
              if (t.isEmpty()) continue;
              dobre.push(c);
            }
            H = dobre.length ? N.sjednot2(dobre) : null;
          }
        }
        // tisk spodkem dolů: otvory se stříškou 45° (bez podpor)
        if (H && !bok) {
          const sk = [];
          for (const c of H.decompose()) {
            N.kk(c);
            const ob = c.toPolygons().map(b => b.map(q => [q[0], q[1]])).sort((a, b) => Math.abs(K.plochaPoly(b)) - Math.abs(K.plochaPoly(a)))[0];
            const st = VZ.strecha45(ob);
            const q = st ? N.kk(c.intersect(N.poly(st))) : c;
            if (!q.isEmpty() && q.area() > 2) sk.push(q);
          }
          H = sk.length ? N.sjednot2(sk) : null;
        }
        diry = H;
      }
    }
    const plny = prof;
    if (diry) prof = N.kk(prof.subtract(diry));
    return { prof, plny, diry, oblast: oblastCS, stitky, zaobleni: rPouzito };
  }
  /** Vytažení profilu přes y0…y1 se sražením boků c (schody po ~0,2 mm). */
  function vytahni(N, cs, y0, y1, c, ostre) {
    if (!(c > 0.05) || y1 - y0 < 4 * c) return N.vysunY(cs, y0, y1);
    const n = Math.max(1, Math.round(c / 0.2)), kusy = [N.vysunY(cs, y0 + c, y1 - c)];
    for (let k = 1; k <= n; k++) {
      // spodkem dolů: ostré rohy (Miter), aby stříšky otvorů zůstaly 45° i ve sražení
      const vs = c * (n - k + 0.5) / n, csK = N.kk(cs.offset(-vs, ostre ? 'Miter' : 'Round', 2, 16));
      if (csK.isEmpty()) continue;
      kusy.push(N.vysunY(csK, y1 - k * c / n, y1 - (k - 1) * c / n), N.vysunY(csK, y0 + (k - 1) * c / n, y0 + k * c / n));
    }
    return N.spoj(kusy);
  }

  /* ---------------- 3D prvky ---------------- */
  function prvky(N, p, o, K, telo, ya, yb, prof) {
    const bok = o.poloha === 'bok', kapka = p.diry !== 'kruh', odeber = [], pridej = [];
    const kb = o.kabel, a = o.alfa, ca = Math.cos(a), sa = Math.sin(a);
    const t = [ca, 0, sa], n = [-sa, 0, ca], Y = [0, 1, 0];
    // nožičky
    for (const f of o.nozicky) if (f.y >= ya - 1e-6 && f.y <= yb + 1e-6) {
      const cs = bok ? diraCS(N, f.r, f.x, f.y, kapka, 'v+') : N.kruh(f.r, f.x, f.y);
      odeber.push(N.vysunZ(cs, o.zDno - 1, o.zDno + p.protiskluz.nH));
    }
    // podélná drážka (osa x)
    if (kb && kb.podelna && kb.y - kb.r < yb && kb.y + kb.r > ya) {
      const cs = drazkaCS(N, kb, kb.y, o.zDno, kapka, bok ? 'u+' : 'v+');
      odeber.push(N.vysunX(cs, o.x0 - 2, o.x1 + 2));
    }
    // spona na zadní straně (kabel napříč za dílem)
    if (kb && kb.spona && kb.y - 4 < yb && kb.y + 4 > ya) {
      const r = kb.r, Ro = r + kb.spona.t, cx = o.x1 + r + 0.2, cz = o.zDno + Ro;
      let cs = N.sjednot2([N.kruh(Ro, cx, cz), N.obdelnik(o.x1 - 1, o.zDno, cx, cz + Ro * 0.4)]);
      cs = N.kk(cs.subtract(N.kruh(r, cx, cz)));
      cs = N.kk(cs.subtract(N.obdelnik(cx - kb.usti / 2, cz, cx + kb.usti / 2, cz + Ro + 1)));
      const y0 = Math.max(ya, kb.y - 4), y1 = Math.min(yb, kb.y + 4);
      pridej.push(N.vysunY(cs, y0, y1));
    }
    // konektor (rampa) – výřez v zarážce a žlab dolů po svahu
    if (kb && kb.kon && kb.y - kb.kon.w / 2 < yb && kb.y + kb.kon.w / 2 > ya) {
      const k = kb.kon, O = [o.Cp[0], 0, o.Cp[1]], y0 = kb.y - k.w / 2, y1 = kb.y + k.w / 2, nb = k.nb, H = 80;
      const prurez = bok ? N.poly([[y0, nb], [y1, nb], [y1 + H, nb + H], [y0, nb + H]]) : N.obdelnik(y0, nb, y1, nb + H);
      odeber.push(N.vysunRam(prurez, O, Y, n, t, -(k.delka + 60), 0.6));
      if (k.druh === 'uhlovy') {
        const r = kb.r, sc = -(k.delka - r - 0.5), nc = o.T / 2;
        const prof2 = N.sjednot2([N.kruh(r, nc, sc), N.obdelnik(nc, sc - r, nc + H, sc + r)]);   // v (n, s)
        const yS = k.strana > 0 ? [kb.y, o.W / 2 + 2] : [-o.W / 2 - 2, kb.y];
        odeber.push(N.vysunRam(prof2, O, n, t, Y, yS[0], yS[1]));
      }
    }
    // nabíječka (rampa): kapsa kolmo na plochu + kanál kabelu dozadu
    if (o.nab) {
      const nb = o.nab, O = [o.Cp[0], 0, o.Cp[1]];
      let cs = bok ? diraCS(N, nb.R, nb.s, 0, kapka, 'v+') : N.kruh(nb.R, nb.s, 0);
      if (nb.typ === 'kruzek') {
        let ostruvek = N.kruh(nb.Rv, nb.s, 0);
        if (bok) ostruvek = N.kk(ostruvek.intersect(N.poly([[nb.s - 3 * nb.Rv, 2 * nb.Rv], [nb.s, -nb.Rv], [nb.s + 3 * nb.Rv, 2 * nb.Rv]])));
        cs = N.kk(cs.subtract(ostruvek));
      }
      odeber.push(N.vysunRam(cs, O, t, Y, n, -nb.hl, 2));
      if (nb.kabel) {
        const rk = nb.rk, v0 = -nb.hl, H = 40;
        const prurez = bok ? N.poly([[-rk, v0], [rk, v0], [rk + H, v0 + H], [-rk, v0 + H]]) : N.obdelnik(-rk, v0, rk, v0 + H);
        odeber.push(N.vysunRam(prurez, O, Y, n, t, nb.s, o.Lr + 4));
      }
    }
    // kapsy fotoaparátu (v souřadnicích sestavy; otočný klín zpět do souřadnic profilu)
    for (const kp of o.kapsy) {
      const c = kp.c, natoceny = c.theta !== undefined, m = kapsaKamery(N, kp, bok, natoceny && c.flip ? -1 : 1);
      odeber.push(natoceny ? zpetDoProfilu(N, m, c) : m);
    }
    // výřez na prst po stranách rampy: zářez do V s boky 45° (při tisku na boku bez stropu), hloubka hl pod rovinou telefonu
    if (o.prst) {
      const pr = o.prst, W2 = o.W / 2, e = pr.R + 1;
      for (const sg of [1, -1]) {
        if (sg > 0 ? yb < W2 - pr.R : ya > -W2 + pr.R) continue;
        const cs = N.poly(sg > 0 ? [[pr.s, W2 - pr.R], [pr.s + e, W2 + 1], [pr.s - e, W2 + 1]] : [[pr.s, -W2 + pr.R], [pr.s - e, -W2 - 1], [pr.s + e, -W2 - 1]]);
        odeber.push(N.vysunRam(cs, [o.Cp[0], 0, o.Cp[1]], t, Y, n, -pr.hl, 12));
      }
    }
    // zarážka rampy jen v rozích: střed nad rovinou rampy pryč (u stropu výřezu úkos 45° při tisku na boku)
    if (o.rohy && o.rohy.y1 > ya && o.rohy.y0 < yb) {
      const g = p.geom, y0 = Math.max(o.rohy.y0, ya - 1), y1 = Math.min(o.rohy.y1, yb + 1), v0 = -o.dTop, H = g.stopH + o.dTop + 3;
      const cs = bok && y1 < yb ? N.poly([[y0, v0], [y1, v0], [y1 + H, v0 + H], [y0, v0 + H]]) : N.obdelnik(y0, v0, y1, v0 + H);
      let m = N.vysunRam(cs, [o.Cp[0], 0, o.Cp[1]], Y, n, t, -(o.stopT + g.stopH + 20), 0);
      m = N.kk(m.intersect(N.kvadr(-1e3, -1e3, o.zDno + 1.5, 1e4, 1e3, 1e3)));
      odeber.push(m);
    }
    // TPU vložka – vybrání v horní ploše
    if (o.tpu) {
      const tp = o.tpu, O = p.druh === 'rampa' ? [o.Cp[0], 0, o.Cp[1]] : [0, 0, 0];
      const cs = zaoblObd(N, tp.sA, ya + tp.m, tp.sB, yb - tp.m, 2);
      odeber.push(N.vysunRam(cs, O, t, Y, n, -tp.hl - 0.3, 2));
    }
    // text a čísla na boku +y (jen na krajní podložce vpravo)
    if (Math.abs(yb - o.W / 2) < 1e-6 || o.pady.length === 1) {
      for (const s of prof.stitky) if (s.cs) {
        if (p.text.styl === 'vystouply') pridej.push(N.vysunY(s.cs, yb - 0.05, yb + p.text.hloubka));
        else odeber.push(N.vysunY(s.cs, yb - p.text.hloubka, yb + 1));
      }
    }
    let m = telo;
    const pr2 = pridej.filter(Boolean), od2 = odeber.filter(Boolean);
    if (pr2.length) m = N.kk(N.M.union([m, ...pr2]));
    if (od2.length) m = N.kk(N.M.difference([m, ...od2]));
    return m;
  }

  /** Kapsa fotoaparátu: kvádr pod rovinou telefonu (hloubka d) přes rozsah s0…s1 podél sklonu a y0…y1 napříč.
      Tisk na boku: strop kapsy (strana sY = nahoru při tisku) se zkosí o 45°, aby nevisel nad prázdnem. */
  function kapsaKamery(N, k, bok, sY) {
    const a = k.alfa, ca = Math.cos(a), sa = Math.sin(a), H = 12, d = k.d;
    const cs = !bok ? N.obdelnik(k.y0, -d, k.y1, H)
      : sY > 0 ? N.poly([[k.y0, -d], [k.y1, -d], [k.y1 + d + H, H], [k.y0, H]])
        : N.poly([[k.y0 - d - H, H], [k.y0, -d], [k.y1, -d], [k.y1, H]]);
    return N.vysunRam(cs, [k.O[0], 0, k.O[1]], [0, 1, 0], [-sa, 0, ca], [ca, 0, sa], k.s0, k.s1);
  }
  /** Inverze otocnyDoSestavy: těleso ze sestavy do souřadnic profilu otočného klínu. */
  function zpetDoProfilu(N, m, c) {
    const f = c.flip ? -1 : 1, cs = Math.cos(c.theta), sn = Math.sin(c.theta);
    const tx = -c.dx * f * cs - c.dz * sn, tz = c.dx * f * sn - c.dz * cs;
    // sloupce (4 × 4, po sloupcích): obrazy os X, Y, Z a posun
    return N.kk(m.transform([f * cs, 0, -f * sn, 0, 0, f, 0, 0, sn, 0, cs, 0, tx, 0, tz, 1]));
  }
  /** Manifold → síť pro náhled a export (svaření shodných vrcholů ve float32, kontrola těles). */
  function sit(kk, m0, jmeno, nazev, barva) {
    let m = kk(m0.simplify(1e-3));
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
  /** Přepočet vrcholů sítě funkcí f(x, y, z) → [x, y, z] (vlastní rotace – orientace trojúhelníků zůstává). */
  function preved(d, f) {
    const P = new Float32Array(d.poz.length);
    for (let i = 0; i < P.length; i += 3) { const q = f(d.poz[i], d.poz[i + 1], d.poz[i + 2]); P[i] = q[0]; P[i + 1] = q[1]; P[i + 2] = q[2]; }
    return Object.assign({}, d, { poz: P });
  }
  /** Do tiskové polohy: na boku (y → z), spodkem dolů beze změny; z ≥ 0. */
  function doTisku(d, bok) {
    const q = bok ? preved(d, (x, y, z) => [x, -z, y]) : d;
    const b = G.obal(q.poz);
    return preved(q, (x, y, z) => [x, y, z - b[2]]);
  }
  /** Otočný klín do sestavy: natočení v rovině x–z, případně otočení o 180° kolem svislice, posun. */
  function otocnyDoSestavy(d, c) {
    const cs = Math.cos(c.theta), sn = Math.sin(c.theta);
    return preved(d, (x, y, z) => {
      let X = x * cs - z * sn, Z = x * sn + z * cs, Yy = y;
      if (c.flip) { X = -X; Yy = -Yy; }
      return [X + c.dx, Yy, Z + c.dz];
    });
  }

  /* ---------------- kontext sestavy ---------------- */
  function telefonSit(N, kk, o, c) {
    const L = o.L, W = o.Wt, T = o.T, r = Math.min(9, W / 6);
    const plan = zaoblObd(N, 0, -W / 2, L, W / 2, r);
    const zaobl = Math.min(T / 2 - 0.2, 2.2);
    let telo = N.vysunZ(plan, zaobl, T - zaobl);
    const zuz = N.kk(plan.offset(-zaobl, 'Round', 2, 16));
    telo = N.kk(N.M.union([telo, kk(N.M.hull([N.vysunZ(zuz, 0, 0.01), N.vysunZ(plan, zaobl, zaobl + 0.01)])), kk(N.M.hull([N.vysunZ(plan, T - zaobl - 0.01, T - zaobl), N.vysunZ(zuz, T - 0.01, T)]))]));
    const displ = N.vysunZ(zaoblObd(N, 3, -W / 2 + 2.5, L - 3, W / 2 - 2.5, Math.max(1, r - 2.5)), T - 0.2, T + 0.15);
    const uhel = -c.alfa * 180 / Math.PI;
    const umisti = m => {
      let q = kk(m.rotate([0, uhel, 0]));
      if (c.C) q = kk(q.translate([c.C[0], 0, c.C[1]]));
      else q = kk(q.translate([c.pivot, 0, 0]));
      return q;
    };
    const vys = [sit(kk, umisti(telo), 'telefon', 'Telefon', BARVY.telefon), sit(kk, umisti(displ), 'displej', 'Displej', BARVY.displej)];
    if (o.kamera) {
      const km = o.kamera, rr = Math.min(5, (km.s1 - km.s0) / 3, (km.y1 - km.y0) / 3);
      vys.push(sit(kk, umisti(N.vysunZ(zaoblObd(N, km.s0, km.y0, km.s1, km.y1, rr), -km.h, 0.4)), 'kamera', 'Fotoaparát', BARVY.kamera));
    }
    return vys;
  }

  /* ---------------- sestavení ---------------- */
  /** Postaví díly. volby.kalibrace = i kalibrační vzorek drážky kabelu. → {dily, sestava, kalibrace, profil, o, cas} */
  function postav(w, p, volby = {}, K) {
    const t0 = Date.now();
    const o = K.odvozene(p);
    if (o.chyba) throw new Error(o.chyba);
    const smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const N = nastroje(w, kk);
    try {
      const nazevD = (p.nazev || 'Klínek').trim() || 'Klínek';
      const pr = profil(N, p, o, K);
      if (pr.prof.isEmpty()) throw new Error('Profil dílu je prázdný.');
      const bok = o.poloha === 'bok';
      const dily = [], sestava = [], kontext = [];
      const tela = o.pady.map(([ya, yb]) => prvky(N, p, o, K, vytahni(N, pr.prof, ya, yb, p.tvar.zkoseni, o.poloha !== 'bok'), ya, yb, pr));
      const tisk = (m, jm, naz, barva) => { const d = sit(kk, m, jm, naz, barva); sestava.push(d); return d; };
      if (o.pady.length > 1 && o.pricka) {
        const prD = Math.min(o.sir.prickaD, o.hloubka - 2);
        const pricka = N.kvadr(o.x1 - prD, o.pady[0][1] - 1, o.zDno, o.x1, o.pady[1][0] + 1, o.zDno + o.sir.prickaH);
        const d = tisk(N.kk(N.M.union([...tela, pricka])), 'klin', nazevD, BARVY.dil);
        dily.push(doTisku(d, bok));
      } else if (o.pady.length > 1) {
        tela.forEach((m, i) => { const d = tisk(m, i ? 'pravy' : 'levy', `${nazevD} – ${i ? 'pravá' : 'levá'} podložka`, i ? BARVY.dil2 : BARVY.dil); dily.push(doTisku(d, bok)); });
      } else {
        const d = tisk(tela[0], 'klin', nazevD, BARVY.dil);
        dily.push(doTisku(d, bok));
      }
      // TPU vložky (2. díl, tisk naplocho)
      if (o.tpu) {
        const tp = o.tpu, O = p.druh === 'rampa' ? [o.Cp[0], 0, o.Cp[1]] : [0, 0, 0];
        const ca = Math.cos(o.alfa), sa = Math.sin(o.alfa), T3 = [ca, 0, sa], N3 = [-sa, 0, ca];
        o.pady.forEach(([ya, yb], i) => {
          let cs = zaoblObd(N, tp.sA + tp.vule, ya + tp.m + tp.vule, tp.sB - tp.vule, yb - tp.m - tp.vule, 2);
          if (tp.otvor) {   // otvor nad kapsou fotoaparátu (s vůlí vložky)
            const k = o.kapsy[0];
            cs = N.kk(cs.subtract(N.obdelnik(k.s0 - tp.vule, k.y0 - tp.vule, k.s1 + tp.vule, k.y1 + tp.vule)));
          }
          // výřez může vložku rozdělit – každý kus je samostatný díl (drobné zbytky pryč)
          const kusy = cs.isEmpty() ? [] : cs.decompose().map(N.kk).filter(c => c.area() >= 20);
          kusy.forEach((c, j) => {
            const zakl = o.pady.length > 1 ? `tpu${i + 1}` : 'tpu', jm = kusy.length > 1 ? `${zakl}_${j + 1}` : zakl;
            const naz = (o.pady.length > 1 ? `TPU vložka ${i + 1}` : 'TPU vložka') + (kusy.length > 1 ? ` – kus ${j + 1}` : '');
            const bb = c.bounds();
            const dT = sit(kk, N.vysunZ(c, 0, tp.tl), jm, naz, BARVY.tpu);
            dT.pozn = `TPU, ${K.fmt(bb.max[0] - bb.min[0], 0)} × ${K.fmt(bb.max[1] - bb.min[1], 0)} × ${K.fmt(tp.tl, 1)} mm${tp.otvor ? ', s výřezem pro fotoaparát' : ''}`;
            dily.push(doTisku(dT, false));
            sestava.push(sit(kk, N.vysunRam(c, O, T3, [0, 1, 0], N3, -tp.hl - 0.3, -tp.hl - 0.3 + tp.tl), jm, naz, BARVY.tpu));
          });
        });
      }
      // kontext: telefon v zvolené poloze, kabel, nabíječka, nožičky
      const iK = Math.min(o.konfig.length, Math.max(1, p.nahled.poloha)) - 1, c = o.konfig[iK];
      // sDilem = v souřadnicích dílu (kabel v drážce, nožičky) – v poloze z druhé strany se otočí s ním
      const ctx = (m, jm, naz, barva, sDilem) => { const d = sit(kk, m, jm, naz, barva); d.kontext = true; d.sDilem = !!sDilem; kontext.push(d); };
      if (c) {
        const ph = telefonSit(N, kk, o, c);
        for (const d of ph) { d.kontext = true; kontext.push(d); }
      }
      const kb = o.kabel;
      if (kb) {
        const rc = p.kabel.d / 2;
        if (kb.podelna) ctx(N.vysunX(N.kruh(rc, kb.y, kb.zacvak ? o.zDno + kb.lem + kb.r : rc), o.x0 - 40, o.x1 + 40), 'kabel', 'Kabel', BARVY.kabel, true);
        if (kb.pricna) ctx(N.vysunY(N.kruh(rc, kb.x, rc), -o.W / 2 - 30, o.W / 2 + 30), 'kabel', 'Kabel', BARVY.kabel, true);
        if (kb.spona) ctx(N.vysunY(N.kruh(rc, o.x1 + kb.r + 0.2, o.zDno + kb.r + kb.spona.t), -o.W / 2 - 30, o.W / 2 + 30), 'kabel2', 'Kabel', BARVY.kabel, true);
        if (kb.kon && c) {
          const k = kb.kon, ca = Math.cos(o.alfa), sa = Math.sin(o.alfa), O = [o.Cp[0], 0, o.Cp[1]];
          const kt = k.tl - 2 * p.kabel.vule, kw = k.w - 2 * p.kabel.vule;
          const telo = N.vysunRam(zaoblObd(N, kb.y - kw / 2, o.T / 2 - kt / 2, kb.y + kw / 2, o.T / 2 + kt / 2, 1.5), O, [0, 1, 0], [-sa, 0, ca], [ca, 0, sa], -k.delka, 0);
          ctx(telo, 'konektor', 'Konektor', BARVY.konektor);
        }
      }
      if (o.nab) {
        const nb = o.nab, ca = Math.cos(o.alfa), sa = Math.sin(o.alfa), O = [o.Cp[0], 0, o.Cp[1]];
        let cs = N.kruh(nb.R - 0.3, nb.s, 0);
        if (nb.typ === 'kruzek') cs = N.kk(cs.subtract(N.kruh(nb.Rv + 0.3, nb.s, 0)));
        ctx(N.vysunRam(cs, O, [ca, 0, sa], [0, 1, 0], [-sa, 0, ca], -nb.hl, -nb.hl + p.nabijecka.tl), 'nabijecka', nb.typ === 'kruzek' ? 'Magnetický kroužek' : 'Nabíječka', BARVY.nabijecka);
      }
      for (const f of (p.druh === 'otocny' ? [] : o.nozicky)) ctx(N.vysunZ(N.kruh(f.r - 0.25, f.x, f.y), 0, p.protiskluz.nT), 'nozicka', 'Nožička', BARVY.nozicka, true);
      // otočný klín a vlastní profil z druhé strany: díl (a co k němu patří) natočit do zvolené polohy
      if (c && c.theta !== undefined) {
        for (let i = 0; i < sestava.length; i++) sestava[i] = Object.assign(otocnyDoSestavy(sestava[i], c), { kontext: false });
        for (let i = 0; i < kontext.length; i++) if (kontext[i].sDilem) kontext[i] = otocnyDoSestavy(kontext[i], c);
      }

      // kalibrační vzorek drážky kabelu (zacvaknutí)
      const kalibrace = [];
      if (volby.kalibrace) kalibrace.push(...kalibracniVzorek(N, kk, p, K));
      const profilPolys = pr.prof.toPolygons().map(b => b.map(q => [q[0], q[1]]));
      const plnyPolys = pr.plny.toPolygons().map(b => b.map(q => [q[0], q[1]]));
      return { dily, sestava: sestava.concat(kontext), kalibrace, profil: profilPolys, plny: plnyPolys, zaobleni: pr.zaobleni, otvoru: pr.diry ? pr.diry.decompose().map(x => (x.delete(), 1)).length : 0, o, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Kalibrační vzorek: 5 zacvakávacích drážek s přesahem −2…+2 kroky, čísla 1–5 na horní ploše (tisk na boku). */
  function kalibracniVzorek(N, kk, p, K) {
    const k = p.kabel, r = k.d / 2 + k.vule, lem = 1.2, krok = p.tisk.krokKalibrace, sir = 2 * r + 6, hc = 4.5;
    const vys = 3 + 2 * r + lem + hc + 3;
    let cs = N.obdelnik(0, 0, 5 * sir, vys);
    const hodnoty = [];
    const stitky = [];
    for (let i = 0; i < 5; i++) {
      const pres = Math.max(0, k.presahZacvaku + (i - 2) * krok);
      hodnoty.push(pres);
      const usti = Math.max(0.8, k.d - pres), cx = (i + 0.5) * sir, vc = vys - lem - r;
      cs = N.kk(cs.subtract(N.sjednot2([N.kruh(r, cx, vc), N.obdelnik(cx - usti / 2, vc, cx + usti / 2, vys + 2)])));
      const t = textBok(N, K, String(i + 1), hc, cx, 3 + hc / 2 + 0.2 * hc, Math.max(p.tisk.stopa * 1.05, 0.45));
      if (t.cs) stitky.push(t.cs);
    }
    let m = N.vysunY(cs, -5, 5);
    if (stitky.length) m = kk(N.M.difference([m, N.vysunY(N.sjednot2(stitky), 5 - 0.6, 6)]));
    const d = doTisku(sit(kk, m, 'kalibrace', 'Kalibrace drážky kabelu', BARVY.kal), true);
    d.hodnoty = hodnoty;
    d.pozn = `přesah zacvaknutí ${hodnoty.map(x => K.fmt(x, 2)).join(' / ')} mm`;
    return [d];
  }

  /** Kontroly hotového modelu: těsná síť, jedno těleso, převisy v tiskové poloze. */
  function kontrolyModelu(p, model) {
    const H = [], f = (x, d) => G.fmt(x, d);
    if (p.druh === 'vlastni' && p.tvar.zaobleni > 0.05 && model.zaobleni < p.tvar.zaobleni - 1e-9) {
      H.push({ uroven: 'info', pole: ['tvar.zaobleni', 'geom.profil'], text: model.zaobleni > 0 ? `Zaoblení hran je zmenšené na ${f(model.zaobleni, 2)} mm – větší by smazalo tenkou stěnu profilu.` : 'Hrany profilu zůstaly ostré – zaoblení by smazalo tenkou stěnu profilu.' });
    }
    for (const d of model.dily) {
      const k = KRAB.kontrolaSite(d.poz, d.idx);
      if (!k.uzavrena) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť není uzavřená – export by sliceru vadil.` });
      if (d.teles > 1) H.push({ uroven: 'chyba', pole: ['vypln.okraj', 'protiskluz.nH', 'geom.hmin'], text: `${d.nazev}: díl se rozpadl na ${d.teles} kusy – kapsa nebo drážka prošla skrz.` });
      const r = G.rozborTisku(d, p.tisk.uhel);
      if (r.previs > 25) H.push({ uroven: 'varovani', pole: ['tisk.poloha', 'diry'], text: `${d.nazev}: v tiskové poloze převisá ${f(r.previs, 0)} mm² – zvolte tisk na boku nebo díry jako kapky.` });
    }
    return H;
  }

  const API = { postav, nastroje, segmenty, BARVY, doTisku, kontrolyModelu, kapsaKamery, zpetDoProfilu };
  if (uzel) module.exports = API; else window.KLIN_STAVBA = API;
})();
