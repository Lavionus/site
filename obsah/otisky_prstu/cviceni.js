/* ============================================================
   Otisky prstů – cvičení: zadání ze seedu a vyhodnocení proti známé pravdě. Bez DOM.
   Každé zadání je dané trojicí (druh, úroveň, číslo) – totéž číslo dá vždy totéž zadání.
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(require('./jadro.js'), require('./stopa.js'), require('./poskozeni.js'));
  else koren.OTISKY_CVICENI = tovarna(koren.OTISKY, koren.OTISKY_STOPA, koren.OTISKY_POSKOZENI);
})(typeof self !== 'undefined' ? self : this, function (J, S, PO) {
  'use strict';
  const { nahoda, smisej, W, H, rozdilUhlu } = J, TYPY = Object.keys(J.TYPY);
  /* Podíl vzorů: oblouk 3,7 %, klenutý oblouk 2,9 %, levá smyčka 33,8 %, pravá 31,7 %, závity 27,9 % (Wilson, Candela, Watson, NIST).
     Rozdělení závitů na podtypy zdroj neuvádí – to je volba stránky. */
  const VYSKYT = { oblouk: 0.037, klenuty: 0.029, smycka_l: 0.338, smycka_p: 0.317, zavit: 0.179, kapsa: 0.05, dvojita: 0.05 };
  const MEZE = { shoda: 10, castecne: 7 };       // odpověď Policie ČR z 10. 3. 2023
  function vazeny(r) { let q = r(); for (const t of TYPY) { q -= VYSKYT[t]; if (q < 0) return t; } return 'smycka_l'; }

  const schranka = new Map();                    // naposledy použité předlohy (jedna má kolem 2 MB)
  function predloha(v, P) {                      // P = paměť roztečí zadání, viz jadro.js
    const k = JSON.stringify([v, P ? [...P] : []]); let F = schranka.get(k); if (!F) F = PO.predloha(v, P); else { schranka.delete(k); if (P) J.zapamatuj(v, P); } schranka.set(k, F); if (schranka.size > 7) schranka.delete(schranka.keys().next().value); return F; }

  /* ---------- podobnost dvou obrazů: kolik markantů se dá naráz přiložit na sebe ---------- */
  function podobnost(A, B, lam, volby) {
    const o = Object.assign({ tol: 1.0, uhel: 0.45, natoceni: Math.PI }, volby); let nej = { pocet: 0, dvojice: [] }; const T = o.tol * lam;
    for (const a of A) for (const b of B) {
      if (a.druh !== b.druh) continue; let d = b.uhel - a.uhel; const zkus = a.druh === 'ukonceni' || a.druh === 'vidlice' || a.druh === 'hacek' ? [d] : [d, d + Math.PI];
      for (const u of zkus) {
        const un = Math.atan2(Math.sin(u), Math.cos(u)); if (Math.abs(un) > o.natoceni) continue; const c = Math.cos(un), s = Math.sin(un), dv = [], uz = new Set();
        for (const p of A) { const x = p.x - a.x, y = p.y - a.y, X = b.x + x * c + y * s, Y = b.y - x * s + y * c; let nd = T, nq = null; for (const q of B) { if (q.druh !== p.druh || uz.has(q.id)) continue; const e = Math.hypot(q.x - X, q.y - Y); if (e >= nd) continue; let du = rozdilUhlu(q.uhel, p.uhel + un); if (p.druh !== 'ukonceni' && p.druh !== 'vidlice' && p.druh !== 'hacek') du = Math.min(du, Math.PI - du); if (p.druh !== 'bod' && du > o.uhel) continue; nd = e; nq = q; } if (nq) { uz.add(nq.id); dv.push([p.id, nq.id]); } }
        if (dv.length > nej.pocet) nej = { pocet: dv.length, dvojice: dv, natoceni: un };
      }
    }
    return nej;
  }
  const citelne = O => O.markanty.filter(m => m.citelny);

  /* ---------- zadání ---------- */
  const kontrolni = (r, k) => Object.assign({ seed: r.cele(1, 1e9), uhel: r.mezi(-5, 5), deform: r.mezi(1, 2.5), pritlak: r.mezi(-0.5, 0.6), sum: 0.3, prostredi: 'cern', dotyk: { x: W / 2 + r.mezi(-5, 5), y: 290 + r.mezi(-8, 8), rx: r.mezi(168, 182), ry: r.mezi(222, 240), u: 0 } }, k);

  /* Úroveň 4 = poškozený prst. Co se mu stalo, se losuje až tady, takže zadání úrovní 1–3 zůstávají, jak byla. */
  const skodyPrstu = (r, k) => Object.assign({ jizvy: r() < 0.7 ? 1 : 2, vrasky: r.cele(1, 3), oter: r() < 0.6 ? r.mezi(0.3, 0.8) : 0 }, k);
  const typVzoru = (r, u) => u === 3 ? vazeny(r) : u === 1 ? r.vyber(['oblouk', 'smycka_l', 'smycka_p', 'zavit']) : r.vyber(TYPY);
  /* co v zadání bude, aniž by se muselo počítat: kurz podle toho vybírá čísla */
  function nahled(druh, uroven, seed) {
    const r = nahoda(smisej(seed, druh + uroven)); if (druh === 'vzor') return { typ: typVzoru(r, uroven) }; if (druh !== 'porovnani') return {};
    return porLos(r, uroven);
  }
  function vzor(z) {
    const r = nahoda(smisej(z.seed, 'vzor' + z.uroven)), typ = z.typ || typVzoru(r, z.uroven);
    const F = predloha({ typ, seed: r.cele(1, 1e9), slozene: 4, ...(z.uroven === 4 ? { skody: skodyPrstu(r) } : {}) });
    const O = S.otisk(F, kontrolni(r, { uhel: r.mezi(-9, 9), meritko: z.meritko || 2, prostredi: z.uroven > 1 && r() < 0.3 ? 'prasek' : 'cern' }));
    return { druh: 'vzor', uroven: z.uroven, seed: z.seed, volby: z.uroven === 1 ? ['oblouk', 'smycka_l', 'smycka_p', 'zavit'] : TYPY, typ, otisk: O };
  }
  function vyhodnotVzor(u, odpoved) {
    const ok = odpoved === u.typ, skup = J.TYPY[odpoved].skupina === J.TYPY[u.typ].skupina; return { ok, cast: !ok && skup, body: ok ? 100 : skup ? 40 : 0, delt: J.TYPY[u.typ].delt };
  }

  function linie(z) {
    const r = nahoda(smisej(z.seed, 'linie' + z.uroven)), P = J.pamet();
    for (let i = 0; ; i++) {
      const F = predloha({ typ: r() < 0.5 ? 'smycka_l' : 'smycka_p', seed: r.cele(1, 1e9), slozene: 3, ...(z.uroven === 4 ? { skody: skodyPrstu(r, { setriPocitani: true }) } : {}) }, P), p = F.pocitani; if ((!p || p.pocet < 4) && i < 6) continue;
      const O = S.otisk(F, kontrolni(r, { uhel: r.mezi(-8, 8), meritko: z.meritko || 2, prostredi: z.uroven === 3 ? 'prasek' : 'cern', sum: z.uroven === 3 ? 0.6 : 0.3 }));
      return { druh: 'linie', uroven: z.uroven, seed: z.seed, typ: F.typ, otisk: O, pocet: O.pocitani.pocet, usecka: z.uroven === 1 };
    }
  }
  /* od úrovně 2 se nejdřív ukazuje jádro a delta */
  function vyhodnotLinie(u, odp) {
    const L = u.otisk.lam, P = u.otisk.pocitani, v = { spravne: u.pocet, rozdil: odp.pocet - u.pocet };
    if (!u.usecka) { v.dJ = odp.C ? Math.hypot(odp.C.x - P.C.x, odp.C.y - P.C.y) / L : 99; v.dD = odp.D ? Math.hypot(odp.D.x - P.D.x, odp.D.y - P.D.y) / L : 99; v.okJ = v.dJ <= 2.5; v.okD = v.dD <= 2.5; }
    const a = Math.abs(v.rozdil), zaPocet = a <= 1 ? 100 : a === 2 ? 60 : a === 3 ? 30 : 0; v.ok = a <= 1; v.body = u.usecka ? zaPocet : Math.round(zaPocet * 0.6 + (v.okJ ? 20 : 0) + (v.okD ? 20 : 0)); return v;
  }

  function markanty(z) {
    const r = nahoda(smisej(z.seed, 'markanty' + z.uroven)), u = z.uroven, cil = u === 1 ? [7, 12] : u === 2 ? [11, 17] : u === 3 ? [13, 20] : [9, 18], P = J.pamet(); let nej = null, F, V;
    for (let i = 0; i < 48; i++) {
      if (i % 16 === 0) F = predloha({ typ: r.vyber(['oblouk', 'oblouk', 'smycka_l', 'smycka_p']), seed: r.cele(1, 1e9), slozene: u === 4 ? 7 : 9, ...(u === 4 ? { vzacne: 5, skody: skodyPrstu(r) } : {}) }, P);
      const q = r.mezi(58, 82) + Math.min(u, 3) * 9, d = { x: W / 2 + r.mezi(-60, 60), y: 280 + r.mezi(-90, 90), rx: q, ry: q * r.mezi(1.05, 1.3), u: r.mezi(-0.5, 0.5) };
      // úloha má být vedle jádra a delty: tam se linie stáčejí tak prudce, že druh markantu bývá sporný
      if (F.jadra.concat(F.delty).some(b => Math.hypot(b.x - d.x, b.y - d.y) < q * (u === 1 ? 1.1 : 0.85))) continue;
      const vo = { seed: r.cele(1, 1e9), uhel: r.mezi(-12, 12), deform: 1.5, sum: u === 3 ? 0.55 : 0.25, sucho: u === 3 ? 0.12 : 0, pritlak: r.mezi(-0.5, 0.5), prostredi: u === 3 ? r.vyber(['prasek', 'svetly']) : 'cern', stred: true, w: 260, h: 300, dotyk: d, meritko: z.meritko || 3 };
      const O = S.otisk(F, { ...vo, jenPravda: true }), n = citelne(O), druhu = new Set(n.map(m => m.druh)).size, cena = (n.length < cil[0] ? cil[0] - n.length : n.length > cil[1] ? n.length - cil[1] : 0) + (u > 1 ? Math.max(0, 4 - druhu) * 0.8 : 0) + (u === 4 ? (n.some(m => J.VZACNE.includes(m.druh)) ? 0 : 3) + (O.vady.some(v => v.videt && v.puvod === 'jizva') ? 0 : 2) : 0);
      if (!nej || cena < nej.cena) { nej = { cena, F, V: vo }; if (cena < 0.9) break; }
    }
    if (!nej) { V = { seed: r.cele(1, 1e9), stred: true, w: 260, h: 300, meritko: z.meritko || 3, dotyk: { x: W / 2, y: 130, rx: 80, ry: 80, u: 0 } }; nej = { F, V }; }
    return { druh: 'markanty', uroven: u, seed: z.seed, jenZakladni: u === 1, otisk: S.otisk(nej.F, nej.V) };
  }
  /* značka zasáhla markant, když je do 1,2 rozteče od něj nebo od některé jeho části */
  function nejblizsi(O, x, y, jen) {
    let n = null, d = 1.2 * O.lam; for (const m of O.markanty) { if (jen && !jen(m)) continue; const e = Math.min(Math.hypot(m.x - x, m.y - y), ...m.casti.map(c => Math.hypot(c.x - x, c.y - y) + 0.01)); if (e < d) { d = e; n = m; } } return n;
  }
  /* konec linie, který vznikl až poškozením prstu; v opotřebeném místě se nedá říct, co je markant a co ne */
  function vada(O, x, y) {
    let n = null, d = 1.2 * O.lam; for (const m of O.vady || []) for (const c of m.casti.concat(m)) { const e = Math.hypot(c.x - x, c.y - y); if (e < d) { d = e; n = m; } } if (n) return n;
    for (const id of O.znicene || []) { const m = O.markanty[id]; if (Math.hypot(m.x - x, m.y - y) < 1.2 * O.lam) return { puvod: 'oter' }; }
    return (O.skody || []).some(s => s.druh === 'oter' && uvnitr(s.body, x, y)) ? { puvod: 'oter' } : null;
  }
  /* Poctivost: předloha nezná ostruhy kratší než její čtení ani mezery, které v linii udělal slabý prášek. Kdo takové místo označí, vidí v obraze skutečný
     konec nebo rozdvojení, i když to markant prstu není. Místo se proto znovu přečte přímo z obrazu (práh, ztenčení, větve aspoň půl rozteče)
     a značka se bere jako sporná, ne jako chyba. U okraje dotyku se to nedělá, konce linií tam markanty nejsou. */
  function vObraze(O, x, y) {
    const d = O.volby && O.volby.dotyk, M = O.meritko, L = O.lam * M; if (!d || !O.data || !O.data.length) return false;
    const al = (O.volby.uhel || 0) * Math.PI / 180, ax = x - O.w / M / 2, ay = y - O.h / M / 2, bx = ax * Math.cos(al) + ay * Math.sin(al) + (O.volby.stred ? 0 : W / 2 - d.x), by = -ax * Math.sin(al) + ay * Math.cos(al) + (O.volby.stred ? 0 : H / 2 - d.y), c = Math.cos(d.u || 0), s = Math.sin(d.u || 0); if (Math.hypot((bx * c + by * s) / d.rx, (-bx * s + by * c) / d.ry) > 0.85) return false;
    const R = Math.round(2.6 * L), N = 2 * R + 1, X0 = Math.round(x * M) - R, Y0 = Math.round(y * M) - R, obr = O.volby.prostredi === 'svetly' ? -1 : 1, r = Math.max(1, Math.round(0.09 * L)), g = new Float32Array(N * N); let pr = 0;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let t = 0, n = 0; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const u = X0 + i + a, v = Y0 + j + b; if (u < 0 || v < 0 || u >= O.w || v >= O.h) continue; t += O.data[v * O.w + u]; n++; } pr += g[j * N + i] = n ? obr * t / n : 255; }
    pr /= N * N; const k = new Uint8Array(N * N); for (let p = 0; p < k.length; p++) k[p] = g[p] < pr ? 1 : 0;
    // drobné díry v linii jsou póry, drobné tečky vedle linie nečistota
    const bylo = new Uint8Array(N * N); for (let p0 = 0; p0 < k.length; p0++) { if (bylo[p0]) continue; const b = k[p0], f = [p0]; bylo[p0] = 1; let kraj = false; for (let q = 0; q < f.length; q++) { const p = f[q], i = p % N, j = (p - i) / N; if (!i || !j || i === N - 1 || j === N - 1) kraj = true; for (const [a, e] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + e, t = v * N + u; if (u < 0 || v < 0 || u >= N || v >= N || bylo[t] || k[t] !== b) continue; bylo[t] = 1; f.push(t); } } if (!kraj && f.length < 0.22 * L * L) for (const p of f) k[p] = 1 - b; }
    const S8 = [-N, -N + 1, 1, N + 1, N, N - 1, -1, -N - 1], sousedi = p => S8.map(q => k[p + q]), prechody = q => q.reduce((a, v, i) => a + (!v && q[(i + 1) % 8] ? 1 : 0), 0);
    for (let zmena = true; zmena;) { zmena = false; for (const f of [0, 1]) { const pryc = []; for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const p = j * N + i; if (!k[p]) continue; const q = sousedi(p), n = q.reduce((a, b) => a + b, 0); if (n < 2 || n > 6 || prechody(q) !== 1) continue; if (f ? !(q[0] && q[2] && q[6]) && !(q[0] && q[4] && q[6]) : !(q[0] && q[2] && q[4]) && !(q[2] && q[4] && q[6])) pryc.push(p); } for (const p of pryc) { k[p] = 0; zmena = true; } } }
    const vetev = (p, odkud) => { let n = 1; const cesta = new Set([odkud, p]); for (;;) { const i = p % N, j = (p - i) / N; if (i < 2 || j < 2 || i > N - 3 || j > N - 3) return 1e9; const d = S8.map(q => p + q).filter(q => k[q] && !cesta.has(q) && !S8.some(z => q + z === odkud && cesta.size < 4)); if (!d.length) return n; if (prechody(sousedi(p)) > 2 && n > 2) return n; p = d[0]; cesta.add(p); if (++n > 3 * L) return n; } };
    for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) { const p = j * N + i; if (!k[p] || Math.hypot(i - R, j - R) > 1.2 * L) continue; const q = sousedi(p), t = prechody(q); if (t !== 1 && t < 3) continue; if (t === 1 && q.reduce((a, b) => a + b, 0) > 2) continue; const zac = []; for (let i8 = 0; i8 < 8; i8++) if (q[i8] && !q[(i8 + 7) % 8]) zac.push(p + S8[i8]); const dl = zac.map(z => vetev(z, p)); if (dl.length && dl.every(v => v >= 0.45 * L)) return true; }
    return false;
  }
  const uvnitr = (b, x, y) => { let v = false; for (let i = 0, j = b.length - 1; i < b.length; j = i++) if ((b[i].y > y) !== (b[j].y > y) && x < (b[j].x - b[i].x) * (y - b[i].y) / (b[j].y - b[i].y) + b[i].x) v = !v; return v; };
  function vyhodnotMarkanty(u, znacky) {
    const O = u.otisk, cil = citelne(O), obsaz = new Set(), v = { znacky: [], nenalezene: [], spravne: 0, spatnyDruh: 0, falesne: 0, navic: 0, sporne: 0, uJizvy: 0 };
    // nejdřív značky správného druhu u čitelných markantů, pak ostatní; uvnitř skupiny od nejbližších dvojic, ať jedna značka nezabere cizí markant
    const dv = []; znacky.forEach((z, i) => { for (const m of O.markanty) { const d = Math.min(Math.hypot(m.x - z.x, m.y - z.y), ...m.casti.map(c => Math.hypot(c.x - z.x, c.y - z.y) + 0.01)); if (d < 1.2 * O.lam) dv.push([d, i, m, (z.druh === m.druh || (u.jenZakladni && m.casti.some(c => c.druh === z.druh)) ? 0 : 1) + (m.citelny ? 0 : 1)]); } });
    dv.sort((a, b) => a[3] - b[3] || a[0] - b[0]); const kam = new Map(); for (const [, i, m] of dv) if (!kam.has(i) && !obsaz.has(m.id)) { kam.set(i, m); obsaz.add(m.id); }
    znacky.forEach((z, i) => {
      let m = kam.get(i), stav; if (!m) { m = nejblizsi(O, z.x, z.y); stav = m ? 'navic' : 'falesna'; const k = m ? null : vada(O, z.x, z.y); if (k) stav = k.puvod && k.puvod !== 'oter' && k.d < 2 ? 'vada' : 'sporna'; else if (!m && vObraze(O, z.x, z.y)) stav = 'sporna'; }
      else { const cast = m.casti.filter(c => c.druh === z.druh).length > 0; stav = z.druh === m.druh ? 'ok' : (u.jenZakladni && cast) || (!u.jenZakladni && cast && m.casti.length > 1) ? (u.jenZakladni ? 'ok' : 'cast') : 'druh'; if (!m.citelny && stav !== 'ok') stav = 'sporna'; }
      v.znacky.push({ ...z, stav, id: m ? m.id : null, spravny: m ? m.druh : null });
      if (stav === 'ok') v.spravne++; else if (stav === 'cast' || stav === 'druh') v.spatnyDruh++; else if (stav === 'falesna') v.falesne++; else if (stav === 'navic') v.navic++; else if (stav === 'vada') v.uJizvy++; else v.sporne++;
    });
    v.nenalezene = cil.filter(m => !obsaz.has(m.id)); v.celkem = cil.length;
    const nalez = v.znacky.filter(z => z.id !== null && z.stav !== 'navic' && z.stav !== 'sporna' && O.markanty.find(m => m.id === z.id).citelny).reduce((a, z) => a + (z.stav === 'ok' ? 1 : 0.5), 0);
    v.body = Math.max(0, Math.round(100 * (nalez - 0.5 * (v.falesne + v.uJizvy)) / Math.max(1, cil.length))); return v;
  }

  /* ---------- porovnání stopy s kontrolními otisky ----------
     Zadání je rozdělené na kroky, které mohou běžet ve víc workerech: základ (prst, místo stopy), obraz stopy a pokusy o kandidáty.
     Náhoda i paměť roztečí se předávají jako hodnoty, takže souběh dá na bajt totéž co postupný výpočet. */
  function porLos(r, u) {
    const typ = u === 1 ? r.vyber(['smycka_l', 'smycka_p', 'zavit', 'dvojita']) : vazeny(r);
    // kolik markantů má stopa dát: daleko od hranic 7 a 10, ať výsledek nezávisí na jednom sporném bodu
    const q = r(), pasmo = u === 1 ? [16, 28] : u === 2 ? (q < 0.75 ? [13, 21] : [7, 8]) : u === 3 ? (q < 0.45 ? [12, 17] : q < 0.75 ? [7, 8] : [3, 5]) : q < 0.75 ? [12, 19] : [7, 8]; return { typ, pasmo, mate: r() < 0.64 };
  }
  function porZaklad(z) {
    const r = nahoda(smisej(z.seed, 'porovnani' + z.uroven)), u = z.uroven, { typ, pasmo, mate } = porLos(r, u), M = z.meritko || 2, P = J.pamet();
    // úroveň 4: stopu zanechal poškozený prst; kontrolní otisky jsou buď všechny z doby po zranění, nebo všechny starší, ať jizva sama neprozradí, kdo to byl
    const zdravy = { typ, seed: r.cele(1, 1e9), slozene: 6 }, starsi = u === 4 && r() < 0.45, v = u === 4 ? { ...zdravy, skody: skodyPrstu(r) } : zdravy, vK = starsi ? zdravy : v, F = predloha(v, P), FK = starsi ? predloha(zdravy, J.pamet()) : F;
    const K0 = kontrolni(r, { meritko: M }), videt = new Set(citelne(S.otisk(FK, { ...K0, jenPravda: true })).map(m => m.id)); let nej = null; const i4 = (a, b, c, d) => [a, b, c, d][u - 1];
    for (let i = 0; i < 70; i++) {
      const s = (pasmo[0] >= 16 ? r.mezi(80, 118) : pasmo[0] >= 12 ? r.mezi(62, 100) : pasmo[0] >= 7 ? r.mezi(46, 74) : r.mezi(34, 54)), d = { x: W / 2 + r.mezi(-70, 70), y: 275 + r.mezi(-100, 90), rx: s, ry: s * r.mezi(1.05, 1.4), u: r.mezi(-0.8, 0.8) };
      if (J.obrys(d.x, d.y) > 0.35) continue;
      const vo = { seed: r.cele(1, 1e9), uhel: u === 1 ? r.mezi(-15, 15) : u === 3 ? r.mezi(-180, 180) : r.mezi(-50, 50), deform: i4(2, 4, 6, 4), pritlak: r.mezi(-0.7, 0.8), sucho: i4(0.04, 0.16, 0.26, 0.12), sum: i4(0.35, 0.6, 0.8, 0.5), smaz: i4(0, 0.18, 0.3, 0.1), skvrny: i4(0, 0.3, 0.6, 0.2), prostredi: r.vyber(['prasek', 'svetly', 'prasek']), stred: true, w: 330, h: 380, dotyk: d, meritko: M };
      const O = S.otisk(F, { ...vo, jenPravda: true }), n = citelne(O).filter(m => videt.has(m.id)).length, c = (n < pasmo[0] ? pasmo[0] - n : n > pasmo[1] ? n - pasmo[1] : 0) + (u === 4 && !O.vady.some(q => q.videt && q.puvod === 'jizva') ? 1.5 : 0);
      if (!nej || c < nej.c) { nej = { c, vo, n, cit: citelne(O) }; if (!c) break; }
    }
    const N = u === 1 ? 2 : 3, kde = mate ? r.cele(0, N - 1) : -1;
    return { uroven: u, seed: z.seed, typ, M, v, vK, K0, vo: nej.vo, cit: nej.cit, lam: F.lam, pocet: nej.n, N, kde, starsi, zacatek: { i: 0, j: 0, stav: r.stav(), pamet: [...P] } };
  }
  /* j-tý pokus o i-tého kandidáta: co se má počítat a jak bude náhoda a paměť vypadat po něm */
  function porNavrh(c, s) {
    const { i, stav, pamet } = s; if (i === c.kde) return { i, stejny: true, v: c.vK, K: c.K0, pred: [], po: { i: i + 1, j: 0, stav, pamet } };
    const r = nahoda(0), u = c.uroven, typ = c.typ, P = J.pamet(pamet); r.stav(stav);
    // těžší neshodný kandidát má schválně stejný celkový vzor (jádro i deltu na týchž místech), liší se až liniemi
    const podobny = u > 1 && (i === (c.kde + 1) % c.N || r() < 0.35), v = podobny ? { typ, seed: r.cele(1, 1e9), slozene: 6, seedPole: c.v.seed } : { typ: u === 1 && r() < 0.5 ? r.vyber(TYPY.filter(t => t !== typ)) : typ, seed: r.cele(1, 1e9), slozene: 6 };
    if (u === 4 && !c.starsi) v.skody = skodyPrstu(r); const K = kontrolni(r, { meritko: c.M }); J.zapamatuj(v, P);
    return { i, stejny: false, podobny, v, K, pred: pamet, posledni: s.j === 4, po: { i: i + 1, j: 0, stav: r.stav(), pamet: [...P] }, znovu: { i, j: s.j + 1, stav: r.stav(), pamet: [...P] } };
  }
  /* spočítá navržený pokus; k = {cit, lam, pocet}. Vrátí kandidáta, nebo null, když se náhodou podobá příliš. */
  function porPokus(k, n) {
    const F = predloha(n.v, J.pamet(n.pred)); if (n.stejny) { const O = S.otisk(F, n.K); return { stejny: true, otisk: O, podobnost: podobnost(k.cit, citelne(O), k.lam).pocet }; }
    const p = podobnost(k.cit, citelne(S.otisk(F, { ...n.K, jenPravda: true })), k.lam).pocet; if (p > Math.max(3, Math.floor(k.pocet * 0.5)) && !n.posledni) return null;
    return { stejny: false, podobny: n.podobny, otisk: S.otisk(F, n.K), podobnost: p };
  }
  const porStopa = c => S.otisk(predloha(c.v, J.pamet()), c.vo);
  const porSloz = (c, stopa, kandidati) => ({ druh: 'porovnani', uroven: c.uroven, seed: c.seed, stopa, pocet: c.pocet, kandidati, starsi: c.starsi, trida: c.pocet >= MEZE.shoda ? 'dost' : c.pocet >= MEZE.castecne ? 'castecne' : 'malo' });
  function porovnani(z) {
    const krok = z.krok || function () { }, c = porZaklad(z); krok(1); const stopa = porStopa(c), kandidati = []; krok(2);
    for (let s = c.zacatek; s.i < c.N;) { const n = porNavrh(c, s), k = porPokus(c, n); if (k) { kandidati.push(k); krok(3 + s.i); s = n.po; } else s = n.znovu; }
    return porSloz(c, stopa, kandidati);
  }
  /* Tentýž výpočet souběžně: ukol(co, data) vrací slib, hotovo(n, z) hlásí průběh. Kandidáti se zadají naráz v naději, že hned první pokus projde;
     když některý neprojde, náhoda se od něj dál posune a další se zadají znovu. */
  async function porSoubezne(z, ukol, hotovo) {
    const c = await ukol('porZaklad', { uroven: z.uroven, seed: z.seed, meritko: z.meritko }), k = { cit: c.cit, lam: c.lam, pocet: c.pocet }, dilu = c.N + 2; let n = 1; const dal = () => hotovo && hotovo(Math.min(dilu, ++n), dilu); if (hotovo) hotovo(1, dilu);
    const stopa = ukol('porStopa', { v: c.v, vo: c.vo }, true).then(O => { dal(); return O; }), hotove = [];
    for (let s = c.zacatek; s.i < c.N;) {
      const davka = []; for (let q = s; q.i < c.N;) { const p = porNavrh(c, q); davka.push([p, ukol('porPokus', { k, n: p }, p.stejny)]); q = p.po; } davka.forEach(d => d[1].catch(() => {})); s = { i: c.N };
      for (const [p, slib] of davka) { const v = await slib; if (!v) { s = p.znovu; break; } hotove.push(v); dal(); }
    }
    return porSloz(c, await stopa, hotove);
  }
  /* dvojice: [{a:{x,y} ve stopě, b:{x,y} v otisku}] */
  function vyhodnotDvojice(u, i, dvojice) {
    const K = u.kandidati[i], pouz = new Set(); return dvojice.map(d => {
      let a = nejblizsi(u.stopa, d.a.x, d.a.y), b = nejblizsi(K.otisk, d.b.x, d.b.y), stav;
      // dva markanty těsně u sebe: dvojice platí, když obě značky dosáhnou na tentýž markant, i kdyby jedna ležela o chlup blíž k sousedovi
      if (K.stejny && a && b && (a.id !== b.id || pouz.has(a.id))) { const s = u.stopa.markanty.filter(m => !pouz.has(m.id) && nejblizsi(u.stopa, d.a.x, d.a.y, q => q === m) && nejblizsi(K.otisk, d.b.x, d.b.y, q => q.id === m.id))[0]; if (s) { a = s; b = K.otisk.markanty.find(q => q.id === s.id); } }
      if ((!a && vada(u.stopa, d.a.x, d.a.y)) || (!b && vada(K.otisk, d.b.x, d.b.y))) stav = 'vada'; else if (!a || !b) stav = !a && !b ? 'nic' : !a ? 'nicStopa' : 'nicOtisk'; else if (!K.stejny) stav = a.druh === b.druh ? 'nahoda' : 'ruzny'; else if (a.id !== b.id) stav = 'jiny'; else if (pouz.has(a.id)) stav = 'znovu'; else { stav = 'ok'; pouz.add(a.id); }
      return { stav, a: a && a.druh, b: b && b.druh, ida: a ? a.id : null };
    });
  }
  /* závěr: 'shoda' | 'vylouceni' | 'nepr'. Co je správně, plyne z pravdy a z množství čitelných markantů. */
  function spravnyZaver(u, i) { const K = u.kandidati[i]; if (K.stejny) return u.pocet >= MEZE.shoda ? 'shoda' : 'nepr'; return u.pocet >= MEZE.castecne ? 'vylouceni' : 'nepr'; }
  function vyhodnotZaver(u, i, zaver, dvojice) {
    const K = u.kandidati[i], sp = spravnyZaver(u, i), dv = vyhodnotDvojice(u, i, dvojice || []), ok = dv.filter(d => d.stav === 'ok').length, v = { spravne: sp, zaver, dvojice: dv, ok, stejny: K.stejny };
    if (zaver === sp) v.stav = zaver === 'shoda' && ok < MEZE.shoda ? 'nepodlozeno' : 'ok';
    else if (zaver === 'shoda') v.stav = K.stejny ? 'predcasna' : 'falesna';        // falešná identifikace = nejhorší omyl
    else if (zaver === 'vylouceni') v.stav = K.stejny ? 'falesneVylouceni' : 'predcasneVylouceni';
    else v.stav = 'prilisOpatrne';
    v.body = { ok: 100, nepodlozeno: 60, prilisOpatrne: 40, predcasna: 20, predcasneVylouceni: 60, falesneVylouceni: 0, falesna: 0 }[v.stav]; return v;
  }
  /* ukázka jednoho druhu markantu: malý výřez z umělého otisku, kde takový markant opravdu je */
  function ukazka(druh, cislo) {
    const P = J.pamet();
    for (let i = 0; i < 12; i++) {
      const F = predloha({ typ: ['smycka_l', 'oblouk', 'zavit'][i % 3], seed: 500 + (cislo || 0) * 40 + i, slozene: 9, ...(J.VZACNE.includes(druh) ? { vzacne: 6 } : {}) }, P), m = F.markanty.filter(q => q.druh === druh && !q.sporny && J.obrys(q.x, q.y) < 0.45 && F.markanty.every(p => p === q || Math.hypot(p.x - q.x, p.y - q.y) > 26))[0];
      if (m) return S.otisk(F, { seed: 9, stred: true, w: 62, h: 62, meritko: 4, sum: 0.2, dotyk: { x: m.x, y: m.y, rx: 120, ry: 120, u: 0 } });
    }
    return null;
  }
  const zadani = { vzor, linie, markanty, porovnani };
  return { nahled, vada, vObraze, skodyPrstu, porZaklad, porNavrh, porPokus, porStopa, porSoubezne, ukazka, TYPY, VYSKYT, MEZE, vazeny, predloha, podobnost, citelne, nejblizsi, kontrolni, vzor, linie, markanty, porovnani, zadani, vyhodnotVzor, vyhodnotLinie, vyhodnotMarkanty, vyhodnotDvojice, vyhodnotZaver, spravnyZaver };
});
