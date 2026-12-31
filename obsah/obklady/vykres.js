/* Kladečský plán – archy k tisku a výkresy (bez DOM). Archy a prvky popisuje papir2d/vystup.js (PAPIR): mm, osa y dolů.
   listy(projekt, rozlozeni, nakup, volby) → [arch…]; kartaKusu() a kartaDlazdice() kreslí i náhledy ve stránce. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const O = uzel ? require('./jadro.js') : window.OBKLADY;
  const P = uzel ? require('../papir2d/vystup.js') : window.PAPIR, MI = uzel ? require('./mistnost.js') : window.OBKLADY_MISTNOST;
  const { tisk, text, lomena, usecka, obdelnik } = P;
  const jaz = () => !uzel && window.I18N;
  const c1 = v => { const x = Math.round(v * 10) / 10; return jaz() ? I18N.cislo(x) : String(x).replace('.', ','); };   // eslint-disable-line no-undef
  const cis = (v, d) => { const x = +v.toFixed(d); return jaz() ? I18N.cislo(x, { minimumFractionDigits: d, maximumFractionDigits: d }) : v.toFixed(d).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' '); };   // eslint-disable-line no-undef
  const uz = (x, y, t, vel, o) => text(x, y, t, vel, Object.assign({ uziv: true }, o));   // čísla a názvy od uživatele se nepřekládají
  const tr = s => (jaz() && I18N.preloz ? I18N.preloz(s) : s);   // eslint-disable-line no-undef
  const SIRKA = 0.52;           // přibližná šířka znaku Liberation Sans vůči velikosti písma
  const zkrat = (s, n) => (s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : s);
  const MERITKA = [5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 125, 150, 200, 250, 500, 1000];
  const BARVA = { cara: '#30363c', rez: '#e9d9b8', uzky: '#f0b4a8', otvor: '#ffffff', kota: '#1f4e8c', slabe: '#7a828a' };

  function svetli(b, k) { const n = parseInt(b.slice(1), 16), f = s => Math.round(((n >> s) & 255) * (1 - k) + 255 * k); return '#' + [16, 8, 0].map(s => f(s).toString(16).padStart(2, '0')).join(''); }
  /** Těžiště největšího kusu, a když leží mimo tvar (L, U), bod nejdál od hran. */
  function misto(K) {
    const R = K[0], b = O.box(R), st = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]; if (K.length === 1 && R.length <= 4 && O.uvnitr(st, R)) { if (R.length === 4) return st; return [R.reduce((s, q) => s + q[0], 0) / R.length, R.reduce((s, q) => s + q[1], 0) / R.length]; }
    let nej = st, nd = -1; const N = 12;
    for (let i = 1; i < N; i++) for (let j = 1; j < N; j++) {
      const q = [b[0] + (b[2] - b[0]) * i / N, b[1] + (b[3] - b[1]) * j / N]; if (!K.reduce((v, Q) => v !== O.uvnitr(q, Q), false)) continue;
      let m = Infinity; for (const Q of K) for (let k = 0; k < Q.length; k++) { const a = Q[k], c = Q[(k + 1) % Q.length], x = c[0] - a[0], y = c[1] - a[1], t = O.cl(((q[0] - a[0]) * x + (q[1] - a[1]) * y) / (x * x + y * y || 1), 0, 1); m = Math.min(m, Math.hypot(q[0] - a[0] - t * x, q[1] - a[1] - t * y)); }
      m -= 0.02 * Math.hypot(q[0] - st[0], q[1] - st[1]); if (m > nd) { nd = m; nej = q; }
    }
    return nej;
  }

  /* ---------- kóty ---------- */
  function kota(A, x1, y1, x2, y2, od, t, o = {}) { // od = odsazení kolmo (doprava ve směru 1 → 2 je kladné)
    const L = Math.hypot(x2 - x1, y2 - y1); if (L < 0.2) return;
    const ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy, ny = ux; if (o.volno) { let g = Math.atan2(uy, ux); if (g > Math.PI / 2 - 1e-4) g -= Math.PI; else if (g < -Math.PI / 2 - 1e-4) g += Math.PI; if ((Math.sin(g) * nx - Math.cos(g) * ny) * od < 0) od = Math.sign(od) * Math.max(Math.abs(od), (o.vel || 2.5) + 1.2); } // text mezi kusem a čarou potřebuje místo
    const a = [x1 + nx * od, y1 + ny * od], b = [x2 + nx * od, y2 + ny * od], s = { barva: BARVA.kota, sila: 0.13 }, z = Math.sign(od) || 1, chce = o.vel || 2.5, vejde = (L - 0.2) / (t.length * SIRKA), vel = vejde < chce && vejde >= Math.max(1.5, chce * 0.6) ? vejde : chce;   // popisek se radši zmenší, než aby vyjel do sousední kóty
    A.push(tisk([['M', x1 + nx * z, y1 + ny * z], ['L', a[0] + nx * z, a[1] + ny * z], ['M', x2 + nx * z, y2 + ny * z], ['L', b[0] + nx * z, b[1] + ny * z], ['M', a[0], a[1]], ['L', b[0], b[1]]], s));
    for (const q of [a, b]) A.push(tisk([['M', q[0] - 0.8 * (ux + nx), q[1] - 0.8 * (uy + ny)], ['L', q[0] + 0.8 * (ux + nx), q[1] + 0.8 * (uy + ny)]], { barva: BARVA.kota, sila: 0.25 }));
    let u = Math.atan2(uy, ux) * 180 / Math.PI; if (u > 89.99) u -= 180; else if (u < -90.01) u += 180;
    const w = t.length * vel * SIRKA, m = L >= w ? 0 : ((L + w) / 2 + 1.2) * (o.stred && ((a[0] + b[0]) / 2 - o.stred[0]) * ux + ((a[1] + b[1]) / 2 - o.stred[1]) * uy < 0 ? -1 : 1),   // dlouhý popisek vyjede ven od středu kusu
      st = [(a[0] + b[0]) / 2 + ux * m, (a[1] + b[1]) / 2 + uy * m], h = u * Math.PI / 180;
    const c = Math.cos(h), s1 = Math.sin(h), bod = (p, q) => [st[0] + p * c - q * s1, st[1] + p * s1 + q * c], popis = uz(st[0] + s1 * 0.8, st[1] - c * 0.8, t, vel, { kotva: 'middle', uhel: Math.round(u * 100) / 100, barva: BARVA.kota });
    if (!A.popisy) { A.push(popis); return; }   // v plánu jdou popisky až nakonec a s bílým podkladem, jinak je přeškrtnou vynášecí čáry dalšího řetězce
    A.podklady.push(tisk(lomena([bod(-w / 2, -0.3), bod(w / 2, -0.3), bod(w / 2, -0.8 - vel * 0.75), bod(-w / 2, -0.8 - vel * 0.75)], true), { vypln: '#ffffff', barva: '#ffffff', sila: 0.01 })); A.popisy.push(popis);
  }
  /** Řetězec kót: body na ose; krátké úseky střídají výšku popisku přirozeně podle kota(). */
  function retez(A, B, f, od, vel) { for (let i = 0; i + 1 < B.length; i++) if (B[i + 1] - B[i] > 0.5) { const p = f(B[i]), q = f(B[i + 1]); kota(A, p[0], p[1], q[0], q[1], od, c1(B[i + 1] - B[i]), { vel }); } }

  /* ---------- plán plochy ---------- */
  /** Prvky plánu v poměru k = mm papíru na mm skutečnosti; T = převod bodu na papír. */
  function plan(p, mats, R, T, k, o = {}) {
    const A = [], cesta = K => K.flatMap(Q => lomena(Q.map(q => T(q[0], q[1])), true));
    A.push(tisk(lomena(p.body.map(q => T(q[0], q[1])), true), { vypln: '#d5d8da', sila: 0.01, barva: '#d5d8da' }));
    for (const d of R.dlazdice) for (const c of d.kusy) A.push(tisk(cesta(c.O), { vypln: d.cela ? svetli(d.m.barva, 0.45) : c.uzky ? BARVA.uzky : BARVA.rez, barva: BARVA.cara, sila: 0.12 }));
    for (const t of p.otvory) {
      const c = t.tvar === 'kruh' ? P.kruh(...T(t.x, t.y), t.r * k) : lomena(O.obrysOtvoru(t).map(q => T(q[0], q[1])), true);
      A.push(tisk(c, { vypln: BARVA.otvor, barva: '#000000', sila: 0.3 }));
      if (t.tvar !== 'kruh') { const a = T(t.x, t.y + t.h), w = t.w * k, h = t.h * k, n = tr(O.nazevOtvoru(t)), v = Math.min(3, h * 0.3, w / (n.length * SIRKA + 1)); if (v > 1.3) { A.push(uz(a[0] + w / 2, a[1] + h / 2, n, v, { kotva: 'middle', barva: BARVA.slabe })); if (h > v * 3.4) A.push(uz(a[0] + w / 2, a[1] + h / 2 + v * 1.25, `${c1(t.w)} × ${c1(t.h)}`, v * 0.85, { kotva: 'middle', barva: BARVA.slabe })); } }
    }
    for (const c of obrysyCasti(p, mats, R)) A.push(tisk(lomena(c.R.map(q => T(q[0], q[1])), true), c.dil ? { vypln: '#5b646b', barva: '#5b646b', sila: 0.05 } : { barva: '#7b3f98', sila: 0.4 }));
    for (const l of o.listy || []) { const a = T(...l.a), b = T(...l.b); A.push(tisk(usecka(a[0], a[1], b[0], b[1]), { barva: '#e07b00', sila: 0.8 })); }
    A.push(tisk(lomena(p.body.map(q => T(q[0], q[1])), true), { barva: '#000000', sila: 0.45 }));
    const L = o.linka === false ? null : MI.linka(p, mats, R); if (L && !L.cela) { const b = O.box(p.body), m = T(b[0], L.y), n = T(b[2], L.y); A.push(tisk(usecka(m[0], m[1], n[0], n[1]), { barva: '#c62828', sila: 0.35, carka: '3 1 0.8 1' })); }
    if (o.cisla !== false) for (const d of R.dlazdice) if (!d.cela) for (const c of d.kusy) {
      const s = misto(c.O), b = O.box(c.O[0]), w = (b[2] - b[0]) * k, h = (b[3] - b[1]) * k, t = String(c.cislo), q = T(s[0], s[1]), nastojato = w < t.length * 2.4 * SIRKA && h > w;
      const v = Math.min(o.vel || 2.7, (nastojato ? w : h) * 0.8, (nastojato ? h : w) / (t.length * SIRKA + 0.3)); if (v < 1) continue;
      A.push(nastojato ? uz(q[0] + v * 0.35, q[1], t, v, { kotva: 'middle', uhel: -90 }) : uz(q[0], q[1] + v * 0.35, t, v, { kotva: 'middle' }));
    }
    return A;
  }
  /** Obrysy pásů a zón a plochy dilatačních spár, oříznuté na plochu. */
  function obrysyCasti(p, mats, R) {
    if (R.chyba || (!(p.pasy || []).length && !(p.dilatace || []).length)) return []; const V = [], b = O.box(p.body), Z = O.zlomy(p, mats), ob = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], B = [O.plochaKruhu(p.body) > 0 ? p.body : p.body.slice().reverse()];
    const pridej = (K, o) => { for (const S of O.prunikTvaru(B, [K])) V.push(Object.assign({ R: S[0] }, o)); };
    for (const k of Z.y) if (k.z) pridej(ob(b[0], k.y, b[2], k.y + k.z.h), { z: k.z }); for (const z of p.pasy || []) if (z.druh === 'zona') pridej(ob(...O.zonaBox(p, mats, z, Z)), { z });
    for (const o of ['x', 'y']) for (const k of Z[o]) if (k.d) pridej(o === 'x' ? ob(k.od, b[1], k.do, b[3]) : ob(b[0], k.od, b[2], k.do), { dil: k.d }); return V;
  }
  /** zac = bod, od kterého se pokládá (jen šikmé a proplétané vzory), od levého dolního rohu plochy. */
  function kotyPlanu(cil, p, mats, R, T, zac) {
    const A = Object.assign([], { popisy: [], podklady: [] });
    const b = O.box(p.body), G = R.G, kr = O.kraje(p, mats, G), dole = T(b[0], b[1])[1], vlevo = T(b[0], b[1])[0];
    let y = 6, x = -6;
    const fx = v => [T(v, 0)[0], dole], fy = v => [vlevo, T(0, v)[1]];
    const osa = (q, f, kde) => { // první dořez, celé dlaždice, poslední dořez
      const z = q.prvni, k = q.prvni + q.n * q.t - p.spara; const c = (a, e, t) => { const m = f(a), n = f(e); kota(A, m[0], m[1], n[0], n[1], kde, t); };
      if (q.dorezZac) c(q.od, q.od + q.dorezZac, c1(q.dorezZac)); if (q.n) c(z, k, `${q.n} × ${c1(q.t - p.spara)} + ${tr('spáry')} = ${c1(k - z)}`.replace(/^1 × .* = /, '')); if (q.dorezKon) c(q.po - q.dorezKon, q.po, c1(q.dorezKon));
    };
    if (kr && kr.xs.length) { for (const q of kr.xs) osa(q, fx, y); y += 6; }
    if (kr && kr.ys.length) { for (const q of kr.ys) osa(q, fy, x); for (const k of kr.pasy) { const m = fy(k.y), n = fy(k.y + k.z.h); kota(A, m[0], m[1], n[0], n[1], x, c1(k.z.h)); } x -= 6; }
    if (!kr && zac) { // šikmé a proplétané vzory: roh první celé dlaždice, stejný bod má i postup kladení
      const nej = [b[0] + zac.x, b[1] + zac.y]; { const s = T(nej[0], nej[1]), c = { barva: '#c62828', sila: 0.3 }; A.push(tisk([['M', s[0] - 4, s[1]], ['L', s[0] + 4, s[1]], ['M', s[0], s[1] - 4], ['L', s[0], s[1] + 4]], c), tisk(P.kruh(s[0], s[1], 1.8), c)); retez(A, [b[0], nej[0], b[2]], fx, y, 2.5); retez(A, [b[1], nej[1], b[3]], fy, x, 2.5); y += 6; x -= 6; }
    }
    const ot = p.otvory.filter(o => (o.tvar === 'kruh' ? true : o.w < b[2] - b[0]));
    const X = [b[0], b[2]], Y = [b[1], b[3]], Li = MI.linka(p, mats, R); if (Li && !Li.cela) Y.push(Li.y);
    for (const c of obrysyCasti(p, mats, R)) { const q = O.box(c.R); if (c.dil) (c.dil.osa === 'x' ? X : Y).push((c.dil.osa === 'x' ? q[0] + q[2] : q[1] + q[3]) / 2); else { Y.push(q[1], q[3]); if (c.z.druh === 'zona') X.push(q[0], q[2]); } }
    for (const o of ot) if (o.tvar === 'kruh') { X.push(o.x); Y.push(o.y); } else { X.push(o.x, o.x + o.w); Y.push(o.y, o.y + o.h); }
    for (const q of p.body) { X.push(q[0]); Y.push(q[1]); }
    const ciste = (V, a, z) => [...new Set(V.filter(v => v >= a && v <= z).map(v => Math.round(v * 10) / 10))].sort((m, n) => m - n).filter((v, i, W) => !i || v - W[i - 1] > 0.6);
    const cx = ciste(X, b[0], b[2]), cy = ciste(Y, b[1], b[3]);
    if (cx.length > 2) { retez(A, cx, fx, y, 2.3); y += 6; } if (cy.length > 2) { retez(A, cy, fy, x, 2.3); x -= 6; }
    retez(A, [b[0], b[2]], fx, y, 2.8); retez(A, [b[1], b[3]], fy, x, 2.8);
    cil.push(...A, ...A.podklady, ...A.popisy);
  }

  /* ---------- karty kusů ---------- */
  /** Řezaný kus v obrysu své dlaždice s rozměry; vejde se do w × h. */
  function kartaKusu(t, x0, y0, w, h, o = {}) {
    const A = [], k0 = t.kus, a = t.a, b = t.b, okr = o.okraj == null ? 7 : o.okraj, k = Math.min((w - 2 * okr) / a, (h - 2 * okr) / b), X = x0 + (w - a * k) / 2, Y = y0 + (h - b * k) / 2, T = (x, y) => [X + x * k, Y + (b - y) * k];
    const obr = t.m.tvar === 'sestihran' ? [[a / 2, 0], [a, b / 4], [a, 3 * b / 4], [a / 2, b], [0, 3 * b / 4], [0, b / 4]] : [[0, 0], [a, 0], [a, b], [0, b]];
    A.push(tisk(lomena(obr.map(q => T(q[0], q[1])), true), { barva: '#9aa1a7', sila: 0.15, carka: '1.2 0.9' }));
    A.push(tisk(k0.L.flatMap(Q => lomena(Q.map(q => T(q[0], q[1])), true)), { vypln: k0.uzky ? BARVA.uzky : BARVA.rez, barva: '#000000', sila: 0.3 }));
    const vel = o.vel || 2.4, Z = k0.L[0], kul = k0.kruhy || [];
    if (k0.druh === 'rovny' || (k0.druh === 'kruh' && Z.length === 4 && t.m.tvar !== 'sestihran')) {
      const q = T(k0.lx, k0.ly), r = T(k0.lx + k0.w, k0.ly + k0.h);
      kota(A, q[0], q[1], r[0], q[1], 2.8, c1(k0.w), { vel, volno: 1 }); kota(A, q[0], q[1], q[0], r[1], -2.8, c1(k0.h), { vel });
    } else for (let i = 0; i < Z.length; i++) { // délky hran, kromě obloučků od kulatých otvorů
      const m = Z[i], n = Z[(i + 1) % Z.length], L = Math.hypot(n[0] - m[0], n[1] - m[1]); if (kul.some(c => Math.abs(Math.hypot(m[0] - c.x, m[1] - c.y) - c.r) < 0.6 && Math.abs(Math.hypot(n[0] - c.x, n[1] - c.y) - c.r) < 0.6)) continue;
      if (L * k < 1.2 && L < 4) continue;
      const s = T(m[0], m[1]), e = T(n[0], n[1]); kota(A, s[0], s[1], e[0], e[1], 2.8, c1(L), { vel, volno: 1, stred: T(k0.lx + k0.w / 2, k0.ly + k0.h / 2) });
    }
    const otevreny = c => Z.some(q => Math.abs(Math.hypot(q[0] - c.x, q[1] - c.y) - c.r) < 0.6), po = kul.filter(c => !otevreny(c)).sort((q, w) => q.x - w.x);   // výřez na hraně určují zbylé délky hran a průměr, jeho střed může ležet i mimo dlaždici
    const S = { barva: BARVA.kota, sila: 0.12, carka: '1 0.7' }, kriz = s => A.push(tisk([['M', s[0] - 1.2, s[1]], ['L', s[0] + 1.2, s[1]], ['M', s[0], s[1] - 1.2], ['L', s[0], s[1] + 1.2]], { barva: BARVA.kota, sila: 0.15 }));
    // průměry: stejné otvory v jedné výšce mají jeden společný popisek; vybere se místo, kde nic nepřekrývá
    const [hx, hy] = T(k0.lx, k0.ly + k0.h), [px, dy] = T(k0.lx + k0.w, k0.ly), v9 = vel * 0.9, plno = kul.map(c => { const s = T(c.x, c.y), r = c.r * k; return [s[0] - r, s[1] - r, s[0] + r, s[1] + r]; });
    const prumery = () => {
      const sk = []; for (const c of kul.slice().sort((q, w) => q.x - w.x)) { const g = sk.find(q => Math.abs(q[0].y - c.y) < 1 && Math.abs(q[0].r - c.r) < 0.1); if (g) g.push(c); else sk.push([c]); }
      for (const g of sk) {
        const t = (g.length > 1 ? g.length + '× ' : '') + 'Ø ' + c1(2 * g[0].r), tw = t.length * v9 * SIRKA, s = T((g[0].x + g[g.length - 1].x) / 2, g[0].y), rr = g[0].r * k, dl = (g[g.length - 1].x - g[0].x) * k / 2, vx = x => O.cl(x, Math.min(hx + tw / 2 + 0.4, (hx + px) / 2), Math.max(px - tw / 2 - 0.4, (hx + px) / 2));
        const M = [[vx(s[0]), s[1] + rr + v9 + 0.3], [vx(s[0]), s[1] - rr - 0.7], [vx(s[0] - dl - rr - tw / 2 - 0.6), s[1] + v9 * 0.35], [vx(s[0] + dl + rr + tw / 2 + 0.6), s[1] + v9 * 0.35], [vx(s[0] - dl - rr - tw / 2), s[1] + rr + v9], [vx(s[0] - dl - rr - tw / 2), s[1] - rr], [vx(s[0] + dl + rr + tw / 2), s[1] + rr + v9], [vx(s[0] + dl + rr + tw / 2), s[1] - rr]];
        const cena = q => { const b = [q[0] - tw / 2, q[1] - v9 * 0.75, q[0] + tw / 2, q[1] + 0.2]; return plno.reduce((n, p) => n + Math.max(0, Math.min(b[2], p[2]) - Math.max(b[0], p[0])) * Math.max(0, Math.min(b[3], p[3]) - Math.max(b[1], p[1])), 0) + 5 * Math.max(0, hy - b[1], b[3] - dy + 0.3); };
        const q = M.reduce((a, c) => (cena(c) < cena(a) - 0.05 ? c : a)); plno.push([q[0] - tw / 2, q[1] - v9 * 0.75, q[0] + tw / 2, q[1] + 0.2]); A.push(uz(q[0], q[1], t, v9, { kotva: 'middle', barva: BARVA.kota }));
      }
    };
    if (Z.length === 4 && t.m.tvar !== 'sestihran') { // otvory uvnitř obdélníku: středy řetězem nahoře a vpravo, mimo kus
      const uk = (V, m) => [...new Set(V.map(v => Math.round(v * 10) / 10))].sort((q, w) => q - w).filter((v, i, W) => !i || v - W[i - 1] > m), X1 = k0.lx + k0.w, Y1 = k0.ly + k0.h;
      for (const c of po) { const s = T(c.x, c.y), n = T(c.x, Y1), v = T(X1, c.y); A.push(tisk(usecka(s[0], s[1], n[0], n[1]), S), tisk(usecka(s[0], s[1], v[0], v[1]), S)); kriz(s); }
      if (po.length) { const ny = T(0, Y1)[1], vx = T(X1, 0)[0]; retez(A, uk([k0.lx].concat(po.map(c => c.x), X1), 0.6), v => [T(v, 0)[0], ny], -2.8, vel * 0.9); retez(A, uk([k0.ly].concat(po.map(c => c.y), Y1), 0.6), v => [vx, T(0, v)[1]], 2.8, vel * 0.9); }
      prumery(); return A;
    }
    po.forEach((c, i) => {
      const pr = po.slice(0, i).reverse().find(q => Math.abs(q.y - c.y) < 1), od = pr ? pr.x : k0.lx;
      const s = T(c.x, c.y), v = T(od, c.y), d = T(c.x, k0.ly); kriz(s);
      if (c.x - od > 0.5) { A.push(tisk(usecka(v[0], v[1], s[0], s[1]), S)); const x = (v[0] + s[0]) / 2 - (pr ? 0 : c.r * k / 2), w = c1(c.x - od).length * v9 * SIRKA / 2; plno.push([x - w, s[1] - 0.6 - v9 * 0.75, x + w, s[1]]); A.push(uz(x, s[1] - 0.6, c1(c.x - od), v9, { kotva: 'middle', barva: BARVA.kota })); }
      if (!pr && c.y - k0.ly > 0.5) { A.push(tisk(usecka(d[0], d[1], s[0], s[1]), S)); const vlevo = s[0] > (hx + px) / 2, w = c1(c.y - k0.ly).length * v9 * SIRKA, x = s[0] + (vlevo ? -0.7 : 0.7), y = (d[1] + s[1] + c.r * k) / 2 + 0.8; plno.push([vlevo ? x - w : x, y - v9 * 0.75, vlevo ? x : x + w, y]); A.push(uz(x, y, c1(c.y - k0.ly), v9, { kotva: vlevo ? 'end' : 'start', barva: BARVA.kota })); }
    });
    prumery();
    return A;
  }
  /** Jedna dlaždice ze zásoby s vyznačenými kusy, které se z ní nařežou. */
  function kartaDlazdice(z, x0, y0, w, h) {
    const A = [], k = Math.min(w / z.a, h / z.b), X = x0 + (w - z.a * k) / 2, Y = y0 + (h - z.b * k) / 2, T = (x, y) => [X + x * k, Y + (z.b - y) * k];
    const obr = z.m.tvar === 'sestihran' ? [[z.a / 2, 0], [z.a, z.b / 4], [z.a, 3 * z.b / 4], [z.a / 2, z.b], [0, 3 * z.b / 4], [0, z.b / 4]] : [[0, 0], [z.a, 0], [z.a, z.b], [0, z.b]];
    A.push(tisk(lomena(obr.map(q => T(q[0], q[1])), true), { vypln: '#eceeef', barva: '#000000', sila: 0.25 }));
    for (const u of z.kusy) {
      A.push(tisk(u.O.flatMap(Q => lomena(Q.map(q => T(q[0], q[1])), true)), { vypln: u.k.uzky ? BARVA.uzky : BARVA.rez, barva: '#000000', sila: 0.2 }));
      const s = misto(u.O), q = T(s[0], s[1]), t = u.k.znacka || String(u.k.cislo), bw = (u.box[2] - u.box[0]) * k, bh = (u.box[3] - u.box[1]) * k, nast = bw < t.length * 2.6 * SIRKA && bh > bw, v = Math.min(3, (nast ? bw : bh) * 0.8, (nast ? bh : bw) / (t.length * SIRKA + 0.3)); if (v < 0.8) continue;
      A.push(nast ? uz(q[0] + v * 0.35, q[1], t, v, { kotva: 'middle', uhel: -90 }) : uz(q[0], q[1] + v * 0.35, t, v, { kotva: 'middle' }));
    }
    return A;
  }
  const DRUHY = { rovny: 'rovný řez', vyrez: 'výřez', sikmy: 'šikmý řez', kruh: 'kulatý otvor' };
  const popisVzoru = (p, mats) => { const m = O.podleId(mats, p.mat), s = m.tvar === 'sestihran' ? 'Šestihran' : O.VZORY[p.vzor].nazev; return tr(s) + (p.vzor === 'vazba' && m.tvar !== 'sestihran' ? ` ${c1(p.posun)} %` : '') + (p.uhel ? `, ${c1(p.uhel)}°` : ''); };
  const popisDlazdice = m => (m.tvar === 'sestihran' ? `Ø ${c1(m.a)}` : `${c1(m.a)} × ${c1(m.b)}`) + ` × ${c1(m.tl)} mm`;

  /* ---------- listy ---------- */
  const OKR = 8, PATA = 15;
  function list(o, nazev) { const a = P.arch(o.format || 'A4', o.naSirku !== false, nazev); return a; }
  function pata(a, S) { // rohové razítko: 4 buňky popisek + hodnota
    const y = a.h - OKR - PATA + 3, w = a.w - 2 * OKR; a.prvky.push(tisk(obdelnik(OKR, y, w, PATA - 3), { sila: 0.25, barva: '#000000' }));
    const suma = S.reduce((s, q) => s + (q[2] || 1), 0); let x = OKR;
    S.forEach(([n, h, v], i) => { const sw = w * (v || 1) / suma; if (i) a.prvky.push(tisk(usecka(x, y, x, y + PATA - 3), { sila: 0.15, barva: '#000000' })); a.prvky.push(text(x + 1.6, y + 3.6, n, 2.1, { barva: BARVA.slabe }), uz(x + 1.6, y + 8.9, zkrat(String(h), Math.floor((sw - 3) / (3.1 * SIRKA))), 3.1)); x += sw; });
  }
  function nadpis(a, t, uziv) { a.prvky.push(text(OKR, OKR + 5, t, 5, { tucne: true, uziv: !!uziv })); }

  function listPlochy(pr, p, i, R, o) {
    const a = list(o, p.nazev), b = O.box(p.body), W = b[2] - b[0], H = b[3] - b[1], mist = { l: 24, d: 26, h: 12, p: 5 };
    const pw = a.w - 2 * OKR - mist.l - mist.p, ph = a.h - 2 * OKR - PATA - mist.d - mist.h, N = MERITKA.find(q => W / q <= pw && H / q <= ph) || Math.ceil(Math.max(W / pw, H / ph)), k = 1 / N;
    const X = OKR + mist.l + (pw - W * k) / 2, Y = OKR + mist.h + (ph - H * k) / 2, T = (x, y) => [X + (x - b[0]) * k, Y + (b[3] - y) * k];
    nadpis(a, (pr.plochy.length > 1 ? O.pismeno(i) + ' – ' : '') + zkrat(p.nazev, 60), true);
    a.prvky.push(...plan(p, pr.materialy, R, T, k, Object.assign({}, o, { listy: (o.listy || []).filter(l => l.i === i) }))); { const z = MI.vychozi(pr, i, R, o.M || MI.sestav(pr)); kotyPlanu(a.prvky, p, pr.materialy, R, T, z && z.roh ? z : null); }
    const m = O.podleId(pr.materialy, p.mat), dva = O.VZORY[p.vzor].dva && m.tvar !== 'sestihran' ? O.podleId(pr.materialy, p.mat2 || p.mat) : null;
    pata(a, [['Projekt', pr.nazev, 1.5], ['Dlaždice', popisDlazdice(m) + (dva ? ' + ' + popisDlazdice(dva) : ''), dva ? 2.4 : 1.5], ['Vzor', popisVzoru(p, pr.materialy), 1.5], ['Spára / obvod', `${c1(p.spara)} / ${c1(p.okraj)} mm`, 0.9], ['Kusů celých + řezaných', `${R.celych} + ${R.rezanych}`, 1.1], ['Měřítko', '1 : ' + N, 0.6]]);
    return a;
  }
  function listyKusu(pr, p, i, R, o) {
    const V = [], pis = pr.plochy.length > 1 ? O.pismeno(i) : ''; if (!R.typy.length) return V;
    let a = null, x = 0, y = 0; const cw = 46, ch = 45;
    const novy = () => { a = list(o, p.nazev); a.nazev = p.nazev + ' – ' + tr('řezané kusy'); nadpis(a, `${pis ? pis + ' – ' : ''}${zkrat(p.nazev, 44)}: ${tr('řezané kusy')}`, true); a.prvky.push(text(OKR, OKR + 10, 'Rozměry v milimetrech. Čárkovaně obrys celé dlaždice, číslo odpovídá plánu, kus tam může být otočený. Před řezáním ho přeměřte na místě.', 2.6, { barva: BARVA.slabe })); V.push(a); x = 0; y = OKR + 13; };
    novy(); const sl = Math.floor((a.w - 2 * OKR) / cw), dx = (a.w - 2 * OKR) / sl;
    for (const t of R.typy) {
      if (x >= sl) { x = 0; y += ch; } if (y + ch > a.h - OKR) novy();
      const X = OKR + x * dx; a.prvky.push(tisk(obdelnik(X, y, dx, ch), { barva: '#b9bfc4', sila: 0.12 }));
      a.prvky.push(uz(X + 1.6, y + 4.4, pis + t.kus.cislo, 4, { tucne: true }), uz(X + dx - 1.6, y + 4.4, `${t.pocet} ×`, 3.4, { kotva: 'end' }));
      a.prvky.push(...kartaKusu(t, X, y + 4.5, dx, ch - 8.5)); a.prvky.push(uz(X + dx / 2, y + ch - 1.5, `${c1(t.kus.w)} × ${c1(t.kus.h)}`, 2.7, { kotva: 'middle' })); x++;
    }
    return V;
  }
  /** Kusy soklu a nařezání lišt. */
  function listyDoplnku(pr, N, o) {
    const V = [], T = N.sokl ? N.sokl.typy : [], L = N.listy && N.listy.kusu ? N.listy : null; if (!T.length && !L) return V;
    let a = null, y = 0; const novy = () => { a = list(o, 'Sokl a lišty'); nadpis(a, 'Sokl a lišty'); V.push(a); y = OKR + 12; }; novy(); const W = a.w - 2 * OKR, rad = h => { if (y + h > a.h - OKR) novy(); };
    if (T.length) {
      a.prvky.push(uz(OKR, y, `${tr('Sokl')}: ${cis(N.sokl.delka / 1000, 2)} m`, 3.4, { tucne: true })); y += 3;
      const cw = 46, ch = 38, sl = Math.floor(W / cw), dx = W / sl; let x = 0;
      for (const t of T) { if (x >= sl) { x = 0; y += ch; } rad(ch); const X = OKR + x * dx; a.prvky.push(tisk(obdelnik(X, y, dx, ch), { barva: '#b9bfc4', sila: 0.12 }), uz(X + 1.6, y + 4.4, 'S' + t.cislo, 4, { tucne: true }), uz(X + dx - 1.6, y + 4.4, `${t.pocet} ×`, 3.4, { kotva: 'end' })); a.prvky.push(...kartaKusu(t, X, y + 4.5, dx, ch - 8.5), uz(X + dx / 2, y + ch - 1.5, `${c1(t.w)} × ${c1(t.vys)}`, 2.7, { kotva: 'middle' })); x++; }
      y += ch + 7;
    }
    if (L) {
      rad(24); a.prvky.push(uz(OKR, y, `${tr('Lišty')}: ${cis(L.delka / 1000, 2)} m, ${L.kusu} × ${c1(N.N.lista)} mm`, 3.4, { tucne: true })); y += 4;
      L.tyce.forEach((t, i) => { rad(11); const k = (W - 14) / N.N.lista; let x = OKR + 12; a.prvky.push(uz(OKR, y + 4.4, String(i + 1) + '.', 3)); a.prvky.push(tisk(obdelnik(x, y, N.N.lista * k, 6), { vypln: '#eceeef', barva: '#9aa1a7', sila: 0.12 })); for (const d of t.kusy) { a.prvky.push(tisk(obdelnik(x, y, d * k, 6), { vypln: BARVA.rez, barva: '#000000', sila: 0.2 })); if (d * k > 9) a.prvky.push(uz(x + d * k / 2, y + 4.1, c1(d), 2.7, { kotva: 'middle' })); x += (d + 3) * k; } y += 8.5; });
    }
    return V;
  }
  /** Postup prací na papír. */
  function listyPostupu(pr, RR, N, o) {
    const V = []; let a = null, y = 0; const novy = () => { a = list(o, 'Postup kladení'); nadpis(a, 'Postup kladení'); a.prvky.push(uz(a.w - OKR, OKR + 5, zkrat(pr.nazev, 40), 3.2, { kotva: 'end', barva: BARVA.slabe })); V.push(a); y = OKR + 14; }; novy(); const mx = () => Math.floor((a.w - 2 * OKR - 8) / (3.3 * SIRKA));
    MI.postup(pr, RR, N).forEach((k, i) => { if (y > a.h - OKR - 16) novy(); a.prvky.push(uz(OKR, y, `${i + 1}. ${tr(k.nadpis)}`, 3.9, { tucne: true })); y += 5.6;
      for (const t of k.radky) { const S = [''], m = mx(); for (const w of tr(t).split(' ')) { if ((S[S.length - 1] + ' ' + w).length > m) S.push(''); S[S.length - 1] = (S[S.length - 1] + ' ' + w).trim(); } if (y + S.length * 4.6 > a.h - OKR) novy(); a.prvky.push(tisk(obdelnik(OKR + 0.6, y - 2.6, 2.8, 2.8), { sila: 0.2, barva: '#000000' })); for (const r of S) { a.prvky.push(uz(OKR + 6, y, r, 3.3)); y += 4.6; } y += 0.8; } y += 3; });
    a.prvky.push(text(OKR, a.h - OKR, 'Obvyklé pořadí prací. Přednost má návod výrobce lepidla, hydroizolace a lišt.', 2.6, { barva: BARVA.slabe })); return V;
  }
  function listyRezani(pr, N, o) {
    const V = []; let a = null, x = 0, y = 0; const cw = 40, ch = 38;
    const novy = () => { a = list(o, 'Nařezání dlaždic'); nadpis(a, 'Nařezání dlaždic'); a.prvky.push(text(OKR, OKR + 10, 'Kusy na jednom obrázku se vyříznou z jedné dlaždice. Tovární hrany zůstávají u spár, řezané hrany míří do rohů a k otvorům.', 2.6, { barva: BARVA.slabe })); V.push(a); x = 0; y = OKR + 14; };
    for (const r of N.radky) {
      const S = O.skupinyRezu(r.zasoba).sort((q, w) => w.cisla.length - q.cisla.length); if (!S.length) continue;
      if (!a || y + ch + 8 > a.h - OKR) novy(); else if (x) { x = 0; y += ch + 2; if (y + ch + 8 > a.h - OKR) novy(); }
      const sl = Math.floor((a.w - 2 * OKR) / cw), dx = (a.w - 2 * OKR) / sl;
      const hl = () => { a.prvky.push(uz(OKR, y + 4, zkrat(r.m.nazev, 60) + ' · ' + popisDlazdice(r.m), 3.2, { tucne: true })); y += 6; }; hl();
      for (const g of S) {
        if (x >= sl) { x = 0; y += ch; } if (y + ch > a.h - OKR) { novy(); hl(); }
        const X = OKR + x * dx; a.prvky.push(tisk(obdelnik(X, y, dx, ch), { barva: '#b9bfc4', sila: 0.12 })); a.prvky.push(uz(X + 1.5, y + 4, `${g.ks} ×`, 3.2, { tucne: true }), uz(X + dx - 1.5, y + 4, zkrat(g.cisla.join(' + '), 17), 2.5, { kotva: 'end' }));
        a.prvky.push(...kartaDlazdice(g.z, X + 3, y + 6.5, dx - 6, ch - 9)); x++;
      }
      if (x) { x = 0; y += ch + 2; }
    }
    return V;
  }
  function listNakupu(pr, RR, N, o) {
    const a = list(o, 'Nákup'), W = a.w - 2 * OKR; let y = OKR + 12; nadpis(a, 'Materiál a nákup');
    const tab = (hl, radky, sir) => {
      const X = [OKR]; const s = sir.reduce((q, w) => q + w, 0); sir.forEach(w => X.push(X[X.length - 1] + W * w / s));
      const rad = (R, tuc, pr1) => { R.forEach((t, i) => { const z = i ? { kotva: 'end' } : {}, mx = Math.floor((X[i + 1] - X[i] - 2) / ((tuc ? 2.5 : 3) * SIRKA)); a.prvky.push((pr1 ? text : uz)(i ? X[i + 1] - 1 : X[i] + 1, y + 4, pr1 ? t : zkrat(String(t), mx), tuc ? 2.5 : 3, Object.assign(z, tuc ? { barva: BARVA.slabe } : {}))); }); y += 6; a.prvky.push(tisk(usecka(OKR, y, OKR + W, y), { sila: tuc ? 0.25 : 0.1, barva: tuc ? '#000000' : '#b9bfc4' })); };
      rad(hl, true, true); radky.forEach(r => rad(r)); y += 5;
    };
    const kc = v => (v ? cis(v, 0) : '–');
    tab(['Dlaždice', 'Celých', 'Na řezy', 'Rezerva', 'Kusů', 'Balení', 'Plocha', 'Cena Kč'], N.radky.map(r => [r.m.nazev, r.celych, r.zRezani, `${c1(r.rezerva)} %`, r.nakoupit, r.baleni == null ? '–' : `${r.baleni} × ${r.m.ksBal}`, `${cis(r.m2, 2)} m²`, kc(r.cena)]), [3.4, 0.9, 0.9, 0.9, 0.8, 1, 1.1, 1.2]);
    tab(['Lepidlo a spáry', 'Potřeba', 'Balení', 'Cena Kč'], [[tr('Lepidlo'), `${cis(N.lepidlo, 1)} kg`, `${N.pytle} × ${c1(N.N.lepidloBal)} kg`, kc(N.cenaLepidla)], [tr('Spárovací hmota'), `${cis(N.spara, 1)} kg`, `${N.sparaBal} × ${c1(N.N.sparaBal)} kg`, kc(N.cenaSpary)], [tr('Pružný tmel po obvodu'), `${cis(N.silikon, 1)} m`, '–', '–']].concat(N.listy && N.listy.kusu ? [[tr('Lišty'), `${cis(N.listy.delka / 1000, 2)} m`, `${N.listy.kusu} × ${c1(N.N.lista)} mm`, kc(N.listy.cena)]] : [], N.hydro && N.hydro.kg ? [[tr('Hydroizolace'), `${cis(N.hydro.kg, 1)} kg`, `${N.hydro.baleni} × ${c1(N.N.hydroBal)} kg`, kc(N.hydro.baleni * N.N.hydroCena)], [tr('Páska do koutů'), `${cis(N.hydro.paska, 1)} m`, `${N.hydro.roli} × ${c1(N.N.paskaBal)} m`, kc(N.hydro.roli * N.N.paskaCena)], [tr('Těsnicí manžety'), `${N.hydro.manzet + N.hydro.vpusti} ×`, '–', kc((N.hydro.manzet + N.hydro.vpusti) * N.N.manzetaCena)]] : []), [3.4, 1.3, 1.5, 1.2]);
    tab(['Plocha', 'Celková m²', 'K obložení m²', 'Celých', 'Řezaných', 'Nejužší dořez mm'], pr.plochy.map((p, i) => [(pr.plochy.length > 1 ? O.pismeno(i) + ' – ' : '') + p.nazev, cis(RR[i].G.hruba / 1e6, 2), cis(RR[i].G.cista / 1e6, 2), RR[i].celych, RR[i].rezanych, RR[i].nejmensi == null ? '–' : c1(RR[i].nejmensi)]), [3.4, 1.1, 1.3, 0.8, 0.9, 1.3]);
    if (N.cena) a.prvky.push(uz(OKR + 1, y + 4, `${tr('Materiál celkem')}: ${cis(N.cena, 0)}\u00a0${tr('Kč')}`, 4, { tucne: true })); y += 9;
    a.prvky.push(text(OKR + 1, y + 2, 'Spotřeba lepidla a spárovačky je orientační, řiďte se technickým listem výrobku. Ceny zadal uživatel.', 2.6, { barva: BARVA.slabe }));
    a.prvky.push(text(OKR + 1, y + 6, 'Kupujte všechno najednou ze stejné šarže. Pár dlaždic si nechte na opravy.', 2.6, { barva: BARVA.slabe }));
    return a;
  }
  /** volby: {format, naSirku, co: {plan, kusy, rezani, nakup, postup}, jen: index plochy | null} */
  function listy(pr, RR, N, o = {}) {
    const co = Object.assign({ plan: true, kusy: true, rezani: true, nakup: true, postup: false }, o.co), V = []; if (N && N.listy) o = Object.assign({}, o, { listy: N.listy.useky, M: N.M }); if (co.postup && o.jen == null && N.hydro) V.push(...listyPostupu(pr, RR, N, o));
    pr.plochy.forEach((p, i) => { if ((o.jen != null && o.jen !== i) || RR[i].chyba) return; if (co.plan) V.push(listPlochy(pr, p, i, RR[i], o)); if (co.kusy) V.push(...listyKusu(pr, p, i, RR[i], o)); });
    if (co.kusy && o.jen == null) V.push(...listyDoplnku(pr, N, o)); if (co.rezani && o.jen == null) V.push(...listyRezani(pr, N, o)); if (co.nakup && o.jen == null) V.push(listNakupu(pr, RR, N, o));
    return V;
  }
  /** Plocha ve skutečné velikosti pro CAD: celé dlaždice ve vrstvě pomocné, řezané ve vrstvě řez, obrys, otvory a čísla ve vrstvě tisk. */
  function skutecna(p, R, mats) {
    const b = O.box(p.body), w = b[2] - b[0], h = b[3] - b[1], a = { w, h, nazev: p.nazev, prvky: [] }, T = q => [q[0] - b[0], b[3] - q[1]];
    for (const d of R.dlazdice) for (const c of d.kusy) a.prvky.push({ v: d.cela ? 'pomoc' : 'rez', c: c.O.flatMap(Q => lomena(Q.map(T), true)) });
    if (mats) for (const c of obrysyCasti(p, mats, R)) a.prvky.push(tisk(lomena(c.R.map(T), true)));
    a.prvky.push(tisk(lomena(p.body.map(T), true)));
    for (const t of p.otvory) a.prvky.push(tisk(t.tvar === 'kruh' ? P.kruh(...T([t.x, t.y]), t.r) : lomena(O.obrysOtvoru(t).map(T), true)));
    for (const d of R.dlazdice) if (!d.cela) for (const c of d.kusy) { const q = T(misto(c.O)); a.prvky.push(uz(q[0], q[1] + 6, String(c.cislo), Math.min(24, c.w * 0.5, c.h * 0.6), { kotva: 'middle' })); }
    return a;
  }
  /** Seznam řezů jako CSV (středník, desetinná čárka pro český Excel). */
  function csv(pr, RR, N) {
    const q = s => (/[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s), c = v => String(Math.round(v * 10) / 10).replace('.', ',');
    const V = [['Plocha', 'Číslo', 'Počet', 'Dlaždice', 'Šířka mm', 'Výška mm', 'Druh řezu', 'Nejužší místo mm', 'Obrys kusu mm (x y od levého dolního rohu dlaždice)'].map(tr)];
    pr.plochy.forEach((p, i) => { for (const t of RR[i].typy) V.push([p.nazev, (pr.plochy.length > 1 ? O.pismeno(i) : '') + t.kus.cislo, t.pocet, t.m.nazev, c(t.kus.w), c(t.kus.h), tr(DRUHY[t.kus.druh]), t.kus.dorez == null ? '' : c(t.kus.dorez), t.kus.druh === 'kruh' ? t.kus.kruhy.map(k => `Ø ${c(2 * k.r)} (${c(k.x)} ${c(k.y)})`).join(', ') : t.kus.L[0].map(b => c(b[0]) + ' ' + c(b[1])).join(', ')]); });
    for (const t of (N && N.sokl ? N.sokl.typy : [])) V.push([tr('Sokl'), 'S' + t.cislo, t.pocet, t.m.nazev, c(t.kus.w), c(t.kus.h), tr(DRUHY.rovny), '', t.kus.L[0].map(b => c(b[0]) + ' ' + c(b[1])).join(', ')]);
    return '\ufeff' + V.map(r => r.map(x => q(/^[=+\-@\t]/.test(String(x)) ? "'" + x : String(x))).join(';')).join('\r\n') + '\r\n';
  }
  const API = { MERITKA, DRUHY, plan, obrysyCasti, kota, kartaKusu, kartaDlazdice, listy, skutecna, csv, misto, popisVzoru, popisDlazdice, c1, cis, svetli };
  if (uzel) module.exports = API; else window.OBKLADY_VYKRES = API;
})();
