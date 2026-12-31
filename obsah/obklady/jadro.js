/* Kladečský plán obkladů a dlažby – jádro bez DOM (test: node _test/obklady_test.js).
   Jednotka = milimetr, počátek plochy vlevo dole, osa y míří nahoru (u podlahy pohled shora).

   projekt  = {verze, id, nazev, plochy:[plocha], aktivni, materialy:[material], nakup:{…}}
   material = {id, nazev, tvar:'obdelnik'|'sestihran', a, b, tl, barva, ksBal, cenaM2, smer}   a × b = šířka × výška líce
   plocha   = {id, nazev, typ:'stena'|'podlaha', body:[[x,y]…], otvory:[otvor], mat, mat2, vzor, posun, stridat, uhel, otocit,
               n1, n2, seed, spara, okraj, ox, oy, mez, topeni, dekor:{'m:i:j': idMaterialu},
               pasy:[pas|zona], dilatace:[{id, osa:'x'|'y', v, s}], vyska0, hrana, hranaOd, roh, listy, hydro, sokl}
   pas      = {id, druh:'pas', y, h, mat, otocit, zarov, ox, naSpare}          vodorovný pás přes celou šířku; na spáře obklad nad sebou posune
   zona     = {id, druh:'zona', x, y, w, h, mat, vzor, posun, uhel, otocit, zarov, naSpare}   obdélník s jiným obkladem
   vyska0   = spodní hrana stěny nad podlahou; hrana, roh, listy, hydro a sokl viz mistnost.js
   otvor    = {id, druh, tvar:'obdelnik', x, y, w, h} | {id, druh, tvar:'kruh', x, y, r}   (kruh: x, y = střed)

   rozloz(plocha, materialy) → dlaždice (celé, řezané) oříznuté na plochu bez otvorů, přes Clipper.
   narezej(…)                → z kolika dlaždic se řezané kusy dají nařezat (odřezek se použije jinde).
   V prohlížeči window.OBKLADY. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const C = uzel ? require('../lib/clipper.min.js') : window.ClipperLib;
  const M = 100;                 // Clipper počítá v setinách milimetru
  const TOL = 0.5;               // zásah do půl milimetru se neřeže (vejde se do spáry)
  const NEJVIC = 12000;          // víc dlaždic na jedné ploše už nemá smysl kreslit
  const RAD = Math.PI / 180;

  /* ---------- drobnosti ---------- */
  let cit = 0;
  const noveId = p => p + Date.now().toString(36) + (++cit).toString(36);
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const mod = (v, m) => ((v % m) + m) % m;
  const kopie = o => JSON.parse(JSON.stringify(o));
  function plochaKruhu(R) { let s = 0; for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; }
  const obvod = R => R.reduce((s, p, i) => { const q = R[(i + 1) % R.length]; return s + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
  function box(B) { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const p of B) { if (p[0] < a) a = p[0]; if (p[0] > c) c = p[0]; if (p[1] < b) b = p[1]; if (p[1] > d) d = p[1]; } return [a, b, c, d]; }
  function uvnitr(p, R) { let v = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const a = R[i], b = R[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) v = !v; } return v; }
  const uvnitrVse = (p, O) => O.reduce((v, R) => v !== uvnitr(p, R), false);
  const nah = n => { let a = (n * 2654435761) >>> 0; a ^= a >>> 15; a = Math.imul(a, 2246822519) >>> 0; a ^= a >>> 13; a = Math.imul(a, 3266489917) >>> 0; return ((a ^ (a >>> 16)) >>> 0) / 4294967296; };

  /* ---------- Clipper ---------- */
  const naC = R => R.map(p => ({ X: Math.round(p[0] * M), Y: Math.round(p[1] * M) }));
  const zC = P => P.map(p => [p.X / M, p.Y / M]);
  function strom(druh, A, B) {   // → [[vnější, díra…]…], vnější proti směru hodin, díry po směru
    const c = new C.Clipper(), t = new C.PolyTree(), NZ = C.PolyFillType.pftNonZero;
    c.AddPaths(A, C.PolyType.ptSubject, true); if (B && B.length) c.AddPaths(B, C.PolyType.ptClip, true);
    c.Execute(druh, t, NZ, NZ);
    const V = [], smer = (R, kladne) => ((plochaKruhu(R) > 0) === kladne ? R : R.slice().reverse());
    const projdi = u => { for (const x of u.Childs()) { if (!x.IsHole()) V.push([smer(zC(x.Contour()), true), ...x.Childs().map(d => smer(zC(d.Contour()), false))]); projdi(x); } };
    projdi(t);
    return V;
  }
  const prunik = (A, B) => strom(C.ClipType.ctIntersection, A, B), rozdil = (A, B) => strom(C.ClipType.ctDifference, A, B);
  /** Průnik a rozdíl tvarů v milimetrech pro ostatní moduly; tvar = seznam obrysů. */
  const prunikTvaru = (A, B) => prunik(A.map(naC), B.map(naC)), rozdilTvaru = (A, B) => rozdil(A.map(naC), B.map(naC)), plochaTvaru = V => V.reduce((s, O) => s + O.reduce((t, R) => t + plochaKruhu(R), 0), 0);
  function odsad(R, d) { const o = new C.ClipperOffset(6), V = new C.Paths(); o.AddPaths(R, C.JoinType.jtMiter, C.EndType.etClosedPolygon); o.Execute(V, d * M); return V; }
  /** Smí se obrys použít? (aspoň tři body, neprotíná sám sebe, má plochu) */
  function obrysVadny(B) {
    if (!B || B.length < 3) return true;
    const n = B.length;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      const a = B[i], b = B[(i + 1) % n], c = B[j], d = B[(j + 1) % n], k = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      if (k(a, b, c) * k(a, b, d) < 0 && k(c, d, a) * k(c, d, b) < 0) return true;
    }
    return Math.abs(plochaKruhu(B)) < 100;
  }

  /* ---------- plocha k obložení ---------- */
  const kruh = (x, y, r, n = 48) => Array.from({ length: n }, (_, i) => [x + r * Math.cos(2 * Math.PI * i / n), y + r * Math.sin(2 * Math.PI * i / n)]);
  const obrysOtvoru = o => (o.tvar === 'kruh' ? kruh(o.x, o.y, o.r) : [[o.x, o.y], [o.x + o.w, o.y], [o.x + o.w, o.y + o.h], [o.x, o.y + o.h]]);
  /** Obrys bez obvodové spáry a bez hranatých otvorů (R1); kulaté prostupy zvlášť, ať nepletou měření dořezů. */
  function oblast(p) {
    const vnejsi = p.body.slice(); if (plochaKruhu(vnejsi) < 0) vnejsi.reverse();
    let A = [naC(vnejsi)];
    if (p.okraj > 0) A = odsad(A, -p.okraj);
    const H = p.otvory.filter(o => o.tvar !== 'kruh').map(o => naC(obrysOtvoru(o))), K = p.otvory.filter(o => o.tvar === 'kruh');
    const R1 = A.length ? rozdil(A, H) : [];
    const hrany = hranyOblasti(R1);
    const ploch = V => V.reduce((s, O) => s + O.reduce((t, R) => t + plochaKruhu(R), 0), 0);
    const vse = K.length ? rozdil(R1.flat().map(naC), K.map(o => naC(obrysOtvoru(o)))) : R1;
    const vnitrek = zC2(A), hruba = Math.abs(plochaKruhu(p.body));
    const bezOkraje = rozdil([naC(vnejsi)], H.concat(K.map(o => naC(obrysOtvoru(o)))));
    return { R1, C1: R1.flat().map(naC), kruhy: K, hrany, vse, obrys: vnitrek, box: box(vnitrek.flat().length ? vnitrek.flat() : p.body), hruba, cista: ploch(bezOkraje), kryta: ploch(vse) };
  }
  const zC2 = A => A.map(zC);
  function hranyOblasti(O1) { const V = []; for (const O of O1) for (const R of O) for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length]; V.push([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]); } return V; }

  /* ---------- vzory ---------- */
  const VZORY = {
    strih: { nazev: 'Na střih', popis: 'spáry průběžné oběma směry' },
    vazba: { nazev: 'Na vazbu', popis: 'řady posunuté o část dlaždice' },
    nahodna: { nazev: 'Volná vazba', popis: 'řady posunuté náhodně, hlavně u prken' },
    stromecek: { nazev: 'Stromeček', popis: 'rybí kost z obdélníků' },
    stromecek2: { nazev: 'Dvojitý stromeček', popis: 'rybí kost po dvojicích' },
    kosik: { nazev: 'Košíkový vzor', popis: 'čtverce z obdélníků střídavě na výšku a na šířku' },
    vetrnik: { nazev: 'Dva formáty – větrník', popis: 'velká dlaždice a malá vložená', dva: true },
    rady: { nazev: 'Dva formáty – střídání řad', popis: 'několik řad jednoho a několik druhého formátu', dva: true },
    sestihran: { nazev: 'Šestihran', popis: 'plástev z šestihranných dlaždic' },
  };
  const podleId = (S, id) => S.find(m => m.id === id) || S[0];
  const LEZICI = ['stromecek', 'stromecek2', 'kosik'];   // vzory, kde se počítá s delší stranou vodorovně
  const rozmery = (m, otocit) => (otocit && m.tvar !== 'sestihran' ? [m.b, m.a] : [m.a, m.tvar === 'sestihran' ? m.a * 2 / Math.sqrt(3) : m.b]);
  /** Obrys dlaždice v jejích souřadnicích; šestihran stojí na špičce, a = šířka přes rovné strany. */
  function obrysDlazdice(m, a, b) {
    if (m.tvar !== 'sestihran') return [[0, 0], [a, 0], [a, b], [0, b]];
    return [[a / 2, 0], [a, b / 4], [a, 3 * b / 4], [a / 2, b], [0, 3 * b / 4], [0, b / 4]];
  }
  function rozmeryVzoru(p, m) { const [a, b] = rozmery(m, p.otocit); return LEZICI.includes(p.vzor) && m.tvar !== 'sestihran' && b > a ? [b, a] : [a, b]; }
  /** Mříže vzoru: každá dlaždice vzoru má vlastní dvojici posunů. Vrací {mrize:[{x,y,rot,m,a,b,v1,v2}], osaX, osaY}. */
  function vzorMrize(p, mats, ybox) {
    const m1 = podleId(mats, p.mat), m2 = podleId(mats, p.mat2 || p.mat), s = p.spara;
    const [a, b] = rozmeryVzoru(p, m1), A = a + s, B = b + s, zaklad = { x: 0, y: 0, rot: 0, m: m1, a, b };
    const D = (o, v1, v2) => Object.assign({}, zaklad, o, { v1, v2 });
    const k = m1.tvar === 'sestihran' ? 'sestihran' : p.vzor;   // 'sestihran' u obdélníkové dlaždice spadne na střih
    if (k === 'sestihran' && m1.tvar !== 'sestihran') return { mrize: [D({}, [A, 0], [0, B])], osaX: A, osaY: B };
    // dlaždice nastojato (otočená o 90°) v buňce [x, y] vysoké A a široké B
    const stoji = (x, y, v1, v2) => D({ x: x + b, y, rot: 90 }, v1, v2);
    switch (k) {
      case 'vazba': {
        const q = cl(p.posun || 0, 0, 100) / 100 * A;
        if (p.stridat) return { mrize: [D({}, [A, 0], [0, 2 * B]), D({ x: q, y: B }, [A, 0], [0, 2 * B])], osaX: A, osaY: B };
        return { mrize: [D({}, [A, 0], [q, B])], osaX: A, osaY: B };
      }
      case 'nahodna': {
        const V = [], od = Math.floor(ybox[0] / B) - 1, po = Math.ceil(ybox[1] / B) + 1, mez = cl(p.posun || 0, 0, 45) / 100;
        let pred = 0;
        const radek = {};
        const posunRady = j => { // vzdálenost od sousední řady aspoň mez × délka; počítá se vždy od nulté řady, aby posun počátku vzor neměnil
          if (radek[j] != null) return radek[j];
          if (j === 0) return (radek[0] = 0);
          pred = posunRady(j > 0 ? j - 1 : j + 1);
          return (radek[j] = mod(pred + mez + nah((p.seed || 1) * 7919 + j * 31 + 100003) * (1 - 2 * mez), 1));
        };
        const kroky = Math.max(Math.abs(od), Math.abs(po)); for (let j = 0; j <= kroky; j++) { posunRady(j); posunRady(-j); }
        for (let j = od; j <= po; j++) V.push(D({ x: posunRady(j) * A, y: j * B, j }, [A, 0], null));
        return { mrize: V, osaX: A, osaY: B };
      }
      case 'stromecek': { const v1 = [B, B], v2 = [-A, A]; return { mrize: [D({}, v1, v2), stoji(0, B, v1, v2)] }; }
      case 'stromecek2': {
        const D2 = 2 * B, v1 = [D2, D2], v2 = [-A, A];
        return { mrize: [D({}, v1, v2), D({ y: B }, v1, v2), stoji(0, D2, v1, v2), stoji(B, D2, v1, v2)] };
      }
      case 'kosik': { // n dlaždic vedle sebe tvoří čtverec A × nB; přesně jen když A = n·B, jinak zůstane širší spára
        const n = Math.max(1, Math.round(A / B)), S = Math.max(A, n * B), v1 = [S, S], v2 = [S, -S], V = [], kr = S / n;
        for (let i = 0; i < n; i++) { V.push(D({ x: (S - A) / 2, y: i * kr }, v1, v2)); V.push(stoji(S + i * kr, (S - A) / 2, v1, v2)); }
        return { mrize: V, osaX: 2 * S, osaY: 2 * S };
      }
      case 'vetrnik': {
        const [c, d] = rozmery(m2, false), P = c + s, Q = d + s, v1 = [A, Q], v2 = [-P, B];
        return { mrize: [D({}, v1, v2), D({ x: A, y: 0, m: m2, a: c, b: d }, v1, v2)] };
      }
      case 'rady': {
        const [c, d] = rozmery(m2, false), n1 = Math.max(1, p.n1 | 0 || 1), n2 = Math.max(1, p.n2 | 0 || 1), H = n1 * B + n2 * (d + s), V = [], q = cl(p.posun || 0, 0, 100) / 100;
        for (let i = 0; i < n1; i++) V.push(D({ x: (i % 2) * q * A, y: i * B }, [A, 0], [0, H]));
        for (let i = 0; i < n2; i++) V.push(D({ x: (i % 2) * q * (c + s), y: n1 * B + i * (d + s), m: m2, a: c, b: d }, [c + s, 0], [0, H]));
        return { mrize: V, osaX: A, osaY: H };
      }
      case 'sestihran': {
        const h = 1.5 * b / 2 + s * Math.sqrt(3) / 2;   // svislá rozteč řad; spára měřená kolmo mezi rovnými stranami
        return { mrize: [D({}, [A, 0], [0, 2 * h]), D({ x: A / 2, y: h }, [A, 0], [0, 2 * h])], osaX: A, osaY: 2 * h };
      }
      default: return { mrize: [D({}, [A, 0], [0, B])], osaX: A, osaY: B };
    }
  }
  const zeSouradnic = (d, B) => { const c = Math.round(Math.cos(d.rot * RAD) * 1e9) / 1e9, s = Math.round(Math.sin(d.rot * RAD) * 1e9) / 1e9; return B.map(q => [d.x + q[0] * c - q[1] * s, d.y + q[0] * s + q[1] * c]); };
  const doSouradnic = (d, B) => { const c = Math.round(Math.cos(d.rot * RAD) * 1e9) / 1e9, s = Math.round(Math.sin(d.rot * RAD) * 1e9) / 1e9; return B.map(q => { const x = q[0] - d.x, y = q[1] - d.y; return [x * c + y * s, -x * s + y * c]; }); };

  /** Všechny dlaždice vzoru, které mohou zasáhnout do boxu plochy. */
  function dlazdice(p, mats, bx, pre = '') {
    const u = (p.uhel || 0) * RAD, co = Math.cos(u), si = Math.sin(u);
    const doVz = (x, y) => [(x - p.ox) * co + (y - p.oy) * si, -(x - p.ox) * si + (y - p.oy) * co];
    const rohy = [[bx[0], bx[1]], [bx[2], bx[1]], [bx[2], bx[3]], [bx[0], bx[3]]].map(q => doVz(q[0], q[1])), vb = box(rohy);
    const { mrize } = vzorMrize(p, mats, [vb[1], vb[3]]), V = [];
    for (let k = 0; k < mrize.length; k++) {
      const g = mrize[k], r = Math.max(g.a, g.b) + 1, L = [vb[0] - r, vb[1] - r, vb[2] + r, vb[3] + r];
      let i0, i1, j0, j1;
      if (!g.v2) { i0 = Math.floor((L[0] - g.x) / g.v1[0]); i1 = Math.ceil((L[2] - g.x) / g.v1[0]); j0 = j1 = 0; }
      else {
        const det = g.v1[0] * g.v2[1] - g.v1[1] * g.v2[0], I = [], J = [];
        for (const [x, y] of [[L[0], L[1]], [L[2], L[1]], [L[2], L[3]], [L[0], L[3]]]) { const X = x - g.x, Y = y - g.y; I.push((X * g.v2[1] - Y * g.v2[0]) / det); J.push((g.v1[0] * Y - g.v1[1] * X) / det); }
        i0 = Math.floor(Math.min(...I)); i1 = Math.ceil(Math.max(...I)); j0 = Math.floor(Math.min(...J)); j1 = Math.ceil(Math.max(...J));
      }
      const v2 = g.v2 || [0, 0], obr = obrysDlazdice(g.m, g.a, g.b);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = g.x + i * g.v1[0] + j * v2[0], y = g.y + i * g.v1[1] + j * v2[1];
        if (x < L[0] - r || x > L[2] + r || y < L[1] - r || y > L[3] + r) continue;
        const d = { x: p.ox + x * co - y * si, y: p.oy + x * si + y * co, rot: g.rot + (p.uhel || 0), a: g.a, b: g.b, m: g.m, klic: pre + (g.j != null ? 'r:' + i + ':' + g.j : k + ':' + i + ':' + j) };
        d.O = zeSouradnic(d, obr); d.box = box(d.O);
        if (d.box[2] <= bx[0] || d.box[0] >= bx[2] || d.box[3] <= bx[1] || d.box[1] >= bx[3]) continue;
        d.obrys = obr;
        if (p.dekor && p.dekor[d.klic]) d.m = podleId(mats, p.dekor[d.klic]);
        V.push(d);
        if (V.length > NEJVIC * 1.6) return V;
      }
    }
    return V;
  }

  /* ---------- pásy, zóny a dilatační spáry ---------- */
  /** Průběžná spára vzoru v ose plochy: {t, p0} = rozteč a místo, kde za spárou začíná dlaždice; null = taková spára tu není. */
  function prubezna(p, mats, osa) {
    const u = mod(p.uhel || 0, 90); if (podleId(mats, p.mat).tvar === 'sestihran' || (u > 0.01 && u < 89.99)) return null;
    const vz = p.vzor === 'sestihran' ? 'strih' : p.vzor, q = mod(Math.round((p.uhel || 0) / 90), 4), vlastni = (osa === 'y') === (q % 2 === 0) ? 'y' : 'x';
    if (vz !== 'strih' && !(vlastni === 'y' && ['vazba', 'nahodna', 'rady'].includes(vz))) return null;
    const r = roztece(p, mats), minus = osa === 'x' ? q === 1 || q === 2 : q === 2 || q === 3, o = osa === 'x' ? p.ox : p.oy;
    return { t: vlastni === 'x' ? r.A : vz === 'rady' ? r.osaY : r.B, p0: minus ? o + p.spara : o };
  }
  /** Přerušení základního vzoru seřazená podle polohy: {od, do} = místo bez základních dlaždic, posun = o kolik se vzor za ním posune.
      Pás i dilatace na průběžné spáře vzor posunou, takže se kvůli nim nic neřeže; jinak se dlaždice v tom místě uříznou. */
  function zlomy(p, mats) {
    const V = { x: [], y: [] }, s = p.spara;
    for (const osa of ['x', 'y']) {
      const J = prubezna(p, mats, osa), K = (p.dilatace || []).filter(d => d.osa === osa).map(d => ({ d, v: d.v })); let po = -Infinity, posun = 0;
      if (osa === 'y') for (const z of p.pasy || []) if (z.druh === 'pas') K.push({ z, v: z.y });
      K.sort((a, b) => a.v - b.v);
      const naSparu = v => { let j = J.p0 + posun + Math.round((v - J.p0 - posun) / J.t) * J.t; while (j < po - 1e-6) j += J.t; return j; };
      for (const k of K) {
        if (k.z) {
          const na = J && k.z.naSpare !== false, y = na ? naSparu(k.v) : Math.max(k.v, po);
          V.y.push({ od: Math.max(y - s, po), do: y + k.z.h + s, z: k.z, y, posun: na ? k.z.h + s : 0 });
        } else {
          const w = Math.max(k.d.s, s); let od = J ? naSparu(k.v + s / 2) - s : k.v - w / 2; if (od < po - 1e-6) od = J ? od + J.t : po;
          V[osa].push({ od, do: od + w, d: k.d, posun: J ? w - s : 0 });
        }
        const l = V[osa][V[osa].length - 1]; po = l.do; posun += l.posun;
      }
    }
    return V;
  }
  /** Úseky mezi přerušeními: [{od, do, posun}] od −∞ do +∞. */
  function useky(Z) { const V = [{ od: -1e6, do: 1e6, posun: 0 }]; for (const z of Z) { const l = V[V.length - 1], d = l.do; l.do = z.od; V.push({ od: z.do, do: d, posun: l.posun + z.posun }); } return V; }
  const obd = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  /** Obdélník zóny po přitažení na spáry základního vzoru. */
  function zonaBox(p, mats, z, Z = zlomy(p, mats)) {
    const V = { x: [z.x, z.x + z.w], y: [z.y, z.y + z.h] };
    if (z.naSpare !== false) for (const osa of ['x', 'y']) {
      const J = prubezna(p, mats, osa); if (!J) continue; const U = useky(Z[osa]);
      const na = v => { const u = U.reduce((a, b) => (Math.max(b.od - v, v - b.do) < Math.max(a.od - v, v - a.do) ? b : a)), j = J.p0 + u.posun; return j + Math.round((v - j) / J.t) * J.t; };
      const a = na(V[osa][0]), b = Math.max(na(V[osa][1] + p.spara), a + J.t) - p.spara; V[osa] = [a, b];
    }
    return [V.x[0], V.y[0], V.x[1], V.y[1]];
  }
  /** Části plochy s vlastním vzorem: [{q: zadání vzoru, R1, C1, hrany, box, pre}]. Mezi částmi zůstává spára. */
  function casti(p, mats, G) {
    const Z = zlomy(p, mats), zony = (p.pasy || []).filter(z => z.druh === 'zona'); if (!Z.x.length && !Z.y.length && !zony.length) return [{ q: p, R1: G.R1, C1: G.C1, hrany: G.hrany, box: G.box, pre: '' }];
    const X = useky(Z.x), Y = useky(Z.y), s = p.spara, B = zony.map(z => zonaBox(p, mats, z, Z)), V = [];
    const kolem = i => B.slice(i).map(b => naC(obd(b[0] - s, b[1] - s, b[2] + s, b[3] + s)));
    const prid = (q, R, bez, pre) => { let O = prunik(G.C1, [naC(R)]); if (O.length && bez.length) O = rozdil(O.flat().map(naC), bez); if (O.length) V.push({ q, R1: O, C1: O.flat().map(naC), hrany: hranyOblasti(O), box: box(O.flat(2)), pre }); };
    const zaklad = (z, dx, dy, zb) => Object.assign({}, p, { mat: z.mat || p.mat, mat2: null, vzor: 'strih', uhel: 0, otocit: !!z.otocit, ox: p.ox + dx, oy: p.oy + dy }, zb);
    for (const y of Y) for (const x of X) prid(Object.assign({}, p, { ox: p.ox + x.posun, oy: p.oy + y.posun }), obd(x.od, y.od, x.do, y.do), kolem(0), '');
    for (const k of Z.y) if (k.z) {
      const q = zaklad(k.z, 0, 0, { oy: k.y }); if (k.z.zarov === 'vlastni') q.ox = k.z.ox || 0; else if (k.z.zarov !== 'navazat') q.ox = zarovnej(q, mats, { x: k.z.zarov === 'roh' ? 'vlevo' : k.z.zarov }, G.box).ox;
      for (const x of X) prid(Object.assign({}, q, { ox: q.ox + x.posun }), obd(x.od, k.y, x.do, k.y + k.z.h), kolem(0), 'B' + k.z.id + '|');
    }
    const pruhy = [...Z.x.filter(k => k.d).map(k => obd(k.od, -1e6, k.do, 1e6)), ...Z.y.filter(k => k.d).map(k => obd(-1e6, k.od, 1e6, k.do))].map(naC);
    zony.forEach((z, i) => {
      const b = B[i], vz = { vzor: VZORY[z.vzor] && !VZORY[z.vzor].dva ? z.vzor : 'strih', posun: z.posun == null ? 50 : z.posun, stridat: false, uhel: z.uhel || 0 }, najdi = (U, v) => (U.find(u => v < u.do) || U[U.length - 1]).posun;
      const q = zaklad(z, najdi(X, b[0]), najdi(Y, b[1]), vz); if (z.zarov !== 'navazat') Object.assign(q, zarovnej(q, mats, z.zarov === 'roh' ? { x: 'vlevo', y: 'dole' } : { x: z.zarov, y: z.zarov }, b));
      prid(q, obd(...b), kolem(i + 1).concat(pruhy), 'Z' + z.id + '|');
    });
    return V;
  }
  /** Dilatační pole plochy: [{w, h, plocha, box}] – kusy plochy mezi dilatačními spárami. */
  function pole(p, mats, G) {
    const Z = zlomy(p, mats), V = []; if (!G.C1) return V;
    for (const y of useky(Z.y.filter(k => k.d))) for (const x of useky(Z.x.filter(k => k.d))) for (const O of prunik(G.C1, [naC(obd(x.od, y.od, x.do, y.do))])) { const b = box(O[0]); V.push({ w: b[2] - b[0], h: b[3] - b[1], plocha: O.reduce((s, R) => s + plochaKruhu(R), 0), box: b }); }
    return V;
  }

  /* ---------- měření kusu ---------- */
  /** Nejmenší tloušťka pravoúhlého tvaru ve směru x a y (mezi protějšími hranami, uvnitř materiálu). */
  function tloustky(O) {
    const V = [[], []], W = [[], []];
    for (const R of O) for (let i = 0; i < R.length; i++) {
      const a = R[i], b = R[(i + 1) % R.length], dx = b[0] - a[0], dy = b[1] - a[1];
      if (Math.abs(dx) < 0.06) { if (Math.abs(dy) > 0.06) (dy < 0 ? V[0] : V[1]).push([a[0], Math.min(a[1], b[1]), Math.max(a[1], b[1])]); }
      else if (Math.abs(dy) < 0.06) (dx > 0 ? W[0] : W[1]).push([a[1], Math.min(a[0], b[0]), Math.max(a[0], b[0])]);
      else return null;
    }
    const nej = ([L, P]) => { let m = Infinity; for (const l of L) for (const q of P) if (q[0] > l[0] && Math.min(l[2], q[2]) - Math.max(l[1], q[1]) > 0.6) m = Math.min(m, q[0] - l[0]); return m; };
    return [nej(V), nej(W)];
  }
  /** Nejmenší šířka konvexního obalu (posuvné měřítko dokola). */
  function sirkaObalu(R) {
    const P = R.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), k = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const pul = Q => { const H = []; for (const q of Q) { while (H.length > 1 && k(H[H.length - 2], H[H.length - 1], q) <= 1e-9) H.pop(); H.push(q); } H.pop(); return H; };
    const H = pul(P).concat(pul(P.slice().reverse())); let m = Infinity;
    for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05) continue; m = Math.min(m, Math.max(...H.map(q => k(a, b, q) / l))); }
    return isFinite(m) ? m : 0;
  }
  function vzdOdUsecky(p, a, b) { const x = b[0] - a[0], y = b[1] - a[1], t = cl(((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1), 0, 1); return Math.hypot(p[0] - a[0] - t * x, p[1] - a[1] - t * y); }

  /** Které strany dlaždice zůstaly tovární (kus na ně dosahuje hranou). */
  function strany(O, a, b) {
    const S = { L: false, R: false, B: false, T: false }, e = 0.3;
    for (const Q of O) for (let i = 0; i < Q.length; i++) {
      const p = Q[i], q = Q[(i + 1) % Q.length]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 1) continue;
      if (p[0] < e && q[0] < e) S.L = true; if (p[0] > a - e && q[0] > a - e) S.R = true;
      if (p[1] < e && q[1] < e) S.B = true; if (p[1] > b - e && q[1] > b - e) S.T = true;
    }
    return S;
  }

  /** Rozložení plochy. Vrací {dlazdice:[{…, cela, kusy:[kus]}], …součty}. */
  function rozloz(p, mats) {
    if (obrysVadny(p.body)) return prazdne(p, 'Obrys plochy se kříží nebo nemá žádnou plochu.');
    const G = oblast(p); if (!G.R1.length) return prazdne(p, 'Po odečtení otvorů a obvodové spáry nezbylo co obkládat.');
    const moc = `Na plochu by vyšlo přes ${NEJVIC} dlaždic. Zvětšete formát, nebo mozaiku zadejte jako celé lepenky (třeba 300 × 300 mm).`, C = casti(p, mats, G); let odhad = 0;
    for (const c of C) { const od = rozmery(podleId(mats, c.q.mat), false); c.od = odhad; odhad += c.R1.reduce((q, O) => q + O.reduce((t, R) => t + plochaKruhu(R), 0), 0) / ((od[0] + p.spara) * (od[1] + p.spara)); }
    if (odhad > NEJVIC) return prazdne(p, moc);
    pripocetDilataci(p, mats, G);
    const V = []; let celych = 0, rezanych = 0, polozeno = 0;
    for (const c of C) for (const d of dlazdice(c.q, mats, c.box, c.pre)) {
      const mez1 = Math.min(p.mez, d.a / 2), mez2 = Math.min(p.mez, d.b / 2), D = d.box;
      const dotek = c.hrany.some(h => h[0] < D[2] && h[2] > D[0] && h[1] < D[3] && h[3] > D[1]);
      const kr = G.kruhy.filter(o => o.x + o.r > D[0] && o.x - o.r < D[2] && o.y + o.r > D[1] && o.y - o.r < D[3]);
      const stred = [(D[0] + D[2]) / 2, (D[1] + D[3]) / 2], S0 = plochaKruhu(d.O);
      d.S0 = S0;
      if (!dotek && !c.R1.some(O => uvnitrVse(stred, O))) continue;
      if (!dotek && !kr.length) { d.cela = true; d.kusy = [{ O: [d.O], L: [d.obrys], plocha: S0 }]; }
      else {
        const zakl = dotek ? prunik([naC(d.O)], c.C1) : [[d.O]];
        d.kusy = [];
        for (const Z of zakl) {
          const SZ = Z.reduce((s, R) => s + plochaKruhu(R), 0); if (SZ < 20 || sirkaObalu(Z[0]) < 1) continue;   // střep do 1 mm spolkne spára
          const LZ = Z.map(R => doSouradnic(d, R)), bz = box(LZ[0]);
          let dorez = null, uzky = false;
          const t = d.m.tvar === 'sestihran' ? null : tloustky(LZ);
          if (t) {
            if (t[0] < d.a - TOL) { dorez = t[0]; uzky = t[0] < mez1; }
            if (t[1] < d.b - TOL) { dorez = dorez == null ? t[1] : Math.min(dorez, t[1]); uzky = uzky || t[1] < mez2; }
          } else if (S0 - SZ > 2) { dorez = sirkaObalu(LZ[0]); uzky = dorez < Math.min(mez1, mez2); }
          const kusy = kr.length ? rozdil(Z.map(naC), kr.map(o => naC(obrysOtvoru(o)))) : [Z];
          for (const K of kusy) {
            const S = K.reduce((s, R) => s + plochaKruhu(R), 0); if (S < 20 || sirkaObalu(K[0]) < 1) continue;
            const L = K.map(R => doSouradnic(d, R)), b = box(L[0]), kul = SZ - S > 1;
            const kus = { O: K, L, plocha: S, w: b[2] - b[0], h: b[3] - b[1], lx: b[0], ly: b[1], dorez, uzky, strany: strany(L, d.a, d.b) };
            if (kul) kus.kruhy = kr.map(o => { const q = doSouradnic(d, [[o.x, o.y]])[0]; return { x: q[0], y: q[1], r: o.r }; });
            kus.druh = kul ? 'kruh' : t ? (L.length === 1 && L[0].length === 4 ? 'rovny' : 'vyrez') : 'sikmy';
            if (kul) for (const o of kr) {   // jak blízko hrany kusu je kulatý otvor – tenký můstek praská
              const st = doSouradnic(d, [[o.x, o.y]])[0]; let m = Infinity;
              if (uvnitr(st, LZ[0])) { for (const R of LZ) for (let i = 0; i < R.length; i++) m = Math.min(m, vzdOdUsecky(st, R[i], R[(i + 1) % R.length])); m -= o.r; if (m > 0.1 && (kus.mustek == null || m < kus.mustek)) kus.mustek = m; }
            }
            d.kusy.push(kus);
          }
        }
        if (!d.kusy.length) continue;
        const K = d.kusy[0];
        if (d.kusy.length === 1 && K.druh !== 'kruh' && K.L.length === 1 && (d.m.tvar === 'sestihran' ? S0 - K.plocha < TOL * d.a : K.w >= d.a - TOL && K.h >= d.b - TOL && S0 - K.plocha < TOL * (d.a + d.b)) && jeCela(K.L[0], d.obrys)) { d.cela = true; K.L = [d.obrys]; K.dorez = null; K.uzky = false; }
      }
      if (d.cela) celych++; else rezanych++;
      for (const k of d.kusy) polozeno += k.plocha;
      V.push(d);
      if (V.length > NEJVIC) return prazdne(p, moc);
    }
    V.sort((a, b) => Math.round((a.box[1] - b.box[1]) / 5) || a.box[0] - b.box[0]);
    const R = { chyba: '', G, dlazdice: V, celych, rezanych, polozeno, typy: ocisluj(V, mats) };
    const kusy = V.filter(d => !d.cela).flatMap(d => d.kusy), Z = kusy.filter(k => k.dorez != null);
    R.uzkych = kusy.filter(k => k.uzky).length;
    R.nejmensi = Z.length ? Math.min(...Z.map(k => k.dorez)) : null;
    R.mustky = kusy.filter(k => k.mustek != null && k.mustek < 15);
    return R;
  }
  /** Neuříznutá dlaždice: žádný roh ani výřez nechybí o víc než 1 mm (u diagonály by plocha uříznuté špičky jinak propadla tolerancí). */
  function jeCela(L, obrys) {
    if (!obrys.every(q => L.some(w => Math.hypot(q[0] - w[0], q[1] - w[1]) < 1.2))) return false;
    return L.every(q => obrys.some((w, i) => vzdOdUsecky(q, w, obrys[(i + 1) % obrys.length]) < 1.2));
  }
  /** Dilatační spáry se nelepí ani nespárují: ubrat je z obložené plochy a změřit délku pro tmel. */
  function pripocetDilataci(p, mats, G) {
    G.tmel = 0; if (!(p.dilatace || []).length) return;
    const Z = zlomy(p, mats), S = [...Z.x.filter(k => k.d).map(k => [k, obd(k.od, -1e6, k.do, 1e6)]), ...Z.y.filter(k => k.d).map(k => [k, obd(-1e6, k.od, 1e6, k.do)])], ploch = V => V.reduce((q, O) => q + O.reduce((t, R) => t + plochaKruhu(R), 0), 0);
    const vse = G.vse.flat().map(naC); for (const [k, R] of S) G.tmel += ploch(prunik(vse, [naC(R)])) / (k.do - k.od);
    G.vse = rozdil(vse, S.map(q => naC(q[1]))); G.kryta = ploch(G.vse);
  }
  function prazdne(p, chyba) { return { chyba, G: { R1: [], vse: [], obrys: [], kruhy: [], hrany: [], tmel: 0, box: box(p.body && p.body.length ? p.body : [[0, 0], [1000, 1000]]), hruba: 0, cista: 0, kryta: 0 }, dlazdice: [], celych: 0, rezanych: 0, polozeno: 0, typy: [], uzkych: 0, nejmensi: null, mustky: [] }; }

  /* ---------- stejné řezané kusy dostanou stejné číslo ---------- */
  function otoc(O, a, b, k) { // otočení kusu v dlaždici a × b o k × 90°; vrací [O, šířka, výška]
    if (!k) return [O, a, b];
    const f = k === 1 ? q => [b - q[1], q[0]] : k === 2 ? q => [a - q[0], b - q[1]] : q => [q[1], a - q[0]];
    return [O.map(R => R.map(f)), k === 2 ? a : b, k === 2 ? b : a];
  }
  function podpis(kus, m, a, b) {
    const r = v => Math.round(v + 0.02);   // 852,49 a 852,51 je tentýž kus (výpočet má krok 0,01 mm)
    if (kus.druh === 'rovny') { let x = [r(kus.w), r(kus.h)]; if (!m.smer && Math.abs(m.a - m.b) < 0.01) x.sort((p, q) => q - p); return m.id + '|' + x.join('x'); }
    const jeden = O => { const bx = box(O[0]); return O.map(R => { const P = R.map(q => r(q[0] - bx[0]) + ',' + r(q[1] - bx[1])).filter((q, i, A) => q !== A[(i + 1) % A.length]); let i0 = 0; P.forEach((q, i) => { if (q < P[i0]) i0 = i; }); return P.slice(i0).concat(P.slice(0, i0)).join(' '); }).sort().join('/'); };
    const V = [jeden(kus.L)]; if (!m.smer && m.tvar !== 'sestihran') { V.push(jeden(otoc(kus.L, a, b, 2)[0])); if (Math.abs(m.a - m.b) < 0.01) V.push(jeden(otoc(kus.L, a, b, 1)[0]), jeden(otoc(kus.L, a, b, 3)[0])); }
    if (!m.smer && m.tvar === 'sestihran') V.push(jeden(otoc(kus.L, a, b, 2)[0]));
    return m.id + '|' + V.sort()[0];
  }
  function ocisluj(V) {
    const T = new Map();
    for (const d of V) if (!d.cela) for (const k of d.kusy) {
      const s = podpis(k, d.m, d.a, d.b); let t = T.get(s);
      if (!t) { t = { cislo: T.size + 1, m: d.m, a: d.a, b: d.b, kus: k, pocet: 0, uzky: false }; T.set(s, t); }
      t.pocet++; t.uzky = t.uzky || k.uzky; k.cislo = t.cislo;
    }
    return [...T.values()];
  }

  /* ---------- nařezání z dlaždic ---------- */
  /** kusy = [{d, k, plocha}] ze všech ploch; vrací {koly: Map(idMat → [{kusy:[…]}])}.
      Kus se smí vyříznout jen tak, aby jeho tovární hrany ležely na kraji dlaždice – řezaná hrana pak nikdy nevyjde do spáry.
      volby: rez = šířka řezu [mm], odrezky = false → co řezaný kus, to nová dlaždice; volne = řezané hrany smí i do spáry */
  function narezej(polozky, volby = {}) {
    const poMat = new Map(), V = new Map(), RADY = [q => q.k.plocha, q => Math.max(q.k.w, q.k.h) * 1e4 + Math.min(q.k.w, q.k.h), q => Math.min(q.k.w, q.k.h) * 1e4 + Math.max(q.k.w, q.k.h)];
    for (const q of polozky) { if (!poMat.has(q.d.m.id)) poMat.set(q.d.m.id, []); poMat.get(q.d.m.id).push(q); }
    for (const [id, P] of poMat) { // u menších zakázek se zkusí i jiná pořadí a vezme se to nejúspornější
      let nej = null; for (const f of volby.odrezky === false || P.length > 400 ? RADY.slice(0, 1) : RADY) { const Z = narezejJednu(P, volby, f); if (!nej || Z.length < nej.length) nej = Z; }
      V.set(id, nej);
    }
    return V;
  }
  function narezejJednu(polozky, volby, vaha) {
    const rez = volby.rez || 0, Z = [], hotove = new Set(), zacatek = new Map();
    if (volby.odrezky === false) { for (const { d, k } of polozky) { const z = Z.find(x => x.d === d); if (z) z.kusy.push(uloz(k, k.L, 0, d)); else Z.push({ d, a: d.a, b: d.b, m: d.m, kusy: [uloz(k, k.L, 0, d)], volno: 0 }); } return Z; }
    const mam = volby.pary && volby.pary.length ? new Map(polozky.map(q => [q.k, q])) : null;
    if (mam) for (const S of volby.pary) { // kusy téže dlaždice po obou stranách rohu zůstanou pohromadě, když mezi nimi vyjde řez
      const Q = S.map(k => mam.get(k)).filter(q => q && !hotove.has(q.k)); if (Q.length < 2) continue;
      const z = { a: Q[0].d.a, b: Q[0].d.b, m: Q[0].d.m, kusy: [], volno: Q[0].d.S0, par: true };
      for (const q of Q) if (Math.abs(q.d.a - z.a) < 0.01 && Math.abs(q.d.b - z.b) < 0.01 && volnoPro(z, q.k.L, rez, q.k.druh === 'rovny')) { z.kusy.push(uloz(q.k, q.k.L, 0, q.d)); z.volno -= q.k.plocha; }
      if (z.kusy.length > 1) { Z.push(z); z.kusy.forEach(u => hotove.add(u.k)); }
    }
    for (const q of polozky.filter(x => !hotove.has(x.k)).sort((x, y) => vaha(y) - vaha(x))) {
      const { d, k } = q, m = d.m, klic = podpis(k, m, d.a, d.b) + JSON.stringify(k.strany) + d.a;
      let hotovo = false, i = zacatek.get(klic) || 0;
      for (; i < Z.length; i++) { const u = Z[i].volno >= k.plocha - 0.01 && umisti(Z[i], d, k, rez, volby.volne); if (u) { Z[i].kusy.push(u); Z[i].volno -= k.plocha; hotovo = true; break; } }
      if (!hotovo) { const n = { a: d.a, b: d.b, m, kusy: [], volno: d.S0 }; n.kusy.push(uloz(k, k.L, 0, d)); n.volno -= k.plocha; Z.push(n); }
      zacatek.set(klic, i);
    }
    return Z;
  }
  function uloz(k, O, rot, d) { return { k, O, rot, a: d.a, b: d.b, box: box(O[0]), rovny: k.druh === 'rovny' }; }   // a × b = dlaždice, ve které je kus popsaný
  function umisti(z, d, k, rez, volne) {
    // dlaždice může být v zásobě popsaná otočeně (a × b proti b × a), proto se otáčí kus do rozměrů zásoby
    const ctver = Math.abs(d.a - d.b) < 0.01, stejna = Math.abs(z.a - d.a) < 0.01 && Math.abs(z.b - d.b) < 0.01;
    if (d.m.tvar === 'sestihran') { for (const r of d.m.smer ? [0] : [0, 2]) { const O = otoc(k.L, d.a, d.b, r)[0]; if (volnoPro(z, O, rez, false)) return uloz(k, O, r, d); } return null; }
    const toc = d.m.smer ? (stejna ? [0] : []) : [0, 2, 1, 3];
    for (const r of toc) {
      const [O, wa, hb] = otoc(k.L, d.a, d.b, r), bx = box(O[0]), w = bx[2] - bx[0], h = bx[3] - bx[1];
      if (w > z.a + 0.05 || h > z.b + 0.05) continue;
      const S = strany(O, wa, hb); if (volne) S.L = S.R = S.B = S.T = false;
      const osa = (min, max, vel, cel, i) => {
        if (min && max) return Math.abs(vel - cel) < 0.05 ? [0] : [];
        if (min) return [0]; if (max) return [cel - vel];
        const c = [0, cel - vel]; for (const u of z.kusy) c.push(u.box[i + 2] + rez, u.box[i] - rez - vel);
        return c.filter(x => x > -0.02 && x + vel < cel + 0.02);
      };
      for (const x of osa(S.L, S.R, w, z.a, 0)) for (const y of osa(S.B, S.T, h, z.b, 1)) {
        const N = O.map(R => R.map(q => [q[0] - bx[0] + x, q[1] - bx[1] + y]));
        if (volnoPro(z, N, rez, k.druh === 'rovny')) return uloz(k, N, r, d);
      }
      if (ctver && k.druh === 'rovny' && r === 2 && d.m.smer) break;
    }
    return null;
  }
  function volnoPro(z, O, rez, rovny) {
    const b = box(O[0]); let CO = null;
    for (const u of z.kusy) {
      const c = u.box, e = rez - 0.02;
      if (b[0] >= c[2] + e || b[2] <= c[0] - e || b[1] >= c[3] + e || b[3] <= c[1] - e) continue;
      if (rovny && u.rovny) return false;
      CO = CO || O.map(naC);
      u.nafouk = u.nafouk || (rez > 0 ? odsad(u.O.map(naC), rez - 0.02) : u.O.map(naC));
      if (prunik(CO, u.nafouk).reduce((s, K) => s + K.reduce((t, R) => t + plochaKruhu(R), 0), 0) > 0.05) return false;
    }
    return true;
  }
  /** Stejně rozřezané dlaždice pohromadě: [{ks, z, cisla:[…]}] – návod „z jedné dlaždice vyřízněte 3 a 7“. */
  function skupinyRezu(Z) {
    const T = new Map();
    for (const z of Z) { const c = z.kusy.map(u => (u.k.znacka || String(u.k.cislo))).sort((a, b) => a.localeCompare(b, 'cs', { numeric: true })), s = c.join('+'); const t = T.get(s); if (t) t.ks++; else T.set(s, { ks: 1, z, cisla: c }); }
    return [...T.values()];
  }

  /* ---------- materiál a nákup ---------- */
  // Spotřeba lepidla podle hladítka: horní mez rozsahu z technického listu HASIT AG 650 FLEX S1 (2,0–2,3 / 2,8–3,2 / 3,6–4,0 kg/m²).
  const HLADITKA = [{ zub: 6, kg: 2.3 }, { zub: 8, kg: 3.2 }, { zub: 10, kg: 4 }];
  const HUSTOTA_SPARY = 1.6;    // kg/dm³ ve vzorci výrobce: (A + B)/(A × B) × tloušťka × šířka spáry × 1,6
  const vzorecSpary = (a, b, tl, s) => (a + b) / (a * b) * tl * s * HUSTOTA_SPARY;
  /** Doporučená rezerva: 10 % jednoduchá pokládka, 15 % diagonála a složité vzory (Bauhaus). */
  const doporucenaRezerva = p => (Math.abs(mod(p.uhel || 0, 90)) > 0.5 || ['stromecek', 'stromecek2', 'kosik', 'vetrnik', 'sestihran'].includes(p.vzor) ? 15 : 10);

  /** navic = {polozky: kusy soklu [{d, k, plocha, znacka}], pary: skupiny kusů, které mají být z jedné dlaždice [[polozka…]…] podle kusu k} */
  function nakup(projekt, rozlozeni, navic = {}) {
    const N = Object.assign(vychoziNakup(), projekt.nakup), polozky = [], poMat = new Map(), W = { lepidlo: 0, spara: 0, silikon: 0, cista: 0, hruba: 0 };
    const mat = m => { if (!poMat.has(m.id)) poMat.set(m.id, { m, celych: 0, rezanych: 0, polozeno: 0, S0: 0, rezerva: 0 }); return poMat.get(m.id); };
    projekt.plochy.forEach((p, i) => {
      const R = rozlozeni[i]; if (!R || R.chyba) return;
      let tl = 0, S = 0;
      for (const d of R.dlazdice) {
        const x = mat(d.m); x.S0 = d.S0; if (d.cela) x.celych++; else x.rezanych++;
        for (const k of d.kusy) { x.polozeno += k.plocha; S += k.plocha; tl += k.plocha * d.m.tl; if (!d.cela) { k.znacka = (projekt.plochy.length > 1 ? pismeno(i) : '') + k.cislo; polozky.push({ d, k, plocha: i }); } }
        x.rezerva = Math.max(x.rezerva, N.rezerva == null ? doporucenaRezerva(p) : N.rezerva);
      }
      W.cista += R.G.cista; W.hruba += R.G.hruba; W.lepidlo += R.G.kryta / 1e6 * N.lepidloKg;
      if (S > 0) W.spara += Math.max(0, R.G.kryta - S) * (tl / S) / 1e6 * HUSTOTA_SPARY;
      W.silikon += (obvod(p.body) + (R.G.tmel || 0)) / 1000;
    });
    for (const q of navic.polozky || []) { const x = mat(q.d.m); x.S0 = q.d.S0; x.rezanych++; x.polozeno += q.k.plocha; x.rezerva = Math.max(x.rezerva, N.rezerva == null ? 10 : N.rezerva); W.lepidlo += q.k.plocha / 1e6 * N.lepidloKg; polozky.push(q); }
    const koly = narezej(polozky, { rez: N.rez, odrezky: N.odrezky, volne: N.volne, pary: N.pary ? navic.pary : null });
    const radky = [...poMat.values()].map(x => {
      const Z = koly.get(x.m.id) || [], zRezani = Z.length, kusu = x.celych + zRezani, sRez = Math.ceil(kusu * (1 + x.rezerva / 100) - 1e-9);
      const bal = x.m.ksBal > 0 ? Math.ceil(sRez / x.m.ksBal) : null, ks = bal != null ? bal * x.m.ksBal : sRez, m2ks = x.S0 / 1e6;
      return Object.assign(x, { zRezani, bezOdrezku: x.celych + x.rezanych, kusu, sRezervou: sRez, baleni: bal, nakoupit: ks, m2: ks * m2ks, cena: ks * m2ks * (x.m.cenaM2 || 0), odpad: kusu ? 1 - x.polozeno / (kusu * x.S0) : 0, zasoba: Z });
    });
    const pytle = Math.ceil(W.lepidlo * (1 + N.rezMat / 100) / N.lepidloBal - 1e-9), bsp = Math.ceil(W.spara * (1 + N.rezMat / 100) / N.sparaBal - 1e-9);
    const cenaD = radky.reduce((s, r) => s + r.cena, 0), cenaL = pytle * (N.lepidloCena || 0), cenaS = bsp * (N.sparaCena || 0);
    return { radky, koly, polozky, lepidlo: W.lepidlo, pytle, spara: W.spara, sparaBal: bsp, silikon: W.silikon, cista: W.cista, hruba: W.hruba, cenaDlazdic: cenaD, cenaLepidla: cenaL, cenaSpary: cenaS, cena: cenaD + cenaL + cenaS, N };
  }
  const pismeno = i => (i < 26 ? String.fromCharCode(65 + i) : pismeno(Math.floor(i / 26) - 1) + String.fromCharCode(65 + i % 26));

  /* ---------- umístění vzoru ---------- */
  const ODVISLE = ['stromecek', 'stromecek2', 'vetrnik'];
  function roztece(p, mats) {
    const { osaX, osaY } = vzorMrize(p, mats, [0, 1]);
    const [a, b] = rozmeryVzoru(p, podleId(mats, p.mat));
    return { A: a + p.spara, B: b + p.spara, a, b, osaX: osaX || a + p.spara, osaY: osaY || b + p.spara };
  }
  /** Zarovnání počátku: kam = {x:'vlevo'|'vpravo'|'spara'|'dlazdice', y:'dole'|'nahore'|'spara'|'dlazdice'}. */
  function zarovnej(p, mats, kam, b = oblast(p).box) {
    const r = roztece(p, mats), V = { ox: p.ox, oy: p.oy }, sx = (b[0] + b[2]) / 2, sy = (b[1] + b[3]) / 2;
    const q = ((p.uhel || 0) % 180 + 180) % 180, svisle = Math.abs(q - 90) < 0.01;
    // otočení o 90°: šířka dlaždice běží svisle, buňka leží vlevo od počátku
    const w = svisle ? r.b : r.a, h = svisle ? r.a : r.b, s = p.spara, X = svisle ? w : 0;
    if (kam.x === 'vlevo') V.ox = b[0] + X; if (kam.x === 'vpravo') V.ox = b[2] - w + X;
    if (kam.x === 'spara') V.ox = sx + s / 2 + X; if (kam.x === 'dlazdice') V.ox = sx - w / 2 + X;
    if (kam.y === 'dole') V.oy = b[1]; if (kam.y === 'nahore') V.oy = b[3] - h;
    if (kam.y === 'spara') V.oy = sy + s / 2; if (kam.y === 'dlazdice') V.oy = sy - h / 2;
    return V;
  }
  /** Nesouměrnost krajů 0…1: jak daleko je střed plochy od osy vzoru (spára nebo střed dlaždice). */
  function nesoumernost(p, mats, G) {
    const r = roztece(p, mats), u = (p.uhel || 0) * RAD, x = (G.box[0] + G.box[2]) / 2 - p.ox, y = (G.box[1] + G.box[3]) / 2 - p.oy;
    const X = x * Math.cos(u) + y * Math.sin(u) + p.spara / 2, Y = -x * Math.sin(u) + y * Math.cos(u) + p.spara / 2;
    const od = (v, t) => { const q = mod(v, t / 2); return Math.min(q, t / 2 - q) / (t / 4); };
    const nx = od(X, r.A), ny = od(Y, r.B);
    return Math.abs(mod(p.uhel || 0, 180) - 90) < 0.5 ? [ny, nx] : [nx, ny];
  }
  const PRIORITY = { vyvazene: { uz: 60, sou: 25, rez: 1 }, vzhled: { uz: 60, sou: 90, rez: 0.3 }, uspora: { uz: 40, sou: 4, rez: 4 } };
  /** Menší = lepší. Úzké dořezy váží nejvíc, pak souměrnost a počet řezaných dlaždic. */
  function hodnot(p, mats, priorita) {
    const R = rozloz(p, mats), v = PRIORITY[priorita] || PRIORITY.vyvazene; if (R.chyba) return { skore: Infinity, R };
    const [nx, ny] = nesoumernost(p, mats, R.G), vaha = p.typ === 'podlaha' ? 1 : 0.35, n = Math.max(1, R.dlazdice.length);
    const K = R.dlazdice.filter(d => !d.cela).flatMap(d => d.kusy); let uz = 0;
    for (const k of K) if (k.uzky) uz += 1.4 - k.dorez / Math.max(1, p.mez);
    const ry = roztece(p, mats).B, nahore = p.typ === 'stena' && !(p.uhel || 0) ? mod(R.G.box[3] - p.oy - zlomy(p, mats).y.reduce((s, k) => s + k.posun, 0) + p.spara, ry) / ry : 0;   // u stěny radši celá dlaždice nahoře a řez u podlahy
    const nah2 = p.typ === 'stena' ? Math.min(nahore, 1 - nahore) * 6 : 0;
    uz += 0.5 * R.mustky.length;
    const skore = v.uz * uz / Math.sqrt(n) * 3 + v.sou * (nx + vaha * ny) / 2 + v.rez * 100 * R.rezanych / n + (R.nejmensi != null ? -8 * Math.min(1, R.nejmensi / (2 * p.mez || 1)) : -8) + nah2;
    return { skore, R, nx, ny };
  }
  /** Kandidáti posunu v jedné ose: souměrné polohy, celé dlaždice od krajů a od otvorů, pravidelné kroky. */
  function kandidati(p, mats, osa) {
    const V = [], pol = osa === 'x' ? ['vlevo', 'vpravo', 'spara', 'dlazdice'] : ['dole', 'nahore', 'spara', 'dlazdice'], kl = osa === 'x' ? 'ox' : 'oy';
    for (const k of pol) V.push(zarovnej(p, mats, osa === 'x' ? { x: k } : { y: k })[kl]);
    const r = roztece(p, mats), svisle = Math.abs(mod(p.uhel || 0, 180) - 90) < 0.01, T = (osa === 'x') !== svisle ? r.osaX : r.osaY;
    if (!(mod(p.uhel || 0, 90) > 0.01)) for (const o of p.otvory) if (o.tvar !== 'kruh') { const [a, b] = osa === 'x' ? [o.x, o.x + o.w] : [o.y, o.y + o.h]; V.push(b, a + p.spara); }
    for (let i = 0; i < 14; i++) V.push(p[kl] + T * i / 14);
    const vid = new Set(); return V.map(v => mod(v, T)).filter(v => { const k = Math.round(v * 2) % Math.round(T * 2); if (vid.has(k)) return false; vid.add(k); return true; });
  }
  /** Hledání nejlepšího počátku po krocích (generátor – stránka ho pouští po dávkách). pevneY = výšku spár neměnit. Vrací [{ox, oy, …}] od nejlepšího. */
  function* hledej(p0, mats, priorita, pevneY) {
    const p = kopie(p0), V = [], vid = new Set();
    const zkus = (ox, oy) => { const k = ox.toFixed(1) + ';' + oy.toFixed(1); if (vid.has(k)) return; vid.add(k); p.ox = ox; p.oy = oy; const h = hodnot(p, mats, priorita); if (isFinite(h.skore)) V.push({ ox, oy, skore: h.skore, uzkych: h.R.uzkych, nejmensi: h.R.nejmensi, celych: h.R.celych, rezanych: h.R.rezanych, nx: h.nx, ny: h.ny }); };
    const nej = () => V.reduce((a, b) => (!a || b.skore < a.skore ? b : a), null);
    zkus(p0.ox, p0.oy); yield 0;
    const vazane = ODVISLE.includes(p.vzor) || mod(p.uhel || 0, 90) > 0.01;
    if (vazane) {
      const r = roztece(p, mats), T = Math.max(r.A, r.B) * (mod(p.uhel || 0, 90) > 0.01 ? Math.SQRT2 : 1), n = 11;
      if (!pevneY) for (const [x, y] of [['spara', 'spara'], ['dlazdice', 'dlazdice']]) { const z = zarovnej(p0, mats, { x, y }); zkus(z.ox, z.oy); }
      const zac = zarovnej(p0, mats, { x: 'spara', y: 'spara' });
      for (let i = 0; i < n; i++) { for (let j = 0; j < (pevneY ? 1 : n); j++) zkus(zac.ox + T * i / n, pevneY ? p0.oy : zac.oy + T * j / n); yield (i + 1) / (n + 2); }
      let b = nej(); for (let kr = T / n / 2; kr > T / n / 9; kr /= 2) { for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!pevneY || !y) zkus(b.ox + x * kr, b.oy + y * kr); b = nej(); }
    } else {
      for (let kolo = 0; kolo < 2; kolo++) {
        const z = nej(); p.ox = z.ox; p.oy = z.oy;
        const X = kandidati(p0, mats, 'x'); for (let i = 0; i < X.length; i++) { zkus(X[i], z.oy); if (i % 4 === 3) yield (kolo + 0.5 * i / X.length) / 2; }
        const zx = nej(), Y = pevneY ? [] : kandidati(p0, mats, 'y'); for (let i = 0; i < Y.length; i++) { zkus(zx.ox, Y[i]); if (i % 4 === 3) yield (kolo + 0.5 + 0.5 * i / Y.length) / 2; }
      }
      const T = roztece(p, mats); for (const d of [28, 56, 112]) { const z = nej(); for (const k of [-1, 1]) { zkus(z.ox + k * T.osaX / d, z.oy); if (!pevneY) zkus(z.ox, z.oy + k * T.osaY / d); } }
    }
    V.sort((a, b) => a.skore - b.skore || (a.nejmensi == null ? 1 : 0));
    const O = []; for (const v of V) if (!O.some(o => o.celych === v.celych && o.rezanych === v.rezanych && Math.abs((o.nejmensi || 0) - (v.nejmensi || 0)) < 3)) { O.push(v); if (O.length >= 6) break; }
    return O;
  }
  /** Všechny plochy najednou: stěny se stejnou roztečí řad dostanou spáry ve stejné výšce od své paty. Generátor, mění pr.plochy. */
  function* hledejVse(pr, priorita) {
    const st = pr.plochy.filter(p => p.typ === 'stena' && !mod(p.uhel || 0, 90)), zb = pr.plochy.filter(p => !st.includes(p)), m = pr.materialy, skup = new Map(); let hot = 0;
    for (const p of st) { const k = Math.round(roztece(p, m).osaY * 10); if (!skup.has(k)) skup.set(k, []); skup.get(k).push(p); }
    const celkem = pr.plochy.length || 1, uloz = (p, v) => { p.ox = Math.round(v.ox * 10) / 10; p.oy = Math.round(v.oy * 10) / 10; };
    for (const S of skup.values()) {
      const V = najdiPocatek(S[0], m, priorita); yield hot / celkem; if (!V.length) { hot += S.length; continue; }
      if (S.length === 1) { uloz(S[0], V[0]); hot++; continue; }
      let nej = null; const y0 = box(S[0].body)[1];
      for (const v of V) { let s = 0; const W = []; for (const p of S) { p.oy = v.oy - y0 + box(p.body)[1]; const w = najdiPocatek(p, m, priorita, true)[0]; if (!w) { s = Infinity; break; } s += w.skore; W.push(w); yield hot / celkem; } if (!nej || s < nej.s) nej = { s, W }; }
      if (isFinite(nej.s)) S.forEach((p, i) => uloz(p, nej.W[i])); hot += S.length;
    }
    for (const p of zb) { const V = najdiPocatek(p, m, priorita); if (V.length) uloz(p, V[0]); hot++; yield hot / celkem; }
  }
  function najdiPocatek(p, mats, priorita, pevneY) { const g = hledej(p, mats, priorita, pevneY); let r; do r = g.next(); while (!r.done); return r.value; }
  /** Pokračovat ve vzoru za rohem: q je stěna vlevo od p (pravý kraj q = levý kraj p). */
  function navaz(p, q) { const bq = box(q.body), bp = box(p.body); return { ox: q.ox - (bq[2] - bq[0]) + (bp[0] - bq[0]), oy: q.oy - bq[1] + bp[1] + (q.vyska0 || 0) - (p.vyska0 || 0) }; }
  /** Totéž doleva: q je stěna vpravo od p. */
  function navazVlevo(p, q) { const bq = box(q.body), bp = box(p.body); return { ox: q.ox + (bp[2] - bp[0]) - (bq[0] - bp[0]), oy: q.oy - bq[1] + bp[1] + (q.vyska0 || 0) - (p.vyska0 || 0) }; }

  /** Posun, rozteč a šířka dlaždic v nejnižší řadě plochy (u vazby a střídání řad je každá řada jinde). */
  function spodniRada(p, mats, r, G, Zy) {
    const u = useky(Zy).find(q => Math.min(q.do, G.box[3]) - Math.max(q.od, G.box[1]) > 1) || { od: -1e6, posun: 0 }, y = Math.max(u.od, G.box[1]) + 1 - p.oy - u.posun, V = { x: p.ox, t: r.A, vel: r.a }, posun = cl(p.posun || 0, 0, 100) / 100;
    if (p.vzor === 'vazba') { let j = Math.floor(y / r.B); if (y - j * r.B > r.b) j++; V.x += posun * r.A * (p.stridat ? mod(j, 2) : j); }
    if (p.vzor === 'rady') {
      const [c, d] = rozmery(podleId(mats, p.mat2 || p.mat), false), n1 = Math.max(1, p.n1 | 0 || 1), n2 = Math.max(1, p.n2 | 0 || 1), v = mod(y, r.osaY);
      let i = Math.floor(v / r.B); if (v - i * r.B > r.b) i++;
      if (i < n1) V.x += (i % 2) * posun * r.A; else { const w = v - n1 * r.B; i = Math.max(0, Math.floor(w / (d + p.spara))); if (w - i * (d + p.spara) > d) i++; if (i >= n2) return V; V.t = c + p.spara; V.vel = c; V.x += (i % 2) * posun * V.t; }
    }
    return V;
  }
  /** Krajní dořezy a počet celých v ose (jen vzory s průběžnými řadami bez pootočení) – pro kóty a rozměření. Vodorovně platí pro nejnižší řadu. */
  function kraje(p, mats, G) {
    if (mod(p.uhel || 0, 360) > 0.01 || ODVISLE.includes(p.vzor) || p.vzor === 'kosik' || podleId(mats, p.mat).tvar === 'sestihran') return null;
    const r = roztece(p, mats), osa = (o, t, vel, od, po) => { const f = od + mod(o - od, t); const lev = f - od; const n = Math.max(0, Math.floor((po - f + p.spara + 0.01) / t)); const pr = po - (f + n * t); return { prvni: f, dorezZac: lev - p.spara < 1 ? 0 : lev - p.spara, n, dorezKon: pr < 1 ? 0 : Math.min(vel, pr), od, po, t }; };
    const Z = zlomy(p, mats), rada = (o, t, vel, od, po, K) => useky(K).map(u => osa(o + u.posun, t, vel, Math.max(od, u.od), Math.min(po, u.do))).filter(q => q.po - q.od > 0.5);
    const slozit = S => (S.length < 2 ? S[0] || null : Object.assign({}, S[0], { n: S.reduce((q, w) => q + w.n, 0), dorezKon: S[S.length - 1].dorezKon }));   // víc úseků: první a poslední dořez
    const s = spodniRada(p, mats, r, G, Z.y), V = { ys: p.vzor === 'rady' ? [] : rada(p.oy, r.B, r.b, G.box[1], G.box[3], Z.y), xs: p.vzor === 'nahodna' ? [] : rada(s.x, s.t, s.vel, G.box[0], G.box[2], Z.x), pasy: Z.y.filter(k => k.z) };
    V.y = slozit(V.ys); V.x = slozit(V.xs);
    return V;
  }

  /** Převrátí plochu zleva doprava i se vzorem. Stromeček, větrník a volná vazba mají svůj směr, u nich se převrátí obrys a vzor zůstane, jak je.
      U střídání řad s různě dlouhými formáty sedí přesně řady první dlaždice, druhé jen tehdy, když to dovolí společný počátek. */
  function zrcadli(p, mats) {
    const zp = kopie(p), b = box(p.body), f = v => b[0] + b[2] - v, z1 = v => Math.round(v * 10) / 10, r = roztece(p, mats), hex = podleId(mats, p.mat).tvar === 'sestihran', vz = hex ? 'sestihran' : p.vzor === 'sestihran' ? 'strih' : p.vzor;
    const Zx = zlomy(p, mats).x, sirsi = Zx.reduce((q, k) => q + k.posun, 0);   // dilatační spáry odsouvají vzor doprava, počátek se počítá od levého úseku
    p.body = p.body.map(q => [f(q[0]), q[1]]).reverse();
    for (const o of p.otvory) o.x = z1(o.tvar === 'kruh' ? f(o.x) : f(o.x) - o.w);
    for (const q of p.dilatace || []) if (q.osa === 'x') q.v = f(q.v);
    for (const q of p.pasy || []) if (q.druh === 'zona') q.x = z1(f(q.x) - q.w); else if (q.zarov === 'roh' || q.zarov === 'vlastni') { const a = rozmery(podleId(mats, q.mat || p.mat), q.otocit)[0]; q.ox = z1((q.zarov === 'roh' ? f(b[0] + p.okraj) : f(q.ox)) - a); q.zarov = 'vlastni'; }
    if (p.listy) [p.listy.vlevo, p.listy.vpravo] = [p.listy.vpravo, p.listy.vlevo];
    if (p.hydro) { const w = b[2] - b[0], od = p.hydro.do == null ? null : Math.max(0, w - p.hydro.do); p.hydro.do = p.hydro.od ? Math.max(0, w - p.hydro.od) : null; p.hydro.od = od || null; }
    const u = (p.uhel || 0) * RAD, ctverec = vz === 'strih' && Math.abs(r.a - r.b) < 0.01, ox = p.ox;
    if (ctverec && mod(p.uhel || 0, 90) > 0.01) { p.ox = f(ox); p.uhel = 90 - p.uhel; }   // čtverec na střih stojí pod úhlem u i 90° − u
    else if ((vz === 'strih' || vz === 'vazba') && Math.abs(mod(p.uhel || 0, 180) - 90) < 0.01) { p.ox = f(ox) + r.b * Math.sin(u); p.oy += r.b * Math.cos(u); }
    else { const w = vz === 'kosik' ? r.osaX / 2 - p.spara : r.a; p.ox = f(ox) - w * Math.cos(u); p.oy += w * Math.sin(u); if (['strih', 'vazba', 'sestihran', 'kosik', 'rady'].includes(vz)) p.uhel = p.uhel ? -p.uhel : 0; }
    if (['vazba', 'rady'].includes(vz) && p.posun > 0 && !(p.stridat && Math.abs(mod(p.uhel || 0, 180) - 90) < 0.01)) p.posun = 100 - p.posun;
    p.ox = z1(p.ox - sirsi); p.oy = z1(p.oy);
    const maji = Zx.map(k => f(k.do)).reverse(), jsou = zlomy(p, mats).x; if (jsou.some((k, i) => Math.abs(k.od - maji[i]) > 0.6)) for (const k of Zx) k.d.v = z1(f(k.do) + p.spara / 2);   // stejná spára, i když číslo leželo na půl cesty mezi dvěma
    if (p.uhel) p.uhel = Math.round(p.uhel * 1000) / 1000;
    if (Object.keys(zp.dekor || {}).length) {   // dekor se drží dlaždic: najít tu, která teď leží na převráceném místě
      const st = d => [(d.box[0] + d.box[2]) / 2, (d.box[1] + d.box[3]) / 2], A = rozloz(zp, mats).dlazdice.filter(d => zp.dekor[d.klic]); p.dekor = {};
      const N = rozloz(p, mats).dlazdice.map(d => ({ k: d.klic, s: st(d) }));
      for (const d of A) { const s = st(d), x = f(s[0]), t = N.find(q => Math.abs(q.s[0] - x) < 2 && Math.abs(q.s[1] - s[1]) < 2); if (t) p.dekor[t.k] = zp.dekor[d.klic]; }
    }
    return p;
  }

  /* ---------- kontrola ---------- */
  const f1 = v => { const x = Math.round(v * 10) / 10; return !uzel && window.I18N ? I18N.cislo(x) : String(x).replace('.', ','); };   // eslint-disable-line no-undef
  function kontrola(p, mats, R) {
    const N = [], P = (u, text) => N.push({ u, text });
    if (R.chyba) { P('chyba', R.chyba); return N; }
    const m = podleId(mats, p.mat), m2 = VZORY[p.vzor] && VZORY[p.vzor].dva ? podleId(mats, p.mat2 || p.mat) : null, [a, b] = rozmery(m, false), delsi = Math.max(a, b);
    if (R.uzkych) P('var', `Úzkých dořezů pod mezí: ${R.uzkych}, nejužší ${f1(R.nejmensi)} mm. Zkuste ✨ Nejlepší umístění.`);
    if (R.mustky.length) P('var', `Kulatý otvor je jen ${f1(Math.min(...R.mustky.map(k => k.mustek)))} mm od kraje dlaždice. Takový můstek při vrtání snadno praskne, posuňte vzor.`);
    for (const o of p.otvory) {
      const O = obrysOtvoru(o), bx = box(O), mimo = strom(C.ClipType.ctIntersection, [naC(O)], [naC(p.body)]);
      if (!mimo.length) P('var', `${nazevOtvoru(o)} leží mimo plochu.`); else if (bx[2] - bx[0] < 5 || bx[3] - bx[1] < 5) P('var', `${nazevOtvoru(o)} má nulovou velikost.`);
    }
    const S = Math.max(a * b, m2 ? m2.a * m2.b : 0) / 1e6, L = Math.max(delsi, m2 ? Math.max(m2.a, m2.b) : 0);
    if (p.spara < 2) P('var', 'Spára je užší než 2 mm. Takovou nedoporučuje průvodce Svazu podnikatelů ve stavebnictví ani u malých dlaždic.');
    else if (p.spara < 3 && (S >= 0.1 || L > 600)) P('var', 'Dlaždice s lícem od 0,1 m² nebo stranou přes 600 mm mají mít spáru aspoň 3 mm.');
    if (p.spara > m.tl) P('tip', 'Spára je širší než tloušťka dlaždice. Obvykle se to nedělá.');
    const pos = p.vzor === 'vazba' ? Math.min(p.posun, 100 - p.posun) : p.vzor === 'nahodna' ? 50 : 0;
    if (pos > 33.4 && delsi > 381) P('var', 'U dlaždic se stranou přes 38 cm nemá být posun řad větší než třetina: prohnuté dlaždice by uprostřed přečnívaly. Vazba přes polovinu jen se souhlasem výrobce.');
    const F = pole(p, mats, R.G), nejd = Math.max(0, ...F.map(q => Math.max(q.w, q.h))) / 1000, nejp = Math.max(0, ...F.map(q => q.plocha)) / 1e6, kde = (p.dilatace || []).length ? 'Největší dilatační pole' : p.typ === 'stena' ? 'Stěna' : p.topeni ? 'Vytápěná podlaha' : 'Podlaha';
    if (p.typ === 'stena' && nejd > 4.5) P('tip', `${kde} má ${f1(nejd)} m. Velké plochy se dělí pružnou dilatační spárou po 3 až 4,5 m.`);
    if (p.typ === 'podlaha' && p.topeni && (nejd > 4 || nejp > 12.05)) P('var', `${kde} má ${f1(nejd)} m a ${f1(nejp)} m². Dilatační pole má mít strany do 3 až 4 m a nejvýš 12 m².`);
    else if (p.typ === 'podlaha' && nejd > 8) P('tip', `${kde} má ${f1(nejd)} m. Dilatační spáry se dávají po 8 až 10 m.`);
    if (p.typ === 'podlaha' && p.topeni && p.okraj < 6) P('var', 'U vytápěné podlahy má být obvodová dilatační spára aspoň 6 mm.');
    if (p.typ === 'podlaha' && p.okraj <= 0) P('tip', 'Podél stěn chybí obvodová spára. Podlaha se potřebuje roztáhnout.');
    if (m2 && Math.abs(m.tl - m2.tl) > 0.6) P('var', 'Oba formáty mají různou tloušťku. Rozdíl je potřeba srovnat lepidlem.');
    if (p.dekor) for (const id of new Set(Object.values(p.dekor))) { const x = mats.find(q => q.id === id); if (x && (Math.abs(x.a - m.a) > 1 || Math.abs(x.b - m.b) > 1) && !(m2 && Math.abs(x.a - m2.a) <= 1)) P('var', `Dekor „${x.nazev}“ má jiný rozměr než dlaždice, kterou nahrazuje.`); }
    if (p.vzor === 'kosik') { const A = a + p.spara, B = b + p.spara, n = Math.max(1, Math.round(Math.max(A, B) / Math.min(A, B))); if (Math.abs(Math.max(A, B) - n * Math.min(A, B)) > Math.max(2, p.spara) + 0.01) P('var', `Košíkový vzor nevyjde: ${n} dlaždic vedle sebe nedá délku jedné. Zbývá mezera navíc ${f1(Math.abs(Math.max(A, B) - n * Math.min(A, B)))} mm.`); }
    if (L > 600 || S > 0.36) P('tip', 'Velký formát se lepí oboustranně (lepidlo i na rub dlaždice), spotřeba lepidla je pak vyšší.');
    for (const z of p.pasy || []) {
      const x = podleId(mats, z.mat || p.mat), nz = nazevPasu(z);
      if (Math.abs(x.tl - m.tl) > 2) P('tip', `${nz} má jinou tloušťku než okolní obklad (${f1(x.tl)} a ${f1(m.tl)} mm). Rozdíl vyrovnejte lepidlem.`);
      if (z.naSpare !== false && z.druh === 'pas' && !prubezna(p, mats, 'y')) P('tip', `${nz}: vzor tu nemá průběžnou vodorovnou spáru, dlaždice nad pásem a pod ním se uříznou.`);
    }
    if (!N.length) P('ok', 'Bez nálezů.');
    return N;
  }

  /* ---------- předvolby ---------- */
  const OTVORY = {
    okno: { nazev: 'Okno', tvar: 'obdelnik', w: 900, h: 600, y: 1200 },
    dvere: { nazev: 'Dveře', tvar: 'obdelnik', w: 800, h: 2000, y: 0 },
    vana: { nazev: 'Vana / vestavba', tvar: 'obdelnik', w: 1700, h: 560, y: 0 },
    krabice: { nazev: 'Zásuvka nebo vypínač', tvar: 'kruh', r: 34, y: 1200 },
    prostup: { nazev: 'Prostup potrubí', tvar: 'kruh', r: 15, y: 1000 },
    odpad: { nazev: 'Odpad', tvar: 'kruh', r: 27, y: 500 },
    vpust: { nazev: 'Podlahová vpust', tvar: 'obdelnik', w: 150, h: 150, y: 300 },
    jiny: { nazev: 'Jiný otvor', tvar: 'obdelnik', w: 300, h: 300, y: 800 },
  };
  const PASY = { pas: { nazev: 'Pás' }, zona: { nazev: 'Zóna' } };
  const nazevPasu = z => (z.nazev || (PASY[z.druh] || PASY.zona).nazev);
  const nazevOtvoru = o => (o.nazev || (OTVORY[o.druh] || OTVORY.jiny).nazev);
  const FORMATY = [[100, 100, 6], [150, 150, 6], [200, 200, 7], [75, 150, 8], [100, 300, 8], [200, 400, 8], [200, 600, 9], [300, 300, 8], [300, 600, 9], [450, 450, 9], [600, 600, 10], [600, 1200, 10], [150, 900, 10], [200, 1200, 10]];
  const novyMaterial = o => Object.assign({ id: noveId('m'), nazev: 'Dlaždice', tvar: 'obdelnik', a: 300, b: 600, tl: 9, barva: '#dfe3e6', ksBal: 6, cenaM2: 450, smer: false }, o);
  const novaPlocha = o => Object.assign({ id: noveId('p'), nazev: 'Stěna', typ: 'stena', body: [[0, 0], [2400, 0], [2400, 2000], [0, 2000]], otvory: [], mat: null, mat2: null, vzor: 'strih', posun: 50, stridat: false, uhel: 0, otocit: false, n1: 1, n2: 1, seed: 1, spara: 3, okraj: 3, ox: 0, oy: 0, mez: 60, topeni: false, barvaSpary: '#c4c8cb', dekor: {}, pasy: [], dilatace: [], vyska0: 0, hrana: null, hranaOd: 0, roh: 'vnitrni', listy: { nahore: false, vlevo: false, vpravo: false, otvory: false }, hydro: null, sokl: null }, o);
  const novyPas = o => Object.assign({ id: noveId('b'), druh: 'pas', y: 1000, h: 100, mat: null, otocit: false, zarov: 'navazat', ox: 0, naSpare: true }, o);
  const novaZona = o => Object.assign({ id: noveId('z'), druh: 'zona', x: 300, y: 300, w: 900, h: 900, mat: null, vzor: 'strih', posun: 50, uhel: 0, otocit: false, zarov: 'dlazdice', naSpare: true }, o);
  const novyOtvor = (druh, o) => { const z = OTVORY[druh]; return Object.assign({ id: noveId('o'), druh, tvar: z.tvar, x: 0, y: z.y }, z.tvar === 'kruh' ? { r: z.r } : { w: z.w, h: z.h }, o); };
  const vychoziNakup = () => ({ odrezky: true, volne: false, rez: 2, rezerva: null, rezMat: 10, zub: 8, lepidloKg: 3.2, lepidloBal: 25, lepidloCena: 350, sparaBal: 5, sparaCena: 300, pary: true, lista: 2500, listaCena: 250, listyRohy: false, prahy: false, hydroStena: 0.8, hydroPodlaha: 1.2, hydroBal: 5, hydroCena: 700, paskaBal: 10, paskaCena: 300, manzetaCena: 60 });
  const obdelnik = (w, h) => [[0, 0], [w, 0], [w, h], [0, h]];
  const tvarL = (w, h, w2, h2) => [[0, 0], [w, 0], [w, h2], [w2, h2], [w2, h], [0, h]];
  const novyProjekt = o => Object.assign({ verze: 1, id: noveId('obk'), nazev: 'Nový projekt', plochy: [], aktivni: 0, materialy: [], nakup: vychoziNakup() }, o);

  /** Projekt ze souboru nebo z úložiště: doplní chybějící pole, vyhodí nesmysly. Vrací null, když to projekt není. */
  function normalizuj(x) {
    const obj = S => (Array.isArray(S) ? S.filter(q => q && typeof q === 'object' && !Array.isArray(q)) : []);   // poškozené položky se přeskočí
    if (!x || typeof x !== 'object') return null; x = Object.assign({}, x, { plochy: obj(x.plochy), materialy: obj(x.materialy) }); if (!x.plochy.length || !x.materialy.length) return null;
    const cis = (v, d, a, b) => (typeof v === 'number' && isFinite(v) ? cl(v, a, b) : d), txt = (v, d) => (typeof v === 'string' ? v.slice(0, 120) : d), barva = v => (/^#[0-9a-f]{6}$/i.test(v) ? v : '#dfe3e6'), id = v => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, 60).replace(/[^\w:-]/g, '_') : noveId('x'));
    const P = novyProjekt(); P.id = id(x.id); P.nazev = txt(x.nazev, P.nazev);
    P.materialy = x.materialy.slice(0, 60).map(m => { const v = novyMaterial(); return { id: id(m.id), nazev: txt(m.nazev, v.nazev), tvar: m.tvar === 'sestihran' ? 'sestihran' : 'obdelnik', a: cis(m.a, 300, 10, 4000), b: cis(m.b, 300, 10, 4000), tl: cis(m.tl, 9, 1, 60), barva: barva(m.barva), ksBal: Math.round(cis(m.ksBal, 0, 0, 5000)), cenaM2: cis(m.cenaM2, 0, 0, 1e6), smer: !!m.smer }; });
    const maMat = v => (P.materialy.some(m => m.id === v) ? v : null);
    P.plochy = x.plochy.slice(0, 60).map(p => {
      const v = novaPlocha(), B = Array.isArray(p.body) ? p.body.filter(q => Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])).map(q => [cl(+q[0], -50000, 50000), cl(+q[1], -50000, 50000)]) : [];
      const o = { id: id(p.id), nazev: txt(p.nazev, v.nazev), typ: p.typ === 'podlaha' ? 'podlaha' : 'stena', body: B.length > 2 ? B.slice(0, 200) : v.body, mat: maMat(p.mat && id(p.mat)) || P.materialy[0].id, mat2: maMat(p.mat2 && id(p.mat2)), vzor: VZORY[p.vzor] ? p.vzor : 'strih', stridat: !!p.stridat, otocit: !!p.otocit, topeni: !!p.topeni, barvaSpary: /^#[0-9a-f]{6}$/i.test(p.barvaSpary) ? p.barvaSpary : v.barvaSpary, dekor: {} };
      for (const [k, d, a, b] of [['posun', 50, 0, 100], ['uhel', 0, -360, 360], ['n1', 1, 1, 50], ['n2', 1, 1, 50], ['seed', 1, 0, 1e9], ['spara', 3, 0, 50], ['okraj', 3, 0, 100], ['ox', 0, -1e5, 1e5], ['oy', 0, -1e5, 1e5], ['mez', 60, 0, 1000]]) o[k] = cis(p[k], d, a, b);
      o.otvory = obj(p.otvory).slice(0, 200).map(q => { const n = novyOtvor(OTVORY[q.druh] ? q.druh : 'jiny'); const r = { id: id(q.id), druh: n.druh, tvar: q.tvar === 'kruh' ? 'kruh' : 'obdelnik', x: cis(q.x, 0, -1e5, 1e5), y: cis(q.y, 0, -1e5, 1e5) }; if (q.nazev) r.nazev = txt(q.nazev, ''); if (r.tvar === 'kruh') r.r = cis(q.r, 30, 1, 5000); else { r.w = cis(q.w, 300, 1, 50000); r.h = cis(q.h, 300, 1, 50000); } return r; });
      if (p.dekor && typeof p.dekor === 'object') for (const k of Object.keys(p.dekor).slice(0, 5000)) { const d = maMat(id(p.dekor[k])); if (d && /^([BZ][\w:-]{1,60}\|)?(\d+|r):-?\d+:-?\d+$/.test(k)) o.dekor[k] = d; }
      const vid = new Set(), sve = (x, d) => { let i = x == null ? noveId(d) : id(x); while (vid.has(i)) i = noveId(d); vid.add(i); return i; };
      o.pasy = obj(p.pasy).slice(0, 40).map(q => {
        const r = { id: sve(q.id, 'z'), druh: q.druh === 'zona' ? 'zona' : 'pas' }; if (q.nazev) r.nazev = txt(q.nazev, '');
        if (r.druh === 'zona') Object.assign(r, { x: cis(q.x, 0, -1e5, 1e5), y: cis(q.y, 0, -1e5, 1e5), w: cis(q.w, 600, 1, 50000), h: cis(q.h, 600, 1, 50000), mat: maMat(q.mat && id(q.mat)), vzor: VZORY[q.vzor] && !VZORY[q.vzor].dva ? q.vzor : 'strih', posun: cis(q.posun, 50, 0, 100), uhel: cis(q.uhel, 0, -360, 360), otocit: !!q.otocit, zarov: ['roh', 'spara', 'dlazdice', 'navazat'].includes(q.zarov) ? q.zarov : 'dlazdice', naSpare: q.naSpare !== false });
        else Object.assign(r, { y: cis(q.y, 1000, -1e5, 1e5), h: cis(q.h, 100, 1, 50000), mat: maMat(q.mat && id(q.mat)), otocit: !!q.otocit, zarov: ['roh', 'spara', 'dlazdice', 'navazat', 'vlastni'].includes(q.zarov) ? q.zarov : 'navazat', ox: cis(q.ox, 0, -1e6, 1e6), naSpare: q.naSpare !== false });
        return r;
      });
      o.dilatace = obj(p.dilatace).slice(0, 60).map(q => ({ id: sve(q.id, 'd'), osa: q.osa === 'y' ? 'y' : 'x', v: cis(q.v, 0, -1e5, 1e5), s: cis(q.s, 5, 1, 50) }));
      o.vyska0 = cis(p.vyska0, 0, 0, 20000); o.hrana = p.hrana == null ? null : Math.round(cis(p.hrana, -1, -1, 199)); o.hranaOd = cis(p.hranaOd, 0, 0, 50000); o.roh = ['vnitrni', 'vnejsi', 'nic'].includes(p.roh) ? p.roh : 'vnitrni';
      const li = p.listy || {}; o.listy = { nahore: !!li.nahore, vlevo: !!li.vlevo, vpravo: !!li.vpravo, otvory: !!li.otvory };
      o.hydro = p.hydro && typeof p.hydro === 'object' ? { vys: cis(p.hydro.vys, 2000, 1, 50000), od: p.hydro.od == null ? null : cis(p.hydro.od, 0, 0, 50000), do: p.hydro.do == null ? null : cis(p.hydro.do, 0, 0, 50000) } : null;
      o.sokl = p.sokl && typeof p.sokl === 'object' ? { vys: cis(p.sokl.vys, 80, 10, 1000), dvere: cis(p.sokl.dvere, 0, 0, 50000) } : null;
      return Object.assign(v, o);
    });
    const n = x.nakup || {}, V = vychoziNakup();
    P.nakup = { odrezky: n.odrezky !== false, volne: !!n.volne, rez: cis(n.rez, V.rez, 0, 20), rezerva: n.rezerva == null ? null : cis(n.rezerva, 10, 0, 100), rezMat: cis(n.rezMat, V.rezMat, 0, 100), zub: cis(n.zub, V.zub, 0, 30), lepidloKg: cis(n.lepidloKg, V.lepidloKg, 0, 50), lepidloBal: cis(n.lepidloBal, V.lepidloBal, 0.1, 5000), lepidloCena: cis(n.lepidloCena, V.lepidloCena, 0, 1e6), sparaBal: cis(n.sparaBal, V.sparaBal, 0.1, 5000), sparaCena: cis(n.sparaCena, V.sparaCena, 0, 1e6), pary: n.pary === true, lista: cis(n.lista, V.lista, 100, 20000), listaCena: cis(n.listaCena, V.listaCena, 0, 1e6), listyRohy: !!n.listyRohy, prahy: !!n.prahy, hydroStena: cis(n.hydroStena, V.hydroStena, 0, 50), hydroPodlaha: cis(n.hydroPodlaha, V.hydroPodlaha, 0, 50), hydroBal: cis(n.hydroBal, V.hydroBal, 0.1, 5000), hydroCena: cis(n.hydroCena, V.hydroCena, 0, 1e6), paskaBal: cis(n.paskaBal, V.paskaBal, 0.1, 5000), paskaCena: cis(n.paskaCena, V.paskaCena, 0, 1e6), manzetaCena: cis(n.manzetaCena, V.manzetaCena, 0, 1e6) };
    P.aktivni = Math.round(cis(x.aktivni, 0, 0, P.plochy.length - 1));
    return P;
  }

  const API = { VZORY, OTVORY, PASY, FORMATY, HLADITKA, HUSTOTA_SPARY, NEJVIC, noveId, cl, mod, kopie, box, plochaKruhu, obvod, uvnitr, kruh, obrysOtvoru, obrysVadny, prunikTvaru, rozdilTvaru, plochaTvaru, oblast, prubezna, zlomy, useky, zonaBox, casti, pole, vzorMrize, dlazdice, doSouradnic, zeSouradnic, rozmery, rozloz, tloustky, sirkaObalu, strany, otoc, narezej, skupinyRezu, nakup, vzorecSpary, doporucenaRezerva, pismeno, roztece, zarovnej, nesoumernost, hodnot, hledej, hledejVse, kandidati, najdiPocatek, navaz, navazVlevo, kraje, zrcadli, kontrola, nazevOtvoru, nazevPasu, novyPas, novaZona, podleId, novyMaterial, novaPlocha, novyOtvor, vychoziNakup, obdelnik, tvarL, novyProjekt, normalizuj };
  if (uzel) module.exports = API; else window.OBKLADY = API;
})();
