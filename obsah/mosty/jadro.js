/* ============================================================
   Mostní dílna – výpočetní jádro (bez DOM, jde načíst i v node).

   Rovinná příhrada z prutových prvků (metoda konečných prvků, malé
   deformace). Jednotky uvnitř: m, N, kg, Pa; osa y míří nahoru.
   Most má dva stejné hlavní nosníky (roviny) – počítá se jeden
   s polovinou vozidla, cena a hmotnost je za oba.

   most = { nazev, krok, teren:{L,y1,hloubka,voda,xmin,xmax,ymin,ymax,pilire:[[x,y]]},
            kotvy:[[x,y,'p'|'k']], prekazky:[[x1,y1,x2,y2,popis]],
            uzly:[[x,y]], pruty:[[a,b,idProfilu]], vozidlo, dyn, gG, gQ,
            vitr (km/h), tPlus, tMinus (°C), sirka (rozteč nosníků, m) – vlivy z volné dílny, 0 = nepočítají se }
   Zatěžovací stav vlivů = { t: změna teploty, v: 0 | 1 závětrný | −1 návětrný nosník }.
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna();
  else koren.MOSTY = tovarna();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const G = 9.81, ROVIN = 2, EPS = 1e-9;

  /* ---------------- materiály a profily ---------------- */
  // Dřevo C24: EN 338:2016 (ft,0,k 14,5 · fc,0,k 21 · fm,k 24 · E 11 000 · E0,05 7 400 MPa · ρ 420 kg/m³),
  //   návrhově kmod 0,70 (krátkodobé, třída provozu 3) / γM 1,3; vzpěr EN 1995-1-1 čl. 6.3.2, βc = 0,2.
  // Ocel: EN 1993-1-1, čtvercové trubky tvarované za studena (EN 10219) → křivka c, α = 0,49; γM = 1,0.
  // Lano: 6×19 s vláknitou duší 1770 MPa, F = 0,33·d²·1770; únosnost F/1,5 (EN 1993-1-11, γR = 1).
  // Teplotní roztažnost: EN 1991-1-5 tab. C.1 (ocel 12·10⁻⁶, dřevo podél vláken 5·10⁻⁶ na °C).
  const MATERIALY = {
    drevo: { nazev: 'Dřevo C24', E: 11e9, E05: 7.4e9, rho: 420, ft: 14.5e6 * 0.7 / 1.3, fc: 21e6 * 0.7 / 1.3, fm: 24e6 * 0.7 / 1.3, fck: 21e6, cena: 60, maxL: 8, druh: 'drevo', alfaT: 5e-6 },
    s235: { nazev: 'Ocel S235', E: 210e9, rho: 7850, fy: 235e6, alfa: 0.49, cena: 100, maxL: 12, druh: 'ocel', alfaT: 12e-6 },
    s355: { nazev: 'Ocel S355', E: 210e9, rho: 7850, fy: 355e6, alfa: 0.49, cena: 118, maxL: 12, druh: 'ocel', alfaT: 12e-6 },
    lano: { nazev: 'Ocelové lano', E: 100e9, rho: 7850, cena: 260, maxL: 60, druh: 'lano', alfaT: 12e-6 },
  };
  const CENA_STYCNIKU = 2500;            // Kč za jeden styčník jedné roviny (herní ceník)

  // čtvercová trubka b×t podle EN 10219-2: vnější poloměr 2t (t ≤ 6 mm), 2,5t (t ≤ 10 mm), 3t nad to
  function trubka(b, t) {
    const ro = (t <= 6 ? 2 : t <= 10 ? 2.5 : 3) * t, ri = ro - t, pi = Math.PI;
    const plocha = (a, r) => a * a - (4 - pi) * r * r;
    const moment = (a, r) => {            // plný čtverec se zaoblenými rohy
      const roh = r * r * r * r * (1 / 3 - pi / 16 - 1 / (3 * (12 - 3 * pi))), A = (1 - pi / 4) * r * r;
      const z = a / 2 - r * (10 - 3 * pi) / (12 - 3 * pi);
      return Math.pow(a, 4) / 12 - 4 * (roh + A * z * z);
    };
    const bi = b - 2 * t;
    return { A: (plocha(b, ro) - plocha(bi, ri)) * 1e-6, I: (moment(b, ro) - moment(bi, ri)) * 1e-12 };
  }
  const PROFILY = {};
  function pridejProfil(id, p) {
    const m = MATERIALY[p.mat];
    p.id = id; p.E = m.E;
    if (p.hmot == null) p.hmot = p.A * m.rho;
    if (p.cena == null) p.cena = Math.round(p.hmot * m.cena);     // Kč za metr jedné roviny
    p.maxL = p.maxL || m.maxL;
    PROFILY[id] = p;
  }
  for (const [i, a] of [['d10', 100], ['d14', 140], ['d18', 180], ['d24', 240], ['d30', 300]])
    pridejProfil(i, { mat: 'drevo', nazev: `Hranol ${a}×${a}`, zkr: `${a}`, A: a * a * 1e-6, I: Math.pow(a, 4) / 12 * 1e-12, vyska: a / 1000 });
  for (const mat of ['s235', 's355'])
    for (const [i, b, t] of [['50', 50, 4], ['80', 80, 5], ['100', 100, 5], ['120', 120, 6], ['150', 150, 8], ['200', 200, 8], ['250', 250, 10], ['300', 300, 12]])
      pridejProfil((mat === 's235' ? 'a' : 'b') + i, Object.assign({ mat, nazev: `Trubka ${b}×${b}×${t}`, zkr: `${b}×${t}`, vyska: b / 1000 }, trubka(b, t)));
  for (const [i, d] of [['16', 16], ['26', 26], ['40', 40]])
    pridejProfil('l' + i, { mat: 'lano', nazev: `Lano ⌀${d}`, zkr: `⌀${d}`, A: 0.455 * Math.PI * d * d / 4 * 1e-6, I: 0, vyska: d / 1000, hmot: 0.00359 * d * d, Fmin: 0.33 * d * d * 1770, lano: true });
  // Mostovka = podélník jedné roviny + podlaha; vozidlo ji mezi styčníky ohýbá jako prostý nosník.
  pridejProfil('m1', { mat: 'drevo', nazev: 'Lehká mostovka', zkr: 'lehká', popis: 'trám 200×300 C24 a prkna', deck: true, A: 0.06, I: 0.2 * 0.027 / 12, W: 0.2 * 0.09 / 6, vyska: 0.3, hmot: 50, cena: 1200, maxL: 5 });
  pridejProfil('m2', { mat: 's235', nazev: 'Silniční mostovka', zkr: 'silniční', popis: 'IPE 300 S235 a vozovka', deck: true, A: 53.8e-4, I: 8356e-8, W: 557.1e-6, vyska: 0.3, hmot: 200, cena: 3600, maxL: 6 });
  pridejProfil('m3', { mat: 's235', nazev: 'Těžká mostovka', zkr: 'těžká', popis: 'HEB 300 S235 a kolejový rošt', deck: true, A: 149.1e-4, I: 25170e-8, W: 1678e-6, vyska: 0.36, hmot: 420, cena: 8500, maxL: 8 });

  /* ---------------- vozidla: nápravy [vzdálenost od první m, hmotnost t] ---------------- */
  // Rozvory a rozdělení hmotnosti jsou typické, zaokrouhlené; celkové hmotnosti a nápravy odpovídají mezím
  // vyhl. 209/2018 Sb. § 5 (2 nápravy 18 t, 3 nápravy 26 t, 4 nápravy 32 t, hnací náprava 11,5 t), vlak 20 t na nápravu (D4 připouští 22,5 t).
  const VOZIDLA = {
    pruvod: { nazev: 'Průvod 24 lidí', casti: [[0], [1], [2], [3], [4], [5]], napravy: Array.from({ length: 6 }, (_, i) => [i, 0.32]), delka: 5.6, predek: 0.3, v: 1.4 },
    osobni: { nazev: 'Osobní auto', napravy: [[0, 0.95], [2.7, 0.85]], delka: 4.4, predek: 0.8, v: 6 },
    dodavka: { nazev: 'Dodávka', napravy: [[0, 1.5], [3.6, 2]], delka: 5.9, predek: 0.95, v: 6 },
    traktor: { nazev: 'Traktor s vlekem', casti: [[0, 1], [2]], napravy: [[0, 1.8], [2.5, 3.2], [7, 5]], delka: 9.4, predek: 0.7, v: 4 },
    autobus: { nazev: 'Autobus', napravy: [[0, 6.5], [5.9, 11.5]], delka: 12, predek: 2.7, v: 6 },
    nakladak: { nazev: 'Nákladní auto', napravy: [[0, 7], [3.9, 9.5], [5.25, 9.5]], delka: 8.6, predek: 1.4, v: 5 },
    jerab: { nazev: 'Autojeřáb', napravy: [[0, 8], [1.7, 8], [4.2, 8], [5.85, 8]], delka: 10.4, predek: 1.9, v: 4 },
    kamion: { nazev: 'Kamion s návěsem', casti: [[0, 1], [2, 3, 4]], napravy: [[0, 6.5], [3.8, 11.5], [9.4, 7.3], [10.7, 7.3], [12, 7.4]], delka: 16.4, predek: 1.4, v: 6 },
    lokomotiva: { nazev: 'Lokomotiva', napravy: [[0, 20], [3.2, 20], [8.3, 20], [11.5, 20]], delka: 16.6, predek: 2.55, v: 6, vlak: true },
    vlak: { nazev: 'Nákladní vlak', casti: [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11]], napravy: [[0, 20], [3.2, 20], [8.3, 20], [11.5, 20], [17, 20], [18.8, 20], [26, 20], [27.8, 20], [33.3, 20], [35.1, 20], [42.3, 20], [44.1, 20]], delka: 49.2, predek: 2.55, v: 8, vlak: true },
  };
  for (const v of Object.values(VOZIDLA)) { v.casti = v.casti || [v.napravy.map((_, i) => i)]; v.hmotnost = v.napravy.reduce((s, n) => s + n[1], 0); v.rozvor = v.napravy[v.napravy.length - 1][0]; }

  /* ---------------- únosnost prutu ---------------- */
  function unosnost(pid, L) {
    const p = PROFILY[pid], m = MATERIALY[p.mat];
    if (p.lano) return { tah: p.Fmin / 1.5, tlak: 0, prosty: 0, chi: 0, lambda: Infinity, ohyb: 0, lamRel: Infinity };
    const i = Math.sqrt(p.I / p.A), lambda = L / i;
    if (m.druh === 'drevo') {
      const lr = lambda / Math.PI * Math.sqrt(m.fck / m.E05), k = 0.5 * (1 + 0.2 * (lr - 0.3) + lr * lr);
      const kc = lr <= 0.3 ? 1 : Math.min(1, 1 / (k + Math.sqrt(Math.max(0, k * k - lr * lr))));
      return { tah: p.A * m.ft, prosty: p.A * m.fc, tlak: kc * p.A * m.fc, chi: kc, lambda, lamRel: lr, ohyb: (p.W || 0) * m.fm };
    }
    const lr = lambda / (Math.PI * Math.sqrt(m.E / m.fy)), alfa = p.deck ? 0.34 : m.alfa;
    const f = 0.5 * (1 + alfa * (lr - 0.2) + lr * lr), chi = lr <= 0.2 ? 1 : Math.min(1, 1 / (f + Math.sqrt(Math.max(0, f * f - lr * lr))));
    return { tah: p.A * m.fy, prosty: p.A * m.fy, tlak: chi * p.A * m.fy, chi, lambda, lamRel: lr, ohyb: (p.W || 0) * m.fy };
  }
  /** Využití průřezu: tah N/Nt, tlak |N|/Nb, u mostovky navíc + M/M_Rd (lineární součet, na straně bezpečnosti). */
  function posudek(u, N, M) {
    let v, duvod;
    if (N >= 0) { v = N / u.tah; duvod = 'tah'; }
    else if (!u.tlak) { v = N < -1 ? Infinity : 0; duvod = 'lano v tlaku'; }
    else { v = -N / u.tlak; duvod = u.chi < 0.9 ? 'vzpěr' : 'tlak'; }
    if (M && u.ohyb) { const o = M / u.ohyb; if (o > v) duvod = 'ohyb'; v += o; }
    return { v, duvod };
  }

  /* ---------------- geometrie ---------------- */
  const stejne = (a, b) => Math.abs(a - b) < 1e-6;
  const delka = (m, p) => Math.hypot(m.uzly[p[1]][0] - m.uzly[p[0]][0], m.uzly[p[1]][1] - m.uzly[p[0]][1]);
  const najdiUzel = (m, x, y) => m.uzly.findIndex(u => stejne(u[0], x) && stejne(u[1], y));
  const kotvaV = (m, x, y) => m.kotvy.find(k => stejne(k[0], x) && stejne(k[1], y)) || null;
  const najdiPrut = (m, a, b) => m.pruty.findIndex(p => (p[0] === a && p[1] === b) || (p[0] === b && p[1] === a));
  function naUsecce(p, a, b) {          // leží bod uvnitř úsečky (bez krajů)?
    const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
    if (l2 < 1e-12) return false;
    const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2;
    if (t < 1e-6 || t > 1 - 1e-6) return false;
    return Math.abs((p[0] - a[0]) * dy - (p[1] - a[1]) * dx) / Math.sqrt(l2) < 1e-6;
  }
  function vTerenu(m, x, y) {            // je bod uvnitř skály (břeh, dno, pilíř)?
    const t = m.teren, y1 = t.y1 || 0;
    if (x < -1e-6 && y < -1e-6) return true;
    if (x > t.L + 1e-6 && y < y1 - 1e-6) return true;
    if (y < -t.hloubka - 1e-6) return true;
    return (t.pilire || []).some(p => Math.abs(x - p[0]) < 0.4 && y < p[1] - 1e-6);
  }
  const vRozsahu = (m, x, y) => { const t = m.teren; return x >= t.xmin - 1e-6 && x <= t.xmax + 1e-6 && y >= t.ymin - 1e-6 && y <= t.ymax + 1e-6; };
  /** Protíná úsečka vnitřek obdélníku? (Liang–Barsky, dotyk hrany nevadí) */
  function protina(a, b, o) {
    const x1 = Math.min(o[0], o[2]) + 1e-6, x2 = Math.max(o[0], o[2]) - 1e-6, y1 = Math.min(o[1], o[3]) + 1e-6, y2 = Math.max(o[1], o[3]) - 1e-6;
    let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1];
    for (const [p, q] of [[-dx, a[0] - x1], [dx, x2 - a[0]], [-dy, a[1] - y1], [dy, y2 - a[1]]]) {
      if (Math.abs(p) < 1e-12) { if (q < 0) return false; continue; }
      const r = q / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
    }
    return t0 < t1;
  }

  /* ---------------- úpravy (mění most na místě) ---------------- */
  function uzel(m, x, y) {               // najde nebo založí; nový uzel rozdělí pruty, na kterých leží
    let i = najdiUzel(m, x, y);
    if (i >= 0) return i;
    i = m.uzly.length; m.uzly.push([x, y]);
    for (const p of m.pruty.slice()) if (naUsecce([x, y], m.uzly[p[0]], m.uzly[p[1]])) { m.pruty.push([i, p[1], p[2]]); p[1] = i; }
    return i;
  }
  /** Přidá prut; prochází-li existujícími uzly, rozdělí ho. Existující prut jen vymění profil. Vrací počet změněných prutů. */
  function pridejPrut(m, x1, y1, x2, y2, pid) {
    if (stejne(x1, x2) && stejne(y1, y2)) return 0;
    const a = uzel(m, x1, y1), b = uzel(m, x2, y2), A = m.uzly[a], B = m.uzly[b];
    const mezi = m.uzly.map((u, i) => i).filter(i => i !== a && i !== b && naUsecce(m.uzly[i], A, B))
      .sort((i, j) => Math.hypot(m.uzly[i][0] - A[0], m.uzly[i][1] - A[1]) - Math.hypot(m.uzly[j][0] - A[0], m.uzly[j][1] - A[1]));
    const rada = [a, ...mezi, b]; let n = 0;
    for (let i = 1; i < rada.length; i++) {
      const j = najdiPrut(m, rada[i - 1], rada[i]);
      if (j < 0) { m.pruty.push([rada[i - 1], rada[i], pid]); n++; } else if (m.pruty[j][2] !== pid) { m.pruty[j][2] = pid; n++; }
    }
    return n;
  }
  function uklid(m) {                    // zahodí uzly bez prutů a dvojité pruty
    const videno = new Set();
    m.pruty = m.pruty.filter(p => { if (p[0] === p[1]) return false; const k = Math.min(p[0], p[1]) + '-' + Math.max(p[0], p[1]); if (videno.has(k)) return false; videno.add(k); return true; });
    const pouzite = new Set(); m.pruty.forEach(p => { pouzite.add(p[0]); pouzite.add(p[1]); });
    const nove = []; const mapa = m.uzly.map((u, i) => pouzite.has(i) ? nove.push(u) - 1 : -1);
    m.uzly = nove; m.pruty.forEach(p => { p[0] = mapa[p[0]]; p[1] = mapa[p[1]]; });
    return m;
  }
  function smazPruty(m, ktere) { const s = new Set(ktere); m.pruty = m.pruty.filter((p, i) => !s.has(i)); return uklid(m); }
  function presunUzel(m, i, x, y) {       // i na místo jiného styčníku (sloučí se); pruty, které pak procházejí uzlem, se rozdělí
    if (najdiUzel(m, x, y) === i) return false;
    const stare = m.pruty.map(p => ({ me: p[0] === i || p[1] === i, a: p[0] === i ? [x, y] : m.uzly[p[0]], b: p[1] === i ? [x, y] : m.uzly[p[1]], id: p[2] }));
    m.uzly = []; m.pruty = [];
    for (const me of [false, true]) for (const p of stare) if (p.me === me) pridejPrut(m, p.a[0], p.a[1], p.b[0], p.b[1], p.id);
    uklid(m); return true;
  }
  /** Sloučí styčníky na stejném místě a rozdělí pruty, které styčníkem procházejí (po posunu břehu nebo z cizího souboru). */
  function sjednot(m) {
    const dvoje = m.uzly.some((u, i) => najdiUzel(m, u[0], u[1]) !== i), skrz = () => m.pruty.some(p => m.uzly.some(u => naUsecce(u, m.uzly[p[0]], m.uzly[p[1]])));
    uklid(m); if (!dvoje && !skrz()) return m;
    const stare = m.pruty.map(p => [m.uzly[p[0]], m.uzly[p[1]], p[2]]); m.uzly = []; m.pruty = [];
    for (const [a, b, id] of stare) pridejPrut(m, a[0], a[1], b[0], b[1], id);
    return uklid(m);
  }
  /**
   * Body, kterými mostovka vedená z a do b projde: stejně dlouhá pole na mřížce, a když to nevychází (lichý počet metrů, mírné
   * stoupání), pole zaokrouhlená na mřížku. null = svislá, strmější než 25 %, nebo delší, než jde rozdělit.
   */
  function deleni(a, b, krok, maxL) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (Math.abs(dx) < 1e-6 || Math.abs(dy / dx) > 0.2501) return null;
    const mez = Math.min(maxL, Math.max(4.13, krok)), n0 = Math.max(1, Math.ceil(l / mez - 1e-6)), cele = v => Math.abs(v / krok - Math.round(v / krok)) < 1e-6, zao = v => Math.round(v * 1e9) / 1e9, bod = t => t >= 1 ? [b[0], b[1]] : [zao(a[0] + dx * t), zao(a[1] + dy * t)];
    for (let n = n0; n === n0 || l / n >= 2 - 1e-6; n++) if (cele(dx / n) && cele(dy / n)) return Array.from({ length: n + 1 }, (_, i) => bod(i / n));
    for (let n = n0; n <= n0 + 20; n++) {
      const t = Array.from({ length: n + 1 }, (_, i) => i === n ? 1 : (Math.round((a[0] + dx * i / n) / krok) * krok - a[0]) / dx); t[0] = 0;
      if (t.every((x, i) => !i || (x - t[i - 1] > 1e-6 && (x - t[i - 1]) * l <= mez + 1e-6))) return t.map(bod);
    }
    return l <= maxL + 1e-6 ? [bod(0), bod(1)] : null;
  }
  /** Zrcadlení levé poloviny doprava (podle středu rozpětí). */
  function zrcadli(m) {
    const L = m.teren.L, s = L / 2, y1 = m.teren.y1 || 0, zdroj = m.pruty.filter(p => m.uzly[p[0]][0] <= s + 1e-6 && m.uzly[p[1]][0] <= s + 1e-6).map(p => [m.uzly[p[0]], m.uzly[p[1]], p[2]]);
    const napric = m.pruty.filter(p => (m.uzly[p[0]][0] - s) * (m.uzly[p[1]][0] - s) < -1e-9 && stejne(m.uzly[p[0]][0] + m.uzly[p[1]][0], L)).map(p => [m.uzly[p[0]], m.uzly[p[1]], p[2]]);
    if (!zdroj.length || !stejne(y1, 0)) return false;
    m.uzly = []; m.pruty = [];
    for (const [a, b, p] of napric) pridejPrut(m, a[0], a[1], b[0], b[1], p);
    for (const [a, b, p] of zdroj) { pridejPrut(m, a[0], a[1], b[0], b[1], p); if (!(stejne(a[0], s) && stejne(b[0], s))) pridejPrut(m, L - a[0], a[1], L - b[0], b[1], p); }
    uklid(m); return true;
  }

  /* ---------------- vozovka ---------------- */
  /** Souvislá mostovka z levého břehu (0;0) na pravý (L;y1). useky: [{prut,a,b,x0,y0,x1,y1}] zleva doprava. */
  function trasa(m) {
    const L = m.teren.L, y1 = m.teren.y1 || 0, od = najdiUzel(m, 0, 0), kam = najdiUzel(m, L, y1);
    const chyba = d => ({ ok: false, duvod: d, useky: [] });
    const doprava = new Map();
    m.pruty.forEach((p, i) => {
      if (!PROFILY[p[2]].deck) return;
      let [a, b] = p; if (m.uzly[a][0] > m.uzly[b][0]) [a, b] = [b, a];
      if (!doprava.has(a)) doprava.set(a, []);
      doprava.get(a).push([b, i]);
    });
    if (!doprava.size) return chyba('Chybí mostovka – vozidlo nemá po čem jet.');
    if (od < 0 || !doprava.has(od)) return chyba('Mostovka nezačíná na hraně levého břehu.');
    const useky = []; let ted = od;
    while (ted !== kam) {
      const dal = doprava.get(ted);
      if (!dal) return chyba('Mostovka nedosáhne na pravý břeh.');
      if (dal.length > 1) return chyba('Mostovka se větví – z jednoho uzlu smí doprava vést jen jedna.');
      const [b, i] = dal[0], A = m.uzly[ted], B = m.uzly[b];
      if (B[0] - A[0] < 1e-6) return chyba('Mostovka nesmí být svislá.');
      if (Math.abs(B[1] - A[1]) / (B[0] - A[0]) > 0.2501) return chyba('Mostovka je příliš strmá (nejvýš 25 %).');
      useky.push({ prut: i, a: ted, b, x0: A[0], y0: A[1], x1: B[0], y1: B[1] });
      ted = b;
      if (B[0] > L + 1e-6) return chyba('Mostovka nedosáhne na pravý břeh.');
    }
    return { ok: true, useky };
  }
  const usekV = (useky, x) => useky.find(u => x >= u.x0 - 1e-9 && x <= u.x1 + 1e-9) || null;

  /* ---------------- soustava rovnic ---------------- */
  /** Sestaví a rozloží matici tuhosti. vypnute = Set prutů, které nepůsobí (povolená lana, prasklé pruty). */
  function sestav(m, vypnute) {
    const nu = m.uzly.length, pouzite = new Uint8Array(nu);
    m.pruty.forEach((p, i) => { if (!vypnute || !vypnute.has(i)) { pouzite[p[0]] = 1; pouzite[p[1]] = 1; } });
    const poradi = []; for (let i = 0; i < nu; i++) if (pouzite[i]) poradi.push(i);
    poradi.sort((a, b) => m.uzly[a][0] - m.uzly[b][0] || m.uzly[a][1] - m.uzly[b][1]);
    const dof = new Int32Array(2 * nu).fill(-1); let n = 0, vazeb = 0;
    const podpory = [];
    for (const i of poradi) {
      const k = kotvaV(m, m.uzly[i][0], m.uzly[i][1]);
      if (k) podpory.push({ uzel: i, typ: k[2] });
      if (k && k[2] === 'p') vazeb++; else dof[2 * i] = n++;
      if (k) vazeb++; else dof[2 * i + 1] = n++;
    }
    const prvky = m.pruty.map((p, i) => {
      const A = m.uzly[p[0]], B = m.uzly[p[1]], L = Math.hypot(B[0] - A[0], B[1] - A[1]), pr = PROFILY[p[2]];
      return { i, a: p[0], b: p[1], L, c: (B[0] - A[0]) / L, s: (B[1] - A[1]) / L, k: pr.E * pr.A / L, vyp: !!(vypnute && vypnute.has(i)) };
    });
    const K = new Float64Array(n * n), prvni = new Int32Array(n).map((_, i) => i);
    for (const e of prvky) {
      if (e.vyp) continue;
      const d = [dof[2 * e.a], dof[2 * e.a + 1], dof[2 * e.b], dof[2 * e.b + 1]], v = [-e.c, -e.s, e.c, e.s];
      for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) if (d[r] >= 0 && d[q] >= 0 && d[r] >= d[q]) { K[d[r] * n + d[q]] += e.k * v[r] * v[q]; if (d[q] < prvni[d[r]]) prvni[d[r]] = d[q]; }
    }
    // Choleského rozklad s obrysem (skyline); nulový pivot = pohyblivá soustava
    const puv = new Float64Array(n); for (let i = 0; i < n; i++) puv[i] = K[i * n + i];
    for (let i = 0; i < n; i++) {
      for (let j = prvni[i]; j <= i; j++) {
        let s = K[i * n + j];
        for (let k = Math.max(prvni[i], prvni[j]); k < j; k++) s -= K[i * n + k] * K[j * n + k];
        if (j < i) K[i * n + j] = s / K[j * n + j];
        else {
          if (!(s > 1e-7 * Math.max(puv[i], 1))) {      // i ploché mosty mají pivot nad 1e-4, zaokrouhlení zůstává pod 1e-9
            // tvar mechanismu: u_i = 1, předchozí dopočítat ze zpětné substituce, další nulové
            const u = new Float64Array(n); u[i] = 1;
            for (let r = i - 1; r >= 0; r--) { let t = 0; for (let q = r + 1; q <= i; q++) if (prvni[q] <= r) t += K[q * n + r] * u[q]; u[r] = -t / K[r * n + r]; }
            const tvar = m.uzly.map((_, q) => [dof[2 * q] >= 0 ? u[dof[2 * q]] : 0, dof[2 * q + 1] >= 0 ? u[dof[2 * q + 1]] : 0]);
            const max = Math.max(...tvar.map(t => Math.hypot(t[0], t[1])), 1e-12);
            return { ok: false, n, vazeb, podpory, prvky, mechanismus: tvar.map(t => [t[0] / max, t[1] / max]) };
          }
          K[i * n + i] = Math.sqrt(s);
        }
      }
    }
    function res(F) {                    // F: [Fx0,Fy0,Fx1,…] → posuny všech uzlů
      const y = new Float64Array(n);
      for (let q = 0; q < nu; q++) for (let r = 0; r < 2; r++) if (dof[2 * q + r] >= 0) y[dof[2 * q + r]] = F[2 * q + r];
      for (let i = 0; i < n; i++) { let s = y[i]; for (let k = prvni[i]; k < i; k++) s -= K[i * n + k] * y[k]; y[i] = s / K[i * n + i]; }
      for (let i = n - 1; i >= 0; i--) { y[i] /= K[i * n + i]; for (let k = prvni[i]; k < i; k++) y[k] -= K[i * n + k] * y[i]; }
      const u = new Float64Array(2 * nu);
      for (let q = 0; q < 2 * nu; q++) if (dof[q] >= 0) u[q] = y[dof[q]];
      return u;
    }
    return { ok: true, n, vazeb, podpory, prvky, res };
  }
  const protazeni = (e, u) => (u[2 * e.b] - u[2 * e.a]) * e.c + (u[2 * e.b + 1] - u[2 * e.a + 1]) * e.s;
  /** Osové síly; e0 = volné protažení prutů od teploty (nebo nic). */
  const osoveSily = (sou, u, e0) => { const N = new Float64Array(sou.prvky.length); for (const e of sou.prvky) if (!e.vyp) N[e.i] = e.k * (protazeni(e, u) - (e0 ? e0[e.i] : 0)); return N; };
  /** Volné protažení každého prutu při změně teploty o dT stupňů. */
  const tepelne = (m, dT) => dT ? Float64Array.from(m.pruty, p => MATERIALY[PROFILY[p[2]].mat].alfaT * dT * delka(m, p)) : null;
  function sTeplotou(sou, F, e0) {       // náhradní síly zahřátých prutů (jen těch, které působí)
    if (!e0) return F; const f = F.slice();
    for (const e of sou.prvky) { if (e.vyp) continue; const s = e.k * e0[e.i]; f[2 * e.a] -= s * e.c; f[2 * e.a + 1] -= s * e.s; f[2 * e.b] += s * e.c; f[2 * e.b + 1] += s * e.s; }
    return f;
  }

  /** Řešení s lany: lano v tlaku se vyřadí, protažené vyřazené se vrátí (dokud se sada mění). */
  function resitel(m, praskle) {
    const lana = m.pruty.map((p, i) => PROFILY[p[2]].lano && !(praskle && praskle.has(i)) ? i : -1).filter(i => i >= 0);
    const sklad = new Map();
    const pro = vyp => { const k = [...vyp].sort((a, b) => a - b).join(','); if (!sklad.has(k)) { if (sklad.size > 60) sklad.clear(); sklad.set(k, sestav(m, vyp)); } return sklad.get(k); };
    const zaklad = new Set(praskle || []);
    let posledni = new Set(zaklad);
    function vyres(F, e0) {
      if (!lana.length) { const s = pro(zaklad); if (!s.ok) return s; const u = s.res(sTeplotou(s, F, e0)); return { ok: true, sou: s, u, N: osoveSily(s, u, e0), volna: [] }; }
      for (const start of [posledni, zaklad]) {
        let vyp = new Set(start); const videno = new Set();
        for (let it = 0; it < 60; it++) {
          const s = pro(vyp);
          if (!s.ok) { if (start === zaklad && it === 0) return s; break; }
          const u = s.res(sTeplotou(s, F, e0)), N = osoveSily(s, u, e0); let zmena = false; const dal = new Set(vyp);
          for (const i of lana) {
            const e = s.prvky[i];
            if (!vyp.has(i)) { if (N[i] < -1e-3) { dal.add(i); zmena = true; } }
            else if (protazeni(e, u) - (e0 ? e0[i] : 0) > 1e-9) { dal.delete(i); zmena = true; }
          }
          if (!zmena) { posledni = vyp; return { ok: true, sou: s, u, N, volna: lana.filter(i => vyp.has(i)) }; }
          const k = [...dal].sort().join(',');
          if (videno.has(k)) {           // cyklus: měnit jen jedno lano naráz
            const [i] = lana.filter(j => dal.has(j) !== vyp.has(j)); vyp = new Set(vyp); if (vyp.has(i)) vyp.delete(i); else vyp.add(i);
            if (it > 50) break;
          } else { videno.add(k); vyp = dal; }
        }
      }
      // bez všech tlačených lan je soustava pohyblivá – ukázat mechanismus bez lan
      const vse = new Set([...zaklad, ...lana]); const s = pro(vse);
      return s.ok ? { ok: false, lana: true, mechanismus: null, prvky: s.prvky, podpory: s.podpory } : s;
    }
    return { vyres, linearni: !lana.length, zaklad: () => pro(zaklad) };
  }

  /* ---------------- zatížení ---------------- */
  function silyTihy(m, praskle) {
    const F = new Float64Array(2 * m.uzly.length);
    m.pruty.forEach((p, i) => { if (praskle && praskle.has(i)) return; const t = PROFILY[p[2]].hmot * delka(m, p) * G * (m.gG || 1) / 2; F[2 * p[0] + 1] -= t; F[2 * p[1] + 1] -= t; });
    return F;
  }
  /** Nápravy na mostě při poloze první nápravy s: [{x, P (N na jednu rovinu), usek}] */
  function napravyNa(m, useky, s) {
    const v = VOZIDLA[m.vozidlo], r = [];
    if (!v) return r;
    for (const [d, t] of v.napravy) { const x = s - d; if (x < -1e-9 || x > m.teren.L + 1e-9) continue; const u = usekV(useky, x); if (u) r.push({ x, P: t * 1000 * G * (m.dyn || 1) * (m.gQ || 1) / ROVIN, usek: u }); }
    return r;
  }
  function silyVozidla(m, napravy, F) {
    F = F || new Float64Array(2 * m.uzly.length);
    for (const n of napravy) { const u = n.usek, t = (n.x - u.x0) / (u.x1 - u.x0); F[2 * u.a + 1] -= n.P * (1 - t); F[2 * u.b + 1] -= n.P * t; }
    return F;
  }
  /** Největší ohybový moment v úseku mostovky (prostý nosník mezi styčníky): vozidlo + vlastní tíha. */
  function momentUseku(m, u, napravy) {
    const l = u.x1 - u.x0, sv = delka(m, m.pruty[u.prut]), w = PROFILY[m.pruty[u.prut][2]].hmot * G * (m.gG || 1) * sv / l;
    const moje = napravy.filter(n => n.usek === u);
    const M = x => { let s = w * x * (l - x) / 2; for (const n of moje) { const a = n.x - u.x0; s += x <= a ? n.P * (l - a) * x / l : n.P * a * (l - x) / l; } return s; };
    let max = M(l / 2); for (const n of moje) max = Math.max(max, M(n.x - u.x0));
    return max;
  }

  /* ---------------- vítr a teplota ---------------- */
  /** Kombinace vlivů, které se u mostu zkoušejí: bez vlivů, oteplení, ochlazení, a každá i s větrem z obou stran. */
  function stavy(m) {
    const t = [0, ...(m.tPlus > 0 ? [m.tPlus] : []), ...(m.tMinus > 0 ? [-m.tMinus] : [])], v = m.vitr > 0 ? [0, 1, -1] : [0];
    return t.flatMap(a => v.map(b => ({ t: a, v: b })));
  }
  /**
   * Vítr kolmo na most, zjednodušeně: tlak q = ½·1,25·v², součinitel síly 2,0, oba nosníky bez zákrytu, u mostovky navíc
   * pás vozidel 2 m (silnice) nebo 4 m (kolej) podle EN 1991-1-4 čl. 8.3.1. Závětrnému nosníku (v = 1) vítr na rameni
   * nad mostovkou přitíží, návětrnému odlehčí; vodorovný ohyb přenáší ztužení v rovině mostovky dvojicí sil v podélnících.
   * → { F: svislé síly do styčníků, dN: přídavné síly v mostovce, H: celá vodorovná síla na most [N], q }
   */
  function vitr(m, useky) {
    const F = new Float64Array(2 * m.uzly.length), dN = new Float64Array(m.pruty.length), b = m.sirka || 4, v = (m.vitr || 0) / 3.6, q = 0.5 * 1.25 * v * v, voz = VOZIDLA[m.vozidlo], pas = voz && voz.vlak ? 4 : 2, h = m.uzly.map(() => 0);
    if (!q || !useky.length) return { F, dN, H: 0, q };
    const cesta = x => { const u = x <= useky[0].x0 ? useky[0] : x >= useky[useky.length - 1].x1 ? useky[useky.length - 1] : usekV(useky, x), t = Math.max(0, Math.min(1, (x - u.x0) / (u.x1 - u.x0))); return u.y0 + (u.y1 - u.y0) * t; };
    const pridej = (i, sila, rameno) => { h[i] += sila; F[2 * i + 1] -= sila * rameno / b; };
    m.pruty.forEach(p => {
      const pr = PROFILY[p[2]], l = delka(m, p), w = 2 * q * (m.gQ || 1);
      if (pr.deck) { for (const i of [p[0], p[1]]) { pridej(i, w * pr.vyska * l / 2, 0); pridej(i, w * pas * l / 2, pas / 2); } }
      else for (const i of [p[0], p[1]]) pridej(i, w * pr.vyska * ROVIN * l / 2, m.uzly[i][1] - cesta(m.uzly[i][0]));
    });
    // vodorovný nosník v rovině mostovky: prostá pole mezi podporami, vyložené konce jako konzoly
    const P = m.uzly.map((u, i) => [u[0], h[i]]).filter(a => a[1]), op = [...new Set(m.uzly.filter(u => kotvaV(m, u[0], u[1])).map(u => u[0]))].sort((a, b) => a - b), H = h.reduce((a, c) => a + c, 0);
    const M = x => {
      const l = op.filter(o => o <= x + 1e-9).pop(), r = op.find(o => o >= x - 1e-9);
      if (l == null && r == null) return 0;
      if (l == null) return -P.reduce((a, c) => a + (c[0] < x ? c[1] * (x - c[0]) : 0), 0); if (r == null) return -P.reduce((a, c) => a + (c[0] > x ? c[1] * (c[0] - x) : 0), 0);
      if (r - l < 1e-9) return 0; let R = 0, s = 0; for (const [a, f] of P) if (a > l && a < r) { R += f * (r - a) / (r - l); if (a < x) s += f * (x - a); } return R * (x - l) - s;
    };
    for (const u of useky) { const a = M(u.x0), c = M(u.x1), e = M((u.x0 + u.x1) / 2), k = [a, c, e].reduce((x, y) => Math.abs(y) > Math.abs(x) ? y : x); dN[u.prut] = k / b; }
    return { F, dN, H, q };
  }
  const plus = (A, B, k) => { if (k) for (let i = 0; i < A.length; i++) A[i] += k * B[i]; return A; };

  /** Statika pro jednu polohu vozidla (s = null: jen vlastní tíha); stav = vliv teploty a větru nebo nic. */
  function statika(m, s, sdileny, stav) {
    const tr = trasa(m), r = sdileny || resitel(m), napravy = s == null || !tr.ok ? [] : napravyNa(m, tr.useky, s);
    const F = silyVozidla(m, napravy, silyTihy(m)), w = stav && stav.v && tr.ok ? vitr(m, tr.useky) : null; if (w) plus(F, w.F, stav.v);
    const v = r.vyres(F, tepelne(m, stav && stav.t)), Nr = v.N; if (w && v.ok) v.N = plus(v.N.slice(), w.dN, stav.v);
    if (!v.ok) return Object.assign({ ok: false }, v, { trasa: tr });
    const momenty = new Float64Array(m.pruty.length); if (tr.ok) for (const u of tr.useky) momenty[u.prut] = momentUseku(m, u, napravy);
    const vyuziti = m.pruty.map((p, i) => posudek(unosnost(p[2], v.sou.prvky[i].L), v.N[i], momenty[i]));
    return { ok: true, N: v.N, Nr, u: v.u, M: momenty, vyuziti, reakce: reakce(m, v.sou, Nr, F), F, napravy, trasa: tr, volna: v.volna, sou: v.sou, stav: stav || { t: 0, v: 0 }, s };
  }
  function reakce(m, sou, N, F) {
    return sou.podpory.map(p => {
      let x = -F[2 * p.uzel], y = -F[2 * p.uzel + 1];
      for (const e of sou.prvky) { if (e.vyp) continue; if (e.a === p.uzel) { x -= N[e.i] * e.c; y -= N[e.i] * e.s; } else if (e.b === p.uzel) { x += N[e.i] * e.c; y += N[e.i] * e.s; } }
      return { uzel: p.uzel, typ: p.typ, x: p.typ === 'p' ? x : 0, y };
    });
  }

  /** Polohy první nápravy, které je potřeba projít: každá náprava nad každým styčníkem a středem pole + pravidelný krok. */
  function polohy(m, useky, krok) {
    const v = VOZIDLA[m.vozidlo]; if (!v) return [0];
    const body = new Set(), konec = m.teren.L + v.rozvor, zaokr = x => Math.round(x * 1e6) / 1e6;
    for (const u of useky) for (const [d] of v.napravy) for (const x of [u.x0, (u.x0 + u.x1) / 2, u.x1]) body.add(zaokr(x + d));
    for (let x = 0; x < konec; x += krok || 0.25) body.add(zaokr(x));
    body.add(zaokr(konec));
    return [...body].filter(x => x >= -1e-9 && x <= konec + 1e-9).sort((a, b) => a - b);
  }

  /** Obálka přes celý přejezd (a všechny kombinace větru a teploty): krajní síly, využití, průhyb, první porušení. */
  function obalka(m, krok) {
    const tr = trasa(m); if (!tr.ok) return { ok: false, duvod: tr.duvod, trasa: tr };
    const LANA = 'Lana se povolí a most ztratí oporu.', r = resitel(m), n = m.pruty.length, F0 = silyTihy(m), v0 = r.vyres(F0);
    if (!v0.ok) return { ok: false, mechanismus: v0.mechanismus, duvod: v0.lana ? LANA : 'Konstrukce je pohyblivá – chybí jí pruty nebo podpory.', trasa: tr };
    const cap = m.pruty.map((p, i) => unosnost(p[2], v0.sou.prvky[i].L)), st = stavy(m), w = m.vitr > 0 ? vitr(m, tr.useky) : null;
    const o = m.pruty.map(() => ({ Nmin: Infinity, Nmax: -Infinity, sMin: 0, sMax: 0, v: 0, sV: 0, duvod: 'tah', Mmax: 0, stav: st[0] }));
    const uzlyM = [tr.useky[0].a, ...tr.useky.map(u => u.b)], deck = new Int32Array(n).fill(-1); tr.useky.forEach((u, j) => { deck[u.prut] = j; });
    // stálé zatížení v každé kombinaci vlivů (při lineárním výpočtu se k němu přičítají příčinkové čáry)
    const zakl = st.map(k => { const F = w && k.v ? plus(F0.slice(), w.F, k.v) : F0, v = k.t || k.v ? r.vyres(F, tepelne(m, k.t)) : v0; return Object.assign({ stav: k, F, e0: tepelne(m, k.t) }, v); });
    const vadny = zakl.find(z => !z.ok); if (vadny) return { ok: false, duvod: LANA, mechanismus: vadny.mechanismus, prvni: { s: null, prut: -1, v: Infinity, duvod: 'ztráta stability', stav: vadny.stav }, trasa: tr, s: null };
    let vliv = null;
    if (r.linearni) {                     // příčinkové čáry: jednotková síla v každém uzlu mostovky
      vliv = new Map(uzlyM.map(q => { const F = new Float64Array(2 * m.uzly.length); F[2 * q + 1] = -1; const v = r.vyres(F); return [q, { N: v.N, u: v.u }]; }));
    }
    let prvni = null, pruhyb = 0, pruhybS = 0, pruhybUzel = -1, pruhybStav = st[0]; const reak = v0.sou.podpory.map(p => ({ uzel: p.uzel, typ: p.typ, xMin: Infinity, xMax: -Infinity, yMin: Infinity, yMax: -Infinity, uMin: Infinity, uMax: -Infinity }));
    const prubeh = [], mom = new Float64Array(tr.useky.length);
    for (const s of [null, ...polohy(m, tr.useky, krok)]) {
      const nap = s == null ? [] : napravyNa(m, tr.useky, s), Fv = silyVozidla(m, nap); let nej = 0, kdo = -1, proc = '', kdy = st[0], d = 0;
      tr.useky.forEach((x, j) => { mom[j] = momentUseku(m, x, nap); });
      for (const z of zakl) {
        let N, u, sou = z.sou; const F = plus(z.F.slice(), Fv, 1);
        if (vliv) {
          N = z.N.slice(); u = z.u.slice();
          for (const q of uzlyM) { const P = -Fv[2 * q + 1]; if (P) { const c = vliv.get(q); plus(N, c.N, P); plus(u, c.u, P); } }
        } else {
          const v = r.vyres(F, z.e0);
          if (!v.ok) { if (!prvni) prvni = { s, prut: -1, v: Infinity, duvod: 'ztráta stability', stav: z.stav }; return { ok: false, duvod: LANA, mechanismus: v.mechanismus, prvni, trasa: tr, s }; }
          N = v.N; u = v.u; sou = v.sou;
        }
        const Nr = N; if (z.stav.v) N = plus(N.slice(), w.dN, z.stav.v);
        for (let i = 0; i < n; i++) {
          const q = o[i], M = deck[i] < 0 ? 0 : mom[deck[i]], p = posudek(cap[i], N[i], M);
          if (N[i] < q.Nmin) { q.Nmin = N[i]; q.sMin = s; } if (N[i] > q.Nmax) { q.Nmax = N[i]; q.sMax = s; }
          if (M > q.Mmax) q.Mmax = M;
          if (p.v > q.v) { q.v = p.v; q.sV = s; q.duvod = p.duvod; q.stav = z.stav; }
          if (p.v > nej) { nej = p.v; kdo = i; proc = p.duvod; kdy = z.stav; }
        }
        for (const q of uzlyM) { const x = z.u[2 * q + 1] - u[2 * q + 1]; if (x > d) d = x; if (Math.abs(x) > pruhyb) { pruhyb = Math.abs(x); pruhybS = s; pruhybUzel = q; pruhybStav = z.stav; } }
        reakce(m, sou, Nr, F).forEach((p, i) => { const q = reak[i], x = u[2 * q.uzel]; q.xMin = Math.min(q.xMin, p.x); q.xMax = Math.max(q.xMax, p.x); q.yMin = Math.min(q.yMin, p.y); q.yMax = Math.max(q.yMax, p.y); q.uMin = Math.min(q.uMin, x); q.uMax = Math.max(q.uMax, x); });
      }
      if (nej > 1 + 1e-9 && !prvni) prvni = { s, prut: kdo, v: nej, duvod: proc, stav: kdy };
      prubeh.push({ s, v: nej, w: d });
    }
    let nejPrut = 0; o.forEach((q, i) => { if (q.v > o[nejPrut].v) nejPrut = i; });
    return { ok: true, trasa: tr, pruty: o, cap, prvni, pruhyb, pruhybS, pruhybUzel, pruhybStav, reakce: reak, vyuziti: o.length ? o[nejPrut].v : 0, nejPrut, prubeh, vliv, sou: v0.sou, N0: v0.N, u0: v0.u, stavy: st, vitr: w };
  }
  /** Opravdový přejezd po snímcích (1/60 s) při všech vlivech – nezávislá zkouška výsledku obálky. */
  function prejezd(m) {
    const tr = trasa(m), v = VOZIDLA[m.vozidlo]; if (!tr.ok || !v) return { ok: false, vyuziti: Infinity, pruhyb: Infinity, snimku: 0 };
    const r = resitel(m); let max = 0, w = 0, snimku = 0;
    for (const k of stavy(m)) {
      const nul = statika(m, null, r, k); if (!nul.ok) return { ok: false, vyuziti: Infinity, pruhyb: Infinity, snimku };
      for (let s = -v.predek; s < m.teren.L + v.rozvor + 1; s += v.v / 60) {
        const q = statika(m, s, r, k); snimku++; if (!q.ok) return { ok: false, vyuziti: Infinity, pruhyb: Infinity, snimku };
        for (const x of q.vyuziti) if (x.v > max) max = x.v; for (const x of tr.useky) w = Math.max(w, Math.abs(q.u[2 * x.b + 1] - nul.u[2 * x.b + 1]));
      }
    }
    return { ok: max <= 1, vyuziti: max, pruhyb: w, snimku };
  }

  /* ---------------- vlastní kmitání ---------------- */
  /**
   * Nejnižší vlastní frekvence prázdného mostu: K·φ = ω²·M·φ, konzistentní matice hmotnosti prutů (ρAl/6·[2 1;1 2] v obou směrech),
   * podprostorová iterace s Rayleighovým–Ritzovým krokem. Lana působí tak, jak jsou napjatá vlastní tíhou.
   * → [{ f [Hz], tvar: [[ux,uy]…] (největší posun 1), svisly: podíl svislého pohybu mostovky }]
   */
  function kmitani(m, pocet) {
    const v0 = resitel(m).vyres(silyTihy(m)); if (!v0.ok) return [];
    const sou = v0.sou, nu = 2 * m.uzly.length, volne = Math.min(sou.n, nu), q = Math.min(volne, (pocet || 3) + 6), h = m.pruty.map((p, i) => sou.prvky[i].vyp ? 0 : PROFILY[p[2]].hmot * delka(m, p) / 6);
    if (!q) return [];
    const Mx = x => { const y = new Float64Array(nu); m.pruty.forEach((p, i) => { if (h[i]) for (let r = 0; r < 2; r++) { const a = x[2 * p[0] + r], b = x[2 * p[1] + r]; y[2 * p[0] + r] += h[i] * (2 * a + b); y[2 * p[1] + r] += h[i] * (a + 2 * b); } }); return y; };
    const sk = (a, b) => { let s = 0; for (let i = 0; i < nu; i++) s += a[i] * b[i]; return s; };
    let seme = 7; const nah = () => { seme = (Math.imul(seme, 1103515245) + 12345) & 0x7fffffff; return seme / 0x7fffffff - 0.5; };
    let X = Array.from({ length: q }, () => sou.res(Float64Array.from({ length: nu }, nah))), lam = [];
    for (let it = 0; it < 60; it++) {
      const MX = X.map(Mx), Y = MX.map(f => sou.res(f)), MY = Y.map(Mx), A = Y.map(y => MX.map(f => sk(y, f))), B = Y.map(y => MY.map(f => sk(y, f)));   // A = YᵀKY, B = YᵀMY
      const e = vlastni(A, B); const nove = e.map(z => z[0]), hotovo = lam.length && nove.slice(0, pocet || 3).every((l, i) => Math.abs(l - lam[i]) <= 1e-10 * l); lam = nove;
      X = e.map(z => { const x = new Float64Array(nu); z[1].forEach((c, j) => plus(x, Y[j], c)); return x; }); if (hotovo) break;
    }
    const tr = trasa(m), cesta = tr.ok ? [...new Set(tr.useky.flatMap(u => [u.a, u.b]))] : [];
    return lam.slice(0, Math.min(pocet || 3, X.length)).map((l, i) => { const x = X[i]; let max = 1e-300, sv = 0, vse = 0; for (let j = 0; j < nu; j += 2) max = Math.max(max, Math.hypot(x[j], x[j + 1])); const zn = x.reduce((a, c) => Math.abs(c) > Math.abs(a) ? c : a, 0) < 0 ? -1 : 1; for (const c of cesta) { sv += x[2 * c + 1] ** 2; vse += x[2 * c] ** 2 + x[2 * c + 1] ** 2; } return { f: Math.sqrt(l) / (2 * Math.PI), tvar: m.uzly.map((_, j) => [zn * x[2 * j] / max, zn * x[2 * j + 1] / max]), svisly: vse ? sv / vse : 0 }; });
  }
  /** Zobecněná vlastní úloha malých souměrných matic (Cholesky B, pak Jacobi); vzestupně [[λ, vektor]…]. */
  function vlastni(A, B) {
    const n = A.length, L = B.map(r => r.slice()), C = A.map(r => r.slice());
    for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = L[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-300)) : s / L[j][j]; }
    for (let c = 0; c < n; c++) for (let i = 0; i < n; i++) { let s = C[i][c]; for (let k = 0; k < i; k++) s -= L[i][k] * C[k][c]; C[i][c] = s / L[i][i]; }
    for (let r = 0; r < n; r++) for (let i = 0; i < n; i++) { let s = C[r][i]; for (let k = 0; k < i; k++) s -= L[i][k] * C[r][k]; C[r][i] = s / L[i][i]; }
    const V = C.map((_, i) => C.map((_, j) => i === j ? 1 : 0));
    for (let kolo = 0; kolo < 40; kolo++) {
      let mimo = 0; for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) mimo += C[p][q] ** 2; let dia = 0; for (let p = 0; p < n; p++) dia += C[p][p] ** 2; if (mimo <= 1e-26 * dia) break;
      for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
        if (Math.abs(C[p][q]) < 1e-300) continue; const th = (C[q][q] - C[p][p]) / (2 * C[p][q]), t = (th < 0 ? -1 : 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) { const a = C[k][p], b = C[k][q]; C[k][p] = c * a - s * b; C[k][q] = s * a + c * b; } for (let k = 0; k < n; k++) { const a = C[p][k], b = C[q][k]; C[p][k] = c * a - s * b; C[q][k] = s * a + c * b; } for (let k = 0; k < n; k++) { const a = V[k][p], b = V[k][q]; V[k][p] = c * a - s * b; V[k][q] = s * a + c * b; }
      }
    }
    return C.map((_, j) => { const y = V.map(r => r[j]); for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) y[i] -= L[k][i] * y[k]; y[i] /= L[i][i]; } return [C[j][j], y]; }).sort((a, b) => a[0] - b[0]);
  }

  /* ---------------- cena, hmotnost, kontroly ---------------- */
  function cena(m) {
    let pruty = 0, hmot = 0, ocel = 0, drevo = 0;
    for (const p of m.pruty) { const q = PROFILY[p[2]], l = delka(m, p); pruty += q.cena * l; hmot += q.hmot * l; if (MATERIALY[q.mat].druh === 'drevo') drevo += q.A * l; else ocel += q.A * 7850 * l; }
    const styc = new Set(m.pruty.flatMap(p => [p[0], p[1]])).size;
    return { celkem: Math.round((pruty + styc * CENA_STYCNIKU) * ROVIN), pruty: Math.round(pruty * ROVIN), stycniky: styc * CENA_STYCNIKU * ROVIN, hmot: hmot * ROVIN, ocel: ocel * ROVIN, drevo: drevo * ROVIN, styc };
  }
  /** Statická určitost: pruty + vazby − 2 × styčníky (záporné = určitě pohyblivá). */
  function urcitost(m) {
    const uz = [...new Set(m.pruty.flatMap(p => [p[0], p[1]]))]; let r = 0;
    for (const i of uz) { const k = kotvaV(m, m.uzly[i][0], m.uzly[i][1]); if (k) r += k[2] === 'p' ? 2 : 1; }
    return { pruty: m.pruty.length, vazby: r, stycniky: uz.length, stupen: m.pruty.length + r - 2 * uz.length };
  }
  /** Chyby, které brání zkoušce (povolene = seznam profilů úkolu nebo null). */
  function kontrola(m, povolene) {
    const ch = [], P = m.pruty;
    if (!P.length) return [{ text: 'Zatím není nic postavené.' }];
    P.forEach((p, i) => {
      const A = m.uzly[p[0]], B = m.uzly[p[1]], q = PROFILY[p[2]], l = delka(m, p);
      if (l > q.maxL + 1e-6) ch.push({ text: 'Prut je delší, než dovoluje jeho materiál.', prut: i });
      if (povolene && !povolene.includes(p[2])) ch.push({ text: 'Tento profil úkol nedovoluje.', prut: i });
      for (const o of m.prekazky || []) if (protina(A, B, o)) { ch.push({ text: 'Prut zasahuje do volného prostoru.', prut: i }); break; }
      const y1 = m.teren.y1 || 0, sk = [[-1e3, -1e3, 0, 0], [m.teren.L, -1e3, 1e3, y1], ...(m.teren.pilire || []).map(p => [p[0] - 0.4, -1e3, p[0] + 0.4, p[1]])];
      if (sk.some(o => protina(A, B, o))) ch.push({ text: 'Prut prochází skálou.', prut: i });
    });
    m.uzly.forEach((u, i) => { if (!vRozsahu(m, u[0], u[1])) ch.push({ text: 'Uzel je mimo staveniště.', uzel: i }); });
    const t = trasa(m); if (!t.ok) ch.push({ text: t.duvod, trasa: true });
    return ch;
  }

  /** Celá zkouška mostu. uloha = {rozpocet, pruhyb, povolene} nebo null. */
  function zkouska(m, uloha) {
    const chyby = kontrola(m, uloha && uloha.povolene), c = cena(m);
    if (chyby.length) return { ok: false, druh: 'stavba', chyby, cena: c };
    const o = obalka(m);
    if (!o.ok) return { ok: false, druh: 'mechanismus', duvod: o.duvod, obalka: o, cena: c, s: o.s == null ? null : o.s };
    if (o.prvni) return { ok: false, druh: 'zriceni', obalka: o, cena: c, prvni: o.prvni };
    const mez = uloha && uloha.pruhyb ? m.teren.L / uloha.pruhyb : null;
    if (mez && o.pruhyb > mez) return { ok: false, druh: 'pruhyb', obalka: o, cena: c, mez };
    if (uloha && uloha.rozpocet && c.celkem > uloha.rozpocet) return { ok: false, druh: 'rozpocet', obalka: o, cena: c };
    return { ok: true, druh: 'ok', obalka: o, cena: c, mez };
  }

  /* ---------------- styčníková metoda pro jeden uzel ---------------- */
  function stycnik(m, st, i) {
    const cleny = []; let sx = st.F[2 * i], sy = st.F[2 * i + 1];
    for (const e of st.sou.prvky) {
      if (e.a !== i && e.b !== i) continue;
      const z = e.a === i ? 1 : -1, N = e.vyp ? 0 : (st.Nr || st.N)[e.i]; cleny.push({ prut: e.i, N, c: z * e.c, s: z * e.s }); sx += N * z * e.c; sy += N * z * e.s;
    }
    const r = st.reakce.find(q => q.uzel === i) || null; if (r) { sx += r.x; sy += r.y; }
    return { cleny, F: [st.F[2 * i], st.F[2 * i + 1]], reakce: r, soucet: [sx, sy] };
  }
  /** Příčinková čára osové síly prutu: [[x, N od síly 1 N v x], …] v uzlech mostovky. */
  const pricinkova = (o, m, prut) => o.vliv ? [o.trasa.useky[0].a, ...o.trasa.useky.map(u => u.b)].map(q => [m.uzly[q][0], o.vliv.get(q).N[prut]]) : null;

  /* ---------------- návrh profilů ---------------- */
  const RADY = { drevo: ['d10', 'd14', 'd18', 'd24', 'd30'], s235: ['a50', 'a80', 'a100', 'a120', 'a150', 'a200', 'a250', 'a300'], s355: ['b50', 'b80', 'b100', 'b120', 'b150', 'b200', 'b250', 'b300'], lano: ['l16', 'l26', 'l40'], deck: ['m1', 'm2', 'm3'] };
  /** Každému prutu najde nejlevnější profil, který vyhoví (plně napjatá konstrukce, opakovaně). meritko = cílové využití. */
  function navrhni(m, volby) {
    const o = Object.assign({ cil: 0.97, mostovka: false, maximum: 40, povolene: null }, volby || {});
    const vol = id => !o.povolene || o.povolene.includes(id);
    m = JSON.parse(JSON.stringify(m)); const vysledek = { ok: false, most: m };
    const nejmensi = m.pruty.map(() => 0);
    for (let it = 0; it < o.maximum; it++) {
      const ob = obalka(m, 0.5); if (!ob.ok) { vysledek.duvod = ob.duvod; return vysledek; }
      let zmena = false;
      m.pruty.forEach((p, i) => {
        const q = PROFILY[p[2]]; if (q.deck && !o.mostovka) return;
        const k = ob.pruty[i], l = delka(m, p);
        const rada = q.deck ? RADY.deck : q.lano ? RADY.lano : o.materialy ? o.materialy.flatMap(x => RADY[x]) : RADY[q.mat];
        const kand = rada.filter(id => vol(id) && PROFILY[id].maxL >= l - 1e-6).sort((a, b) => PROFILY[a].cena - PROFILY[b].cena);
        const vyhovi = id => { const c = unosnost(id, l); return Math.max(posudek(c, k.Nmax, k.Mmax).v, posudek(c, k.Nmin, k.Mmax).v) <= o.cil; };
        let j = kand.findIndex((id, z) => z >= (it > 8 ? nejmensi[i] : 0) && vyhovi(id)); if (j < 0) j = kand.length - 1;
        if (j < 0) return;
        if (it > 6) nejmensi[i] = Math.max(nejmensi[i], j);   // proti kmitání: později už jen zesilovat
        if (kand[j] !== p[2]) { p[2] = kand[j]; zmena = true; }
      });
      if (!zmena) break;
    }
    const ob = obalka(m); vysledek.ok = ob.ok && !ob.prvni; vysledek.obalka = ob; vysledek.duvod = ob.ok ? '' : ob.duvod;
    return vysledek;
  }

  /* ---------------- vzorové mosty ---------------- */
  const SABLONY = {
    vesadlo: 'Věšadlo', vzperadlo: 'Vzpěradlo', warren: 'Warrenův nosník', warrens: 'Warrenův nosník se svislicemi', pratt: 'Prattův nosník', howe: 'Howeův nosník',
    parabola: 'Parabolický nosník (oblouk s táhlem)', oblouk: 'Oblouk pod mostovkou', zaveseny: 'Zavěšený most',
  };
  function prazdny(L, o) {
    o = o || {}; const h = o.hloubka || 8;
    return {
      nazev: o.nazev || '', krok: o.krok || 1, teren: { L, y1: o.y1 || 0, hloubka: h, voda: o.voda == null ? h - 1.5 : o.voda, xmin: o.xmin == null ? 0 : o.xmin, xmax: o.xmax == null ? L : o.xmax, ymin: o.ymin == null ? -h + 1 : o.ymin, ymax: o.ymax == null ? Math.max(8, Math.round(L / 3)) : o.ymax, pilire: o.pilire || [] },
      kotvy: o.kotvy || [[0, 0, 'p'], [L, o.y1 || 0, 'k']], prekazky: o.prekazky || [], uzly: [], pruty: [], vozidlo: o.vozidlo || 'osobni', dyn: o.dyn || 1, gG: o.gG || 1, gQ: o.gQ || 1, vitr: o.vitr || 0, tPlus: o.tPlus || 0, tMinus: o.tMinus || 0, sirka: o.sirka || 4, krajina: o.krajina || 0,
    };
  }
  /** Vyplní most vzorem. o: {typ, poli, h, poloha:'dolni'|'horni', profily:{deck,pas,diag,svis,lano}} – vrací nový most. */
  function sablona(zaklad, o) {
    const m = JSON.parse(JSON.stringify(zaklad)); m.uzly = []; m.pruty = [];
    const L = m.teren.L, krok = m.krok, n = o.poli, a = L / n, h = o.h, pr = Object.assign({ deck: 'm2', pas: 'a120', diag: 'a100', svis: 'a80', lano: 'l26' }, o.profily || {});
    const mriz = v => Math.round(v / krok) * krok, dolu = o.poloha === 'horni' ? -1 : 1;
    const P = (x1, y1, x2, y2, id) => pridejPrut(m, x1, y1, x2, y2, id), D = () => { for (let i = 0; i < n; i++) P(i * a, 0, (i + 1) * a, 0, pr.deck); };
    if (o.typ === 'vesadlo') { D(); P(0, 0, L / 2, h, pr.pas); P(L / 2, h, L, 0, pr.pas); P(L / 2, h, L / 2, 0, pr.svis); }
    else if (o.typ === 'vzperadlo') { D(); for (let i = 1; i < n; i++) { if (i * a <= L / 2 + 1e-9) P(0, -h, i * a, 0, pr.pas); if (i * a >= L / 2 - 1e-9) P(L, -h, i * a, 0, pr.pas); } }
    else if (o.typ === 'warren') { D(); for (let i = 0; i < n; i++) { const x = (i + 0.5) * a; P(i * a, 0, x, dolu * h, pr.diag); P(x, dolu * h, (i + 1) * a, 0, pr.diag); if (i) P(x - a, dolu * h, x, dolu * h, pr.pas); } }
    else if (['pratt', 'howe', 'warrens', 'parabola'].includes(o.typ)) {
      D(); const y = i => dolu * (o.typ === 'parabola' ? Math.max(krok, mriz(4 * h * i * a * (L - i * a) / (L * L))) : h);
      P(0, 0, a, y(1), pr.pas); P(L - a, y(n - 1), L, 0, pr.pas);
      for (let i = 1; i < n; i++) { P(i * a, 0, i * a, y(i), pr.svis); if (i < n - 1) P(i * a, y(i), (i + 1) * a, y(i + 1), pr.pas); }
      for (let i = 1; i < n - 1; i++) {
        const leva = i + 0.5 < n / 2 + 1e-9; let shora = o.typ === 'warrens' ? i % 2 === 1 : leva;    // diagonála od horního konce vlevo dolů
        if (o.typ === 'howe') shora = !shora; if (dolu < 0 && o.typ !== 'warrens') shora = !shora;
        if (shora) P(i * a, y(i), (i + 1) * a, 0, pr.diag); else P(i * a, 0, (i + 1) * a, y(i + 1), pr.diag);
      }
    } else if (o.typ === 'oblouk') {
      D(); const pata = o.pata || h + krok, y = i => -pata + mriz(4 * h * i * a * (L - i * a) / (L * L));
      for (let i = 0; i < n; i++) P(i * a, y(i), (i + 1) * a, y(i + 1), pr.pas);
      for (let i = 1; i < n; i++) if (y(i) < -1e-9) P(i * a, y(i), i * a, 0, pr.svis);
      for (let i = 0; i < n; i++) { const leva = i + 0.5 < n / 2 + 1e-9; if (leva) { if (y(i + 1) < -1e-9) P(i * a, 0, (i + 1) * a, y(i + 1), pr.diag); } else if (y(i) < -1e-9) P(i * a, y(i), (i + 1) * a, 0, pr.diag); }
    } else if (o.typ === 'zaveseny') {
      D(); const kot = o.kotveni || 8; P(0, 0, 0, h, pr.pas); P(L, 0, L, h, pr.pas); P(-kot, 0, 0, h, pr.lano); P(L + kot, 0, L, h, pr.lano);
      for (let i = 1; i < n; i++) { if (i * a <= L / 2 + 1e-9) P(0, h, i * a, 0, pr.lano); if (i * a >= L / 2 - 1e-9) P(L, h, i * a, 0, pr.lano); }
    } else throw new Error('Neznámý vzor ' + o.typ);
    return m;
  }

  /* ---------------- uložení ---------------- */
  const cislo = (x, v) => Number.isFinite(+x) ? +x : v;
  /** Převezme cizí data (soubor, odkaz) a vrátí bezpečný most, nebo vyhodí chybu. */
  function over(d) {
    if (!d || typeof d !== 'object' || !d.teren || !Array.isArray(d.uzly) || !Array.isArray(d.pruty)) throw new Error('Soubor neobsahuje most z Mostní dílny.');
    const mez = (x, a, b, v) => Math.min(b, Math.max(a, cislo(x, v))), t = d.teren, L = mez(t.L, 2, 120, 20), h = mez(t.hloubka, 2, 40, 8), y1 = mez(t.y1, -10, 10, 0);
    if (d.uzly.length > 300 || d.pruty.length > 900) throw new Error('Most je příliš velký.');
    const bod = u => { if (!Array.isArray(u) || !Number.isFinite(+u[0]) || !Number.isFinite(+u[1])) throw new Error('Soubor má poškozené souřadnice.'); return [mez(u[0], -60, 180, 0), mez(u[1], -40, 60, 0)]; };
    const m = prazdny(L, { hloubka: h, y1, krok: [0.5, 1, 2].includes(+d.krok) ? +d.krok : 1 });
    m.nazev = String(d.nazev || '').slice(0, 80);
    m.teren.voda = mez(t.voda, 0.5, h, h - 1.5); m.teren.xmin = mez(t.xmin, -40, 0, 0); m.teren.xmax = mez(t.xmax, L, L + 40, L); m.teren.ymin = mez(t.ymin, -h, 0, -h + 1); m.teren.ymax = mez(t.ymax, 0, 50, 8);
    m.teren.pilire = (Array.isArray(t.pilire) ? t.pilire : []).slice(0, 8).map(bod);
    m.kotvy = (Array.isArray(d.kotvy) ? d.kotvy : m.kotvy).slice(0, 40).map(k => [...bod(k), k[2] === 'k' ? 'k' : 'p']);
    m.prekazky = (Array.isArray(d.prekazky) ? d.prekazky : []).slice(0, 10).map(o => [...bod(o), ...bod([o[2], o[3]]), String(o[4] || '').slice(0, 60)]);
    m.uzly = d.uzly.map(bod);
    m.pruty = d.pruty.map(p => { if (!Array.isArray(p) || !m.uzly[p[0]] || !m.uzly[p[1]] || !Object.prototype.hasOwnProperty.call(PROFILY, p[2])) throw new Error('Soubor má poškozené pruty.'); return [p[0] | 0, p[1] | 0, p[2]]; });
    m.vozidlo = Object.prototype.hasOwnProperty.call(VOZIDLA, d.vozidlo) ? d.vozidlo : 'osobni'; m.dyn = mez(d.dyn, 1, 3, 1); m.gG = mez(d.gG, 1, 2, 1); m.gQ = mez(d.gQ, 1, 2, 1);
    m.vitr = mez(d.vitr, 0, 250, 0); m.tPlus = mez(d.tPlus, 0, 80, 0); m.tMinus = mez(d.tMinus, 0, 80, 0); m.sirka = mez(d.sirka, 2, 15, 4); m.krajina = Math.round(mez(d.krajina, 0, 3, 0));
    m.pruty = m.pruty.filter(p => delka(m, p) > 1e-6);
    return sjednot(m);
  }

  return { G, ROVIN, MATERIALY, PROFILY, RADY, VOZIDLA, SABLONY, CENA_STYCNIKU, trubka, unosnost, posudek, delka, najdiUzel, najdiPrut, kotvaV, naUsecce, vTerenu, vRozsahu, protina,
    uzel, pridejPrut, uklid, sjednot, deleni, smazPruty, presunUzel, zrcadli, trasa, usekV, sestav, resitel, silyTihy, napravyNa, silyVozidla, momentUseku, statika, polohy, obalka, stavy, vitr, prejezd, kmitani, cena, urcitost, kontrola, zkouska, stycnik, pricinkova, navrhni, prazdny, sablona, over };
});
