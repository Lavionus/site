/* Z náčrtu do 3D – učesání kresby (bez DOM, jde v node).
   N.uhladRukopis(tahy) → tahy (stejné pořadí): poznámky psané rukou dostanou společnou účaří, výšku, sklon, rozestupy
     a hladší čáru; písmena zůstanou uživatelova (jen posun, měřítko, zkosení a vyhlazení).
   N.mezitah(tah, cil, t) → lomená mezi surovým tahem a srovnaným tvarem (animace učesání, t 0…1). */
var N3D = globalThis.N3D = globalThis.N3D || {};
(function (N) {
  'use strict';
  const { hypot, min, max, abs, atan2, tan } = Math;
  const median = a => { a = a.slice().sort((p, q) => p - q); const n = a.length; return n ? n % 2 ? a[n >> 1] : (a[n / 2 - 1] + a[n / 2]) / 2 : 0; };
  /** Převzorkování na n bodů rovnoměrně po délce. */
  function vzorkuj(l, n) {
    if (l.length < 2) return Array.from({ length: n }, () => l[0].slice());
    const s = [0]; for (let i = 1; i < l.length; i++) s.push(s[i - 1] + hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]));
    const L = s[s.length - 1] || 1, out = []; let j = 1;
    for (let i = 0; i < n; i++) { const d = L * i / (n - 1); while (j < l.length - 1 && s[j] < d) j++; const k = (d - s[j - 1]) / (s[j] - s[j - 1] || 1); out.push([l[j - 1][0] + (l[j][0] - l[j - 1][0]) * k, l[j - 1][1] + (l[j][1] - l[j - 1][1]) * k]); }
    return out;
  }
  N.vzorkujCaru = vzorkuj;
  const delka = l => { let s = 0; for (let i = 1; i < l.length; i++) s += hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); return s; };
  /** Vyhlazení třesu: Gauss po délce, konce a ostré zlomy (nad 60°) zůstanou. */
  function vyhlad(l) {
    const L = delka(l); if (l.length < 4 || L < 0.6) return l.map(p => p.slice());
    const n = max(6, min(400, Math.round(L / 0.25))), p = vzorkuj(l, n), ostry = i => { const a = p[max(0, i - 3)], b = p[i], c = p[min(n - 1, i + 3)]; let u = abs(atan2(c[1] - b[1], c[0] - b[0]) - atan2(b[1] - a[1], b[0] - a[0])); if (u > Math.PI) u = 2 * Math.PI - u; return u > 1.05; };
    const pevne = p.map((_, i) => i === 0 || i === n - 1 || ostry(i)), W = [0.4, 1, 0.8, 0.45, 0.18];
    return p.map((q, i) => {
      if (pevne[i]) return q.slice();
      let x = q[0], y = q[1], w = 1;
      for (let k = 1; k < 5; k++) { if (i - k < 0 || i + k >= n) break; x += W[k] * (p[i - k][0] + p[i + k][0]); y += W[k] * (p[i - k][1] + p[i + k][1]); w += 2 * W[k]; if (pevne[i - k] || pevne[i + k]) break; }
      return [x / w, y / w];
    });
  }
  const ramec = ls => { const o = [Infinity, Infinity, -Infinity, -Infinity]; for (const l of ls) for (const [x, y] of l) { o[0] = min(o[0], x); o[1] = min(o[1], y); o[2] = max(o[2], x); o[3] = max(o[3], y); } return o; };
  /** Sklon písmene: vážený průměr směru strmých úseků (dx/dy, kladný = doprava nahoru). */
  function sklon(ls) {
    let c = 0, w = 0;
    for (const l of ls) { const p = vzorkuj(l, max(3, Math.round(delka(l) / 0.6))); for (let i = 1; i < p.length; i++) { let dx = p[i][0] - p[i - 1][0], dy = p[i - 1][1] - p[i][1]; if (dy < 0) { dx = -dx; dy = -dy; } if (dy > 2 * abs(dx)) { c += dx; w += dy; } } }
    return w > 0.8 ? c / w : null;
  }

  /** Rozdělí tahy na řádky a písmena (skupiny překrývajících se tahů). */
  function radky(T) {
    const B = T.map((l, i) => { const o = ramec([l]); return { i, o, v: o[3] - o[1] }; }), vyska = median(B.map(b => b.v).filter(v => v > 0.8)) || 3, out = [];
    // sousední větší tahy s blízkým středem = řádek (řetězením, takže i šikmý); drobné (háčky, tečky, čárky) k nejbližšímu
    const velke = B.filter(b => b.v >= 0.45 * vyska).sort((p, q) => p.o[0] - q.o[0]), stred = b => (b.o[1] + b.o[3]) / 2;
    const vloz = (r, b) => { r.l.push(b); r.o = [min(r.o[0], b.o[0]), min(r.o[1], b.o[1]), max(r.o[2], b.o[2]), max(r.o[3], b.o[3])]; };
    for (const b of velke) {
      let r = null, dn = 0.75 * vyska;
      for (const q of out) { const z = q.l.reduce((x, y) => y.o[2] > x.o[2] ? y : x), d = abs(stred(z) - stred(b)); if (b.o[0] < z.o[2] + 4 * vyska && d < dn) { dn = d; r = q; } }
      if (r) vloz(r, b); else out.push({ l: [b], o: b.o.slice() });
    }
    for (const b of B) if (!velke.includes(b)) {
      let r = null, dn = 1.2 * vyska;
      for (const q of out) for (const z of q.l) { const dx = max(0, z.o[0] - b.o[2], b.o[0] - z.o[2]), dy = max(0, z.o[1] - b.o[3], b.o[1] - z.o[3]), d = hypot(dx, dy); if (d < dn) { dn = d; r = q; } }
      if (r) vloz(r, b); else out.push({ l: [b], o: b.o.slice() });
    }
    for (const r of out) {
      r.pismena = [];
      for (const b of r.l.sort((p, q) => p.o[0] - q.o[0])) {
        const z = r.pismena[r.pismena.length - 1], pre = z ? min(z.o[2], b.o[2]) - max(z.o[0], b.o[0]) : -1;
        // překryv na šířku (nebo háček / tečka nad písmenem) = totéž písmeno
        if (z && (pre > 0.35 * min(z.o[2] - z.o[0], b.o[2] - b.o[0]) + 0.05 || (pre > -0.2 * vyska && b.v < 0.35 * vyska && b.o[3] < z.o[1] + 0.35 * vyska))) { z.t.push(b.i); z.o = [min(z.o[0], b.o[0]), min(z.o[1], b.o[1]), max(z.o[2], b.o[2]), max(z.o[3], b.o[3])]; }
        else r.pismena.push({ t: [b.i], o: b.o.slice() });
      }
    }
    return out;
  }
  N._radkyRukopisu = radky;

  N.uhladRukopis = function (tahy) {
    const T = tahy.map(vyhlad);
    for (const r of radky(T)) {
      let P = r.pismena; if (P.length < 2) continue;
      // účaří: Theilův–Senův odhad ze spodků písmen, celý řádek se narovná (do 20°)
      const sm = []; for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) { const dx = (P[b].o[0] + P[b].o[2] - P[a].o[0] - P[a].o[2]) / 2; if (dx > 1) sm.push((P[b].o[3] - P[a].o[3]) / dx); }
      const k = P.length > 2 && sm.length ? median(sm) : 0, uhel = abs(k) < 0.36 ? -Math.atan(k) : 0, cx = (r.o[0] + r.o[2]) / 2, cy = (r.o[1] + r.o[3]) / 2, c = Math.cos(uhel), s = Math.sin(uhel);
      const prevede = (p, f) => { for (const i of p.t) T[i] = T[i].map(f); p.o = ramec(p.t.map(i => T[i])); };
      if (uhel) for (const p of P) prevede(p, ([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
      P = P.sort((a, b) => a.o[0] - b.o[0]);
      const v = p => p.o[3] - p.o[1], ucari = median(P.map(p => p.o[3])), H = median(P.map(v).filter(h => h > 0.8)) || 3;
      // společný sklon (medián), každé písmeno se dorovná nejvýš o ~12°
      const sk = P.map(p => sklon(p.t.map(i => T[i]))), sm2 = median(sk.filter(x => x != null));
      P.forEach((p, i) => { if (sk[i] == null) return; const d = max(-0.21, min(0.21, sm2 - sk[i])), y0 = p.o[3]; prevede(p, ([x, y]) => [x + d * (y0 - y), y]); });
      // výška: malá a velká písmena zvlášť – každé k mediánu své skupiny
      const vys = P.map(v), skupina = h => median(vys.filter(q => q > h / 1.28 && q < h * 1.28));
      P.forEach((p, i) => { if (vys[i] < 0.35 * H) return; const f = 1 + 0.9 * (skupina(vys[i]) / vys[i] - 1), x0 = (p.o[0] + p.o[2]) / 2, y0 = p.o[3]; prevede(p, ([x, y]) => [x0 + (x - x0) * f, y0 + (y - y0) * f]); });
      // na účaří: písmena, která na něm mají stát (spodek do 0,3 výšky); čárky, tečky nahoře a nožky drží svou polohu
      const vrch = median(P.map(p => p.o[1]));
      // celé písmeno posunuté (vršek i spodek stejným směrem) se srovná i při větší odchylce; nožka (g, y) má posunutý jen spodek
      for (const p of P) { const d = ucari - p.o[3], e = vrch - p.o[1]; if (abs(d) < 0.3 * H || (abs(d) < 0.6 * H && d * e > 0 && abs(d - e) < 0.2 * H)) prevede(p, ([x, y]) => [x, y + d]); }
      // rozestupy: mezery v slově na medián, mezery mezi slovy na společnou šířku
      const mez = P.slice(1).map((p, i) => p.o[0] - P[i].o[2]), m1 = median(mez.filter(g => g < 0.75 * H)), slovo = mez.filter(g => g >= 0.75 * H), m2 = median(slovo), sirka0 = P[P.length - 1].o[2] - P[0].o[0];
      let konec = P[0].o[2];
      P.slice(1).forEach((p, i) => { const g = mez[i] >= 0.75 * H ? m2 : mez[i] + 0.75 * (max(m1, 0.08 * H) - mez[i]), d = konec + g - p.o[0]; prevede(p, ([x, y]) => [x + d, y]); konec = p.o[2]; });
      const posun = (sirka0 - (P[P.length - 1].o[2] - P[0].o[0])) / 2; for (const p of P) prevede(p, ([x, y]) => [x + posun, y]);
    }
    return T.map(l => l.map(([x, y]) => [Math.round(x * 100) / 100, Math.round(y * 100) / 100]));
  };

  N.mezitah = function (tah, cil, t) {
    const n = 64, a = vzorkuj(tah, n); let b = vzorkuj(cil, n);
    const d = q => { let s = 0; for (let i = 0; i < n; i += 4) s += hypot(q[i][0] - a[i][0], q[i][1] - a[i][1]); return s; };
    const zav = hypot(cil[0][0] - cil[cil.length - 1][0], cil[0][1] - cil[cil.length - 1][1]) < 1e-6;
    // stejný směr a (u uzavřené) stejný začátek, ať se čára cestou nepřekroutí
    const kand = [b, b.slice().reverse()].flatMap(q => zav ? Array.from({ length: 16 }, (_, k) => { const o = k * (n - 1) / 16 | 0, z = q.slice(0, -1), r = z.slice(o).concat(z.slice(0, o)); r.push(r[0]); return r; }) : [q]);
    b = kand.reduce((x, y) => d(y) < d(x) ? y : x);
    return a.map((p, i) => [p[0] + (b[i][0] - p[0]) * t, p[1] + (b[i][1] - p[1]) * t]);
  };
  if (typeof module !== 'undefined') module.exports = N;
})(N3D);
