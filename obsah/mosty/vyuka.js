/* ============================================================
   Mostní dílna – výuka statiky na právě postaveném mostě (bez DOM).
   Reakce z momentové rovnice, styčníková metoda po krocích, průsečná
   metoda pro zvolený prut a příčinkové čáry. Neznámé se tu počítají
   z rovnic rovnováhy, ne přebírají – shodu s jadro.js hlídá test.
   Síly v N, délky v m; prut kladný = tah.
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(require('./jadro.js'));
  else koren.MOSTY_VYUKA = tovarna(koren.MOSTY);
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';
  const EPS = 1e-7, soucin = (a, b) => a[0] * b[1] - a[1] * b[0];

  /**
   * Reakce podpor ze zatížení st.F. Jedna pevná a jedna posuvná podpora = stačí rovnováha (urcite: true a podklady výpočtu),
   * jinak je most vně staticky neurčitý a reakce se berou z metody konečných prvků.
   * → { urcite, pevna, posuvna, rameno, momenty: [{uzel, x, F, M}], R: Map(uzel → [x, y]) }
   */
  function reakce(m, st) {
    const p = st.reakce, pevne = p.filter(r => r.typ === 'p'), pos = p.filter(r => r.typ === 'k'), R = new Map();
    if (pevne.length === 1 && pos.length === 1 && Math.abs(m.uzly[pos[0].uzel][0] - m.uzly[pevne[0].uzel][0]) > EPS) {
      const A = m.uzly[pevne[0].uzel], B = m.uzly[pos[0].uzel], momenty = []; let sM = 0, sx = 0, sy = 0;
      m.uzly.forEach((u, i) => { const x = st.F[2 * i], y = st.F[2 * i + 1]; if (!x && !y) return; const mo = (u[0] - A[0]) * y - (u[1] - A[1]) * x; sM += mo; sx += x; sy += y; momenty.push({ uzel: i, x: u[0] - A[0], F: [x, y], M: mo }); });
      const l = B[0] - A[0], Rk = -sM / l; R.set(pos[0].uzel, [0, Rk]); R.set(pevne[0].uzel, [-sx, -sy - Rk]);
      return { urcite: true, pevna: pevne[0].uzel, posuvna: pos[0].uzel, rameno: l, momenty, soucetM: sM, soucetF: [sx, sy], R };
    }
    p.forEach(r => R.set(r.uzel, [r.x, r.y])); return { urcite: false, R };
  }

  const smer = (m, i, uzel) => { const p = m.pruty[i], a = p[0] === uzel ? p[0] : p[1], b = p[0] === uzel ? p[1] : p[0], l = M.delka(m, p); return [(m.uzly[b][0] - m.uzly[a][0]) / l, (m.uzly[b][1] - m.uzly[a][1]) / l]; };

  /**
   * Styčníková metoda. Postupně bere styčníky, kde rovnováha stačí: nejvýš dvě neznámé různého směru (zpusob 'dve', 'jedna'),
   * nebo víc neznámých, z nichž všechny kromě jedné leží v jedné přímce (zpusob 'kolmo').
   * → { reakce, kroky: [{ uzel, F, reakce, zname, nezname, S, zpusob, normala }], zbyva: [prut…] }
   */
  function stycnikova(m, st) {
    const re = reakce(m, st), N = new Map(), kroky = [], uPrutu = m.uzly.map(() => []);
    m.pruty.forEach((p, i) => { uPrutu[p[0]].push(i); uPrutu[p[1]].push(i); }); (st.volna || []).forEach(i => N.set(i, 0));
    const poradi = m.uzly.map((_, i) => i).filter(i => uPrutu[i].length).sort((a, b) => m.uzly[a][0] - m.uzly[b][0] || Math.abs(m.uzly[a][1]) - Math.abs(m.uzly[b][1]) || m.uzly[a][1] - m.uzly[b][1]);
    const zkus = (u, kolmo) => {
      const nez = uPrutu[u].filter(i => !N.has(i)); if (!nez.length) return false;
      const d = nez.map(i => smer(m, i, u)), F = [st.F[2 * u], st.F[2 * u + 1]], r = re.R.get(u) || null, zname = uPrutu[u].filter(i => N.has(i)).map(i => ({ prut: i, N: N.get(i), smer: smer(m, i, u) }));
      const S = [F[0] + (r ? r[0] : 0), F[1] + (r ? r[1] : 0)]; for (const z of zname) { S[0] += z.N * z.smer[0]; S[1] += z.N * z.smer[1]; }
      const krok = (zpusob, vysl, jine) => { vysl.forEach(v => N.set(v.prut, v.N)); kroky.push(Object.assign({ uzel: u, F, reakce: r, zname, nezname: vysl, S, zpusob }, jine)); return true; };
      if (!kolmo) {
        if (nez.length === 1) return krok('jedna', [{ prut: nez[0], smer: d[0], N: -(S[0] * d[0][0] + S[1] * d[0][1]) }]);
        if (nez.length === 2 && Math.abs(soucin(d[0], d[1])) > EPS) { const D = soucin(d[0], d[1]); return krok('dve', [{ prut: nez[0], smer: d[0], N: -soucin(S, d[1]) / D }, { prut: nez[1], smer: d[1], N: -soucin(d[0], S) / D }]); }
        return false;
      }
      for (let k = 0; k < nez.length; k++) {   // všechny ostatní neznámé v jedné přímce?
        const ost = d.filter((_, j) => j !== k); if (!ost.every(q => Math.abs(soucin(q, ost[0])) < EPS) || Math.abs(soucin(d[k], ost[0])) < EPS) continue;
        const n = [-ost[0][1], ost[0][0]]; return krok('kolmo', [{ prut: nez[k], smer: d[k], N: -(S[0] * n[0] + S[1] * n[1]) / (d[k][0] * n[0] + d[k][1] * n[1]) }], { normala: n, zbyle: nez.filter((_, j) => j !== k) });
      }
      return false;
    };
    for (;;) if (!poradi.some(u => zkus(u, false)) && !poradi.some(u => zkus(u, true))) break;
    return { reakce: re, kroky, zbyva: m.pruty.map((_, i) => i).filter(i => !N.has(i)), N };
  }

  /** Části mostu po odebrání prutů: pole čísel částí podle uzlu a počet částí. */
  function casti(m, bez) {
    const r = m.uzly.map((_, i) => i), koren = i => { while (r[i] !== i) i = r[i] = r[r[i]]; return i; }; let n = m.uzly.length;
    m.pruty.forEach((p, i) => { if (bez.includes(i)) return; const a = koren(p[0]), b = koren(p[1]); if (a !== b) { r[a] = b; n--; } });
    return { c: r.map((_, i) => koren(i)), n };
  }
  /**
   * Průsečná (Ritterova) metoda pro prut i: najde řez nejvýš třemi pruty, který most rozdělí na dvě části, a sílu spočítá
   * z momentů k průsečíku zbylých dvou prutů (nebo z průmětu kolmo k nim, když jsou rovnoběžné).
   * → { ok, rez: [pruty], cast: [uzly], bod | normala, sily: [{uzel, druh, F, M}], soucet, rameno, N, reakce } nebo { ok: false }
   */
  function prusecna(m, st, i) {
    const re = reakce(m, st), volna = new Set(st.volna || []), zive = m.pruty.map((_, k) => k).filter(k => !volna.has(k)), kand = [];
    if (volna.has(i)) return { ok: false, volne: true, reakce: re };
    const T = m.pruty.map(p => [(m.uzly[p[0]][0] + m.uzly[p[1]][0]) / 2, (m.uzly[p[0]][1] + m.uzly[p[1]][1]) / 2]), D = m.pruty.map((p, k) => smer(m, k, p[0]));
    const bezVolnych = [...volna], blizke = zive.filter(k => k !== i).sort((a, b) => Math.abs(T[a][0] - T[i][0]) - Math.abs(T[b][0] - T[i][0])).slice(0, 40);
    const zkus = rez => {
      const o = casti(m, [...bezVolnych, ...rez]); if (o.n !== 2) return; if (rez.some(k => o.c[m.pruty[k][0]] === o.c[m.pruty[k][1]])) return;
      const [j, k] = rez.filter(q => q !== i), A = m.uzly[m.pruty[j][0]]; let bod = null, normala = null;
      if (k == null) { const B = m.uzly[m.pruty[j][1]], v = P => Math.abs(soucin([P[0] - m.uzly[m.pruty[i][0]][0], P[1] - m.uzly[m.pruty[i][0]][1]], D[i])); bod = v(A) > v(B) ? A : B; }
      else { const B = m.uzly[m.pruty[k][0]], det = soucin(D[j], D[k]); if (Math.abs(det) > EPS) { const t = soucin([B[0] - A[0], B[1] - A[1]], D[k]) / det; bod = [A[0] + D[j][0] * t, A[1] + D[j][1] * t]; } else normala = [-D[j][1], D[j][0]]; }
      const Pi = m.uzly[m.pruty[i][0]], r = bod ? soucin([Pi[0] - bod[0], Pi[1] - bod[1]], D[i]) : D[i][0] * normala[0] + D[i][1] * normala[1]; if (Math.abs(r) < 1e-6) return;
      const xs = rez.map(q => T[q][0]), ys = rez.map(q => T[q][1]);
      kand.push({ rez, bod, normala, cena: (Math.max(...xs) - Math.min(...xs)) * 3 + (Math.max(...ys) - Math.min(...ys)) * 0.2 + (bod ? Math.min(6, Math.abs(bod[0] - T[i][0]) * 0.05) : 0.2) + (rez.length === 2 ? 0.5 : 0), c: o.c });
    };
    for (let a = 0; a < blizke.length; a++) { zkus([i, blizke[a]]); for (let b = a + 1; b < blizke.length; b++) zkus([i, blizke[a], blizke[b]]); }
    if (!kand.length) return { ok: false, reakce: re };
    const z = kand.sort((a, b) => a.cena - b.cena)[0], seznam = strana => {
      const uzly = m.uzly.map((_, q) => q).filter(q => z.c[q] === strana), sily = [];
      for (const q of uzly) for (const [druh, F] of [['reakce', re.R.get(q)], ['zatizeni', [st.F[2 * q], st.F[2 * q + 1]]]]) { if (!F || Math.hypot(F[0], F[1]) < 1e-6) continue; const x = m.uzly[q][0] - (z.bod ? z.bod[0] : 0), y = m.uzly[q][1] - (z.bod ? z.bod[1] : 0); sily.push({ uzel: q, druh, F: [F[0], F[1]], x, M: z.bod ? x * F[1] - y * F[0] : F[0] * z.normala[0] + F[1] * z.normala[1] }); }
      return { uzly, sily };
    };
    const p = m.pruty[i], L = seznam(z.c[p[0]]), P = seznam(z.c[p[1]]), prvni = L.sily.length < P.sily.length || (L.sily.length === P.sily.length && m.uzly[p[0]][0] <= m.uzly[p[1]][0]), cast = prvni ? L : P, konec = prvni ? p[0] : p[1], d = smer(m, i, konec);
    const soucet = cast.sily.reduce((a, f) => a + f.M, 0), rameno = z.bod ? soucin([m.uzly[konec][0] - z.bod[0], m.uzly[konec][1] - z.bod[1]], d) : d[0] * z.normala[0] + d[1] * z.normala[1];
    return { ok: true, rez: z.rez, cast: cast.uzly, vlevo: cast.uzly.reduce((a, q) => a + m.uzly[q][0], 0) / cast.uzly.length < T[i][0], bod: z.bod, normala: z.normala, sily: cast.sily, soucet, rameno, N: -soucet / rameno, reakce: re, stredy: z.rez.map(q => T[q]) };
  }

  /* ---------------- příčinkové čáry ---------------- */
  /** Příčinková čára osové síly prutu ({prut}) nebo svislé reakce ({uzel}): [[x, účinek svislé síly 1 dolů], …]; u mostu s lany null. */
  function cara(m, ob, co) {
    if (!ob || !ob.vliv) return null; const uz = [ob.trasa.useky[0].a, ...ob.trasa.useky.map(u => u.b)];
    return uz.map(q => { const v = ob.vliv.get(q); if (co.prut != null) return [m.uzly[q][0], v.N[co.prut]]; let y = q === co.uzel ? 1 : 0; for (const e of ob.sou.prvky) { if (e.a === co.uzel) y -= v.N[e.i] * e.s; else if (e.b === co.uzel) y += v.N[e.i] * e.s; } return [m.uzly[q][0], y]; });
  }
  const hodnota = (c, x) => { for (let i = 1; i < c.length; i++) if (x <= c[i][0] + 1e-9) { const a = c[i - 1], b = c[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return 0; };
  /** Účinek vozidla v poloze s: součet P·η přes nápravy na mostě. */
  function ucinek(m, ob, c, s) { const n = M.napravyNa(m, ob.trasa.useky, s).map(q => ({ x: q.x, P: q.P, eta: hodnota(c, q.x) })); return { napravy: n, soucet: n.reduce((a, q) => a + q.P * q.eta, 0) }; }
  /** Polohy vozidla s největším kladným a záporným účinkem. */
  function nejhorsi(m, ob, c) { let max = { s: 0, v: 0 }, min = { s: 0, v: 0 }; for (const s of M.polohy(m, ob.trasa.useky)) { const v = ucinek(m, ob, c, s).soucet; if (v > max.v + 1e-6) max = { s, v }; if (v < min.v - 1e-6) min = { s, v }; } return { max, min }; }

  return { reakce, stycnikova, prusecna, cara, hodnota, ucinek, nejhorsi };
});
