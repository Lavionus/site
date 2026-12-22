/* Z náčrtu do 3D – inkoust z narovnané fotky → prvky výkresu (bez DOM, jde v node i ve workeru).
   Potřebuje listy.js, tahy.js. Vstup = výsledek N.narovnejFotku.
   N.vektorizuj(R) → {prvky (jako u virtuálního papíru, kóty bez čísla), cisla: Map-like {idKoty: {ramec, tahy}}, texty, hlaseni}
   Postup: černá a červená vrstva zvlášť → ztenčení (Zhang–Suen) → graf kostry → cesty (v křížení pokračuje rovně)
   → čárkované (skrytá) a čerchované (osa) čáry → text a číslice stranou → kóty (šipky, číslo u čáry) → N.rozpoznejTah. */
var N3D = globalThis.N3D = globalThis.N3D || {};
(function (N) {
  'use strict';
  const { min, max, abs, hypot, round, atan2, cos, sin, PI, acos } = Math;

  // ------------------------------------------------------------ kostra
  /** Zaplní dírky v čáře menší než maxPx. */
  function zaplnDirky(b, w, h, maxPx) {
    const videl = new Uint8Array(b.length), zas = [];
    const kandidat = new Set();
    for (let i = w; i < b.length - w; i++) if (!b[i] && (b[i - 1] || b[i - w])) kandidat.add(i);
    for (const z of kandidat) {
      if (videl[z] || b[z]) continue;
      const pix = [z]; zas.length = 0; zas.push(z); videl[z] = 1;
      let velka = false;
      while (zas.length) {
        const i = zas.pop();
        for (const j of [i - 1, i + 1, i - w, i + w]) {
          if (j < 0 || j >= b.length || b[j]) continue;
          if (videl[j]) { if (videl[j] === 2) velka = true; continue; }
          videl[j] = 1; pix.push(j); zas.push(j);
          if (pix.length > maxPx) { velka = true; zas.length = 0; break; }
        }
      }
      if (velka) for (const i of pix) videl[i] = 2; else for (const i of pix) b[i] = 1;
    }
  }
  /** Ztenčení na čáru širokou 1 px (na místě). */
  function ztenci(b, w, h) {
    let body = [];
    for (let i = 0; i < b.length; i++) if (b[i]) { const x = i % w; if (x < 1 || x >= w - 1 || i < w || i >= b.length - w) b[i] = 0; else body.push(i); }
    const S = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1];       // P2…P9
    for (let zmena = true; zmena;) {
      zmena = false;
      for (let f = 0; f < 2; f++) {
        const pryc = [];
        for (const i of body) {
          let n = 0, a = 0;
          for (let k = 0; k < 8; k++) { const p = b[i + S[k]]; n += p; if (!p && b[i + S[(k + 1) % 8]]) a++; }
          if (n < 2 || n > 6 || a !== 1) continue;
          const [p2, p4, p6, p8] = [b[i - w], b[i + 1], b[i + w], b[i - 1]];
          if (f ? (p2 && p4 && p8) || (p2 && p6 && p8) : (p2 && p4 && p6) || (p4 && p6 && p8)) continue;
          pryc.push(i);
        }
        if (pryc.length) { zmena = true; for (const i of pryc) b[i] = 0; body = body.filter(i => b[i]); }
      }
    }
    // schodové body navíc (pravé rohy) pryč, ať má čára všude přesně dva sousedy
    for (const i of body) {
      if (!b[i]) continue;
      const v = k => b[i + S[k]];
      let a = 0, n = 0; for (let k = 0; k < 8; k++) { n += v(k); if (!v(k) && v((k + 1) % 8)) a++; }
      if (n < 2 || a > 1) continue;
      for (const [p, q, o] of [[0, 2, 5], [2, 4, 7], [4, 6, 1], [6, 0, 3]]) if (v(p) && v(q) && !v(o)) { b[i] = 0; break; }
    }
    return body.filter(i => b[i]);
  }

  /** Graf kostry → {uzly: [[x, y]], hrany: [{a, c, body (mm, od a k c)}]}; uzel −1 = uzavřená smyčka bez uzlu. */
  function graf(b, body, w, px) {
    const S = [-w, 1, w, -1, -w + 1, w + 1, w - 1, -w - 1], mm = i => [(i % w + 0.5) / px, (((i / w) | 0) + 0.5) / px];
    const sous = i => S.map(d => i + d).filter(j => b[j]);
    const uzelPix = new Map(), uzly = [], hrany = [];
    for (const i of body) {
      if (uzelPix.has(i) || sous(i).length < 3) continue;
      const u = uzly.length, pix = [], zas = [i]; uzelPix.set(i, u);
      while (zas.length) { const j = zas.pop(); pix.push(j); for (const k of sous(j)) if (!uzelPix.has(k) && sous(k).length >= 3) { uzelPix.set(k, u); zas.push(k); } }
      const p = pix.map(mm); uzly.push([p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]);
    }
    for (const i of body) if (!uzelPix.has(i) && sous(i).length <= 1) { uzelPix.set(i, uzly.length); uzly.push(mm(i)); }
    const hotovo = new Set();
    const jdi = (od, i) => {
      const c = [i]; hotovo.add(i); let pred = od;
      for (;;) {
        const dal = sous(i).filter(j => j !== pred && j !== od || (uzelPix.has(j) && j !== pred));
        const uz = dal.find(j => uzelPix.has(j) && !(c.length === 1 && uzelPix.get(j) === uzelPix.get(od)));
        if (uz != null) return { c, konec: uzelPix.get(uz) };
        const n = dal.find(j => !uzelPix.has(j) && !hotovo.has(j));
        if (n == null) return { c, konec: null };
        pred = i; i = n; hotovo.add(i); c.push(i);
      }
    };
    for (const [i, u] of uzelPix) for (const j of sous(i)) {
      if (uzelPix.has(j)) { const v = uzelPix.get(j); if (v > u && !hrany.some(h => h.a === u && h.c === v && h.body.length === 2)) hrany.push({ a: u, c: v, body: [uzly[u], uzly[v]] }); continue; }
      if (hotovo.has(j)) continue;
      const r = jdi(i, j); let k = r.konec;
      if (k == null) { k = uzly.length; uzly.push(mm(r.c[r.c.length - 1])); }
      hrany.push({ a: u, c: k, body: [uzly[u], ...r.c.map(mm), uzly[k]] });
    }
    for (const i of body) {
      if (uzelPix.has(i) || hotovo.has(i)) continue;
      const r = jdi(-1, i), p = r.c.map(mm); if (p.length > 5) hrany.push({ a: -1, c: -1, body: [...p, p[0]] });
    }
    // osamělé body (tečky čerchované čáry)
    const st = new Uint16Array(uzly.length); for (const h of hrany) if (h.a >= 0) { st[h.a]++; st[h.c]++; }
    const tecky = uzly.filter((_, i) => !st[i]);
    return { uzly, hrany, tecky };
  }
  const delka = b => { let d = 0; for (let i = 1; i < b.length; i++) d += hypot(b[i][0] - b[i - 1][0], b[i][1] - b[i - 1][1]); return d; };
  /** Směr čáry z jejího začátku dovnitř (průměr přes `kus` mm, prvních 0,6 mm u křížení se vynechá). */
  function smerOd(b, kus = 3) {
    let d = 0, i0 = 0, i = 1;
    for (; i < b.length; i++) { d += hypot(b[i][0] - b[i - 1][0], b[i][1] - b[i - 1][1]); if (!i0 && d > 0.6) i0 = i; if (d >= kus) break; }
    i = min(i, b.length - 1); if (i <= i0) i0 = 0;
    return atan2(b[i][1] - b[i0][1], b[i][0] - b[i0][0]);
  }
  const rozdil = (a, b) => { let d = abs(a - b) % (2 * PI); return d > PI ? 2 * PI - d : d; };
  const obrat = b => b.slice().reverse();

  /** Graf → cesty: krátké výběžky pryč, blízká křížení spojit, v křížení pokračovat nejrovněji. */
  function cesty(G, o) {
    let { uzly, hrany } = G; uzly = uzly.map(u => u.slice()); hrany = hrany.map(h => Object.assign({}, h, { d: delka(h.body) }));
    const stupen = () => { const s = new Array(uzly.length).fill(0); for (const h of hrany) if (h.a >= 0) { s[h.a]++; s[h.c]++; } return s; };
    const presmeruj = (z, na) => { for (const h of hrany) { if (h.a === z) { h.a = na; h.body = [uzly[na], ...h.body.slice(1)]; } if (h.c === z) { h.c = na; h.body = [...h.body.slice(0, -1), uzly[na]]; } } };
    // křížení dvou čar se ztenčením rozpadne na dva uzly kousek od sebe
    for (let zm = true; zm;) {
      zm = false; const s = stupen();
      const k = hrany.findIndex(h => h.a >= 0 && h.a !== h.c && h.d < o.spojUzly && s[h.a] >= 3 && s[h.c] >= 3);
      if (k >= 0) { const h = hrany[k]; hrany.splice(k, 1); uzly[h.a] = [(uzly[h.a][0] + uzly[h.c][0]) / 2, (uzly[h.a][1] + uzly[h.c][1]) / 2]; presmeruj(h.c, h.a); presmeruj(h.a, h.a); zm = true; }
    }
    hrany = hrany.filter(h => !(h.a >= 0 && h.a === h.c && h.d < 2));
    // výběžky (přetažený roh, chloupky kostry, křidélka šipek)
    for (let kolo = 0; kolo < 3; kolo++) {
      const s = stupen(), pred = hrany.length;
      const vyb = hrany.filter(h => h.a >= 0 && (s[h.a] === 1) !== (s[h.c] === 1) && h.d < o.vybezek).sort((a, b) => a.d - b.d);
      for (const h of vyb) {
        const k = s[h.a] === 1 ? h.c : h.a; if (s[k] < 3) continue;
        // výběžek pokračující rovně za jedinou další čáru se smaže jen krátký (jinak je to konec čáry u T-spoje)
        const ven = smerOd(h.a === k ? h.body : obrat(h.body), 2);
        const rovne = hrany.some(q => q !== h && q.d > h.d && (q.a === k || q.c === k) && rozdil(smerOd(q.a === k ? q.body : obrat(q.body), 2), ven + PI) < 0.45);
        // u kót: dlouhý výběžek je křidélko šipky, jen když svírá ostrý úhel s delší čarou (jinak je to vynášecí čára)
        const ostry = hrany.some(q => q !== h && q.d > h.d && (q.a === k || q.c === k) && rozdil(smerOd(q.a === k ? q.body : obrat(q.body), 2), ven) < 0.85);
        if (h.d > 1.3 && (o.sipky ? !ostry : !rovne)) continue;
        hrany.splice(hrany.indexOf(h), 1); s[k]--; s[h.a === k ? h.c : h.a]--;
      }
      if (hrany.length === pred) break;
    }
    // párování v uzlech
    const konce = uzly.map(() => []);
    hrany.forEach((h, i) => { if (h.a >= 0) { konce[h.a].push([i, 0]); konce[h.c].push([i, 1]); } });
    const dalsi = new Map(), kl = (i, k) => i * 2 + k;
    for (const K of konce) {
      if (K.length < 2) continue;
      const sm = K.map(([i, k]) => smerOd(k ? obrat(hrany[i].body) : hrany[i].body));
      if (K.length === 2) { if (!o.sipky || PI - rozdil(sm[0], sm[1]) < 1) { dalsi.set(kl(...K[0]), K[1]); dalsi.set(kl(...K[1]), K[0]); } continue; }
      const par = [];
      for (let p = 0; p < K.length; p++) for (let q = p + 1; q < K.length; q++) par.push([PI - rozdil(sm[p], sm[q]), p, q]);
      par.sort((a, b) => a[0] - b[0]);
      const volne = new Set(K.map((_, i) => i));
      for (const [od, p, q] of par) if (od < 0.55 && volne.has(p) && volne.has(q)) { volne.delete(p); volne.delete(q); dalsi.set(kl(...K[p]), K[q]); dalsi.set(kl(...K[q]), K[p]); }
      // zbyly přesně dva konce → roh ležící na jiné čáře (třeba roh výřezu na obrysu); spojit jen u sudého křížení
      if (volne.size === 2 && K.length === 4) { const [p, q] = [...volne]; dalsi.set(kl(...K[p]), K[q]); dalsi.set(kl(...K[q]), K[p]); }
    }
    const pouz = new Set(), out = [];
    const projdi = (i, k) => {               // z konce k hrany i ven až do slepého konce
      const casti = []; let zavrena = false;
      for (;;) {
        if (pouz.has(i)) { zavrena = true; break; }
        pouz.add(i); casti.push(k ? obrat(hrany[i].body) : hrany[i].body);
        const n = dalsi.get(kl(i, 1 - k)); if (!n) break;
        [i, k] = n;
      }
      return { body: casti.reduce((a, b) => a.concat(a.length ? b.slice(1) : b), []), zavrena };
    };
    hrany.forEach((h, i) => { for (const k of [0, 1]) if (!pouz.has(i) && h.a >= 0 && !dalsi.has(kl(i, k))) out.push(projdi(i, k)); });
    hrany.forEach((h, i) => { if (!pouz.has(i)) out.push(h.a < 0 ? (pouz.add(i), { body: h.body, zavrena: true }) : projdi(i, 0)); });
    const s = stupen(), volny = p => uzly.some((u, i) => s[i] === 1 && hypot(u[0] - p[0], u[1] - p[1]) < 1e-6);
    return out.map(c => ({ body: c.body, zavrena: c.zavrena, d: delka(c.body), volne: c.zavrena ? [false, false] : [volny(c.body[0]), volny(c.body[c.body.length - 1])] }));
  }

  const odchylka = b => { let m = 0; for (const p of b) m = max(m, N._tahy.vzdalOdUsecky(p, b[0], b[b.length - 1])); return m; };
  const rovna = c => !c.zavrena && odchylka(c.body) < max(0.5, min(1.6, c.d * 0.04)) && hypot(c.body[0][0] - c.body[c.body.length - 1][0], c.body[0][1] - c.body[c.body.length - 1][1]) > c.d * 0.93;

  /** Spojí kusy čar přes mezery: {max mezera, max odchylka směru, podmínka kusu} → [{kusy: [cesta], body}]. */
  function retez(kusy, mez, uhel, vhodny) {
    const K = kusy.filter(vhodny), konce = [];
    K.forEach((c, i) => { const n = c.body.length - 1; konce.push({ i, k: 0, p: c.body[0], u: c.tecka ? null : smerOd(c.body) + PI }, { i, k: 1, p: c.body[n], u: c.tecka ? null : smerOd(obrat(c.body)) + PI }); });
    const par = [];
    for (let a = 0; a < konce.length; a++) for (let b = a + 1; b < konce.length; b++) {
      const A = konce[a], B = konce[b]; if (A.i === B.i) continue;
      const dx = B.p[0] - A.p[0], dy = B.p[1] - A.p[1], g = hypot(dx, dy); if (g > mez) continue;
      const u = atan2(dy, dx), ea = A.u == null || g < 0.3 ? 0 : rozdil(A.u, u), eb = B.u == null || g < 0.3 ? 0 : rozdil(B.u + PI, u);
      const e2 = A.u != null && B.u != null ? rozdil(A.u, B.u + PI) : 0;
      if (ea > uhel || eb > uhel || e2 > uhel * 1.3) continue;
      par.push([g * (1 + ea + eb + e2), a, b]);
    }
    par.sort((p, q) => p[0] - q[0]);
    const spoj = new Map(), rod = K.map((_, i) => i), najdi = i => rod[i] === i ? i : (rod[i] = najdi(rod[i]));
    for (const [, a, b] of par) {
      if (spoj.has(a) || spoj.has(b)) continue;
      const A = konce[a], B = konce[b]; if (najdi(A.i) === najdi(B.i)) { if (K.filter((_, i) => najdi(i) === najdi(A.i)).length < 5) continue; }
      // tečka: druhý soused musí ležet na druhé straně
      if ([[a, b], [b, a]].some(([t, o]) => {
        if (!K[konce[t].i].tecka || !spoj.has(kd(t))) return false;
        const p = konce[t].p, q = konce[o].p, r = konce[spoj.get(kd(t))].p;
        return rozdil(atan2(q[1] - p[1], q[0] - p[0]), atan2(p[1] - r[1], p[0] - r[0])) > uhel;
      })) continue;
      spoj.set(a, b); spoj.set(b, a); rod[najdi(A.i)] = najdi(B.i);
    }
    function kd(a) { return a ^ 1; }
    const out = [], hot = new Set();
    const jdi = zac => { const kusy = []; let body = [], a = zac, zavrena = false; for (;;) { const e = konce[a]; if (hot.has(e.i)) { zavrena = true; break; } hot.add(e.i); const c = K[e.i]; kusy.push(c); body = body.concat(e.k ? obrat(c.body) : c.body); const n = spoj.get(kd(a)); if (n == null) break; a = n; } return { kusy, body, zavrena }; };
    for (let a = 0; a < konce.length; a++) if (!spoj.has(a) && !hot.has(konce[a].i)) out.push(jdi(a));
    for (let a = 0; a < konce.length; a++) if (!hot.has(konce[a].i)) out.push(jdi(a));
    return out;
  }

  /** Míra šipky na konci čáry (0–1): inkoust po obou stranách čáry kousek od konce, který směrem ke hrotu ubývá. */
  function sipka(I, w, h, px, p, q) {
    const L = hypot(q[0] - p[0], q[1] - p[1]) || 1, tx = (q[0] - p[0]) / L, ty = (q[1] - p[1]) / L, strany = [0, 0];
    [1, -1].forEach((s, k) => {
      let n = 0, m = 0;
      for (let d = 0.9; d <= min(3.6, L * 0.45); d += 0.3) {
        let je = 0;
        for (let l = 0.45; l <= max(0.55, 0.75 * d); l += 0.12) { const X = round((p[0] + tx * d - ty * s * l) * px - 0.5), Y = round((p[1] + ty * d + tx * s * l) * px - 0.5); if (X >= 0 && Y >= 0 && X < w && Y < h && I[Y * w + X]) { je = 1; break; } }
        n++; m += je;
      }
      strany[k] = n ? m / n : 0;
    });
    return min(strany[0], strany[1]);
  }

  const ramecBodu = b => { const r = [Infinity, Infinity, -Infinity, -Infinity]; for (const p of b) { r[0] = min(r[0], p[0]); r[1] = min(r[1], p[1]); r[2] = max(r[2], p[0]); r[3] = max(r[3], p[1]); } return r; };
  const zredukuj = b => { const o = [b[0]]; for (const p of b) if (hypot(p[0] - o[o.length - 1][0], p[1] - o[o.length - 1][1]) > 0.35) o.push(p); return o.concat([b[b.length - 1]]).map(p => [round(p[0] * 100) / 100, round(p[1] * 100) / 100]); };

  // ------------------------------------------------------------ celek
  N.vektorizuj = function (R, volby = {}) {
    const w = R.obraz.w, h = R.obraz.h, px = R.px, rv = N.rozvrh(R.typ, R.format), hlaseni = [];
    // rozdělení na vrstvy: červenost průměrovaná po inkoustu v okolí (barevné okraje JPEGu a rozmazání)
    const cerny = new Uint8Array(w * h), cerveny = new Uint8Array(w * h), rr = max(2, round(0.3 * px));
    let nc = 0, nr = 0;
    for (let i = 0; i < w * h; i++) {
      if (!R.inkoust[i]) continue;
      const x = i % w, y = (i / w) | 0; let s = 0, v = 0;
      for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) { const j = Y * w + X; if (R.inkoust[j]) { const d = 255 - R.obraz.data[j * 4 + 2]; s += R.cervena[j] * d; v += d; } } }
      if (s / v > 55) { cerveny[i] = 1; nr++; } else { cerny[i] = 1; nc++; }
    }
    const maCervenou = nr > 40 * px;                 // aspoň pár cm červené čáry
    if (!maCervenou && nr) for (let i = 0; i < w * h; i++) if (cerveny[i]) { cerveny[i] = 0; cerny[i] = 1; }

    /** Vrstva → souvislé části s cestami. */
    const vrstva = (I, sipky) => {
      const b = I.slice(); zaplnDirky(b, w, h, (0.45 * px) ** 2);
      const out = [], minPx = (0.35 * px) ** 2;
      for (const c of N._casti(b, w, h, minPx)) {
        // vlastní výřez, ať se části neovlivňují
        const W = c.x1 - c.x0 + 5, H = c.y1 - c.y0 + 5, v = new Uint8Array(W * H), ox = c.x0 - 2, oy = c.y0 - 2;
        for (const i of c.pix) v[((i / w | 0) - oy) * W + (i % w) - ox] = 1;
        const body = ztenci(v, W, H), G = graf(v, body, W, px), dx = ox / px, dy = oy / px;
        const pos = p => [p[0] + dx, p[1] + dy];
        const ces = cesty(G, { spojUzly: 1.1, vybezek: sipky ? 4.6 : 2.4, sipky }).map(q => Object.assign(q, { body: q.body.map(pos) }));
        const ram = [c.x0 / px, c.y0 / px, (c.x1 + 1) / px, (c.y1 + 1) / px];
        // tečka: malá plná skvrna bez kostry
        if (!ces.length || (max(ram[2] - ram[0], ram[3] - ram[1]) < 1.3)) { const s = [(ram[0] + ram[2]) / 2, (ram[1] + ram[3]) / 2]; out.push({ ram, n: c.n, cesty: [{ body: [s, s], tecka: true, d: max(ram[2] - ram[0], ram[3] - ram[1]), volne: [true, true] }], surove: G.hrany.map(q => q.body.map(pos)) }); continue; }
        // totéž bez odřezávání výběžků (křížení krátkých čárek)
        const podrobne = () => cesty(G, { spojUzly: 1.1, vybezek: 0.5, sipky }).map(q => Object.assign(q, { body: q.body.map(pos) }));
        out.push({ ram, n: c.n, cesty: ces, podrobne, surove: G.hrany.map(q => q.body.map(pos)) });
      }
      return out;
    };
    const casC = vrstva(cerny, false), casR = maCervenou ? vrstva(cerveny, true) : [];

    // ---- text: malé složité části (číslice, písmena, poznámky); kroužek díry a kusy čar ne
    const velka = c => max(c.ram[2] - c.ram[0], c.ram[3] - c.ram[1]);
    const jeKruh = c => { const z = c.cesty.length <= 3 && c.cesty.find(q => q.zavrena); if (!z) return false; const p = N.rozpoznejTah(z.body); const a = (c.ram[2] - c.ram[0]) / (c.ram[3] - c.ram[1]); return !!(p && p.druh === 'kruh' && p.r >= 1.1 && (c.cesty.length > 1 || a > 0.8 && a < 1.25) && z.d > 0.6 * c.cesty.reduce((s, q) => s + q.d, 0)); };
    const jeCarka = c => c.cesty.length === 1 && (c.cesty[0].tecka || (rovna(c.cesty[0]) || odchylka(c.cesty[0].body) < 0.12 * c.cesty[0].d) && !c.cesty[0].zavrena);
    const text = [], zbytekC = [], zbytekR = [];
    for (const c of casC) (velka(c) < 9 && !jeKruh(c) && !jeCarka(c) ? text : zbytekC).push(c);
    for (const c of casR) (velka(c) < 9 && !(jeCarka(c) && velka(c) > 5.5) ? text : zbytekR).push(Object.assign(c, { cervena: true }));

    /** Lomený kousek (L) → dvě rovné čárky. */
    const vRohu = q => {
      if (q.zavrena || q.tecka || odchylka(q.body) < 0.6) return [q];
      const a = q.body[0], b = q.body[q.body.length - 1]; let k = 0, dn = 0;
      q.body.forEach((p, i) => { const d = N._tahy.vzdalOdUsecky(p, a, b); if (d > dn) { dn = d; k = i; } });
      const pul = [q.body.slice(0, k + 1), q.body.slice(k)];
      return pul.every(p => p.length > 2 && odchylka(p) < 0.4) ? pul.map(body => ({ body, d: delka(body), zavrena: false, volne: [true, true] })) : [q];
    };
    // křížení čárkované čáry s jinou (T, +): rovné kousky, na které v jejich směru navazuje další čárka
    for (let zm = true; zm;) {
      zm = false;
      for (let i = text.length - 1; i >= 0; i--) {
        const c = text[i]; if (c.cervena || !c.podrobne) continue;
        const cp = c.podrobne().flatMap(vRohu); if (cp.length > 4 || !cp.every(q => q.d < 1.2 || odchylka(q.body) < 0.6 && !q.zavrena)) continue;
        const konce = zbytekC.filter(jeCarka).flatMap(z => z.cesty.filter(q => q.d < 14)).flatMap(q => [[q.body[0], q.body[q.body.length - 1]], [q.body[q.body.length - 1], q.body[0]]].map(([p, o]) => ({ p, u: q.tecka ? null : atan2(p[1] - o[1], p[0] - o[0]) })));
        const navazuje = cp.some(q => q.d > 1.5 && [q.body, obrat(q.body)].some(b => {
          const p = b[b.length - 1], u = atan2(p[1] - b[0][1], p[0] - b[0][0]);
          return konce.some(k => { const g = hypot(k.p[0] - p[0], k.p[1] - p[1]); return g > 0.3 && g < 4.6 && rozdil(atan2(k.p[1] - p[1], k.p[0] - p[0]), u) < 0.35 && (k.u == null || rozdil(k.u + PI, u) < 0.35); });
        }));
        if (navazuje) { c.cesty = cp.filter(q => q.d > 1); text.splice(i, 1); zbytekC.push(c); zm = true; }
      }
    }

    // ---- kóty
    const koty = [], cisla = {}; let poradi = 0;
    const spojText = () => {                            // znaky blízko sebe = jeden nápis
      const S = text.map(c => ({ ram: c.ram.slice(), casti: [c], cervena: !!c.cervena }));
      for (let zm = true; zm;) {
        zm = false;
        for (let a = 0; a < S.length && !zm; a++) for (let b = a + 1; b < S.length; b++) {
          const A = S[a].ram, B = S[b].ram, gx = max(0, max(A[0], B[0]) - min(A[2], B[2])), gy = max(0, max(A[1], B[1]) - min(A[3], B[3]));
          if (S[a].cervena !== S[b].cervena || hypot(gx, gy) > 2.2) continue;
          S[a] = { ram: [min(A[0], B[0]), min(A[1], B[1]), max(A[2], B[2]), max(A[3], B[3])], casti: S[a].casti.concat(S[b].casti), cervena: S[a].cervena }; S.splice(b, 1); zm = true; break;
        }
      }
      return S;
    };
    // červené svislé „1“ nebo tečky patřící k číslu: malé čárky blízko textu
    for (let i = zbytekC.length - 1; i >= 0; i--) {
      const c = zbytekC[i]; if (velka(c) > 7 || velka(c) < 2.2 || !jeCarka(c)) continue;
      if (text.some(t => !t.cervena && c.ram[0] < t.ram[2] + 1.8 && c.ram[2] > t.ram[0] - 1.8 && c.ram[1] < t.ram[3] - 0.3 && c.ram[3] > t.ram[1] + 0.3 && abs((c.ram[3] - c.ram[1]) - (t.ram[3] - t.ram[1])) < 1.8)) { text.push(c); zbytekC.splice(i, 1); }
    }
    // kulatá nula vedle číslice není díra
    for (let i = zbytekC.length - 1; i >= 0; i--) {
      const c = zbytekC[i], v = c.ram[3] - c.ram[1]; if (v > 6 || c.cesty.length !== 1 || !c.cesty[0].zavrena) continue;
      if (text.some(t => !t.cervena && max(t.ram[0] - c.ram[2], c.ram[0] - t.ram[2]) < 1.8 && min(t.ram[3], c.ram[3]) - max(t.ram[1], c.ram[1]) > 0.5 * v)) { text.push(c); zbytekC.splice(i, 1); }
    }
    const napisy = spojText();
    const kruhy = [];                                   // předběžné kružnice (odkaz se šipkou na díru)
    for (const c of zbytekC) for (const q of c.cesty) if (q.zavrena) { const p = N.rozpoznejTah(q.body); if (p && p.druh === 'kruh') kruhy.push(p); }

    const najdiKoty = (cas, I, jenSipky) => {
      let ces = cas.flatMap(c => c.cesty.filter(q => !q.tecka));
      // kótovací čára napojená rohem na vynášecí: lomená cesta se zkusí po rovných úsecích
      ces = ces.concat(ces.filter(q => !q.zavrena && !rovna(q)).flatMap(q => {
        const t = N.rozpoznejTah(q.body); if (!t || t.druh !== 'cara' || t.zavrena || t.body.length > 4 || t.body.some(b => b.b)) return [];
        const ix = t.body.map(v => { let k = 0, dn = Infinity; q.body.forEach((p, i) => { const d = hypot(p[0] - v.x, p[1] - v.y); if (d < dn) { dn = d; k = i; } }); return k; });
        return ix.slice(1).map((k, i) => ({ body: q.body.slice(ix[i], k + 1), cela: q })).filter(u => u.body.length > 3).map(u => Object.assign(u, { d: delka(u.body), zavrena: false, volne: [false, false] }));
      }));
      // kótovací čára přerušená číslem: dva rovné kusy v jedné přímce s nápisem v mezeře
      const rov = ces.filter(q => rovna(q) && q.d > 2.5);
      for (const n of napisy) {
        const sx = (n.ram[0] + n.ram[2]) / 2, sy = (n.ram[1] + n.ram[3]) / 2, vel = hypot(n.ram[2] - n.ram[0], n.ram[3] - n.ram[1]);
        let nej = null;
        for (let a = 0; a < rov.length; a++) for (let b = a + 1; b < rov.length; b++) {
          for (const A of [rov[a].body, obrat(rov[a].body)]) for (const B of [rov[b].body, obrat(rov[b].body)]) {
            const p = A[A.length - 1], q = B[0], g = hypot(q[0] - p[0], q[1] - p[1]);
            if (g < 1.5 || g > vel + 6) continue;
            const ua = atan2(p[1] - A[0][1], p[0] - A[0][0]), ub = atan2(B[B.length - 1][1] - q[1], B[B.length - 1][0] - q[0]);
            if (rozdil(ua, ub) > 0.2 || rozdil(ua, atan2(q[1] - p[1], q[0] - p[0])) > 0.35) continue;
            if (hypot((p[0] + q[0]) / 2 - sx, (p[1] + q[1]) / 2 - sy) > g / 2) continue;
            if (!nej || g < nej.g) nej = { g, body: A.concat(B), z: [rov[a], rov[b]] };
          }
        }
        if (nej && ces.includes(nej.z[0]) && ces.includes(nej.z[1])) { ces = ces.filter(q => !nej.z.includes(q)); ces.push({ body: nej.body, d: delka(nej.body), zavrena: false, volne: [false, false], zdroj: nej.z, napis: n, spojena: true }); }
      }
      const kand = [];
      for (const q of ces) {
        if (q.d < 4 || !(q.spojena || rovna(q))) continue;
        const a = q.body[0], b = q.body[q.body.length - 1], s1 = sipka(I, w, h, px, a, b), s2 = sipka(I, w, h, px, b, a);
        // nápis u čáry: ne dál než ~8 mm a průmětem nad čarou
        let nap = q.napis || null, dn = nap ? 0 : 9;
        const L = hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / L, ty = (b[1] - a[1]) / L;
        if (!nap) for (const n of napisy) {
          const sx = (n.ram[0] + n.ram[2]) / 2 - a[0], sy = (n.ram[1] + n.ram[3]) / 2 - a[1], t = sx * tx + sy * ty, d = abs(sx * ty - sy * tx);
          const polovina = abs(tx) * (n.ram[3] - n.ram[1]) / 2 + abs(ty) * (n.ram[2] - n.ram[0]) / 2;
          const s = max(0, d - polovina) + 0.25 * abs(t - L / 2) * (L > 30 ? 30 / L : 1); if (t < -5 || t > L + 5 || d - polovina > 5) continue;
          if (s < dn) { dn = s; nap = n; }
        }
        kand.push({ q, a, b, s1, s2, nap, dn, skore: s1 + s2 + (nap ? 0.7 * (1 - dn / 9) : 0) });
      }
      kand.sort((x, y) => y.skore - x.skore);
      const pouzite = new Set(), nove = [];
      for (const k of kand) {
        // jednobarevná kresba: slabší druhá šipka stačí, když u čáry stojí číslo
        const obe = max(k.s1, k.s2) > 0.55 && min(k.s1, k.s2) > (jenSipky && k.nap && !pouzite.has(k.nap) && k.dn < 3.5 ? 0.15 : 0.55), jedna = max(k.s1, k.s2) > 0.55;
        // odkaz se šipkou na díru: ⌀ přes střed ve směru odkazu
        const kon = k.s1 > k.s2 ? [k.a, k.b] : [k.b, k.a], kr = jedna && !obe && kruhy.find(c => abs(hypot(kon[0][0] - c.x, kon[0][1] - c.y) - c.r) < 1.8);
        if (!obe && !kr && (jenSipky || !(k.nap && !pouzite.has(k.nap) && k.dn < 3.5))) continue;
        // vynášecí čáry leží kolmo u konců už přijatých kót
        if (!obe && nove.some(n => [n.a, n.b].some(e => N._tahy.vzdalOdUsecky(e, k.a, k.b) < 1.5) && abs(rozdil(atan2(n.b[1] - n.a[1], n.b[0] - n.a[0]), atan2(k.b[1] - k.a[1], k.b[0] - k.a[0])) - PI / 2) < 0.35)) continue;
        let { a, b } = k;
        if (kr) { const u = atan2(kon[0][1] - kon[1][1], kon[0][0] - kon[1][0]); a = [kr.x - kr.r * cos(u), kr.y - kr.r * sin(u)]; b = [kr.x + kr.r * cos(u), kr.y + kr.r * sin(u)]; }
        const nap = k.nap && !pouzite.has(k.nap) ? k.nap : null; if (nap) pouzite.add(nap);
        nove.push({ a, b, nap, zdroj: k.q.zdroj || [k.q], odkaz: !!kr });
      }
      return { nove, ces };
    };
    const zpracujKoty = (cas, I, jenSipky) => {
      const { nove } = najdiKoty(cas, I, jenSipky), smaz = new Set();
      for (const k of nove) {
        const id = 'f' + (poradi++), cis = r2 => round(r2 * 10) / 10;
        // rovná čára do 6° od osy = vodorovná/svislá kóta
        let [ax, ay] = k.a, [bx, by] = k.b;
        if (!k.odkaz) { if (abs(by - ay) < abs(bx - ax) * 0.1) ay = by = (ay + by) / 2; else if (abs(bx - ax) < abs(by - ay) * 0.1) ax = bx = (ax + bx) / 2; }
        koty.push({ id, druh: 'kota', pero: 'kota', a: [cis(ax), cis(ay)], b: [cis(bx), cis(by)], hodnota: null });
        if (k.nap) { k.nap.pouzity = true; cisla[id] = { ramec: k.nap.ram.map(cis), tahy: k.nap.casti.flatMap(c => c.surove).filter(t => delka(t) > 0.4).map(zredukuj) }; }
        for (const z of k.zdroj) smaz.add(z.cela || z);
        k.id = id;
      }
      return { nove, smaz };
    };
    if (maCervenou) {
      const { nove } = zpracujKoty(zbytekR, cerveny, false);
      const zbyle = napisy.filter(n => n.cervena && !n.pouzity).length;
      if (zbyle) hlaseni.push({ druh: 'varovani', text: `Červené nápisy, které se nepodařilo přiřadit ke kótě: ${zbyle}.` });
      if (!nove.length) hlaseni.push({ druh: 'varovani', text: 'V červené kresbě se nenašla žádná kóta.' });
    } else {
      if (napisy.length) hlaseni.push({ druh: 'varovani', text: 'Kóty nejsou červeně – zkontrolujte, jestli se některá kótovací čára nevzala jako obrys.' });
      // jednobarevná kresba: kóta = rovná čára se šipkami na obou koncích; její vynášecí čáry se zahodí
      const { nove, smaz } = zpracujKoty(zbytekC, cerny, true);
      for (const c of zbytekC) c.cesty = c.cesty.filter(q => {
        if (smaz.has(q)) return false;
        if (q.zavrena || q.tecka || !rovna(q) || !(q.volne[0] || q.volne[1])) return true;
        const a = q.body[0], b = q.body[q.body.length - 1], uq = atan2(b[1] - a[1], b[0] - a[0]);
        return !nove.some(k => !k.odkaz && [k.a, k.b].some(e => [a, b].some((p, i) => q.volne[i] && hypot(p[0] - e[0], p[1] - e[1]) < 4.5)) && abs(rozdil(uq, atan2(k.b[1] - k.a[1], k.b[0] - k.a[0])) - PI / 2) < 0.3);
      });
    }

    // ---- černé čáry: přerušené tahy, čárkované a čerchované
    let kusy = zbytekC.flatMap(c => c.cesty);
    kusy = retez(kusy, 0.9, 0.35, q => !q.zavrena && !q.tecka).map(r => r.kusy.length === 1 ? r.kusy[0] : { body: r.body, d: delka(r.body), zavrena: r.zavrena, volne: [r.kusy[0].volne[0], r.kusy[r.kusy.length - 1].volne[1]] })
      .concat(kusy.filter(q => q.zavrena || q.tecka));
    const vhodny = q => !q.zavrena && (q.tecka || q.d < 14 && odchylka(q.body) < max(0.6, 0.12 * q.d));
    const prvky = [], pouzite = new Set();
    for (const r of retez(kusy, 4.6, 0.5, vhodny)) {
      const cele = r.kusy.filter(q => !q.tecka);
      if (r.kusy.length < 3 || cele.length < 2) continue;
      // čerchovaná: mezi čárkami jsou tečky (nebo výrazně kratší čárky)
      const dl = cele.map(q => q.d).sort((a, b) => a - b), med = dl[dl.length >> 1], kratke = r.kusy.filter(q => q.tecka || q.d < 0.4 * dl[dl.length - 1]).length;
      const pero = kratke >= max(1, r.kusy.length * 0.25) && dl[dl.length - 1] > 2.5 ? 'osa' : 'skryta';
      r.kusy.forEach(q => pouzite.add(q));
      prvky.push({ pero, body: r.zavrena ? r.body.concat([r.body[0]]) : r.body, med });
    }
    for (const q of kusy) if (!pouzite.has(q) && !q.tecka) prvky.push({ pero: 'obrys', body: q.zavrena ? q.body.concat([q.body[0]]) : q.body, zavrena: q.zavrena, volne: q.volne, d: q.d });

    // ---- rozpoznání tvarů a přichycení na mřížku
    prvky.forEach(p => { p.d = p.d || delka(p.body); });
    prvky.sort((a, b) => b.d - a.d);
    const hotove = [], kr2 = [];
    for (const p of prvky) {
      if (p.pero === 'obrys' && p.d < 1.5) continue;
      // zbytek křidélka šipky u konce kóty
      if (p.pero === 'obrys' && p.d < 3.5 && !p.zavrena && koty.some(k => [k.a, k.b].some(e => p.body.some(b => hypot(b[0] - e[0], b[1] - e[1]) < 3)))) continue;
      const q = N.rozpoznejTah(p.body);
      if (!q) continue;
      p.tvar = q; if (q.druh === 'kruh' && p.pero !== 'osa') kr2.push(q);
    }
    for (const p of prvky) {
      let q = p.tvar; if (!q) continue;
      let pero = p.pero;
      // plný křížek přes střed kružnice = osy díry
      if (pero === 'obrys' && q.druh === 'cara' && q.body.length === 2 && p.volne && (p.volne[0] || p.volne[1])) {
        const [a, b] = q.body, L = hypot(b.x - a.x, b.y - a.y);
        if (kr2.some(k => { const t = ((k.x - a.x) * (b.x - a.x) + (k.y - a.y) * (b.y - a.y)) / (L * L); return t > 0.25 && t < 0.75 && N._tahy.vzdalOdUsecky([k.x, k.y], [a.x, a.y], [b.x, b.y]) < max(0.8, 0.2 * k.r) && L < 4.5 * k.r + 6; })) pero = 'osa';
      }
      const tah = zredukuj(p.body);
      q = N.prichytPrvek(q, { mrizka: volby.mrizka === 0 ? 0 : N.MRIZKA, tolMrizka: 1.3, body: N.bodyPrvku(hotove.filter(z => z.pero === pero)), tolBod: 2 });
      if (!q) continue;
      hotove.push(Object.assign({ id: 'f' + (poradi++), pero }, q, tah.length > 2 && tah.length <= 5000 ? { tah } : {}));
    }
    const texty = napisy.filter(n => !n.pouzity && !n.cervena).map(n => ({ ramec: n.ram, tahy: n.casti.flatMap(c => c.surove).filter(t => delka(t) > 0.4).map(zredukuj) })).filter(t => t.tahy.length);
    if (!hotove.length) hlaseni.push({ druh: 'chyba', text: 'V rámečcích listu se nenašla žádná kresba.' });
    return { prvky: hotove.concat(koty), cisla, texty, hlaseni, jednobarevna: !maCervenou };
  };
  N._vektor = { ztenci, graf, cesty, sipka, retez, zaplnDirky };

  if (typeof module !== 'undefined') module.exports = N;
})(N3D);
