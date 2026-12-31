/* ============================================================
   Hodinový stroj – výkresy a šablony (bez DOM, běží i v node).
   listy(M, {datum}) → listy výkresu (A3) · sablony(M) → tvary 1 : 1 · rucky(M), cifernik(M) → obrysy pro animaci i šablony
   Kreslí se přes jádro výkresů drevene_prevody/vykres.js; obrysy jsou tytéž, které měří kontroly a kreslí animace.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined', J = uzel ? require('./jadro.js') : window.HSTROJ, V = uzel ? require('../drevene_prevody/vykres.js') : window.DPREV_VYK, G = J.G, { ST, TAU } = G, f = J.f;
  const bbox = bs => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const o of bs) for (const [x, y] of o) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); } return b; };

  /* ---------- ručky a číselník ---------- */
  function rucky(M) {
    const R = M.p.cifernik / 2, d = M.p.hridel, tvar = (l, hub, w, otvor) => {   // ručka směřuje k +y, střed otvoru v počátku
      const pr = [[-hub - 0.02 * l, 0.1], [-hub * 0.7, hub * 0.72], [0, hub], [hub * 0.7, hub * 0.72], [hub * 1.25, w * 0.75], [l * 0.5, w * 0.6], [l * 0.6, w * 1.5], [l * 0.68, w * 1.9], [l * 0.76, w * 1.2], [l * 0.84, w * 0.5], [l, 0.3]];
      const pul = []; for (let i = 0; i < pr.length - 1; i++) { const a = pr[Math.max(0, i - 1)], b = pr[i], c = pr[i + 1], e = pr[Math.min(pr.length - 1, i + 2)]; for (let k = 0; k < 6; k++) { const t = k / 6, q = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t ** 3); pul.push([q(0), Math.max(0.15, q(1))]); } } pul.push(pr[pr.length - 1]);
      return { b: pul.map(([y, x]) => [x, y]).concat(pul.slice().reverse().map(([y, x]) => [-x, y])), otvor };
    };
    const rs = Math.max(8, M.rSek);
    return { minutova: tvar(R * 0.86, d / 2 + 5.5, Math.max(3, R * 0.03), d + 4), hodinova: tvar(R * 0.58, d / 2 + 8, Math.max(3.6, R * 0.042), d + 9), sekundova: { b: [[-0.9, -rs * 0.35], [0.9, -rs * 0.35], [d / 2 + 2, -1.5], [d / 2 + 2, 1.5], [0.35, rs * 0.92], [-0.35, rs * 0.92], [-d / 2 - 2, 1.5], [-d / 2 - 2, -1.5]], otvor: d }, rSek: rs };
  }
  const RIM = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  function rimske(s, h) {   // obrysy číslice (plné tahy), střed v počátku, výška h
    const w = h * 0.17, tenky = h * 0.08, sir = { I: h * 0.3, V: h * 0.62, X: h * 0.62 }; let x = -[...s].reduce((a, c) => a + sir[c], 0) / 2; const v = [], q = (a, b, c, d) => v.push([a, b, c, d]);
    for (const c of s) {
      const m = x + sir[c] / 2, u = h / 2, k = sir[c] * 0.42; if (c === 'I') q([m - w / 2, -u], [m + w / 2, -u], [m + w / 2, u], [m - w / 2, u]);
      else if (c === 'V') { q([m - tenky / 2, -u], [m + w / 2, -u], [m - k + w, u], [m - k, u]); q([m - tenky / 2, -u], [m + tenky / 2, -u], [m + k, u], [m + k - tenky, u]); }
      else { q([m + k - w, -u], [m + k, -u], [m - k + w, u], [m - k, u]); q([m - k, -u], [m - k + tenky, -u], [m + k, u], [m + k - tenky, u]); }
      x += sir[c];
    }
    return v;
  }
  const CARY = { 0: 'O', 1: [[[-0.2, 0.28], [0.05, 0.5], [0.05, -0.5]]], 2: [[[-0.28, 0.25], [-0.2, 0.42], [0, 0.5], [0.2, 0.42], [0.27, 0.22], [0.15, 0], [-0.3, -0.5], [0.3, -0.5]]], 3: [[[-0.26, 0.38], [0, 0.5], [0.22, 0.4], [0.24, 0.18], [0.02, 0.05], [0.26, -0.1], [0.27, -0.35], [0, -0.5], [-0.28, -0.36]]], 4: [[[0.12, -0.5], [0.12, 0.5], [-0.3, -0.18], [0.3, -0.18]]], 5: [[[0.25, 0.5], [-0.2, 0.5], [-0.25, 0.06], [0.05, 0.12], [0.27, -0.08], [0.25, -0.36], [0, -0.5], [-0.28, -0.38]]], 6: [[[0.2, 0.44], [-0.05, 0.45], [-0.26, 0.1], [-0.27, -0.25], [-0.1, -0.48], [0.13, -0.48], [0.28, -0.25], [0.2, 0], [0, 0.06], [-0.24, -0.08]]], 7: [[[-0.28, 0.5], [0.28, 0.5], [-0.08, -0.5]]], 8: [[[0, 0.05], [-0.22, 0.2], [-0.2, 0.42], [0, 0.5], [0.2, 0.42], [0.22, 0.2], [0, 0.05], [-0.27, -0.12], [-0.25, -0.4], [0, -0.5], [0.25, -0.4], [0.27, -0.12], [0, 0.05]]], 9: [[[-0.2, -0.44], [0.05, -0.45], [0.26, -0.1], [0.27, 0.25], [0.1, 0.48], [-0.13, 0.48], [-0.28, 0.25], [-0.2, 0], [0, -0.06], [0.24, 0.08]]] };
  /** Číselník: {kruhy: [r], carky: [[A, B, tlustá]], plne: [obrysy číslic], cary: [lomené čáry číslic], sek: {...}} */
  function cifernik(M) {
    const R = M.p.cifernik / 2, o = { r: R, kruhy: [R, R * 0.965, R * 0.915], carky: [], plne: [], cary: [], tah: R * 0.022 }, h = R * 0.19, rc = R * 0.8;
    for (let i = 0; i < 60; i++) { const a = TAU / 4 - i * TAU / 60, t = i % 5 === 0; o.carky.push([G.pol(R * 0.915, a), G.pol(R * 0.965, a), t]); }
    for (let i = 0; i < 12; i++) {
      const u = i * TAU / 12, S = G.pol(rc, TAU / 4 - u);
      if (M.p.cislice === 'rimske') for (const b of rimske(RIM[i], h)) o.plne.push(G.posun(G.otoc(b, -u), ...S));
      else if (M.p.cislice === 'arabske') { const s = String(i || 12), w = h * 0.68; [...s].forEach((c, j) => { const x = (j - (s.length - 1) / 2) * w; for (const b of c === '0' ? [Array.from({ length: 25 }, (_, k) => [0.27 * Math.cos(TAU * k / 24), 0.5 * Math.sin(TAU * k / 24)])] : CARY[c]) o.cary.push(b.map(([a, d]) => [S[0] + x + a * h, S[1] + d * h])); }); }
      else o.carky.push([G.pol(R * 0.72, TAU / 4 - u), G.pol(R * 0.87, TAU / 4 - u), true]);
    }
    if (M.p.prstenec === 'ano') o.vnitrni = R * 0.66;
    if (M.sekundovka) { const y = M.osy[3][1], rs = rucky(M).rSek; o.sek = { y, r: rs, carky: Array.from({ length: 12 }, (_, i) => { const a = TAU / 4 - i * TAU / 12; return [G.pol(rs * 0.86, a), G.pol(rs, a)].map(q => [q[0], q[1] + y]); }) }; }
    if (M.klic) o.klic = M.klic;
    return o;
  }

  /* ---------- díly jako tvary (šablony, DXF, rozklad) ---------- */
  const kriz = (r, x = 0, y = 0) => [{ b: [[x - r, y], [x + r, y]], s: 'osa' }, { b: [[x, y - r], [x, y + r]], s: 'osa' }];
  function tvary(M) {
    const { p } = M, v = [], add = (id, nazev, prvky, info) => v.push({ id, nazev, prvky, info });
    for (const id of ['z1', 'n1', 'z2', 'n2', 'z3', 'n3', 'nc', 'zm', 'nm', 'zh']) { const k = M.kola.find(q => q.id === id), pr = [{ b: k.b, z: true }]; for (const w of k.vyrezy) pr.push({ b: w, z: true }); pr.push({ k: [0, 0, k.otvor / 2] }); for (const d of k.dirky || []) pr.push({ k: d }); pr.push({ k: [0, 0, k.dv.r], s: 'pomocna' }, ...kriz(k.otvor / 2 + 4)); add(id, k.nazev, pr, `${k.z} z · m ${f(k.m, 2)}`); if (id === 'n3') { const c = M.krokKolo; add('kr', c.nazev, [{ b: c.b, z: true }].concat(c.vyrezy.map(b => ({ b, z: true })), [{ k: [0, 0, c.otvor / 2] }], kriz(c.otvor / 2 + 4)), `${p.N} z`); add('ko', 'Kotva', [{ b: M.kotva.b, z: true }, { k: [0, 0, p.hridel / 2] }].concat(kriz(p.hridel / 2 + 4)), p.druh === 'graham' ? 'klidový krok' : 'zpětný krok'); } }
    add('ro', 'Rohatka', [{ b: M.rohatka.b, z: true }, { k: [0, 0, p.hridel / 2] }].concat(kriz(p.hridel / 2 + 4)), `${M.rohatka.Z} z`); add('za', 'Západka', [{ b: M.rohatka.zapadka, z: true }, { k: [...M.rohatka.cep, 2] }], '');
    for (const [id, n, P] of [['pz', 'Zadní platina', M.platiny.zadni], ['pp', 'Přední platina', M.platiny.predni]]) { const pr = [{ b: P.b, z: true }].concat(P.vyrezy.map(b => ({ b, z: true }))); for (const d of P.diry) { pr.push({ k: [d.x, d.y, d.d / 2] }, ...kriz(d.d / 2 + 4, d.x, d.y)); } add(id, n, pr, ''); }
    const R = rucky(M); for (const [id, n] of [['minutova', 'Minutová ručka'], ['hodinova', 'Hodinová ručka']].concat(M.sekundovka ? [['sekundova', 'Sekundová ručka']] : [])) add('r_' + id, n, [{ b: R[id].b, z: true }, { k: [0, 0, R[id].otvor / 2] }], '');
    const C = cifernik(M), pc = C.kruhy.map((r, i) => ({ k: [0, 0, r], s: i ? 'tenka' : 'obrys' })).concat(C.carky.map(([a, b, t]) => ({ b: [a, b], s: t ? 'silna' : 'tenka' })), C.plne.map(b => ({ b, z: true, s: 'tenka' })), C.cary.map(b => ({ b, s: 'silna' })), C.vnitrni ? [{ k: [0, 0, C.vnitrni] }] : [{ k: [0, 0, p.hridel / 2 + 6] }], kriz(p.hridel / 2 + 10));
    const zn = (L, x, y) => L.map(q => ({ k: [q[0] - x, q[1] - y, J.SLOUPEK_C / 2], s: 'pomocna' })), osa3 = [{ k: [0, 0, p.hridel / 2 + 1] }].concat(kriz(p.hridel / 2 + 4)); pc.push(...zn(M.platiny.cifSloupky, 0, 0));   // čárkovaně, kde zezadu dosedají sloupky
    if (C.sek && !C.vnitrni) { pc.push({ k: [0, C.sek.y, C.sek.r], s: 'tenka' }, { k: [0, C.sek.y, p.hridel / 2 + 1] }); for (const c of C.sek.carky) pc.push({ b: c, s: 'tenka' }); } if (C.klic) pc.push({ k: [C.klic.x, C.klic.y, C.klic.r] }); add('ci', 'Číselník', pc, '');
    if (C.sek && C.vnitrni) add('cs', 'Sekundový číselník', [{ k: [0, 0, C.sek.r] }].concat(osa3, C.sek.carky.map(c => ({ b: c.map(q => [q[0], q[1] - C.sek.y]), s: 'tenka' })), zn(M.platiny.sekSloupky, 0, C.sek.y)), '');   // uvnitř prstence nemá na čem držet, je to samostatný kotouč na dvou sloupcích
    return v;
  }
  /** Šablony 1 : 1; drobné díly se složí na společné listy (jinak by každý pastorek zabral celou A4). */
  function sablony(M, ids) {
    const v = [], male = []; for (const t of tvary(M)) { if (ids && !ids.includes(t.id)) continue; const b = V.obalTvaru(t); (Math.min(b[2] - b[0], b[3] - b[1]) <= 82 && Math.max(b[2] - b[0], b[3] - b[1]) <= 150 ? male : v).push(t); }
    let l = null, x = 0, y = 0, h = 0, n = 0; const S = 266, D = 166;
    const novy = () => { l = { id: 'male' + ++n, nazev: `Drobné díly ${n}`, prvky: [] }; v.push(l); x = y = h = 0; };
    for (const t of male.sort((a, b) => { const A = V.obalTvaru(a), B = V.obalTvaru(b); return B[3] - B[1] - A[3] + A[1]; })) {
      const b = V.obalTvaru(t), w = Math.max(b[2] - b[0], 34) + 8, hh = b[3] - b[1] + 12; if (!l) novy(); if (x + w > S) { x = 0; y += h; h = 0; } if (y + hh > D) novy(); h = Math.max(h, hh);
      const dx = x + w / 2 - (b[0] + b[2]) / 2, dy = -y - 6 - b[3]; for (const q of t.prvky) l.prvky.push(q.k ? { k: [q.k[0] + dx, q.k[1] + dy, q.k[2]], s: q.s } : { b: G.posun(q.b, dx, dy), z: q.z, s: q.s }); l.prvky.push({ txt: t.nazev, x: x + w / 2, y: -y - 2.5, h: 2.6, a: 'c' }); x += w;
    }
    return v;
  }
  /** Obrys dílu jako samostatné SVG v mm (řezačka, CNC). */
  function svgDilu(t) { const b = V.obalTvaru(t), n = x => String(Math.round(x * 1000) / 1000), w = b[2] - b[0] + 4, h = b[3] - b[1] + 4, X = x => n(x - b[0] + 2), Y = y => n(b[3] - y + 2); return `<svg xmlns="http://www.w3.org/2000/svg" width="${n(w)}mm" height="${n(h)}mm" viewBox="0 0 ${n(w)} ${n(h)}" fill="none" stroke="#000" stroke-width="0.1">` + t.prvky.filter(q => !['osa', 'pomocna'].includes(q.s)).map(q => (q.k ? `<circle cx="${X(q.k[0])}" cy="${Y(q.k[1])}" r="${n(q.k[2])}"/>` : `<path d="${q.b.map((c, i) => (i ? 'L' : 'M') + X(c[0]) + ' ' + Y(c[1])).join('')}${q.z ? 'Z' : ''}"/>`)).join('') + '</svg>'; }

  /* ---------- listy výkresu ---------- */
  function listy(M, o = {}) {
    const { p, osy: O, vrstvy: Z, krok: K, kyvadlo: ky, pohon: po } = M, L = [], st = J.stav(M, 0), T = {}; for (const t of tvary(M)) T[t.id] = t;
    const novy = (n, form = 'A3') => { const l = V.novyList(form, n); L.push(l); return l; }, kresli = (W, t, dx = 0, dy = 0, uhel = 0, styl) => { for (const q of t.prvky) { if (q.k) { const [c] = G.otoc([[q.k[0], q.k[1]]], uhel); W.k(c[0] + dx, c[1] + dy, q.k[2], q.s || styl || 'obrys'); } else W.c(G.posun(G.otoc(q.b, uhel), dx, dy), q.s || styl || 'obrys', q.z); } };
    const poz = id => (M.kusovnik.find(k => k.id === id) || {}).poz || '';

    { // 1 sestava zepředu
      const l = novy('Sestava – pohled zepředu'), bb = bbox([M.platiny.predni.b, G.posun(G.kruh(M.P1.kolo.ra), ...O[0]), G.posun(G.kruh(p.cifernik / 2), 0, 0), G.posun(M.krok.kotva, ...O[4]), G.posun(G.kruh(M.P3.kolo.ra), ...O[2]), G.kruh(M.P2.kolo.ra)]), W = l.misto([12, 20, 270, 262], bb, [20, 6, 36, 6]);
      kresli(W, { prvky: T.pp.prvky.filter(q => q.s !== 'osa') }, 0, 0, 0, 'pomocna'); W.k(0, 0, p.cifernik / 2, 'pomocna');
      for (const k of M.kola) { const u = (k.id === 'zh' ? st.hodinova : st.hridele[k.i]) + k.faze; W.c(G.posun(G.otoc(k.b, u), ...O[k.i]), ['nc', 'zm', 'nm', 'zh'].includes(k.id) ? 'tenka' : 'obrys', true); }
      W.c(G.posun(K.koloV(st.theta), ...O[3]), 'obrys', true); W.c(G.posun(K.kotvaV(st.alfa), O[4][0], O[4][1] - K.D), 'obrys', true); O.forEach(q => W.osy(q[0], q[1], 8));
      const xk = bb[2]; W.kv(O[0][1], 0, xk, 8, f(-O[0][1], 2), O[0][0] + 8, 8); W.kv(0, O[3][1], xk, 8, f(O[3][1], 2), 8, 8); W.kv(O[3][1], O[4][1], xk, 8, f(O[4][1] - O[3][1], 2), 8, 8); W.kv(0, O[2][1], xk, 20, f(O[2][1], 2), 8, O[2][0] + 8); W.kh(0, O[2][0], bb[3], 4, f(Math.abs(O[2][0]), 2), 8, O[2][1] + 8);
      l.nadpisPohledu(147, 279, 'Pohled zepředu bez číselníku', W.M);
      let y = 34; l.t(292, y - 4, 'Osy (střed číselníku = 0; 0)', 3.2, 'l', 0, { b: true });
      const jm = ['Buben a hnací kolo', 'Minutová hřídel', 'Mezikolo', 'Krokové kolo', 'Kotva a kyvadlo', 'Střídavé kolo']; y = l.tabulka(292, y, [{ s: 48 }, { s: 30, a: 'r' }, { s: 30, a: 'r' }], [['Osa', 'x (mm)', 'y (mm)']].concat(jm.map((n, i) => [n, f(O[i][0], 2), f(O[i][1], 2)]))) + 12;
      l.t(292, y - 4, 'Soukolí', 3.2, 'l', 0, { b: true }); y = l.tabulka(292, y, [{ s: 48 }, { s: 20, a: 'r' }, { s: 18, a: 'r' }, { s: 22, a: 'r' }], [['Dvojice', 'Zuby', 'Modul', 'Rozteč os']].concat(M.dvojice.map(d => [`${d.A.nazev} – ${d.B.nazev.toLowerCase()}`, `${d.A.z} : ${d.B.z}`, f(d.P.m, 2), f(d.P.a, 2)]))) + 12;
      l.odstavec(292, y, 108, `Perioda ${f(M.T, 4)} s, ${f(M.kyvu, 2)} kyvů za hodinu. Minutová hřídel se otočí jednou za hodinu, krokové kolo jednou za ${f(p.N * M.T, 2)} s. Všechny osy vrtejte najednou skrz obě platiny.`, 2.8);
    }
    { // 2 rozložení do hloubky
      const l = novy('Sestava – rozložení do hloubky'), y0 = O[0][1] - M.P1.kolo.ra - 6, y1 = O[4][1] + 24, z0 = -p.tP - 28, z1 = Z.konec + 2, W = l.misto([12, 22, 268, 256], [z0, y0, z1, y1], [22, 8, 14, 14]);
      for (const [a, t] of [[-p.tP, 'zadní platina'], [Z.H, 'přední platina']]) { W.obdelnik(a, Math.min(M.platiny.bb[1], O[0][1]) - 14, a + p.tP, M.platiny.bb[3] + 14, 'obrys'); W.sraf([[[a, M.platiny.bb[1] - 14], [a + p.tP, M.platiny.bb[1] - 14], [a + p.tP, M.platiny.bb[3] + 14], [a, M.platiny.bb[3] + 14]]], 45, 3); W.t(a + p.tP / 2, M.platiny.bb[3] + 14 + 5 / W.M, t, 2.6, 'c'); }
      W.obdelnik(Z.cif, -p.cifernik / 2, Z.cif + Z.tCif, p.cifernik / 2, 'tenka'); for (const q of M.platiny.cifSloupky.concat(M.platiny.sekSloupky)) W.obdelnik(Z.H + p.tP, q[1] - J.SLOUPEK_C / 2, Z.cif, q[1] + J.SLOUPEK_C / 2, 'tenka');
      const ID = { 'hnací kolo': 'z1', 'buben': 'bu', 'kladky provazu': 'bu', 'rohatka se západkou': 'ro', 'pastorek minutové hřídele': 'n1', 'minutové kolo': 'z2', 'pastorek mezikola': 'n2', 'mezikolo': 'z3', 'pastorek kroku': 'n3', 'krokové kolo': 'kr', 'kotva': 'ko', 'střídavé kolo': 'zm', 'střídavý pastorek': 'nm', 'minutový pastorek': 'nc', 'hodinové kolo': 'zh' }, vid = [];
      for (const q of M.prvky.filter(x => /hřídel( |$)|^hřídel|čep/.test(x.n) && !ID[x.n])) W.obdelnik(q.z0, q.y - p.hridel / 2, q.z1, q.y + p.hridel / 2, 'tenka', '#fff');
      for (const q of M.prvky.filter(x => ID[x.n])) { const r = q.n === 'kotva' ? 14 : q.n === 'rohatka se západkou' ? M.rohatka.R : q.r; if (q.n === 'kotva') W.obdelnik(q.z0, q.y - 40, q.z1, q.y + r, 'obrys', '#fff'); else W.obdelnik(q.z0, q.y - r, q.z1, q.y + r, 'obrys', '#fff'); vid.push([q, r]); }
      const bub = []; vid.forEach(([q, r], i) => { const zc = (q.z0 + q.z1) / 2, y = q.y + (r > 20 ? r * (i % 2 ? 0.62 : -0.62) : 0), [X, Y] = [[9, -6], [-9, 7], [9, 7], [-9, -6], [13, 0], [-13, 0], [16, -11], [-16, 11], [16, 11], [-16, -11]].map(q => [W.X(zc) + q[0], W.Y(y) + q[1]]).find(q => bub.every(b => Math.hypot(b[0] - q[0], b[1] - q[1]) > 8)) || [W.X(zc) + 20, W.Y(y)]; bub.push([X, Y], [W.X(zc), W.Y(y)]); l.pozice(W.X(zc), W.Y(y), X, Y, poz(ID[q.n])); });
      W.kh(0, Z.H, y0, -6, f(Z.H, 1), y0 + 4); l.nadpisPohledu(147, 279, 'Pohled z boku, čelo hodin vpravo', W.M);
      let y = 34; l.t(292, y - 4, 'Hloubka od zadní platiny (mm)', 3.2, 'l', 0, { b: true });
      y = l.tabulka(292, y, [{ s: 10, a: 'c' }, { s: 62 }, { s: 18, a: 'r' }, { s: 18, a: 'r' }], [['Poz.', 'Díl', 'od', 'do']].concat(M.prvky.filter(x => ID[x.n]).sort((a, b) => a.z0 - b.z0).map(q => [poz(ID[q.n]), q.n, f(q.z0, 1), f(q.z1, 1)]))) + 10;
      y = l.odstavec(292, y, 108, 'Poloha os je v pohledu z boku promítnutá, díly na různých osách se proto překrývají jen zdánlivě. Volné místo mezi nimi měří kontrola.', 2.7) + 3;
      y = l.odstavec(292, y, 108, 'Kola drží ve své vrstvě distanční trubičky. Hřídel má mít na délku vůli asi půl milimetru.', 2.7) + 8;
      l.t(292, y - 4, 'Distanční trubičky, délky odzadu (mm)', 3.2, 'l', 0, { b: true }); l.tabulka(292, y, [{ s: 54 }, { s: 54, a: 'r' }], [['Kde', 'Délky']].concat(M.vlozky.filter(q => q.delky.length).map(q => [q.nazev, q.delky.map(x => f(x, 1)).join('; ')])));
    }
    { // 3 krok
      const l = novy(p.druh === 'graham' ? 'Krok – klidový (Graham)' : 'Krok – zpětný'), bb = [-Math.max(p.R, K.dosah), -p.R, Math.max(p.R, K.dosah), K.D + p.hridel / 2 + 11], W = l.misto([12, 22, 262, 256], bb, [22, 12, 24, 12]), s = K.stav(-M.T * 0.02, M.T);
      kresli(W, { prvky: T.kr.prvky }, 0, 0, -(K.psiA + s.theta)); W.c(K.kotvaV(s.alfa), 'obrys', true); W.k(0, K.D, p.hridel / 2); W.osy(0, 0, p.R); W.osy(0, K.D, 14); W.k(0, 0, K.Rf, 'pomocna');
      const g = K.gam; W.c([[0, 0], [p.R * 1.12 * Math.sin(g), p.R * 1.12 * Math.cos(g)]], 'osa').c([[0, 0], [-p.R * 1.12 * Math.sin(g), p.R * 1.12 * Math.cos(g)]], 'osa').c([[0, K.D], [p.R * Math.sin(g), p.R * Math.cos(g)]], 'pomocna').c([[0, K.D], [-p.R * Math.sin(g), p.R * Math.cos(g)]], 'pomocna');
      W.obl(0, 0, p.R * 0.5, TAU / 4 - g, TAU / 4 + g, 'kota'); W.t(0, p.R * 0.5 + 3 / W.M, `${f(2 * g / ST, 2)}°`, 3, 'c', 0, { pod: true });
      W.kv(0, K.D, bb[2], 8, f(K.D, 2), 0, 0); W.kh(-p.R, p.R, -p.R, -7, `Ø ${f(2 * p.R, 1)}`, 0); W.od(-p.R * Math.sin(g), p.R * Math.cos(g), -18, 14, `R ${f(K.rCelisti, 2)}`);
      l.nadpisPohledu(143, 279, 'Krokové kolo a kotva', W.M);
      const r = [['Údaj', 'Hodnota'], ['Zuby krokového kola', String(p.N)], ['Rozteč zubů', `${f(K.p / ST, 3)}°`], ['Kotva přes', `${p.rozpeti},5 zubu`], ['Vzdálenost os', `${f(K.D, 2)} mm`], ['Hloubka zubu', `${f(K.vz, 2)} mm`], ['Šířka čelisti', `${f(K.w * p.R, 2)} mm`], ['Zdvih čelisti', `${f(p.zdvih, 1)}°`]].concat(p.druh === 'graham' ? [['Klid (zámek)', `${f(p.zamek, 1)}°`], ['Vnitřní oblouk čelistí', `R ${f(Math.hypot(...K.body.V2), 2)} mm`], ['Vnější oblouk čelistí', `R ${f(Math.hypot(...K.body.V1), 2)} mm`]] : [['Ráz při plné výchylce', `${f(K.raz / ST, 2)}°`]]).concat([['Volný pád', `${f(p.pad, 1)}° = ${f(K.padMm, 2)} mm`], ['Kotva pustí zub při', `±${f(K.b / ST, 2)}°`], ['Výchylka kyvadla', `±${f(p.amplituda, 1)}°`]]);
      const y = l.tabulka(286, 34, [{ s: 66 }, { s: 48, a: 'r' }], r) + 9;
      l.odstavec(286, y, 114, p.druh === 'graham' ? 'Klidové plochy jsou oblouky se středem v ose kotvy, kolo proto při dokývnutí stojí. Silové plochy jsou rovné. Vypilujte je přesně podle šablony a vyleštěte; zub se jich dotýká jen špičkou.' : 'Obě čelisti mají jednu rovnou plochu. Při dokývnutí tlačí kolo kousek zpátky, sekundová ručka viditelně couvne. Plochy vyleštěte.', 2.8);
    }
    // 4+ kola po listech
    const skup = [['Kola chodu', ['z2', 'z3', 'n2', 'n3']], ['Pohon – hnací kolo, rohatka, buben', ['z1', 'n1', 'ro', 'za']], ['Krokové kolo a kotva', ['kr', 'ko']], ['Ručkové soukolí', ['zm', 'zh', 'nc', 'nm']]];
    for (const [n, ids] of skup) {
      const l = novy(n), vel = ids.filter(i => /^z\d|^zm|^zh|kr|ko|ro/.test(i) || ids.length < 3), mal = ids.filter(i => !vel.includes(i)), sirV = mal.length ? 316 : 396, w1 = sirV / vel.length;
      const M1 = Math.min(...vel.map(i => { const b = V.obalTvaru(T[i]); return V.meritko(b[2] - b[0], b[3] - b[1], w1 - 26, 170); }), 2);
      const popis = (i, x, y) => { const k = M.kola.find(q => q.id === i), ku = M.kusovnik.find(q => q.id === i); l.t(x, y, `${poz(i)}  ${ku.nazev}`, 3.3, 'c', 0, { b: true }); l.t(x, y + 5, k ? `${k.z} zubů · modul ${f(k.m, 2)}` : T[i].info || ku.rozmer, 2.7, 'c'); if (k) { l.t(x, y + 9.6, `hlavová Ø ${f(2 * k.dv.ra, 2)} · roztečná Ø ${f(2 * k.dv.r, 2)}`, 2.6, 'c'); l.t(x, y + 14, `patní Ø ${f(2 * k.dv.rf, 2)} · tloušťka ${f(k.t)}`, 2.6, 'c'); l.t(x, y + 18.4, `otvor Ø ${f(k.otvor)} · mezera u dna ${f(k.dv.mezera, 2)}`, 2.6, 'c'); } else if (T[i].info) l.t(x, y + 9.6, ku.rozmer, 2.6, 'c'); };
      const jeden = (i, x, y, w, h, Mx) => { const b = V.obalTvaru(T[i]), Q = l.pohled(x + w / 2 - (b[0] + b[2]) / 2 * Mx, y + h / 2 + (b[1] + b[3]) / 2 * Mx, Mx); kresli(Q, T[i]); l.meritka.push(Mx); l.t(x + w / 2, y + h + 5, `(${V.nazevM(Mx)})`, 2.5, 'c'); return b; };
      vel.forEach((i, j) => { const x = 12 + j * w1; jeden(i, x, 26, w1, 182, M1); popis(i, x + w1 / 2, 224); });
      if (mal.length) { const M2 = Math.min(3, ...mal.map(i => { const b = V.obalTvaru(T[i]); return V.meritko(b[2] - b[0], b[3] - b[1], 74, 66); })); mal.forEach((i, j) => { jeden(i, 326, 24 + j * 112, 80, 68, M2); popis(i, 366, 24 + j * 112 + 80); }); }
      if (n.startsWith('Pohon') && po.huygens) l.t(14, 272, `Hnací kladka je přilepená na hnací kolo, rohatka na natahovací kladku. Západka sedí na čepu v zadní platině, otvor Z.`, 2.8); else if (n.startsWith('Pohon')) l.t(14, 272, `Buben Ø ${f(2 * p.buben)} × ${f(po.sirB)} mm, na zadním konci čelo Ø ${f(2 * po.rCelo)} × ${f(po.celo)} mm; rohatka je přilepená na přední čelo bubnu.`, 2.8);
      if (n.startsWith('Kola')) l.t(14, 272, 'Hlavy zubů jsou epicykloidy, paty rovné do středu. Kolo a pastorek patří k sobě – jiný počet zubů protikusu má jiný tvar.', 2.8);
    }
    { // platiny
      const l = novy('Platiny a vrtání'), Mx = Math.min(...['pz', 'pp'].map(i => { const q = V.obalTvaru(T[i]); return V.meritko(q[2] - q[0], q[3] - q[1], 118, 214); }));
      ['pz', 'pp'].forEach((i, j) => { const q = V.obalTvaru(T[i]), W = l.pohled(16 + 62 + j * 130 - (q[0] + q[2]) / 2 * Mx, 134 + (q[1] + q[3]) / 2 * Mx, Mx); kresli(W, T[i]); (i === 'pz' ? M.platiny.zadni : M.platiny.predni).diry.forEach(d => l.t(W.X(d.x) + 3.2, W.Y(d.y) - 2, typeof d.i === 'number' ? 'ABCDEF'[d.i] : d.i, 3.2, 'l', 0, { b: true, pod: true })); l.nadpisPohledu(78 + j * 130, 256, `${poz(i)}  ${T[i].nazev} – pohled zepředu`, Mx); });
      const R = [['Otvor', 'Účel', 'x', 'y', 'Ø']], uc = [po.huygens ? 'kladky provazu' : 'buben', 'minutová hřídel', 'mezikolo', 'krokové kolo', 'kotva', 'střídavé kolo (jen přední)']; M.platiny.predni.diry.concat(M.platiny.zadni.diry.filter(d => 'ZK'.includes(d.i))).forEach(d => R.push([typeof d.i === 'number' ? 'ABCDEF'[d.i] : d.i, typeof d.i === 'number' ? uc[d.i] : { Z: 'čep západky (jen zadní)', K: 'konec provazu (jen zadní)', C: 'sloupek číselníku (jen přední)', T: 'sekundový číselník (jen přední)', S: 'sloupek' }[d.i[0]], f(d.x, 2), f(d.y, 2), f(d.d, 1)]));
      const y = l.tabulka(280, 34, [{ s: 14, a: 'c' }, { s: 48 }, { s: 21, a: 'r' }, { s: 21, a: 'r' }, { s: 14, a: 'r' }], R) + 9; l.odstavec(280, y, 118, `Tloušťka ${f(p.tP)} mm. Průměry jsou rozměry hřídelí; otvor převrtejte o vůli, nebo do větších otvorů zalisujte mosazná pouzdra či ložiska. Obě platiny sešroubujte k sobě a osy vrtejte najednou.`, 2.8);
    }
    { // kyvadlo, buben, ručky
      const l = novy(po.huygens ? 'Kyvadlo, kladky a ručky' : 'Kyvadlo, buben a ručky'); if (!ky.chyba) {
        const H = ky.delkaTyce, W = l.misto([12, 24, 120, 244], [-p.cockaD / 2, -(H - 20), p.cockaD / 2, 20], [26, 6, 34, 10]); W.obdelnik(-p.tycS / 2, 20 - H, p.tycS / 2, 20, 'obrys'); W.k(0, -ky.x, p.cockaD / 2, 'obrys', null); W.k(0, 0, p.hridel / 2); W.osy(0, 0, 10); W.osy(0, -ky.x, p.cockaD / 2); W.kv(-ky.x, 0, p.cockaD / 2, 10, f(ky.x, 1), 0, 6); W.kv(20 - H, 20, -p.cockaD / 2, -12, f(H, 1), -p.tycS / 2, -p.tycS / 2); l.nadpisPohledu(72, 279, `${poz('kt')}, ${poz('kc')}  Kyvadlo`, W.M);
      }
      if (po.huygens) {   // řez kladkou: drážka 50°, provaz sedí na bocích
        const w = po.sirK, R = po.rCelo, r = p.buben, h = Math.min((w - 2) / 2, (R - r) * Math.tan(25 * ST) + 1), W = l.misto([140, 24, 120, 100], [0, -R, w, R], [18, 8, 18, 14]), pul = s => [[0, 0], [0, s * R], [w / 2 - h, s * R], [w / 2 - 1, s * r], [w / 2 + 1, s * r], [w / 2 + h, s * R], [w, s * R], [w, 0]];
        for (const s of [1, -1]) W.c(pul(s), 'obrys').k(w / 2, s * (r + p.snura / 2 + 0.6), p.snura / 2, 'tenka'); W.obdelnik(0, -p.hridel / 2, w, p.hridel / 2, 'skryta').c([[-4 / W.M, 0], [w + 4 / W.M, 0]], 'osa'); W.kh(0, w, -R, -5, f(w)); W.kv(-r, r, w, 8, `Ø ${f(2 * r)}`); W.kv(-R, R, 0, -8, `Ø ${f(2 * R)}`); l.nadpisPohledu(200, 128, `${poz('bu')}, ${poz('nk')}  Kladka, drážka 50°`, W.M);
      } else { const w = po.sirB + po.celo, W = l.misto([140, 24, 120, 100], [0, -po.rCelo, w, po.rCelo], [18, 8, 18, 14]); W.obdelnik(0, -po.rCelo, po.celo, po.rCelo).obdelnik(po.celo, -p.buben, w, p.buben).obdelnik(0, -p.hridel / 2, w, p.hridel / 2, 'skryta').c([[-4 / W.M, 0], [w + 4 / W.M, 0]], 'osa'); W.kh(po.celo, w, -po.rCelo, -5, f(po.sirB), -p.buben); W.kv(-p.buben, p.buben, w, 8, `Ø ${f(2 * p.buben)}`); W.kv(-po.rCelo, po.rCelo, 0, -8, `Ø ${f(2 * po.rCelo)}`); l.nadpisPohledu(200, 128, `${poz('bu')}  Buben`, W.M); }
      { const R = rucky(M), W = l.misto([140, 140, 120, 122], [-24, -20, 24, R.minutova.b.reduce((a, q) => Math.max(a, q[1]), 0)], [6, 4, 6, 4]); kresli(W, T.r_minutova, -14); kresli(W, T.r_hodinova, 8); if (T.r_sekundova) kresli(W, T.r_sekundova, 24); l.nadpisPohledu(200, 270, `${poz('ru')}  Ručky`, W.M); }
      const rr = [['Údaj', 'Hodnota'], ['Perioda', `${f(M.T, 4)} s`]]; if (!ky.chyba) rr.push(['Matematické kyvadlo', `${f(ky.Lt, 1)} mm`], ['Osa – střed čočky', `${f(ky.x, 1)} mm`], ['Tyč', `${p.tycS} × ${p.tycT} mm`.replace(/\./g, ',')], ['Čočka', `Ø ${f(p.cockaD)} mm, ${f(p.cockaM, 2)} kg`], ['Otočka matice nahoru', `+${f(-(-Math.abs(ky.matice)), 1)} s za den`], ['Ohřátí o 10 °C', `${f(ky.teplo10, 1)} s za den`]);
      rr.push(['Závaží', `${f(p.zavazi, 1)} kg`], ...(po.huygens ? [['Protizávaží', `${f(p.protizav, 2)} kg`]] : []), ['Provaz', `${f(po.provaz / 1000, 2)} m, Ø ${f(p.snura)} mm`], ['Doba chodu', `${f(po.hodin, 1)} h`]); const y = l.tabulka(272, 34, [{ s: 62 }, { s: 64, a: 'r' }], rr) + 9;
      l.odstavec(272, y, 126, 'Délku kyvadla berte jako výchozí. Skutečná poloha čočky se doladí maticí podle přesných hodin, protože výpočet nezná hmotnost matice, kotvy ani odchylky dřeva.', 2.8);
    }
    const naList = 43; for (let i0 = 0; i0 < M.kusovnik.length; i0 += naList) { const l = novy('Kusovník'); const S = [{ s: 11, a: 'c' }, { s: 52 }, { s: 10, a: 'c' }, { s: 62 }, { s: 74 }, { s: 180 }], h = ['Poz.', 'Díl', 'Ks', 'Materiál', 'Rozměr', 'Poznámka'], kus = M.kusovnik; l.tabulka(15, 26, S, [h].concat(kus.slice(i0, i0 + naList).map(k => [k.poz, k.nazev, k.ks, k.material, k.rozmer, k.pozn]))); }
    return razitko(L, M, o);
  }

  /* ---------- další listy: nářezový plán, skříň, postup ---------- */
  const razitko = (L, M, o) => { if (!o.bez) L.forEach((l, i) => V.ramecek(l, { projekt: M.p.nazev, cislo: i + 1, celkem: L.length, datum: o.datum, kdo: o.kdo, pomer: `T = ${f(M.T, 3)} s`, pomerNazev: 'Perioda' })); return L; };
  /** Nářezový plán: na list nejvýš šest desek, každá v měřítku s čísly pozic z kusovníku. */
  function listyNarez(M, P, N, o = {}) {
    const L = [], poz = id => (M.kusovnik.find(k => k.id === (id.startsWith('r_') ? 'ru' : id)) || {}).poz || '', D = P.flatMap(g => g.desky.map((d, i) => [g, i])); let l = null;
    D.forEach(([g, i], n) => {
      if (n % 6 === 0) { l = V.novyList('A3', 'Nářezový plán na desky'); L.push(l); } const x = 14 + (n % 3) * 132, y = 24 + Math.floor(n % 6 / 3) * 118, d = g.desky[i], W = l.misto([x, y + 8, 126, 100], [0, 0, g.w, g.h], [2, 2, 2, 6]);
      l.t(x + 63, y + 4, `${g.nazev} ${f(g.tl)} mm${g.desky.length > 1 ? ` – ${i + 1}/${g.desky.length}` : ''}`, 3.1, 'c', 0, { b: true, max: 124 }); W.obdelnik(0, 0, g.w, g.h, 'obrys'); for (const k of d.dily) { for (const q of N.naDesce(k)) if (q.k) W.k(q.k[0], q.k[1], q.k[2], 'tenka'); else W.c(q.b, 'tenka', q.z); const q = V.obalTvaru({ prvky: N.naDesce(k) }); l.t(W.X((q[0] + q[2]) / 2), W.Y((q[1] + q[3]) / 2) + 1, String(poz(k.id)), 3, 'c', 0, { b: true, pod: true }); }
      l.meritka.push(W.M); l.t(x + 63, y + 111, `${f(g.w, 0)} × ${f(g.h, 0)} mm (${V.nazevM(W.M)}), zabráno ${f(d.zabrano[0], 0)} × ${f(d.zabrano[1], 0)} mm`, 2.5, 'c', 0, { max: 124 });
    });
    return razitko(L, M, o);
  }
  /** Skříň: čelo s dveřmi, svislý řez a seznam desek. */
  function listySkrin(M, S, SK, o = {}) {
    const p = M.p, l = V.novyList('A3', { stojaci: 'Skříň – stojací', nastenna: 'Skříň – nástěnná', budka: 'Skříň – budka' }[S.typ]), xa = S.x0 - S.tS, xb = S.x1 + S.tS, yb = S.y1 + S.tS, ya = yb - S.vyska, dn = S.y0 - S.tS, d = S.dvere, spod = S.budka ? dn - S.podBudkou : ya, z = M.zavesy;
    const M1 = V.meritko(S.sirka * 2.02 + S.hloubka, yb - spod, 190, 228), W = l.pohled(34 - xa * M1, 34 + yb * M1, M1);
    W.obdelnik(xa, ya, xb, yb, 'obrys'); W.obdelnik(xa + d.ram, dn + d.ram, xb - d.ram, yb - d.ram, 'obrys'); if (d.pricka != null) W.obdelnik(xa + d.ram, d.pricka, xb - d.ram, d.pricka + d.ram, 'obrys'); W.c([[xa, dn], [xb, dn]], 'obrys');
    const stin = (b, s = 'pomocna') => W.c(b, s, true); W.k(0, 0, p.cifernik / 2, 'tenka'); const A = SK.rozkyv(M); for (const al of [-A, 0, A]) { const k = SK.kyvadloV(M, al); if (k) { stin(k.tyc); W.k(...k.stred, k.r, 'pomocna'); } } for (const q of [z, z.protiz]) if (q) for (const y of [q.y, q.yDole]) stin([[q.x - q.r, y - q.h], [q.x + q.r, y - q.h], [q.x + q.r, y], [q.x - q.r, y]]);
    W.kh(xa, xb, spod, -6, f(S.sirka)); W.kv(ya, yb, xa, -9, f(S.vyska)); if (!S.budka) W.kv(ya, 0, xa, -16, f(S.osaCiselniku), xa, 0); else W.kv(spod, dn, xa, -9, f(S.podBudkou)); l.nadpisPohledu(W.X(0), W.Y(spod) + 14, 'Čelo', M1);
    const X0 = W.X(xb) + 24, Q = l.pohled(X0 - (S.z0 - S.tZ) * M1, 34 + yb * M1, M1), zz = S.z0 - S.tZ, zp = S.z1 + S.tS; Q.obdelnik(zz, dn, S.z0, yb, 'obrys').obdelnik(S.z0, S.y1, S.z1, yb, 'obrys').obdelnik(S.z0, dn, S.z1, S.y0, 'obrys').obdelnik(S.z1, dn, zp, yb, 'obrys').c([[zz, dn], [zz, ya], [S.z1, ya], [S.z1, dn]], S.sokl ? 'obrys' : 'zadna');
    Q.obdelnik(-p.tP, M.platiny.bb[1] - 14, 0, M.platiny.bb[3] + 14, 'tenka').obdelnik(M.vrstvy.H, M.platiny.bb[1] - 14, M.vrstvy.H + p.tP, M.platiny.bb[3] + 14, 'tenka').obdelnik(M.vrstvy.cif, -p.cifernik / 2, M.vrstvy.cif + M.vrstvy.tCif, p.cifernik / 2, 'tenka'); for (const s of [S.rozperky[0], S.rozperky[2]]) Q.obdelnik(S.z0, s[1] - 6, -p.tP, s[1] + 6, 'tenka');
    if (!M.kyvadlo.chyba) { const zk = -p.tP - J.ZA, y4 = M.osy[4][1], t = SK.tlCocky(p) / 2; Q.obdelnik(zk - p.tycT / 2, y4 + 20 - M.kyvadlo.delkaTyce, zk + p.tycT / 2, y4 + 20, 'tenka').obdelnik(zk - t, y4 - M.kyvadlo.x - p.cockaD / 2, zk + t, y4 - M.kyvadlo.x + p.cockaD / 2, 'tenka'); } for (const y of [z.y, z.yDole]) Q.obdelnik(z.z - z.r, y - z.h, z.z + z.r, y, 'pomocna');
    Q.kh(zz, zp, spod, -6, f(S.hloubka)); Q.kh(S.z0, S.z1, yb, 5, f(S.D)); l.nadpisPohledu(Q.X((zz + zp) / 2), Q.Y(spod) + 14, 'Svislý řez', M1);
    let y = 34; const x = 234; l.t(x, y - 4, 'Desky a sklo (mm)', 3.2, 'l', 0, { b: true }); y = l.tabulka(x, y, [{ s: 50 }, { s: 9, a: 'c' }, { s: 20, a: 'r' }, { s: 18, a: 'r' }, { s: 11, a: 'r' }, { s: 60 }], [['Díl', 'Ks', 'Délka', 'Šířka', 'Tl.', 'Poznámka']].concat(S.dily.map(q => [q.nazev, q.ks, f(q.delka, 1), f(q.sirka, 1), f(q.tl), q.pozn]))) + 10;
    l.t(x, y - 4, 'Naměřené volno uvnitř (mm)', 3.2, 'l', 0, { b: true }); y = l.tabulka(x, y, [{ s: 40 }, { s: 24, a: 'r' }, { s: 60 }], [['Stěna', 'Volno', 'Nejblíž je']].concat(S.mezery.map(q => [q.stena, f(q.mm, 1), q.dil]))) + 10;
    if (S.budka) { l.t(x, y - 4, 'Výřezy ve dně: od osy číselníku a od zad (mm)', 3.2, 'l', 0, { b: true }); y = l.tabulka(x, y, [{ s: 40 }, { s: 42, a: 'r' }, { s: 42, a: 'r' }], [['Výřez', 'Vlevo až vpravo', 'Od zad']].concat(S.otvory.map(q => [q.n, `${f(q.x0, 0)} až ${f(q.x1, 0)}`, `${f(q.z0 - S.z0, 0)} až ${f(q.z1 - S.z0, 0)}`]))) + 10; }
    l.odstavec(x, y, 160, 'Záda nesou celý stroj i závaží. Připevněte je do zdi v místě horních rozpěrek a skříň vyrovnejte do svislice; nakloněné hodiny tikají nerovnoměrně. Všechny rozměry přeměřte na hotovém stroji.', 2.8); return razitko([l], M, o);
  }
  /** Postup stavby: krok = nadpis, text a obrázky dílů; `obr(id)` vrací tvar dílu. */
  function listyPostup(M, kroky, o = {}) {
    const L = [], T = {}; for (const t of tvary(M)) T[t.id] = t; let l = null, y = 1e9; const poz = id => (M.kusovnik.find(k => k.id === (id.startsWith('r_') ? 'ru' : id)) || {}).poz || '';
    kroky.forEach((k, i) => {
      const obr = k.dily.filter(id => T[id]), rz = Math.min(26, 154 / Math.max(1, obr.length)), ho = obr.length ? 34 : 0, sir = 215, radku = k.body.reduce((a, b) => a + Math.ceil(V.sirkaTextu(V.pre(b), 2.8) / (sir - 8)) + 0.4, 0), v = Math.max(ho + 6, radku * 4.1 + 4) + 10; if (y + v > 256) { l = V.novyList('A3', 'Postup stavby'); L.push(l); y = 26; }
      l.c([[14, y - 5], [406, y - 5]], 'tenka'); l.c([[14, y], [18, y], [18, y + 4], [14, y + 4]], 'obrys', true); l.t(22, y + 3.6, `${i + 1}. ${V.pre(k.nazev)}`, 3.6, 'l', 0, { b: true }); let yy = y + 10; for (const b of k.body) { l.k(23.5, yy - 0.9, 0.5, 'tenka', '#000'); yy = l.odstavec(26, yy, sir - 8, b, 2.8) + 1.2; }
      obr.forEach((id, j) => { const b = V.obalTvaru(T[id]), s = Math.min((rz - 2) / Math.max(b[2] - b[0], 1), ho * 0.8 / Math.max(b[3] - b[1], 1)), W = l.pohled(256 + j * rz - (b[0] + b[2]) / 2 * s, y + 14 + (b[1] + b[3]) / 2 * s, s); for (const q of T[id].prvky) if (!['osa', 'pomocna'].includes(q.s)) { if (q.k) W.k(q.k[0], q.k[1], q.k[2], 'tenka'); else W.c(q.b, 'tenka', q.z); } l.t(256 + j * rz, y + 32, String(poz(id)), 2.8, 'c', 0, { b: true }); }); y += v;
    });
    return razitko(L, M, o);
  }

  /** Všechny listy s průběžným číslováním; x = {plan, N, skrin, SK, kroky}. */
  function vsechnyListy(M, x, o = {}) { const q = Object.assign({}, o, { bez: true }), L = listy(M, q).concat(listyNarez(M, x.plan, x.N, q), listySkrin(M, x.skrin, x.SK, q), listyPostup(M, x.kroky, q)); return razitko(L, M, o); }

  const API = { vsechnyListy, listyNarez, listySkrin, listyPostup, rucky, cifernik, tvary, sablony, svgDilu, listy, bbox, V };
  if (uzel) module.exports = API; else window.HSTROJ_V = API;
})();
