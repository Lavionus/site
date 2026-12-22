/* mnohosteny/jadro.js – tělesa z papíru: vrcholy a stěny, rozklad do sítí na archy, chlopně s čísly, okénka lampionu, skládání. Bez DOM, i v node.
   Stěna = pole indexů vrcholů proti směru hodin při pohledu zvenku. Síť se kreslí při pohledu na vnější stranu (y dolů). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, Q = uzel ? require('../papir2d/plochy.js') : window.PLOCHY, P = uzel ? require('../papir2d/vystup.js') : window.PAPIR;
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], kr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], del = a => Math.hypot(a[0], a[1], a[2]), jed = a => { const l = del(a); return [a[0] / l, a[1] / l, a[2] / l]; };
  const F = (1 + Math.sqrt(5)) / 2;
  const TELESA = { ctyrsten: 'čtyřstěn', krychle: 'krychle', osmisten: 'osmistěn', dvanactisten: 'dvanáctistěn', dvacetisten: 'dvacetistěn', kubooktaedr: 'kubooktaedr', komolykrychle: 'komolá krychle', komolyosmisten: 'komolý osmistěn', mic: 'fotbalový míč', kosodvanact: 'kosočtverečný dvanáctistěn', hranol: 'hranol', antihranol: 'zkroucený hranol', jehlan: 'jehlan', dvojjehlan: 'dvojitý jehlan', diamant: 'diamant', geo2: 'geodetická koule (80 stěn)', geo3: 'geodetická koule (180 stěn)' };
  const cykl = (a, b, c) => [[a, b, c], [b, c, a], [c, a, b]], znam = b => { const V = [[]]; for (const x of b) { const N = []; for (const v of V) { N.push(v.concat(x)); if (Math.abs(x) > 1e-9) N.push(v.concat(-x)); } V.splice(0, V.length, ...N); } return V; };
  const perm = (a, b, c) => { const S = new Map(); for (const p of [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]]) S.set(p.join(), p); return [...S.values()]; };
  const uniq = V => { const N = []; for (const v of V) if (!N.some(w => del(sub(v, w)) < 1e-7)) N.push(v); return N; };
  function vrcholy(p) {
    const n = p.n, k = (r, z, o = 0) => Array.from({ length: n }, (_, i) => [r * Math.cos(2 * Math.PI * (i + o) / n), r * Math.sin(2 * Math.PI * (i + o) / n), z]), a1 = 2 * Math.sin(Math.PI / n);
    switch (p.teleso) {
      case 'ctyrsten': return [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]]; case 'krychle': return znam([1, 1, 1]); case 'osmisten': return perm(1, 0, 0).flatMap(znam);
      case 'dvacetisten': return cykl(0, 1, F).flatMap(znam); case 'dvanactisten': return znam([1, 1, 1]).concat(cykl(0, 1 / F, F).flatMap(znam)); case 'kubooktaedr': return perm(1, 1, 0).flatMap(znam);
      case 'komolykrychle': return perm(Math.SQRT2 - 1, 1, 1).flatMap(znam); case 'komolyosmisten': return perm(0, 1, 2).flatMap(znam); case 'mic': return [...cykl(0, 1, 3 * F), ...cykl(1, 2 + F, 2 * F), ...cykl(F, 2, 2 * F + 1)].flatMap(znam);
      case 'kosodvanact': return znam([1, 1, 1]).concat(perm(2, 0, 0).flatMap(znam)); case 'hranol': return k(1, 0).concat(k(1, p.vyska / 100 * 2)); case 'antihranol': return k(1, 0).concat(k(1, p.vyska / 100 * 2, 0.5)); case 'jehlan': return k(1, 0).concat([[0, 0, p.vyska / 100 * 2]]); case 'dvojjehlan': return k(1, 0).concat([[0, 0, p.vyska / 100 * 2], [0, 0, -p.vyska / 100 * 2]]); case 'diamant': return k(1, 0).concat(k(0.62, 0.42), [[0, 0, -Math.max(0.5, p.vyska / 100 * 1.6)]]);
    } void a1; return [];
  }
  /** Konvexní obal po rovinách: stěny jako mnohoúhelníky. */
  function obal(V) {
    const S = [], hot = new Set(), m = V.length, c = V.reduce((a, v) => [a[0] + v[0] / m, a[1] + v[1] / m, a[2] + v[2] / m], [0, 0, 0]);
    for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) for (let k = j + 1; k < m; k++) {
      let n = kr(sub(V[j], V[i]), sub(V[k], V[i])); if (del(n) < 1e-9) continue; n = jed(n); if (dot(n, sub(V[i], c)) < 0) n = n.map(x => -x); const d = dot(n, V[i]); let ok = true; const I = []; for (let q = 0; q < m; q++) { const e = dot(n, V[q]) - d; if (e > 1e-7) { ok = false; break; } if (e > -1e-7) I.push(q); } if (!ok) continue; const kl = I.join(); if (hot.has(kl)) continue; hot.add(kl);
      const s = I.reduce((a, q) => [a[0] + V[q][0] / I.length, a[1] + V[q][1] / I.length, a[2] + V[q][2] / I.length], [0, 0, 0]), e1 = jed(sub(V[I[0]], s)), e2 = kr(n, e1), uh = q => Math.atan2(dot(sub(V[q], s), e2), dot(sub(V[q], s), e1)); S.push(I.sort((a, b) => uh(a) - uh(b)));
    }
    return S;
  }
  function teleso(p) {
    let V, S; if (p.teleso === 'geo2' || p.teleso === 'geo3') {
      const f = p.teleso === 'geo2' ? 2 : 3, Z = cykl(0, 1, F).flatMap(znam), T = obal(Z), m = new Map(); V = []; S = []; const bod = b => { const v = jed(b), k = v.map(x => (Math.round(x * 1e6) + 0) / 1e6 || 0).join(); if (!m.has(k)) { m.set(k, V.length); V.push(v); } return m.get(k); };
      for (const [a, b, c] of T) { const q = (i, j) => bod([0, 1, 2].map(x => (Z[a][x] * (f - i - j) + Z[b][x] * i + Z[c][x] * j) / f)); for (let i = 0; i < f; i++) for (let j = 0; i + j < f; j++) { S.push([q(i, j), q(i + 1, j), q(i, j + 1)]); if (i + j < f - 1) S.push([q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)]); } }
    } else { V = uniq(vrcholy(p)); S = obal(V); }
    // hvězda: na každou stěnu jehlan
    if (p.hvezda) { const N = []; for (const s of S) { const c = [0, 1, 2].map(i => s.reduce((a, q) => a + V[q][i], 0) / s.length), n = jed(kr(sub(V[s[1]], V[s[0]]), sub(V[s[2]], V[s[1]]))), r = s.reduce((a, q) => a + del(sub(V[q], c)), 0) / s.length, h = r * p.hrot / 100 * 2; const i = V.length; V.push([0, 1, 2].map(x => c[x] + n[x] * h)); s.forEach((q, j) => N.push([q, s[(j + 1) % s.length], i])); } S = N; }
    const o = [0, 1, 2].map(i => [Math.min(...V.map(v => v[i])), Math.max(...V.map(v => v[i]))]), st = o.map(x => (x[0] + x[1]) / 2), R = Math.max(...V.map(v => del(sub(v, st)))), hr = Math.min(...S.flatMap(s => s.map((q, j) => del(sub(V[q], V[s[(j + 1) % s.length]]))))), m = p.zadat === 'hrana' ? p.hrana / hr : p.prumer / 2 / R;
    return { V: V.map(v => sub(v, st).map(x => x * m)), S, R: R * m };
  }
  /** Rám stěny: počátek, ex, ey (dolů), normála ven. */
  function ram(V, s) { const o = V[s[0]], ex = jed(sub(V[s[1]], o)); let n = [0, 0, 0]; for (let i = 0; i < s.length; i++) { const c = kr(sub(V[s[i]], o), sub(V[s[(i + 1) % s.length]], o)); n = [n[0] + c[0], n[1] + c[1], n[2] + c[2]]; } n = jed(n); return { o, ex, ey: kr(ex, n), n }; }
  function rozloz(p, T, W, H) {
    const { V, S } = T, okr = 9 + p.chlopen, L = S.map(s => ram(V, s)), B = S.map((s, i) => s.map(q => { const d = sub(V[q], L[i].o); return [dot(d, L[i].ex), dot(d, L[i].ey)]; })), hr = new Map(); S.forEach((s, i) => s.forEach((q, j) => { const r = s[(j + 1) % s.length], k = q < r ? q + '_' + r : r + '_' + q; if (!hr.has(k)) hr.set(k, []); hr.get(k).push([i, j]); }));
    const pol = Array(S.length).fill(null), kusy = [], vejde = O => { const b = Q.obal(O), w = b[2] - b[0] + 2 * okr, h = b[3] - b[1] + 2 * okr; return (w <= W && h <= H) || (w <= H && h <= W); };
    const st = S.map((_, i) => i).sort((a, b) => S[b].length - S[a].length || L[b].n[2] - L[a].n[2]); let malo = false;
    for (const z of st) {
      if (pol[z]) continue; const K = { steny: [z], koren: z }; pol[z] = { kus: kusy.length, B: B[z], a: 0, rodic: -1 }; if (!vejde([B[z]])) malo = true;
      const fr = [z]; while (fr.length) { const f = fr.shift(); S[f].forEach((q, j) => {
        const r = S[f][(j + 1) % S[f].length], so = hr.get(q < r ? q + '_' + r : r + '_' + q).find(x => x[0] !== f); if (!so || pol[so[0]]) return; const [g, k] = so, A = pol[f].B[j], C = pol[f].B[(j + 1) % S[f].length], a = B[g][(k + 1) % S[g].length], b = B[g][k];
        const u = Math.atan2(C[1] - A[1], C[0] - A[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(u), s = Math.sin(u), N = B[g].map(([x, y]) => [A[0] + (x - a[0]) * c - (y - a[1]) * s, A[1] + (x - a[0]) * s + (y - a[1]) * c]);
        const ost = K.steny.map(i => pol[i].B); if (!vejde([...ost, N])) return; const N1 = Q.odsad([N], -0.05); if (ost.some(o => { const ob = Q.obal([o]), nb = Q.obal([N]); if (ob[0] > nb[2] || ob[2] < nb[0] || ob[1] > nb[3] || ob[3] < nb[1]) return false; return Q.prunik([o], N1).reduce((x, y) => x + Math.abs(Q.obsah(y)), 0) > 0.01; })) return;
        const nn = kr(L[f].n, L[g].n), dir = sub(V[r], V[q]), uh = Math.acos(Math.max(-1, Math.min(1, dot(L[f].n, L[g].n)))) * Math.sign(dot(nn, dir) || 1); pol[g] = { kus: kusy.length, B: N, rodic: f, hrana: j, uh, A, C }; K.steny.push(g); fr.push(g); }); }
      kusy.push(K);
    }
    return { L, pol, kusy, hr, malo };
  }
  const mm = p => { const [a, b] = P.FORMATY[p.format] || P.FORMATY.A4; return [Math.min(a, b), Math.max(a, b)]; };
  function okenko(p, B) { // tvar výřezu ve stěně
    const c = B.reduce((a, b) => [a[0] + b[0] / B.length, a[1] + b[1] / B.length], [0, 0]), rv = Math.min(...B.map((b, i) => { const q = B[(i + 1) % B.length], l = Math.hypot(q[0] - b[0], q[1] - b[1]); return Math.abs((c[0] - b[0]) * (q[1] - b[1]) - (c[1] - b[1]) * (q[0] - b[0])) / l; })), r = rv - p.okraj; if (r < 2) return [];
    if (p.okno === 'stena') return Q.odsad([B], -p.okraj, false).filter(x => Math.abs(Q.obsah(x)) > 6); if (p.okno === 'kruh') return [Q.kruh(c[0], c[1], r, 48)];
    const u0 = Math.atan2(B[0][1] - c[1], B[0][0] - c[0]); if (p.okno === 'hvezda') return [Array.from({ length: 10 }, (_, i) => { const u = u0 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; return [c[0] + q * Math.cos(u), c[1] + q * Math.sin(u)]; })];
    if (p.okno === 'srdce') return [Q.hladka([[0, 0.9], [0.62, 0.3], [0.9, -0.2], [0.72, -0.62], [0.36, -0.66], [0, -0.36], [-0.36, -0.66], [-0.72, -0.62], [-0.9, -0.2], [-0.62, 0.3]].map(([x, y]) => [c[0] + x * r, c[1] + y * r]), true, 6)];
    const V = [], n = Math.max(1, Math.floor(r / 5)); for (let k = 0; k <= n; k++) { const q = r * k / (n + 0.4), m = k ? 6 * k : 1, s = Math.min(2, r / (n + 1) * 0.36); for (let i = 0; i < m; i++) V.push(Q.kruh(c[0] + q * Math.cos(u0 + 2 * Math.PI * i / m), c[1] + q * Math.sin(u0 + 2 * Math.PI * i / m), s, 20)); } return V; // tečky
  }
  const odst = (h, k) => { const n = parseInt(h.slice(1), 16); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(x => Math.round(k >= 0 ? x + (255 - x) * k : x * (1 + k)).toString(16).padStart(2, '0')).join(''); };
  function sestav(p, S) {
    const T = teleso(p), [W, H] = mm(p), R = rozloz(p, T, W, H), HL = [], archy = [], { pol, kusy, hr, L } = R;
    if (R.malo) HL.push({ uroven: 'chyba', text: 'Jediná stěna se nevejde na papír – zmenšete těleso nebo zvolte větší formát.', pole: ['prumer', 'hrana'] });
    const barva = i => { const n = T.S[i].length, L0 = [p.barva1, p.barva2, p.barva3]; return p.barvy === 'tvar' ? L0[n === 3 ? 0 : n === 4 ? 1 : n === 5 ? 1 : 2] : p.barvy === 'stridat' ? L0[i % 3] : p.barva1; };
    // natočení kusů, aby zabraly co nejmíň, a rozmístění na archy po řadách
    const D = kusy.map((K, ki) => { const O = K.steny.map(i => pol[i].B), nej = { s: Infinity }; for (let u = 0; u < 180; u += 5) { const c = Math.cos(u * Math.PI / 180), s = Math.sin(u * Math.PI / 180), b = Q.obal(O.map(o => o.map(([x, y]) => [x * c - y * s, x * s + y * c]))), w = b[2] - b[0] + 2 * okr(p), h = b[3] - b[1] + 2 * okr(p), vej = w <= W && h <= H, sc = w * h + (vej ? 0 : 1e9); if (sc < nej.s) Object.assign(nej, { s: sc, c, si: s, b, w, h }); } return Object.assign(nej, { K, ki }); });
    const Z = D.slice().sort((a, b) => b.h - a.h), A = []; for (const d of Z) { let m = null; for (const a of A) { for (const r of a.r) if (r.x + d.w <= W - 2 && d.h <= r.h) { m = { a, x: r.x, y: r.y }; r.x += d.w - 6; break; } if (m) break; const y = a.r.reduce((s, r) => s + r.h - 6, 0) + 0; if (y + d.h <= H - 1) { a.r.push({ x: d.w - 6, y, h: d.h }); m = { a, x: 0, y }; break; } } if (!m) { const a = { r: [{ x: d.w - 6, y: 0, h: d.h }] }; A.push(a); m = { a, x: 0, y: 0 }; } d.arch = A.indexOf(m.a); d.x = m.x; d.y = m.y; }
    for (let i = 0; i < A.length; i++) { const a = P.arch(p.format, false, A.length > 1 ? `síť, list ${i + 1}` : 'síť'); archy.push(a); }
    const naArch = i => { const d = D[pol[i].kus]; return ([x, y]) => [x * d.c - y * d.si - d.b[0] + okr(p) + d.x, x * d.si + y * d.c - d.b[1] + okr(p) + d.y]; };
    let cislo = 0, spoju = 0; const okna = p.lampion && p.okno !== 'zadne', bezOkna = i => p.dno && i === kusy[0].koren;
    const chl = new Map();
    T.S.forEach((s, i) => { const f = naArch(i), a = archy[D[pol[i].kus].arch], B = pol[i].B.map(f); if (p.barvit && !(S && S.obr && p.potisk !== 'zadny')) a.prvky.push(P.tisk(P.lomena(B, true), { vypln: barva(i), sila: 0 })); if (okna && !bezOkna(i)) for (const o of okenko(p, B)) a.prvky.push(P.rez(P.lomena(o, true))); pol[i].A2 = B; });
    for (const [, sp] of hr) {
      if (sp.length < 2) continue; const [[i, j], [g, k]] = sp, v = pol[g].rodic === i && pol[g].hrana === j ? g : pol[i].rodic === g && pol[i].hrana === k ? i : -1;
      if (v >= 0) { const q = v === g ? [i, j] : [g, k], B = pol[q[0]].A2, a = archy[D[pol[v].kus].arch]; a.prvky.push((pol[v].uh * 1 > 0 ? P.hora : P.udoli)(P.usecka(...B[q[1]], ...B[(q[1] + 1) % B.length]))); continue; }
      cislo++; spoju++; const strany = [[i, j], [g, k]].map(([x, y]) => { const B = pol[x].A2, a = B[y], b = B[(y + 1) % B.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l; return { x, a, b, l, nx, ny }; });
      const chlopen = q => { const h = Math.min(p.chlopen, q.l * 0.45), z = Math.min(h * 0.9, q.l * 0.32), ux = (q.b[0] - q.a[0]) / q.l, uy = (q.b[1] - q.a[1]) / q.l; for (const m of [1, 0.75, 0.5]) { const T0 = [q.a, [q.a[0] + ux * z + q.nx * h * m, q.a[1] + uy * z + q.ny * h * m], [q.b[0] - ux * z + q.nx * h * m, q.b[1] - uy * z + q.ny * h * m], q.b], ar = D[pol[q.x].kus].arch, t1 = Q.odsad([T0], -0.1, false), kol = T.S.some((_, s) => s !== q.x && D[pol[s].kus].arch === ar && blizko(pol[s].A2, T0) && Q.prunik([pol[s].A2], t1).reduce((x, y) => x + Math.abs(Q.obsah(y)), 0) > 0.05) || (chl.get(ar) || []).some(o => blizko(o, T0) && Q.prunik([o], t1).reduce((x, y) => x + Math.abs(Q.obsah(y)), 0) > 0.05); if (!kol) return { T0, ar }; } return null; };
      let sP = strany[0], c = chlopen(strany[0]), c2 = c ? null : chlopen(strany[1]); if (c2) { c = c2; sP = strany[1]; } if (c) { if (!chl.has(c.ar)) chl.set(c.ar, []); chl.get(c.ar).push(c.T0); archy[c.ar].prvky.push(P.rez(P.lomena(c.T0)), P.hora(P.usecka(...sP.a, ...sP.b))); }
      for (const q of strany) { const a = archy[D[pol[q.x].kus].arch], mx = (q.a[0] + q.b[0]) / 2, my = (q.a[1] + q.b[1]) / 2, vel = Math.min(3.4, q.l * 0.22), jeCh = c && q === sP; if (!jeCh) a.prvky.push(P.rez(P.usecka(...q.a, ...q.b))); if (p.cisla) a.prvky.push(P.text(mx + (jeCh ? 1 : -1) * q.nx * vel * 0.8, my + (jeCh ? 1 : -1) * q.ny * vel * 0.8 + vel * 0.36, String(cislo), vel, { kotva: 'middle', uziv: true, barva: '#7d8794' })); }
      if (!c) spoju += 1000;
    }
    const bez = Math.floor(spoju / 1000); spoju %= 1000; if (bez) HL.push({ uroven: 'info', text: `U ${bez} hran není místo na chlopeň – slepte je páskem papíru zevnitř.`, pole: ['chlopen'] });
    if (okna && !T.S.some((_, i) => !bezOkna(i) && okenko(p, pol[i].A2).length)) HL.push({ uroven: 'varovani', text: 'Okénka se do stěn nevejdou – zmenšete okraj nebo zvětšete těleso.', pole: ['okraj'] });
    if (S && S.obr && p.potisk !== 'zadny') { const O = S.potiskni({ T, R, naArch, W, H, D, pol }, archy.length); O.forEach((d, i) => { if (d) archy[i].prvky.unshift(P.obrazek(0, 0, W, H, d)); }); }
    if (A.length) archy[0].prvky.push(...P.meritko(6, H - 5));
    const hrany = [...hr.values()].map(([[i, j]]) => { const s = T.S[i]; return del(sub(T.V[s[j]], T.V[s[(j + 1) % s.length]])); });
    return { archy, hlaseni: HL, T, R, D, W, H, naArch, barva, vysledky: [['Stěn', String(T.S.length), `${T.V.length} vrcholů, ${hr.size} hran`], ['Průměr', `${Math.round(2 * T.R)} mm`], ['Hrany', Math.max(...hrany) - Math.min(...hrany) < 0.1 ? `${des(hrany[0])} mm` : `${des(Math.min(...hrany))}–${des(Math.max(...hrany))} mm`], ['Lepených spojů', String(spoju), `${kusy.length} ${kusy.length === 1 ? 'díl' : kusy.length < 5 ? 'díly' : 'dílů'} na ${A.length} listech`]] };
  }
  const okr = p => 9 + p.chlopen, des = x => String(Math.round(x * 10) / 10).replace('.', ','), blizko = (A, B) => { const a = Q.obal([A]), b = Q.obal([B]); return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]; };
  /* ---------- skládání ve 3D ---------- */
  const nas = (A, B) => { const R = Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) R[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return R; }, kr3 = (M, v) => [0, 1, 2].map(i => M[i * 3] * v[0] + M[i * 3 + 1] * v[1] + M[i * 3 + 2] * v[2]);
  const osa = (u, a) => { const c = Math.cos(a), s = Math.sin(a), t = 1 - c, [x, y, z] = u; return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c]; };
  function osaUhel(M) { const u = Math.acos(Math.max(-1, Math.min(1, (M[0] + M[4] + M[8] - 1) / 2))); if (u < 1e-6) return [[0, 0, 1], 0]; if (Math.PI - u < 1e-4) { const x = Math.sqrt(Math.max(0, (M[0] + 1) / 2)), y = Math.sqrt(Math.max(0, (M[4] + 1) / 2)), z = Math.sqrt(Math.max(0, (M[8] + 1) / 2)); return [jed(x > 0.5 ? [x, Math.sign(M[1]) * y || y, Math.sign(M[2]) * z || z] : y > 0.5 ? [Math.sign(M[1]) * x || x, y, Math.sign(M[5]) * z || z] : [Math.sign(M[2]) * x || x, Math.sign(M[5]) * y || y, z]), u]; } return [jed([M[7] - M[5], M[2] - M[6], M[3] - M[1]]), u]; }
  /** Poloha stěn při složení t: pole {i, O (síť v mm archu), poloha(t)}; t = 0 leží na stole, 1 = hotové těleso nad stolem. */
  function skladani(r) {
    const { T, R, D, W, H } = r, { pol, kusy, L } = R, sl = Math.ceil(Math.sqrt(D.reduce((m, d) => Math.max(m, d.arch), 0) + 1)), Kf = kusy.map((K, ki) => { // rovina archu: x doprava, y dolů → svět: (x, 0, y); normála ven = nahoru
      const d = D[ki], i = K.koren, ox = (d.arch % sl) * (W + 12) - W / 2, oz = Math.floor(d.arch / sl) * (H + 12) - H / 2, f = q => { const [x, y] = r.naArch(i)(q); return [x + ox, 0, y + oz]; }, o0 = f([0, 0]), M0 = [d.c, 0, -d.si, 0, -1, 0, d.si, 0, d.c].map(x => x); // sloupce: ex, ey, ex×ey
      const M1 = [L[i].ex[0], L[i].ey[0], -L[i].n[0], L[i].ex[1], L[i].ey[1], -L[i].n[1], L[i].ex[2], L[i].ey[2], -L[i].n[2]];
      const Mz = [d.c, -d.si, 0, 0, 0, -1, d.si, d.c, 0]; void M0; const p0 = pol[i].B[0], c1 = sub(T.V[T.S[i][0]], kr3(M1, [p0[0], p0[1], 0])), Rel = nas(M1, [Mz[0], Mz[3], Mz[6], Mz[1], Mz[4], Mz[7], Mz[2], Mz[5], Mz[8]]), [u, a] = osaUhel(Rel); return { o0, Mz, u, a, o1: [c1[0], c1[1] + T.R * 1.25, c1[2]] }; });
    const pam = { t: -1, F: [] }, vse = t => { if (pam.t === t) return pam.F; const e = t * t * (3 - 2 * t), G = []; kusy.forEach((K, ki) => { const k = Kf[ki], M = nas(osa(k.u, k.a * e), k.Mz), o = [0, 1, 2].map(i => k.o0[i] + (k.o1[i] - k.o0[i]) * e); for (const i of K.steny) { const q = pol[i]; if (q.rodic < 0) { G[i] = { M, o }; continue; } const g = G[q.rodic], dx = q.C[0] - q.A[0], dy = q.C[1] - q.A[1], l = Math.hypot(dx, dy), Ro = osa([dx / l, dy / l, 0], q.uh * e), a = [q.A[0], q.A[1], 0], s = kr3(Ro, a), m = nas(g.M, Ro), z = kr3(g.M, sub(a, s)); G[i] = { M: m, o: [g.o[0] + z[0], g.o[1] + z[1], g.o[2] + z[2]] }; } }); pam.t = t; pam.F = G; return G; };
    return T.S.map((_, i) => ({ i, O: [pol[i].B], poloha: t => { const g = vse(t)[i]; return [g.o, [g.M[0], g.M[3], g.M[6]], [g.M[1], g.M[4], g.M[7]]]; } }));
  }
  function uprav(p) { for (const [k, v] of [['barva1', '#f2c14e'], ['barva2', '#e2704a'], ['barva3', '#4a90b8']]) if (!/^#[0-9a-f]{6}$/i.test(p[k])) p[k] = v; }
  const VYCHOZI = { teleso: 'dvacetisten', n: 6, vyska: 80, hvezda: false, hrot: 80, zadat: 'prumer', prumer: 120, hrana: 40, chlopen: 7, cisla: true, format: 'A4', barvit: true, barvy: 'stridat', barva1: '#f2c14e', barva2: '#e2704a', barva3: '#4a90b8', lampion: false, okno: 'stena', okraj: 5, dno: true, potisk: 'zadny' };
  const API = { TELESA, VYCHOZI, teleso, rozloz, okenko, sestav, skladani, uprav, odst };
  if (uzel) module.exports = API; else window.MNOHOSTENY = API;
})();
