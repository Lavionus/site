/* perspektiva/jadro.js – perspektivní mřížky s 1–3 úběžníky. Bez DOM, i v node. Souřadnice archu v mm, y dolů. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, P = uzel ? require('../papir2d/vystup.js') : window.PAPIR;
  const RAD = Math.PI / 180, BARVY = ['#c0392b', '#1f6fbf', '#2e8b57', '#8a8a8a'];
  /** Ořez přímky / polopřímky / úsečky obdélníkem: bod a směr, t od–do. */
  function orez(x, y, dx, dy, t0, t1, W, H) { for (const [p, d, m] of [[x, dx, W], [y, dy, H]]) { if (Math.abs(d) < 1e-12) { if (p < 0 || p > m) return null; continue; } let a = -p / d, b = (m - p) / d; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); } return t1 - t0 > 1e-9 ? [x + dx * t0, y + dy * t0, x + dx * t1, y + dy * t1] : null; }
  const rozmer = p => { const a = P.arch(p.format, p.naSirku); return [a.w, a.h]; };
  /** Úběžníky v mm: {hor, u: [[x, y] | null …]} – z kamery, nebo ručně zadané. */
  function ubezniky(p) {
    const [W, H] = rozmer(p), hor = H * (1 - p.obzor / 100);
    if (p.zadani === 'rucne') { const u = [[p.x1, hor]]; if (p.pocet > 1) u.push([p.x2, hor]); if (p.pocet > 2) u.push([p.x3, p.y3]); return { W, H, hor, u, f: p.pocet > 1 ? Math.sqrt(Math.max(1, -(p.x1 - W / 2) * (p.x2 - W / 2))) : W / 2 / Math.tan(p.zorny / 2 * RAD) }; }
    const f = W / 2 / Math.tan(p.zorny / 2 * RAD), cx = W / 2; // vzdálenost oka od papíru
    if (p.pocet === 1) return { W, H, hor, u: [[cx + W * p.posun / 100, hor]], f };
    const a = p.natoceni * RAD, sk = p.pocet > 2 ? p.sklon * RAD : 0, fh = f / Math.cos(sk);   // fh = vzdálenost oka od obzoru
    const u = [[cx - fh * Math.tan(a), hor], [cx + fh / Math.tan(a), hor]];
    if (p.pocet > 2) { const stred = hor + f * Math.tan(sk); u.push([cx, stred + f / Math.tan(sk)]); }
    return { W, H, hor, u, f: fh };
  }
  function mrizka(p) {
    const U = ubezniky(p), { W, H, hor, u, f } = U, V = [], pr = (i, x, y, dx, dy, a = -1e6, b = 1e6) => { const o = orez(x, y, dx, dy, a, b, W, H); if (o) V.push([i, ...o]); };
    if (p.paprsky) u.forEach((q, i) => { // vějíř: krok úhlu podle toho, jak široce arch z úběžníku vypadá
      const uvn = q[0] > 0 && q[0] < W && q[1] > 0 && q[1] < H, n = p.hustota;
      if (uvn) { for (let k = 0; k < n * 2; k++) { const a = Math.PI * k / n; pr(i, q[0], q[1], Math.cos(a), Math.sin(a), 0, 1e6); } return; }
      const st = Math.atan2(H / 2 - q[1], W / 2 - q[0]), uh = [[0, 0], [W, 0], [0, H], [W, H]].map(([x, y]) => { let d = Math.atan2(y - q[1], x - q[0]) - st; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }), a0 = Math.min(...uh), a1 = Math.max(...uh);
      const zero = i < 2 ? (q[0] < W / 2 ? 0 : Math.PI) - st : 0; // u vodorovných úběžníků vždy trefit obzor
      const kr = (a1 - a0) / (n * 1.5), z = i < 2 ? ((zero + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI : 0; for (let k = Math.ceil((a0 - z) / kr); k * kr + z <= a1; k++) { const a = st + z + k * kr; pr(i, q[0], q[1], Math.cos(a), Math.sin(a), 0, 1e6); }
    });
    if (p.svislice && u.length < 3) { const n = Math.round(p.hustota * 0.8), k = W / n; for (let i = 1; i < n; i++) pr(3, i * k, 0, 0, 1); }
    if (p.podlaha) { // čtvercové dlaždice na zemi (dl = strana u spodního okraje archu)
      const konec = (k, j) => { let v = 0; for (let n = Math.abs(j); v < 5 && (n === 0 || n % 2 === 0); n /= 2) { v++; if (!n) { v = 5; break; } } return Math.max(0, 1 - 0.9 / (k * 2 ** v)); };   // u obzoru by se čáry slily: dál jde jen každá 2., 4., 8.…
      const g = hor < H * 0.97 ? H : 0, sm = g ? 1 : -1, d = p.dlazdice, cx = W / 2, dno = 1e6;
      if (Math.abs(g - hor) > 2) {
        if (u.length === 1) { for (let k = -400; k <= 400; k++) { const x = u[0][0] + k * d; const o = orez(x, g, u[0][0] - x, hor - g, 0, konec(d, k), W, H); if (o) V.push([0, ...o]); } let yp = 1e9; for (let k = 0; k < 400; k++) { const y = hor + (g - hor) * f / (f + k * d * f / Math.max(f, 1)); if (Math.abs(y - yp) < 0.8) break; yp = y; pr(3, 0, y, 1, 0); } } else {
          const t1 = Math.hypot(u[0][0] - cx, f) / f, t2 = Math.hypot(u[1][0] - cx, f) / f; [[0, d * t1], [1, d * t2]].forEach(([i, k]) => { for (let j = -Math.ceil(dno / k); j <= 0; j++) { if (Math.abs(j) > 600) j = -600; const pro = [cx + j * k, cx - j * k]; for (const x of j ? pro : [cx]) { const o = orez(x, g, u[i][0] - x, hor - g, 0, konec(k, j), W, H); if (o) V.push([i, ...o]); } } });
        }
      }
      void sm;
    }
    return Object.assign(U, { cary: V });
  }
  /** Nejbližší směr z bodu (x, y) k tažení (dx, dy): vrací koncový bod přichycený k úběžníku / svislici / vodorovné a číslo směru. */
  function prichyt(U, x, y, X, Y) {
    const S = U.u.map((q, i) => [q[0] - x, q[1] - y, i]); if (U.u.length < 3) S.push([0, 1, 3]); if (U.u.length === 1) S.push([1, 0, 4]);
    let nej = null; const dx = X - x, dy = Y - y; for (const [a, b, i] of S) { const l = Math.hypot(a, b); if (l < 0.5) continue; const t = (dx * a + dy * b) / l, q = Math.abs(dx * b - dy * a) / l; if (!nej || q < nej.q) nej = { q, i, x: x + a / l * t, y: y + b / l * t }; }
    return nej || { x: X, y: Y, i: -1 };
  }
  const prus = (a, b, c, d) => { const e = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(e) < 1e-9) return null; const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / e; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  /** Kvádr v perspektivě: přední svislá hrana od (x, y) do (x, Y), šířka = jak daleko se jde k úběžníkům (mm). Vrací úsečky. */
  function kvadr(U, x, y, X, Y) {
    const s = Math.max(4, Math.abs(X - x)), nahore = q => (U.u[2] ? [q[0] + (U.u[2][0] - q[0]) * ((Y - y) / (U.u[2][1] - y || 1)), q[1] + (U.u[2][1] - q[1]) * ((Y - y) / (U.u[2][1] - y || 1))] : null), sm = (q, u, d) => { const l = Math.hypot(u[0] - q[0], u[1] - q[1]); return [q[0] + (u[0] - q[0]) * Math.min(0.85, d / l), q[1] + (u[1] - q[1]) * Math.min(0.85, d / l)]; };
    const A = [x, y], B = U.u[2] ? nahore(A) : [x, Y], svis = (q, C, u) => { const d = U.u[2] || [q[0], q[1] + 1000]; return prus(q, d, C, u); }, V = [], us = (a, b) => { if (a && b) V.push([a[0], a[1], b[0], b[1]]); };
    if (U.u.length === 1) { const w = X - x || 4, C = [x + w, y], D = [x + w, Y], u = U.u[0], h = Math.abs(w) * 0.6, a2 = sm(A, u, h), t = (a2[1] - A[1]) / ((u[1] - A[1]) || 1e-9), k = Math.abs(u[1] - A[1]) > 0.5 ? t : 0.3, z = q => [q[0] + (u[0] - q[0]) * k, q[1] + (u[1] - q[1]) * k]; const R = [A, C, D, B], Z = R.map(z); for (let i = 0; i < 4; i++) { us(R[i], R[(i + 1) % 4]); us(Z[i], Z[(i + 1) % 4]); us(R[i], Z[i]); } return V; }
    const [u1, u2] = U.u, L = sm(A, u1, s), P2 = sm(A, u2, s), L2 = svis(L, B, u1), Q2 = svis(P2, B, u2), Z = prus(L, u2, P2, u1), Z2 = L2 && Q2 && prus(L2, u2, Q2, u1); us(A, B); us(A, L); us(A, P2); us(B, L2); us(B, Q2); us(L, L2); us(P2, Q2); us(L2, Z2); us(Q2, Z2); us(L, Z); us(P2, Z); us(Z, Z2); return V;
  }
  const cela = x => String(Math.round(x));
  function sestav(p, S) {
    const M = mrizka(p), { W, H, hor, u } = M, a = P.arch(p.format, p.naSirku, 'perspektivní mřížka'), HL = [], obr = S && S.obr;
    if (obr && obr.data && p.fotoTisk) { const [x, y, w, h] = fotoRam(p, obr, W, H); a.prvky.push(P.obrazek(x, y, w, h, obr.data)); }
    const po = p.sytost / 100, sm = (b, k) => { const n = parseInt(b.slice(1), 16); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(q => Math.round(255 + (q - 255) * k).toString(16).padStart(2, '0')).join(''); };
    if (p.tiskMrizky) { for (const i of [3, 2, 1, 0]) { const c = M.cary.filter(q => q[0] === i); if (c.length) a.prvky.push(P.tisk(c.flatMap(q => P.usecka(q[1], q[2], q[3], q[4])), { barva: sm(p.barevne ? BARVY[i] : '#555555', po), sila: p.sila })); } }
    if (p.carObzoru && hor > 0 && hor < H) a.prvky.push(P.tisk(P.usecka(0, hor, W, hor), { barva: sm('#444444', Math.min(1, po * 1.6)), sila: p.sila * 2 }));
    u.forEach((q, i) => { if (q[0] >= 0 && q[0] <= W && q[1] >= 0 && q[1] <= H) a.prvky.push(P.tisk([...P.usecka(q[0] - 3, q[1], q[0] + 3, q[1]), ...P.usecka(q[0], q[1] - 3, q[0], q[1] + 3), ...P.kruh(q[0], q[1], 1.6)], { barva: BARVY[i], sila: 0.3 })); });
    if (p.kresba) for (const c of p.cary) a.prvky.push(P.tisk(P.lomena(c.b), { barva: c.c, sila: c.s }));
    if (p.ram) a.prvky.push(P.tisk(P.obdelnik(6, 6, W - 12, H - 12), { barva: '#999999', sila: 0.2 }));
    if (p.zadani === 'kamera' && p.pocet > 1 && u[1][0] - u[0][0] < W * 1.05) HL.push({ uroven: 'info', text: 'Úběžníky jsou blízko sebe, kresba bude u krajů hodně zkreslená. Zmenšete zorný úhel.', pole: ['zorny'] });
    if (p.pocet > 1 && (u[0][0] - W / 2) * (u[1][0] - W / 2) >= 0) HL.push({ uroven: 'varovani', text: 'Oba úběžníky leží na stejné straně středu – pravé úhly tak nevyjdou.', pole: ['x1', 'x2'] });
    if (p.pocet > 2 && Math.abs(u[2][1] - hor) < H * 0.4) HL.push({ uroven: 'info', text: 'Třetí úběžník je blízko obzoru, svislé hrany se budou silně sbíhat.', pole: ['sklon', 'y3'] });
    const kde = q => (q[0] < 0 ? `${cela(-q[0])} mm vlevo od listu` : q[0] > W ? `${cela(q[0] - W)} mm vpravo od listu` : q[1] < 0 ? `${cela(-q[1])} mm nad listem` : q[1] > H ? `${cela(q[1] - H)} mm pod listem` : `na listu, ${cela(q[0])} mm zleva`);
    return { archy: [a], hlaseni: HL, U: M, vysledky: u.map((q, i) => [`Úběžník ${i + 1}`, kde(q), `${cela(H - q[1])} mm od spodního okraje`]).concat([['Obzor', `${cela(H - hor)} mm od spodního okraje`, 'výška vašich očí']]) };
  }
  function fotoRam(p, o, W, H) { const k = (p.fotoVyplnit ? Math.max : Math.min)(W / o.w, H / o.h), w = o.w * k, h = o.h * k; return [(W - w) / 2, (H - h) / 2, w, h]; }
  function uprav(p) { p.cary = (Array.isArray(p.cary) ? p.cary : []).slice(-1500).filter(c => c && Array.isArray(c.b) && c.b.length > 1 && c.b.every(b => Array.isArray(b) && Number.isFinite(b[0]) && Number.isFinite(b[1]))).map(c => ({ b: c.b.slice(0, 800).map(b => [Math.round(b[0] * 100) / 100, Math.round(b[1] * 100) / 100]), c: /^#[0-9a-f]{6}$/i.test(c.c) ? c.c : '#222222', s: Math.min(6, Math.max(0.1, Number(c.s) || 0.5)) })); if (!/^#[0-9a-f]{6}$/i.test(p.tuzka)) p.tuzka = '#222222'; }
  const VYCHOZI = { pocet: 2, zadani: 'kamera', format: 'A4', naSirku: true, obzor: 58, natoceni: 35, zorny: 55, sklon: 20, posun: 0, x1: -80, x2: 420, x3: 148, y3: 700, hustota: 18, paprsky: true, svislice: true, podlaha: false, dlazdice: 25, barevne: true, sytost: 35, sila: 0.18, tiskMrizky: true, carObzoru: true, ram: false, kresba: true, tuzka: '#222222', tloustka: 0.6, cary: [], fotoTisk: true, fotoVyplnit: true };
  const API = { VYCHOZI, BARVY, ubezniky, mrizka, prichyt, kvadr, sestav, uprav, orez, fotoRam };
  if (uzel) module.exports = API; else window.PERSPEKTIVA = API;
})();
