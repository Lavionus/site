/* mandala/jadro.js – souměrné kreslení: výseče kolem středu a opakovaný (tapetový) vzor; k tomu vymyšlené mandaly. Bez DOM, i v node.
   Tah = {b: [[x, y]…] v mm od středu, s: tloušťka, c: barva, z: uzavřený?, v: vyplnit?} */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, Q = uzel ? require('../papir2d/plochy.js') : window.PLOCHY, P = uzel ? require('../papir2d/vystup.js') : window.PAPIR;
  const TAPETY = { p1: 'posunutí', pm: 'zrcadlení do stran', p2mm: 'zrcadlení do kříže', p4: 'otáčení po 90°', p4mm: 'kachličky (90° a zrcadlo)', p3: 'otáčení po 120°', p6: 'otáčení po 60°', p6mm: 'plástev (60° a zrcadlo)', cihly: 'posun po cihlách' };
  const ot = a => { const c = Math.cos(a), s = Math.sin(a); return [c, s, -s, c, 0, 0]; }, zr = a => { const c = Math.cos(2 * a), s = Math.sin(2 * a); return [c, s, s, -c, 0, 0]; }, pos = (x, y, m = [1, 0, 0, 1, 0, 0]) => [m[0], m[1], m[2], m[3], m[4] + x, m[5] + y];
  const ap = (m, b) => [m[0] * b[0] + m[2] * b[1] + m[4], m[1] * b[0] + m[3] * b[1] + m[5]];
  const rozmer = p => { const a = P.arch(p.format, p.naSirku); return [a.w, a.h]; };
  /** Všechna zobrazení, kterými se jeden tah rozmnoží (souřadnice od středu listu). */
  function kopie(p) {
    const V = []; if (p.druh === 'mandala') { for (let i = 0; i < p.vyseci; i++) { V.push(ot(2 * Math.PI * i / p.vyseci)); if (p.zrcadlo) V.push(slozit(ot(2 * Math.PI * i / p.vyseci), zr(-Math.PI / 2))); } return V; }
    const g = p.tapeta, a = p.dlazdice, [W, H] = rozmer(p), Z = [[1, 0, 0, 1, 0, 0]], n6 = g === 'p3' || g === 'p6' || g === 'p6mm';
    if (g === 'pm' || g === 'p2mm' || g === 'p4mm' || g === 'p6mm') Z.push(zr(Math.PI / 2)); if (g === 'p2mm') Z.push(ot(Math.PI), zr(0));
    const r = g === 'p4' || g === 'p4mm' ? 4 : g === 'p3' ? 3 : g === 'p6' || g === 'p6mm' ? 6 : 1, B = r > 1 ? Array.from({ length: r }, (_, i) => ot(2 * Math.PI * i / r)).flatMap(o => Z.map(z => slozit(o, z))) : Z;
    const vy = n6 ? a * Math.sqrt(3) / 2 : a, nx = Math.ceil(W / a / 2) + 2, ny = Math.ceil(H / vy / 2) + 2;
    for (let j = -ny; j <= ny; j++) for (let i = -nx; i <= nx; i++) { const x = i * a + ((n6 || g === 'cihly') && (j & 1) ? a / 2 : 0), y = j * vy; for (const m of B) V.push(pos(x, y, m)); }
    return V;
  }
  function slozit(A, B) { return [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]]; }

  /* ---------- vymyšlená mandala: prstence motivů ---------- */
  function vymysli(p) {
    const r = Q.nahoda(p.seed), T = [], n = p.vyseci, R = p.polomer, c = p.barva, s = p.sila, kr = Math.max(3, Math.min(10, p.kruhu)), A = Math.PI / n, pol = (q, a) => [q * Math.sin(a), -q * Math.cos(a)];
    let v = R * 0.1; const add = (b, z = true, w = s) => T.push({ b, s: w, c, z }); const kruh = q => T.push({ b: Q.kruh(0, 0, q, 180), s, c, z: true, jednou: true });
    kruh(v); const zb = (R - v) / kr; let predch = '';
    for (let i = 0; i < kr; i++) {
      const a = v, b = v + zb * (0.82 + 0.36 * r()), M = ['okvetni', 'spicky', 'kapky', 'oblouky', 'kruhy', 'listy', 'koso'].filter(m => m !== predch), m = M[Math.floor(r() * M.length)]; predch = m; const h = Math.min(b, R) - a, st = a + h / 2, sir = st * A;
      if (m === 'okvetni' || m === 'listy') { const k = m === 'listy' ? 0.62 : 0.95, w = Math.min(A * k, Math.PI / 2.4), O = []; for (let t = 0; t <= 24; t++) { const u = t / 24; O.push(pol(a + h * u, w * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.85))); } const Z = O.concat(O.slice(1, -1).reverse().map(q => [-q[0], q[1]])); add(Z); if (h > 9) add(Z.map(q => [q[0] * 0.55, q[1] - (q[1] + st) * 0.42])); if (h > 14) add([pol(a + h * 0.25, 0), pol(a + h * 0.7, 0)], false); } else if (m === 'spicky') { add([pol(a, -A), pol(a + h, 0), pol(a, A)], false); if (h > 8) add([pol(a, -A * 0.55), pol(a + h * 0.62, 0), pol(a, A * 0.55)], false); } else if (m === 'oblouky') { for (const k of h > 9 ? [1, 0.68, 0.36] : [1, 0.55]) add(Array.from({ length: 25 }, (_, t) => { const u = -1 + t / 12; return pol(a + h * k * Math.sqrt(Math.max(0, 1 - u * u)), A * k * u); }), false); } else if (m === 'kruhy') { const q = Math.min(h / 2, sir) * 0.92; add(Q.kruh(0, -st, q, 48)); if (q > 3) add(Q.kruh(0, -st, q * 0.5, 36)); if (n < 20) add(Q.kruh(...pol(st, A), Math.max(0.8, Math.min(q * 0.35, sir - q)), 24)); } else if (m === 'kapky') { const q = Math.min(sir * 0.8, h * 0.36), O = []; for (let t = 0; t < 32; t++) { const u = 2 * Math.PI * t / 32; O.push([q * Math.sin(u) * Math.pow(Math.sin(u / 2), 1.2), -(a + h * (0.5 - 0.46 * Math.cos(u)))]); } add(O); add([pol(a, A), pol(a + h, A)], false); } else { add([pol(a, 0), pol(st, A * 0.85), pol(a + h, 0), pol(st, -A * 0.85)]); if (h > 8) add([pol(a + h * 0.25, 0), pol(st, A * 0.42), pol(a + h * 0.75, 0), pol(st, -A * 0.42)]); }
      v = Math.min(b, R); kruh(v); if (r() < 0.35 && v < R - 4) { v += 1.6 + 1.4 * r(); kruh(v); } if (v >= R - 2.5) break;
    }
    if (v < R - 1) kruh(R); return T;
  }
  const KRUH1 = [[1, 0, 0, 1, 0, 0]];
  function sestav(p) {
    const [W, H] = rozmer(p), a = P.arch(p.format, p.naSirku, 'kresba'), M = kopie(p), T = (p.druh === 'mandala' && p.auto ? vymysli(p) : []).concat(p.tahy), cx = W / 2, cy = H / 2, HL = []; let car = 0;
    if (p.pozadi !== '#ffffff') a.prvky.push(P.tisk(P.obdelnik(0, 0, W, H), { vypln: p.pozadi, sila: 0 }));
    for (const t of T) {
      const K = t.jednou ? KRUH1 : M, o = Q.obal([t.b]), rr = Math.max(...t.b.map(b => Math.hypot(b[0], b[1]))), c = [];
      for (const m of K) { if (p.druh !== 'mandala') { const [x, y] = [m[4], m[5]]; if (Math.abs(x) > W / 2 + rr || Math.abs(y) > H / 2 + rr) continue; } c.push(...P.lomena(t.b.map(b => { const q = ap(m, b); return [q[0] + cx, q[1] + cy]; }), t.z)); car++; }
      void o; if (p.vystup === 'omalovanka' || p.vystup === 'obrysy') a.prvky.push(P.tisk(c, { barva: '#111111', sila: p.vystup === 'omalovanka' ? Math.max(0.35, Math.min(t.s, 0.7)) : t.s })); else a.prvky.push(P.tisk(c, Object.assign({ barva: t.c, sila: t.s }, t.v && t.z ? { vypln: t.c } : {})));
    }
    if (p.kruhovy) a.prvky.push(P.rez(P.kruh(cx, cy, Math.min(W, H) / 2 - 5)));
    if (p.polomer > Math.min(W, H) / 2 && p.druh === 'mandala' && p.auto) HL.push({ uroven: 'varovani', text: 'Mandala přesahuje list.', pole: ['polomer'], oprava: { text: `zmenšit na ${Math.floor(Math.min(W, H) / 2 - 8)} mm`, pole: 'polomer', hodnota: Math.floor(Math.min(W, H) / 2 - 8) } });
    if (!T.length) HL.push({ uroven: 'info', text: 'List je prázdný – začněte kreslit v pohledu Kreslení.' });
    return { archy: [a], hlaseni: HL, W, H, vysledky: [['Vlastních tahů', String(p.tahy.length)], ['Kopií každého tahu', String(M.length)], ['Čar na listu', String(car)]] };
  }
  function uprav(p) {
    for (const [k, v] of [['barva', '#1f3b73'], ['pozadi', '#ffffff']]) if (!/^#[0-9a-f]{6}$/i.test(p[k])) p[k] = v;
    p.tahy = (Array.isArray(p.tahy) ? p.tahy : []).slice(-500).filter(t => t && Array.isArray(t.b) && t.b.length > 1 && t.b.every(b => Array.isArray(b) && Number.isFinite(b[0]) && Number.isFinite(b[1]))).map(t => ({ b: t.b.slice(0, 600).map(b => [Math.round(b[0] * 100) / 100, Math.round(b[1] * 100) / 100]), s: Math.max(0.1, Math.min(20, Number(t.s) || 0.6)), c: /^#[0-9a-f]{6}$/i.test(t.c) ? t.c : '#1f3b73', z: !!t.z, v: !!t.v }));
  }
  const VYCHOZI = { druh: 'mandala', vyseci: 12, zrcadlo: true, tapeta: 'p6mm', dlazdice: 45, auto: true, seed: 7, kruhu: 6, polomer: 95, barva: '#1f3b73', sila: 0.6, vyplnit: false, uzavrit: false, pozadi: '#ffffff', vystup: 'barevne', format: 'A4', naSirku: false, kruhovy: false, tahy: [] };
  const API = { VYCHOZI, TAPETY, kopie, vymysli, sestav, uprav, ap };
  if (uzel) module.exports = API; else window.MANDALA = API;
})();
