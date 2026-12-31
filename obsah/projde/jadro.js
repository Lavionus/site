/* Projde to? – výpočet: věc (několik kvádrů) × překážka (konvexní tělesa) → cesta s největší rezervou.
   Bez DOM, běží i ve workeru a v node. Rozměry v cm, úhly ve stupních, svět: x doprava, y dopředu, z nahoru.
   Rezerva = vzdálenost věci od nejbližší zdi v nejtěsnějším místě; záporná = o kolik se překrývají. */
(function (root) {
  'use strict';
  const RAD = Math.PI / 180, INF = 3000, STROP_REZERVY = 6, OREZ = -12;

  // ---------------------------------------------------------------- věci
  /* pole: [klíč, popisek, výchozí, min, max]; s = šířka, h = hloubka, v = výška tak, jak věc normálně stojí */
  const VECI = {
    pohovka: { ikona: '🛋️', nazev: 'Pohovka', pole: [['s', 'Šířka', 220, 60, 400], ['h', 'Hloubka', 95, 40, 160], ['v', 'Výška', 85, 40, 140], ['sedak', 'Výška sedáku', 45, 15, 80], ['operadlo', 'Tloušťka opěradla', 25, 5, 60], ['podrucka', 'Výška područek', 62, 15, 120], ['nohy', 'Výška nohou', 10, 0, 30]], nohy: 'Odšroubovat nohy' },
    rohova: { ikona: '🛋️', nazev: 'Rohová pohovka', pole: [['s', 'Šířka', 250, 120, 420], ['h', 'Hloubka sedáku', 95, 50, 150], ['v', 'Výška', 85, 40, 140], ['lenoska', 'Délka lenošky', 165, 100, 320], ['sedak', 'Výška sedáku', 45, 15, 80], ['operadlo', 'Tloušťka opěradla', 25, 5, 60], ['nohy', 'Výška nohou', 10, 0, 30]], nohy: 'Odšroubovat nohy' },
    kreslo: { ikona: '💺', nazev: 'Křeslo', pole: [['s', 'Šířka', 90, 40, 160], ['h', 'Hloubka', 90, 40, 160], ['v', 'Výška', 100, 40, 150], ['sedak', 'Výška sedáku', 45, 15, 80], ['operadlo', 'Tloušťka opěradla', 22, 5, 60], ['podrucka', 'Výška područek', 62, 15, 120], ['nohy', 'Výška nohou', 10, 0, 30]], nohy: 'Odšroubovat nohy' },
    skrin: { ikona: '🚪', nazev: 'Skříň', pole: [['s', 'Šířka', 100, 20, 300], ['h', 'Hloubka', 60, 15, 120], ['v', 'Výška', 200, 40, 280]] },
    komoda: { ikona: '🗄️', nazev: 'Komoda', pole: [['s', 'Šířka', 120, 20, 260], ['h', 'Hloubka', 45, 15, 100], ['v', 'Výška', 80, 20, 160]] },
    postel: { ikona: '🛏️', nazev: 'Postel', pole: [['s', 'Šířka', 170, 70, 240], ['h', 'Délka', 210, 120, 260], ['v', 'Výška čela', 100, 20, 180], ['ram', 'Výška rámu', 40, 10, 80], ['celo', 'Tloušťka čela', 8, 2, 40]] },
    matrace: { ikona: '🛌', nazev: 'Matrace', pole: [['s', 'Šířka', 160, 60, 220], ['h', 'Délka', 200, 100, 240], ['v', 'Tloušťka', 22, 5, 50]], pozn: 'Počítá se jako tuhá deska. Pěnová matrace se dá ohnout, takže v praxi projde i o něco větší.' },
    stul: { ikona: '🪑', nazev: 'Stůl', pole: [['s', 'Délka', 160, 40, 320], ['h', 'Šířka', 90, 40, 160], ['v', 'Výška', 75, 30, 130], ['deska', 'Tloušťka desky', 8, 1, 20], ['noha', 'Tloušťka nohy', 8, 2, 25]], nohy: 'Odmontovat nohy' },
    lednice: { ikona: '🧊', nazev: 'Lednice', pole: [['s', 'Šířka', 60, 40, 120], ['h', 'Hloubka', 66, 40, 100], ['v', 'Výška', 186, 50, 220]], naklon: 45, pozn: 'Počítá se s náklonem nejvýš 45°, ať olej z kompresoru nezateče do chladicího okruhu. Rozhoduje návod výrobce.' },
    pracka: { ikona: '🌀', nazev: 'Pračka, sušička', pole: [['s', 'Šířka', 60, 35, 90], ['h', 'Hloubka', 60, 30, 90], ['v', 'Výška', 85, 60, 130]], naklon: 60, pozn: 'Před stěhováním do pračky vraťte přepravní šrouby.' },
    pianino: { ikona: '🎹', nazev: 'Pianino', pole: [['s', 'Šířka', 150, 100, 170], ['h', 'Hloubka', 60, 40, 80], ['v', 'Výška', 125, 90, 150]], naklon: 35, pozn: 'Váží přes 200 kg. Výpočet řeší jen rozměry, na schody patří stěhováci s popruhy.' },
    norma: { ikona: '📋', nazev: 'Předmět z normy', pole: [['s', 'Délka', 180, 180, 195], ['h', 'Tloušťka', 60, 60, 80], ['v', 'Výška', 180, 180, 195]], pozn: 'Podle ČSN 73 4301 (znění z roku 2004) se má předmět 180 × 60 × 180 cm dát donést do každého obytného pokoje a předmět 195 × 80 × 195 cm ke dveřím každého bytu.' },
    krabice: { ikona: '📦', nazev: 'Něco jiného', pole: [['s', 'Šířka', 120, 5, 500], ['h', 'Hloubka', 80, 1, 300], ['v', 'Výška', 100, 1, 300]] },
  };
  /* Kvádry věci v přirozené poloze [x0,x1,y0,y1,z0,z1], záda jsou vzadu (+y). bezNoh = nohy sundané. */
  function kvadry(druh, r, bezNoh) {
    const s = r.s / 2, h = r.h, v = r.v, o = [];
    if (druh === 'pohovka' || druh === 'kreslo') {
      const n = bezNoh ? r.nohy : 0, se = Math.max(5, Math.min(r.sedak, v) - n), op = Math.min(r.operadlo, h - 1), po = Math.min(r.podrucka, v) - n, a = Math.min(20, s / 2);
      o.push([-s, s, 0, h, 0, se]); if (v - n > se) o.push([-s, s, h - op, h, se, v - n]); if (po > se) o.push([-s, -s + a, 0, h - op, se, po], [s - a, s, 0, h - op, se, po]);
    } else if (druh === 'rohova') {
      const n = bezNoh ? r.nohy : 0, se = Math.max(5, Math.min(r.sedak, v) - n), op = Math.min(r.operadlo, h - 1), l = Math.max(h, r.lenoska);
      o.push([-s, s, l - h, l, 0, se]); if (l > h) o.push([s - Math.min(h, r.s), s, 0, l - h, 0, se]);
      if (v - n > se) o.push([-s, s, l - op, l, se, v - n], [s - op, s, 0, l - op, se, v - n]);
    } else if (druh === 'postel') {
      const c = Math.min(r.celo, h - 1), ra = Math.min(r.ram, v); o.push([-s, s, 0, h, 0, ra]); if (v > ra) o.push([-s, s, h - c, h, ra, v]);
    } else if (druh === 'stul') {
      const d = Math.min(r.deska, v), n = Math.min(r.noha, s, h / 2);
      if (bezNoh || v <= d) o.push([-s, s, 0, h, 0, d]);
      else { o.push([-s, s, 0, h, v - d, v]); for (const x of [-s, s - n]) for (const y of [0, h - n]) o.push([x, x + n, y, y + n, 0, v - d]); }
    } else o.push([-s, s, 0, h, 0, v]);
    return o;
  }
  /* Tuhé těleso pro výpočet: dlouhá osa = X, střed obálky v počátku. nahoru/dozadu = kam míří vršek a záda věci. */
  function teleso(druh, r, bezNoh) {
    const def = VECI[druh], k = kvadry(druh, r, bezNoh), ob = [0, 1, 2].map(i => [Math.min(...k.map(q => q[2 * i])), Math.max(...k.map(q => q[2 * i + 1]))]), roz = ob.map(q => q[1] - q[0]);
    const osa = roz[2] > roz[0] && roz[2] > roz[1] ? 2 : roz[1] > roz[0] ? 1 : 0;
    const M = osa === 0 ? [[1, 0, 0], [0, 1, 0], [0, 0, 1]] : osa === 1 ? [[0, 1, 0], [-1, 0, 0], [0, 0, 1]] : [[0, 0, 1], [0, 1, 0], [-1, 0, 0]];
    const na = v => M.map(m => m[0] * v[0] + m[1] * v[1] + m[2] * v[2]);
    const dily = k.map(q => { const c = na([0, 1, 2].map(i => (q[2 * i] + q[2 * i + 1]) / 2 - (ob[i][0] + ob[i][1]) / 2)), hh = na([0, 1, 2].map(i => (q[2 * i + 1] - q[2 * i]) / 2)).map(Math.abs); return { c, h: hh }; });
    const R = na(roz).map(Math.abs);
    return { druh, dily, roz: R, L: R[0], nahoru: na([0, 0, 1]), dozadu: na([0, 1, 0]), doprava: na([1, 0, 0]), sklon0: osa === 2 ? 90 : 0, naklon: def.naklon || 180, kvadr: k.length === 1, polomer: Math.hypot(...R) / 2, M };
  }

  // ---------------------------------------------------------------- překážky
  const ZASTAVKY = {
    dvereBok: { ikona: '🚪', nazev: 'Dveře z chodby do strany', pole: [['s', 'Šířka průchodu', 78, 40, 300], ['v', 'Výška průchodu', 197, 100, 350], ['chodba', 'Šířka chodby', 110, 50, 1000], ['t', 'Tloušťka zdi', 15, 1, 100], ['za', 'Volno za dveřmi', 350, 50, 1000], ['strop', 'Výška stropu', 260, 180, 600]] },
    dvere: { ikona: '🚪', nazev: 'Dveře na konci chodby', pole: [['s', 'Šířka průchodu', 78, 40, 300], ['v', 'Výška průchodu', 197, 100, 350], ['chodba', 'Šířka chodby', 110, 50, 1000], ['t', 'Tloušťka zdi', 15, 1, 100], ['za', 'Volno za dveřmi', 350, 50, 1000], ['strop', 'Výška stropu', 260, 180, 600]] },
    roh: { ikona: '↪️', nazev: 'Roh chodby', smer: true, pole: [['a', 'Šířka před rohem', 110, 50, 1000], ['b', 'Šířka za rohem', 110, 50, 1000], ['strop', 'Výška stropu', 260, 180, 600]] },
    schody: { ikona: '🪜', nazev: 'Schodiště', smer: true, pole: [['s', 'Šířka ramene', 110, 60, 400], ['podesta', 'Hloubka podesty', 120, 60, 500], ['stupenV', 'Výška schodu', 17, 10, 25], ['stupenH', 'Hloubka schodu', 28, 18, 45], ['strop', 'Výška nad schody', 250, 170, 500], ['mezera', 'Mezera mezi rameny', 15, 0, 200], ['zabradli', 'Výška zábradlí', 95, 0, 130]] },
    vytah: { ikona: '🛗', nazev: 'Výtah', pole: [['s', 'Šířka dveří', 80, 40, 300], ['v', 'Výška dveří', 200, 150, 350], ['kabS', 'Šířka kabiny', 110, 60, 400], ['kabH', 'Hloubka kabiny', 140, 60, 500], ['kabV', 'Výška kabiny', 215, 180, 400], ['chodba', 'Místo před výtahem', 150, 60, 1000]] },
    auto: { ikona: '🚐', nazev: 'Auto nebo dodávka', pole: [['s', 'Šířka otvoru', 100, 40, 260], ['v', 'Výška otvoru', 75, 30, 300], ['kabS', 'Šířka vevnitř', 105, 60, 260], ['kabH', 'Délka vevnitř', 180, 50, 800], ['kabV', 'Výška vevnitř', 80, 30, 300]] },
    pokoj: { ikona: '📐', nazev: 'Vztyčit v pokoji', pole: [['strop', 'Výška stropu', 260, 180, 600]] },
  };
  const OTOCKY = { 180: 'otočka o 180°', 90: 'otočka o 90°', 0: 'rovně' };

  /* konvexní těleso: n = směry stěn, e = směry hran, v = vrcholy */
  function hranol(osa, od, do_, body, druh) {   // body = mnohoúhelník proti směru v rovině kolmé na osu (x: [y,z], y: [x,z], z: [x,y])
    const slozit = (t, p) => osa === 0 ? [t, p[0], p[1]] : osa === 1 ? [p[0], t, p[1]] : [p[0], p[1], t], v = [], n = [], e = [];
    const smer = p => { const d = Math.hypot(p[0], p[1]); return [p[0] / d, p[1] / d]; }, novy = (s, u) => { if (!s.some(w => Math.abs(Math.abs(w[0] * u[0] + w[1] * u[1] + w[2] * u[2]) - 1) < 1e-6)) s.push(u); };
    for (const t of [od, do_]) for (const p of body) v.push(slozit(t, p));
    body.forEach((p, i) => { const q = body[(i + 1) % body.length], d = smer([q[0] - p[0], q[1] - p[1]]); novy(n, slozit(0, [d[1], -d[0]])); if (Math.hypot(q[0] - p[0], q[1] - p[1]) < INF) novy(e, slozit(0, d)); });
    if (do_ - od < INF) novy(n, slozit(1, [0, 0])); else { if (od > -INF || do_ < INF) novy(n, slozit(1, [0, 0])); }
    novy(e, slozit(1, [0, 0]));
    return { n, e, v, druh };
  }
  const kvadr = (x0, x1, y0, y1, z0, z1, druh) => hranol(2, z0, z1, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], druh);
  /* svislá zeď přes celou výšku: rozhodují jen vodorovné směry */
  const zed = (x0, x1, y0, y1, druh = 'zed') => { const k = kvadr(x0, x1, y0, y1, -INF, INF, druh); k.n = [[1, 0, 0], [0, 1, 0]]; k.e = [[0, 0, 1]]; k.svisla = true; k.pudorys = [x0, x1, y0, y1]; return k; };
  const rada = (od, do_, krok, navic = []) => { const o = []; for (let x = od; x <= do_ + 1e-6; x += krok) o.push(x); for (const n of navic) if (n >= od && n <= do_ && !o.some(x => Math.abs(x - n) < .4)) o.push(n); return o.sort((a, b) => a - b); };
  /* mřížka kolem středu: 0 v ní vždycky je */
  const kolem = (od, do_, krok, navic) => rada(Math.ceil(od / krok) * krok, do_, krok, navic);

  function prostredi(z, T, k = 5) {
    const L = T.L, p = Object.assign({ typ: z.typ }, z), dost = 2 * T.polomer + 50;
    for (const q of ['a', 'b', 'chodba', 'podesta']) if (p[q] > dost) p[q] = dost;   // širší místo už nic nepřidá, jen by zdrželo
    if (z.typ === 'dvereBok' || z.typ === 'dvere' || z.typ === 'vytah' || z.typ === 'auto') {
      const s = p.s / 2, t = z.typ === 'vytah' ? 12 : z.typ === 'auto' ? 4 : p.t, o = [zed(-INF, -s, 0, t), zed(s, INF, 0, t)], kab = z.typ === 'vytah' || z.typ === 'auto', W = z.typ === 'auto' ? 500 : p.chodba;
      o.push(hranol(0, -INF, INF, [[0, p.v], [t, p.v], [t, INF], [0, INF]], 'preklad'));
      const hl = kab ? p.kabH : p.za; o.push(zed(-INF, INF, t + hl, INF));
      if (kab) { const w = p.kabS / 2; o.push(zed(-INF, -w, t, INF), zed(w, INF, t, INF), hranol(0, -INF, INF, [[t, p.kabV], [INF, p.kabV], [INF, INF], [t, INF]], 'strop')); }
      const strop = kab ? null : p.strop, rovne = z.typ === 'dvere' || z.typ === 'auto', dal = t + Math.min(hl, L / 2 + 25);
      if (rovne) { if (z.typ === 'dvere') o.push(zed(-INF, -W / 2, -INF, 0), zed(W / 2, INF, -INF, 0)); } else o.push(zed(-INF, INF, -INF, -W));
      const sir = kab ? p.kabS / 2 : L / 2 + 20, xs = rovne ? kolem(-Math.min(sir, W / 2, 70), Math.min(sir, W / 2, 70), k) : kolem(-(L / 2 + 20), Math.min(L / 2 + 20, Math.max(sir, 60)), k);
      const ys = rovne ? kolem(-(L / 2 + 25), dal, k, [t / 2]) : kolem(-W, dal, k, [-W / 2, t / 2]);
      return { o, strop, xs, ys, start: rovne ? { y: ys[0] } : { x: xs[0], predY: 0 }, cil: { zaY: t }, zeme: true };
    }
    if (z.typ === 'roh') {
      const a = p.a, b = p.b, o = [zed(-INF, 0, 0, INF), zed(-INF, INF, -INF, -a), zed(b, INF, -INF, INF)], xs = kolem(-(L / 2 + 20), b, k, [b / 2]), ys = kolem(-a, L / 2 + 20, k, [-a / 2]);
      return zrcadli({ o, strop: p.strop, xs, ys, start: { x: xs[0] }, cil: { y: ys[ys.length - 1] }, zeme: true }, p.smer === 'vpravo');
    }
    if (z.typ === 'pokoj') return { o: [], strop: p.strop, xs: [0], ys: [0], start: { x: 0, lezi: true }, cil: { sklon: 90 }, zeme: true };
    // schody: nahoru po rameni (y < 0), podesta 0 ≤ y ≤ podesta, dál podle otočky
    const tan = p.stupenV / p.stupenH, alfa = Math.round(Math.atan(tan) / RAD), s = p.s, P = p.podesta, H = p.strop, ot = +p.otocka, Q = -INF, o = [], K = k * 1.2;
    const uzky = L / 2 + 26;
    // spodní rameno: x ∈ [0, s]; strop je rovnoběžný se schody
    o.push(Object.assign(hranol(0, ot === 180 ? 0 : -INF, ot === 180 ? s : INF, [[Q, Q * tan], [Q, -2 * INF], [INF, -2 * INF], [INF, 0], [0, 0]].reverse(), 'zem'), { zem: true }));
    let xs, ys, cil;
    if (ot === 180) {
      const g = p.mezera, x1 = s + g, x2 = 2 * s + g;
      o.push(Object.assign(hranol(0, s, INF, [[Q, -2 * INF], [INF, -2 * INF], [INF, 0], [Q, 0]], 'zem'), { zem: true }), Object.assign(hranol(0, x1, INF, [[Q, -2 * INF], [0, -2 * INF], [0, 0], [Q, -Q * tan]], 'zem'), { zem: true }));
      o.push(zed(-INF, 0, -INF, INF), zed(x2, INF, -INF, INF), zed(-INF, INF, P, INF));
      // zrcadlo se zábradlím nad horním ramenem; výška 0 = plná zeď
      if (p.zabradli > 0) o.push(Object.assign(hranol(0, s - 2, x1 + 2, [[Q, -2 * INF], [0, -2 * INF], [0, p.zabradli], [Q, p.zabradli - Q * tan]], 'zabradli'), { rail: true })); else o.push(zed(s - 2, x1 + 2, -INF, 0));
      o.push(hranol(0, -INF, x1 - 2, [[Q, H + Q * tan], [0, H], [0, INF], [Q, INF]], 'strop'), hranol(0, -INF, x1 - 2, [[0, H], [INF, H], [INF, INF], [0, INF]], 'strop'), hranol(0, x1 - 2, INF, [[Q, H - Q * tan], [0, H], [INF, H], [INF, 2 * INF], [Q, 2 * INF]], 'strop'));
      xs = rada(0, x2, K, [s / 2, x1 + s / 2]); ys = kolem(-uzky, P, K); cil = { y: ys[0], odX: x1 };
    } else if (ot === 90) {
      o.push(Object.assign(hranol(1, 0, INF, [[s, -2 * INF], [INF, -2 * INF], [INF, INF * tan], [s, 0]], 'zem'), { zem: true }));
      o.push(zed(-INF, 0, -INF, INF), zed(-INF, INF, P, INF));
      if (p.zabradli > 0) o.push(Object.assign(hranol(1, -INF, 0, [[s, -2 * INF], [INF, -2 * INF], [INF, p.zabradli + INF * tan], [s, p.zabradli]], 'zabradli'), { rail: true })); else o.push(zed(s, INF, -INF, 0));
      o.push(hranol(0, -INF, s, [[Q, H + Q * tan], [0, H], [0, INF], [Q, INF]], 'strop'), hranol(0, -INF, s, [[0, H], [INF, H], [INF, INF], [0, INF]], 'strop'), hranol(1, -INF, INF, [[s, H], [INF, H + INF * tan], [INF, 3 * INF], [s, 3 * INF]], 'strop'));
      xs = rada(0, s + uzky, K, [s / 2]); ys = kolem(-uzky, P, K, [P / 2]); cil = { x: xs[xs.length - 1] };
    } else {
      o.push(zed(-INF, 0, -INF, INF), zed(s, INF, -INF, INF), hranol(0, -INF, INF, [[Q, H + Q * tan], [0, H], [0, INF], [Q, INF]], 'strop'), hranol(0, -INF, INF, [[0, H], [INF, H], [INF, INF], [0, INF]], 'strop'));
      xs = rada(0, s, K, [s / 2]); ys = kolem(-uzky, uzky, K); cil = { y: ys[ys.length - 1] };
    }
    return zrcadli({ o, strop: null, xs, ys, start: { y: ys[0], doX: s, schody: alfa }, cil, zeme: false, alfa, rail: o.some(q => q.rail) }, p.smer === 'vlevo' && ot !== 0);
  }
  /* zrcadlení podle svislé roviny (otočka na druhou stranu) */
  function zrcadli(e, ano) {
    if (!ano) return e;
    const f = v => [-v[0], v[1], v[2]], ot = q => { const w = Object.assign({}, q); for (const [a, b] of [['doX', 'odX'], ['odX', 'doX']]) if (a in q) { delete w[a]; } if ('doX' in q) w.odX = -q.doX; if ('odX' in q) w.doX = -q.odX; if ('x' in q) w.x = -q.x; return w; };
    return Object.assign({}, e, { o: e.o.map(q => Object.assign({}, q, { n: q.n.map(f), e: q.e.map(f), v: q.v.map(f) }, q.pudorys ? { pudorys: [-q.pudorys[1], -q.pudorys[0], q.pudorys[2], q.pudorys[3]] } : {})), xs: e.xs.map(x => -x).reverse(), start: ot(e.start), cil: ot(e.cil), zrcadlo: true });
  }

  // ---------------------------------------------------------------- geometrie natočení
  /* R = Rz(natočení) · Ry(−náklon) · Rx(převalení); kladný náklon zvedá konec +X */
  function matice(a, p, r) {
    const ca = Math.cos(a * RAD), sa = Math.sin(a * RAD), cp = Math.cos(p * RAD), sp = Math.sin(p * RAD), cr = Math.cos(r * RAD), sr = Math.sin(r * RAD);
    return [[ca * cp, -ca * sp * sr - sa * cr, -ca * sp * cr + sa * sr], [sa * cp, -sa * sp * sr + ca * cr, -sa * sp * cr - ca * sr], [sp, cp * sr, cp * cr]];
  }
  const krat = (R, v) => [R[0][0] * v[0] + R[0][1] * v[1] + R[0][2] * v[2], R[1][0] * v[0] + R[1][1] * v[1] + R[1][2] * v[2], R[2][0] * v[0] + R[2][1] * v[1] + R[2][2] * v[2]];
  const MEZERA = 1;   // na schodech se věc nese aspoň 1 cm nad hranou

  /* Pro jedno natočení připraví nerovnosti „oddělující roviny“ (SAT): rezerva = min přes dvojice, max přes směry.
     Každý řádek: ux, uy, uz, konstanta. */
  function natoceni(T, E, a, p, r) {
    const R = matice(a, p, r), osy = [0, 1, 2].map(i => [R[0][i], R[1][i], R[2][i]]);
    const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], D = T.dily.map(d => { const c = krat(R, d.c); for (let i = 0; i < 3; i++) { const e = Math.abs(R[i][0]) * d.h[0] + Math.abs(R[i][1]) * d.h[1] + Math.abs(R[i][2]) * d.h[2]; mn[i] = Math.min(mn[i], c[i] - e); mx[i] = Math.max(mx[i], c[i] + e); } return { c, h: d.h }; });
    const zc = E.zeme ? -mn[2] : 0, lin = [], zac = [0], kdo = [], zemL = [], zemZ = [0], railL = [], railZ = [0], up = krat(R, T.nahoru);
    for (let oi = 0; oi < E.o.length; oi++) {
      const o = E.o[oi], smery = o.n.slice(); if (!o.svisla) smery.push(...osy);
      for (const e of o.e) for (const w of osy) { const c = [e[1] * w[2] - e[2] * w[1], e[2] * w[0] - e[0] * w[2], e[0] * w[1] - e[1] * w[0]], d = Math.hypot(...c); if (d > .02) smery.push([c[0] / d, c[1] / d, c[2] / d]); }
      const roz = smery.map(u => { let a0 = 1e9, a1 = -1e9; for (const v of o.v) { const t = u[0] * v[0] + u[1] * v[1] + u[2] * v[2]; if (t < a0) a0 = t; if (t > a1) a1 = t; } return [a0, a1]; });
      for (const d of D) {
        const kam = o.zem ? zemL : lin, pred = kam.length;
        smery.forEach((u, i) => {
          const c = u[0] * d.c[0] + u[1] * d.c[1] + u[2] * (d.c[2] + zc), e = Math.abs(u[0] * osy[0][0] + u[1] * osy[0][1] + u[2] * osy[0][2]) * d.h[0] + Math.abs(u[0] * osy[1][0] + u[1] * osy[1][1] + u[2] * osy[1][2]) * d.h[1] + Math.abs(u[0] * osy[2][0] + u[1] * osy[2][1] + u[2] * osy[2][2]) * d.h[2];
          if (roz[i][1] < INF / 2) kam.push(u[0], u[1], u[2], c - e - roz[i][1]); if (roz[i][0] > -INF / 2) kam.push(-u[0], -u[1], -u[2], roz[i][0] - c - e);
        });
        if (kam.length === pred) kam.push(0, 0, 0, -99);
        if (o.zem) zemZ.push(kam.length); else { zac.push(kam.length); kdo.push(oi); if (o.rail) { for (let i = pred; i < kam.length; i++) railL.push(kam[i]); railZ.push(railL.length); } }
      }
    }
    return { lin: Float64Array.from(lin), zac, kdo, zemL: Float64Array.from(zemL), zemZ, railL: Float64Array.from(railL), railZ, mn, mx, vys: E.strop == null ? 1e9 : E.strop - (mx[2] - mn[2]), zc, svisle: up[2] };
  }
  /* nejnižší výška, ve které věc leží na podlaze / schodech (nebo nad zábradlím) */
  function podepri(N, L, Z, x, y, z) {
    for (let k = 0; k < Z.length - 1; k++) {
      let nej = 1e9;
      for (let i = Z[k]; i < Z[k + 1]; i += 4) { const a = L[i] * x + L[i + 1] * y + L[i + 3] - MEZERA, b = L[i + 2]; if (b > 1e-6) { const t = -a / b; if (t < nej) nej = t; } else if (b > -1e-6 && a >= 0) { nej = z; break; } }
      if (nej > z) z = nej;
    }
    return z;
  }
  function vyska(N, E, x, y, m) { if (E.zeme) return 0; let z = podepri(N, N.zemL, N.zemZ, x, y, -1e6); if (m) z = podepri(N, N.railL, N.railZ, x, y, z); return z; }
  let kontakt = -1;
  function rezerva(N, x, y, z, mez = -1e9) {
    let c = N.vys; kontakt = -1; const L = N.lin, Z = N.zac;
    for (let k = 0; k < Z.length - 1; k++) {
      let nej = -1e9;
      for (let i = Z[k], e = Z[k + 1]; i < e; i += 4) { const t = L[i] * x + L[i + 1] * y + L[i + 2] * z + L[i + 3]; if (t > nej) { nej = t; if (nej >= c) break; } }
      if (nej < c) { c = nej; kontakt = N.kdo[k]; if (c < mez) return c; }
    }
    return c;
  }

  // ---------------------------------------------------------------- hledání cesty
  function nahoda(s) { let a = s >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function cil(E, N, x, y, p) {
    const c = E.cil; if (c.sklon != null) return Math.abs(p) === c.sklon;
    if (c.zaY != null) return y + N.mn[1] >= c.zaY - 1e-6;
    if (c.y != null && Math.abs(y - c.y) > 1e-6 || c.x != null && Math.abs(x - c.x) > 1e-6) return false;
    return !(c.odX != null && x < c.odX) && !(c.doX != null && x > c.doX);
  }
  function najdi(T, E, volby = {}) {
    const dA = volby.jemne ? 6 : E.zeme ? 7.5 : 10, dP = volby.jemne ? 10 : 15, nA = 360 / dA, xs = E.xs, ys = E.ys, nx = xs.length, ny = ys.length, nm = E.rail ? 2 : 1;
    const st0 = Array.from({ length: 90 / dP + 1 }, (_, i) => i * dP);
    let sk = E.zeme ? st0 : [...new Set([...st0, E.alfa])].filter(q => q === E.alfa || Math.abs(q - E.alfa) > 4).sort((a, b) => a - b);
    if (!T.kvadr || !E.zeme) sk = [...sk.slice(1).map(q => -q).reverse(), ...sk];
    const nP = sk.length, rl = T.kvadr ? [0, 90] : [0, 90, 180, 270], nR = rl.length, celkem = nx * ny * nA * nP * nR * nm;
    const nat = new Array(nA * nP * nR), pul = new Map(), cosN = Math.cos(T.naklon * RAD) - 1e-6;
    const N = (a, p, r) => { const i = (r * nP + p) * nA + a; let q = nat[i]; if (q === undefined) { q = natoceni(T, E, a * dA, sk[p], rl[r]); if (q.svisle < cosN) q = null; nat[i] = q; } return q; };
    const mem = new Int16Array(celkem).fill(-32768), rodic = new Uint8Array(celkem);   // 0 = ještě ne, 255 = začátek, jinak číslo tahu + 1
    const idx = (x, y, a, p, r, m) => ((((r * nP + p) * nA + a) * ny + y) * nx + x) * nm + m;
    let zkouseno = 0;
    const hod = (x, y, a, p, r, m) => {   // rezerva ve čtvrtmilimetrech… (×100), oříznutá
      const i = idx(x, y, a, p, r, m); if (mem[i] !== -32768) return mem[i];
      const n = N(a, p, r); let c = -9999; zkouseno++;
      if (n) { const z = vyska(n, E, xs[x], ys[y], m); c = Math.round(100 * Math.max(-99, Math.min(STROP_REZERVY, rezerva(n, xs[x], ys[y], z, OREZ)))); }
      return mem[i] = c;
    };
    // kbelíky podle rezervy: nejdřív se rozšiřuje to nejvolnější, takže první dosažený cíl má největší možnou rezervu
    const KB = Math.round((STROP_REZERVY - OREZ) * 4) + 1, kb = Array.from({ length: KB }, () => []), kam = c => Math.min(KB - 1, Math.floor((c / 100 - OREZ) * 4));
    const vloz = (i, c, tah) => { if (c < OREZ * 100 || rodic[i]) return; rodic[i] = tah; kb[kam(c)].push(i); };
    const st = E.start, xp = st.x != null ? [xs.reduce((b, x, i) => Math.abs(x - st.x) < Math.abs(xs[b] - st.x) ? i : b, 0)] : xs.map((_, i) => i), yp = st.y != null ? [ys.reduce((b, y, i) => Math.abs(y - st.y) < Math.abs(ys[b] - st.y) ? i : b, 0)] : ys.map((_, i) => i);
    const povol = q => st.lezi ? q === 0 : st.schody != null ? Math.abs(q) === st.schody || q === 0 || T.sklon0 === 90 && Math.abs(q) === 90 : Math.abs(q) === T.sklon0 || T.sklon0 === 90 && q === 0;
    for (let r = 0; r < nR; r++) for (let p = 0; p < nP; p++) if (povol(sk[p])) for (let a = 0; a < nA; a++) { const n = N(a, p, r); if (!n) continue; for (const x of xp) { if (st.doX != null && xs[x] > st.doX || st.odX != null && xs[x] < st.odX) continue; for (const y of yp) if (st.predY == null || ys[y] + n.mx[1] <= st.predY + 1e-6) vloz(idx(x, y, a, p, r, 0), hod(x, y, a, p, r, 0), 255); } }
    if (!kb.some(q => q.length)) return { stav: 'nevejde', zkouseno };
    let vrch = KB - 1, konec = -1, nejhur = KB - 1; const hlava = new Int32Array(KB);
    const rozeber = i => { let m = i % nm; i = (i - m) / nm; const x = i % nx; i = (i - x) / nx; const y = i % ny; i = (i - y) / ny; const a = i % nA; i = (i - a) / nA; const p = i % nP; return [x, y, a, p, (i - p) / nP, m]; };
    /* tahy: posun, otočení, naklopení, přes zábradlí, a nastojato i převalení; tah ^ 1 je vždycky opačný */
    const TAHU = 12, vz = [0, 0, 0, 0, 0, 0];
    const tah = (q, t) => {
      vz[0] = q[0]; vz[1] = q[1]; vz[2] = q[2]; vz[3] = q[3]; vz[4] = q[4]; vz[5] = q[5]; const d = t & 1 ? -1 : 1;
      if (t < 2) { vz[0] += d; return vz[0] >= 0 && vz[0] < nx; } if (t < 4) { vz[1] += d; return vz[1] >= 0 && vz[1] < ny; }
      if (t < 6) { vz[2] = (vz[2] + d + nA) % nA; return true; } if (t < 8) { vz[3] += d; return vz[3] >= 0 && vz[3] < nP; }
      if (t < 10) { vz[5] = 1 - vz[5]; return nm === 2; }
      if (Math.abs(sk[q[3]]) !== 90) return false;
      const zn = sk[q[3]] > 0 ? -1 : 1, r1 = (vz[4] + d + nR) % nR, dr = rl[r1] - rl[vz[4]]; vz[4] = r1; vz[2] = ((vz[2] + zn * dr / dA) % nA + nA) % nA; return true;
    };
    let krok = 0;
    while (vrch >= 0) {
      const q = kb[vrch]; if (hlava[vrch] >= q.length) { kb[vrch] = []; hlava[vrch] = 0; vrch--; continue; }
      if (vrch < nejhur) nejhur = vrch;
      const i = q[hlava[vrch]++], s = rozeber(i), n = N(s[2], s[3], s[4]);
      if (cil(E, n, xs[s[0]], ys[s[1]], sk[s[3]])) { konec = i; break; }
      for (let t = 0; t < TAHU; t++) { if (!tah(s, t)) continue; const j = idx(...vz); if (rodic[j]) continue; const c = hod(...vz); if (c >= OREZ * 100) { vloz(j, c, t + 1); const k = kam(c); if (k > vrch) vrch = k; } }
      if (volby.hlas && !(++krok & 65535)) volby.hlas(zkouseno / celkem);
    }
    if (konec < 0) return { stav: 'nenalezeno', zkouseno };
    const cesta = []; for (let i = konec; ;) { const q = rozeber(i), [x, y, a, p, r, m] = q; cesta.push({ x: xs[x], y: ys[y], a: a * dA, p: sk[p], r: rl[r], m }); if (rodic[i] === 255) break; tah(q, (rodic[i] - 1) ^ 1); i = idx(...vz); }
    return { stav: 'cesta', cesta: cesta.reverse(), hruba: OREZ + nejhur / 4, zkouseno };
  }

  // ---------------------------------------------------------------- vyhlazení a zpřesnění
  const uhel = d => ((d + 180) % 360 + 360) % 360 - 180;
  function zpresni(T, E, cesta, volby = {}) {
    const nah = nahoda(volby.semeno || 7), kes = new Map(), pol = T.polomer * RAD * .7;
    const N = (a, p, r) => { a = Math.round(((a % 360) + 360) % 360 * 10) % 3600; p = Math.round(p * 10); const k = (r * 2000 + p + 900) * 3600 + a; a /= 10; p /= 10; let n = kes.get(k); if (!n) { if (kes.size > 6000) kes.clear(); n = natoceni(T, E, a, p, r); kes.set(k, n); } return n; };
    const cosN = Math.cos(T.naklon * RAD) - .01;
    const c1 = (x, y, a, p, r, m) => { const n = N(a, p, r); if (n.svisle < cosN) return -99; if (m === 0 || m === 1) return rezerva(n, x, y, vyska(n, E, x, y, m)); const z0 = vyska(n, E, x, y, 0), z1 = vyska(n, E, x, y, 1); return rezerva(n, x, y, z0 + (z1 - z0) * m); };
    const bod = q => c1(q.x, q.y, q.a, q.p, q.r, q.m), zlom = (q, w) => q.r !== w.r;
    const delka = (q, w) => Math.hypot(q.x - w.x, q.y - w.y) + pol * (Math.abs(uhel(w.a - q.a)) + Math.abs(w.p - q.p)) + (q.m !== w.m ? 30 : 0);
    const mezi = (q, w, t) => ({ x: q.x + (w.x - q.x) * t, y: q.y + (w.y - q.y) * t, a: q.a + uhel(w.a - q.a) * t, p: q.p + (w.p - q.p) * t, r: q.r, m: q.m + (w.m - q.m) * t });
    const usek = (q, w, jemne = 4, mez = -1e9) => { if (zlom(q, w)) return Math.min(bod(q), bod(w)); const n = Math.max(1, Math.ceil(delka(q, w) / jemne)); let c = 1e9; for (let i = 0; i <= n; i++) { const s = mezi(q, w, i / n); c = Math.min(c, c1(s.x, s.y, s.a, s.p, s.r, s.m)); if (c < mez) return c; } return c; };
    let c = cesta.map(q => Object.assign({}, q));
    const nejmin = d => { let m = 1e9; for (let i = 0; i < d.length - 1; i++) m = Math.min(m, usek(d[i], d[i + 1])); return d.length < 2 ? bod(d[0]) : m; };
    const zkrat = (pokusu, dolni) => { for (let k = 0; k < pokusu && c.length > 2; k++) { const i = Math.floor(nah() * (c.length - 2)), j = Math.min(c.length - 1, i + 2 + Math.floor(nah() * Math.min(60, c.length - i - 2))); let ok = true; for (let q = i; q < j; q++) if (zlom(c[q], c[q + 1])) ok = false; if (!ok || c[i].m !== c[j].m) continue; if (usek(c[i], c[j], 4, dolni) >= dolni) c.splice(i + 1, j - i - 1); } };
    const zahust = max => { const o = [c[0]]; for (let i = 1; i < c.length; i++) { const q = c[i - 1], w = c[i]; if (!zlom(q, w) && q.m === w.m) { const n = Math.ceil(delka(q, w) / max); for (let k = 1; k < n; k++) o.push(mezi(q, w, k / n)); } o.push(w); } c = o; };
    const cap = STROP_REZERVY;
    let ted = nejmin(c); zkrat(260, Math.min(ted, 3) - .01); zahust(9);
    let hod = []; for (let i = 0; i < c.length - 1; i++) hod.push(usek(c[i], c[i + 1]));
    const pevny = i => i === 0 || i === c.length - 1 || Math.abs(c[i].p) === 90 && (zlom(c[i - 1], c[i]) || zlom(c[i], c[i + 1])) || c[i - 1].m !== c[i].m || c[i].m !== c[i + 1].m;
    const kol = volby.kol || 60; let sig = 3, bezZmeny = 0;
    for (let it = 0; it < kol && bezZmeny < 9; it++) {
      const m0 = Math.min(...hod); if (m0 >= cap) break; let zmen = 0;
      for (let i = 1; i < c.length - 1; i++) {
        if (Math.min(hod[i - 1], hod[i]) > m0 + 1.2 || pevny(i)) continue;
        for (let k = 0; k < 14; k++) {
          const w = Math.floor(nah() * nah() * 10), od = Math.max(1, i - w), po = Math.min(c.length - 2, i + w), d = [nah() - .5, nah() - .5, nah() - .5, nah() - .5].map(q => q * 2 * sig), co = Math.floor(nah() * 5), stare = c.slice(od, po + 1);
          let pred = 1e9; for (let q = od - 1; q <= po; q++) pred = Math.min(pred, hod[q]);
          for (let q = od; q <= po; q++) { if (pevny(q)) continue; const v = w ? .5 + .5 * Math.cos(Math.PI * (q - i) / (w + 1)) : 1, z = Object.assign({}, c[q]); if (co !== 1) z.x += d[0] * v; if (co !== 0) z.y += d[1] * v; if (co > 1) z.a += d[2] * v; if (co === 4) z.p = Math.max(-90, Math.min(90, z.p + d[3] * v)); c[q] = z; }
          const nove = []; let po_ = 1e9; for (let q = od - 1; q <= po; q++) { const u = usek(c[q], c[q + 1], 4, pred); nove.push(u); po_ = Math.min(po_, u); if (po_ <= pred) break; }
          let sled = po_ > pred + 1e-3; if (sled) for (let q = od - 1; q <= po; q++) if (delka(c[q], c[q + 1]) > 16) { sled = false; break; }
          if (sled) { for (let q = 0; q < nove.length; q++) hod[od - 1 + q] = nove[q]; zmen++; } else for (let q = 0; q < stare.length; q++) c[od + q] = stare[q];
        }
      }
      const m1 = Math.min(...hod); if (m1 - m0 < .02) { bezZmeny++; sig = Math.max(.15, sig * .75); } else bezZmeny = 0;
      if (volby.hlas && !(it & 7)) volby.hlas(it / kol);
    }
    /* druhý způsob: každý bod kolem úzkého místa si při pevném natočení (nebo posunu) najde nejvolnější polohu, pak se cesta znovu spojí */
    const VOLNE = [['x', 'y'], ['x', 'y', 'p'], ['y', 'a'], ['x', 'a'], ['x', 'y', 'a', 'p'], ['a', 'p']];
    for (let it = 0, marne = 0; it < 48 && marne < 6; it++) {
      if (it === 18) { zahust(3); marne = 0; }
      const m0 = nejmin(c); if (m0 >= cap) break; const vol = VOLNE[it % 6], nova = c.slice(), krok0 = 2 / (1 + (it % 18 / 6 | 0));
      for (let i = 1; i < c.length - 1; i++) {
        if (pevny(i)) continue; let q = Object.assign({}, c[i]), v = bod(q); if (v > m0 + 2.5) continue; const v0 = v;
        for (let kr = krok0; kr > .08; kr /= 2) for (let zl = true, k = 0; zl && k < 6; k++) { zl = false; for (const o of vol) for (const z of [kr, -kr]) { const w = Object.assign({}, q); w[o] += o === 'a' || o === 'p' ? z * .5 : z; if (Math.abs(w.p) > 90) continue; const u = bod(w); if (u > v + 1e-4) { v = u; q = w; zl = true; } } }
        if (v > v0) nova[i] = q;
      }
      let prijato = false;
      for (const dil of [1, .5, .25]) { const z = c.map((q, i) => nova[i] === q ? q : mezi(q, nova[i], dil)), m1 = nejmin(z); if (m1 > m0 + .005) { c = z; prijato = true; break; } }
      if (prijato) marne = 0; else marne++;
    }
    zahust(6);
    // hladší průběh při zachování rezervy
    const dolni = Math.min(nejmin(c), 4) - .05; zkrat(400, dolni);
    // jemné snímky: výška, rezerva a místo dotyku
    const sn = []; let nej = { c: 1e9 };
    for (let i = 0; i < c.length - 1 || i === 0; i++) {
      const q = c[i], w = c[i + 1] || q, n = zlom(q, w) ? 1 : Math.max(1, Math.ceil(delka(q, w) / 1.5));
      for (let k = 0; k < n || k <= n && i >= c.length - 2; k++) {
        const s = zlom(q, w) ? (k ? w : q) : mezi(q, w, k / n), o = N(s.a, s.p, s.r); let z = vyska(o, E, s.x, s.y, 0); if (s.m) z += (vyska(o, E, s.x, s.y, 1) - z) * s.m;
        const v = rezerva(o, s.x, s.y, z), kde = kontakt; sn.push([s.x, s.y, E.zeme ? o.zc : z, s.a, s.p, s.r, v]); if (v < nej.c) nej = { c: v, i: sn.length - 1, kdo: kde };
      }
    }
    return { snimky: sn, rezerva: nej.c, nejhorsi: nej.i, druh: nej.kdo >= 0 ? E.o[nej.kdo].druh : 'strop' };
  }

  function spocitej(vec, zast, volby = {}) {
    const T = teleso(vec.druh, vec.r, vec.bezNoh);
    if (zast.typ === 'pokoj' && (T.sklon0 !== 90 || T.naklon < 90)) return { stav: 'netyka', T };
    const hl = volby.hlas || (() => {});
    /* nejdřív hrubě; když to neprojde s pohodlnou rezervou, jemnější mřížka a lepší z obou cest */
    let nej = null, stavu = 0, stav = 'nenalezeno';
    for (const jemne of [false, true]) {
      if (volby.rychle && jemne) break;
      let kr = jemne ? 3 : 5, E = prostredi(zast, T, kr); while (E.xs.length * E.ys.length * (E.rail ? 2 : 1) * (T.kvadr ? .25 : 1) > (jemne ? 4200 : 6000)) { kr *= 1.15; E = prostredi(zast, T, kr); }
      const h = najdi(T, E, { jemne, hlas: q => hl(jemne ? .3 + q * .5 : q * .2) }); stavu += h.zkouseno; stav = h.stav; if (h.stav !== 'cesta') { if (h.stav === 'nevejde') break; continue; }
      const z = zpresni(T, E, h.cesta, { hlas: q => hl(jemne ? .8 + q * .2 : .2 + q * .1), kol: volby.kol }); z.hruba = h.hruba;
      if (!nej || z.rezerva > nej.rezerva + .02) nej = z;
      if (nej.rezerva >= 3) break;
    }
    if (!nej) return { stav: stav === 'cesta' ? 'nenalezeno' : stav, zkouseno: stavu };
    return { stav: nej.rezerva >= 0 ? 'projde' : 'neprojde', rezerva: nej.rezerva, hruba: nej.hruba, snimky: nej.snimky, nejhorsi: nej.nejhorsi, druh: nej.druh, zkouseno: stavu };
  }

  /* největší hodnota jednoho rozměru, se kterou věc projde celou cestou (ostatní rozměry beze změny) */
  function nejvetsi(vec, cesta, klic, hlas = () => {}) {
    const q = VECI[vec.druh].pole.find(p => p[0] === klic), poradi = cesta.map((_, i) => i); let n = 0;
    const jde = x => { const v = Object.assign({}, vec, { r: Object.assign({}, vec.r, { [klic]: x }) }); hlas(1 - .8 ** ++n, x); for (const i of poradi.slice()) { const r = spocitej(v, cesta[i]); if (r.stav !== 'projde' && r.stav !== 'netyka') { poradi.splice(poradi.indexOf(i), 1); poradi.unshift(i); return false; } } return true; };
    let x = Math.round(vec.r[klic]), lo, hi, kr = 8;
    if (jde(x)) { lo = x; for (;;) { const y = Math.min(q[4], lo + kr); if (y === lo) return { x: lo, mez: true }; if (jde(y)) { lo = y; kr *= 2; } else { hi = y; break; } } }
    else { hi = x; for (;;) { const y = Math.max(q[3], hi - kr); if (y === hi) return { x: null }; if (jde(y)) { lo = y; break; } hi = y; kr *= 2; } }
    while (hi - lo > 1) { const y = Math.round((lo + hi) / 2); if (jde(y)) lo = y; else hi = y; }
    return { x: lo };
  }

  // ---------------------------------------------------------------- co z toho má člověk
  /* v jaké poloze věc je: stoji | vzhuru (nohama) | nastojato (na boku delší osou vzhůru) | zada | celo | bok; naklon = odchylka od nejbližší z nich */
  function poloha(T, s) {
    const R = matice(s[3], s[4], s[5]), v = [['stoji', T.nahoru, 1], ['vzhuru', T.nahoru, -1], ['zada', T.dozadu, -1], ['celo', T.dozadu, 1], ['bok', T.doprava, 1], ['bok', T.doprava, -1]];
    let nej = null; for (const [jm, osa, zn] of v) { const z = krat(R, osa)[2] * zn; if (!nej || z > nej.z + 1e-9) nej = { jm, z }; }
    if (nej.jm === 'bok' && T.sklon0 === 0 && Math.abs(T.doprava[0]) === 1) nej.jm = 'nastojato';
    return { jm: nej.jm, naklon: Math.round(Math.acos(Math.max(-1, Math.min(1, nej.z))) / RAD) };
  }
  /* cesta na pár kroků: klíčové polohy, mezi nimi posun v cm, otočení (+ doleva) a naklopení ve stupních */
  function kroky(T, sn) {
    const pol = T.polomer * RAD * .8, spoj = sn.map(s => s.slice()); for (let i = 1; i < spoj.length; i++) { spoj[i][3] = spoj[i - 1][3] + (sn[i][5] !== sn[i - 1][5] ? 0 : uhel(sn[i][3] - sn[i - 1][3])); }
    const b = spoj.map(s => [s[0], s[1], s[3] * pol, s[4] * pol]), klic = new Set([0, sn.length - 1]);
    const del = (i, j) => { let m = 0, k = -1; for (let q = i + 1; q < j; q++) { const t = (q - i) / (j - i); let d = 0; for (let o = 0; o < 4; o++) d += (b[q][o] - b[i][o] - (b[j][o] - b[i][o]) * t) ** 2; if (d > m) { m = d; k = q; } } return [Math.sqrt(m), k]; };
    const useky = [[0, sn.length - 1]]; for (let n = 0; n < 6; n++) { let nej = [14, -1, -1]; useky.forEach(([i, j], q) => { const [d, k] = del(i, j); if (d > nej[0]) nej = [d, k, q]; }); if (nej[1] < 0) break; const [i, j] = useky[nej[2]]; useky.splice(nej[2], 1, [i, nej[1]], [nej[1], j]); klic.add(nej[1]); }
    const k = [...klic].sort((x, y) => x - y), o = [];
    for (let i = 1; i < k.length; i++) { const p = spoj[k[i - 1]], q = spoj[k[i]]; let zz = 0; for (let j = k[i - 1] + 1; j <= k[i]; j++) zz = Math.max(zz, sn[j][2] - sn[k[i - 1]][2]); o.push({ od: k[i - 1], do_: k[i], posun: Math.hypot(q[0] - p[0], q[1] - p[1]), otoceni: q[3] - p[3], sklon: [Math.abs(p[4]), Math.abs(q[4])], poloha: poloha(T, sn[k[i]]) }); }
    return o;
  }
  /* bod největší blízkosti (střídavé promítání mezi kvádrem věci a překážkou) */
  function dotyk(T, E, s) {
    const N = natoceni(T, E, s[3], s[4], s[5]), c = rezerva(N, s[0], s[1], E.zeme ? 0 : s[2]); if (kontakt < 0) { const R0 = matice(s[3], s[4], s[5]); let nej = null; for (const d of T.dily) for (const a of [-1, 1]) for (const b of [-1, 1]) for (const e of [-1, 1]) { const w = krat(R0, [d.c[0] + a * d.h[0], d.c[1] + b * d.h[1], d.c[2] + e * d.h[2]]); if (!nej || w[2] > nej[2]) nej = w; } return { c, bod: [nej[0] + s[0], nej[1] + s[1], nej[2] + s[2]], druh: 'strop' }; }
    const o = E.o[kontakt], R = matice(s[3], s[4], s[5]), rov = []; for (const u of o.n) { let a = 1e9, b = -1e9; for (const v of o.v) { const t = u[0] * v[0] + u[1] * v[1] + u[2] * v[2]; a = Math.min(a, t); b = Math.max(b, t); } rov.push([u, a, b]); }
    let nej = null;
    for (const d of T.dily) {
      const cc = krat(R, d.c), S = [cc[0] + s[0], cc[1] + s[1], cc[2] + s[2]]; let p = S.slice(), q = p;
      for (let i = 0; i < 80; i++) {
        q = p.slice(); for (let j = 0; j < 3; j++) for (const [u, a, b] of rov) { const t = u[0] * q[0] + u[1] * q[1] + u[2] * q[2], dd = t < a ? a - t : t > b ? b - t : 0; if (dd) q = [q[0] + u[0] * dd, q[1] + u[1] * dd, q[2] + u[2] * dd]; }
        const r = [q[0] - S[0], q[1] - S[1], q[2] - S[2]], l = [0, 1, 2].map(j => Math.max(-d.h[j], Math.min(d.h[j], R[0][j] * r[0] + R[1][j] * r[1] + R[2][j] * r[2]))); const w = krat(R, l); p = [w[0] + S[0], w[1] + S[1], w[2] + S[2]];
      }
      const v = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (!nej || v < nej.v) nej = { v, bod: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2] };
    }
    return { c, bod: nej.bod, druh: o.druh };
  }
  /* kolik asi chybí: u zdí se překryv dělí na obě strany, pod překladem a stropem ne */
  const chybi = v => Math.max(1, Math.ceil((v.druh === 'zed' || v.druh === 'zabradli' ? 2 : 1) * -v.rezerva - .05));

  // ---------------------------------------------------------------- uložení a odkaz
  const vychozi = pole => Object.fromEntries(pole.map(q => [q[0], q[2]])), cislo = (x, q) => { const n = typeof x === 'number' && Number.isFinite(x) ? x : q[2]; return Math.max(q[3], Math.min(q[4], Math.round(n * 10) / 10)); };
  const nova = typ => Object.assign({ typ }, vychozi(ZASTAVKY[typ].pole), ZASTAVKY[typ].smer ? { smer: 'vlevo' } : {}, typ === 'schody' ? { otocka: 180 } : {});
  const VYCHOZI = () => ({ vec: { druh: 'pohovka', r: vychozi(VECI.pohovka.pole), bezNoh: false }, cesta: [nova('dvereBok')] });
  const ma = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  function ocisti(x) {
    const o = VYCHOZI(); if (!x || typeof x !== 'object') return o; const v = x.vec;
    if (v && ma(VECI, v.druh)) { const r = v.r && typeof v.r === 'object' ? v.r : {}; o.vec = { druh: v.druh, r: Object.fromEntries(VECI[v.druh].pole.map(q => [q[0], cislo(r[q[0]], q)])), bezNoh: !!v.bezNoh && !!VECI[v.druh].nohy }; }
    if (Array.isArray(x.cesta)) { const c = x.cesta.filter(z => z && ma(ZASTAVKY, z.typ)).slice(0, 8).map(z => { const n = nova(z.typ); for (const q of ZASTAVKY[z.typ].pole) n[q[0]] = cislo(z[q[0]], q); if ('smer' in n && z.smer === 'vpravo') n.smer = 'vpravo'; if ('otocka' in n && [0, 90, 180].includes(+z.otocka)) n.otocka = +z.otocka; if (typeof z.jm === 'string' && z.jm.trim()) n.jm = z.jm.slice(0, 40); return n; }); if (c.length) o.cesta = c; }
    return o;
  }
  /* odkaz nese jen odchylky od výchozích hodnot */
  function naOdkaz(x) {
    const o = ocisti(x), jen = (h, pole) => Object.fromEntries(pole.filter(q => h[q[0]] !== q[2]).map(q => [q[0], h[q[0]]]));
    const m = { v: Object.assign({ d: o.vec.druh }, jen(o.vec.r, VECI[o.vec.druh].pole), o.vec.bezNoh ? { n: 1 } : {}), c: o.cesta.map(z => Object.assign({ t: z.typ }, jen(z, ZASTAVKY[z.typ].pole), z.smer === 'vpravo' ? { p: 1 } : {}, z.typ === 'schody' && z.otocka !== 180 ? { o: z.otocka } : {}, z.jm ? { j: z.jm } : {})) };
    return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(m)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function zOdkazu(t) {
    try {
      const m = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(t).replace(/-/g, '+').replace(/_/g, '/')), z => z.charCodeAt(0)))); if (!m || !m.v || !ma(VECI, m.v.d) || !Array.isArray(m.c)) return null;
      return ocisti({ vec: { druh: m.v.d, r: m.v, bezNoh: !!m.v.n }, cesta: m.c.filter(z => z && typeof z === 'object').map(z => Object.assign({}, z, { typ: z.t, smer: z.p ? 'vpravo' : 'vlevo', otocka: z.o == null ? 180 : z.o, jm: z.j })) });
    } catch (e) { return null; }
  }

  const API = { VECI, ZASTAVKY, OTOCKY, STROP_REZERVY, INF, kvadry, teleso, prostredi, matice, krat, natoceni, rezerva, vyska, najdi, zpresni, spocitej, nahoda, uhel, poloha, kroky, dotyk, chybi, nejvetsi, nova, vychozi, VYCHOZI, ocisti, naOdkaz, zOdkazu };
  if (typeof module !== 'undefined') module.exports = API; root.PROJDE = API;
})(typeof self !== 'undefined' ? self : globalThis);
