/* ============================================================
   neon_napisy/trasy.js – trasa LED pásku (středová čára tahu) bez DOM, běží i v node.
   Zdroje: jednotahové písmo (pisma.js, skládání diakritiky), libovolné písmo přes opentype
   (středová čára = rastr + ztenčení Zhang–Suen + vektorizace, nebo obrys), SVG (cesty, čáry, tvary).
   Zpracování: spojení navazujících tahů, rozdělení v ostrých zlomech, zaoblení rohů na poloměr ohybu,
   převzorkování a gaussovské vyhlazení, rozbor křivosti, souběžných tahů a křížení.

   NTRASY.textTahy(text, {pismo, vyska, proklad, radkovani, zarovnani}) → {tahy, chybi}
   NTRASY.fontTahy(font, text, {vyska, proklad, radkovani, zarovnani, rezim, odsazeni}) → {tahy, sila}
   NTRASY.svgTahy(svgText, {mira, rozmer}) → {tahy, pocet}
   NTRASY.zpracuj(tahy, {spojit, zlom, rmin, zaoblit, vyhlazeni, krok}) → [{body, uzavrena, delka, popis}]
   NTRASY.krivost(body, uzavrena, h) → poloměry v bodech;  NTRASY.rozbor(segmenty, {g, stena, rmin}) → {kriticke, blizko, krizeni}
   Souřadnice v mm, y nahoru, střed nápisu v počátku.
   ============================================================ */
(function () {
  'use strict';
  const PISMA = typeof module !== 'undefined' && module.exports ? require('./pisma.js') : window.NEON_PISMA;

  /* ---------------- geometrie lomených čar ---------------- */
  const vzd = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function delka(b, uzavrena) {
    let s = 0;
    for (let i = 1; i < b.length; i++) s += vzd(b[i - 1], b[i]);
    if (uzavrena && b.length > 2) s += vzd(b[b.length - 1], b[0]);
    return s;
  }
  function bezDuplicit(b, eps = 1e-3) {
    const o = [];
    for (const q of b) if (!o.length || vzd(o[o.length - 1], q) > eps) o.push([q[0], q[1]]);
    return o;
  }
  /** Převzorkování po krocích ds (konce zachované; uzavřená bez opakovaného prvního bodu). */
  function prevzorkuj(b, ds, uzavrena) {
    const B = uzavrena ? b.concat([b[0]]) : b;
    const s = [0];
    for (let i = 1; i < B.length; i++) s.push(s[i - 1] + vzd(B[i - 1], B[i]));
    const L = s[s.length - 1];
    if (L < 1e-9) return b.slice(0, 1);
    const n = Math.max(uzavrena ? 3 : 1, Math.round(L / ds)), krok = L / n, out = [];
    let j = 1;
    for (let k = 0; k < (uzavrena ? n : n + 1); k++) {
      const t = Math.min(L, k * krok);
      while (j < s.length - 1 && s[j] < t) j++;
      const d = s[j] - s[j - 1], u = d > 0 ? (t - s[j - 1]) / d : 0;
      out.push([B[j - 1][0] + (B[j][0] - B[j - 1][0]) * u, B[j - 1][1] + (B[j][1] - B[j - 1][1]) * u]);
    }
    if (!uzavrena) out[out.length - 1] = B[B.length - 1].slice();
    return out;
  }
  /** Douglas–Peucker. */
  function zjednodus(b, tol, uzavrena) {
    if (b.length < 3) return b.slice();
    if (uzavrena) {
      // rozdělit v nejvzdálenějším bodě od prvního
      let k = 0, m = -1;
      for (let i = 1; i < b.length; i++) { const d = vzd(b[0], b[i]); if (d > m) { m = d; k = i; } }
      const a = zjednodus(b.slice(0, k + 1), tol, false), c = zjednodus(b.slice(k).concat([b[0]]), tol, false);
      return a.slice(0, -1).concat(c.slice(0, -1));
    }
    const drz = new Uint8Array(b.length); drz[0] = drz[b.length - 1] = 1;
    const zas = [[0, b.length - 1]];
    while (zas.length) {
      const [i, j] = zas.pop();
      const A = b[i], B = b[j], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy);
      let m = -1, k = -1;
      for (let x = i + 1; x < j; x++) {
        const d = l < 1e-12 ? vzd(b[x], A) : Math.abs((b[x][0] - A[0]) * dy - (b[x][1] - A[1]) * dx) / l;
        if (d > m) { m = d; k = x; }
      }
      if (m > tol) { drz[k] = 1; zas.push([i, k], [k, j]); }
    }
    return b.filter((_, i) => drz[i]);
  }
  /** Úhel otočení ve vrcholu (0 = rovně, π = obrat). */
  function otoceni(a, b, c) {
    const u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]];
    const lu = Math.hypot(u[0], u[1]), lv = Math.hypot(v[0], v[1]);
    if (lu < 1e-12 || lv < 1e-12) return 0;
    return Math.acos(Math.max(-1, Math.min(1, (u[0] * v[0] + u[1] * v[1]) / lu / lv)));
  }
  /** Rozdělí lomenou čáru ve vrcholech, kde se otáčí víc než maxUhel (rad) – pásek tam nejde ohnout, musí se přerušit. */
  function rozdelVeZlomech(b, uzavrena, maxUhel, tolDP) {
    const z = zjednodus(b, tolDP, uzavrena);
    if (z.length < 3) return [{ body: b, uzavrena }];
    const n = z.length, ostre = [];
    for (let i = uzavrena ? 0 : 1; i < (uzavrena ? n : n - 1); i++) {
      if (otoceni(z[(i - 1 + n) % n], z[i], z[(i + 1) % n]) > maxUhel) ostre.push(i);
    }
    if (!ostre.length) return [{ body: z, uzavrena }];
    if (uzavrena) {
      // začít v prvním ostrém rohu → otevřená čára, pak dělit ve zbylých
      const s = ostre[0], rot = z.slice(s).concat(z.slice(0, s + 1));
      const zb = ostre.slice(1).map(i => i - s);
      const kusy = [];
      let a = 0;
      for (const i of zb) { kusy.push(rot.slice(a, i + 1)); a = i; }
      kusy.push(rot.slice(a));
      return kusy.filter(k => k.length > 1).map(k => ({ body: k, uzavrena: false }));
    }
    const kusy = [];
    let a = 0;
    for (const i of ostre) { kusy.push(z.slice(a, i + 1)); a = i; }
    kusy.push(z.slice(a));
    return kusy.filter(k => k.length > 1).map(k => ({ body: k, uzavrena: false }));
  }
  /** Zaoblí rohy lomené čáry obloukem poloměru R (tečná délka nejvýš polovina sousedních úseků). */
  function zaobli(b, R, uzavrena, ds) {
    const n = b.length;
    if (n < 3 || R <= 0) return b.slice();
    const out = [];
    for (let i = 0; i < n; i++) {
      const kraj = !uzavrena && (i === 0 || i === n - 1);
      if (kraj) { out.push(b[i]); continue; }
      const A = b[(i - 1 + n) % n], B = b[i], C = b[(i + 1) % n];
      const th = otoceni(A, B, C);
      if (th < 0.035) { out.push(B); continue; }
      const lab = vzd(A, B), lbc = vzd(B, C);
      const tmax = Math.min(lab, lbc) * 0.5;
      const t = Math.min(R * Math.tan(th / 2), tmax), r = t / Math.tan(th / 2);
      if (t < 1e-3) { out.push(B); continue; }
      const u = [(A[0] - B[0]) / lab, (A[1] - B[1]) / lab], v = [(C[0] - B[0]) / lbc, (C[1] - B[1]) / lbc];
      const P1 = [B[0] + u[0] * t, B[1] + u[1] * t];
      // střed oblouku na ose úhlu
      const bis = [u[0] + v[0], u[1] + v[1]], lb = Math.hypot(bis[0], bis[1]);
      const dc = Math.hypot(t, r);
      const S = [B[0] + bis[0] / lb * dc, B[1] + bis[1] / lb * dc];
      const a0 = Math.atan2(P1[1] - S[1], P1[0] - S[0]);
      const kriz = u[0] * v[1] - u[1] * v[0];   // směr otáčení
      const sm = kriz > 0 ? -1 : 1;
      const m = Math.max(2, Math.ceil(r * th / Math.max(0.2, ds)));
      for (let k = 0; k <= m; k++) { const a = a0 + sm * th * k / m; out.push([S[0] + r * Math.cos(a), S[1] + r * Math.sin(a)]); }
    }
    return bezDuplicit(out);
  }
  /** Gaussovské vyhlazení převzorkované čáry (sigma v mm); otevřená čára drží konce (bodová reflexe za koncem). */
  function vyhlad(b, sigma, ds, uzavrena) {
    if (sigma <= 0 || b.length < 3) return b;
    const r = Math.max(1, Math.ceil(3 * sigma / ds)), w = [];
    for (let k = -r; k <= r; k++) w.push(Math.exp(-0.5 * (k * ds / sigma) ** 2));
    const n = b.length;
    const bod = i => {
      if (uzavrena) return b[((i % n) + n) % n];
      if (i < 0) { const q = b[Math.min(n - 1, -i)]; return [2 * b[0][0] - q[0], 2 * b[0][1] - q[1]]; }
      if (i >= n) { const q = b[Math.max(0, 2 * (n - 1) - i)]; return [2 * b[n - 1][0] - q[0], 2 * b[n - 1][1] - q[1]]; }
      return b[i];
    };
    const out = [];
    for (let i = 0; i < n; i++) {
      if (!uzavrena && (i === 0 || i === n - 1)) { out.push(b[i].slice()); continue; }
      let sx = 0, sy = 0, sw = 0;
      for (let k = -r; k <= r; k++) { const q = bod(i + k), ww = w[k + r]; sx += q[0] * ww; sy += q[1] * ww; sw += ww; }
      out.push([sx / sw, sy / sw]);
    }
    return out;
  }

  /* ---------------- spojování tahů ---------------- */
  /** Spojí tahy, jejichž konce leží do tol (mm) a zlom ve spoji je nejvýš maxUhel; přednost má nejrovnější navázání. */
  function spojTahy(tahy, tol, maxUhel) {
    let T = tahy.map(t => ({ body: t.body.slice(), uzavrena: !!t.uzavrena, popis: t.popis || '' })).filter(t => t.body.length > 1);
    const smer = (b, konec) => {   // jednotkový směr ven z konce
      const n = b.length;
      let a, c, i = konec ? n - 1 : 0, j = i;
      // směr přes ~1 mm
      let s = 0;
      while (s < 1 && (konec ? j > 0 : j < n - 1)) { const k = konec ? j - 1 : j + 1; s += vzd(b[j], b[k]); j = k; }
      a = b[j]; c = b[i];
      const l = vzd(a, c) || 1;
      return [(c[0] - a[0]) / l, (c[1] - a[1]) / l];
    };
    for (let opak = 0; opak < 5000; opak++) {
      let nej = null;
      for (let i = 0; i < T.length; i++) {
        if (T[i].uzavrena) continue;
        for (let j = i; j < T.length; j++) {
          if (T[j].uzavrena) continue;
          for (const ki of [true, false]) for (const kj of [true, false]) {
            if (i === j && ki === kj) continue;
            const pi = ki ? T[i].body[T[i].body.length - 1] : T[i].body[0];
            const pj = kj ? T[j].body[T[j].body.length - 1] : T[j].body[0];
            const d = vzd(pi, pj);
            if (d > tol) continue;
            if (i === j && T[i].body.length < 4) continue;
            const si = smer(T[i].body, ki), sj = smer(T[j].body, kj);
            // navázání rovně: směr ven z i je opačný směru ven z j
            const zl = Math.acos(Math.max(-1, Math.min(1, -(si[0] * sj[0] + si[1] * sj[1]))));
            if (zl > maxUhel) continue;
            const cena = d / tol + zl;
            if (!nej || cena < nej.cena) nej = { i, j, ki, kj, cena };
          }
        }
      }
      if (!nej) break;
      const { i, j, ki, kj } = nej;
      if (i === j) { T[i].uzavrena = true; T[i].body = T[i].body.slice(0, -1); if (vzd(T[i].body[0], T[i].body[T[i].body.length - 1]) < 1e-6) T[i].body.pop(); continue; }
      const a = ki ? T[i].body : T[i].body.slice().reverse();      // končí ve spoji
      const b = kj ? T[j].body.slice().reverse() : T[j].body;      // začíná ve spoji
      const spoj = a.concat(vzd(a[a.length - 1], b[0]) < 1e-6 ? b.slice(1) : b);
      const popis = T[i].popis + (T[j].popis && !T[i].popis.endsWith(T[j].popis) ? T[j].popis : '');
      T[i] = { body: spoj, uzavrena: false, popis };
      T.splice(j, 1);
    }
    return T;
  }

  /* ---------------- jednotahové písmo ---------------- */
  const cacheGlyfu = new Map();
  function rozbal(def) {
    if (!def) return null;
    const tahy = def[1] ? def[1].split('|').map(s => { const c = s.split(' ').map(Number), b = []; for (let i = 0; i < c.length; i += 2) b.push([c[i], c[i + 1]]); return b; }) : [];
    return { adv: def[0], tahy };
  }
  const obalTahu = tahy => {
    const o = [Infinity, Infinity, -Infinity, -Infinity];
    for (const t of tahy) for (const [x, y] of t) { o[0] = Math.min(o[0], x); o[1] = Math.min(o[1], y); o[2] = Math.max(o[2], x); o[3] = Math.max(o[3], y); }
    return o;
  };
  /** Značka (háček, kroužek, čárka) převzatá ze vzorového písmene: tahy nad tělem písmene + střed vzorového základu. */
  function znacka(P, druh, velka) {
    const vzor = { 0x30C: ['č', 'c', 'Č', 'C'], 0x30A: ['å', 'a', 'Å', 'A'], 0x301: ['á', 'a', 'Á', 'A'] }[druh];
    if (!vzor) return null;
    const g = rozbal(P.g[velka ? vzor[2] : vzor[0]]), z = rozbal(P.g[velka ? vzor[3] : vzor[1]]);
    if (!g || !z) return null;
    const mez = velka ? P.cap * 0.92 : P.xh * 1.08;
    const tahy = g.tahy.filter(t => Math.min(...t.map(q => q[1])) > mez);
    if (!tahy.length) return null;
    const oz = obalTahu(z.tahy);
    return { tahy, cx: (oz[0] + oz[2]) / 2, top: obalTahu(z.tahy)[3] };
  }
  /** Glyf jednotahového písma; chybějící znak s diakritikou se složí. */
  function glyf(idPisma, znak) {
    const k = idPisma + '\u0000' + znak;
    if (cacheGlyfu.has(k)) return cacheGlyfu.get(k);
    const P = PISMA[idPisma] || PISMA.allure;
    let g = rozbal(P.g[znak]);
    if (!g) {
      const nfd = znak.normalize('NFD');
      const zak = rozbal(P.g[nfd[0]]);
      if (zak && nfd.length > 1) {
        g = { adv: zak.adv, tahy: zak.tahy.map(t => t.slice()) };
        const velka = nfd[0] !== nfd[0].toLowerCase();
        const ob = obalTahu(zak.tahy);
        for (const m of nfd.slice(1)) {
          const kod = m.codePointAt(0);
          const dlouha = !velka && 'dtlL'.includes(nfd[0]) && (kod === 0x30C);   // ď ť ľ: háček jako apostrof
          const z = znacka(P, dlouha ? 0x301 : kod, velka);
          if (!z) { g = null; break; }
          const oz = obalTahu(z.tahy);
          let dx, dy = 0;
          if (dlouha) { dx = ob[2] + P.cap * 0.04 - oz[0]; dy = ob[3] - oz[3]; }
          else {
            dx = (ob[0] + ob[2]) / 2 - z.cx;
            // vyšší základ (např. kurzívní tvar) → posunout značku nad něj
            dy = Math.max(0, ob[3] - z.top);
          }
          for (const t of z.tahy) g.tahy.push(t.map(([x, y]) => [x + dx, y + dy]));
        }
      }
    }
    cacheGlyfu.set(k, g);
    return g;
  }
  /** Rozvrží text do řádků; vrací tahy v mm (y nahoru, střed v počátku). */
  function textTahy(text, o) {
    const P = PISMA[o.pismo] || PISMA.allure;
    const s = o.vyska / P.cap, radky = String(text || '').split('\n'), chybi = new Set();
    const tahy = [];
    const sirky = [];
    radky.forEach((radek, ri) => {
      let x = 0;
      const zac = tahy.length;
      for (const zn of radek) {
        if (zn === ' ') { x += (rozbal(P.g[' ']) || { adv: 300 }).adv * s + (o.proklad || 0); continue; }
        let g = glyf(o.pismo, zn);
        if (!g) { chybi.add(zn); g = glyf(o.pismo, '?'); if (!g) continue; }
        const y0 = -ri * (o.radkovani || 1.4) * o.vyska;
        for (const t of g.tahy) tahy.push({ body: t.map(([gx, gy]) => [x + gx * s, y0 + gy * s]), popis: zn, radek: ri });
        x += g.adv * s + (o.proklad || 0);
      }
      sirky.push([zac, tahy.length, x - (o.proklad || 0)]);
    });
    // zarovnání řádků
    const max = Math.max(0, ...sirky.map(r => r[2]));
    for (const [a, b, w] of sirky) {
      const dx = o.zarovnani === 'vlevo' ? 0 : o.zarovnani === 'vpravo' ? max - w : (max - w) / 2;
      for (let i = a; i < b; i++) for (const q of tahy[i].body) q[0] += dx;
    }
    vystred(tahy);
    return { tahy, chybi: [...chybi] };
  }
  function vystred(tahy) {
    const o = obalTahu(tahy.map(t => t.body));
    if (!Number.isFinite(o[0])) return;
    const cx = (o[0] + o[2]) / 2, cy = (o[1] + o[3]) / 2;
    for (const t of tahy) for (const q of t.body) { q[0] -= cx; q[1] -= cy; }
  }
  /** Popisky (čísla dílů, vůle) jednotahovým písmem: lomené čáry v mm, levý dolní roh v (x, y). */
  function popisek(text, vyska, x, y, pismo = 'hsans', zrcadlit = false) {
    const r = textTahy(text, { pismo, vyska, proklad: vyska * 0.1, zarovnani: 'vlevo' });
    const o = obalTahu(r.tahy.map(t => t.body));
    return r.tahy.map(t => t.body.map(([a, b]) => [zrcadlit ? x + (o[2] - a) : x + a - o[0], y + b - o[1]]));
  }

  /* ---------------- libovolné písmo (opentype) ---------------- */
  /** Obrysy textu z opentype fontu v mm (y nahoru), zploštěné křivky. */
  function obrysyFontu(font, text, o) {
    const cap = (font.tables.os2 && font.tables.os2.sCapHeight) || (() => { const g = font.charToGlyph('H'); const b = g && g.getBoundingBox(); return b && b.y2 > 0 ? b.y2 : font.unitsPerEm * 0.7; })();
    const s = o.vyska / cap, tol = Math.max(0.02, o.vyska / 600);
    const polys = [], radky = String(text || '').split('\n');
    const sirky = [];
    radky.forEach((radek, ri) => {
      const zac = polys.length;
      const y0 = -ri * (o.radkovani || 1.4) * o.vyska;
      let x = 0, pred = null;
      for (const zn of radek) {
        const g = font.charToGlyph(zn);
        if (pred && font.getKerningValue) x += font.getKerningValue(pred, g) * s;
        const cesta = g.getPath(0, 0, font.unitsPerEm);   // y dolů v jednotkách fontu
        let cur = null, px = 0, py = 0;
        const P = (a, b) => [x + a * s, y0 - b * s];
        for (const c of cesta.commands) {
          if (c.type === 'M') { if (cur && cur.length > 2) polys.push(cur); cur = [P(c.x, c.y)]; px = c.x; py = c.y; }
          else if (c.type === 'L') { cur.push(P(c.x, c.y)); px = c.x; py = c.y; }
          else if (c.type === 'Q' || c.type === 'C') {
            const pts = c.type === 'Q' ? [[px, py], [c.x1, c.y1], [c.x, c.y]] : [[px, py], [c.x1, c.y1], [c.x2, c.y2], [c.x, c.y]];
            const dd = c.type === 'Q' ? Math.hypot(pts[0][0] - 2 * pts[1][0] + pts[2][0], pts[0][1] - 2 * pts[1][1] + pts[2][1])
              : Math.max(Math.hypot(pts[0][0] - 2 * pts[1][0] + pts[2][0], pts[0][1] - 2 * pts[1][1] + pts[2][1]), Math.hypot(pts[1][0] - 2 * pts[2][0] + pts[3][0], pts[1][1] - 2 * pts[2][1] + pts[3][1]));
            const n = Math.max(1, Math.min(48, Math.ceil(Math.sqrt(dd * s / tol / 4) * 2)));
            for (let i = 1; i <= n; i++) {
              const t = i / n, u = 1 - t;
              let qx, qy;
              if (c.type === 'Q') { qx = u * u * pts[0][0] + 2 * u * t * pts[1][0] + t * t * pts[2][0]; qy = u * u * pts[0][1] + 2 * u * t * pts[1][1] + t * t * pts[2][1]; }
              else { qx = u * u * u * pts[0][0] + 3 * u * u * t * pts[1][0] + 3 * u * t * t * pts[2][0] + t * t * t * pts[3][0]; qy = u * u * u * pts[0][1] + 3 * u * u * t * pts[1][1] + 3 * u * t * t * pts[2][1] + t * t * t * pts[3][1]; }
              cur.push(P(qx, qy));
            }
            px = c.x; py = c.y;
          } else if (c.type === 'Z') { if (cur && cur.length > 2) polys.push(cur); cur = null; }
        }
        if (cur && cur.length > 2) polys.push(cur);
        x += (g.advanceWidth || 0) * s + (o.proklad || 0);
        pred = g;
      }
      sirky.push([zac, polys.length, x - (o.proklad || 0)]);
    });
    const max = Math.max(0, ...sirky.map(r => r[2]));
    for (const [a, b, w] of sirky) {
      const dx = o.zarovnani === 'vlevo' ? 0 : o.zarovnani === 'vpravo' ? max - w : (max - w) / 2;
      for (let i = a; i < b; i++) for (const q of polys[i]) q[0] += dx;
    }
    return polys.map(b => bezDuplicit(b, 1e-4)).filter(b => b.length > 2);
  }
  const plochaPoly = b => { let a = 0; for (let i = 0, j = b.length - 1; i < b.length; j = i++) a += (b[j][0] + b[i][0]) * (b[j][1] - b[i][1]); return a / 2; };

  /** Rastr mnohoúhelníků pravidlem nenulového vinutí: {m: Uint8Array, W, H, x0, y0, px}. */
  function rastr(polys, px) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const b of polys) for (const [x, y] of b) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    // omezit velikost rastru (~3,5 Mpx)
    while (((x1 - x0) / px + 6) * ((y1 - y0) / px + 6) > 3.5e6) px *= 1.25;
    x0 -= 3 * px; y0 -= 3 * px;
    const W = Math.ceil((x1 - x0) / px) + 4, H = Math.ceil((y1 - y0) / px) + 4, m = new Uint8Array(W * H);
    const hrany = [];
    for (const b of polys) for (let i = 0, j = b.length - 1; i < b.length; j = i++) {
      const a = b[j], c = b[i];
      if (a[1] === c[1]) continue;
      hrany.push(a[1] < c[1] ? [a[0], a[1], c[0], c[1], 1] : [c[0], c[1], a[0], a[1], -1]);
    }
    for (let r = 0; r < H; r++) {
      const y = y0 + (r + 0.5) * px, X = [];
      for (const h of hrany) if (y >= h[1] && y < h[3]) X.push([h[0] + (y - h[1]) / (h[3] - h[1]) * (h[2] - h[0]), h[4]]);
      X.sort((a, b) => a[0] - b[0]);
      let w = 0;
      for (let k = 0; k < X.length - 1; k++) {
        w += X[k][1];
        if (w !== 0) {
          const c0 = Math.max(0, Math.ceil((X[k][0] - x0) / px - 0.5)), c1 = Math.min(W - 1, Math.floor((X[k + 1][0] - x0) / px - 0.5));
          for (let c = c0; c <= c1; c++) m[r * W + c] = 1;
        }
      }
    }
    return { m, W, H, x0, y0, px };
  }
  /** Ztenčení Zhang–Suen (na místě). */
  function ztenci(R) {
    const { m, W, H } = R;
    const smaz = [];
    let zmena = true;
    const P = (r, c) => m[r * W + c];
    while (zmena) {
      zmena = false;
      for (let krok = 0; krok < 2; krok++) {
        smaz.length = 0;
        for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) {
          if (!m[r * W + c]) continue;
          const p2 = P(r - 1, c), p3 = P(r - 1, c + 1), p4 = P(r, c + 1), p5 = P(r + 1, c + 1), p6 = P(r + 1, c), p7 = P(r + 1, c - 1), p8 = P(r, c - 1), p9 = P(r - 1, c - 1);
          const B = p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
          if (B < 2 || B > 6) continue;
          const A = (!p2 && p3) + (!p3 && p4) + (!p4 && p5) + (!p5 && p6) + (!p6 && p7) + (!p7 && p8) + (!p8 && p9) + (!p9 && p2);
          if (A !== 1) continue;
          if (krok === 0 ? (p2 * p4 * p6 || p4 * p6 * p8) : (p2 * p4 * p8 || p2 * p6 * p8)) continue;
          smaz.push(r * W + c);
        }
        if (smaz.length) { zmena = true; for (const i of smaz) m[i] = 0; }
      }
    }
    return R;
  }
  /** Kostra → lomené čáry mezi uzly (konce, rozvětvení), odstraní krátké výběžky. */
  function vektorizuj(R, vybezek) {
    const { m, W, H, x0, y0, px } = R;
    const SOUS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    const sous = i => { const r = (i / W) | 0, c = i % W, o = []; for (const [dr, dc] of SOUS) { const j = (r + dr) * W + c + dc; if (r + dr >= 0 && r + dr < H && c + dc >= 0 && c + dc < W && m[j]) o.push(j); } return o; };
    const stupen = new Map();
    for (let i = 0; i < m.length; i++) if (m[i]) stupen.set(i, sous(i).length);
    const uzel = i => stupen.get(i) !== 2;
    const navstiveno = new Set(), cesty = [];
    const klic = (a, b) => (a < b ? a * 1e8 + b : b * 1e8 + a);
    for (const [i] of stupen) {
      if (!uzel(i)) continue;
      for (const j of sous(i)) {
        if (navstiveno.has(klic(i, j))) continue;
        const c = [i];
        let pred = i, ted = j;
        navstiveno.add(klic(i, j));
        while (true) {
          c.push(ted);
          if (uzel(ted)) break;
          const dalsi = sous(ted).filter(x => x !== pred && !navstiveno.has(klic(ted, x)));
          if (!dalsi.length) break;
          navstiveno.add(klic(ted, dalsi[0]));
          pred = ted; ted = dalsi[0];
        }
        cesty.push(c);
      }
    }
    // čisté smyčky (všechny body stupně 2)
    for (const [i, s] of stupen) {
      if (s !== 2 || sous(i).some(j => navstiveno.has(klic(i, j)))) continue;
      const c = [i];
      let pred = i, ted = sous(i)[0];
      navstiveno.add(klic(i, ted));
      while (ted !== i) {
        c.push(ted);
        const dalsi = sous(ted).filter(x => x !== pred && !navstiveno.has(klic(ted, x)));
        if (!dalsi.length) break;
        navstiveno.add(klic(ted, dalsi[0]));
        pred = ted; ted = dalsi[0];
      }
      c.push(i);
      cesty.push(c);
    }
    const mm = i => [x0 + ((i % W) + 0.5) * px, y0 + (((i / W) | 0) + 0.5) * px];
    const out = [];
    for (const c of cesty) {
      const b = c.map(mm), L = delka(b);
      const k1 = stupen.get(c[0]) === 1, k2 = stupen.get(c[c.length - 1]) === 1;
      if ((k1 !== k2) && L < vybezek) continue;            // výběžek ke konci
      if (!k1 && !k2 && c[0] !== c[c.length - 1] && L < px * 2.5) continue;   // vnitřek shluku rozvětvení
      const uz = c.length > 3 && c[0] === c[c.length - 1];
      out.push({ body: uz ? b.slice(0, -1) : b, uzavrena: uz });
    }
    return out;
  }
  /** Tahy z libovolného písma: rezim 'stred' (kostra) nebo 'obrys' (obrys tučného písma odsazený dovnitř). */
  function fontTahy(font, text, o) {
    const polys = obrysyFontu(font, text, o);
    if (!polys.length) return { tahy: [], sila: 0 };
    let plocha = 0;
    for (const b of polys) plocha += plochaPoly(b);
    plocha = Math.abs(plocha);
    if (o.rezim === 'obrys') {
      const tahy = [];
      const CL = typeof module !== 'undefined' && module.exports ? require('../lib/clipper.min.js') : window.ClipperLib;
      const SC = 1000;
      const co = new CL.ClipperOffset(2, SC * 0.02);
      co.AddPaths(polys.map(b => b.map(([x, y]) => ({ X: Math.round(x * SC), Y: Math.round(y * SC) }))), CL.JoinType.jtRound, CL.EndType.etClosedPolygon);
      // sjednocení (nenulové vinutí) a odsazení dovnitř
      const c = new CL.Clipper();
      c.AddPaths(polys.map(b => b.map(([x, y]) => ({ X: Math.round(x * SC), Y: Math.round(y * SC) }))), CL.PolyType.ptSubject, true);
      const sj = new CL.Paths();
      c.Execute(CL.ClipType.ctUnion, sj, CL.PolyFillType.pftNonZero, CL.PolyFillType.pftNonZero);
      const co2 = new CL.ClipperOffset(2, SC * 0.02);
      co2.AddPaths(sj, CL.JoinType.jtRound, CL.EndType.etClosedPolygon);
      const vys = new CL.Paths();
      co2.Execute(vys, -Math.max(0, o.odsazeni || 0) * SC);
      for (const p of vys) tahy.push({ body: p.map(q => [q.X / SC, q.Y / SC]), uzavrena: true, popis: '' });
      vystred(tahy);
      return { tahy, sila: 0 };
    }
    // středová čára: rastr s ~10 px na sílu tahu
    let x0 = Infinity, x1 = -Infinity;
    for (const b of polys) for (const [x] of b) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    let obvod = 0;
    for (const b of polys) obvod += delka(b, true);
    const sila0 = 2 * plocha / Math.max(1, obvod);          // hrubý odhad síly tahu
    const px = Math.max(0.08, Math.min(1, sila0 / 9));
    const R = ztenci(rastr(polys, px));
    let delkaKostry = 0;
    for (let i = 0; i < R.m.length; i++) if (R.m[i]) delkaKostry++;
    const sila = plocha / Math.max(1, delkaKostry * R.px);
    const tahy = vektorizuj(R, Math.max(3 * R.px, sila * 0.9)).map(t => ({ body: zjednodus(t.body, R.px * 0.6, t.uzavrena), uzavrena: t.uzavrena, popis: '' }));
    vystred(tahy);
    return { tahy, sila };
  }

  /* ---------------- SVG ---------------- */
  const nasob = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
  function transformace(t) {
    let M = [1, 0, 0, 1, 0, 0];
    const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g;
    let m;
    while ((m = re.exec(t || ''))) {
      const a = m[2].split(/[\s,]+/).filter(Boolean).map(Number);
      let T = [1, 0, 0, 1, 0, 0];
      if (m[1] === 'matrix') T = a.slice(0, 6);
      else if (m[1] === 'translate') T = [1, 0, 0, 1, a[0] || 0, a[1] || 0];
      else if (m[1] === 'scale') T = [a[0], 0, 0, a[1] === undefined ? a[0] : a[1], 0, 0];
      else if (m[1] === 'rotate') {
        const r = (a[0] || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
        T = [c, s, -s, c, 0, 0];
        if (a.length >= 3) T = nasob(nasob([1, 0, 0, 1, a[1], a[2]], T), [1, 0, 0, 1, -a[1], -a[2]]);
      } else if (m[1] === 'skewX') T = [1, 0, Math.tan(a[0] * Math.PI / 180), 1, 0, 0];
      else if (m[1] === 'skewY') T = [1, Math.tan(a[0] * Math.PI / 180), 0, 1, 0, 0];
      M = nasob(M, T);
    }
    return M;
  }
  /** Data cesty SVG → [{body, uzavrena}] (zploštěné, v jednotkách SVG). */
  function cestaSvg(d, tol) {
    const tok = String(d).match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
    const out = [];
    let i = 0, cmd = '', x = 0, y = 0, sx = 0, sy = 0, cur = null, lcx = 0, lcy = 0, lq = null;
    const num = () => Number(tok[i++]);
    const jeCislo = () => i < tok.length && !/[A-Za-z]/.test(tok[i]);
    const konec = (uz) => { if (cur && cur.length > 1) out.push({ body: cur, uzavrena: uz }); cur = null; };
    const krivka = (pts, typ) => {
      const dd = typ === 2 ? Math.hypot(pts[0][0] - 2 * pts[1][0] + pts[2][0], pts[0][1] - 2 * pts[1][1] + pts[2][1])
        : Math.max(Math.hypot(pts[0][0] - 2 * pts[1][0] + pts[2][0], pts[0][1] - 2 * pts[1][1] + pts[2][1]), Math.hypot(pts[1][0] - 2 * pts[2][0] + pts[3][0], pts[1][1] - 2 * pts[2][1] + pts[3][1]));
      const n = Math.max(2, Math.min(64, Math.ceil(Math.sqrt(dd / tol) * 1.6)));
      for (let k = 1; k <= n; k++) {
        const t = k / n, u = 1 - t;
        if (typ === 2) cur.push([u * u * pts[0][0] + 2 * u * t * pts[1][0] + t * t * pts[2][0], u * u * pts[0][1] + 2 * u * t * pts[1][1] + t * t * pts[2][1]]);
        else cur.push([u * u * u * pts[0][0] + 3 * u * u * t * pts[1][0] + 3 * u * t * t * pts[2][0] + t * t * t * pts[3][0], u * u * u * pts[0][1] + 3 * u * u * t * pts[1][1] + 3 * u * t * t * pts[2][1] + t * t * t * pts[3][1]]);
      }
    };
    while (i < tok.length) {
      if (/[A-Za-z]/.test(tok[i])) cmd = tok[i++];
      else if (!cmd) { i++; continue; }
      const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
      if (C === 'Z') { if (cur) { x = sx; y = sy; konec(true); } lq = null; cmd = ''; continue; }
      if (!jeCislo()) { i++; continue; }
      if (C === 'M') {
        konec(false);
        x = (rel ? x : 0) + num(); y = (rel ? y : 0) + num(); sx = x; sy = y; cur = [[x, y]];
        cmd = rel ? 'l' : 'L'; lq = null; continue;
      }
      if (!cur) cur = [[x, y]];
      if (C === 'L') { x = (rel ? x : 0) + num(); y = (rel ? y : 0) + num(); cur.push([x, y]); lq = null; }
      else if (C === 'H') { x = (rel ? x : 0) + num(); cur.push([x, y]); lq = null; }
      else if (C === 'V') { y = (rel ? y : 0) + num(); cur.push([x, y]); lq = null; }
      else if (C === 'C' || C === 'S') {
        let x1, y1;
        if (C === 'C') { x1 = (rel ? x : 0) + num(); y1 = (rel ? y : 0) + num(); }
        else if (lq === 'c') { x1 = 2 * x - lcx; y1 = 2 * y - lcy; } else { x1 = x; y1 = y; }
        const x2 = (rel ? x : 0) + num(), y2 = (rel ? y : 0) + num(), xe = (rel ? x : 0) + num(), ye = (rel ? y : 0) + num();
        krivka([[x, y], [x1, y1], [x2, y2], [xe, ye]], 3);
        lcx = x2; lcy = y2; x = xe; y = ye; lq = 'c';
      } else if (C === 'Q' || C === 'T') {
        let x1, y1;
        if (C === 'Q') { x1 = (rel ? x : 0) + num(); y1 = (rel ? y : 0) + num(); }
        else if (lq === 'q') { x1 = 2 * x - lcx; y1 = 2 * y - lcy; } else { x1 = x; y1 = y; }
        const xe = (rel ? x : 0) + num(), ye = (rel ? y : 0) + num();
        krivka([[x, y], [x1, y1], [xe, ye]], 2);
        lcx = x1; lcy = y1; x = xe; y = ye; lq = 'q';
      } else if (C === 'A') {
        let rx = Math.abs(num()), ry = Math.abs(num());
        const fi = num() * Math.PI / 180, fa = num(), fs = num();
        const xe = (rel ? x : 0) + num(), ye = (rel ? y : 0) + num();
        if (rx < 1e-9 || ry < 1e-9) { cur.push([xe, ye]); x = xe; y = ye; continue; }
        const cf = Math.cos(fi), sf = Math.sin(fi);
        const dx = (x - xe) / 2, dy = (y - ye) / 2, x1 = cf * dx + sf * dy, y1 = -sf * dx + cf * dy;
        const lam = x1 * x1 / rx / rx + y1 * y1 / ry / ry;
        if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
        const zn = (fa === fs ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1) / (rx * rx * y1 * y1 + ry * ry * x1 * x1)));
        const cx1 = zn * rx * y1 / ry, cy1 = -zn * ry * x1 / rx;
        const cx = cf * cx1 - sf * cy1 + (x + xe) / 2, cy = sf * cx1 + cf * cy1 + (y + ye) / 2;
        const ug = (ux, uy, vx, vy) => { const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy); return a; };
        const t1 = ug(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
        let dt = ug((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
        if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
        const n = Math.max(4, Math.min(180, Math.ceil(Math.abs(dt) * Math.sqrt(Math.max(rx, ry) / tol) / 2)));
        for (let k = 1; k <= n; k++) {
          const t = t1 + dt * k / n;
          cur.push([cf * rx * Math.cos(t) - sf * ry * Math.sin(t) + cx, sf * rx * Math.cos(t) + cf * ry * Math.sin(t) + cy]);
        }
        x = xe; y = ye; lq = null;
      } else i++;
    }
    konec(false);
    return out;
  }
  const atr = (s, jm) => { const m = new RegExp('(?:^|\\s)' + jm + '\\s*=\\s*("([^"]*)"|\'([^\']*)\')').exec(s); return m ? (m[2] !== undefined ? m[2] : m[3]) : null; };
  /** SVG text → tahy v mm: rozmer = cílová šířka (mira 'sirka') nebo výška ('vyska'); y obrácené (SVG míří dolů). */
  function svgTahy(svg, o) {
    const text = String(svg || '').replace(/<!--[\s\S]*?-->/g, '').replace(/<(defs|clipPath|mask|symbol|style|metadata|title|desc)\b[\s\S]*?<\/\1>/gi, '');
    const re = /<(\/?)([a-zA-Z:]+)\b([^>]*?)(\/?)>/g;
    const zas = [[1, 0, 0, 1, 0, 0]], raw = [];
    let m;
    const tol0 = 0.05;
    const pridej = (tahy, M) => {
      for (const t of tahy) raw.push({ body: t.body.map(([x, y]) => [M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5]]), uzavrena: t.uzavrena });
    };
    // měřítko kvůli toleranci křivek: odhad z viewBox / width
    const vb = /viewBox\s*=\s*["']([^"']+)["']/.exec(text);
    let rozsah = 100;
    if (vb) { const v = vb[1].split(/[\s,]+/).map(Number); rozsah = Math.max(v[2] || 100, v[3] || 100); }
    const tol = rozsah / 20000;
    while ((m = re.exec(text))) {
      const [, zav, tag0, at, samo] = m;
      const tag = tag0.toLowerCase().replace(/^svg:/, '');
      if (zav) { if (tag === 'g' || tag === 'svg' || tag === 'a') zas.pop(); if (!zas.length) zas.push([1, 0, 0, 1, 0, 0]); continue; }
      const M = nasob(zas[zas.length - 1], transformace(atr(at, 'transform')));
      if ((tag === 'g' || tag === 'svg' || tag === 'a') && !samo) { zas.push(tag === 'svg' ? zas[zas.length - 1] : M); continue; }
      const n = k => Number(atr(at, k)) || 0;
      if (tag === 'path') pridej(cestaSvg(atr(at, 'd') || '', tol), M);
      else if (tag === 'line') pridej([{ body: [[n('x1'), n('y1')], [n('x2'), n('y2')]], uzavrena: false }], M);
      else if (tag === 'polyline' || tag === 'polygon') {
        const c = (atr(at, 'points') || '').trim().split(/[\s,]+/).map(Number), b = [];
        for (let k = 0; k + 1 < c.length; k += 2) b.push([c[k], c[k + 1]]);
        if (b.length > 1) pridej([{ body: b, uzavrena: tag === 'polygon' }], M);
      } else if (tag === 'rect') {
        const x = n('x'), y = n('y'), w = n('width'), h = n('height');
        if (w > 0 && h > 0) pridej([{ body: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], uzavrena: true }], M);
      } else if (tag === 'circle' || tag === 'ellipse') {
        const cx = n('cx'), cy = n('cy'), rx = tag === 'circle' ? n('r') : n('rx'), ry = tag === 'circle' ? n('r') : n('ry');
        if (rx > 0 && ry > 0) {
          const k = Math.max(24, Math.min(720, Math.ceil(Math.PI / Math.acos(Math.max(-1, 1 - tol / Math.max(rx, ry))))));
          pridej([{ body: Array.from({ length: k }, (_, i) => [cx + rx * Math.cos(2 * Math.PI * i / k), cy + ry * Math.sin(2 * Math.PI * i / k)]), uzavrena: true }], M);
        }
      }
    }
    // měřítko na zadaný rozměr, y nahoru
    const ob = obalTahu(raw.map(t => t.body));
    if (!raw.length || !Number.isFinite(ob[0])) return { tahy: [], pocet: 0 };
    const w = ob[2] - ob[0], h = ob[3] - ob[1];
    const s = o.mira === 'vyska' ? o.rozmer / Math.max(h, 1e-9) : o.rozmer / Math.max(w, 1e-9);
    const tahy = raw.map(t => ({ body: bezDuplicit(t.body.map(([x, y]) => [x * s, -y * s]), tol0 / 4), uzavrena: t.uzavrena, popis: '' })).filter(t => t.body.length > 1);
    // uzavřená cesta zadaná bez Z (konec = začátek)
    for (const t of tahy) if (!t.uzavrena && t.body.length > 3 && vzd(t.body[0], t.body[t.body.length - 1]) < 0.05) { t.body.pop(); t.uzavrena = true; }
    vystred(tahy);
    return { tahy, pocet: raw.length };
  }

  /* ---------------- zpracování a rozbor ---------------- */
  /** Surové tahy → segmenty pásku. o = {spojit (mm), zlom (°), rmin (mm), zaoblit, vyhlazeni (mm σ), krok (mm vzorkování)} */
  function zpracuj(tahy, o) {
    const ds = o.krok || 0.5, maxZlom = (o.zlom == null ? 120 : o.zlom) * Math.PI / 180;
    // 1. spojit navazující tahy (zlom ve spoji nejvýš maxZlom)
    let T = spojTahy(tahy.map(t => ({ body: bezDuplicit(t.body), uzavrena: t.uzavrena, popis: t.popis })), o.spojit || 0.5, maxZlom);
    // 2. rozdělit v ostrých zlomech
    const kusy = [];
    for (const t of T) for (const k of rozdelVeZlomech(t.body, t.uzavrena, maxZlom, Math.max(0.02, ds * 0.1))) kusy.push(Object.assign(k, { popis: t.popis }));
    // 3. zaoblení rohů, převzorkování, vyhlazení
    const out = [];
    for (const k of kusy) {
      let b = bezDuplicit(k.body, 1e-4);
      if (b.length < 2) continue;
      if (o.zaoblit && o.rmin > 0) b = zaobli(zjednodus(b, o.tolZaobleni != null ? o.tolZaobleni : Math.max(0.1, o.rmin * 0.03), k.uzavrena), o.rmin, k.uzavrena, ds);
      b = prevzorkuj(b, ds, k.uzavrena);
      if (o.vyhlazeni > 0) b = vyhlad(b, o.vyhlazeni, ds, k.uzavrena);
      if (b.length < 2) continue;
      out.push({ body: b, uzavrena: k.uzavrena && b.length > 2, delka: delka(b, k.uzavrena), popis: k.popis || '' });
    }
    // 4. zdvojené úseky (tah zpět po sobě) – pásek jimi vede jen jednou
    if (o.zdvojeni && o.g > 0) return bezZdvojeni(out, o.g * 0.75, o.g * 2.5, ds).filter(s => s.delka > o.g);
    return out;
  }
  /** Odstraní zdvojené úseky (tah vede zpět po sobě nebo po jiném tahu – psací p, n, m): úsek kratšího tahu,
      který běží souběžně blíž než prah na délce přes minDelka, se vystřihne. Krátká křížení zůstanou. */
  function bezZdvojeni(seg, prah, minDelka, ds) {
    const poradi = seg.map((s, i) => i).sort((a, b) => seg[b].delka - seg[a].delka);
    const bunka = prah, mrizka = new Map();
    const kl = (x, y) => Math.floor(x / bunka) + ',' + Math.floor(y / bunka);
    const vloz = (x, y, si, t) => { const k = kl(x, y); if (!mrizka.has(k)) mrizka.set(k, []); mrizka.get(k).push([x, y, si, t]); };
    const blizko = (x, y, si, t, L, uz) => {
      const cx = Math.floor(x / bunka), cy = Math.floor(y / bunka);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const q of mrizka.get((cx + dx) + ',' + (cy + dy)) || []) {
        if (Math.hypot(q[0] - x, q[1] - y) >= prah) continue;
        if (q[2] !== si) return true;
        let d = Math.abs(q[3] - t); if (uz) d = Math.min(d, L - d);
        if (d > Math.PI * prah * 1.5) return true;
      }
      return false;
    };
    const out = [];
    for (const si of poradi) {
      const s = seg[si], b = s.body, n = b.length;
      const zn = new Uint8Array(n);
      let t = 0;
      for (let i = 0; i < n; i++) { if (i) t += vzd(b[i - 1], b[i]); zn[i] = blizko(b[i][0], b[i][1], si, t, s.delka, s.uzavrena) ? 1 : 0; vloz(b[i][0], b[i][1], si, t); }
      // vystřihnout jen dlouhé běhy
      const ven = new Uint8Array(n);
      for (let i = 0; i < n;) {
        if (!zn[i]) { i++; continue; }
        let j = i; while (j < n && zn[j]) j++;
        if ((j - i) * ds > minDelka) for (let k = i; k < j; k++) ven[k] = 1;
        i = j;
      }
      if (!ven.some(Boolean)) { out.push([si, s]); continue; }
      // rozdělit na zbylé kusy (uzavřená trasa se otevře)
      let start = 0;
      if (s.uzavrena) { start = ven.indexOf(1); }
      const kusy = [];
      let cur = [];
      for (let k = 0; k < n; k++) {
        const i = (start + k) % n;
        if (ven[i]) { if (cur.length > 1) kusy.push(cur); cur = []; } else cur.push(b[i]);
      }
      if (cur.length > 1) kusy.push(cur);
      for (const k of kusy) out.push([si, { body: k, uzavrena: false, delka: delka(k), popis: s.popis }]);
    }
    // zachovat pořadí podle původních segmentů
    return out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
  }
  /** Poloměr křivosti v každém bodě: kružnice opsaná bodům ve vzdálenosti ±h po trase (∞ = rovně). */
  function krivost(b, uzavrena, h) {
    const n = b.length, R = new Float64Array(n).fill(Infinity);
    if (n < 3) return R;
    // kumulovaná délka
    const s = [0];
    for (let i = 1; i < n; i++) s.push(s[i - 1] + vzd(b[i - 1], b[i]));
    const L = s[n - 1] + (uzavrena ? vzd(b[n - 1], b[0]) : 0);
    const bodV = t => {   // bod ve vzdálenosti t po trase
      if (uzavrena) t = ((t % L) + L) % L; else if (t < 0 || t > s[n - 1]) return null;
      let lo = 0, hi = n - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (s[mid] <= t) lo = mid; else hi = mid; }
      if (uzavrena && t >= s[n - 1]) { const d = L - s[n - 1], u = d > 0 ? (t - s[n - 1]) / d : 0; return [b[n - 1][0] + (b[0][0] - b[n - 1][0]) * u, b[n - 1][1] + (b[0][1] - b[n - 1][1]) * u]; }
      const d = s[hi] - s[lo], u = d > 0 ? (t - s[lo]) / d : 0;
      return [b[lo][0] + (b[hi][0] - b[lo][0]) * u, b[lo][1] + (b[hi][1] - b[lo][1]) * u];
    };
    for (let i = 0; i < n; i++) {
      const A = bodV(s[i] - h), C = bodV(s[i] + h), B = b[i];
      if (!A || !C) continue;
      const a = vzd(B, C), bb = vzd(A, C), c = vzd(A, B);
      const k2 = Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]));
      if (k2 < 1e-9) continue;
      R[i] = a * bb * c / (2 * k2);
    }
    return R;
  }
  /** Rozbor segmentů: kritická místa ohybu, souběžné tahy blíž než drážka + stěna, křížení. */
  function rozbor(seg, o) {
    const kriticke = [], blizko = [], krizeni = [], dotyk = [], minR = [];
    const h = Math.max(1.5, o.sirka || 6);
    seg.forEach((s, si) => {
      const R = krivost(s.body, s.uzavrena, h);
      let m = Infinity, v = false, nej = null;
      for (let i = 0; i < R.length; i++) {
        m = Math.min(m, R[i]);
        if (R[i] < o.rmin * 0.97) {
          if (!v || !nej || R[i] < nej.R) nej = { x: s.body[i][0], y: s.body[i][1], R: R[i], seg: si };
          v = true;
        } else if (v) { kriticke.push(nej); v = false; nej = null; }
      }
      if (v && nej) kriticke.push(nej);
      minR.push(m);
      s.R = R;
    });
    // souběžné tahy a křížení: mřížka vzorků po 1 mm
    const prah = o.g + o.stenaMin;
    const bunka = Math.max(prah, 2), mrizka = new Map(), vz = [];
    seg.forEach((s, si) => {
      const b = prevzorkuj(s.body, 1, s.uzavrena);
      let t = 0;
      b.forEach((q, i) => { if (i) t += vzd(b[i - 1], q); vz.push({ x: q[0], y: q[1], si, t, L: s.delka, uz: s.uzavrena }); });
    });
    vz.forEach((v, k) => { const kl = Math.floor(v.x / bunka) + ',' + Math.floor(v.y / bunka); if (!mrizka.has(kl)) mrizka.set(kl, []); mrizka.get(kl).push(k); });
    const pary = [];
    const uKonce = q => !q.uz && (q.t < prah * 2 || q.L - q.t < prah * 2);
    vz.forEach((v, k) => {
      const cx = Math.floor(v.x / bunka), cy = Math.floor(v.y / bunka);
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        for (const j of mrizka.get((cx + dx) + ',' + (cy + dy)) || []) {
          if (j <= k) continue;
          const w = vz[j], d = Math.hypot(v.x - w.x, v.y - w.y);
          if (d >= prah) continue;
          // konce dvou kusů, které na sebe navazují (přerušení ve zlomu, hrot psacího písmene)
          if (uKonce(v) && uKonce(w)) continue;
          if (v.si === w.si) {
            let ds = Math.abs(v.t - w.t);
            if (v.uz) ds = Math.min(ds, v.L - ds);
            if (ds < Math.PI * prah) continue;   // sousední body téže trasy (i v ohybu)
          }
          pary.push({ v, w, d });
        }
      }
    });
    // shluky kolem nejbližších dvojic: nejmenší vzdálenost rozhodne (křížení / souběh / T-spoj)
    pary.sort((a, b) => a.d - b.d);
    const shluky = [];
    for (const q of pary) {
      const x = (q.v.x + q.w.x) / 2, y = (q.v.y + q.w.y) / 2;
      if (shluky.some(s => Math.hypot(s.x - x, s.y - y) < prah * 2)) continue;
      shluky.push({ x, y, d: q.d, a: q.v.si, b: q.w.si, konec: uKonce(q.v) || uKonce(q.w) });
    }
    for (const s of shluky) (s.konec ? dotyk : s.d < 0.75 ? krizeni : blizko).push(s);
    return { kriticke, blizko, krizeni, dotyk, minR };
  }

  const API = { PISMA, bezZdvojeni, delka, prevzorkuj, zjednodus, zaobli, vyhlad, spojTahy, rozdelVeZlomech, glyf, textTahy, popisek, obrysyFontu, rastr, ztenci, vektorizuj, fontTahy, cestaSvg, svgTahy, zpracuj, krivost, rozbor, obalTahu, vzd, otoceni };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.NTRASY = API;
})();
