/* ============================================================
   Otisky prstů – poškození prstu: jizvy, vrásky a opotřebená místa. Bez DOM.
   Poškozuje se už předloha, takže ho mají všechny otisky téhož prstu na stejném místě. Po úpravě pole se linie znovu ztenčí a přečtou:
     – markant, který poškození přežil, si nechá své číslo (jen se s kůží mohl trochu posunout),
     – markant, který jizva přerušila nebo změnila, má příznak zniceny a cvičení ho nežádá,
     – každý konec linie, který vznikl až poškozením, je zapsaný ve vady i s původem.
   Pravda se tedy neodhaduje, čte se z téhož pole, ze kterého se kreslí obraz.
     jizva      proužek bez linií; linie u něj končí a obě strany jsou proti sobě posunuté
     vráska     úzká světlá rýha napříč liniemi, linie za ní pokračují v původním směru
     opotřebení místo, kde jsou hřebeny sedřené, takže se linie trhají; druh markantu se tu nedá poznat
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(require('./jadro.js'));
  else koren.OTISKY_POSKOZENI = tovarna(koren.OTISKY);
})(typeof self !== 'undefined' ? self : this, function (J) {
  'use strict';
  const { W, H, nahoda, smisej, hladkySum, kubicky, hladce } = J, PI = Math.PI;

  /* lomená čára: nejbližší bod, vzdálenost se znaménkem strany, poloha podél (0–1) a tečna */
  function kCare(b, x, y) {
    let nej = null, d2 = 1e18; const n = b.length - 1;
    for (let i = 0; i < n; i++) { const ax = b[i][0], ay = b[i][1], ux = b[i + 1][0] - ax, uy = b[i + 1][1] - ay, L = ux * ux + uy * uy; let t = ((x - ax) * ux + (y - ay) * uy) / L; t = t < 0 ? 0 : t > 1 ? 1 : t; const e = (x - ax - t * ux) ** 2 + (y - ay - t * uy) ** 2; if (e < d2) { d2 = e; nej = [i, t, ux, uy, ax, ay, L]; } }
    const [i, t, ux, uy, ax, ay, L] = nej, l = Math.sqrt(L); return { d: Math.sqrt(d2) * ((x - ax) * uy - (y - ay) * ux < 0 ? -1 : 1), s: (i + t) / n, tx: ux / l, ty: uy / l };
  }
  function cara(r, F, delka, pricne, volno) {    // mírně prohnutá čára, která linie opravdu kříží a vyhne se jádru a deltě
    let nej = null, nc = -1; const zak = F.jadra.concat(F.delty);
    for (let i = 0; i < 60; i++) {
      const x = r.mezi(110, W - 110), y = r.mezi(130, H - 150), u = r.mezi(0, PI), k = r.mezi(-0.22, 0.22), L = r.mezi(delka[0], delka[1]), b = [];
      for (let j = 0; j <= 14; j++) { const t = j / 14 - 0.5, o = k * L * (0.25 - t * t); b.push([x + Math.cos(u) * t * L - Math.sin(u) * o, y + Math.sin(u) * t * L + Math.cos(u) * o]); }
      if (b.some(q => J.obrys(q[0], q[1]) > 0.72) || b.some(q => zak.some(z => Math.hypot(z.x - q[0], z.y - q[1]) < volno * F.lam))) continue;
      if (F.mimo && b.some(q => { const e = kCare(F.mimo, q[0], q[1]); return Math.abs(e.d) < 1.6 * F.lam; })) continue;
      let c = 0; for (let j = 1; j < 15; j++) { const q = b[j], p = b[j - 1]; c += Math.abs(Math.sin(F.smer(q[0], q[1]) + Math.atan2(q[1] - p[1], q[0] - p[0]))) / 14; }
      if (c > nc) { nc = c; nej = b; } if (c > pricne) break;
    }
    return nc > 0.45 ? nej : null;
  }
  /* co se prstu stalo: volby {jizvy, vrasky, oter 0–1}; úsek mezi deltou a jádrem se vynechá, když je potřeba počítat linie */
  function navrhni(F, volby) {
    const r = nahoda(smisej(F.seed, 'poskozeni')), G = { jadra: F.jadra, delty: F.delty, smer: F.smer, lam: F.lam, mimo: volby.setriPocitani && F.pocitani ? [[F.pocitani.D.x, F.pocitani.D.y], [F.pocitani.C.x, F.pocitani.C.y]] : null }, v = [];
    for (let i = 0; i < (volby.jizvy || 0); i++) { const b = cara(r, G, [95, 210], 0.7, 4.2); const s = r.mezi(0.4, 0.62), p = r.znam() * r.mezi(0.35, 0.8); if (b) v.push({ druh: 'jizva', body: b, sirka: s * F.lam, posun: p * F.lam, seed: r.cele(1, 1e9) }); }
    for (let i = 0; i < (volby.vrasky || 0); i++) { const b = cara(r, G, [60, 170], 0.82, 2.6); const s = r.mezi(0.3, 0.4); if (b) v.push({ druh: 'vraska', body: b, sirka: s * F.lam, posun: 0, seed: r.cele(1, 1e9) }); }
    const n = volby.oter ? volby.oter > 0.5 ? 2 : 1 : 0; for (let i = 0; i < n; i++) for (let k = 0; k < 30; k++) {
      const q = { x: r.mezi(120, W - 120), y: r.mezi(150, H - 170), rx: r.mezi(24, 34) + 26 * volby.oter, ry: r.mezi(24, 34) + 26 * volby.oter, u: r.mezi(0, PI), sila: 0.55 + 0.4 * volby.oter, seed: r.cele(1, 1e9) };
      if (J.obrys(q.x, q.y) > 0.4 || F.jadra.concat(F.delty).some(z => Math.hypot(z.x - q.x, z.y - q.y) < q.rx + 3 * F.lam) || (G.mimo && Math.abs(kCare(G.mimo, q.x, q.y).d) < Math.max(q.rx, q.ry) * 1.1)) continue; v.push({ druh: 'oter', ...q }); break;
    }
    return v;
  }
  /* sedření v místě (x, y): 0 = nic; o tolik se zvedne práh, takže se linie nejdřív ztenčí a pak přetrhají */
  function oterFn(skody) {
    const O = skody.filter(s => s.druh === 'oter').map(s => ({ ...s, c: Math.cos(s.u), z: Math.sin(s.u), sum: hladkySum(nahoda(s.seed), W, H, 10) })); if (!O.length) return null;
    return (x, y) => { let m = 0; for (const s of O) { const a = x - s.x, b = y - s.y, e = Math.hypot((a * s.c + b * s.z) / s.rx, (-a * s.z + b * s.c) / s.ry); if (e > 1.2) continue; m = Math.max(m, s.sila * (1 - hladce(0.4, 1.2, e)) * (0.62 + 0.75 * s.sum(x, y))); } return m < 0 ? 0 : m; };
  }
  const zuzeni = s => hladce(0, 0.16, Math.min(s, 1 - s));     // čára se ke koncům ztrácí

  function poskod(F, skody) {
    const lam = F.lam, S = skody.filter(s => s.druh !== 'oter'); if (!S.length) return { ...F, skody, vady: [], markanty: F.markanty.map(m => ({ ...m })) };
    const g = Float32Array.from(F.pole), R = Math.ceil(5.5 * lam);
    const posun = (x, y) => { let a = 0, b = 0; for (const s of S) { if (!s.posun) continue; const e = kCare(s.body, x, y), o = Math.abs(e.d); if (o > 5 * lam) continue; const k = s.posun * (e.d < 0 ? -0.5 : 0.5) * Math.exp(-o / (2.2 * lam)) * (1 - hladce(3.6 * lam, 5 * lam, o)) * zuzeni(e.s); a += k * e.tx; b += k * e.ty; } return [a, b]; };
    const nerov = new Map(S.map(s => [s, hladkySum(nahoda(s.seed || 1), W, H, 8)])), okraj = (s, x, y) => s.sirka * Math.max(0.62, Math.min(1.5, 1 + 0.34 * nerov.get(s)(x, y)));      // okraj jizvy ani vrásky není podle pravítka
    const pas = (x, y) => { let m = 0; for (const s of S) { const e = kCare(s.body, x, y), t = zuzeni(e.s), o = Math.abs(e.d); if (o > 3 * lam || t <= 0) continue; const c = okraj(s, x, y), q = s.druh === 'jizva' ? 1 - hladce(0.55 * c * t, 1.45 * c * t + 0.6, o) : 0.92 * t * Math.exp(-((o / c) ** 2)); if (q > m) m = q; } return m; };
    // mění se jen okolí čar
    const kde = new Uint8Array(W * H); for (const s of S) for (const q of s.body) for (let y = Math.max(2, Math.round(q[1]) - R - 9); y < Math.min(H - 2, q[1] + R + 9); y++) for (let x = Math.max(2, Math.round(q[0]) - R - 9); x < Math.min(W - 2, q[0] + R + 9); x++) kde[y * W + x] = 1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (kde[y * W + x] && J.obrys(x, y) <= 1.1) { const p = posun(x, y), m = pas(x, y); let f = p[0] || p[1] ? kubicky(F.pole, W, H, x + p[0], y + p[1]) : F.pole[y * W + x]; if (m > 0.005) f -= m * (1 + Math.max(0, f)) * 1.02; g[y * W + x] = f; }
    const zbyva = J.vyjasni(g, W, H, (x, y) => J.obrys(x, y) <= 1.02, lam, 70), vz = !!F.volby.vzacne, { kostra, sit } = J.rozbor(g, W, H, lam, J.naPrstu), M = J.markanty(sit, W, lam, (x, y) => J.obrys(x, y) < 0.9, vz);
    // starý markant ↔ nový: kde by po posunutí kůže měl být
    const kam = b => { let x = b.x, y = b.y; for (let i = 0; i < 6; i++) { const p = posun(x, y); x = b.x - p[0]; y = b.y - p[1]; } return { x, y }; }, dv = []; F.markanty.forEach((m, i) => { const k = kam(m); M.forEach((q, j) => { if (q.druh !== m.druh) return; const d = Math.hypot(q.x - k.x, q.y - k.y); if (d < 0.8 * lam) dv.push([d, i, j]); }); });
    dv.sort((a, b) => a[0] - b[0]); const a = new Map(), uz = new Set(); for (const [, i, j] of dv) if (!a.has(i) && !uz.has(j)) { a.set(i, j); uz.add(j); }
    const sing = F.jadra.concat(F.delty), markanty = F.markanty.map((m, i) => a.has(i) ? { ...M[a.get(i)], id: m.id, sporny: m.sporny || sing.some(b => M[a.get(i)].casti.some(c => Math.hypot(c.x - b.x, c.y - b.y) < 1.8 * lam)) } : { ...m, ...kam(m), casti: m.casti.map(c => ({ ...c, ...kam(c) })), zniceny: true });
    const vady = M.filter((q, j) => !uz.has(j)).map(q => { const zbytek = markanty.some(m => m.zniceny && m.casti.length > 1 && m.casti.some(c => q.casti.some(e => Math.hypot(c.x - e.x, c.y - e.y) < 0.9 * lam)));      // ze složeného markantu, kterému čára vzala jednu část, zbude jiný
      let nej = zbytek ? 1e9 : 1, puvod = null, dd = 0; for (const s of S) { const d = Math.min(...q.casti.map(c => Math.abs(kCare(s.body, c.x, c.y).d))) / lam, e = d / (s.druh === 'jizva' ? 5.2 : 2.6); if (e < nej) { nej = e; puvod = s.druh; dd = d; } } return { x: q.x, y: q.y, druh: q.druh, casti: q.casti, puvod, d: dd }; });
    const pory = F.pory.map(q => ({ ...q, ...kam(q) })).filter(q => kubicky(g, W, H, q.x, q.y) > 0.3);
    return { ...F, pole: g, kostra, markanty, vady, skody, pory, nejasne: F.nejasne + zbyva };
  }
  /* předloha i s poškozením: volby.skody = {jizvy, vrasky, oter} */
  function predloha(volby, P) { const F = J.predloha(volby, P); F.volby = volby; if (!volby.skody) return F; return poskod(F, navrhni(F, volby.skody)); }
  return { predloha, navrhni, poskod, oterFn, kCare };
});
