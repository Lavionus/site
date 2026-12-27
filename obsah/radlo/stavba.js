/* Rádlo na těsto – stavba dílů přes manifold-3d (bez DOM, běží i v node). Volá ji jadro.js: RADLO.postav(w, p, volby).
   Nástroje (vytažení s hranami, síť, text) sdílí s vymackavac_tuby/stavba.js. Všechny díly vznikají v tiskové poloze bez podpor:
   - kolečko naplocho rovnou stranou dolů; vlna břitu se zvedá kuželem 45° od podložky (převis je všude právě 45°),
   - vidlice s rukojetí i rameno kružítka naležato, díry os vodorovně (kapka / kruh podle p.diry),
   - čep naležato na zploštělé straně (0,7 poloměru pod osou → boky do 45°), vrstvy vedou podél čepu,
   - krytka, rozpěrky a pata nastojato. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const S = uzel ? require('../vymackavac_tuby/stavba.js') : window.VYTU_STAVBA;
  const { sit, preved, ROT, svetlejsi, segmenty } = S;
  const TAU = 2 * Math.PI, ZPLOST = 0.7;
  const KONTEXT = { testo: '#E2C48F', kov: '#9AA1AB', kal: '#2EAD5B' };

  /* ---------------- kolečko ---------------- */
  /** Průběh břitu: φ = 0…1 v jedné vlně → zdvih 0…1 (vlnka = kosinus, cik-cak = trojúhelník). */
  const zdvih = (typ, f) => (typ === 'vlnka' ? 0.5 - 0.5 * Math.cos(TAU * f) : typ === 'cikcak' ? 1 - Math.abs(2 * f - 1) : 0);
  /** Sloupce po obvodu: [{a: úhel, H: zdvih v mm, r: poloměr břitu}]. */
  function sloupce(p, k) {
    const out = [];
    if (k.typ === 'perforace') {
      const q = p.ostri.mustek / k.lambda, ep = Math.min(0.02, q / 8), z = 1 - q, nd = Math.max(5, Math.ceil((k.lambda - p.ostri.mustek) / 1.5));   // můstek měřený v půlce hloubky = zadaný
      for (let i = 0; i < k.vln; i++) for (const [f, dole] of [...Array.from({ length: nd + 1 }, (_, j) => [ep + (z - 2 * ep) * j / nd, 0]), [z + ep, 1], [z + q / 2, 1], [1 - ep, 1]]) out.push({ a: TAU * (i + f) / k.vln, H: 0, r: k.R - (dole ? k.hPerf : 0) });
      return out;
    }
    const zebra = k.zatav && k.zeb ? k.nz * 8 : 0;
    const nu = k.vln || 1, m = k.vln ? Math.max(k.typ === 'cikcak' ? 8 : 16, 2 * Math.ceil(zebra / nu / 2)) : Math.max(segmenty(k.R), 96, zebra);
    for (let i = 0; i < nu * m; i++) out.push({ a: TAU * i / (nu * m), H: k.H * zdvih(k.typ, (i % m) / m), r: k.R });
    return out;
  }
  /** Uzavřený profil (r, z) jednoho sloupce proti směru hodinových ručiček; počet bodů je pro všechny sloupce stejný. */
  function profil(k, s, ro) {
    const b = [[ro + 0.4, 0]], sch = k.Th - k.T > 0.05;
    if (k.zatav) {
      const Rc = k.Rc - k.zeb * (0.5 - 0.5 * Math.cos(k.nz * s.a));
      b.push([Rc - 0.4, 0], [Rc, 0.4], [Rc, k.c], [k.R, k.z0 + s.H], [k.R, k.z0 + s.H + k.e], [Rc, k.zB], [Rc, k.T - 0.4], [Rc - 0.4, k.T]);
    } else {
      const zd = k.h0 + s.H;
      const horni = zd + k.e + (k.T - zd - k.e) * (k.R - s.r) / (k.R - k.Rb);
      b.push([s.r - zd, 0], [s.r, zd], [s.r, horni], [k.Rb, k.T]);
    }
    if (sch) b.push([k.rn2, k.T], [k.rn, k.Th]);
    b.push([ro + 0.4, k.Th], [ro, k.Th - 0.4], [ro, 0.4]);
    return b;
  }
  function postavKolo(N, p, o) {
    const k = o.k, sl = sloupce(p, k), n = sl.length, ro = k.rb / Math.cos(Math.PI / Math.min(n, 96));
    const poz = [], tri = [];
    let m = 0;
    for (const s of sl) { const b = profil(k, s, ro); m = b.length; for (const [r, z] of b) poz.push(r * Math.cos(s.a), r * Math.sin(s.a), z); }
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      const a = i * m + j, b = ((i + 1) % n) * m + j, c = ((i + 1) % n) * m + (j + 1) % m, d = i * m + (j + 1) % m;
      tri.push(a, b, c, a, c, d);
    }
    return N.kk(N.M.ofMesh(new N.w.Mesh({ numProp: 3, vertProperties: new Float32Array(poz), triVerts: new Uint32Array(tri) })));
  }

  /* ---------------- osa ---------------- */
  /** Průřez čepu (u, v): kruh r seříznutý ve v = −0,7·r; odsaz = vůle na stranu. */
  function prurezCepu(N, r, odsaz = 0) {
    const R = r + odsaz;
    return N.kk(N.kruh(R, 0, 0, Math.max(48, segmenty(R))).intersect(N.obdelnik(-R - 1, -ZPLOST * r - odsaz, R + 1, R + 1)));
  }
  /** Čep podél x: hlava 0…hlT, dřík dál o délku L; leží zploštělou stranou na podložce. */
  function postavCep(N, o, L) {
    const r = o.d / 2, zc = ZPLOST * r, x1 = o.hlT + L, cs = N.kk(prurezCepu(N, r).translate([0, zc]));
    const hlava = N.kk(N.kruh(o.hlR, 0, zc, 64).intersect(N.obdelnik(-o.hlR - 1, 0, o.hlR + 1, 4 * o.hlR)));
    const spic = N.kk(N.kk(cs.offset(-0.6, 'Miter')).translate([0, -0.6]));          // náběh konce, spodní plocha zůstává na podložce
    return N.spoj([N.vysunX(hlava, 0, o.hlT), N.vysunX(cs, 0, x1 - 0.8), N.kk(N.M.hull([N.vysunX(cs, x1 - 0.81, x1 - 0.8), N.vysunX(spic, x1 - 0.01, x1)]))]);
  }
  /** Díra krytky: zploštělá strana k +y (v sestavě míří dolů jako u čepu). */
  const diraKrytky = (N, o, vule) => N.kk(prurezCepu(N, o.d / 2, vule / 2).rotate(180));
  function postavKrytku(N, o, p) {
    const m = N.hrany(S.sestiuhelnik(N, o.krS), 0, o.krT, { druh: 'srazeni', r: 0.6 }, { druh: 'srazeni', r: 0.4 });
    return N.rozdil(m, [N.vysunZ(diraKrytky(N, o, p.osa.vuleKrytky), -1, o.krT + 1)]);
  }
  function postavRozperku(N, o) {
    const re = Math.min(o.k.rn, o.rh + 3), L = o.v.rozperka;
    return N.vysunZ(N.kk(N.kruh(re).subtract(N.kruh(o.rh, 0, 0, 64))), 0, L);
  }

  /** Hrany podle projektu, nejvýš tak velké, aby zaoblení svislých rohů nesmazalo stěnu tloušťky „stena“. */
  function hrany(N, p, stena, nazev) {
    const rMax = Math.max(0.2, Math.floor((stena / 2 - 0.25) / 1.3 * 20) / 20);
    if (p.hrany.druh !== 'zadne' && p.hrany.r > rMax + 0.05) N.omezeni.push({ nazev, chteno: p.hrany.r, je: rMax });
    return S.hranyP(p, rMax);
  }

  /* ---------------- vidlice s rukojetí ---------------- */
  function postavVidlici(N, K, p, o) {
    const v = o.v, r = p.rukojet, L = v.L, ob = [], dolu = [];
    // obrys rukojeti: boky podle pulSirka, konec elipsa
    const he = K.pulSirka(p, L), se = L - he;
    for (let i = 0; i <= 40; i++) { const s = -2 + (se + 2) * i / 40; ob.push([v.x0 - s, K.pulSirka(p, s)]); dolu.push([v.x0 - s, -K.pulSirka(p, s)]); }
    const hs = K.pulSirka(p, se);
    for (let i = 1; i < 24; i++) { const a = Math.PI * i / 24; ob.push([v.x0 - se - (L - se) * Math.sin(a), hs * Math.cos(a)]); }
    const h0 = K.pulSirka(p, 0), Ln = Math.max(5, (v.B / 2 - h0) * 0.9);
    let cs = N.sjednot2([
      N.kk(N.poly(ob.concat(dolu.reverse()).reverse())),
      N.obdelnik(v.x0, v.g / 2, v.rt, v.B / 2), N.obdelnik(v.x0, -v.B / 2, v.rt, -v.g / 2),
      N.kk(N.CS.hull([N.obdelnik(v.x0, -v.B / 2, -v.xs, v.B / 2), N.obdelnik(v.x0 - Math.min(Ln, 0.6 * L), -h0, v.x0, h0)])),
    ]);
    if (r.oko) cs = N.kk(cs.subtract(N.kruh(r.okoD / 2, v.xk + r.okoD / 2 + 4.5, 0, 48)));
    const hp = hrany(N, p, r.oko ? Math.min(v.a, Math.max(1, K.stenaOka(p))) : v.a, 'Vidlice s rukojetí');
    let m = N.hrany(cs, 0, v.t, hp.hore, hp.dole, 'Vidlice s rukojetí');
    // špičky ramen sražené 45°, aby nedrhly o těsto
    const x9 = v.xk - 5;
    m = N.kk(N.M.intersection([m, N.vysunY(N.poly([[x9, 0], [v.rt - v.cs, 0], [v.rt, v.cs], [v.rt, v.t - v.cs], [v.rt - v.cs, v.t], [x9, v.t]]), -v.B, v.B)]));
    m = N.rozdil(m, [N.vysunY(S.diraCS(N, o.rh, 0, v.t / 2, p.diry !== 'kruh'), -v.B, v.B)]);
    const st = v.x0 - K.textPro(p).stred;
    return S.textNaPlochu(N, K, p, m, v.t, (u, y, w, h) => [st + u - w / 2, y - h / 2]);
  }

  /* ---------------- kružítko ---------------- */
  function postavRameno(N, K, p, o) {
    const c = o.c, hp = hrany(N, p, (c.w - c.oknoW) / 2, 'Rameno'), w2 = c.w / 2;
    let cs = N.sjednot2([N.obdelnik(c.xe + Math.min(w2, 8), -w2, c.xF, w2), S.zaoblObd(N, c.xe, -w2, Math.min(c.xe + 40, c.xF), w2, Math.min(w2 - 0.1, 12))]);
    cs = N.kk(cs.subtract(S.zaoblObd(N, c.xw, -c.oknoW / 2, c.xF - c.pl, c.oknoW / 2, 1)));
    let m = N.hrany(cs, 0, c.t, hp.hore, hp.dole, 'Rameno');
    if (p.kruz.knoflik) m = N.spoj([m, N.hrany(N.kruh(c.rKnof, c.xKnof, 0), c.t - 2, c.t + 20, { druh: 'zaobleni', r: 2.5 }, null)]);
    const rez = [N.vysunX(S.diraCS(N, o.rh, 0, c.t / 2, p.diry !== 'kruh'), c.xF - c.pl - 1, c.xF + 1)];
    for (const d of c.prumery) rez.push(N.vysunZ(N.kruh(c.rd, -d / 2, 0, 64), -1, c.t + 1));
    m = N.rozdil(m, rez);
    // průměry vedle děr
    const y0 = c.rd + 1.4, h = c.cisH, P2 = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
    if (h >= 2.4) {
      const max = p.kruz.krok / 2 - 1.8, texty = c.prumery.map(d => K.fmt(d, 0));
      const sir = Math.max(...texty.map(t => P2.text(t, h).sirka)), hh = Math.min(h, h * max / sir);
      if (hh >= 2.4) m = S.cislaNaPlochu(N, K, m, texty, hh, c.t, i => (u, y, w) => [-c.prumery[i] / 2 + u - w / 2, y0 + y]);
    }
    return m;
  }
  function postavPatu(N, p, o) {
    const c = o.c, R = p.kruz.pata / 2, rs = Math.min(c.rp + 3, R), hs = Math.max(c.hs, 4), zt = hs + c.t + 0.5 + c.uchop;
    const zk = Math.min(hs - 0.5, 2.4 + (R - rs) * 0.4);               // kužel z desky k osazení
    const pr = N.poly([[0, 0], [R - 0.4, 0], [R, 0.4], [R, 2.4], [rs, zk], [rs, hs], [c.rp, hs], [c.rp, zt - 1], [c.rp - 1, zt], [0, zt]]);
    return N.kk(pr.revolve(96));
  }

  /* ---------------- kalibrace ---------------- */
  function kalibrace(N, K, p, o) {
    const vys = [], R = K.kalibrace(p);
    const dej = (m, jmeno, nazev, rada, b, pozn) => vys.push(Object.assign(sit(N.kk, m, jmeno, nazev, b), { rada, pozn }));
    for (const r of R) {
      const pata = r.id === 'pata', ra = pata ? o.c.rp : o.d / 2, pw = 2 * ra + 8, H = r.id === 'krytka' ? o.krT : 6, n = r.hodnoty.length;
      let m = N.vysunZ(S.zaoblObd(N, 0, 0, n * pw, pw + 6, 2), 0, H);
      m = N.rozdil(m, r.hodnoty.map((h, i) => {
        const cs = r.id === 'krytka' ? diraKrytky(N, o, h) : N.kruh(ra + h / 2, 0, 0, 64);
        return N.vysunZ(N.kk(cs.translate([(i + 0.5) * pw, 6 + pw / 2])), -1, H + 1);
      }));
      m = S.cislaNaPlochu(N, K, m, r.hodnoty.map((_, i) => i + 1), 4, H, i => (u, y, w) => [(i + 0.5) * pw + u - w / 2, 2 + y]);
      dej(m, 'kal_' + r.id, 'Kalibrace – ' + { vule: 'díra kolečka', krytka: 'krytka na čep', pata: 'čep paty' }[r.id], r.id, KONTEXT.kal, `${r.jednotka} ${r.hodnoty.map(x => K.fmt(x, 2)).join(' / ')}`);
    }
    if (!o.sr) dej(postavCep(N, o, 16), 'kal_cep', 'Kalibrace – zkušební čep', 'vule', svetlejsi(KONTEXT.kal), `Ø ${K.fmt(o.d)} mm`);
    if (p.druh === 'kruzitko') dej(N.kk(N.poly([[0, 0], [o.c.rp + 4, 0], [o.c.rp + 4, 2], [o.c.rp, 2], [o.c.rp, 18], [0, 18]]).revolve(96)), 'kal_cep_paty', 'Kalibrace – zkušební čep paty', 'pata', svetlejsi(KONTEXT.kal), `Ø ${K.fmt(p.kruz.cep)} mm`);
    return vys;
  }

  /* ---------------- sestava ---------------- */
  const krat = (A, B) => { const C = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C.push(A[3 * i] * B[j] + A[3 * i + 1] * B[3 + j] + A[3 * i + 2] * B[6 + j]); return C; };
  const bod = (A, t) => [0, 1, 2].map(i => A[3 * i] * t[0] + A[3 * i + 1] * t[1] + A[3 * i + 2] * t[2]);
  /** Vlna řezu v těstě ve vzdálenosti s od začátku (příčně, střed 0). */
  const rezT = (k, s) => (k.H ? k.H * (zdvih(k.typ, ((s / k.lambda) % 1 + 1) % 1) - 0.5) : 0);
  /** Těsto s řezem: rovné řezy podél x (yy = polohy koleček), nebo kruh o průměru d kolem (cx, 0). */
  function testo(N, p, o, yy, kruh) {
    const k = o.k, w = (k.e + 0.5) / 2, rezy = [];
    const useky = (d, f) => {   // perforace = přerušovaný řez
      if (k.typ !== 'perforace') return f(0, d);
      const n = Math.floor(d / k.lambda); for (let i = 0; i < n; i++) f(i * k.lambda, (i + 1) * k.lambda - p.ostri.mustek);
    };
    let cs;
    if (kruh) {
      const r = kruh.d / 2; cs = N.kruh(r + 32, kruh.cx, 0, 96);
      useky(TAU * r * 0.82, (s0, s1) => {
        const n = Math.max(2, Math.ceil((s1 - s0) / 1.2)), A = [], B = [];
        for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, a = -s / r, q = r + rezT(k, s); A.push([kruh.cx + (q + w) * Math.cos(a), (q + w) * Math.sin(a)]); B.push([kruh.cx + (q - w) * Math.cos(a), (q - w) * Math.sin(a)]); }
        rezy.push(N.poly(B.concat(A.reverse())));
      });
    } else {
      const y = Math.max(...yy.map(Math.abs)) + 32; cs = S.zaoblObd(N, -95, -y, 42, y, 12);
      for (const y0 of yy) useky(80, (s0, s1) => {
        const n = Math.max(2, Math.ceil((s1 - s0) / 0.8)), A = [], B = [];
        for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, q = y0 + rezT(k, s); A.push([-s, q + w]); B.push([-s, q - w]); }
        rezy.push(N.poly(A.concat(B.reverse())));
      });
    }
    cs = N.kk(cs.subtract(N.sjednot2(rezy)));
    return Object.assign(sit(N.kk, N.vysunZ(cs, 0, p.testo.tl), 'testo', 'Těsto', KONTEXT.testo), { kontext: true });
  }

  /** Postaví díly. volby: kalibrace, pohledy. → {dily, sestava, kalibrace, pohledy, hrany, o, cas} */
  function postav(w, p, volby = {}, K) {
    const t0 = Date.now(), smaz = [], kk = x => { smaz.push(x); return x; }, N = S.nastroje(w, kk);
    try {
      const o = K.odvozene(p), k = o.k, v = o.v, c = o.c, f = K.fmt, b1 = K.BARVY[p.vzhled.barva].hex, b2 = svetlejsi(b1, 0.35);
      const dily = [], sestava = [], pohledy = [];
      const prumet = (m, jak, nazev) => {
        const T = { zepredu: [1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1], zboku: [0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1] }[jak];
        const cs = kk(kk((T ? kk(m.transform(T)) : m).project()).simplify(0.01));
        pohledy.push({ nazev, polys: cs.toPolygons().map(pl => pl.map(q => [q[0], q[1]])) });
      };
      const dil = (m, jmeno, nazev, b, pozn, pr) => { const d = Object.assign(sit(kk, m, jmeno, nazev, b), { pozn }); dily.push(d); if (volby.pohledy) for (const [j, n] of pr || []) prumet(m, j, n); return d; };
      const kovovaOsa = (L, r, hl) => sit(kk, N.spoj([N.vysunX(N.kruh(r, 0, 0, 32), 0, L), N.vysunX(N.kruh(1.6 * r, 0, 0, 32), -hl, 0.01), N.vysunX(S.sestiuhelnik(N, o.krS), L - o.krT - 1.5, L - 1.5)]), 'sroub', 'Šroub s maticí', KONTEXT.kov);
      const kruz = p.druh === 'kruzitko';

      const kolo = postavKolo(N, p, o), nazevK = `Kolečko Ø ${f(p.kolo.d)} mm`;
      const kola = Array.from({ length: kruz ? 1 : v.n }, (_, i) => {
        const d = i ? Object.assign({}, dily[0], { jmeno: 'kolecko' + (i + 1), nazev: `${nazevK} (${i + 1})` }) : dil(kolo, 'kolecko', nazevK, b1, K.NAZVY.typ[k.typ], [['shora', 'Kolečko – shora'], ['zepredu', 'Kolečko – zboku']]);
        if (i) dily.push(d);
        d.skupina = nazevK;
        return d;
      });
      if (!kruz) {
        const vid = dil(postavVidlici(N, K, p, o), 'vidlice', 'Vidlice s rukojetí', b2, `mezera ${f(v.g)} mm`, [['shora', 'Vidlice – shora']]);
        // nakloněná o 30°, osa ve výšce R
        const fi = Math.PI / 6, A = [Math.cos(fi), 0, Math.sin(fi), 0, 1, 0, -Math.sin(fi), 0, Math.cos(fi)];
        const dej = (d, M, t) => { const q = bod(A, t); sestava.push(preved(d, krat(A, M), [q[0], q[1], q[2] + k.R])); };
        const E = [1, 0, 0, 0, 1, 0, 0, 0, 1], y0 = -v.stoh / 2, yy = [];
        dej(vid, E, [0, 0, -v.t / 2]);
        kola.forEach((d, i) => { dej(d, ROT.zY, [0, y0 + i * v.P, 0]); yy.push(y0 + i * v.P + k.zm); });
        if (v.n > 1 && v.rozperka > 0.2) {
          const roz = postavRozperku(N, o);
          for (let i = 1; i < v.n; i++) {
            const d = i === 1 ? dil(roz, 'rozperka', 'Rozpěrka', b2, `délka ${f(v.rozperka, 2)} mm`) : Object.assign({}, dily.find(x => x.jmeno === 'rozperka'), { jmeno: 'rozperka' + i, nazev: `Rozpěrka (${i})` });
            d.skupina = 'Rozpěrka'; if (i > 1) dily.push(d);
            dej(d, ROT.zY, [0, y0 + (i - 1) * v.P + k.Th + 0.1, 0]);
          }
        }
        if (o.sr) { const s = kovovaOsa(o.sroubL, o.d / 2, o.d * 0.6); s.kontext = true; dej(s, ROT.xY, [0, -v.B / 2, 0]); }
        else {
          const cep = dil(postavCep(N, o, o.cepL), 'cep', 'Čep osy', b1, `Ø ${f(o.d)} × ${f(o.cepL)} mm, tisk naležato`);
          const kr = dil(postavKrytku(N, o, p), 'krytka', 'Krytka čepu', b1, 'narazí se na konec čepu');
          dej(cep, ROT.xY, [0, -v.B / 2 - o.hlT, -ZPLOST * o.d / 2]); dej(kr, ROT.zY, [0, v.B / 2, 0]);
        }
        sestava.push(testo(N, p, o, yy));
      } else {
        const ram = dil(postavRameno(N, K, p, o), 'rameno', 'Rameno', b2, `kolečka Ø ${c.prumery.map(x => f(x, 0)).join(', ')} mm`, [['shora', 'Rameno – shora']]);
        const pata = dil(postavPatu(N, p, o), 'pata', 'Pata s čepem', b1, `osazení ${f(Math.max(c.hs, 4))} mm nad těstem`, [['zepredu', 'Pata – zepředu']]);
        const d = c.prumery[Math.floor((c.prumery.length - 1) / 2)], g = k.Th + 2 * p.osa.bocni;
        sestava.push(preved(ram, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, k.R - c.t / 2]));
        sestava.push(preved(kola[0], [0, 0, 1, 1, 0, 0, 0, 1, 0], [c.xF + p.osa.bocni, 0, k.R]));
        sestava.push(preved(pata, [1, 0, 0, 0, 1, 0, 0, 0, 1], [-d / 2, 0, p.testo.tl]));
        const OT = [-1, 0, 0, 0, -1, 0, 0, 0, 1];
        if (o.sr) sestava.push(Object.assign(preved(kovovaOsa(o.sevreni + o.krT + 1.5, o.d / 2, o.d * 0.6), OT, [c.xF + g, 0, k.R]), { kontext: true }));
        else {
          const cep = dil(postavCep(N, o, o.cepL), 'cep', 'Čep osy', b1, `Ø ${f(o.d)} × ${f(o.cepL)} mm, tisk naležato`);
          const kr = dil(postavKrytku(N, o, p), 'krytka', 'Krytka čepu', b1, 'narazí se na konec čepu v okně ramene');
          sestava.push(preved(cep, OT, [c.xF + g + o.hlT, 0, k.R - ZPLOST * o.d / 2]), preved(kr, [0, 0, -1, 1, 0, 0, 0, -1, 0], [c.xF - c.pl, 0, k.R]));
        }
        sestava.push(testo(N, p, o, null, { d, cx: -d / 2 }));
      }
      const kal = volby.kalibrace ? kalibrace(N, K, p, o) : [];
      return { dily, sestava, kalibrace: kal, pohledy, hrany: N.omezeni.filter((h, i, a) => a.findIndex(x => x.nazev === h.nazev) === i), o, cas: Date.now() - t0 };
    } finally { for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } } }
  }

  const API = { postav, kontrolyModelu: S.kontrolyModelu, plochaNaPodlozce: S.plochaNaPodlozce, KONTEXT };
  if (uzel) module.exports = API; else window.RADLO_STAVBA = API;
})();
