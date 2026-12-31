/* ============================================================
   Erbovní dílna – tvary.js
   Malé kreslítko pro heraldické figury: body → hladké cesty.
   Cesta je pole příkazů [['M',x,y],['L',x,y],['C',x1,y1,x2,y2,x,y],['Z']]
   (jen absolutně, bez oblouků) – jde ji proto posouvat, otáčet,
   zrcadlit i převést na mnohoúhelník beze zbytku.
     S(body)            hladká uzavřená křivka; bod [x,y,1] je ostrý roh
     O(body)            totéž otevřené (na čáry)
     T([[x,y,šířka]…])  tah s proměnnou šířkou (končetiny, stonky, ocasy)
     P(plamen)          špičatý pramen (hříva, pírka, lístky, plameny)
     K, M, D            elipsa, mnohoúhelník, cesta z textu SVG
   Úhly ve stupních, 0 = doprava, 90 = dolů (osa y míří dolů jako v SVG).
   ============================================================ */
(function (kam) {
  'use strict';
  const RAD = Math.PI / 180;
  const z2 = n => Math.round(n * 100) / 100;

  /* ---------- hladká křivka body (Catmull–Rom → Bézier) ---------- */
  function hladka(b, uzavrena, napeti) {
    const n = b.length, k = (napeti == null ? 1 : napeti) / 6, c = [['M', b[0][0], b[0][1]]];
    const ber = i => uzavrena ? b[(i + n) % n] : b[Math.max(0, Math.min(n - 1, i))];
    const kolik = uzavrena ? n : n - 1;
    for (let i = 0; i < kolik; i++) {
      const p0 = ber(i - 1), p1 = ber(i), p2 = ber(i + 1), p3 = ber(i + 2);
      const o1 = p1[2] === 1, o2 = p2[2] === 1;
      const d = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      // tečna omezená délkou úseku, ať krátký úsek vedle dlouhého nepřestřelí
      const tec = (a, c2) => { let x = (c2[0] - a[0]) * k, y = (c2[1] - a[1]) * k; const l = Math.hypot(x, y), m = d * 0.42; if (l > m && l > 0) { x *= m / l; y *= m / l; } return [x, y]; };
      const t1 = o1 ? [0, 0] : tec(p0, p2), t2 = o2 ? [0, 0] : tec(p1, p3);
      let x1 = p1[0] + t1[0], y1 = p1[1] + t1[1], x2 = p2[0] - t2[0], y2 = p2[1] - t2[1];
      if (o1 && !o2) { x1 = p1[0] + (x2 - p1[0]) * 0.4; y1 = p1[1] + (y2 - p1[1]) * 0.4; }
      if (o2 && !o1) { x2 = p2[0] + (x1 - p2[0]) * 0.4; y2 = p2[1] + (y1 - p2[1]) * 0.4; }
      if (o1 && o2) c.push(['L', p2[0], p2[1]]); else c.push(['C', x1, y1, x2, y2, p2[0], p2[1]]);
    }
    if (uzavrena) c.push(['Z']);
    return c;
  }
  const S = (b, napeti) => hladka(b, true, napeti);
  const O = (b, napeti) => hladka(b, false, napeti);
  const M = b => b.map((p, i) => [i ? 'L' : 'M', p[0], p[1]]).concat([['Z']]);
  const L = b => b.map((p, i) => [i ? 'L' : 'M', p[0], p[1]]);
  function K(x, y, rx, ry, uhel) {
    if (ry == null) ry = rx;
    const q = 0.5522847, c = [['M', rx, 0], ['C', rx, ry * q, rx * q, ry, 0, ry], ['C', -rx * q, ry, -rx, ry * q, -rx, 0], ['C', -rx, -ry * q, -rx * q, -ry, 0, -ry], ['C', rx * q, -ry, rx, -ry * q, rx, 0], ['Z']];
    return promen(c, matice({ x, y, uhel: uhel || 0 }));
  }

  /* ---------- tah s proměnnou šířkou ---------- */
  function bodyKrivky(b, krok) {        // vzorky středové křivky i se šířkou
    const v = [], n = b.length;
    const g = i => b[Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < n - 1; i++) {
      const p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2), m = krok || 7;
      for (let j = 0; j < m; j++) {
        const t = j / m, t2 = t * t, t3 = t2 * t;
        const f = q => 0.5 * (2 * p1[q] + (p2[q] - p0[q]) * t + (2 * p0[q] - 5 * p1[q] + 4 * p2[q] - p3[q]) * t2 + (3 * p1[q] - p0[q] - 3 * p2[q] + p3[q]) * t3);
        v.push([f(0), f(1), Math.max(0, p1[2] + (p2[2] - p1[2]) * (t * t * (3 - 2 * t)))]);
      }
    }
    v.push(b[n - 1].slice(0, 3));
    return v;
  }
  function T(b, vol) {
    const v = bodyKrivky(b, vol && vol.krok), n = v.length, l = [], r = [];
    for (let i = 0; i < n; i++) {
      const a = v[Math.max(0, i - 1)], c = v[Math.min(n - 1, i + 1)];
      let dx = c[0] - a[0], dy = c[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const w = v[i][2] / 2;
      l.push([v[i][0] + dy * w, v[i][1] - dx * w]); r.push([v[i][0] - dy * w, v[i][1] + dx * w]);
    }
    // vnitřní strana ostrého ohybu by se překřížila (a vznikla by díra) – body příliš blízko osy se vynechají
    const cisti = o => { for (let i = n - 2; i > 0; i--) { const [x, y] = o[i]; if (v.some((q, j) => Math.abs(j - i) > 1 && Math.hypot(q[0] - x, q[1] - y) < q[2] / 2 * 0.93)) o[i] = null; } };
    cisti(l); cisti(r);
    const kon = (p, q, w, zp) => {       // zakulacený konec: bod před koncem
      const dx = p[0] - q[0], dy = p[1] - q[1], d = Math.hypot(dx, dy) || 1;
      return w < 1.2 ? null : [p[0] + dx / d * w * (vol && vol.rovne ? 0 : 0.5) * zp, p[1] + dy / d * w * (vol && vol.rovne ? 0 : 0.5) * zp];
    };
    const e = kon(v[n - 1], v[n - 2], v[n - 1][2], 1), s = kon(v[0], v[1], v[0][2], 1);
    if (!e) { l.pop(); r[n - 1] = [v[n - 1][0], v[n - 1][1], 1]; }
    if (!s) { r.shift(); l[0] = [v[0][0], v[0][1], 1]; }
    for (const o of [l, r]) { const f = o.filter(Boolean); o.length = 0; o.push(...f); }
    if (vol && vol.rovne) { [l, r].forEach(o => { o[0] = [o[0][0], o[0][1], 1]; o[o.length - 1] = [o[o.length - 1][0], o[o.length - 1][1], 1]; }); return S([...l, ...r.reverse()]); }
    return S([...l, ...(e ? [e] : []), ...r.reverse(), ...(s ? [s] : [])]);
  }

  /** Pramen: od bodu (x,y) ve směru uhel, délka, šířka, zahnutí ve stupních (+ po směru hodin). */
  function P(x, y, uhel, delka, sirka, zahnuti) {
    const b = [[x, y, sirka * 0.55]], z = zahnuti || 0; let a = uhel - z * 0.35, px = x, py = y;
    const w = [1, 0.72, 0];
    for (let i = 0; i < 3; i++) { px += Math.cos(a * RAD) * delka / 3; py += Math.sin(a * RAD) * delka / 3; b.push([px, py, sirka * w[i]]); a += z / 2; }
    return T(b, { krok: 4 });
  }

  /** Čára → štíhlý tah zužující se k oběma koncům (jako od rydla). */
  function tah(c, w, tupe) {
    const v = [];
    for (const l of lomena(c, 6)) {
      const b = l.b; if (b.length < 2) continue;
      if (l.uz) { v.push(T([...b, b[0]].map(q => [q[0], q[1], w]), { krok: 1 })); continue; }
      let s = 0; const d = b.map((q, i) => (s += i ? Math.hypot(q[0] - b[i - 1][0], q[1] - b[i - 1][1]) : 0));
      if (s < w * 0.5) continue;
      if (b.length === 2 || (b.length === 7 && l.b.every(q => Math.abs((q[0] - b[0][0]) * (b[6][1] - b[0][1]) - (q[1] - b[0][1]) * (b[6][0] - b[0][0])) < 1e-6))) { const [p, q] = [b[0], b[b.length - 1]], h = w * 0.36, ux = (q[0] - p[0]) / s * h, uy = (q[1] - p[1]) / s * h; v.push(M([[p[0] + uy, p[1] - ux], [q[0] + uy, q[1] - ux], [q[0] - uy, q[1] + ux], [p[0] - uy, p[1] + ux]])); continue; }
      if (b.length === 2) { b.splice(1, 0, [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2]); d.splice(1, 0, s / 2); }
      v.push(T(b.map((q, i) => [q[0], q[1], tupe ? w : w * (0.35 + 0.9 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * d[i] / s)))]), { krok: 1 }));
    }
    return v;
  }

  /* ---------- transformace ---------- */
  function matice(o) {                  // měřítko → zrcadlo → otočení → posun
    const u = (o.uhel || 0) * RAD, c = Math.cos(u), s = Math.sin(u), k = o.k == null ? 1 : o.k, kx = (o.kx == null ? k : o.kx) * (o.zrc ? -1 : 1), ky = o.ky == null ? k : o.ky;
    return [c * kx, s * kx, -s * ky, c * ky, o.x || 0, o.y || 0];
  }
  const naBod = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const promen = (c, m) => c.map(p => { const r = [p[0]]; for (let i = 1; i < p.length; i += 2) { const q = naBod(m, p[i], p[i + 1]); r.push(q[0], q[1]); } return r; });
  /** Otočení kolem bodu a posun. */
  const pos = (c, o) => promen(c, matice(o));
  const zrc = (c, osa) => c.map(p => { const r = [p[0]]; for (let i = 1; i < p.length; i += 2) r.push(2 * osa - p[i], p[i + 1]); return r; });

  /* ---------- převody ---------- */
  const text = c => c.map(p => p[0] + p.slice(1).map(z2).join(' ')).join('');
  /** Text SVG (M L H V C S Q T Z, i relativně) → cesta. */
  function D(t) {
    const re = /([MLHVCSQTZmlhvcsqtz])|(-?\d*\.?\d+(?:e-?\d+)?)/g, tok = []; let m;
    while ((m = re.exec(t))) tok.push(m[1] || +m[2]);
    const c = []; let i = 0, p = null, x = 0, y = 0, sx = 0, sy = 0, lx = 0, ly = 0, pre = '';
    while (i < tok.length) {
      if (typeof tok[i] === 'string') p = tok[i++]; else if (p === 'M') p = 'L'; else if (p === 'm') p = 'l';
      const R = p === p.toLowerCase(), U = p.toUpperCase(), b = () => { const a = tok[i++], q = tok[i++]; return [a + (R ? x : 0), q + (R ? y : 0)]; };
      if (U === 'Z') { c.push(['Z']); x = sx; y = sy; pre = 'Z'; continue; }
      if (U === 'M') { [x, y] = b(); sx = x; sy = y; c.push(['M', x, y]); }
      else if (U === 'L') { [x, y] = b(); c.push(['L', x, y]); }
      else if (U === 'H') { x = tok[i++] + (R ? x : 0); c.push(['L', x, y]); }
      else if (U === 'V') { y = tok[i++] + (R ? y : 0); c.push(['L', x, y]); }
      else if (U === 'C') { const a = b(), q = b(), e = b(); c.push(['C', ...a, ...q, ...e]); [lx, ly] = q; [x, y] = e; }
      else if (U === 'S') { const a = pre === 'C' || pre === 'S' ? [2 * x - lx, 2 * y - ly] : [x, y], q = b(), e = b(); c.push(['C', ...a, ...q, ...e]); [lx, ly] = q; [x, y] = e; }
      else if (U === 'Q' || U === 'T') { const q = U === 'Q' ? b() : pre === 'Q' || pre === 'T' ? [2 * x - lx, 2 * y - ly] : [x, y], e = b(); c.push(['C', x + (q[0] - x) * 2 / 3, y + (q[1] - y) * 2 / 3, e[0] + (q[0] - e[0]) * 2 / 3, e[1] + (q[1] - e[1]) * 2 / 3, ...e]); [lx, ly] = q; [x, y] = e; }
      pre = U;
    }
    return c;
  }
  /** Cesta → pole lomených čar [{b:[[x,y]…], uz}] (dílků na jeden oblouk). */
  function lomena(c, dilku) {
    const v = []; let a = null, x = 0, y = 0; const n = dilku || 8;
    for (const p of c) {
      if (p[0] === 'M') { a = { b: [[p[1], p[2]]], uz: false }; v.push(a); [x, y] = [p[1], p[2]]; }
      else if (p[0] === 'L') { a.b.push([p[1], p[2]]); [x, y] = [p[1], p[2]]; }
      else if (p[0] === 'C') {
        for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t, k0 = u * u * u, k1 = 3 * u * u * t, k2 = 3 * u * t * t, k3 = t * t * t; a.b.push([k0 * x + k1 * p[1] + k2 * p[3] + k3 * p[5], k0 * y + k1 * p[2] + k2 * p[4] + k3 * p[6]]); }
        [x, y] = [p[5], p[6]];
      } else if (a) { a.uz = true; [x, y] = a.b[0]; }
    }
    return v;
  }
  function obal(cesty) {                // ohraničující obdélník
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const c of cesty) for (const l of lomena(c, 6)) for (const [x, y] of l.b) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
  }
  /** Konvexní obal bodů (Andrew). */
  function konvexni(b) {
    b = b.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]); if (b.length < 3) return b;
    const kr = (o, a, c) => (a[0] - o[0]) * (c[1] - o[1]) - (a[1] - o[1]) * (c[0] - o[0]), pul = s => { const v = []; for (const p of s) { while (v.length > 1 && kr(v[v.length - 2], v[v.length - 1], p) <= 0) v.pop(); v.push(p); } v.pop(); return v; };
    return pul(b).concat(pul(b.slice().reverse()));
  }
  const kruhove = (n, f, od) => Array.from({ length: n }, (_, i) => f((od || 0) + 360 * i / n, i));

  const V = { S, O, T, P, K, M, L, D, promen, matice, naBod, pos, zrc, text, lomena, obal, konvexni, kruhove, tah, RAD };
  if (typeof module !== 'undefined' && module.exports) module.exports = V;
  kam.ERBY_TVARY = V;
})(typeof globalThis !== 'undefined' ? globalThis : this);
