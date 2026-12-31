/* ============================================================
   Hodinový stroj – co udělá nepřesná výroba (bez DOM, běží v node i ve workeru).
   Vyrobí se kusy s náhodnými chybami a na každém se obrysy z geometrie.js znovu protočí:
     ozubení – všechny polohy, než se tytéž zuby zase potkají (volnostParu s posunutými osami, házením, dělením a tloušťkou zubů),
     krok    – kývání kotvy zub po zubu přes celou otáčku; kolo musí mít v každé poloze kam uhnout a po každém kyvu smí projít právě půl zubu.
   chyby(M, tol, seminko) → odchylky jednoho kusu · zkus(M, E) → {mista, ok} · serie(M, tol, od, n) · varianty(p, tol) – co by pomohlo
   Tolerance ± znamená, že se do ní vejde 19 kusů z 20 (normální rozdělení, sigma = polovina, uříznuté na 2,5 sigma).
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined', J = uzel ? require('./jadro.js') : window.HSTROJ, G = J.G, { PI, TAU, ST } = G;
  const ZDROJE = [['osy', 'Poloha os', 'jak přesně jsou vyvrtané otvory v platinách'], ['obrys', 'Řez vedle čáry', 'o kolik je díl větší nebo menší než šablona'], ['deleni', 'Rozteč zubů', 'jednotlivé zuby posunuté po obvodu'], ['hazeni', 'Otvor mimo střed', 'kolo na hřídeli hází']];
  const DILNY = [
    { id: 'cnc', nazev: 'CNC frézka nebo laser', tol: { osy: 0.1, obrys: 0.06, deleni: 0.05, hazeni: 0.1 } },
    { id: 'peclive', nazev: 'Pečlivě ručně podle šablony', tol: { osy: 0.2, obrys: 0.12, deleni: 0.15, hazeni: 0.2 } },
    { id: 'rucne', nazev: 'Lupínková pilka od oka', tol: { osy: 0.4, obrys: 0.25, deleni: 0.3, hazeni: 0.4 } },
  ];
  const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const michej = x => { x = Math.imul(x ^ x >>> 16, 0x45d9f3b); x = Math.imul(x ^ x >>> 16, 0x45d9f3b); return (x ^ x >>> 16) | 0; };   // rozhodí sousední semínka daleko od sebe
  const normalni = r => () => { for (;;) { const x = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r()); if (Math.abs(x) <= 2.5) return x; } };
  const DILY = ['z1', 'n1', 'z2', 'n2', 'z3', 'n3', 'nc', 'zm', 'nm', 'zh'];

  /** Odchylky jednoho kusu. Stejné semínko dá stejný „los“, jen vynásobený tolerancí – varianty se tak dají poctivě porovnat. */
  function chyby(M, tol, seminko) {
    const E = { osy: [], dily: {} }, zdroj = n => normalni(mulberry(michej(michej(seminko + 1) + n))), po = zdroj(0); let i = 1;
    for (let k = 0; k < 6; k++) E.osy.push([po() * tol.osy / 2, po() * tol.osy / 2]); if (M.serizeni) E.osy[4] = [E.osy[3][0] + (E.osy[4][0] - E.osy[3][0]) / 5, E.osy[3][1] + (E.osy[4][1] - E.osy[3][1]) / 5];
    for (const id of DILY.concat('kr', 'ko')) {
      const g = zdroj(i++), z = id === 'kr' ? M.p.N : id === 'ko' ? 0 : M.kola.find(q => q.id === id).z, r = id === 'kr' ? M.p.R : id === 'ko' ? 1 : M.kola.find(q => q.id === id).dv.r;
      const d = { obrys: g() * tol.obrys / 2, hazeni: id === 'ko' ? [0, 0] : [g() * tol.hazeni / 2, g() * tol.hazeni / 2], zuby: new Float64Array(z) }; for (let k = 0; k < z; k++) d.zuby[k] = g() * tol.deleni / 2 / r; E.dily[id] = d;
    }
    return E;
  }

  const nsd = (a, b) => (b ? nsd(b, a % b) : a);
  const G_rozdil = (a, b) => { const d = (a - b) % TAU; return d > PI ? d - TAU : d < -PI ? d + TAU : d; };
  /** Nejmenší volnost dvojice (mm) přes celý cyklus zubů; záporná = zasekne se. */
  function zkusPar(M, d, E, max = 420, stop = false) {
    const eA = E.dily[d.A.id], eB = E.dily[d.B.id], A = G.koloOdsad(d.A.dv, eA.obrys), B = G.koloOdsad(d.B.dv, eB.obrys), a0 = M.osy[d.A.i], b0 = M.osy[d.B.i], sx = E.osy[d.B.i], tx = E.osy[d.A.i], ox = b0[0] + sx[0] - a0[0] - tx[0], oy = b0[1] + sx[1] - a0[1] - tx[1];
    const zubu = A.z * B.z / nsd(A.z, B.z), poloh = Math.min(max, zubu * 5), krok = zubu * TAU / A.z / poloh; let mn = Infinity, kde = null;
    for (let i = 0; i < poloh; i++) {
      const f1 = (i + 0.37) * krok, u = (e, f) => { const c = Math.cos(f), s = Math.sin(f); return [e[0] * c - e[1] * s, e[0] * s + e[1] * c]; }, [ax, ay] = u(eA.hazeni, f1);
      // natočení hnaného kola: nejdřív podle skutečné spojnice os, pak se kolo usadí doprostřed mezi zuby; kam se tím posune jeho střed (házení), se počítá znovu
      let f2 = G.natoceniHnaneho(A.z, B.z, f1, d.chi, 1, 0, B.r), v = null, a = 0, chi = 0; const zmer = () => { const [bx, by] = u(eB.hazeni, f2), X = ox + bx - ax, Y = oy + by - ay; a = Math.hypot(X, Y); chi = Math.atan2(Y, X); v = G.volnostParu(A, B, a, f1, f2, chi, eA.zuby, eB.zuby); };
      { const [bx, by] = u(eB.hazeni, f2); f2 = G.natoceniHnaneho(A.z, B.z, f1, d.chi + G_rozdil(Math.atan2(oy + by - ay, ox + bx - ax), d.chi), 1, 0, B.r); } zmer();
      const usad = () => { for (let n = 0; n < 4 && Math.abs(v.minus - v.plus) > 0.004; n++) { f2 += (v.minus - v.plus) / 2 / B.r; zmer(); } }, dobre = () => v.plus + v.minus >= 0 && v.hlava >= 0 && Math.min(v.plus, v.minus) > -0.01;
      if (v.plus + v.minus < 0.2 || Math.min(v.plus, v.minus) < 0) usad();
      if (!dobre() && v.hlava >= 0) { const f0 = f2, nej = v; for (const q of [0.06, -0.06, 0.12, -0.12, 0.2, -0.2, 0.3, -0.3]) { f2 = f0 + q * TAU / B.z; zmer(); usad(); if (dobre()) break; } if (!dobre()) { f2 = f0; zmer(); v = nej; } }   // než se řekne „zaseklo se“, zkusí se i sousední natočení
      const m = Math.min(v.plus + v.minus, v.hlava); if (m < mn) { mn = m; kde = { f1, f2, a, chi }; if (stop && mn < 0) break; }
    }
    return { volnost: mn, kde, A, B, eA, eB };
  }

  /** Krok s chybami: čelisti a zub se měří jako obrysy, zakázané polohy zubu se najdou půlením a pak se kotva kývá zub po zubu. */
  function zkusKrok(M, E, n = 56) {
    const K = M.krok, ek = E.dily.kr, zub = G.zubOdsad(K, ek.obrys), dx = E.osy[4][0] - E.osy[3][0], dy = E.osy[4][1] - E.osy[3][1], kot = Math.abs(E.dily.ko.obrys) > 1e-9 ? G.odsad(K.kotva, E.dily.ko.obrys) : K.kotva, A = K.A, N = K.N, p = K.p, eh = Math.hypot(...ek.hazeni), lim = K.R + Math.abs(ek.obrys) + eh + Math.hypot(dx, dy) + 1.2;
    // činné části kotvy: hrany, které se při kývání dostanou ke kolu
    const cel = [[], []]; for (let i = 0; i < kot.length; i++) { const a = kot[i], b = kot[(i + 1) % kot.length]; if ([-A, 0, A].some(al => [a, b].some(q => { const c = Math.cos(al), s = Math.sin(al); return Math.hypot(q[0] * c + q[1] * s, -q[0] * s + q[1] * c + K.D) < lim; }))) cel[a[0] < 0 ? 0 : 1].push([a, b]); }
    const RO = eh > 1e-6 ? [-eh, 0, eh] : [0], alfy = Array.from({ length: n + 1 }, (_, i) => -A * Math.cos(PI * i / n)), stredy = [-K.gam + K.plos / 2, K.gam + K.plos / 2], tab = [];   // tab[čelist][ro][alfa] = [od, do] zakázané polohy zubu
    for (let c = 0; c < 2; c++) { tab.push(RO.map(ro => { const v = []; let minule = null;
      for (const al of alfy) {
        const co = Math.cos(al), si = Math.sin(al), hr = cel[c].map(([a, b]) => [a[0] * co + a[1] * si + dx, -a[0] * si + a[1] * co + K.D + dy, b[0] * co + b[1] * si + dx, -b[0] * si + b[1] * co + K.D + dy]);
        const kryje = psi => {   // protíná se zub ve směru psi s čelistí?
          const cc = Math.cos(psi), ss = Math.sin(psi); let px, py; for (let i = 0; i < 4; i++) { const qx = zub[i][0] * cc + (zub[i][1] + ro) * ss, qy = -zub[i][0] * ss + (zub[i][1] + ro) * cc; if (i) { const x0 = Math.min(px, qx), x1 = Math.max(px, qx), y0 = Math.min(py, qy), y1 = Math.max(py, qy); for (const [ax, ay, bx, by] of hr) { if ((ax < x0 && bx < x0) || (ax > x1 && bx > x1) || (ay < y0 && by < y0) || (ay > y1 && by > y1)) continue; const o1 = (qx - px) * (ay - py) - (qy - py) * (ax - px), o2 = (qx - px) * (by - py) - (qy - py) * (bx - px); if (o1 * o2 > 0) continue; const o3 = (bx - ax) * (py - ay) - (by - ay) * (px - ax), o4 = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax); if (o3 * o4 <= 0) return true; } } px = qx; py = qy; } return false;
        };
        let od = null, konec = null; const S = stredy[c], kr = p * (minule ? 0.05 : 0.02);
        if (minule && kryje((minule[0] + minule[1]) / 2)) od = konec = (minule[0] + minule[1]) / 2; else for (let x = S - 0.62 * p; x <= S + 0.62 * p; x += p * 0.02) if (kryje(x)) { od = konec = x; break; }
        if (od == null) { v.push(null); minule = null; continue; }
        const hrana = (x, s) => { let a = x, b = x + s * kr; while (Math.abs(b - S) < 1.1 * p && kryje(b)) { a = b; b += s * kr; } for (let i = 0; i < 11; i++) { const q = (a + b) / 2; if (kryje(q)) a = q; else b = q; } return b; };
        minule = [hrana(od, -1), hrana(konec, 1)]; v.push(minule);
      } return v; })); }
    // zub po zubu: posun po obvodu a po poloměru z házení
    const fh = Math.atan2(ek.hazeni[0], ek.hazeni[1]), posuv = [], ro = []; for (let k = 0; k < N; k++) { const u = fh - k * p; posuv.push(ek.zuby[k] + eh * Math.sin(u) / K.R); ro.push(eh > 1e-6 ? Math.cos(u) : 0); }
    const mez = (c, i, k) => { const t = tab[c]; if (t.length === 1) return t[0][i]; const x = ro[k], a = t[0][i], b = t[1][i], d = t[2][i]; if (!a || !b || !d) { const q = t[Math.round(x) + 1][i]; return q; } const la = x * (x - 1) / 2, lb = 1 - x * x, ld = x * (x + 1) / 2; return [la * a[0] + lb * b[0] + ld * d[0], la * a[1] + lb * b[1] + ld * d[1]]; };
    let th = 0, mn = Infinity, kde = null, duvod = null, zisk = [], z0 = 0; const krokuZa = 2 * n;
    for (let s = 0; s <= krokuZa * (N + 1) && !duvod; s++) {
      const f = s % krokuZa, i = f <= n ? f : krokuZa - f; let L = -Infinity, U = Infinity;
      for (let c = 0; c < 2; c++) { const k0 = Math.round((stredy[c] - K.psiA - th) / p); for (let k = k0 - 1; k <= k0 + 1; k++) { const kk = ((k % N) + N) % N, m = mez(c, i, kk); if (!m) continue; const o = K.psiA + k * p + posuv[kk], l = m[0] - o, h = m[1] - o; if (h <= th) L = Math.max(L, h); else if (l >= th) U = Math.min(U, l); else if (th - l <= h - th) U = Math.min(U, l); else L = Math.max(L, h); } }
      const w = (U - L) * K.R; if (w < mn) { mn = w; kde = { th: (U + L) / 2, al: alfy[i] }; } if (w < 0) { duvod = 'zasek'; break; }
      if (s && f === 0) { if (s > krokuZa) zisk.push(U - z0); z0 = Math.min(U, th + p); } if (U - th > 0.8 * p) { duvod = 'preskok'; break; } th = U;
    }
    if (!duvod) { if (zisk.some(x => x < 0.4 * p)) duvod = 'nepusti'; else if (zisk.some(x => x > 1.6 * p)) duvod = 'preskok'; }
    return { volnost: mn, kde, duvod, zisk, otocka: zisk.reduce((a, b) => a + b, 0), zub, kot, posuv, dx, dy };
  }

  /** Vyzkouší jeden kus. mista: {pohon, chod1, chod2, ruc1, ruc2, krok} = nejmenší volnost v mm; duvod = proč neprojde krok. */
  function zkus(M, E) { const mista = {}; let ok = true; for (const d of M.dvojice) { const v = mista[d.id] = zkusPar(M, d, E, 420, true).volnost; if (v < 0) ok = false; } const k = zkusKrok(M, E); mista.krok = k.volnost; if (k.duvod) ok = false; return { ok, mista, duvod: k.duvod }; }
  /** Série kusů se semínky od … od + n − 1; vrací pole výsledků. */
  function serie(M, tol, od, n) { const v = []; for (let i = od; i < od + n; i++) v.push(zkus(M, chyby(M, tol, i))); return v; }
  /** Souhrn: kolik kusů z n se zasekne, kde, a jaká je volnost u nejhorších pěti ze sta. */
  function souhrn(v) { const n = v.length, m = {}; for (const k of ['pohon', 'chod1', 'chod2', 'krok', 'ruc1', 'ruc2']) { const s = v.map(q => q.mista[k]).sort((a, b) => a - b); m[k] = { spatne: v.filter(q => (k === 'krok' ? q.duvod : q.mista[k] < 0)).length, p5: s[Math.floor(n * 0.05)], median: s[n >> 1] }; } const d = {}; v.forEach(q => { if (q.duvod) d[q.duvod] = (d[q.duvod] || 0) + 1; }); return { n, spatne: v.filter(q => !q.ok).length, mista: m, duvody: d }; }
  /** Co by pomohlo: jeden druh chyby poloviční, nebo o něco větší vůle. Všechny varianty se zkoušejí na stejných losech. */
  function varianty(p, tol) {
    const v = [{ id: 'zaklad', p, tol }]; for (const [k, n] of ZDROJE) if (tol[k] > 0) v.push({ id: k, nazev: n, p, tol: Object.assign({}, tol, { [k]: tol[k] / 2 }) });
    v.push({ id: 'vule', p: Object.assign({}, p, { vule: Math.min(1.2, Math.round((p.vule + 0.15) * 100) / 100) }), tol }); if (p.pad < 4) v.push({ id: 'pad', p: Object.assign({}, p, { pad: Math.round((p.pad + 0.5) * 10) / 10 }), tol }); return v;
  }
  /** Výsledek slovy. V = {id: souhrn} z variant; vrací [hlavní věta, nejslabší místo, na čem to závisí, co s tím]. */
  function slovy(V, p) {
    const z = V.zaklad, ze100 = s => Math.round(100 * s.spatne / s.n), mist = s => Object.values(s.mista).reduce((a, m) => a + m.spatne, 0) / s.n, v = [], pr = ze100(z), JM = Object.assign({ krok: 'krokové kolo – kotva' }, J.JMENA);
    v.push(pr === 0 ? 'Při téhle přesnosti se nezasekl žádný zkoušený stroj.' : `Ze 100 takto vyrobených strojů by se jich ${pr} někde zaseklo, dokud je nedoladíte pilníkem.`);
    const slabe = Object.entries(z.mista).sort((a, b) => b[1].spatne - a[1].spatne)[0]; if (slabe[1].spatne) v.push(`Nejslabší místo je ${JM[slabe[0]]}: ${Math.round(100 * slabe[1].spatne / z.n)} ze 100.`);
    if (mist(z) < 0.05) return v.concat('Návrh je k takovým chybám odolný. Přesnější výroba už mnoho nepřidá.');
    const u = ZDROJE.filter(q => V[q[0]]).map(q => [q, 1 - mist(V[q[0]]) / mist(z)]).sort((a, b) => b[1] - a[1]), P = { osy: 'na poloze os', obrys: 'na tom, jestli řežete přesně po čáře', deleni: 'na stejných roztečích zubů', hazeni: 'na tom, aby otvory byly přesně uprostřed kol' };
    if (u.length && u[0][1] > 0.12) v.push(`Nejvíc závisí ${P[u[0][0][0]]}. S poloviční chybou by ubylo ${Math.round(100 * u[0][1])} % zaseknutých míst.`); else if (u.length) v.push('Nerozhoduje jedna chyba, sčítají se všechny.');
    if (u[1] && u[0][1] > 0.12 && u[1][1] > 0.12) v.push(`Druhá v pořadí je chyba „${u[1][0][1]}“, tam by ubylo ${Math.round(100 * u[1][1])} %.`);
    const w = ['vule', 'pad'].filter(k => V[k]).map(k => [k, 1 - mist(V[k]) / mist(z)]).sort((a, b) => b[1] - a[1])[0]; if (w && w[1] > 0.12) v.push(w[0] === 'vule' ? `Nejlevnější pomoc je větší vůle v zubech: s ${J.f(Math.min(1.2, p.vule + 0.15), 2)} mm by se zaseklo ${ze100(V.vule)} ze 100. Chodu nevadí.` : `Nejlevnější pomoc je větší volný pád: s ${J.f(p.pad + 0.5, 1)}° by se zaseklo ${ze100(V.pad)} ze 100. Stojí to kousek energie.`);
    return v;
  }
  const API = { slovy, ZDROJE, DILNY, chyby, zkusPar, zkusKrok, zkus, serie, souhrn, varianty, mulberry }; if (uzel) module.exports = API; else window.HSTROJ_R = API;
})();
