/* ============================================================
   Dřevěné mlýnské převody – tělesa dílů přes manifold-3d (bez DOM, běží i v node).
   postav(wasm, p, o) → {dily, sestava(φ)}
   díl = {jmeno, nazev, skupina: 'kolo' | 'past' | 'h2' | 'h1' | 'ram' (stolice, stojí), druh: 'drevo' | 'kov', drevo, barva, poz, idx, objem (mm³, 1 ks),
          kusy: [matice 4×4 po sloupcích], posun: [a, b, ζ] směr rozložení}
   Místní soustava kola: a = vodorovně, b = nahoru, ζ = osa směrem k cévníku; čelo věnce ζ = 0, zadní strana ζ = −B.
   Místní soustava pastorku: ζ′ = osa, střed volné délky cév v ζ′ = 0. Otočení kola o φ = pootočení o −φ kolem ζ.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.DPREV, PI = Math.PI;

  /* ---------- matice 4×4 (po sloupcích, jako three.js) ---------- */
  const nas = (A, B) => { const C = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) C[4 * j + i] += A[4 * k + i] * B[4 * j + k]; return C; };
  const otoc = u => { const c = Math.cos(u), s = Math.sin(u); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };   // kolem osy z
  const posun = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
  const JEDNA = posun(0, 0, 0), DO_SVETA = [1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1];   // a → X, b → Z, ζ → −Y

  /** Polohy obou kol ve světě při pootočení kola o φ. */
  function polohy(p, o, fi) {
    const th = fi * o.N2 / o.N1, kolo = nas(DO_SVETA, otoc(-fi));
    const past = o.celni ? nas(DO_SVETA, nas(posun(0, o.R1 + o.R2, -p.kolo.B / 2), otoc(th))) : nas(posun(0, -(o.s + o.R1), o.zc), otoc(-th));
    return { kolo, past, h2: kolo, h1: past, ram: DO_SVETA };
  }

  function postav(w, p, o) {
    const { Manifold, CrossSection } = w, odpad = [];
    const M = x => { odpad.push(x); return x; };
    const k = p.kolo, c = p.palec, s = p.past, B = k.B, dily = [];
    const kruhN = Math.min(240, Math.max(96, 2 * o.N2)), aP = 2 * PI / o.N2;
    const kvadr = (x0, x1, y0, y1, z0, z1) => M(M(Manifold.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
    const valec = (r, z0, z1, n = 40) => M(M(Manifold.cylinder(z1 - z0, r, r, n)).translate([0, 0, z0]));
    const hranol = (tvar, z0, z1) => M(M(M(new CrossSection([tvar])).extrude(z1 - z0)).translate([0, 0, z0]));
    const minus = (A, B2) => (B2.length ? M(A.subtract(B2.length > 1 ? M(Manifold.union(B2)) : B2[0])) : A);
    const obrysHridele = h => {
      if (h.tvar === 'kulaty') return Array.from({ length: 64 }, (_, i) => [h.d / 2 * Math.cos(2 * PI * i / 64), h.d / 2 * Math.sin(2 * PI * i / 64)]);
      const n = h.tvar === 'osmihran' ? 8 : 4, R = K.opsany(h);
      return Array.from({ length: n }, (_, i) => { const u = PI / n + 2 * PI * i / n; return [R * Math.cos(u), R * Math.sin(u)]; });
    };
    function pridej(tel, d) {
      // odřezky (roh plátu odříznutý dlabem apod.) při stavbě odpadnou – zůstává největší kus
      const casti = tel.decompose().map(M); let teles = 1;
      if (casti.length > 1) { const V = casti.map(x => x.volume()), nej = Math.max(...V); teles = d.druh === 'kov' ? 1 : V.filter(v => v > 0.05 * nej).length; if (d.druh !== 'kov') tel = casti[V.indexOf(nej)]; }
      const m = tel.getMesh(), np = m.numProp, nV = m.vertProperties.length / np, poz = new Float32Array(3 * nV);
      for (let i = 0; i < nV; i++) for (let j = 0; j < 3; j++) poz[3 * i + j] = m.vertProperties[np * i + j];
      const dr = K.DREVA[d.drevo];
      dily.push(Object.assign({ druh: 'drevo', barva: dr ? dr.barva : '#6f757c', kusy: [JEDNA], posun: [0, 0, 0] }, d, { poz, idx: new Uint32Array(m.triVerts), objem: tel.volume(), teles }));
    }
    /** Krky (osoustružená místa) a dřevěné čepy na koncích hřídele. */
    function konce(tel, h, obrys) {
      if (!o.st) return tel;
      for (const q of o.st.krky[h]) tel = M(tel.subtract(M(hranol(obrys, q.z0, q.z1).subtract(valec(q.r, q.z0 - 1, q.z1 + 1, 64)))));
      const c = o.st.cepy[h].filter(q => q.mat === 'drevo'); return c.length ? M(Manifold.union([tel].concat(c.map(q => valec(q.r, q.z0, q.z1, 48))))) : tel;
    }
    function zelezo(h, jmeno) { const c = o.st.cepy[h].filter(q => q.mat === 'kov').map(q => valec(q.r, q.z0, q.z1, 40)); if (c.length) pridej(c.length > 1 ? M(Manifold.union(c)) : c[0], { jmeno, nazev: 'Železný čep hřídele', skupina: h, druh: 'kov', rod: 'cep' }); }
    /** Rám: trámy z o.st.tramy (kvádr + čepy − dlaby − díry), klika na hřídeli kola. */
    function stolice() {
      const st = o.st, box = q => kvadr(q[0], q[1], q[2], q[3], q[4], q[5]);
      const dira = (T, d) => { const n = d.r > 12 ? 48 : 28; return d.osa === 'z' ? M(M(Manifold.cylinder(d.do - d.od + 2, d.r, d.r, n)).translate([d.c[0], d.c[1], d.od > 0 ? d.od : -1])) : M(M(M(Manifold.cylinder(d.do - d.od + 2, d.r, d.r, n)).rotate([-90, 0, 0])).translate([d.c[0], d.od - 1, d.c[1]])); };
      st.tramy.forEach((T, i) => {
        let t = T.obrys ? hranol(T.obrys, 0, T.h) : kvadr(0, T.L, 0, T.b, 0, T.h);
        if (T.cepy.length) t = M(Manifold.union([t].concat(T.cepy.map(box))));
        t = minus(t, T.rezy.map(q => box([q[0], q[1], q[2], q[3], q[4] <= 0 ? -1 : q[4], q[5] >= T.h ? T.h + 1 : q[5]])).concat(T.diry.map(d => dira(T, d))));
        pridej(t, { jmeno: 'ram' + i, nazev: T.nazev, skupina: 'ram', drevo: /lozisko|viko/.test(T.id) ? 'habr' : p.ulozeni.drevo, kusy: T.mista.map(q => q.m), posun: [0, 0, 0], posuny: T.mista.map(q => q.posun.map(x => 2.2 * o.p * x)), rod: T.rod });
      });
      const k2 = st.klika; if (!k2) return;
      const rm = minus(kvadr(-k2.bw / 2, k2.bw / 2, -k2.bw / 2, k2.Rk + k2.bw / 2, k2.z - k2.tl, k2.z), [valec(p.h2.d / 2, k2.z - k2.tl - 1, k2.z + 1, 64), M(valec(k2.rd, k2.z - k2.tl - 1, k2.z + 1, 32).translate([0, k2.Rk, 0]))]);
      pridej(rm, { jmeno: 'klika', nazev: 'Rameno kliky', skupina: 'h2', drevo: p.ulozeni.drevo, posun: [0, 0, -4 * o.p], rod: 'klika' });
      pridej(M(valec(k2.rd, k2.z - k2.tl - k2.drz, k2.z, 32).translate([0, k2.Rk, 0])), { jmeno: 'drzadlo', nazev: 'Držadlo kliky', skupina: 'h2', drevo: 'buk', posun: [0, 0, -5.5 * o.p], rod: 'klika' });
    }
    try {
      /* ---------- palec ---------- */
      const t0 = o.t0, dole = -o.s - o.hloubka - o.presah;   // h konce dříku
      let palec;
      if (o.kulaty) {
        const pr = [[0, dole], [t0, dole], [t0, 0]].concat(o.prof.body.slice(1).map(([h, t]) => [t, h]), [[0, o.ha]]);
        palec = M(M(new CrossSection([pr])).revolve(40));                 // osa palce = z
      } else {
        const hl = [[-t0, -o.s], [t0, -o.s]].concat(o.prof.body.map(([h, t]) => [t, h]), o.prof.body.slice().reverse().map(([h, t]) => [-t, h]));
        const hlava = M(M(M(M(new CrossSection([hl])).extrude(o.b)).translate([0, 0, -o.b / 2])).rotate([90, 0, 0]));   // (u, h, v) → (u, −v, h)
        palec = M(hlava.add(kvadr(-o.ts / 2, o.ts / 2, -o.bs / 2, o.bs / 2, dole, -0.7 * o.s)));   // dřík zasahuje do krku, aby se tělesa spojila
      }
      const hk = -o.s - o.hloubka - c.kolik / 2;                          // osa zajišťovacího kolíku těsně za věncem
      const dlKol = Math.min(o.ts + 2.6 * c.kolik, 0.92 * (o.celni ? 2 * PI * Math.max(1, o.Ri - c.kolik) / o.N2 : 2 * PI * o.R2 / o.N2));
      const kolikP = o.presah > 0 ? M(M(valec(c.kolik / 2, -dlKol / 2, dlKol / 2, 20).rotate([0, 90, 0])).translate([0, 0, hk])) : null;
      if (kolikP) palec = M(palec.subtract(M(M(valec(c.kolik / 2, -dlKol, dlKol, 20).rotate([0, 90, 0])).translate([0, 0, hk]))));
      // osa palce z → v kole: kolmy ζ (posun o s), celni b (radiálně)
      const usad = o.celni ? nas(posun(0, o.R2, -B / 2), [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1]) : posun(0, o.R2, o.s);
      const mista = Array.from({ length: o.N2 }, (_, i) => nas(otoc(-(i + 0.5) * aP), usad));
      pridej(palec, { jmeno: 'palec', nazev: o.kulaty ? 'Kolík palečného kola' : 'Palec', skupina: 'kolo', drevo: c.drevo, kusy: mista, posun: [0, 0, 1.4 * (o.hloubka + o.presah)], vlastniOsa: true });
      if (kolikP) pridej(kolikP, { jmeno: 'kolik_palce', nazev: 'Zajišťovací kolík palce', skupina: 'kolo', drevo: 'akat', kusy: mista, posun: [0, 0, -0.9 * o.p], vlastniOsa: true });

      /* ---------- dlaby ---------- */
      const dlab0 = o.kulaty ? valec(t0, -o.s - o.hloubka - (o.slepy ? 0 : 1), -o.s + 1, 40) : kvadr(-o.ts / 2, o.ts / 2, -o.bs / 2, o.bs / 2, -o.s - o.hloubka - (o.slepy ? 0 : 1), -o.s + 1);
      const dlaby = mista.map(m => M(dlab0.transform(m)));

      /* ---------- kolo ---------- */
      if (o.loukote) {
        const r = o.ram, prstenec = (z0, z1) => M(valec(o.Ro, z0, z1, kruhN).subtract(valec(o.Ri, z0 - 1, z1 + 1, kruhN)));
        // ramena
        const tram = (x0, delsi, hore) => {   // trám podél b, osa v a = x0; „hore“ = v křížení zůstává přední polovina
          let t = M(kvadr(x0 - r.S / 2, x0 + r.S / 2, -o.Ro, o.Ro, -B, -B + r.T).intersect(valec(o.Ro, -B - 1, 1, kruhN)));
          const rez = [];
          if (r.zap < r.T - 0.01) for (const z of [-1, 1]) rez.push(kvadr(x0 - r.S, x0 + r.S, z > 0 ? r.odX : -o.Ro - 5, z > 0 ? o.Ro + 5 : -r.odX, -B + r.zap, -B + r.T + 5));
          for (const y of r.typ === 'objimka' ? [-r.osa, r.osa] : [0]) rez.push(kvadr(x0 - r.S, x0 + r.S, y - r.S / 2, y + r.S / 2, hore ? -B - 5 : -B + r.T / 2, hore ? -B + r.T / 2 : -B + r.T + 5));
          return minus(t, rez);
        };
        const osy = r.typ === 'objimka' ? [-r.osa, r.osa] : [0], ramena = [];
        for (const x of osy) ramena.push({ t: tram(x, 0, false), smer: 'a' });
        for (const x of osy) ramena.push({ t: M(tram(x, 0, true).rotate([0, 0, 90])), smer: 'b' });
        // nástroje pro ubírání přesahují líc věnce, ať nevznikají splývající plochy
        const plat = osy.flatMap(x => [1, -1].map(z => kvadr(x - r.S / 2, x + r.S / 2, z > 0 ? r.odX : -o.Ro - 5, z > 0 ? o.Ro + 5 : -r.odX, -B - 5, -B + r.zap))).flatMap(x => [x, M(x.rotate([0, 0, 90]))]);
        const kolikyV = o.koliky2.map(q => M(valec(k.kolikD / 2, -B - 5, 5, 20).translate([q.r * Math.sin(q.a), q.r * Math.cos(q.a), 0])));
        ramena.forEach((x, i) => pridej(minus(x.t, dlaby.concat(kolikyV)), { jmeno: 'rameno' + (i + 1), nazev: 'Rameno', skupina: 'kolo', drevo: k.drevo, posun: [0, 0, -(x.smer === 'a' ? 2.6 : 1.4) * o.p], rod: 'rameno' }));
        // loukotě po vrstvách (0 = zadní, do ní se plátují ramena)
        for (let v = 0; v < k.vrstvy; v++) {
          const vr = minus(prstenec(-B + v * o.tv, -B + (v + 1) * o.tv), dlaby.concat(kolikyV, v === 0 ? plat : [])), sp = o.spary[v % 2], n = sp.length;
          for (let j = 0; j < n; j++) {
            const a0 = sp[j] * aP, a1 = (j + 1 < n ? sp[j + 1] : sp[0] + o.N2) * aP, vys = [[0, 0]], m = Math.max(2, Math.ceil((a1 - a0) / 0.3));
            for (let i = m; i >= 0; i--) { const u = a0 + (a1 - a0) * i / m; vys.push([2 * o.Ro * Math.sin(u), 2 * o.Ro * Math.cos(u)]); }
            pridej(M(vr.intersect(hranol(vys, -B - 1, 1))), { jmeno: `loukot_${v + 1}_${j + 1}`, nazev: 'Loukoť', skupina: 'kolo', drevo: k.drevo, posun: [0, 0, 0.75 * o.p * v], rod: 'loukot', vrstva: v, palcu: Math.round((a1 - a0) / aP), odstin: (j + v) % 2 });
          }
        }
        const kv = valec(k.kolikD / 2, -B, 0, 20);
        pridej(kv, { jmeno: 'kolik_vence', nazev: 'Kolík věnce', skupina: 'kolo', drevo: 'akat', kusy: o.koliky2.map(q => posun(q.r * Math.sin(q.a), q.r * Math.cos(q.a), 0)), posun: [0, 0, 3 * o.p] });
        // zaklínování / vložky
        if (r.typ === 'objimka') {
          const kl = k.klin, [z0, z1] = r.klinZ, x0 = r.sedlo / 2, uzky = 0.32 * kl;
          const klin = body => M(M(M(M(new CrossSection([body])).extrude(r.klinB)).translate([0, 0, -r.klinB / 2])).rotate([90, 0, 0]));   // (x, z) → (a, ζ)
          const A = klin([[x0, z0], [x0 + uzky, z0], [x0 + kl - uzky, z1], [x0, z1]]), C = klin([[x0 + uzky, z0], [x0 + kl, z0], [x0 + kl, z1], [x0 + kl - uzky, z1]]);
          const ks = [0, 1, 2, 3].map(i => otoc(i * PI / 2));
          pridej(A, { jmeno: 'klin1', nazev: 'Klín', skupina: 'kolo', drevo: 'akat', kusy: ks, posun: [0, 0, 1.6 * o.p] });
          pridej(C, { jmeno: 'klin2', nazev: 'Klín', skupina: 'kolo', drevo: 'akat', kusy: ks, posun: [0, 0, -4.2 * o.p] });
        } else {
          const vl = kvadr(-r.S / 2, r.S / 2, p.h2.d * 0.02, p.h2.d / 2 + 0.25 * o.p, -B + r.T, -B + 1.5 * r.T);
          // vložky leží nad druhým trámem (podél a)
          pridej(M(vl.rotate([0, 0, 90])), { jmeno: 'vlozka', nazev: 'Vložka dlabu', skupina: 'kolo', drevo: 'akat', kusy: [JEDNA, otoc(PI)], posun: [0, 0, 1.2 * o.p] });
        }
      } else {
        const disk = valec(o.Ro, -B, 0, kruhN);
        pridej(minus(disk, dlaby.concat([hranol(obrysHridele(p.h2), -B - 1, 1)])), { jmeno: 'kotouc', nazev: 'Kotouč kola', skupina: 'kolo', drevo: k.drevo });
      }

      /* ---------- hřídel kola ---------- */
      const lf = o.h2z[1], lb = -o.h2z[0];
      let hr = hranol(obrysHridele(p.h2), -lb, lf);
      if (o.loukote && o.ram.typ === 'pruchozi') {
        const r = o.ram, d = p.h2.d;
        hr = minus(hr, [kvadr(-r.S / 2, r.S / 2, -d, d, -B, -B + r.T), kvadr(-d, d, -r.S / 2, r.S / 2, -B, -B + 1.5 * r.T)]);
      }
      hr = konce(hr, 'h2', obrysHridele(p.h2));
      pridej(hr, { jmeno: 'hridel_kola', nazev: 'Hřídel kola', skupina: 'h2', drevo: K.drevoHridele(p) });
      if (o.st) zelezo('h2', 'cep_kola'); else if (p.h2.tvar !== 'kulaty') { const rc = 0.13 * p.h2.d, zad = valec(rc, -lb - 0.7 * o.p, -lb, 32); pridej(o.h2predni ? M(valec(rc, lf, lf + 0.7 * o.p, 32).add(zad)) : zad, { jmeno: 'cep_kola', nazev: 'Železný čep hřídele', skupina: 'h2', druh: 'kov' }); }

      /* ---------- pastorek ---------- */
      const v2 = o.volna / 2, ce = s.celo, zn = o.celni ? -1 : 1, polC = Array.from({ length: o.N1 }, (_, m) => [o.R1 * Math.sin(2 * PI * m / o.N1), zn * o.R1 * Math.cos(2 * PI * m / o.N1)]);
      const rCelo = o.Rc - o.obruc, dilna = o.koliky ? [1] : [-1, 1], h1obrys = obrysHridele(p.h1);
      const celo = minus(valec(rCelo, 0, ce, kruhN), polC.map(q => M(valec(o.cepD / 2, -1, ce + 1, 40).translate([q[0], q[1], 0]))).concat([hranol(h1obrys, -1, ce + 1)]));
      for (const z of dilna) pridej(M(celo.translate([0, 0, z > 0 ? v2 : -v2 - ce])), { jmeno: z > 0 ? 'celo_horni' : 'celo_dolni', nazev: o.koliky ? 'Kotouč malého kola' : 'Čelo cévníku', skupina: 'past', drevo: s.dreveCela, posun: [0, 0, z * 1.6 * o.p], rod: 'celo' });
      if (o.obruc) {
        const ob = M(valec(o.Rc, 0.25 * ce, 0.75 * ce, kruhN).subtract(valec(rCelo, 0, ce, kruhN)));
        pridej(ob, { jmeno: 'obruc', nazev: 'Obruč', skupina: 'past', druh: 'kov', kusy: dilna.map(z => posun(0, 0, z > 0 ? v2 : -v2 - ce)), posun: [0, 0, 0] });
      }
      let ceva;
      if (o.koliky) ceva = valec(o.r, -v2, v2 + ce, 40);
      else {
        const kon = v2 + ce + o.presahCevy;
        ceva = o.cepD < s.ceva - 0.01 ? M(Manifold.union([valec(o.r, -v2, v2, 40), valec(o.cepD / 2, -kon, kon, 40)])) : valec(o.r, -kon, kon, 40);
      }
      pridej(ceva, { jmeno: 'ceva', nazev: o.koliky ? 'Kolík malého kola' : 'Céva', skupina: 'past', drevo: s.drevo, kusy: polC.map(q => posun(q[0], q[1], 0)), posun: [0, 0, o.koliky ? -1.2 * o.p : 0] });
      pridej(konce(hranol(h1obrys, o.h1z[0], o.h1z[1]), 'h1', h1obrys), { jmeno: 'hridel_pastorku', nazev: 'Hřídel pastorku', skupina: 'h1', drevo: K.drevoHridele(p) });
      if (o.st) { zelezo('h1', 'cep_pastorku'); stolice(); }
      return { dily, sestava: fi => polohy(p, o, fi) };
    } finally { for (const x of odpad) try { x.delete(); } catch (e) { /* už uvolněno */ } }
  }

  /** Hmotnost dřeva a kovu (kg) z objemů těles. */
  function hmotnost(model) {
    let drevo = 0, kov = 0;
    for (const d of model.dily) { const V = d.objem * d.kusy.length / 1e9; if (d.druh === 'kov') kov += V * 7850; else drevo += V * K.DREVA[d.drevo].hustota; }
    return { drevo, kov };
  }
  /** Díly rozepsané do světových souřadnic (export STL / 3MF). */
  function rozepis(model, fi = 0) {
    const S = model.sestava(fi), out = [];
    for (const d of model.dily) {
      const n = d.poz.length / 3, P = new Float32Array(d.poz.length * d.kusy.length), I = new Uint32Array(d.idx.length * d.kusy.length);
      d.kusy.forEach((m, k) => {
        const T = nas(S[d.skupina], m);
        for (let i = 0; i < n; i++) { const x = d.poz[3 * i], y = d.poz[3 * i + 1], z = d.poz[3 * i + 2], q = 3 * (k * n + i); for (let j = 0; j < 3; j++) P[q + j] = T[j] * x + T[4 + j] * y + T[8 + j] * z + T[12 + j]; }
        for (let i = 0; i < d.idx.length; i++) I[k * d.idx.length + i] = d.idx[i] + k * n;
      });
      out.push({ nazev: d.nazev, jmeno: d.jmeno, poz: P, idx: I, barva: d.barva });
    }
    return out;
  }
  const API = { postav, polohy, hmotnost, rozepis, matice: { nas, otoc, posun } };
  if (uzel) module.exports = API; else window.DPREV_STAVBA = API;
})();
