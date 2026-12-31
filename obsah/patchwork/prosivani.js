/* Patchwork – prošívání (bez DOM). Vzor je čtvercová dlaždice velká jako jeden blok (i s proužkem) a opakuje se po celé dece,
   proto na sebe čáry přes švy bloků navazují. Dlaždice má strany délky 1, čáry jsou lomené: [[x, y]…].
   dlazdice(vzor, hustota, seed) · plan(pr, Q) co se kde prošije · cisla(pr, Q) délka, nit, největší neprošité místo · predloha(pr, o) archy 1:1 */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const J = uzel ? require('./jadro.js') : window.PATCH, V = uzel ? require('./vykres.js') : window.PATCH_VYKRES, P = uzel ? require('../papir2d/vystup.js') : window.PAPIR;
  const E = 1e-9, PI = Math.PI;
  /** Vzory: popis a čím se liší. svy a vedle jdou podle dílů deky, ostatní jsou dlaždice. */
  const VZORY = {
    svy: { nazev: 've švech', popis: 'Šije se přesně ve švu, na líci skoro není vidět.' },
    vedle: { nazev: 'vedle švů', popis: 'Obkreslí každý díl uvnitř, 6 mm (¼″) od švu.' },
    mrizka: { nazev: 'rovná mřížka', popis: 'Svislé a vodorovné čáry.' },
    sikma: { nazev: 'šikmá mřížka', popis: 'Čáry po úhlopříčkách, dají se vést od rohu k rohu bloku.' },
    rovne: { nazev: 'rovnoběžky', popis: 'Jen čáry jedním směrem, nejrychlejší.' },
    vlny: { nazev: 'vlny', popis: 'Zvlněné rovnoběžky. Malá nepřesnost není vidět.' },
    lastury: { nazev: 'lastury', popis: 'Řady oblouků přes sebe jako rybí šupiny.' },
    vejire: { nazev: 'soustředné vějíře', popis: 'Lastury vyplněné oblouky se společným středem.' },
    kruhy: { nazev: 'propletené kruhy', popis: 'Kruhy se překrývají a tvoří čtyřlístky.' },
    meandr: { nazev: 'meandr', popis: 'Klikatá čára, která se nikdy nekříží. Šije se volným vedením.' },
  };
  const nah0 = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const obloukB = (cx, cy, r, a, b, n) => Array.from({ length: n + 1 }, (_, i) => { const u = a + (b - a) * i / n; return [cx + r * Math.cos(u), cy + r * Math.sin(u)]; });
  /** Část úsečky v obdélníku [x0, y0, x1, y1]: [t0, t1] nebo null. */
  function vRamu(a, b, R) { let t0 = 0, t1 = 1; const dx = b[0] - a[0], dy = b[1] - a[1]; for (const [d, r] of [[-dx, a[0] - R[0]], [dx, R[2] - a[0]], [-dy, a[1] - R[1]], [dy, R[3] - a[1]]]) { if (Math.abs(d) < 1e-15) { if (r < -E) return null; } else { const t = r / d; if (d < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t; } } return t1 - t0 > 1e-12 ? [t0, t1] : null; }
  /** Ořízne lomenou čáru do obdélníku, vrátí kusy. */
  function orizni(L, R) { const V0 = []; let k = null; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], t = vRamu(a, b, R); if (!t) { k = null; continue; } const f = u => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; if (!k || t[0] > 1e-12) { k = [f(t[0])]; V0.push(k); } k.push(f(t[1])); if (t[1] < 1 - 1e-12) k = null; } return V0; }

  /** Meandr: obrys souvislého náhodného stromu na mřížce g × g, který se vodorovně uzavírá sám do sebe. Vzniknou dvě čáry přes celou šířku. */
  function meandr(g, seed) {
    const nah = nah0(seed * 7919 + g), id = (x, y) => y * g + ((x + g) % g), H = [], rod = Array.from({ length: g * g }, (_, i) => i), kor = a => { while (rod[a] !== a) a = rod[a] = rod[rod[a]]; return a; };
    for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) { H.push([x, y, 0, nah()]); if (y < g - 1) H.push([x, y, 1, nah()]); } H.sort((a, b) => a[3] - b[3]);
    const hr = new Set(), zbyle = []; for (const [x, y, s] of H) { const a = kor(id(x, y)), b = kor(s ? id(x, y + 1) : id(x + 1, y)); if (a !== b) { rod[a] = b; hr.add(x + ',' + y + ',' + s); } else if (!s) zbyle.push([x, y]); }
    // hrana, která uzavře kruh kolem dokola: polohy uzlů se rozvinou podél stromu a hledá se spoj s posunem o celou šířku
    const jde = (x, y, d) => (d === 0 ? hr.has(((x % g) + g) % g + ',' + y + ',0') : d === 2 ? hr.has((((x - 1) % g) + g) % g + ',' + y + ',0') : d === 1 ? y < g - 1 && hr.has(((x % g) + g) % g + ',' + y + ',1') : y > 0 && hr.has(((x % g) + g) % g + ',' + (y - 1) + ',1')), DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
    const poz = new Map([['0,0', 0]]), fr = [[0, 0]]; while (fr.length) { const [x, y] = fr.pop(); for (let d = 0; d < 4; d++) if (jde(x, y, d)) { const X = x + DX[d], Y = y + DY[d], k = (((X % g) + g) % g) + ',' + Y; if (!poz.has(k)) { poz.set(k, X - (((X % g) + g) % g)); fr.push([X, Y]); } } }
    const uz = zbyle.find(([x, y]) => { const a = x + poz.get(x + ',' + y), xb = (x + 1) % g, b = xb + poz.get(xb + ',' + y); return Math.abs(a + 1 - b) === g; }); hr.add(uz[0] + ',' + uz[1] + ',0');
    // obrys: v každém uzlu čtyři rohové body; podél hrany pokračuje čára k sousedovi, jinak zatočí kolem uzlu. Jde se s hranou po levé ruce.
    const q = 0.25, V0 = [], hot = new Set(), ROH = [[q, q], [-q, q], [-q, -q], [q, -q]];   // roh d leží mezi směry d a d + 1
    for (let y0 = 0; y0 < g; y0++) for (let x0 = 0; x0 < g; x0++) for (let d0 = 0; d0 < 4; d0++) {
      if (hot.has([x0, y0, d0].join())) continue; let x = x0, y = y0, d = d0; const L = []; for (let i = 0; i < 16 * g * g; i++) { const k = [((x % g) + g) % g, y, d].join(); if (hot.has(k)) break; hot.add(k); L.push([x + 0.5 + ROH[d][0], y + 0.5 + ROH[d][1]]); const s = (d + 1) % 4; if (jde(x, y, s)) { x += DX[s]; y += DY[s]; d = (s + 2) % 4; } else d = s; }
      V0.push({ L, posun: x - x0 });
    }
    return V0.map(({ L, posun }) => { // zaoblení rohů a prodloužení o jednu periodu
      const B = L.concat(posun ? L.map(([a, b]) => [a + posun, b]) : [], posun ? L.map(([a, b]) => [a + 2 * posun, b]) : []); let K = B; for (let i = 0; i < 3; i++) K = K.flatMap((p, j) => { const n = K[j + 1] || (posun ? null : K[0]); return n ? [[p[0] * 0.75 + n[0] * 0.25, p[1] * 0.75 + n[1] * 0.25], [p[0] * 0.25 + n[0] * 0.75, p[1] * 0.25 + n[1] * 0.75]] : []; }); if (!posun) K.push(K[0]);
      const w = Math.max(1, Math.round(g / 2.5)), A = 0.2 / g; return K.map(([a, b]) => { const x = a / g + A * Math.sin(2 * PI * w * b / g + seed), y = b / g + A * Math.sin(2 * PI * w * x + 2 * seed); return [x, y]; });   // dvě zkosení po sobě: čáry se zvlní, ale nikdy nepřekříží
    });
  }
  const PAMD = new Map();
  /** Čáry jedné dlaždice oříznuté na čtverec 1 × 1. Každá čára, která končí na hraně, pokračuje na protější hraně. */
  function dlazdice(vzor, k, seed = 1) {
    const kl = vzor + '|' + k + '|' + (vzor === 'meandr' ? seed : 0); if (PAMD.has(kl)) return PAMD.get(kl); const C = [], a = 1 / k; k = Math.max(1, Math.round(k));
    if (vzor === 'mrizka') for (let i = 0; i < k; i++) C.push([[0, i * a], [1, i * a]], [[i * a, 0], [i * a, 1]]);
    else if (vzor === 'rovne') for (let i = 0; i < k; i++) C.push([[0, i * a], [1, i * a]]);
    else if (vzor === 'sikma') for (let i = 0; i < k; i++) { const c = i * a; C.push([[0, c], [1 - c, 1]], [[0, c], [c, 0]]); if (i) C.push([[1 - c, 0], [1, c]], [[c, 1], [1, c]]); else C.push([[0, 1], [1, 0]]); }
    else if (vzor === 'vlny') for (let i = 0; i < k; i++) { const w = Math.max(1, Math.round(k / 2)), n = 24 * w, L = Array.from({ length: n + 1 }, (_, j) => [j / n, (i + 0.5) * a + 0.24 * a * Math.sin(2 * PI * w * j / n)]); C.push(L); }
    else if (vzor === 'lastury' || vzor === 'vejire') {
      const R = a / 2, kr = vzor === 'vejire' ? [1 / 4, 1 / 2, 3 / 4, 1] : [1]; for (let j = 0; j <= 2 * k + 1; j++) for (let i = -1; i <= k + 1; i++) { const cx = (2 * i + (j % 2)) * R, cy = j * R; for (const f of kr) { const r = f * R, q = (f * f + 1) / (2 * f), t = q < Math.SQRT2 - 1e-9 ? PI / 4 - Math.acos(q / Math.SQRT2) : null; C.push(t === null ? obloukB(cx, cy, r, 0, 2 * PI, 32) : obloukB(cx, cy, r, -PI - t, t, 28)); } }
    } else if (vzor === 'kruhy') for (let j = -1; j <= k; j++) for (let i = -1; i <= k; i++) C.push(obloukB((i + 0.5) * a, (j + 0.5) * a, a / Math.SQRT2, PI / 4, 2 * PI + PI / 4, 48));
    else if (vzor === 'meandr') for (const L of meandr(Math.max(3, 2 * k), seed)) for (let i = -3; i <= 3; i++) C.push(L.map(([x, y]) => [x + i, y]));
    let R = C.flatMap(L => orizni(L, [0, 0, 1, 1])); if (vzor !== 'mrizka' && vzor !== 'rovne' && vzor !== 'sikma') { // čára přesně na spodní a pravé hraně patří sousední dlaždici
      R = R.filter(L => !L.every(p => p[0] > 1 - 1e-7) && !L.every(p => p[1] > 1 - 1e-7)); }
    if (vzor === 'meandr' || vzor === 'kruhy') { const uz = new Set(), z = v => Math.round(v * 1e6); R = R.filter(L => { const s = [L[0], L[L.length >> 1], L[L.length - 1]].map(p => z(p[0]) + ':' + z(p[1])).sort().join(); if (uz.has(s)) return false; uz.add(s); return true; }); }
    // začátek a konec rozvinuté čáry padne dovnitř dlaždice; tentýž úsek vede celý jiná kopie
    if (vzor === 'meandr') { const kr = p => p[0] < 1e-9 || p[0] > 1 - 1e-9 || p[1] < 1e-9 || p[1] > 1 - 1e-9; R = R.filter(L => kr(L[0]) && kr(L[L.length - 1])); }
    PAMD.set(kl, R); if (PAMD.size > 60) PAMD.delete(PAMD.keys().next().value); return R;
  }
  const delkaL = L => { let s = 0; for (let i = 1; i < L.length; i++) s += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); return s; };

  const vychozi = () => ({ vzor: 'sikma', hustota: 3, rozsah: 'cela', barva: '#ffffff', seed: 1, civka: 200, mez: 200 });
  const nastaveni = pr => { const q = Object.assign(vychozi(), pr.prosiv); if (!Object.prototype.hasOwnProperty.call(VZORY, q.vzor)) q.vzor = 'sikma'; return q; };
  const VEDLE = 6.35;
  /** Rozdělí obrys podkladu (čtverec s otvorem spojený řezem) na [vnější, otvor]; jiný díl vrátí jako [b]. */
  function prstence(b) { const n = b.length; for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { const a = b[i], c = b[i + 1 === n ? 0 : i + 1], d = b[j], e = b[(j + 1) % n]; if (J.delka(a, e) < 1e-6 && J.delka(c, d) < 1e-6 && J.delka(a, c) > 1e-6) return [b.slice(j + 1).concat(b.slice(0, i + 1)), b.slice(i + 1, j + 1)].map(q => J.ocisti(q)); } return [b]; }
  /** Čára uvnitř dílu, v od okraje; null, když je díl moc úzký. */
  function uvnitr(b, v) {
    const B = J.kladne(J.ocisti(b)); if (J.vnitrniBod(B).r < v * 1.6) return null; let R = B;
    if (J.konvexni(B)) { for (let i = 0; i < B.length && R.length > 2; i++) { const p = B[i], q = B[(i + 1) % B.length], l = J.delka(p, q), nx = (q[1] - p[1]) / l, ny = -(q[0] - p[0]) / l; R = J.orez(R, nx, ny, nx * p[0] + ny * p[1] - v); } } else R = J.sPridavkem(B, -v); return R.length > 2 && Math.abs(J.plocha(R)) > 1 ? R : null;
  }
  /** Co se prošije: {typ: 'dily', cary: [uzavřené lomené čáry]} nebo {typ: 'dlazdice', cary (v mm, v soustavě dlaždice), M, uhel, x0, y0, bunky: [[i, j, celá?]]} a oblast [x0, y0, x1, y1]. */
  function plan(pr, Q) {
    const q = nastaveni(pr), stred = q.rozsah === 'stred', oblast = stred ? [Q.vx, Q.vy, Q.vx + Q.vw, Q.vy + Q.vh] : [0, 0, Q.w, Q.h];
    if (q.vzor === 'svy' || q.vzor === 'vedle') {
      const D = Q.dily.filter(d => !stred || d.z !== 'okraj' && d.z !== 'rohokraje' || typeof d.okraj === 'string'), cary = []; for (const d of D) { if (q.vzor === 'svy') { cary.push(...prstence(d.b)); continue; } const pp = d.obrys ? prstence(d.b) : [d.b], a = uvnitr(pp[0], VEDLE); if (a) cary.push(a); if (pp[1]) cary.push(J.sPridavkem(pp[1], VEDLE)); }
      return { typ: 'dily', q, oblast, dily: D, cary };
    }
    const ps = pr.prouzky.zap && !Q.med ? pr.prouzky.sirka : 0, M = Q.D + ps, vn = ps && pr.prouzky.vnejsi ? ps : 0, u0 = Q.bunky[0], uhel = Q.spicka ? PI / 4 : 0, h = Q.D / 2, x0 = Q.med ? Q.vx : Q.spicka ? u0.cx : Q.vx + vn, y0 = Q.med ? Q.vy : Q.spicka ? u0.cy - h * Math.SQRT2 : Q.vy + vn;
    const co = Math.cos(uhel), si = Math.sin(uhel), zpet = (x, y) => [((x - x0) * co + (y - y0) * si) / M, (-(x - x0) * si + (y - y0) * co) / M], R = [[0, 0], [2, 0], [2, 3], [0, 3]].map((_, i) => zpet(oblast[i === 0 || i === 3 ? 0 : 2], oblast[i < 2 ? 1 : 3])), o = J.obal(R), bunky = [], f = (i, j) => [x0 + (i * co - j * si) * M, y0 + (i * si + j * co) * M];
    for (let j = Math.floor(o[1] + 1e-9); j < o[3] - 1e-9; j++) for (let i = Math.floor(o[0] + 1e-9); i < o[2] - 1e-9; i++) { const b = [f(i, j), f(i + 1, j), f(i + 1, j + 1), f(i, j + 1)], z = J.obal(b); if (z[0] >= oblast[2] - 1e-9 || z[2] <= oblast[0] + 1e-9 || z[1] >= oblast[3] - 1e-9 || z[3] <= oblast[1] + 1e-9) continue; bunky.push([i, j, z[0] >= oblast[0] - 1e-6 && z[1] >= oblast[1] - 1e-6 && z[2] <= oblast[2] + 1e-6 && z[3] <= oblast[3] + 1e-6]); }
    return { typ: 'dlazdice', q, oblast, M, uhel, x0, y0, f, bunky, cary: dlazdice(q.vzor, q.hustota, q.seed).map(L => L.map(([x, y]) => [x * M, y * M])) };
  }
  /** Délka švů deky (mm): každý šev mezi dvěma díly jednou, obvod deky ne. */
  const delkaSvu = Q => (Q.dily.reduce((s, d) => s + prstence(d.b).reduce((a, b) => a + delkaL(b.concat([b[0]])), 0), 0) - 2 * (Q.w + Q.h)) / 2;
  /** Největší neprošité místo dlaždice: průměr největšího kruhu, který se vejde mezi čáry (mm). */
  function mezera(cary, M) {
    const U = []; for (const L of cary) for (let i = 1; i < L.length; i++) for (const dx of [-M, 0, M]) for (const dy of [-M, 0, M]) { const a = [L[i - 1][0] + dx, L[i - 1][1] + dy], b = [L[i][0] + dx, L[i][1] + dy]; if (Math.max(a[0], b[0]) > -M / 2 && Math.min(a[0], b[0]) < 1.5 * M && Math.max(a[1], b[1]) > -M / 2 && Math.min(a[1], b[1]) < 1.5 * M) U.push([...a, ...b]); }
    const vzd = (x, y, m) => { let d = Infinity; for (const u of U) { const ax = u[2] - u[0], ay = u[3] - u[1], q = ax * ax + ay * ay, t = q ? Math.max(0, Math.min(1, ((x - u[0]) * ax + (y - u[1]) * ay) / q)) : 0, ex = x - u[0] - t * ax, ey = y - u[1] - t * ay, v = ex * ex + ey * ey; if (v < d) { d = v; if (d <= m) break; } } return d; };
    const n = 40, g = M / n; let nej = [0, 0, 0]; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * g, y = (j + 0.5) * g, d = vzd(x, y, nej[2]); if (d > nej[2]) nej = [x, y, d]; }
    for (let k = g; k > M / 5000; k /= 2) for (let zlep = true; zlep;) { zlep = false; for (const [a, b] of [[k, 0], [-k, 0], [0, k], [0, -k], [k, k], [-k, k], [k, -k], [-k, -k]]) { const d = vzd(nej[0] + a, nej[1] + b, nej[2]); if (d > nej[2] + 1e-12) { nej = [nej[0] + a, nej[1] + b, d]; zlep = true; } } if (Math.abs(nej[0] - M / 2) > M || Math.abs(nej[1] - M / 2) > M) break; }
    return 2 * Math.sqrt(nej[2]);
  }
  const NIT = 2.5, ZTRATA = 1.15;   // vázaný steh: 2,5 délky švu (Coats, Thread Consumption Guide), ztráty 15 %
  /** {delka (mm čar), svy (mm švů deky), nit: {proš, sesiti} v metrech, civek, mezera, moc: větší než dovolí výplň}. */
  function cisla(pr, Q) {
    const p = plan(pr, Q); let d = 0, m = 0;
    if (p.typ === 'dily') {
      if (p.q.vzor === 'svy') { const [a, b, c, e] = p.oblast, ob = 2 * (c - a + e - b); d = (p.cary.reduce((s, L) => s + delkaL(L.concat([L[0]])), 0) - ob) / 2; if (p.q.rozsah === 'stred') d += ob; } else d = p.cary.reduce((s, L) => s + delkaL(L.concat([L[0]])), 0);
      const vid = new Set(); for (const x of p.dily) { const k = x.rez.key + (x.obrys ? 'p' : ''); if (vid.has(k)) continue; vid.add(k); const r = J.vnitrniBod(x.b).r; m = Math.max(m, 2 * (p.q.vzor === 'vedle' && r >= VEDLE * 1.6 ? Math.max(r - VEDLE, VEDLE) : r)); }
    } else {
      const cela = p.cary.reduce((s, L) => s + delkaL(L), 0), co = Math.cos(p.uhel), si = Math.sin(p.uhel); for (const [i, j, c] of p.bunky) { if (c) { d += cela; continue; } const o = p.f(i, j); for (const L of p.cary) for (let k = 1; k < L.length; k++) { const g = q => [o[0] + q[0] * co - q[1] * si, o[1] + q[0] * si + q[1] * co], a = g(L[k - 1]), b = g(L[k]), t = vRamu(a, b, p.oblast); if (t) d += (t[1] - t[0]) * J.delka(a, b); } }
      m = mezera(p.cary, p.M);
    }
    const sv = delkaSvu(Q), nit = d * NIT * ZTRATA / 1000, sesiti = sv * NIT * ZTRATA / 1000; return { plan: p, delka: d, svy: sv, nit, sesiti, civek: Math.ceil(nit / p.q.civka - 1e-9), mezera: m, moc: p.q.mez > 0 && m > p.q.mez + 0.5 };
  }
  /** Čáry pro kresbu jako cesta SVG: dlaždice zvlášť a polohy buněk, nebo hotové čáry. */
  const cesta = (L, z) => 'M' + L.map(p => Math.round(p[0] * 100) / 100 + ' ' + Math.round(p[1] * 100) / 100).join('L') + (z ? 'Z' : '');
  function svgCar(p, id, atr) {
    const [a, b, c, d] = p.oblast, cl = `<clipPath id="${id}o"><rect x="${a}" y="${b}" width="${c - a}" height="${d - b}"/></clipPath>`; if (p.typ === 'dily') return `<defs>${cl}</defs><path clip-path="url(#${id}o)" d="${p.cary.map(L => cesta(L, true)).join('')}" fill="none" ${atr}/>`;
    const u = Math.round(p.uhel * 180 / PI); return `<defs>${cl}<path id="${id}d" d="${p.cary.map(L => cesta(L)).join('')}" fill="none"/></defs><g clip-path="url(#${id}o)"><g ${atr}>${p.bunky.map(([i, j]) => { const o = p.f(i, j); return `<use href="#${id}d" transform="translate(${Math.round(o[0] * 100) / 100} ${Math.round(o[1] * 100) / 100})${u ? ` rotate(${u})` : ''}"/>`; }).join('')}</g></g>`;
  }
  /** Předloha jednoho opakování ve skutečné velikosti; u vzorů podle švů žádná není. */
  function predloha(pr, Q, o = {}) {
    const p = plan(pr, Q); if (p.typ === 'dily') return []; const M = p.M;
    return V.naArchy([{ nazev: V.tr(VZORY[p.q.vzor].nazev), w: M + 8, h: M + 8, prvky: prvkyPredlohy(p) }], 'Předloha prošívání 1:1', o);
  }
  /** Prvky jednoho opakování: rámeček, čáry vzoru a křížky v rozích, kolem 4 mm volna. */
  function prvkyPredlohy(p) {
    const M = p.M, m = 4, kriz = (x, y) => P.tisk([['M', x - 3, y], ['L', x + 3, y], ['M', x, y - 3], ['L', x, y + 3]], { sila: 0.2, barva: '#1f5fbf' });
    return [P.tisk(P.obdelnik(m, m, M, M), { sila: 0.2, barva: '#1f5fbf', carka: '2 1.4' }), ...p.cary.map(L => P.tisk(P.lomena(L.map(([x, y]) => [x + m, y + m])), { sila: 0.5, barva: '#000000' })), ...[[m, m], [m + M, m], [m, m + M], [m + M, m + M]].map(q => kriz(...q))];
  }
  const API = { VZORY, dlazdice, plan, cisla, predloha, prvkyPredlohy, svgCar, nastaveni, vychozi, delkaSvu, mezera, prstence, orizni, delkaL, VEDLE, NIT, ZTRATA };
  if (uzel) module.exports = API; else window.PATCH_PROSIV = API;
})();
