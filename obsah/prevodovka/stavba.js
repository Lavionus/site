/* Převodovka na míru – stavba dílů přes manifold-3d (bez DOM, běží i v node: require('./stavba.js') vrátí jádro s postav).
   postav(wasm, p, {kalibrace}) → {R, dily, tisk, kalibrace, cas}
     dily = vše pro náhled sestavy (kola, skříň, hřídele, ložiska, trubky) – {jmeno, nazev, poz, idx, objem, teles, barva,
            otocit, xy (osa dílu v sestavě; poz je kolem ní), w (otáčky vůči vstupu), druh, tisk (tiskne se?), sestava (v sestavě?)}
     tisk = díly k tisku (kola a dvojkola, spodek, víko, distanční trubky, tištěné hřídele – ty leží naplocho)
   Kola: evolventní obrys z Ozub.pulZubu (obsah/ozubena_kola/jadro.js), šikmé zuby = zkroucený výtah. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const K = uzel ? require('./jadro.js') : window.PREVOD;
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const O = K.Ozub, PI = Math.PI, fmt = K.fmt;
  const deg = r => r * 180 / PI;
  const BARVY = ['#E0A040', '#4F86D9', '#3FAE7A', '#B86AD6', '#D9534F', '#2BB3C0', '#C9A227'];

  const segmenty = r => Math.max(24, Math.min(160, Math.ceil(2 * PI * r / 0.4 / 4) * 4));
  const mat = (ex, ey, ez, t = [0, 0, 0]) => [...ex, 0, ...ey, 0, ...ez, 0, ...t, 1];

  function postav(w, p, volby = {}) {
    const t0 = Date.now();
    const R = K.rozvrh(p);
    if (!R.ok) throw new Error('žádná varianta převodovky nevyhovuje zadání');
    const o = R.o, Sk = R.skrin, v = p.tisk.vule;
    const { Manifold: M, CrossSection: CS, Mesh } = w;
    const smaz = [];
    const k = x => { smaz.push(x); return x; };
    const kruh = (r, x = 0, y = 0, n) => { n = n || segmenty(r); return k(k(CS.circle(r / Math.cos(PI / n), n)).translate([x, y])); };
    const obdelnik = (x0, y0, x1, y1) => k(k(CS.square([x1 - x0, y1 - y0])).translate([x0, y0]));
    const plocha = b => { let s = 0; for (let i = 0, j = b.length - 1; i < b.length; j = i++) s += b[j][0] * b[i][1] - b[i][0] * b[j][1]; return s; };
    const poly = body => k(new CS([plocha(body) < 0 ? body.slice().reverse() : body], 'NonZero'));
    const vysun = (cs, za, zb) => k(k(cs.extrude(zb - za)).translate([0, 0, za]));
    const valec = (r, za, zb, x = 0, y = 0) => vysun(kruh(r, x, y), za, zb);
    const kvadr = (x0, y0, z0, x1, y1, z1) => k(k(M.cube([x1 - x0, y1 - y0, z1 - z0])).translate([x0, y0, z0]));
    const sjednot = a => a.length === 1 ? a[0] : k(M.union(a));
    /** Vodorovná díra (kapka se špičkou k +z, smer = −1 ke −z) podél +X od x0 do x1 ve výšce zc. */
    function diraX(r, zc, x0, x1, smer) {
      const b = G.obrysDiry(r, segmenty(r), p.diry !== 'kruh').map(([a, c]) => [a, zc + smer * c]);
      return k(k(poly(b).extrude(x1 - x0)).transform(mat([0, 1, 0], [0, 0, 1], [1, 0, 0], [x0, 0, 0])));
    }
    /** Díra hřídele (2D, střed v počátku): kruh, D (ploška k +X), šestihran (plochy kolmo k X), pero (drážka k −X). */
    function diraCS(typ, d, vu) {
      const r = (d + vu) / 2;
      if (typ === 'sestihran') {
        const Rv = r / Math.cos(PI / 6), b = [];
        for (let i = 0; i < 6; i++) b.push([Rv * Math.cos(PI / 6 + i * PI / 3), Rv * Math.sin(PI / 6 + i * PI / 3)]);
        return poly(b);
      }
      if (typ === 'D') { const f = 0.9 * d + vu - r; return k(kruh(r).intersect(obdelnik(-r - 1, -r - 1, Math.min(r - 0.2, f), r + 1))); }
      if (typ === 'pero') { const pr = K.pero(d); if (pr) return k(kruh(r).add(obdelnik(-r - pr.t2, -(pr.b + vu) / 2, 0, (pr.b + vu) / 2))); }
      return kruh(r);
    }

    try {
      const dily = [], tisk = [];
      const sit = (m0, jmeno, nazev, barva, x = {}) => {
        const m = k(m0.simplify(1e-4));
        const st = m.status();
        if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
        if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
        const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties;
        const poz = new Float32Array(vp.length / np * 3);
        for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
        const teles = m.decompose().map(k).filter(y => y.volume() > 1e-3).length;
        return Object.assign({ jmeno, nazev, poz, idx: new Uint32Array(mesh.triVerts), objem: m.volume(), teles, barva, otocit: false, xy: [0, 0], w: 0, tisk: true, sestava: true }, x);
      };

      /* ---------- kola a dvojkola ---------- */
      for (const d of R.dily) {
        const casti = [];
        for (const kk of d.kola) {
          const mt = kk.m / Math.cos(o.beta);
          const g = O.pulZubu({ z: kk.z, mt, at: o.at, xm: kk.x * kk.m, hc: 1.25 * kk.m, rho: 0.38 * kk.m, jt: p.kola.vule, ra: kk.ra, tol: 0.006 * kk.m });
          const rate = o.beta ? kk.ruka * Math.tan(o.beta) / kk.r : 0;   // rad / mm
          // fáze platí ve spodní rovině stupně; protažené kolo začíná níž
          const f0 = kk.faze - rate * (kk.zr0 - kk.z0);
          const c = Math.cos(f0), s = Math.sin(f0);
          const ob = O.obrysZPulky(g.pul, kk.z).map(([x, y]) => [c * x - s * y, s * x + c * y]);
          // ozubení přesně v rozsahu kola – zuby nesmí přesáhnout do roviny, kde zabírá protikolo
          casti.push(k(k(poly(ob).extrude(kk.z1 - kk.z0, o.beta ? Math.max(2, Math.ceil((kk.z1 - kk.z0) / 0.6)) : 0, deg(rate * (kk.z1 - kk.z0)))).translate([0, 0, kk.z0])));
        }
        // dvojkolo: spojovací krček uvnitř pat obou kol (bez přesahu zubů přes rozhraní)
        if (d.kola.length === 2) {
          const zj = Math.min(d.kola[0].z1, d.kola[1].z1);
          casti.push(valec(Math.min(...d.kola.map(x => x.rf)) - 0.3, zj - 0.3, zj + 0.3));
        }
        if (d.naboj) {
          // náboj přesně od čela kola; spojení tenkým krčkem uvnitř paty zubů (náboj může být širší než pastorek)
          const kolo = d.kola[0], s0 = d.naboj.strana > 0, rk = Math.min(d.naboj.r, kolo.rf - 0.2);
          casti.push(valec(d.naboj.r, d.naboj.z0, d.naboj.z1));
          casti.push(s0 ? valec(rk, d.naboj.z0 - 0.3, d.naboj.z0 + 0.3) : valec(rk, d.naboj.z1 - 0.3, d.naboj.z1 + 0.3));
        }
        let t = sjednot(casti);
        t = k(t.subtract(vysun(diraCS(d.dira, d.d, v), d.z0 - 1, d.z1 + 1)));
        if (d.naboj) {
          const S3 = K.ZAVITY.M3, zs = (d.naboj.z0 + d.naboj.z1) / 2, rD = (d.d + v) / 2;
          const smer = d.otocit ? -1 : 1;                                     // kapka špičkou nahoru v tiskové poloze
          t = k(t.subtract(diraX((S3.d + 0.3) / 2, zs, 0, d.naboj.r + 1, smer)));
          const xn = rD + 0.8 + (S3.mH + v) / 2, e = (S3.s + v) / Math.cos(PI / 6), hm = (S3.s + v) / 2;
          const [za, zb] = d.naboj.strana > 0 ? [zs - hm, d.naboj.z1 + 1] : [d.naboj.z0 - 1, zs + hm];   // štěrbina z čela náboje
          t = k(t.subtract(kvadr(xn - (S3.mH + v) / 2, -e / 2, za, xn + (S3.mH + v) / 2, e / 2, zb)));
        }
        const barva = BARVY[d.s % BARVY.length];
        const dil = sit(t, d.jmeno, d.nazev, barva, { otocit: d.otocit, xy: d.xy, w: d.w, druh: 'kolo' });
        dily.push(dil); tisk.push(dil);
      }

      /* ---------- hřídele, ložiska, trubky (náhled) a tištěné hřídele ---------- */
      const sestihranTisk = p.hridel.material === 'tisk' && p.hridel.prenos === 'sestihran';
      for (const h of R.hridele) {
        const role = { vstup: 'vstupní', vystup: 'výstupní', mezi: 'mezi' }[h.role];
        const jm = h.role === 'mezi' ? `Mezihřídel ${h.s}` : `Hřídel ${role}`;
        const tvar = sestihranTisk ? 'sestihran' : 'D';
        let tyc;
        if (p.hridel.material === 'tisk') {
          const r = h.d / 2;
          if (tvar === 'sestihran') {
            // šestihran (klíč = d) mezi ložisky, kruhové čepy Ø d v ložiskách a na přesahu
            const lz = R.loziska.filter(l => l.s === h.s);
            const zi0 = Math.max(h.z0, ...lz.filter(l => l.strana === 'dno').map(l => l.z1)), zi1 = Math.min(h.z1, ...lz.filter(l => l.strana === 'viko').map(l => l.z0));
            const Rv = r / Math.cos(PI / 6), b = [];
            for (let i = 0; i < 6; i++) b.push([Rv * Math.cos(PI / 6 + i * PI / 3), Rv * Math.sin(PI / 6 + i * PI / 3)]);
            tyc = k(valec(r, h.z0, h.z1).add(vysun(poly(b), zi0, zi1)));
          } else tyc = vysun(diraCS('D', h.d, 0), h.z0, h.z1);
        } else tyc = valec(h.d / 2, h.z0, h.z1);
        dily.push(sit(tyc, 'tyc_' + h.s, jm, p.hridel.material === 'tisk' ? '#8FA3BF' : '#B8BEC8', { xy: h.xy, w: h.w, druh: 'tyc', tisk: false }));
        if (p.hridel.material === 'tisk') {
          // tisk naplocho: osa podél X, ploška (D) / plocha šestihranu dolů
          const L = h.z1 - h.z0;
          let leh = k(tyc.translate([0, 0, -h.z0]));
          leh = k(leh.transform(mat([0, 0, -1], [0, 1, 0], [1, 0, 0])));        // (x,y,z) → (z, y, −x): ploška D (+X) dolů
          const dil = sit(leh, 'hridel_' + h.s, `${jm} – tištěná Ø ${fmt(h.d, 2)} × ${fmt(L, 1)}`, '#8FA3BF', { druh: 'hridel', sestava: false });
          tisk.push(dil);
        }
      }
      for (const l of R.loziska) {
        const L = l.l;
        if (L.pouzdro) continue;
        const kr = k(valec(L.D / 2, l.z0, l.z1).subtract(valec(L.d / 2 + 0.05, l.z0 - 1, l.z1 + 1)));
        dily.push(sit(kr, `loz_${l.s}_${l.strana}_${l.z0.toFixed(1)}`, `Ložisko ${L.o}`, '#9AA3AE', { xy: l.xy, w: 0, druh: 'lozisko', tisk: false }));
      }
      R.trubky.forEach((t, i) => {
        const vn = sestihranTisk ? t.d / 2 / Math.cos(PI / 6) + v / 2 : (t.d + v) / 2;
        const tr = k(valec(t.d / 2 + t.t, t.z0 + 0.05, t.z1 - 0.05).subtract(valec(vn, t.z0 - 1, t.z1 + 1)));
        const L = t.z1 - t.z0 - 0.1;
        const dil = sit(tr, 'trubka_' + (i + 1), `${L < 2.5 ? 'Podložka' : 'Distanční trubka'} Ø ${fmt(t.d + 2 * t.t, 1)} × ${fmt(L, 1)} (hřídel ${t.s})`, '#7FB6A0', { xy: t.xy, w: t.w, druh: 'trubka' });
        dily.push(dil); tisk.push(dil);
      });

      /* ---------- skříň: spodek ---------- */
      const S = K.ZAVITY[p.skrin.sroub], sr = K.delkaSroubu(R, p);
      const rUl = l => (l.d + 0.45 * (l.D - l.d)) / 2;                    // odlehčení pod vnitřním kroužkem
      const kapsy = strana => {
        const g = new Map();
        for (const l of R.loziska.filter(x => x.strana === strana)) {
          const kl = l.s + '';
          const x = g.get(kl) || { l: l.l, xy: l.xy, z0: Infinity, z1: -Infinity, s: l.s };
          x.z0 = Math.min(x.z0, l.z0); x.z1 = Math.max(x.z1, l.z1); g.set(kl, x);
        }
        return [...g.values()];
      };
      const hridelVen = (s, kam) => R.hridele.some(h => h.s === s && h.vycniva === kam);
      {
        const casti = [kvadr(Sk.xo0, Sk.yo0, 0, Sk.xo1, Sk.yo1, Sk.zL)];
        let t = k(casti[0].subtract(kvadr(Sk.xi0, Sk.yi0, Sk.zF, Sk.xi1, Sk.yi1, Sk.zL + 1)));
        const pridej = [];
        for (const x of kapsy('dno')) pridej.push(valec(o.rBoss(x.l), Sk.zF - 0.01, Sk.zBossF, x.xy[0], x.xy[1]));
        for (const [x, y] of Sk.ucha) pridej.push(valec(o.rUcho, 0, Sk.zL, x, y));
        const tp = Math.max(Sk.zF + 1, 4);
        if (Sk.montaz === 'patky') { pridej.push(kvadr(Sk.xo0 - Sk.lp, Sk.yo0, 0, Sk.xo0 + 0.01, Sk.yo1, tp)); pridej.push(kvadr(Sk.xo1 - 0.01, Sk.yo0, 0, Sk.xo1 + Sk.lp, Sk.yo1, tp)); }
        t = sjednot([t, ...pridej]);
        // kapsy ložisek / pouzdra
        for (const x of kapsy('dno')) {
          const [cx, cy] = x.xy, L = x.l;
          if (L.pouzdro) {
            t = k(t.subtract(valec((L.d + p.ulozeni.vulePouzdra) / 2, hridelVen(x.s, 'dole') ? -1 : x.z0, Sk.zBossF + 1, cx, cy)));
          } else {
            t = k(t.subtract(valec((L.D + p.ulozeni.vule) / 2, x.z0, Sk.zBossF + 1, cx, cy)));
            t = k(t.subtract(valec(rUl(L), hridelVen(x.s, 'dole') ? -1 : x.z0 - 0.6, x.z0 + 0.01, cx, cy)));
          }
        }
        // šrouby: díra, šestihranná kapsa matice zespodu
        const e = (S.s + v) / Math.cos(PI / 6);
        const hex = (x, y) => { const b = []; for (let i = 0; i < 6; i++) b.push([x + e / 2 * Math.cos(i * PI / 3), y + e / 2 * Math.sin(i * PI / 3)]); return poly(b); };
        for (const [x, y] of Sk.ucha) {
          t = k(t.subtract(valec((S.dira) / 2, -1, Sk.zL + 1, x, y)));
          t = k(t.subtract(vysun(hex(x, y), -1, sr.kapsa)));
        }
        if (Sk.montaz === 'patky') {
          const q = Math.min(8, (Sk.yo1 - Sk.yo0) / 4);
          for (const x of [Sk.xo0 - Sk.lp / 2, Sk.xo1 + Sk.lp / 2]) for (const y of [Sk.yo0 + q, Sk.yo1 - q]) t = k(t.subtract(valec(S.dira / 2 + 0.25, -1, tp + 1, x, y)));
        }
        const dil = sit(t, 'skrin_spodek', 'Skříň – spodek', '#8A96A8', { druh: 'skrin' });
        dily.push(dil); tisk.push(dil);
      }
      /* ---------- skříň: víko ---------- */
      {
        const V = Sk.V, zL = Sk.zL;
        const casti = [kvadr(Sk.xo0, Sk.yo0, zL, Sk.xo1, Sk.yo1, V)];
        if (Sk.montaz === 'priruba') casti.push(kvadr(Sk.xo0 - Sk.lf, Sk.yo0 - Sk.lf, V - o.tf, Sk.xo1 + Sk.lf, Sk.yo1 + Sk.lf, V));
        for (const [x, y] of Sk.ucha) casti.push(valec(o.rUcho, zL, V, x, y));
        for (const x of kapsy('viko')) casti.push(valec(o.rBoss(x.l), Sk.zLB, zL + 0.01, x.xy[0], x.xy[1]));
        // límec do stěn spodku (vystředění víka)
        const hl = Math.min(2, Sk.zL - Sk.zLB), m0 = 0.25, tl = 1.2;
        if (hl > 0.4) {
          let lim = k(kvadr(Sk.xi0 + m0, Sk.yi0 + m0, zL - hl, Sk.xi1 - m0, Sk.yi1 - m0, zL + 0.01).subtract(kvadr(Sk.xi0 + m0 + tl, Sk.yi0 + m0 + tl, zL - hl - 1, Sk.xi1 - m0 - tl, Sk.yi1 - m0 - tl, zL + 1)));
          for (const [x, y] of Sk.ucha) lim = k(lim.subtract(valec(o.rUcho + 0.4, zL - hl - 1, zL + 1, x, y)));
          casti.push(lim);
        }
        let t = sjednot(casti);
        for (const x of kapsy('viko')) {
          const [cx, cy] = x.xy, L = x.l, ven = hridelVen(x.s, 'nahore');
          if (L.pouzdro) t = k(t.subtract(valec((L.d + p.ulozeni.vulePouzdra) / 2, Sk.zLB - 1, ven ? V + 1 : x.z1, cx, cy)));
          else {
            t = k(t.subtract(valec((L.D + p.ulozeni.vule) / 2, Sk.zLB - 1, x.z1, cx, cy)));
            t = k(t.subtract(valec(rUl(L), x.z1 - 0.01, ven ? V + 1 : x.z1 + 0.6, cx, cy)));
          }
        }
        for (const [x, y] of Sk.ucha) t = k(t.subtract(valec(S.dira / 2, zL - 3, V + 1, x, y)));
        if (Sk.montaz === 'priruba') {
          const xm = (Sk.xo0 + Sk.xo1) / 2, ym = (Sk.yo0 + Sk.yo1) / 2, a = Sk.lf / 2;
          for (const [x, y] of [[xm, Sk.yo0 - a], [xm, Sk.yo1 + a], [Sk.xo0 - a, ym], [Sk.xo1 + a, ym]]) t = k(t.subtract(valec(S.dira / 2 + 0.25, V - o.tf - 1, V + 1, x, y)));
        }
        const dil = sit(t, 'skrin_viko', 'Skříň – víko', '#A3AFBF', { druh: 'viko', otocit: true });
        dily.push(dil); tisk.push(dil);
      }

      /* ---------- kalibrační vzorek ---------- */
      const kalibrace = volby.kalibrace ? postavKalibraci() : [];
      function postavKalibraci() {
        const out = [], krok = p.tisk.krok, h = 5, rozestup = 4;
        // otvory kol: každá kombinace (profil, průměr) zvlášť, 3 díry s vůlí −krok / 0 / +krok; počet důlků = číslo
        const druhy = [];
        for (const d of R.dily) if (!druhy.some(x => x.dira === d.dira && x.d === d.d)) druhy.push({ dira: d.dira, d: d.d });
        let y = 0, casti = [], diry = [];
        const sirka = 3 * (Math.max(...druhy.map(x => x.d)) + 2 * rozestup + 2) + 6;
        for (const dr of druhy) {
          const rr = dr.d / 2 + rozestup;
          casti.push(kvadr(0, y, 0, sirka, y + 2 * rr + 4, h));
          for (let i = 0; i < 3; i++) {
            const cx = (i + 0.5) * sirka / 3, cy = y + rr + 2;
            diry.push(k(vysun(diraCS(dr.dira, dr.d, v + (i - 1) * krok), -1, h + 1).translate([cx, cy, 0])));
            for (let j = 0; j <= i; j++) diry.push(valec(0.6, h - 0.6, h + 1, cx - 2 + 2 * j, y + 1.4));
          }
          y += 2 * rr + 4;
        }
        let t = sjednot(casti);
        for (const x of diry) t = k(t.subtract(x));
        out.push(sit(t, 'kal_diry', `Kalibrace – otvory kol (vůle ${fmt(v - krok, 2)} / ${fmt(v, 2)} / ${fmt(v + krok, 2)})`, BARVY[0], { druh: 'kalibrace' }));
        // sedla ložisek (nebo pouzdra)
        const loz = [];
        for (const l of R.loziska) if (!loz.some(x => x.o === l.l.o && x.d === l.l.d)) loz.push(l.l);
        y = 0; casti = []; diry = [];
        const Dmax = Math.max(...loz.map(l => (l.pouzdro ? l.d : l.D)));
        const sir2 = 3 * (Dmax + 8) + 4;
        for (const L of loz) {
          const pr = (L.pouzdro ? L.d : L.D) / 2 + 4, hh = L.pouzdro ? 8 : L.B + 1.4;
          casti.push(kvadr(0, y, 0, sir2, y + 2 * pr, hh));
          for (let i = 0; i < 3; i++) {
            const cx = (i + 0.5) * sir2 / 3, cy = y + pr;
            if (L.pouzdro) diry.push(valec((L.d + p.ulozeni.vulePouzdra + (i - 1) * krok) / 2, -1, hh + 1, cx, cy));
            else { diry.push(valec((L.D + p.ulozeni.vule + (i - 1) * krok) / 2, hh - L.B, hh + 1, cx, cy)); diry.push(valec(rUl(L), -1, hh, cx, cy)); }
            for (let j = 0; j <= i; j++) diry.push(valec(0.6, hh - 0.6, hh + 1, cx - 2 + 2 * j, y + 1.6));
          }
          y += 2 * pr;
        }
        t = sjednot(casti);
        for (const x of diry) t = k(t.subtract(x));
        out.push(sit(t, 'kal_loziska', `Kalibrace – sedla ${loz.map(l => l.pouzdro ? 'pouzder Ø ' + fmt(l.d, 1) : l.o).join(', ')}`, BARVY[1], { druh: 'kalibrace' }));
        return out;
      }
      return { R, dily, tisk, kalibrace, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Díly sestavy v poloze: kolo osy pootočené o w·φ, posun do osy; rozlozit = rozložený pohled (víko a díly nahoru). */
  function sestava(model, fi = 0, volby = {}) {
    const out = [], V = model.R.skrin.V;
    for (const d of model.dily) {
      if (!d.sestava) continue;
      if (volby.bezVika && d.druh === 'viko') continue;
      const a = d.w * fi, c = Math.cos(a), s = Math.sin(a), P = new Float32Array(d.poz.length);
      let dz = 0;
      if (volby.rozlozit) dz = d.druh === 'viko' ? V * 1.1 + 25 : d.druh === 'skrin' ? 0 : 12 + 0.35 * V;
      for (let i = 0; i < P.length; i += 3) {
        const x = d.poz[i], y = d.poz[i + 1];
        P[i] = c * x - s * y + d.xy[0]; P[i + 1] = s * x + c * y + d.xy[1]; P[i + 2] = d.poz[i + 2] + dz;
      }
      out.push(Object.assign({}, d, { poz: P, xy: [0, 0], w: 0 }));
    }
    return out;
  }

  K.postav = postav;
  K.sestava = sestava;
  if (uzel) module.exports = K;
})();
