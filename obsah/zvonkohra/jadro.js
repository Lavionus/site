/* Zvonkohra – fyzika kapek a skladatel (bez DOM, test _test/zvonkohra_test.js).
   Čas se měří v celých krocích (KROK = 1/240 s, 200 kroků = 1 doba), takže stejná kapka letí pokaždé stejně a z rozmístění vzniká opakující se skladba.
   Svět: x −450…450, y 0…1000 (dolů). Prvky:
   {t:'kap', x, y, p: perioda v dobách, f: posun v půldobách} · {t:'des', x1,y1,x2,y2, m: drevo|kov|sklo|pruzina} · {t:'zvon', x, y, r} · {t:'mlyn', x, y, r, s: ±1} */
(function (koren) {
'use strict';
const KROK = 1 / 240, DOBA = 200, G = 620, RK = 7, TL = 6, SIR = 450, VYS = 1000, STUPNU = 15, DMIN = 46, DMAX = 340, MAXK = 90;
const MATERIAL = { drevo: { e: .8, nazev: 'Dřevo' }, kov: { e: .86, nazev: 'Kov' }, sklo: { e: .83, nazev: 'Sklo' }, pruzina: { e: 1.18, nazev: 'Pružina' } };
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, delka = d => Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
/* delší destička = hlubší tón */
const stupenDesky = d => Math.round((1 - clamp((Math.log(delka(d)) - Math.log(DMIN)) / (Math.log(DMAX) - Math.log(DMIN)), 0, 1)) * (STUPNU - 1)), delkaStupne = s => Math.exp(Math.log(DMAX) - s / (STUPNU - 1) * (Math.log(DMAX) - Math.log(DMIN)));
const stupenZvonu = z => Math.round(clamp((58 - z.r) / 38, 0, 1) * 9);
const uhelMlynu = (m, n) => m.s * n / DOBA * Math.PI / 4;                 // čtvrt otáčky za dvě doby

function odraz(k, nx, ny, e, vx = 0, vy = 0) { const vn = (k.vx - vx) * nx + (k.vy - vy) * ny; if (vn >= 0) return 0; k.vx -= (1 + e) * vn * nx; k.vy -= (1 + e) * vn * ny; const v = Math.hypot(k.vx, k.vy); if (v > 1150) { k.vx *= 1150 / v; k.vy *= 1150 / v; } return -vn; }
function usecka(k, x1, y1, x2, y2, tl) { const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy || 1, u = clamp(((k.x - x1) * dx + (k.y - y1) * dy) / l, 0, 1), qx = k.x - x1 - dx * u, qy = k.y - y1 - dy * u, d2 = qx * qx + qy * qy, r = RK + tl; if (d2 >= r * r) return null; const d = Math.sqrt(d2) || 1e-6; return { nx: qx / d, ny: qy / d, h: r - d, u }; }

class Hra {
  constructor(prvky) { this.prvky = prvky || []; this.n = 0; this.kapky = []; this.id = 0; }
  pust(x, y, od = -1, vx = 0) { if (this.kapky.length >= MAXK) this.kapky.shift(); const k = { id: ++this.id, x, y, vx, vy: 0, od, n: 0, klid: 0, posl: -1, kdy: -99 }; this.kapky.push(k); return k; }
  /* jeden krok; udalosti: {typ:'uder', i, sila, x, y, u, k} | {typ:'kap', i} | {typ:'voda', x} */
  krok(ud) {
    const P = this.prvky; for (let i = 0; i < P.length; i++) { const p = P[i]; if (p.t === 'kap' && (this.n + (p.p * DOBA) - (p.f || 0) * DOBA / 2) % (p.p * DOBA) === 0) { this.pust(p.x, p.y + 16, i); ud && ud.push({ typ: 'kap', i }); } }
    this.n++; for (let q = this.kapky.length - 1; q >= 0; q--) { const k = this.kapky[q]; if (this.kapka(k, ud) === false) this.kapky.splice(q, 1); }
  }
  kapka(k, ud) {
    k.vy += G * KROK; k.x += k.vx * KROK; k.y += k.vy * KROK; k.n++; const P = this.prvky; let dotek = false;
    for (let i = 0; i < P.length; i++) { const p = P[i]; let z = null, e = 1, vx = 0, vy = 0;
      if (p.t === 'des') { if (k.x < Math.min(p.x1, p.x2) - 14 || k.x > Math.max(p.x1, p.x2) + 14 || k.y < Math.min(p.y1, p.y2) - 14 || k.y > Math.max(p.y1, p.y2) + 14) continue; z = usecka(k, p.x1, p.y1, p.x2, p.y2, TL); e = MATERIAL[p.m].e; }
      else if (p.t === 'zvon') { const dx = k.x - p.x, dy = k.y - p.y, d = Math.hypot(dx, dy) || 1e-6; if (d < p.r + RK) z = { nx: dx / d, ny: dy / d, h: p.r + RK - d, u: .5 }; e = .92; }
      else if (p.t === 'mlyn') { const dx = k.x - p.x, dy = k.y - p.y; if (dx * dx + dy * dy > (p.r + 14) * (p.r + 14)) continue; const a = uhelMlynu(p, this.n), w = p.s * Math.PI / 4 / (DOBA * KROK); for (let j = 0; j < 2; j++) { const c = Math.cos(a + j * Math.PI / 2) * p.r, s = Math.sin(a + j * Math.PI / 2) * p.r, y = usecka(k, p.x - c, p.y - s, p.x + c, p.y + s, 4); if (y && (!z || y.h > z.h)) z = y; } if (z) { vx = -w * dy; vy = w * dx; } e = .62; }
      if (!z) continue; k.x += z.nx * z.h; k.y += z.ny * z.h; dotek = true; const sila = odraz(k, z.nx, z.ny, e, vx, vy); if (sila > 34 && (k.posl !== i || k.n - k.kdy > 12)) { ud && ud.push({ typ: 'uder', i, sila, x: k.x - z.nx * RK, y: k.y - z.ny * RK, u: z.u, k }); k.posl = i; k.kdy = k.n; } else if (k.posl === i) k.kdy = k.n;
    }
    k.klid = dotek && Math.hypot(k.vx, k.vy) < 60 ? k.klid + 1 : Math.max(0, k.klid - 1); if (k.klid > 260 || k.n > 240 * 40) return false;
    if (k.y > (this.dno || VYS + 40)) { ud && ud.push({ typ: 'voda', x: k.x, sila: k.vy }); return false; } return Math.abs(k.x) < 2600 && k.y > -3000;
  }
}

/* ---------- skladatel: destičky pokládá do dráhy kapky tak, aby se jich dotkla přesně na dobu ---------- */
const RYTMY = { klid: [[2, 5], [3, 3], [4, 2]], houpani: [[2, 3], [1, 2], [3, 3]], tanec: [[1, 4], [2, 4], [3, 1]] };   // [délka v půldobách, váha]
function sloz(R, o = {}) { let nej = [], sk = -1; for (let i = 0; i < 6; i++) { const p = slozJednu(R, o), k = p.filter(q => q.t === 'kap').length, s = k * 100 + p.length; if (s > sk) { sk = s; nej = p; } if (k >= (o.hlasu || 3)) break; } return nej; }
function slozJednu(R, o) {
  const mat = o.mat || ['drevo', 'kov', 'sklo'], hlasu = o.hlasu || 3, prvky = [], vaz = RYTMY[o.rytmus] || RYTMY.houpani, los = v => { let s = v.reduce((a, b) => a + b[1], 0) * R(); for (const [x, w] of v) if ((s -= w) <= 0) return x; return v[0][0]; };
  const xs = hlasu === 1 ? [0] : hlasu === 2 ? [-190, 190] : hlasu === 3 ? [-270, 0, 270] : [-320, -110, 110, 320];
  const pas = hlasu === 1 ? 400 : 480 / hlasu + 10, nejm = hlasu > 2 ? 3 : 1;                                // hlasy se drží ve svém pásu, ať si nekříží cestu
  for (let h = 0; h < hlasu; h++) for (let pokus = 0; pokus < 30; pokus++) {
    const zal = prvky.length, kap = { t: 'kap', x: Math.round(xs[h] + (R() - .5) * 90), y: Math.round(36 + R() * 50), p: [4, 4, 8, 6][Math.floor(R() * (hlasu > 2 ? 3 : 4))], f: h ? Math.floor(R() * 4) * 2 % 8 : 0 }; prvky.push(kap); let st = 4 + Math.floor(R() * 7), m = mat[(h + Math.floor(R() * 2)) % mat.length], uderu = 0, stav = { x: kap.x, y: kap.y + 16, vx: 0, vy: 0, n: 0 };
    for (let d = 0; d < 13; d++) { let ok = false; for (let q = 0; q < 44 && !ok; q++) {
      const kr = (d ? los(vaz) + (q < 22 && stav.y < 90 + d * 75 ? 1 : 0) : 1 + Math.floor(R() * 2)) * DOBA / 2 + (Math.round(stav.n / 100) * 100 - stav.n), s2 = clamp(st + Math.round((R() - .5) * 5) || st, nejm, STUPNU - 2), L = delkaStupne(s2), k = let_(stav, kr); if (!k || k.y > 905 || k.y < 60 || Math.abs(k.x) > 400 || Math.abs(k.x - xs[h]) > pas) continue;
      const v = Math.hypot(k.vx, k.vy); if (v < 130) continue; const od = k.x - xs[h], kam = od > pas * .4 || k.x > 260 ? -1 : od < -pas * .4 || k.x < -260 ? 1 : R() < .5 ? -1 : 1, sm = -Math.PI / 2 + kam * (.08 + R() * (hlasu > 2 ? .34 : .5)), ix = k.vx / v, iy = k.vy / v; let nx = Math.cos(sm) - ix, ny = Math.sin(sm) - iy; const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl; if (ny > -.55) continue;
      const cx = k.x - nx * (RK + TL - .5), cy = k.y - ny * (RK + TL - .5), pos = (R() - .5) * L * .4, des = { t: 'des', x1: Math.round((cx - ny * (pos - L / 2)) * 10) / 10, y1: Math.round((cy + nx * (pos - L / 2)) * 10) / 10, x2: Math.round((cx - ny * (pos + L / 2)) * 10) / 10, y2: Math.round((cy + nx * (pos + L / 2)) * 10) / 10, m };
      if (Math.max(Math.abs(des.x1), Math.abs(des.x2)) > 445 || Math.max(des.y1, des.y2) > 960) continue; if (prvky.some(p => blizko(p, des))) continue; prvky.push(des); const po = platna(prvky, zal, d + 1); if (!po) { prvky.pop(); continue; }
      stav = po; st = s2; uderu++; ok = true; } if (!ok) break; }
    let hotovo = false; while (uderu >= (o.min || 5) && !(hotovo = vsePlati(prvky))) { prvky.pop(); uderu--; } if (hotovo) break; prvky.length = zal; }
  return prvky;
}
function let_(s, kr) { const k = { ...s }; for (let i = 0; i < kr; i++) { k.vy += G * KROK; k.x += k.vx * KROK; k.y += k.vy * KROK; if (k.y > 1000) return null; } return k; }
const bodUsecka = (x, y, d) => { const dx = d.x2 - d.x1, dy = d.y2 - d.y1, u = clamp(((x - d.x1) * dx + (y - d.y1) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - d.x1 - dx * u, y - d.y1 - dy * u); };
function blizko(p, d) { if (p.t === 'kap') return bodUsecka(p.x, p.y, d) < 34; if (p.t !== 'des') return bodUsecka(p.x, p.y, d) < p.r + 24; const s = (a, b, c, e, f, g) => (c - a) * (g - b) - (e - b) * (f - a); const kr = s(p.x1, p.y1, p.x2, p.y2, d.x1, d.y1) * s(p.x1, p.y1, p.x2, p.y2, d.x2, d.y2) < 0 && s(d.x1, d.y1, d.x2, d.y2, p.x1, p.y1) * s(d.x1, d.y1, d.x2, d.y2, p.x2, p.y2) < 0; return kr || Math.min(bodUsecka(p.x1, p.y1, d), bodUsecka(p.x2, p.y2, d), bodUsecka(d.x1, d.y1, p), bodUsecka(d.x2, d.y2, p)) < 25; }
/* proletí jedna kapka z kapátka i přes destičky v pořadí, v jakém byly položené? vrací kroky úderů */
function drahaKapky(prvky, i) { const h = new Hra(prvky), k = h.pust(prvky[i].x, prvky[i].y + 16, i), u = []; for (let n = 0; n < 240 * 30; n++) { const e = []; h.n++; const ok = h.kapka(k, e); for (const x of e) if (x.typ === 'uder') u.push({ i: x.i, n: k.n, sila: x.sila, po: { x: k.x, y: k.y, vx: k.vx, vy: k.vy, n: k.n } }); if (ok === false) return { u, konec: true }; } return { u, konec: false }; }
function platna(prvky, i, kolik) { const { u } = drahaKapky(prvky, i); for (let j = 0; j < kolik; j++) if (!u[j] || u[j].i !== i + 1 + j) return null; if (u.length !== kolik) return null; const po = u[kolik - 1].po, z = po.n % 100; return Math.min(z, 100 - z) <= 2 ? po : null; }
const vsePlati = prvky => prvky.every((p, i) => { if (p.t !== 'kap') return true; const { u, konec } = drahaKapky(prvky, i); let j = i + 1; for (const q of u) { if (q.i !== j) return false; j++; } return konec && (!prvky[j] || prvky[j].t === 'kap'); });

/* ---------- uložení ---------- */
const DR = ['kap', 'des', 'zvon', 'mlyn'], MA = Object.keys(MATERIAL);
function doTextu(s) { const z = v => Math.round(v), r = s.prvky.map(p => [DR.indexOf(p.t), ...(p.t === 'kap' ? [z(p.x), z(p.y), p.p, p.f || 0] : p.t === 'des' ? [z(p.x1 * 10), z(p.y1 * 10), z(p.x2 * 10), z(p.y2 * 10), MA.indexOf(p.m)] : p.t === 'zvon' ? [z(p.x), z(p.y), z(p.r)] : [z(p.x), z(p.y), z(p.r), p.s])].join('.')); return ['1', s.stupnice, s.zaklad, s.tempo, ...r].join('_').replace(/-/g, 'm'); }
function zTextu(t) { const c = String(t).split('_'); if (c[0] !== '1' || c.length < 4 || c.length > 304) return null; const s = { stupnice: c[1], zaklad: +c[2], tempo: +c[3], prvky: [] }; if (!/^[a-zA-Z]{2,12}$/.test(s.stupnice) || !(s.zaklad >= 36 && s.zaklad <= 72) || !(s.tempo >= 30 && s.tempo <= 160)) return null; for (const x of c.slice(4)) { const a = x.replace(/m/g, '-').split('.').map(Number), v = (n, m) => Number.isFinite(a[n]) && Math.abs(a[n]) <= m; if (!v(1, 20000) || !v(2, 20000)) return null; const t = DR[a[0]]; let p; if (t === 'kap' && [1, 2, 3, 4, 6, 8, 12, 16].includes(a[3]) && v(4, 32) && a[4] >= 0) p = { t, x: a[1], y: a[2], p: a[3], f: a[4] }; else if (t === 'des' && v(3, 20000) && v(4, 20000) && MA[a[5]]) p = { t, x1: a[1] / 10, y1: a[2] / 10, x2: a[3] / 10, y2: a[4] / 10, m: MA[a[5]] }; else if (t === 'zvon' && a[3] >= 18 && a[3] <= 62) p = { t, x: a[1], y: a[2], r: a[3] }; else if (t === 'mlyn' && a[3] >= 30 && a[3] <= 130 && Math.abs(a[4]) === 1) p = { t, x: a[1], y: a[2], r: a[3], s: a[4] }; else return null; s.prvky.push(p); } return s; }
koren.ZVONKOHRA = { Hra, sloz, slozJednu, drahaKapky, doTextu, zTextu, stupenDesky, stupenZvonu, delkaStupne, delka, uhelMlynu, bodUsecka, blizko, clamp, MATERIAL, RYTMY, KROK, DOBA, RK, TL, SIR, VYS, DMIN, DMAX, STUPNU, MAXK };
if (typeof module !== 'undefined') module.exports = koren.ZVONKOHRA;
})(typeof window !== 'undefined' ? window : globalThis);
