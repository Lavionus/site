/* ============================================================
   Mostní dílna – zřícení. Statika (jadro.js) rozhodne, KDY a který prut
   povolí; tady se od té chvíle počítá pohyb: hmotné body ve styčnících,
   pruty jako poddajné vazby (XPBD, malé kroky), lana jen v tahu,
   kola vozidla opřená o mostovku, voda a skála. Bez DOM.
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(require('./jadro.js'));
  else koren.MOSTY_ZRICENI = tovarna(koren.MOSTY);
})(typeof self !== 'undefined' ? self : this, function (M) {
  'use strict';
  const H = 1 / 1200, R = 0.45, G = M.G;

  /**
   * most, volby {praskle:[{prut,duvod}], s (poloha první nápravy nebo null), u (statické posuny), rozhybat (tvar mechanismu), odolny (nic dalšího nepraskne)}
   * → { body, vazby, kola, t, krok(dt), udalosti }
   */
  function start(m, volby) {
    const o = volby || {}, T = m.teren, y1 = T.y1 || 0, body = [], vazby = [], kola = [], udalosti = [];
    const novyBod = (x, y, hmot, druh) => { body.push({ x, y, px: x, py: y, vx: 0, vy: 0, w: 1 / hmot, hmot, druh, fx: false, fy: false, plave: false, voda: false }); return body.length - 1; };
    const hm = m.uzly.map(() => 0), plav = m.uzly.map(() => [0, 0]);
    m.pruty.forEach(p => { const q = M.PROFILY[p[2]], h = q.hmot * M.delka(m, p) / 2; for (const i of [p[0], p[1]]) { hm[i] += h; plav[i][q.mat === 'drevo' ? 0 : 1] += h; } });
    m.uzly.forEach((u, i) => {
      const d = o.u ? [o.u[2 * i], o.u[2 * i + 1]] : [0, 0], r = o.rozhybat ? [o.rozhybat[i][0] * 0.03, o.rozhybat[i][1] * 0.03] : [0, 0];
      const j = novyBod(u[0] + d[0] + r[0], u[1] + d[1] + r[1], Math.max(hm[i], 5), 'uzel'), b = body[j], k = M.kotvaV(m, u[0], u[1]);
      if (k) { b.fy = true; b.fx = k[2] === 'p'; b.X = u[0]; b.Y = u[1]; }
      b.plave = plav[i][0] > plav[i][1];
    });
    m.pruty.forEach((p, i) => {
      const q = M.PROFILY[p[2]], L = M.delka(m, p), c = M.unosnost(p[2], L);
      vazby.push({ a: p[0], b: p[1], L, k: q.E * q.A / L, prut: i, pid: p[2], deck: !!q.deck, lano: !!q.lano, tah: c.tah, tlak: c.tlak, N: 0, cela: true });
    });
    /** Prut povolil: tah ho přetrhne na dva visící kusy, tlak ho zlomí v půli (zůstane kloub). */
    function praskni(v, duvod) {
      if (!v.cela) return;
      const A = body[v.a], B = body[v.b], q = M.PROFILY[v.pid], h = Math.max(4, q.hmot * v.L / 4), sx = (A.x + B.x) / 2, sy = (A.y + B.y) / 2;
      v.cela = false; v.zlomena = true;
      const dal = (a, b) => vazby.push({ a, b, L: v.L / 2, k: Math.min(v.k * 2, 5e7), prut: v.prut, pid: v.pid, deck: v.deck, lano: v.lano, tah: v.tah * 2, tlak: Infinity, N: 0, cela: true, kus: true });
      const boc = duvod === 'tah' || v.lano ? 0 : 0.04 * v.L, nx = -(B.y - A.y) / v.L, ny = (B.x - A.x) / v.L, smer = ny > 0 ? -1 : 1;
      const c1 = novyBod(sx + smer * nx * boc, sy + smer * ny * boc, h, 'kus'); body[c1].vx = (A.vx + B.vx) / 2; body[c1].vy = (A.vy + B.vy) / 2; body[c1].plave = q.mat === 'drevo';
      if (duvod === 'tah' || v.lano) { const c2 = novyBod(sx, sy, h, 'kus'); body[c2].vx = body[c1].vx; body[c2].vy = body[c1].vy; body[c2].plave = q.mat === 'drevo'; dal(v.a, c1); dal(c2, v.b); }
      else { dal(v.a, c1); dal(c1, v.b); }
      udalosti.push({ typ: v.lano || duvod === 'tah' ? 'prasknuti' : 'zlomeni', t: st.t, x: sx, y: sy, prut: v.prut });
    }
    // vozidlo: kola + tuhý rám (bod nad koly spojený se všemi koly části)
    const voz = M.VOZIDLA[m.vozidlo], stoji = o.s == null, s0 = stoji ? -1.2 : o.s, ramy = [];
    const vyskaCesty = x => { if (x <= 0) return 0; if (x >= T.L) return y1; const tr = o.trasa || M.trasa(m); const u = tr.ok && M.usekV(tr.useky, x); if (!u) return 0; const t = (x - u.x0) / (u.x1 - u.x0); const A = body[u.a], B = body[u.b]; return A.y + (B.y - A.y) * t; };
    if (voz) for (const cast of voz.casti) {
      const moje = cast.map(i => { const [d, t] = voz.napravy[i], x = s0 - d, j = novyBod(x, vyskaCesty(x) + R, t * 1000 / M.ROVIN * 0.85, 'kolo'); body[j].naprava = i; body[j].vx = stoji ? 0 : voz.v; kola.push(j); return j; });
      const xs = moje.map(j => body[j].x), hmot = cast.reduce((a, i) => a + voz.napravy[i][1], 0) * 1000 / M.ROVIN * 0.15;
      if (cast.length > 1) {
        const j = novyBod((Math.min(...xs) + Math.max(...xs)) / 2, body[moje[0]].y + 1.6, hmot, 'ram'); body[j].vx = stoji ? 0 : voz.v;
        const spoj = (a, b) => vazby.push({ a, b, L: Math.hypot(body[a].x - body[b].x, body[a].y - body[b].y), k: 2e7, prut: -1, tuha: true, cela: true, tah: Infinity, tlak: Infinity, N: 0 });
        moje.forEach((a, i) => { spoj(a, j); if (i) spoj(moje[i - 1], a); });
        ramy.push({ kola: moje, ram: j });
      } else ramy.push({ kola: moje, ram: -1 });
    }
    for (let i = 1; i < ramy.length && voz.casti[0].length > 1; i++) { const a = ramy[i - 1].kola[ramy[i - 1].kola.length - 1], b = ramy[i].kola[0]; vazby.push({ a, b, L: Math.hypot(body[a].x - body[b].x, body[a].y - body[b].y), k: 1e6, prut: -1, tuha: true, sprahlo: true, cela: true, tah: Infinity, tlak: Infinity, N: 0 });
      const c = ramy[i].ram; if (m.vozidlo === 'kamion' && c >= 0) vazby.push({ a, b: c, L: Math.hypot(body[a].x - body[c].x, body[a].y - body[c].y), k: 1e6, prut: -1, tuha: true, sprahlo: true, cela: true, tah: Infinity, tlak: Infinity, N: 0 }); }   // návěs leží na točnici tahače

    const st = { t: 0, body, vazby, kola, ramy, udalosti, krok, praskni, klid: 0 };
    for (const p of o.praskle || []) if (p.prut >= 0) praskni(vazby[p.prut], p.duvod);

    function podkrok() {
      const h = H, utl = Math.exp(-(o.tlumeni || 0.25) * h);
      for (const b of body) {
        b.px = b.x; b.py = b.y;
        let ay = -G;
        if (b.y < -T.voda) {
          const d = Math.exp(-(b.plave ? 4 : 2.2) * h); b.vx *= d; b.vy *= d; ay = b.plave ? 6 : -4;
          if (!b.voda) { b.voda = true; if (b.vy < -1.5) udalosti.push({ typ: 'voda', t: st.t, x: b.x, y: -T.voda, sila: Math.min(3, b.hmot * Math.abs(b.vy) / 1500) }); }
        } else if (b.y > -T.voda + 0.3) b.voda = false;
        b.vy += ay * h; b.vx *= utl; b.vy *= utl;
        b.x += b.vx * h; b.y += b.vy * h;
        if (b.fy && !b.fx && Math.abs(b.x - b.X) > 0.5) b.fy = false;      // nosník sjel z posuvného ložiska
        if (b.fx) b.x = b.X; if (b.fy) b.y = b.Y;
      }
      for (const v of vazby) {
        if (!v.cela) continue;
        const A = body[v.a], B = body[v.b], dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 1e-9, C = l - v.L;
        if (v.lano && C < 0) { v.N *= 0.97; continue; }
        const nx = dx / l, ny = dy / l;
        const wa = A.w * ((A.fx ? 0 : nx * nx) + (A.fy ? 0 : ny * ny)), wb = B.w * ((B.fx ? 0 : nx * nx) + (B.fy ? 0 : ny * ny)), al = 1 / (v.k * h * h);
        const lam = -C / (wa + wb + al);
        if (!A.fx) A.x -= lam * nx * A.w; if (!A.fy) A.y -= lam * ny * A.w; if (!B.fx) B.x += lam * nx * B.w; if (!B.fy) B.y += lam * ny * B.w;
        v.N += (-lam / (h * h) - v.N) * 0.03;       // vyhlazeno přes ~30 ms: dlouhodobá síla, ne kmit výpočtu
      }
      // kola na mostovce
      for (const j of kola) {
        const b = body[j]; b.kontakt = false;
        for (const v of vazby) {
          if (!v.deck || !v.cela) continue;
          let A = body[v.a], B = body[v.b]; if (A.x > B.x) [A, B] = [B, A];
          const d = B.x - A.x; if (d < 0.15 || b.x < A.x || b.x > B.x || Math.abs(B.y - A.y) > 1.5 * d) continue;
          const t = (b.x - A.x) / d, ys = A.y + (B.y - A.y) * t, hl = ys + R - b.y;
          if (hl > 0 && hl < 0.7) {
            // tlak kola působí kolmo na mostovku: na skloněném poli tlačí i do strany, jinak by ujíždějící pole kolo vystřelilo vzhůru
            const l = Math.hypot(d, B.y - A.y), nx = -(B.y - A.y) / l, ny = d / l, dp = B.px - A.px, tp = Math.abs(dp) > 0.05 ? (b.px - A.px) / dp : t, lp = Math.hypot(dp, B.py - A.py) || l;
            const hp = (A.py + (B.py - A.py) * tp + R - b.py) * Math.abs(dp) / lp, hn = hl * ny, hm = q => q.w * ((q.fx ? 0 : nx * nx) + (q.fy ? 0 : ny * ny)), w = b.w + (1 - t) * (1 - t) * hm(A) + t * t * hm(B);
            const la = Math.min(hn, 0.004, Math.max(0, hn - hp + 0.8 * h)) / w;   // hluboký průnik se vytlačuje nejvýš 0,8 m/s – kontakt nesmí dodávat energii
            b.x += la * b.w * nx; b.y += la * b.w * ny; for (const [q, k] of [[A, 1 - t], [B, t]]) { if (!q.fx) q.x -= la * q.w * k * nx; if (!q.fy) q.y -= la * q.w * k * ny; } b.kontakt = true;
          }
        }
      }
      for (const b of body) {                          // skála
        const kolo = b.druh === 'kolo', r = kolo ? R : 0, e = kolo ? 0 : 0.08; if (b.fy && b.fx) continue;   // styčník na hraně břehu se smí trochu pohnout
        if (b.y < -T.hloubka + r) { b.y = b.py = -T.hloubka + r; b.px += (b.x - b.px) * 0.5; }
        // ze skály se těleso vysouvá pomalu a bez rychlosti, ať skok polohy nešvihne zbytkem
        const nahoru = y => { b.y = b.py = Math.min(y, b.y + 0.004); b.kontakt = true; }, bokem = x => { b.x = b.px = b.x < x ? Math.min(x, b.x + 0.004) : Math.max(x, b.x - 0.004); };
        if (b.x < -e && b.y < r) { if (b.x > -0.6 && b.y < r - 0.7) bokem(-e); else if (!b.fy) nahoru(r); }
        if (b.x > T.L + e && b.y < y1 + r) { if (b.x < T.L + 0.6 && b.y < y1 + r - 0.7) bokem(T.L + e); else if (!b.fy) nahoru(y1 + r); }
      }
      let max = 0;
      for (const b of body) { b.vx = (b.x - b.px) / h; b.vy = (b.y - b.py) / h; const v = Math.hypot(b.vx, b.vy), strop = b.druh === 'kus' ? 16 : 40; if (v > strop) { b.vx *= strop / v; b.vy *= strop / v; } if (b.druh !== 'kolo' && v > max) max = v; }
      if (voz) for (const j of kola) { const b = body[j]; if (b.kontakt) { const cil = stoji ? 0 : voz.v; b.vx += (cil - b.vx) * Math.min(1, 6 * h); } }
      if (!o.odolny && st.t > 0.05) for (const v of vazby) if (v.cela && v.prut >= 0 && !v.kus && (v.N > v.tah * 1.1 || (!v.lano && v.N < -v.tlak * 1.1))) praskni(v, v.N > 0 ? 'tah' : 'vzpěr');
      st.t += h; st.rychlost = max;
    }
    let zbytek = 0;
    function krok(dt) { zbytek += Math.min(dt, 0.05); while (zbytek >= H) { podkrok(); zbytek -= H; } }
    return st;
  }
  return { start, R, H };
});
