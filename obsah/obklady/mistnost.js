/* Kladečský plán – celá místnost: jak plochy drží pohromadě a co z toho plyne. Bez DOM (test: node _test/obklady_mistnost_test.js).

   Stěny se kreslí při pohledu zevnitř, takže zleva doprava jdou kolem podlahy po směru hodin. sestav() je podle délek přiřadí
   k hranám podlahy; bez podlahy je složí za sebe do pravých úhlů. Svět: x, y = půdorys podlahy, z = výška, vše v milimetrech.

   Pole plochy, která tenhle modul používá:
   hrana   = null (automaticky) | −1 (nikde) | číslo hrany podlahy po směru hodin; hranaOd = odsazení od levého rohu
   roh     = 'vnitrni' | 'vnejsi' | 'nic' – jak stěna navazuje na předchozí, když projekt nemá podlahu
   listy   = {nahore, vlevo, vpravo, otvory} – kde je ukončovací lišta
   hydro   = null | {vys, od, do} – hydroizolace stěny do výšky (a v rozsahu od–do zleva); u podlahy celá
   sokl    = null | {vys, dvere} – sokl z dlaždic podlahy, dvere = kolik mm odečíst

   sestav(pr) → {mista, rohy, paty, skupin}; nakup(pr, RR) = O.nakup + sokl, lišty, hydroizolace. V prohlížeči window.OBKLADY_MISTNOST. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const O = uzel ? require('./jadro.js') : window.OBKLADY;
  const TOL_ROH = 40;          // o kolik mm se smí lišit šířka stěny a hrana podlahy
  const VZOR_POLE = ['mat', 'mat2', 'vzor', 'posun', 'stridat', 'uhel', 'otocit', 'n1', 'n2', 'seed', 'spara', 'barvaSpary'];
  const r1 = v => Math.round(v * 10) / 10, sirka = p => { const b = O.box(p.body); return b[2] - b[0]; }, vyska = p => { const b = O.box(p.body); return b[3] - b[1]; };

  /* ---------- sestavení místnosti ---------- */
  /** Hrany podlahy po směru hodin (shora): [{A, B, L, d: směr zleva doprava, ven: směr ven z místnosti}]. */
  function hrany(p) {
    const C = O.plochaKruhu(p.body) > 0 ? p.body.slice().reverse() : p.body.slice();
    return C.map((A, i) => { const B = C[(i + 1) % C.length], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L]; return { i, A, B, L, d, ven: [-d[1], d[0]] }; });
  }
  /** Vana v rohu prozradí, která ze dvou stejně dlouhých stěn je která. */
  function shodaVany(st, e, pod) {
    let s = 0; const b = O.box(st.body);
    for (const o of st.otvory) if (o.druh === 'vana') for (const v of pod.otvory) if (v.druh === 'vana') {
      const K = O.obrysOtvoru(v).map(q => [(q[0] - e.A[0]) * e.d[0] + (q[1] - e.A[1]) * e.d[1], (q[0] - e.A[0]) * e.ven[0] + (q[1] - e.A[1]) * e.ven[1]]), k = O.box(K);
      if (Math.abs(k[3]) < 60 && Math.abs(k[0] - o.x + b[0]) < 60 && Math.abs(k[2] - o.x + b[0] - o.w) < 60) s += 400;
    }
    return s;
  }
  /** Přiřadí stěny v pořadí k hranám podlahy tak, aby jich sedělo co nejvíc. Vrací Map(index stěny → index hrany). */
  function prirad(pr, S, pod, E, obsazene) {
    const n = E.length; let nej = { s: 0, V: new Map() };
    const zkus = W => {
      for (let r = 0; r < n; r++) {
        // T[i][j] = nejlepší skóre pro prvních i stěn a prvních j hran od otočení r
        const T = [new Float64Array(n + 1)], K = [];
        for (let i = 1; i <= W.length; i++) {
          T.push(new Float64Array(n + 1)); K.push(new Int8Array(n + 1));
          for (let j = 1; j <= n; j++) {
            const e = E[(r + j - 1) % n], p = pr.plochy[W[i - 1]], rozdil = Math.abs(sirka(p) - e.L), jde = rozdil <= TOL_ROH && !obsazene.has(e.i);
            let m = T[i - 1][j], k = 1; if (T[i][j - 1] > m) { m = T[i][j - 1]; k = 2; }
            if (jde) { const s = T[i - 1][j - 1] + 1000 - rozdil + shodaVany(p, e, pod); if (s > m) { m = s; k = 3; } }
            T[i][j] = m; K[i - 1][j] = k;
          }
        }
        if (T[W.length][n] > nej.s + 0.5) { const V = new Map(); let i = W.length, j = n; while (i && j) { const k = K[i - 1][j]; if (k === 3) { V.set(W[i - 1], E[(r + j - 1) % n].i); i--; j--; } else if (k === 1) i--; else j--; } nej = { s: T[W.length][n], V }; }
      }
    };
    zkus(S); if (S.length > 2 && nej.V.size < Math.min(S.length, n)) zkus(S.slice().reverse());
    return nej.V;
  }
  const protina = (a, b, c, d) => { const k = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return k(a, b, c) * k(a, b, d) < -1 && k(c, d, a) * k(c, d, b) < -1; };

  /** Projekt s víc podlahami: stěny patří k podlaze před nimi, nebo za nimi – podle toho, co víc sedí. */
  function sestav(pr) {
    const pod = pr.plochy.filter(p => p.typ === 'podlaha').length, prvni = pod > 0 && pr.plochy[0].typ === 'podlaha', A = sestavJednou(pr, prvni); if (pod < 2) return A;
    const B = sestavJednou(pr, !prvni), n = M => M.mista.filter(m => m && m.hrana != null).length; return n(B) > n(A) ? B : A;
  }
  function sestavJednou(pr, zac) {
    const P = pr.plochy, mista = P.map(() => null), rohy = [], paty = [], skupiny = [], pouzite = new Set();
    const stena = (i, A, d, od, skup, hrana) => { const p = P[i], b = O.box(p.body); mista[i] = { i, skup, x0: b[0], y0: b[1], S: [A[0] + d[0] * od, A[1] + d[1] * od, p.vyska0 || 0], u: [d[0], d[1], 0], v: [0, 0, 1], n: [d[1], -d[0], 0], hrana, od }; pouzite.add(i); };
    const presah = (a, b) => { const o = Math.max(P[a].vyska0 || 0, P[b].vyska0 || 0), d = Math.min((P[a].vyska0 || 0) + vyska(P[a]), (P[b].vyska0 || 0) + vyska(P[b])); return d > o + 1 ? [o, d] : null; };
    const roh = (a, b, d1, d2) => { const k = presah(a, b); if (!k) return; const kr = d1[0] * d2[1] - d1[1] * d2[0], sk = d1[0] * d2[0] + d1[1] * d2[1], uhel = Math.atan2(kr, sk) * 180 / Math.PI; rohy.push({ a, b, druh: Math.abs(uhel) < 5 ? 'rovina' : uhel < 0 ? 'vnitrni' : 'vnejsi', uhel: 180 + uhel, od: k[0], do: k[1] }); };
    const pod = P.map((p, i) => i).filter(i => P[i].typ === 'podlaha');   // zac = stěny jdou v pořadí až za svou podlahou
    pod.forEach((f, k) => {
      const p = P[f], E = hrany(p), skup = skupiny.length, obsazene = new Set(), b = O.box(p.body);
      mista[f] = { i: f, skup, x0: 0, y0: 0, S: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] }; pouzite.add(f);
      const od = pod.length < 2 ? 0 : zac ? (k ? f : 0) : k ? pod[k - 1] : 0, po = pod.length < 2 ? P.length : zac ? (k + 1 < pod.length ? pod[k + 1] : P.length) : k + 1 === pod.length ? P.length : f;
      const S = []; for (let i = od; i < po; i++) if (P[i].typ === 'stena' && !pouzite.has(i)) { if (P[i].hrana == null) S.push(i); else if (P[i].hrana >= 0 && P[i].hrana < E.length) { stena(i, E[P[i].hrana].A, E[P[i].hrana].d, P[i].hranaOd || 0, skup, P[i].hrana); obsazene.add(P[i].hrana); } }
      for (const [i, h] of prirad(pr, S, p, E, obsazene)) stena(i, E[h].A, E[h].d, 0, skup, h);
      const na = E.map(() => []); mista.forEach(m => { if (m && m.skup === skup && m.hrana != null) na[m.hrana].push(m); }); na.forEach(q => q.sort((a, c) => a.od - c.od));
      E.forEach((e, h) => {
        const q = na[h]; for (let i = 0; i + 1 < q.length; i++) if (Math.abs(q[i].od + sirka(P[q[i].i]) - q[i + 1].od) < TOL_ROH) roh(q[i].i, q[i + 1].i, e.d, e.d);
        const l = q[q.length - 1], d = na[(h + 1) % E.length][0]; if (l && d && l !== d && l.od + sirka(P[l.i]) > e.L - TOL_ROH && d.od < TOL_ROH) roh(l.i, d.i, e.d, E[(h + 1) % E.length].d);
        for (const m of q) if (m.S[2] < 30) paty.push({ stena: m.i, podlaha: f, hrana: h, od: m.od, delka: Math.min(sirka(P[m.i]), e.L - m.od) });
      });
      skupiny.push({ podlaha: f, box: b.slice() });
    });
    // zbylé stěny: bez podlahy navazují jedna na druhou, s podlahou stojí samostatně
    let ret = null;
    for (let i = 0; i < P.length; i++) {
      if (pouzite.has(i)) continue; const p = P[i], w = sirka(p);
      if (ret && !pod.length && p.roh !== 'nic') {
        const l = ret.V[ret.V.length - 1], d = p.roh === 'vnejsi' ? [-l.d[1], l.d[0]] : [l.d[1], -l.d[0]], A = l.B, B = [A[0] + d[0] * w, A[1] + d[1] * w];
        if (!ret.V.slice(0, -1).some(q => protina(q.A, q.B, A, B))) { ret.V.push({ i, A, B, d }); stena(i, A, d, 0, ret.skup, null); roh(l.i, i, l.d, d); continue; }
      }
      ret = { skup: skupiny.length, V: [{ i, A: [0, 0], B: [w, 0], d: [1, 0] }] }; skupiny.push({ podlaha: null, ret }); stena(i, [0, 0], [1, 0], 0, ret.skup, null);
    }
    for (const g of skupiny) if (g.ret) { const V = g.ret.V, a = V[0], z = V[V.length - 1]; if (V.length > 2 && Math.hypot(z.B[0] - a.A[0], z.B[1] - a.A[1]) < TOL_ROH) roh(z.i, a.i, z.d, a.d); g.box = O.box(V.flatMap(q => [q.A, q.B])); delete g.ret; }
    // skupiny vedle sebe
    let x = 0; skupiny.forEach((g, k) => { const dx = k ? x - g.box[0] : 0; for (const m of mista) if (m.skup === k) m.S = [m.S[0] + dx, m.S[1], m.S[2]]; g.dx = dx; x = g.box[2] + dx + 1500; });
    return { mista, rohy, paty, skupiny };
  }
  /** Bod plochy ve světě; h = výška nad povrchem do místnosti. */
  const bod = (m, x, y, h = 0) => { const a = x - m.x0, b = y - m.y0; return [m.S[0] + m.u[0] * a + m.v[0] * b + m.n[0] * h, m.S[1] + m.u[1] * a + m.v[1] * b + m.n[1] * h, m.S[2] + m.u[2] * a + m.v[2] * b + m.n[2] * h]; };

  /* ---------- vzor přes roh a z podlahy na stěnu ---------- */
  const opisVzor = (p, q) => { for (const k of VZOR_POLE) p[k] = q[k]; };
  const opisPasy = (p, q, dx, dy) => { p.pasy = (p.pasy || []).filter(z => z.druh === 'zona').concat((q.pasy || []).filter(z => z.druh === 'pas').map(z => Object.assign({}, z, { id: O.noveId('b'), y: z.y + dy, ox: z.ox + dx }))); };
  /** Nerozhodné zarovnání pásu („na střed“) se přepíše na pevné, aby šlo vést za roh. */
  function upevniPasy(q, mats) { for (const z of q.pasy || []) if (z.druh === 'pas' && z.zarov !== 'navazat' && z.zarov !== 'vlastni') { const c = O.casti(q, mats, O.oblast(q)).find(k => k.pre === 'B' + z.id + '|'); if (c) { z.ox = r1(c.q.ox); z.zarov = 'vlastni'; } } }
  /** Vzor stěny j pokračuje na sousední stěně i (vpravo = i je napravo od j). */
  function navazNa(pr, i, j, vpravo = true) { const p = pr.plochy[i], q = pr.plochy[j]; upevniPasy(q, pr.materialy); const v = (vpravo ? O.navaz : O.navazVlevo)(p, q); opisVzor(p, q); p.ox = v.ox; p.oy = v.oy; opisPasy(p, q, v.ox - q.ox, v.oy - q.oy); p.dekor = {}; }
  /** Vzor od stěny i dokola přes všechny rohy. Mění plochy, vrací {stran, zbytek: null | {a, b, mm}} – kde a o kolik nenavazuje. */
  function vedDokola(pr, i, M = sestav(pr)) {
    const P = pr.plochy, hotove = new Set([i]); let stran = 0;
    const jdi = (vpravo) => { for (let a = i; ;) { const r = M.rohy.find(q => (vpravo ? q.a : q.b) === a), b = r && (vpravo ? r.b : r.a); if (b == null || hotove.has(b)) return; navazNa(pr, b, a, vpravo); hotove.add(b); stran++; a = b; } };
    jdi(true); jdi(false);
    let zbytek = null; for (const r of M.rohy) if (hotove.has(r.a) && hotove.has(r.b)) { const n = nesoulad(P[r.a], P[r.b], pr.materialy); if (n > 1) zbytek = { a: r.a, b: r.b, mm: n }; }
    return { stran, zbytek };
  }
  /** O kolik mm se vodorovně minou spáry v rohu mezi stěnou a (vlevo) a b (vpravo). */
  function nesoulad(a, b, mats) { const v = O.navaz(b, a), T = O.roztece(a, mats).osaX || 1, n = O.mod(v.ox - b.ox, T); return Math.min(n, T - n); }
  /** Vzor podlahy přeložený přes hranu nahoru na stěnu (stejná dlaždice, vzor běží dál). */
  function zPodlahy(pr, i, M = sestav(pr)) {
    const m = M.mista[i], t = M.paty.find(q => q.stena === i); if (!m || !t) return false;
    const p = pr.plochy[i], f = pr.plochy[t.podlaha], e = hrany(f)[t.hrana], A = [e.A[0] + e.d[0] * m.od, e.A[1] + e.d[1] * m.od];
    opisVzor(p, f); const X = [f.ox - A[0], f.oy - A[1]];
    p.ox = m.x0 + X[0] * e.d[0] + X[1] * e.d[1]; p.oy = m.y0 - (p.vyska0 || 0) + X[0] * e.ven[0] + X[1] * e.ven[1];
    let u = (f.uhel || 0) - Math.atan2(e.d[1], e.d[0]) * 180 / Math.PI; u = O.mod(u + 180, 360) - 180; p.uhel = Math.abs(u - Math.round(u)) < 1e-6 ? Math.round(u) : u; p.dekor = {}; return true;
  }
  /** Svislé spáry stěny srovná se spárami jiné dlažby na podlaze. Vrací {shodnych, celkem} nebo null, když to nejde. */
  function srovnejSPodlahou(pr, i, M = sestav(pr)) {
    const t = M.paty.find(q => q.stena === i), m = M.mista[i]; if (!t) return null;
    const p = pr.plochy[i], f = pr.plochy[t.podlaha], e = hrany(f)[t.hrana], osa = Math.abs(e.d[0]) > 0.999 ? 'x' : Math.abs(e.d[1]) > 0.999 ? 'y' : null, F = osa && O.prubezna(f, pr.materialy, osa), W = O.prubezna(p, pr.materialy, 'x'); if (!F || !W) return null;
    // osa spáry na podlaze přepočtená do souřadnic stěny
    const k = osa === 'x' ? 0 : 1, z = v => m.x0 + (v - e.A[k]) * e.d[k] - m.od, fc = z(F.p0 - f.spara / 2), st = m.x0 + sirka(p) / 2, c = fc + Math.round((st - fc) / F.t) * F.t;
    const w0 = W.p0 - p.spara / 2; p.ox += c - (w0 + Math.round((c - w0) / W.t) * W.t);
    let shodnych = 0, celkem = 0; const w = O.prubezna(p, pr.materialy, 'x').p0 - p.spara / 2;
    for (let x = fc + Math.ceil((m.x0 - fc + 1) / F.t) * F.t; x < m.x0 + sirka(p) - 1; x += F.t) { celkem++; const r = O.mod(x - w, W.t); if (Math.min(r, W.t - r) < 1) shodnych++; }
    return { shodnych, celkem };
  }
  /** Dlaždice, které pokračují přes roh, z podlahy na stěnu nebo za dilatační spárou: skupiny kusů z jedné dlaždice. */
  function pary(pr, RR, M = sestav(pr)) {
    const V = new Map(), klice = RR.map(R => { const K = new Map(); if (R && !R.chyba) for (const d of R.dlazdice) if (!d.cela) { if (!K.has(d.klic)) K.set(d.klic, []); K.get(d.klic).push(d); } return K; });
    const spoj = (a, b) => { const A = V.get(a) || new Set([a]), B = V.get(b) || new Set([b]); for (const x of B) A.add(x); for (const x of A) V.set(x, A); };
    const zarovne = (d, x, y, rot, q) => q.m.id === d.m.id && Math.abs(q.x - x) < 1 && Math.abs(q.y - y) < 1 && Math.abs(O.mod(q.rot - rot + 180, 360) - 180) < 0.1;
    const zkus = (ia, ib, T, rot) => { for (const [k, A] of klice[ia]) if (klice[ib].has(k)) for (const d of A) { const s = T(d.x, d.y); for (const q of klice[ib].get(k)) if (zarovne(d, s[0], s[1], d.rot + rot, q)) spoj(d, q); } };
    for (const r of M.rohy) { const a = pr.plochy[r.a], b = pr.plochy[r.b], v = O.navaz({ body: b.body, vyska0: b.vyska0 }, { body: a.body, ox: 0, oy: 0, vyska0: a.vyska0 }); if (r.a !== r.b) zkus(r.a, r.b, (x, y) => [x + v.ox, y + v.oy], 0); }
    for (const t of M.paty) { const f = pr.plochy[t.podlaha], p = pr.plochy[t.stena], e = hrany(f)[t.hrana], m = M.mista[t.stena], A = [e.A[0] + e.d[0] * m.od, e.A[1] + e.d[1] * m.od]; zkus(t.podlaha, t.stena, (x, y) => [m.x0 + (x - A[0]) * e.d[0] + (y - A[1]) * e.d[1], m.y0 - (p.vyska0 || 0) + (x - A[0]) * e.ven[0] + (y - A[1]) * e.ven[1]], -Math.atan2(e.d[1], e.d[0]) * 180 / Math.PI); }
    for (const K of klice) for (const D of K.values()) for (let i = 1; i < D.length; i++) if (D[i].m.id === D[0].m.id) spoj(D[0], D[i]);   // táž dlaždice rozdělená dilatací nebo pásem
    return [...new Set(V.values())].map(S => [...S].flatMap(d => d.kusy)).filter(S => S.length > 1);
  }

  /* ---------- sokl ---------- */
  /** Úseky podél stěn, kam patří sokl: hrany podlahy bez obložené stěny, bez vany a bez dveří. */
  function usekySoklu(pr, i, M = sestav(pr)) {
    const p = pr.plochy[i], V = []; if (!p.sokl) return V;
    for (const e of hrany(p)) {
      let U = [[0, e.L]]; const uber = (a, b) => { U = U.flatMap(([c, d]) => (b <= c || a >= d ? [[c, d]] : [[c, Math.min(a, d)], [Math.max(b, c), d]])).filter(q => q[1] - q[0] > 20); };
      for (const t of M.paty) if (t.podlaha === i && t.hrana === e.i) uber(t.od, t.od + t.delka);
      for (const o of p.otvory) if (o.tvar !== 'kruh') { const k = O.box(O.obrysOtvoru(o).map(q => [(q[0] - e.A[0]) * e.d[0] + (q[1] - e.A[1]) * e.d[1], (q[0] - e.A[0]) * e.ven[0] + (q[1] - e.A[1]) * e.ven[1]])); if (k[3] > -(p.okraj + 30) && k[1] < 0) uber(k[0], k[2]); }
      for (const [a, b] of U) V.push({ hrana: e.i, od: a, do: b, A: [e.A[0] + e.d[0] * a, e.A[1] + e.d[1] * a], B: [e.A[0] + e.d[0] * b, e.A[1] + e.d[1] * b], ven: e.ven });
    }
    let zbyva = p.sokl.dvere || 0;   // dveře ubírají z nejdelšího úseku, uprostřed
    while (zbyva > 0 && V.length) {
      const k = V.reduce((a, u, j) => (u.do - u.od > V[a].do - V[a].od ? j : a), 0), u = V[k], L = u.do - u.od, m = Math.min(zbyva, L), a = (L - m) / 2, f = t => [u.A[0] + (u.B[0] - u.A[0]) * t / L, u.A[1] + (u.B[1] - u.A[1]) * t / L];
      const casti = a > 20 ? [Object.assign({}, u, { do: u.od + a, B: f(a) }), Object.assign({}, u, { od: u.do - a, A: f(L - a) })] : []; V.splice(k, 1, ...casti); zbyva -= m; if (!casti.length && m < 1) break;
    }
    return V;
  }
  /** Rozdělení délky na kusy: celé délky a dva stejné kraje, když by zbyl proužek pod 60 mm. Součet kusů a spár dá délku. */
  function delkySoklu(L, a, s) {
    const n = Math.floor((L + s) / (a + s) + 1e-9), zb = L - n * (a + s); if (!n) return [L]; if (zb < 0.5) return Array(n).fill(a);
    if (zb >= 60) return Array(n).fill(a).concat(zb); if (n === 1) return [(L - s) / 2, (L - s) / 2];
    const e = (L - (n - 1) * a - n * s) / 2; return [e, ...Array(n - 1).fill(a), e];
  }
  function sokly(pr, M = sestav(pr)) {
    const polozky = [], kusy = [], typy = new Map(); let delka = 0;
    pr.plochy.forEach((p, i) => {
      if (p.typ !== 'podlaha' || !p.sokl) return; const m = O.podleId(pr.materialy, p.mat), [a, b] = O.rozmery(m, false), D = Math.max(a, b), K = Math.min(a, b), v = p.sokl.vys; if (m.tvar === 'sestihran' || v > K) return;
      for (const u of usekySoklu(pr, i, M)) {
        const L = u.do - u.od; delka += L; let x = 0;
        for (const w of delkySoklu(L, D, p.spara)) {
          // horní hrana soklu je tovární: leží na kraji dlaždice
          const R = a >= b ? [[0, b - v], [w, b - v], [w, b], [0, b]] : [[a - v, 0], [a, 0], [a, w], [a - v, w]], d = { a, b, m, S0: a * b, klic: 'sokl', sokl: true }, bx = O.box(R), zn = `${i}|${r1(w)}|${v}|${m.id}`;
          if (!typy.has(zn)) typy.set(zn, { cislo: typy.size + 1, m, a, b, pocet: 0, uzky: false, w, vys: v });
          const t = typy.get(zn), k = { O: [R], L: [R], plocha: w * v, w: bx[2] - bx[0], h: bx[3] - bx[1], lx: bx[0], ly: bx[1], dorez: null, uzky: false, strany: O.strany([R], a, b), druh: 'rovny', cislo: t.cislo, znacka: 'S' + t.cislo }; t.kus = t.kus || k; t.pocet++;
          polozky.push({ d, k, plocha: i }); kusy.push({ i, x0: x, w, u, v, m }); x += w + p.spara;
        }
      }
    });
    return { polozky, kusy, typy: [...typy.values()], delka };
  }

  /* ---------- lišty ---------- */
  /** Úseky lišt v souřadnicích ploch: [{i, druh, a, b, delka}]. */
  function listy(pr, RR, M = sestav(pr)) {
    const V = [], N = pr.nakup || {}, pridej = (i, druh, a, b) => { const delka = Math.hypot(b[0] - a[0], b[1] - a[1]); if (delka > 5) V.push({ i, druh, a, b, delka }); };
    pr.plochy.forEach((p, i) => {
      const l = p.listy || {}; if (!RR[i] || RR[i].chyba) return; const B = O.plochaKruhu(p.body) > 0 ? p.body : p.body.slice().reverse(), hran = p.otvory.filter(o => o.tvar !== 'kruh').map(o => O.obrysOtvoru(o));
      const mimo = (a, b, useky) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; let c = 0; for (const [m, n] of useky.sort((x, y) => x[0] - y[0]).concat([[L, L]])) { if (m > c + 0.01) pridej(i, 'ukoncovaci', [a[0] + d[0] * c, a[1] + d[1] * c], [a[0] + d[0] * Math.min(m, L), a[1] + d[1] * Math.min(m, L)]); c = Math.max(c, n); } };
      if (l.nahore || l.vlevo || l.vpravo) B.forEach((a, j) => {
        const b = B[(j + 1) % B.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) return; const n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L];   // ven z plochy
        if (!((l.nahore && n[1] > 0.7) || (l.vlevo && n[0] < -0.72) || (l.vpravo && n[0] > 0.72))) return;
        // kde na hranu dosahuje otvor, tam obklad není
        mimo(a, b, hran.map(R => { const T = R.map(q => [((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / L, -((q[0] - a[0]) * n[0] + (q[1] - a[1]) * n[1])]), k = O.box(T); return k[1] < 1 && k[3] > 1 ? [Math.max(0, k[0]), Math.min(L, k[2])] : null; }).filter(q => q && q[1] > q[0]));
      });
      if (l.otvory) for (const o of p.otvory) if (o.tvar !== 'kruh' && o.druh !== 'vana' && o.druh !== 'vpust') {
        const R = O.obrysOtvoru(o); R.forEach((a, j) => { const b = R[(j + 1) % 4], st = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / L, -(b[0] - a[0]) / L], ven = [st[0] + n[0] * 3, st[1] + n[1] * 3]; if (O.uvnitr(ven, p.body)) pridej(i, 'ukoncovaci', a, b); });
      }
    });
    if (N.listyRohy) for (const r of M.rohy) if (r.druh === 'vnejsi') { const m = M.mista[r.a], p = pr.plochy[r.a], x = m.x0 + sirka(p), y = z => z - (p.vyska0 || 0) + m.y0; pridej(r.a, 'rohova', [x, y(r.od)], [x, y(r.do)]); }
    if (N.prahy) for (const t of M.paty) for (const o of pr.plochy[t.stena].otvory) if (o.druh === 'dvere' && o.y - M.mista[t.stena].y0 < 60) { const e = hrany(pr.plochy[t.podlaha])[t.hrana], x = o.x - M.mista[t.stena].x0 + t.od, f = v => [e.A[0] + e.d[0] * v, e.A[1] + e.d[1] * v]; pridej(t.podlaha, 'prechodova', f(x), f(x + o.w)); }
    return V;
  }
  /** Nařezání lišt z tyčí: [{zbytek, kusy:[délka]}]; delší úseky se nastavují celou tyčí. */
  function tyce(delky, tyc, rez = 3) {
    const K = [], T = []; for (let d of delky) { while (d > tyc + 0.01) { K.push(tyc); d -= tyc; } if (d > 0.5) K.push(d); }
    for (const k of K.sort((a, b) => b - a)) { const t = T.find(x => x.zbytek >= k + (x.kusy.length ? rez : 0) - 0.01); if (t) { t.zbytek -= k + rez; t.kusy.push(k); } else T.push({ zbytek: tyc - k, kusy: [k] }); }
    return T;
  }

  /* ---------- hydroizolace ---------- */
  function rozsahHydro(p) { const b = O.box(p.body), h = p.hydro; if (!h) return null; if (p.typ === 'podlaha') return [b[0], b[1], b[2], b[3]]; const w = b[2] - b[0], k = h.do == null ? w : h.do, z = h.od || 0; return [b[0] + Math.min(z, k), b[1], b[0] + Math.min(w, Math.max(z, k)), Math.min(b[3], b[1] + h.vys)]; }
  /** Plochy, pásky do koutů, manžety a vnitřní tvarovky. Vana se počítá do plochy: izolace pokračuje i za ní. */
  function hydro(pr, M = sestav(pr)) {
    const V = { stena: 0, podlaha: 0, pasky: [], paska: 0, manzet: 0, vpusti: 0, tvarovek: 0 }, B = pr.plochy.map(rozsahHydro);
    pr.plochy.forEach((p, i) => {
      const b = B[i]; if (!b || b[2] <= b[0] || b[3] <= b[1]) return;
      const A = O.prunikTvaru([O.plochaKruhu(p.body) > 0 ? p.body : p.body.slice().reverse()], [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]]), D = p.otvory.filter(o => o.druh === 'okno' || o.druh === 'dvere').map(O.obrysOtvoru);
      V[p.typ === 'podlaha' ? 'podlaha' : 'stena'] += O.plochaTvaru(D.length && A.length ? O.rozdilTvaru(A.flat(), D) : A) / 1e6;
      for (const o of p.otvory) { const s = o.tvar === 'kruh' ? [o.x, o.y] : [o.x + o.w / 2, o.y + o.h / 2]; if (s[0] < b[0] || s[0] > b[2] || s[1] < b[1] || s[1] > b[3]) continue; if (o.druh === 'prostup' || o.druh === 'odpad') V.manzet++; else if (o.druh === 'vpust') V.vpusti++; }
    });
    const pas = (druh, delka, a, b) => { if (delka > 1) { V.pasky.push({ druh, delka, a, b }); V.paska += delka / 1000; } };
    for (const r of M.rohy) {
      const a = B[r.a], b = B[r.b]; if (!a || !b || r.druh === 'rovina') continue; const p = pr.plochy[r.a], q = pr.plochy[r.b], ba = O.box(p.body), bb = O.box(q.body); if (a[2] < ba[2] - 1 || b[0] > bb[0] + 1) continue;   // izolace musí do rohu dosahovat z obou stran
      const od = Math.max(r.od, (p.vyska0 || 0), (q.vyska0 || 0)), po = Math.min((p.vyska0 || 0) + a[3] - ba[1], (q.vyska0 || 0) + b[3] - bb[1]); pas('kout', po - od, r.a, r.b);
      const pt = M.paty.find(t => t.stena === r.a), f = pt && B[pt.podlaha]; if (f && od < 30) V.tvarovek++;
    }
    for (const t of M.paty) { const b = B[t.stena]; if (!b || !B[t.podlaha]) continue; pas('pata', b[2] - b[0], t.stena, t.podlaha); }
    return V;
  }

  /* ---------- nákup celého projektu ---------- */
  function nakup(pr, RR, M = sestav(pr)) {
    const S = sokly(pr, M), par = pary(pr, RR, M), N = O.nakup(pr, RR, { polozky: S.polozky, pary: par }), n = N.N;
    const L = listy(pr, RR, M), T = tyce(L.map(l => l.delka), n.lista), H = hydro(pr, M); pr.plochy.forEach((p, i) => { if (p.hydro && RR[i] && RR[i].G.tmel) { H.pasky.push({ druh: 'dilatace', delka: RR[i].G.tmel, a: i, b: i }); H.paska += RR[i].G.tmel / 1000; } }); const kg = H.stena * n.hydroStena + H.podlaha * n.hydroPodlaha;
    // tmel: každý kout a přechod podlahy jen jednou, horní hrana obkladu se netmelí
    N.silikon -= (M.rohy.reduce((s, r) => s + r.do - r.od, 0) + M.paty.reduce((s, t) => s + t.delka, 0) + pr.plochy.reduce((s, p, i) => s + (p.typ === 'stena' && RR[i] && !RR[i].chyba ? sirka(p) : 0), 0)) / 1000;
    N.M = M; N.sokl = S; N.pary = par.length; N.spolecnych = 0; N.zParu = 0;
    for (const r of N.radky) for (const z of r.zasoba) { const P = new Set(z.kusy.map(u => (u.k.znacka || '').replace(/\d+$/, ''))); if (P.size > 1) N.spolecnych++; if (z.par) N.zParu++; }
    N.listy = { useky: L, delka: L.reduce((s, l) => s + l.delka, 0), tyce: T, kusu: T.length, cena: T.length * n.listaCena };
    N.hydro = Object.assign(H, { kg, baleni: Math.ceil(kg * (1 + n.rezMat / 100) / n.hydroBal - 1e-9), roli: Math.ceil(H.paska * 1.1 / n.paskaBal - 1e-9) });   // páska +10 % na přesahy
    N.hydro.cena = N.hydro.baleni * n.hydroCena + N.hydro.roli * n.paskaCena + (H.manzet + H.vpusti) * n.manzetaCena;
    N.cena += N.listy.cena + N.hydro.cena; return N;
  }

  /* ---------- zakládací linka, pořadí a postup ---------- */
  /** Spodní hrana první celé řady: {y v ploše, z nad podlahou, cela: řada stojí přímo na podlaze, dorez}. Jen pro vodorovné řady. */
  function linka(p, mats, R) {
    if (p.typ !== 'stena' || !R || R.chyba) return null; const J = O.prubezna(p, mats, 'y'); if (!J || p.vzor === 'rady') return null;
    const b = R.G.box, y = J.p0 + Math.ceil((b[1] - 0.5 - J.p0) / J.t) * J.t; if (y > b[3] - 1) return null;
    const cela = y - b[1] <= 0.5; return { y, z: (p.vyska0 || 0) + y - O.box(p.body)[1], cela, dorez: cela ? 0 : y - b[1] - p.spara };
  }
  /** Společná výška linky pro víc stěn (do 1 mm), jinak null. */
  function spolecnaLinka(pr, RR) { const V = pr.plochy.map((p, i) => linka(p, pr.materialy, RR[i])).filter(Boolean); return V.length && V.every(l => Math.abs(l.z - V[0].z) < 1 && l.cela === V[0].cela) ? V[0] : null; }
  /** Pořadí lepení: stěna od linky nahoru, spodní řada nakonec; podlaha od osy k protější stěně, pak ke dveřím. V řadě od středu ven, celé před řezanými.
      Vrací {kroky: [[indexy dlaždic]…], faze: počet kroků první fáze} */
  function poradi(pr, i, R, M) {
    const p = pr.plochy[i], D = R.dlazdice, L = linka(p, pr.materialy, R), b = R.G.box, r = O.roztece(p, pr.materialy), sx = (b[0] + b[2]) / 2, sy = (b[1] + b[3]) / 2; let kam = [0, -1];
    if (p.typ === 'podlaha' && M) for (const t of M.paty) if (t.podlaha === i && pr.plochy[t.stena].otvory.some(o => o.druh === 'dvere')) kam = hrany(p)[t.hrana].ven;
    const svisle = O.mod(Math.round((p.uhel || 0) / 90), 2) === 1, krokR = Math.max(5, p.typ === 'stena' ? (svisle ? r.A : r.B) : Math.abs(kam[1]) > 0.7 !== svisle ? r.B : r.A);
    const V = D.map((d, j) => {
      const c = [(d.box[0] + d.box[2]) / 2, (d.box[1] + d.box[3]) / 2]; let f, rada, strana;
      if (p.typ === 'stena') { const dole = L && !L.cela && d.box[1] < L.y - 1; f = dole ? 1 : 0; rada = Math.round((c[1] - (L ? L.y : b[1])) / krokR - 0.5); strana = Math.abs(c[0] - sx); }
      else { const v = (c[0] - sx) * kam[0] + (c[1] - sy) * kam[1]; f = v > krokR * 0.25 ? 1 : 0; rada = Math.round(Math.abs(v) / krokR); strana = Math.abs((c[0] - sx) * kam[1] - (c[1] - sy) * kam[0]); }
      return { j, f, rada, cela: d.cela ? 0 : 1, strana };
    }).sort((a, c) => a.f - c.f || a.rada - c.rada || a.cela - c.cela || a.strana - c.strana || a.j - c.j);
    const kroky = []; let po = null, faze = 0; for (const v of V) { const k = v.f + ';' + v.rada; if (k !== po) { kroky.push([]); po = k; if (!v.f) faze = kroky.length; } kroky[kroky.length - 1].push(v.j); }
    return { kroky, faze };
  }

  /** Dlaždice, od které se rozměřuje: v první kladené řadě nejblíž středu. Vrací {x, y} od rohu plochy k jejímu levému dolnímu rohu,
      u šikmých a proplétaných vzorů (bez krajních kót) k nejnižšímu rohu první celé dlaždice; pak je navíc roh: true. */
  function vychozi(pr, i, R, M) {
    const K = poradi(pr, i, R, M).kroky.flat(); if (!K.length) return null; const p = pr.plochy[i], b = O.box(p.body);
    if (!O.kraje(p, pr.materialy, R.G)) { const j = K.find(q => R.dlazdice[q].cela); if (j == null) return null; const q = R.dlazdice[j].O.reduce((a, c) => (!a || c[1] < a[1] - 0.01 || (c[1] < a[1] + 0.01 && c[0] < a[0]) ? c : a), null); return { x: q[0] - b[0], y: q[1] - b[1], roh: true }; }
    const d = R.dlazdice[K[0]], k = d.cela ? d.box : O.box(d.kusy[0].O[0]); return { x: k[0] - b[0], y: k[1] - b[1] };
  }
  /** Postup prací: [{nadpis, radky: [text]}]. Čísla patří k tomuto projektu, pořadí je obvyklé, ne jediné možné. */
  function postup(pr, RR, N, M = N.M) {
    const V = [], krok = (nadpis, radky) => { if (radky.length) V.push({ nadpis, radky }); }, S = pr.plochy, st = S.map((p, i) => i).filter(i => S[i].typ === 'stena' && !RR[i].chyba), po = S.map((p, i) => i).filter(i => S[i].typ === 'podlaha' && !RR[i].chyba);
    const jm = i => (S.length > 1 ? O.pismeno(i) + ' ' : '') + S[i].nazev, L = new Map(st.map(i => [i, linka(S[i], pr.materialy, RR[i])])), sp = spolecnaLinka(pr, RR), pocty = K => [K.filter(d => d.cela).length, K.filter(d => !d.cela).length], H = N.hydro;
    krok('Podklad', ['Plochy přeměřte a zkontrolujte rovinnost. Podklad připravte a napenetrujte podle návodu k lepidlu.']);
    if (H.kg) krok('Hydroizolace', [`Ve dvou vrstvách ${f1(H.stena + H.podlaha)} m², dohromady asi ${f1(H.kg)} kg.`].concat(H.paska > 0.05 ? [`Do první vrstvy vložte pásku do koutů: ${f1(H.paska)} m.`] : [], H.manzet + H.vpusti ? [`Na trubky, odpady a vpusti patří těsnicí manžeta: ${H.manzet + H.vpusti} ks.`] : []));
    const li = [], nahore = i => (S[i].vyska0 || 0) >= 30, zac = st.filter(i => L.get(i)), v0 = zac.length ? S[zac[0]].vyska0 || 0 : 0, vJedne = sp && zac.every(i => (S[i].vyska0 || 0) === v0);   // nahore = obklad začíná nad podlahou, třeba nad kuchyňskou deskou
    if (vJedne && sp.cela) li.push(v0 >= 30 ? `První řada je celá a začíná na spodní hraně obkladu, ${f1(v0)} mm nad podlahou. Vodorovnost ověřte laserem.` : 'První řada na stěnách je celá a stojí na podlaze. Vodorovnost ověřte laserem, podlaha rovná být nemusí.');
    else if (vJedne) { li.push(v0 >= 30 ? `Narýsujte vodorovnou linku ${f1(sp.z)} mm nad podlahou, to je ${f1(sp.z - v0)} mm nad spodní hranou obkladu. Je to spodní hrana první celé řady.` : zac.length > 1 ? `Na všech stěnách narýsujte vodorovnou linku ${f1(sp.z)} mm nad nejnižším místem podlahy. Je to spodní hrana první celé řady.` : `Narýsujte vodorovnou linku ${f1(sp.z)} mm nad nejnižším místem podlahy. Je to spodní hrana první celé řady.`); if (sp.z < 1000) li.push(`Od metrové výšky je linka ${f1(1000 - sp.z)} mm dolů.`); }
    else for (const i of zac) li.push(L.get(i).cela ? `${jm(i)}: první řada je celá, začíná na spodní hraně obkladu.` : `${jm(i)}: vodorovná linka ${f1(L.get(i).z)} mm nad nejnižším místem podlahy.`);
    krok('Vodorovná linka', li);
    const dole = i => { const k = poradi(pr, i, RR[i], M); return [k.kroky.slice(0, k.faze).flat().map(j => RR[i].dlazdice[j]), k.kroky.slice(k.faze).flat().map(j => RR[i].dlazdice[j])]; };
    const zacni = (v, podlaha) => (!v ? '' : v.roh ? ` První dlaždici usaďte spodním rohem ${f1(v.x)} mm od levého a ${f1(v.y)} mm od dolního kraje, v tištěném plánu je tam červený kříž.` : podlaha ? ` První dlaždici položte ${f1(v.x)} mm od levého a ${f1(v.y)} mm od dolního kraje plánu.` : ` Levý kraj první dlaždice je ${f1(v.x)} mm od levého kraje stěny.`);
    krok('Stěny', st.map(i => { const [n] = dole(i), [c, r] = pocty(n), v = vychozi(pr, i, RR[i], M); return `${jm(i)}: celých ${c}, řezaných ${r}.` + zacni(v, false); }));
    krok('Podlaha', po.map(i => { const v = vychozi(pr, i, RR[i], M); return `${jm(i)}: celých ${RR[i].celych}, řezaných ${RR[i].rezanych}.` + zacni(v, true); }).concat(po.length ? ['Pokračujte od osy k protější stěně, zbytek pak směrem ke dveřím.'] : []));
    const sd = st.filter(i => dole(i)[1].length); krok('Spodní řada stěn', sd.map(i => { const [, n] = dole(i), l = L.get(i); return `${jm(i)}: ${n.length} ks, výška kolem ${f1(l.dorez)} mm.`; }).concat(!sd.length ? [] : [sd.every(nahore) ? 'Doplňte ji nakonec, až horní řady drží.' : po.length ? 'Doplňte ji, až bude podlaha pochozí, a kusy přeměřte podle hotové dlažby.' : 'Doplňte ji nakonec. Když se bude dělat i podlaha, až po ní.']));
    const d = []; if (N.listy.kusu) d.push(`Lišty ${f1(N.listy.delka / 1000)} m, tyčí: ${N.listy.kusu}. Osazují se do lepidla zároveň s krajní řadou.`); if (N.sokl.delka) d.push(`Sokl ${f1(N.sokl.delka / 1000)} m, kusů: ${N.sokl.polozky.length}.`); krok('Lišty a sokl', d);
    krok('Spárování', ['Spárujte, až lepidlo zatvrdne.', `Kouty, přechod podlahy a stěny a dilatační spáry vyplňte pružným tmelem: ${f1(N.silikon)} m.`]); return V;
  }

  /* ---------- dilatační spáry ---------- */
  /** Vzor dokola od první stěny tak, aby na všech stěnách vyšlo co nejmíň úzkých dořezů. ms = kolik času smí hledat. */
  function dokolaNejlepsi(pr, i = 0, ms = 1500) {
    const M = sestav(pr), p = pr.plochy[i], P = O.roztece(p, pr.materialy).a, x0 = p.ox, t = Date.now(), K = 40; let nej = null, v = null;
    // pořadí kandidátů skáče po celé periodě, aby i předčasný konec prošel zhruba všechno
    for (let k = 0; k < K; k++) { p.ox = x0 + P * ((k * 17) % K) / K; v = vedDokola(pr, i, M); let s = 0, m = Infinity; for (const q of pr.plochy) if (q.typ === 'stena') { const r = O.rozloz(q, pr.materialy); s += r.chyba ? 1000 : r.uzkych; if (r.nejmensi != null) m = Math.min(m, r.nejmensi); } if (!nej || s < nej.s || (s === nej.s && m > nej.m + 0.5)) nej = { s, m, ox: p.ox }; if (Date.now() - t > ms) break; }
    p.ox = nej.ox; v = vedDokola(pr, i, M); return Object.assign(v, { uzkych: nej.s });
  }
  /** Doplní dilatační spáry tak, aby pole nepřesáhla doporučené rozměry; dělí přednostně ve vnitřních rozích obrysu. Vrací, kolik jich přidal. */
  function navrhniDilataci(p, mats, s = 5) {
    const mez = p.typ === 'stena' ? 4500 : p.topeni ? 4000 : 8000, plo = p.typ === 'podlaha' && p.topeni ? 12e6 : Infinity, B = O.plochaKruhu(p.body) > 0 ? p.body : p.body.slice().reverse(); let n = 0; p.dilatace = p.dilatace || [];
    const zub = [[], []]; B.forEach((q, i) => { const a = B[(i + B.length - 1) % B.length], c = B[(i + 1) % B.length]; if ((q[0] - a[0]) * (c[1] - q[1]) - (q[1] - a[1]) * (c[0] - q[0]) < -1) { zub[0].push(q[0]); zub[1].push(q[1]); } });
    const G = O.oblast(p);
    for (let k = 0; k < 30; k++) {
      const F = O.pole(p, mats, G).filter(f => Math.max(f.w, f.h) > mez + 1 || f.plocha > plo); if (!F.length) break;
      const f = F.sort((a, b) => b.plocha - a.plocha)[0], o = f.w >= f.h ? 0 : 1, a = f.box[o], L = o ? f.h : f.w, st = a + L / 2, kand = zub[o].filter(v => v > a + L * 0.25 && v < a + L * 0.75).sort((x, y) => Math.abs(x - st) - Math.abs(y - st));
      // přitažení na spáru nesmí pole přetáhnout přes mez: díl míří na celočíselné dělení, ne na polovinu
      const dil = Math.max(2, Math.ceil(L / (mez - 100))), v = kand.length ? kand[0] : dil === 2 ? st : a + L / dil; p.dilatace.push({ id: O.noveId('d'), osa: o ? 'y' : 'x', v: r1(v), s }); n++;
    }
    return n;
  }

  /* ---------- kontrola celku ---------- */
  const f1 = v => { const x = Math.round(v * 10) / 10; return !uzel && window.I18N ? I18N.cislo(x) : String(x).replace('.', ','); };   // eslint-disable-line no-undef
  function kontrola(pr, RR, M = sestav(pr)) {
    const N = [], P = (u, text) => N.push({ u, text }), S = pr.plochy, jm = i => O.pismeno(i);
    const volne = S.map((p, i) => i).filter(i => S[i].typ === 'stena' && M.mista[i].hrana == null), jePod = S.some(p => p.typ === 'podlaha');
    if (jePod && volne.length) P('tip', `Stěny, které nesedí k žádné hraně podlahy: ${volne.map(jm).join(', ')}. Srovnejte rozměry, nebo hranu vyberte v části Místnost.`);
    const L = S.map((p, i) => linka(p, pr.materialy, RR[i])).filter(Boolean); if (L.length > 1 && !spolecnaLinka(pr, RR)) P('tip', 'Vodorovné spáry nejsou na všech stěnách ve stejné výšce. Srovná je nabídka Zarovnat.');
    for (const r of M.rohy) if (r.druh === 'vnejsi' && !(pr.nakup || {}).listyRohy) { P('tip', `Vnější roh ${jm(r.a)}/${jm(r.b)} potřebuje rohovou lištu nebo řez na 45°.`); break; }
    S.forEach((p, i) => {
      if (p.typ !== 'podlaha') return; if (!p.hydro && p.otvory.some(o => o.druh === 'vpust')) P('var', `${jm(i)}: podlaha s vpustí potřebuje pod dlažbou hydroizolaci.`);
      if (p.sokl) { const m = O.podleId(pr.materialy, p.mat), k = Math.min(m.a, m.b); if (m.tvar === 'sestihran') P('var', `${jm(i)}: ze šestihranu sokl nařezat nejde.`); else if (p.sokl.vys > k) P('var', `${jm(i)}: sokl je vyšší než kratší strana dlaždice (${f1(k)} mm).`); }
    });
    S.forEach((p, i) => { if (!p.hydro) return; for (const t of M.paty) if ((t.stena === i || t.podlaha === i) && !S[t.stena === i ? t.podlaha : t.stena].hydro) { P('tip', `${jm(i)}: hydroizolace má u podlahy navázat na sousední plochu (aspoň pruh nad podlahou).`); break; } });
    return N;
  }

  /* ---------- místnost najednou ---------- */
  /** Stěny kolem podlahy podle jejího obrysu; vana z podlahy se promítne i na stěny. */
  function stenyKolem(pod, H, vzor, vyskaVany = 560) {
    return hrany(pod).map((e, k) => {
      const p = O.novaPlocha(Object.assign({}, vzor, { nazev: 'Stěna ' + (k + 1), typ: 'stena', body: O.obdelnik(r1(e.L), H), otvory: [] }));
      for (const o of pod.otvory) if (o.druh === 'vana') { const b = O.box(O.obrysOtvoru(o).map(q => [(q[0] - e.A[0]) * e.d[0] + (q[1] - e.A[1]) * e.d[1], (q[0] - e.A[0]) * e.ven[0] + (q[1] - e.A[1]) * e.ven[1]])); if (b[3] > -30 && Math.min(b[2], e.L) - Math.max(b[0], 0) > 30) { const x = Math.max(0, b[0]); p.otvory.push(O.novyOtvor('vana', { x: r1(x), y: 0, w: r1(Math.min(e.L, b[2]) - x), h: Math.min(H, vyskaVany) })); } }
      return p;
    });
  }

  /* ---------- porovnání variant ---------- */
  /** formaty = [{a, b, tl, cenaM2, ksBal, tvar?, nazev}], vzory = [{vzor, posun, uhel, nazev}], rozsah = indexy ploch. Generátor: po každé variantě vrátí podíl hotového; výsledek = řádky. */
  function* varianty(pr, formaty, vzory, rozsah, priorita = 'vyvazene') {
    const V = [], celkem = formaty.length * vzory.length; let n = 0;
    for (const f of formaty) for (const z of vzory) {
      const x = O.kopie(pr); x.plochy = rozsah.map(i => x.plochy[i]); x.aktivni = 0; const m = O.novyMaterial(Object.assign({}, f, { id: 'varianta' })); x.materialy.push(m);
      for (const p of x.plochy) Object.assign(p, { mat: m.id, mat2: null, dekor: {}, stridat: false, otocit: false }, { vzor: z.vzor, posun: z.posun == null ? 50 : z.posun, uhel: z.uhel || 0 });
      const g = O.hledejVse(x, priorita); for (let k = g.next(); !k.done; k = g.next()) yield (n + O.cl(k.value, 0, 1)) / celkem;
      const RR = x.plochy.map(p => O.rozloz(p, x.materialy)), N = nakup(x, RR), r = N.radky.find(q => q.m.id === m.id), nejm = RR.map(q => q.nejmensi).filter(q => q != null), chyba = RR.some(q => q.chyba) || !r;
      V.push({ f, z, chyba, kusu: chyba ? 0 : r.kusu, koupit: chyba ? 0 : r.nakoupit, rezanych: RR.reduce((s, q) => s + q.rezanych, 0), uzkych: RR.reduce((s, q) => s + q.uzkych, 0), nejmensi: nejm.length ? Math.min(...nejm) : null, odpad: chyba ? 0 : r.odpad, cena: chyba ? 0 : r.cena, pocatky: x.plochy.map(p => [p.ox, p.oy]), R0: RR[0], p0: x.plochy[0] });
      n++; yield n / celkem;
    }
    return V;
  }

  const API = { VZOR_POLE, hrany, sestav, bod, navazNa, vedDokola, nesoulad, dokolaNejlepsi, zPodlahy, srovnejSPodlahou, pary, usekySoklu, delkySoklu, sokly, listy, tyce, rozsahHydro, hydro, nakup, linka, spolecnaLinka, poradi, vychozi, postup, navrhniDilataci, kontrola, stenyKolem, varianty, sirka, vyska };
  if (uzel) module.exports = API; else window.OBKLADY_MISTNOST = API;
})();
