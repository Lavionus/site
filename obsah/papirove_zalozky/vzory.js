/* ============================================================
   papirove_zalozky/vzory.js – vzory těla záložky.

   Vzor = { nazev, parametry: [{k, n, t: 'cislo'|'posuv'|'vyber'|'ano', min, max, krok, m, v,
                                nmin, nmax (meze pro 🎲), pevny (🎲 nemění)}],
            vyrob(z, q, rnd, s) }
     z   – zóna: {x0, y0, x1, y1, w, h, cx, cy, polys, uvnitr(x, y)}
     q   – hodnoty parametrů, rnd – náhoda se semínkem, s – {mustek, ram, varovani}
   Vrací jedno z:
     {diry: [...]}      plochy k vyříznutí (jádro je ořízne zónou)
     {material: [...]}  co má v zóně zůstat (prameny, stonky) – vyřízne se zbytek zóny
   a volitelně {zarezy: [úsečky]} (tenké zářezy u křížení) a {kresba: [čáry]}.
   ============================================================ */
(function (koren) {
  'use strict';
  function registruj(Z) {
    const G = Z.G, KR = Z.KR, V = Z.VZORY, TAU = G.TAU, mezi = G.mezi;
    const cele = (x, a, b) => mezi(Math.round(+x || 0), a, b);
    const motivNazvy = Object.fromEntries(Object.entries(KR.MOTIVY).map(([k, m]) => [k, m.nazev]));

    /* otvor z krajek do obdélníku (cx, y0, w, h); dolu = špičkou dolů */
    function motivPoly(klic, cx, y0, w, h, dolu, n) {
      const M = KR.MOTIVY[klic] || KR.MOTIVY.oval;
      let bw = w, bh = h, by = y0;
      if (M.ctverec) { const s = Math.min(w, h); bw = bh = s; by = y0 + (h - s) / 2; }
      return G.kladne(M.body(n || 36).map(([u, v]) => [cx + u * bw / 2, by + bh / 2 + (dolu ? v - 0.5 : 0.5 - v) * bh]));
    }
    const zaobli = (polys, r) => (r > 0.05 ? G.odsad(G.odsad(polys, -r, true), r) : polys);

    V.zadny = { nazev: '⬜ Bez vzoru', parametry: [], vyrob: () => ({ diry: [] }) };

    /* ---------- krajka: řady otvorů ---------- */
    V.krajka = { nazev: '🪡 Krajka', parametry: [
      { k: 'motiv', n: 'Hlavní otvor', t: 'vyber', m: motivNazvy, v: 'kapka' },
      { k: 'motiv2', n: 'Doplňkový otvor', t: 'vyber', m: Object.assign({ zadny: 'žádný' }, motivNazvy), v: 'krouzek' },
      { k: 'sloupcu', n: 'Sloupců', t: 'cislo', min: 1, max: 6, krok: 1, v: 2, nmax: 3 },
      { k: 'pomer', n: 'Protažení otvoru', t: 'posuv', min: 0.6, max: 2.6, krok: 0.05, v: 1.4, nmin: 0.9, nmax: 2 },
      { k: 'zrcadlit', n: 'Zrcadlit od středu', t: 'ano', v: true },
    ], vyrob(z, q, rnd, s) {
      const m = s.mustek, n = cele(q.sloupcu, 1, 8), cw = z.w / n, ma2 = q.motiv2 !== 'zadny' && KR.MOTIVY[q.motiv2];
      const n2 = n + 1, cw2 = z.w / n2;
      let ch = cw * mezi(+q.pomer || 1, 0.4, 4), ch2 = ma2 ? cw2 * 0.95 : 0;
      if (cw - m < 1.2) { s.varovani.push('Otvory krajky vycházejí moc malé – uberte sloupce nebo můstek.'); return { diry: [] }; }
      const N = Math.max(1, Math.floor((z.h + ch2) / (ch + ch2))), f = z.h / (N * ch + (N - 1) * ch2);
      ch *= f; ch2 *= f;
      const diry = []; let y = z.y0;
      for (let r = 0; r < N; r++) {
        const dolu = q.zrcadlit ? y + ch / 2 > z.cy + 0.01 : false;
        for (let i = 0; i < n; i++) diry.push(motivPoly(q.motiv, z.x0 + cw * (i + 0.5), y + m / 2, cw - m, ch - m, dolu));
        y += ch;
        if (r < N - 1 && ma2 && cw2 - m > 1 && ch2 - m > 1) for (let i = 0; i < n2; i++) diry.push(motivPoly(q.motiv2, z.x0 + cw2 * (i + 0.5), y + m / 2, cw2 - m, ch2 - m, dolu));
        y += ch2;
      }
      return { diry };
    } };

    /* ---------- mřížky a šupiny ---------- */
    const MRIZKY = { supiny: '🐉 dračí šupiny', plastev: '🐝 plástev', kosoctverce: '🔷 kosočtverce', ctverce: '⬛ čtverce', trojuhelniky: '🔺 trojúhelníky',
      kruhy: '⚫ kruhy', cihly: '🧱 cihly', okna: '⛪ gotická okna' };
    V.mrizka = { nazev: '🐉 Šupiny a mřížky', parametry: [
      { k: 'tvar', n: 'Tvar', t: 'vyber', m: MRIZKY, v: 'supiny' },
      { k: 'velikost', n: 'Velikost (mm)', t: 'cislo', min: 3, max: 40, krok: 0.5, v: 9, nmin: 6, nmax: 13 },
      { k: 'oble', n: 'Zaoblení rohů', t: 'posuv', min: 0, max: 1, krok: 0.05, v: 0.3 },
      { k: 'plnost', n: 'Šupiny: srpek ↔ celá', t: 'posuv', min: 0.15, max: 1, krok: 0.05, v: 0.4, nmin: 0.25, nmax: 0.7 },
    ], vyrob(z, q, rnd, s) {
      const m = s.mustek;
      // strop na počet buněk (tisíce drobných otvorů by se počítaly dlouho a stejně nejdou vyříznout)
      const hustota = q.tvar === 'supiny' ? 4 : q.tvar === 'cihly' ? 2 : 1.2, nejmensi = Math.sqrt(z.w * z.h * hustota / 2500);
      const n = Math.max(1, Math.round(z.w / Math.max(mezi(+q.velikost || 9, 2, 60), nejmensi))), a = z.w / n;
      if (a - m < 1) { s.varovani.push('Mřížka je jemnější než můstek – zvětšete velikost.'); return { diry: [] }; }
      const bunky = [], x0 = z.x0, y0 = z.y0;
      const radky = vyska => { const nr = Math.max(1, Math.round(z.h / vyska)); return { nr, h: z.h / nr }; };
      if (q.tvar === 'ctverce') {
        const R = radky(a);
        for (let j = 0; j < R.nr; j++) for (let i = 0; i < n; i++) bunky.push(G.obdelnik(x0 + a * i, y0 + R.h * j, x0 + a * (i + 1), y0 + R.h * (j + 1)));
      } else if (q.tvar === 'cihly') {
        const R = radky(a / 2);
        for (let j = 0; j < R.nr; j++) for (let i = -1; i <= n; i++) { const o = j % 2 ? a / 2 : 0; bunky.push(G.obdelnik(x0 + a * i + o, y0 + R.h * j, x0 + a * (i + 1) + o, y0 + R.h * (j + 1))); }
      } else if (q.tvar === 'kosoctverce') {
        const R = radky(a * 1.5), k = (cx, cy) => G.kladne([[cx, cy - R.h / 2], [cx + a / 2, cy], [cx, cy + R.h / 2], [cx - a / 2, cy]]);
        for (let j = 0; j <= R.nr; j++) for (let i = 0; i <= n; i++) { if (i < n && j < R.nr) bunky.push(k(x0 + a * (i + 0.5), y0 + R.h * (j + 0.5))); bunky.push(k(x0 + a * i, y0 + R.h * j)); }
      } else if (q.tvar === 'trojuhelniky') {
        const R = radky(a * 0.866);
        for (let j = 0; j < R.nr; j++) for (let i = -1; i <= n; i++) {
          const xi = x0 + a * i + (j % 2 ? a / 2 : 0), yt = y0 + R.h * j, yb = yt + R.h;
          bunky.push(G.kladne([[xi, yb], [xi + a, yb], [xi + a / 2, yt]]), G.kladne([[xi + a / 2, yt], [xi + 1.5 * a, yt], [xi + a, yb]]));
        }
      } else if (q.tvar === 'okna') {
        const R = radky(a * 2.1), diry = [];
        for (let j = 0; j < R.nr; j++) for (let i = 0; i < n; i++) diry.push(motivPoly('oblouk', x0 + a * (i + 0.5), y0 + R.h * j + m / 2, a - m, R.h - m, false, 60));
        return { diry };
      } else if (q.tvar === 'supiny') {
        const r = a / 2, R = radky(r), ky = R.h / r;
        const dil = G.rozdil(G.sjednot([G.kladne(G.oblouk(0, 0, r, 0, Math.PI, 20)), G.obdelnik(-r, -r, r, 0.001)]), [G.kruh(-r, -r, r, 48), G.kruh(r, -r, r, 48)]);
        let jedna = G.odsad(dil, -m / 2);
        const pl = mezi(+q.plnost || 0.4, 0.1, 1);
        if (pl < 0.97) jedna = G.rozdil(jedna, G.posun(jedna, 0, -pl * r * 1.25));
        jedna = jedna.map(c => c.map(([x, y]) => [x, y * ky]));
        const diry = [];
        for (let j = 0; j <= R.nr + 1; j++) for (let i = -1; i <= n; i++) diry.push(...G.posun(jedna, x0 + a * (i + (j % 2 ? 0 : 0.5)), y0 + R.h * j));
        return { diry };
      } else {   // plástev a kruhy: šestiúhelníkové rozmístění
        const R = radky(a * 0.866), kr = q.tvar === 'kruhy', rr = a / Math.sqrt(3), ky = R.h / (a * 0.866);
        for (let j = 0; j <= R.nr; j++) for (let i = -1; i <= n; i++) {
          const cx = x0 + a * (i + (j % 2 ? 0 : 0.5)), cy = y0 + R.h * j;
          if (kr) bunky.push(G.elipsa(cx, cy, a / 2 - m / 2, (a / 2 - m / 2) * Math.min(1, ky), 28));
          else bunky.push(G.kladne([0, 1, 2, 3, 4, 5].map(k => [cx + rr * Math.sin(k * Math.PI / 3), cy - rr * ky * Math.cos(k * Math.PI / 3)])));
        }
        if (kr) return { diry: bunky };
      }
      return { diry: zaobli(G.odsad(bunky, -m / 2, true), mezi(+q.oble || 0, 0, 1) * a * 0.22) };
    } };

    /* ---------- buňky (Voronoi) ---------- */
    function voronoi(body, x0, y0, x1, y1) {
      const bunky = [];
      for (let i = 0; i < body.length; i++) {
        const a = body[i];
        let poly = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
        const dalsi = body.map((b, j) => [j, (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2]).filter(x => x[0] !== i).sort((p, r) => p[1] - r[1]);
        for (const [j, d2] of dalsi) {
          let dosah = 0;
          for (const v of poly) dosah = Math.max(dosah, (v[0] - a[0]) ** 2 + (v[1] - a[1]) ** 2);
          if (d2 > 4 * dosah) break;
          const b = body[j], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = b[0] - a[0], ny = b[1] - a[1];
          const strana = v => (v[0] - mx) * nx + (v[1] - my) * ny, novy = [];
          for (let k = 0; k < poly.length; k++) {
            const p = poly[k], r = poly[(k + 1) % poly.length], sp = strana(p), sr = strana(r);
            if (sp <= 0) novy.push(p);
            if ((sp < 0 && sr > 0) || (sp > 0 && sr < 0)) { const t = sp / (sp - sr); novy.push([p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t]); }
          }
          poly = novy;
          if (poly.length < 3) break;
        }
        bunky.push(poly);
      }
      return bunky;
    }
    const teziste = p => { let a = 0, x = 0, y = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const k = p[j][0] * p[i][1] - p[i][0] * p[j][1]; a += k; x += (p[j][0] + p[i][0]) * k; y += (p[j][1] + p[i][1]) * k; } return a ? [x / (3 * a), y / (3 * a)] : p[0]; };
    V.bunky = { nazev: '🦋 Buňky (křídlo vážky)', parametry: [
      { k: 'velikost', n: 'Velikost buněk (mm)', t: 'cislo', min: 4, max: 40, krok: 0.5, v: 10, nmin: 7, nmax: 14 },
      { k: 'nepravidelnost', n: 'Nepravidelnost', t: 'posuv', min: 0, max: 1, krok: 0.05, v: 0.5 },
      { k: 'oble', n: 'Zaoblení', t: 'posuv', min: 0, max: 1, krok: 0.05, v: 0.5 },
      { k: 'soumerne', n: 'Souměrně podle osy', t: 'ano', v: true },
    ], vyrob(z, q, rnd, s) {
      const vel = mezi(+q.velikost || 10, 3, 60), N = mezi(Math.round(z.w * z.h / (vel * vel)), 3, 500);
      let body = [];
      const pul = q.soumerne ? Math.ceil(N / 2) : N;
      for (let i = 0; i < pul; i++) body.push([z.x0 + rnd() * (q.soumerne ? z.w / 2 : z.w), z.y0 + rnd() * z.h]);
      const zrcadlo = b => (q.soumerne ? b.concat(b.map(([x, y]) => [2 * z.cx - x, y])) : b);
      const kol = Math.round((1 - mezi(+q.nepravidelnost, 0, 1)) * 4);
      for (let k = 0; k < kol; k++) {
        const c = voronoi(zrcadlo(body), z.x0, z.y0, z.x1, z.y1);
        body = body.map((b, i) => (c[i] && c[i].length > 2 ? teziste(c[i]) : b));
        if (q.soumerne) body = body.map(([x, y]) => [Math.min(x, z.cx - 0.01), y]);
      }
      const bunky = voronoi(zrcadlo(body), z.x0, z.y0, z.x1, z.y1).filter(c => c.length > 2).map(G.kladne);
      return { diry: zaobli(G.odsad(bunky, -s.mustek / 2, true), mezi(+q.oble || 0, 0, 1) * vel * 0.2) };
    } };

    /* ---------- rozsypané tvary ---------- */
    const ROZSYP = { nebe: '🌙 noční obloha', hvezdy: '⭐ hvězdy', srdce: '❤️ srdíčka', kvitky: '🌸 kvítky', listky: '🍃 lístky', kapky: '💧 kapky', kruhy: '⚫ bubliny', mix: '🎲 všechno' };
    const SADY = { nebe: ['hvezda', 'hvezda', 'mesic', 'kruh'], hvezdy: ['hvezda'], srdce: ['srdce'], kvitky: ['kvet', 'trojlistek'], listky: ['listek'], kapky: ['kapka'], kruhy: ['kruh'],
      mix: ['hvezda', 'srdce', 'kvet', 'listek', 'kapka', 'kruh', 'mesic', 'trojlistek'] };
    function tvarR(jm, r) {
      if (jm === 'kruh') return [G.kruh(0, 0, r)];
      if (jm === 'mesic') return G.rozdil([G.kruh(0, 0, r, 40)], [G.kruh(r * 0.42, -r * 0.12, r * 0.82, 40)]);
      const M = KR.MOTIVY[jm], k = M.ctverec ? 1 : 0.55, f = jm === 'srdce' ? 0.8 : jm === 'kapka' ? 0.9 : 1;   // ať se tvar vejde do kruhu o poloměru r
      return [G.kladne(M.body(jm === 'hvezda' ? 10 : 32).map(([u, v]) => [u * r * k * f, (0.5 - v) * 2 * r * f]))];
    }
    V.rozsyp = { nazev: '✨ Rozsypané tvary', parametry: [
      { k: 'tvar', n: 'Tvary', t: 'vyber', m: ROZSYP, v: 'nebe' },
      { k: 'hustota', n: 'Hustota', t: 'posuv', min: 0.1, max: 1, krok: 0.05, v: 0.6, nmin: 0.4, nmax: 0.9 },
      { k: 'min', n: 'Nejmenší (mm)', t: 'cislo', min: 2, max: 30, krok: 0.5, v: 4, pevny: true },
      { k: 'max', n: 'Největší (mm)', t: 'cislo', min: 2, max: 40, krok: 0.5, v: 11, pevny: true },
      { k: 'otacet', n: 'Náhodně natáčet', t: 'ano', v: true },
    ], vyrob(z, q, rnd, s) {
      const lo = mezi(Math.min(+q.min, +q.max) || 4, 1.5, 60) / 2, hi = Math.max(lo, mezi(+q.max || 11, 1.5, 60) / 2), sada = SADY[q.tvar] || SADY.mix;
      const prum = (lo + hi) / 2, K = mezi(Math.round(mezi(+q.hustota, 0.05, 1) * z.w * z.h / (Math.PI * prum * prum) * 0.9), 1, 600);
      const kand = [];
      for (let i = 0; i < K; i++) kand.push(lo + (hi - lo) * Math.pow(rnd(), 1.4));
      kand.sort((a, b) => b - a);
      const polozene = [], diry = [];
      for (const r of kand) for (let pokus = 0; pokus < 24; pokus++) {
        const x = z.x0 + r + rnd() * Math.max(0, z.w - 2 * r), y = z.y0 + r + rnd() * Math.max(0, z.h - 2 * r);
        let ok = z.uvnitr(x, y);
        for (let k = 0; ok && k < 8; k++) ok = z.uvnitr(x + r * Math.cos(k * TAU / 8), y + r * Math.sin(k * TAU / 8));
        for (let k = 0; ok && k < polozene.length; k++) { const c = polozene[k]; if (Math.hypot(c[0] - x, c[1] - y) < c[2] + r + s.mustek) ok = false; }
        if (!ok) continue;
        polozene.push([x, y, r]);
        const jm = sada[Math.floor(rnd() * sada.length)], u = q.otacet ? rnd() * TAU : (jm === 'mesic' ? 0 : 0);
        diry.push(...G.posun(tvarR(jm, r).map(c => G.otoc(c, u)), x, y));
        break;
      }
      return { diry };
    } };

    /* ---------- keltský uzel (Mercat: křížení ve středech hran mřížky) ---------- */
    V.uzel = { nazev: '🪢 Keltský uzel', parametry: [
      { k: 'sloupcu', n: 'Sloupců', t: 'cislo', min: 2, max: 10, krok: 1, v: 3, nmax: 5 },
      { k: 'pramen', n: 'Šířka pramene', t: 'posuv', min: 0.25, max: 0.7, krok: 0.01, v: 0.5, nmin: 0.42, nmax: 0.58 },
      { k: 'zlomy', n: 'Zlomy (0 = prostý cop)', t: 'posuv', min: 0, max: 0.5, krok: 0.01, v: 0.16, nmax: 0.3 },
      { k: 'soumernost', n: 'Souměrnost', t: 'vyber', m: { obe: 'podle obou os', osa: 'podle svislé osy', zadna: 'žádná' }, v: 'obe' },
      { k: 'krizeni', n: 'Křížení pramenů', t: 'vyber', m: { zarezy: 'zářezy (plotr, laser)', kresba: 'kresba (tisk, pero)', nic: 'nevyznačovat' }, v: 'zarezy', pevny: true },
    ], vyrob(z, q, rnd, s) {
      const C = cele(q.sloupcu, 2, 12), e0 = z.w / C * 0.1;
      const X0 = z.x0 - e0, Y0 = z.y0 - e0, sx = (z.w + 2 * e0) / C, R = Math.max(2, Math.round((z.h + 2 * e0) / sx)), sy = (z.h + 2 * e0) / R;
      const w = mezi(+q.pramen || 0.5, 0.15, 0.85) * sx * sy / Math.hypot(sx, sy);
      const NH = (R + 1) * C, idH = (i, j) => j * C + i, idV = (i, j) => NH + j * (C + 1) + i, UZLU = NH + R * (C + 1);
      const poz = new Array(UZLU), okrajovy = new Uint8Array(UZLU);
      for (let j = 0; j <= R; j++) for (let i = 0; i < C; i++) { poz[idH(i, j)] = [X0 + sx * (i + 0.5), Y0 + sy * j]; okrajovy[idH(i, j)] = j === 0 || j === R ? 1 : 0; }
      for (let j = 0; j < R; j++) for (let i = 0; i <= C; i++) { poz[idV(i, j)] = [X0 + sx * i, Y0 + sy * (j + 0.5)]; okrajovy[idV(i, j)] = i === 0 || i === C ? 1 : 0; }
      // dílky: buňka (i, j) má 4 – TR, RB, BL, LT; každý spojuje dva středy hran
      const dilek = (i, j, k) => (j * C + i) * 4 + k, DILKU = R * C * 4, konce = new Array(DILKU);
      for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
        const t = idH(i, j), b = idH(i, j + 1), l = idV(i, j), r = idV(i + 1, j);
        konce[dilek(i, j, 0)] = [t, r]; konce[dilek(i, j, 1)] = [r, b]; konce[dilek(i, j, 2)] = [b, l]; konce[dilek(i, j, 3)] = [l, t];
      }
      // sloty v uzlu: [A1, A2, B1, B2]; křížení (0,3)(1,2), stěna (0,1)(2,3), mezera (0,2)(1,3)
      const sloty = new Array(UZLU);
      for (let j = 0; j <= R; j++) for (let i = 0; i < C; i++) sloty[idH(i, j)] = [j > 0 ? dilek(i, j - 1, 2) : -1, j > 0 ? dilek(i, j - 1, 1) : -1, j < R ? dilek(i, j, 3) : -1, j < R ? dilek(i, j, 0) : -1];
      for (let j = 0; j < R; j++) for (let i = 0; i <= C; i++) sloty[idV(i, j)] = [i > 0 ? dilek(i - 1, j, 0) : -1, i > 0 ? dilek(i - 1, j, 1) : -1, i < C ? dilek(i, j, 3) : -1, i < C ? dilek(i, j, 2) : -1];
      const vnitrni = [];
      for (let j = 1; j < R; j++) for (let i = 0; i < C; i++) vnitrni.push(['H', i, j]);
      for (let j = 0; j < R; j++) for (let i = 1; i < C; i++) vnitrni.push(['V', i, j]);
      const id = ([t, i, j]) => (t === 'H' ? idH(i, j) : idV(i, j));
      const obrazy = ([t, i, j]) => {
        const o = [[t, i, j]], lr = ([tt, a, b]) => (tt === 'H' ? [tt, C - 1 - a, b] : [tt, C - a, b]), ud = ([tt, a, b]) => (tt === 'H' ? [tt, a, R - b] : [tt, a, R - 1 - b]);
        if (q.soumernost !== 'zadna') o.push(lr(o[0]));
        if (q.soumernost === 'obe') o.push(ud(o[0]), ud(lr(o[0])));
        return o;
      };
      const PARY = [[[0, 3], [1, 2]], [[0, 1], [2, 3]], [[0, 2], [1, 3]]];
      function zkus(pocetZlomu) {
        const stav = new Uint8Array(UZLU);
        for (let n = 0; n < UZLU; n++) if (okrajovy[n]) stav[n] = 1;
        let dano = 0;
        for (let pokus = 0; pokus < pocetZlomu * 6 && dano < pocetZlomu; pokus++) {
          const h = vnitrni[Math.floor(rnd() * vnitrni.length)], typ = rnd() < 0.5 ? 1 : 2;
          if (stav[id(h)]) continue;
          for (const o of obrazy(h)) if (!stav[id(o)]) { stav[id(o)] = typ; dano++; }
        }
        // partner dílku v uzlu
        const partner = (d, n) => { const sl = sloty[n], k = sl.indexOf(d); for (const [a, b] of PARY[stav[n]]) { if (a === k) return sl[b]; if (b === k) return sl[a]; } return -1; };
        const smycka = new Int32Array(DILKU).fill(-1), smycky = [];
        for (let d0 = 0; d0 < DILKU; d0++) {
          if (smycka[d0] >= 0) continue;
          const kroky = []; let d = d0, vstup = konce[d0][0], pojistka = 0;
          do {
            smycka[d] = smycky.length;
            const vystup = konce[d][0] === vstup ? konce[d][1] : konce[d][0];
            kroky.push([d, vstup, vystup]);
            const dalsi = partner(d, vystup);
            if (dalsi < 0) return null;
            d = dalsi; vstup = vystup;
          } while ((d !== d0 || vstup !== konce[d0][0]) && ++pojistka < DILKU * 2);
          smycky.push(kroky);
        }
        // souvislost: smyčky spojuje křížení, s rámem je spojuje otočka na okraji
        const rod = smycky.map((_, i) => i).concat([smycky.length]), najdi = a => { while (rod[a] !== a) a = rod[a] = rod[rod[a]]; return a; }, spoj = (a, b) => { rod[najdi(a)] = najdi(b); };
        for (let n = 0; n < UZLU; n++) {
          if (stav[n] === 0) spoj(smycka[sloty[n][0]], smycka[sloty[n][1]]);
          else if (okrajovy[n] && s.ram > 0) { const d = sloty[n].find(x => x >= 0); spoj(smycka[d], smycky.length); }
        }
        const koren0 = najdi(0);
        for (let i = 1; i < smycky.length; i++) if (najdi(i) !== koren0) return null;
        return { stav, smycky };
      }
      const chteno = Math.round(mezi(+q.zlomy || 0, 0, 0.6) * vnitrni.length);
      let U = null;
      // nesouvislé rozložení zlomů se losuje znovu a s každým pokusem řidší; u velké mřížky méně pokusů (ať se nečeká)
      const pokusu = mezi(Math.round(12000 / DILKU), 6, 40);
      for (let pokus = 0; pokus < pokusu && !U && chteno > 0; pokus++) U = zkus(Math.max(1, Math.round(chteno * (1 - pokus / pokusu))));
      if (!U) U = zkus(0);
      if (!U) return { diry: [] };
      // osy pramenů
      const cary = [];
      for (const kroky of U.smycky) {
        const c = [], K = kroky.length, stredDilku = k => { const [, a, b] = kroky[k]; return [(poz[a][0] + poz[b][0]) / 2, (poz[a][1] + poz[b][1]) / 2]; };
        for (let k = 0; k < K; k++) {
          const A = stredDilku(k), B = stredDilku((k + 1) % K), n = kroky[k][2], m = poz[n];
          c.push(A);
          if (U.stav[n] === 0) { c.push(m); continue; }
          const tx = (A[0] + B[0]) / 2 - m[0], ty = (A[1] + B[1]) / 2 - m[1], dch = Math.hypot(tx, ty) || 1;
          const cil = Math.min(0.95 * dch, okrajovy[n] ? e0 + 0.15 * w : w / 2 + s.mustek / 2), kd = 2 * cil - dch;
          c.push(...G.bezier(A, [m[0] + tx / dch * kd, m[1] + ty / dch * kd], B, 7).slice(0, -1));
        }
        cary.push(c);
      }
      const vysl = { material: G.tahy(cary, w, true) };
      if (q.krizeni !== 'nic') {
        const dn = Math.hypot(sx, sy), useky = [], most = Math.max(s.mustek, w * 0.36), nl = (w - most) / 2;
        for (let n = 0; n < UZLU; n++) {
          if (U.stav[n] !== 0) continue;
          const vod = n < NH, d = vod ? [sx / dn, sy / dn] : [sx / dn, -sy / dn], k = [-d[1], d[0]], X = poz[n];
          for (const zn of [-1, 1]) {
            const c = [X[0] + zn * (w / 2 + 0.45) * k[0], X[1] + zn * (w / 2 + 0.45) * k[1]], B = t => [c[0] + t * d[0], c[1] + t * d[1]];
            if (q.krizeni === 'kresba') useky.push([B(-w / 2), B(w / 2)]);
            else if (nl >= 0.75) useky.push([B(-w / 2 - 0.3), B(-w / 2 + nl - 0.25)], [B(w / 2 - nl + 0.25), B(w / 2 + 0.3)]);   // zářez má kulatý konec o poloměru 0,25
          }
        }
        if (q.krizeni === 'kresba') vysl.kresba = useky; else vysl.zarezy = useky;
      }
      return vysl;
    } };

    /* ---------- motanice: zamotané nitě ---------- */
    V.motanice = { nazev: '🧶 Motanice', parametry: [
      { k: 'niti', n: 'Nití', t: 'cislo', min: 1, max: 4, krok: 1, v: 2, nmax: 3 },
      { k: 'smycky', n: 'Smyček', t: 'cislo', min: 2, max: 30, krok: 1, v: 9, nmin: 5, nmax: 13 },
      { k: 'polomer', n: 'Velikost smyček', t: 'posuv', min: 0.1, max: 0.5, krok: 0.01, v: 0.3, nmin: 0.2, nmax: 0.4 },
      { k: 'tloustka', n: 'Tloušťka nitě (mm)', t: 'cislo', min: 0.8, max: 6, krok: 0.1, v: 2, nmin: 1.6, nmax: 2.6 },
    ], vyrob(z, q, rnd) {
      const w = mezi(+q.tloustka || 2, 0.5, 8), cary = [];
      for (let k = 0; k < cele(q.niti, 1, 6); k++) {
        const sm = mezi(+q.smycky || 9, 1, 40) * (0.8 + 0.4 * rnd()), r = mezi(+q.polomer || 0.3, 0.05, 0.6) * z.w * (0.8 + 0.4 * rnd());
        const smer = rnd() < 0.5 ? -1 : 1, f0 = rnd() * TAU, A = Math.max(0, z.w / 2 - r + w * 0.4);
        const f1 = 0.6 + rnd() * 1.2, f2 = 1.7 + rnd() * 1.5, p1 = rnd() * TAU, p2 = rnd() * TAU, N = Math.round(sm * 40 + 40), c = [];
        for (let i = 0; i <= N; i++) {
          const t = i / N, y = z.y0 - r - 1 + (z.h + 2 * r + 2) * t, a = f0 + smer * TAU * sm * t;
          c.push([z.cx + A * (0.7 * Math.sin(TAU * f1 * t + p1) + 0.3 * Math.sin(TAU * f2 * t + p2)) + r * Math.cos(a), y + r * Math.sin(a)]);
        }
        cary.push(c);
      }
      return { material: G.tahy(cary, w) };
    } };

    /* ---------- spirály ---------- */
    V.spiraly = { nazev: '🌀 Spirály', parametry: [
      { k: 'zavity', n: 'Závitů', t: 'posuv', min: 1, max: 4, krok: 0.25, v: 2, nmin: 1.5, nmax: 2.75 },
      { k: 'sloupcu', n: 'Sloupců', t: 'cislo', min: 1, max: 3, krok: 1, v: 1, nmax: 2 },
      { k: 'tloustka', n: 'Tloušťka čáry (mm)', t: 'cislo', min: 0.8, max: 6, krok: 0.1, v: 2.2, nmin: 1.8, nmax: 2.8 },
      { k: 'stridat', n: 'Střídat směr (esíčka)', t: 'ano', v: true },
    ], vyrob(z, q, rnd, s) {
      const w = mezi(+q.tloustka || 2.2, 0.5, 8);
      let sl = cele(q.sloupcu, 1, 4);
      while (sl > 1 && (z.w / sl < 3 * w + 2 || sl * Math.round(z.h * sl / z.w) > 150)) sl--;   // moc drobné spirály splynou a zdržují
      const cw = z.w / sl, n = mezi(Math.round(z.h / cw), 1, 150), roztec = z.h / n;
      const Rx = cw / 2 + w * 0.25, Ry = roztec / 2 + w * 0.25, rmin = 0.1;
      const zav = Math.max(0.75, Math.min(+q.zavity || 2, Math.min(Rx, Ry) * (1 - rmin) / (w + s.mustek)));
      const cary = [], tecky = [];
      for (let c = 0; c < sl; c++) for (let j = 0; j < n; j++) {
        const cx = z.x0 + cw * (c + 0.5), cy = z.y0 + roztec * (j + 0.5), lichy = (j + c) % 2 === 1;
        // vnější závit je celý prstenec (drží se rámu i sousedů), teprve pak se čára stáčí dovnitř
        const a0 = Math.PI / 2, smer = q.stridat && lichy ? -1 : 1, max = TAU * zav, K = Math.ceil((max + TAU) / mezi(0.7 / Math.max(Rx, Ry), 0.09, 0.3)), cara = [];   // krok ~0,7 mm po obvodu
        for (let i = 0; i <= K; i++) { const th = (max + TAU) * i / K, ro = th < TAU ? 1 : 1 - (1 - rmin) * (th - TAU) / max, a = a0 + smer * th; cara.push([cx + Rx * ro * Math.cos(a), cy + Ry * ro * Math.sin(a)]); }
        cary.push(cara); tecky.push(G.kruh(cara[K][0], cara[K][1], w * 0.85, 20));
      }
      return { material: G.sjednot(G.tahy(cary, w).concat(tecky)) };
    } };

    /* ---------- větvička s lístky ---------- */
    V.vetvicka = { nazev: '🌿 Větvička', parametry: [
      { k: 'vlny', n: 'Vln stonku', t: 'cislo', min: 1, max: 12, krok: 1, v: 3, nmin: 2, nmax: 5 },
      { k: 'listu', n: 'Lístků na vlnu', t: 'cislo', min: 0, max: 8, krok: 1, v: 6, nmin: 4, nmax: 7 },
      { k: 'list', n: 'Velikost lístku', t: 'posuv', min: 0.15, max: 0.7, krok: 0.01, v: 0.45, nmin: 0.35, nmax: 0.55 },
      { k: 'tloustka', n: 'Tloušťka stonku (mm)', t: 'cislo', min: 0.8, max: 6, krok: 0.1, v: 2, nmin: 1.6, nmax: 2.6 },
      { k: 'bobule', n: 'Bobule', t: 'ano', v: true },
    ], vyrob(z, q, rnd) {
      const w = mezi(+q.tloustka || 2, 0.5, 8), vl = cele(q.vlny, 1, 20), A = z.w / 2 - w * 0.1, f0 = rnd() < 0.5 ? 0 : Math.PI;
      const P = t => [z.cx + A * Math.sin(TAU * vl * t + f0), z.y0 - 1 + (z.h + 2) * t], N = vl * 48, stonek = [];
      for (let i = 0; i <= N; i++) stonek.push(P(i / N));
      const plochy = G.tahy([stonek], w), stopky = [];
      const pocet = vl * cele(q.listu, 0, 12), ll = mezi(+q.list || 0.4, 0.1, 0.9) * z.w, lw = ll * 0.45;
      for (let j = 0; j < pocet; j++) {
        const t = (j + 0.5) / pocet, p = P(t), p2 = P(t + 0.002), tx = p2[0] - p[0], ty = p2[1] - p[1], d = Math.hypot(tx, ty) || 1;
        const strana = j % 2 ? 1 : -1, u = Math.atan2(ty, tx) + strana * (0.75 + 0.35 * rnd()), dx = Math.cos(u), dy = Math.sin(u), list = [];
        for (let i = 0; i <= 14; i++) { const v = i / 14, h = lw / 2 * Math.pow(Math.sin(Math.PI * v), 0.75); list.push([p[0] + dx * ll * v - dy * h, p[1] + dy * ll * v + dx * h]); }
        for (let i = 13; i > 0; i--) { const v = i / 14, h = lw / 2 * Math.pow(Math.sin(Math.PI * v), 0.75); list.push([p[0] + dx * ll * v + dy * h, p[1] + dy * ll * v - dx * h]); }
        plochy.push(G.kladne(list));
        if (q.bobule && j % 2 === 0) {
          const ub = Math.atan2(ty, tx) - strana * 1.2, bx = p[0] + Math.cos(ub) * ll * 0.55, by = p[1] + Math.sin(ub) * ll * 0.55;
          stopky.push([p, [bx, by]]); plochy.push(G.kruh(bx, by, Math.max(w * 0.9, ll * 0.13), 20));
        }
      }
      return { material: G.sjednot(plochy.concat(G.tahy(stopky, w * 0.6))) };
    } };

    /* ---------- vlny ---------- */
    V.vlny = { nazev: '🌊 Vlny', parametry: [
      { k: 'rozestup', n: 'Rozestup (mm)', t: 'cislo', min: 3, max: 40, krok: 0.5, v: 8, nmin: 6, nmax: 12 },
      { k: 'vyska', n: 'Výška vlny', t: 'posuv', min: 0, max: 1.6, krok: 0.05, v: 0.8, nmin: 0.4, nmax: 1.2 },
      { k: 'delka', n: 'Vln na šířku', t: 'posuv', min: 0.5, max: 4, krok: 0.25, v: 1, nmax: 2 },
      { k: 'faze', n: 'Posun sousedních čar', t: 'posuv', min: 0, max: 1, krok: 0.05, v: 0.5 },
      { k: 'tloustka', n: 'Tloušťka čáry (mm)', t: 'cislo', min: 0.8, max: 6, krok: 0.1, v: 2, nmin: 1.6, nmax: 2.6 },
      { k: 'svisle', n: 'Svisle (řasy, plameny)', t: 'ano', v: false },
    ], vyrob(z, q) {
      const w = mezi(+q.tloustka || 2, 0.5, 8), sv = !!q.svisle, napric = sv ? z.w : z.h, podel = sv ? z.h : z.w;
      const n = Math.max(1, Math.round(napric / mezi(+q.rozestup || 8, 2, 80))), roztec = napric / n, amp = mezi(+q.vyska, 0, 2) * roztec / 2;
      const vln = mezi(+q.delka || 1, 0.25, 8) * (sv ? z.h / z.w : 1), K = Math.max(24, Math.round(vln * 28)), cary = [];
      for (let j = 0; j < n; j++) {
        const c = [], stred = roztec * (j + 0.5);
        for (let i = 0; i <= K; i++) {
          const t = i / K, a = -w + (podel + 2 * w) * t, b = stred + amp * Math.sin(TAU * vln * (a / podel) + TAU * mezi(+q.faze, 0, 1) * j);
          c.push(sv ? [z.x0 + b, z.y0 + a] : [z.x0 + a, z.y0 + b]);
        }
        cary.push(c);
      }
      return { material: G.tahy(cary, w) };
    } };

    /* ---------- paprsky ---------- */
    V.paprsky = { nazev: '☀️ Paprsky', parametry: [
      { k: 'paprsku', n: 'Paprsků dokola', t: 'cislo', min: 4, max: 48, krok: 2, v: 16, nmin: 10, nmax: 24 },
      { k: 'kruhy', n: 'Rozestup kruhů (mm)', t: 'cislo', min: 4, max: 80, krok: 1, v: 16, nmin: 10, nmax: 26 },
      { k: 'stred', n: 'Střed', t: 'vyber', m: { nahore: 'nahoře', uprostred: 'uprostřed', dole: 'dole' }, v: 'nahore' },
      { k: 'jadro', n: 'Plný střed (mm)', t: 'cislo', min: 0, max: 40, krok: 1, v: 6, nmax: 12 },
      { k: 'stridat', n: 'Střídat jako cihly', t: 'ano', v: true },
    ], vyrob(z, q, rnd, s) {
      const n = cele(q.paprsku, 3, 64), krok = mezi(+q.kruhy || 16, 3, 200), j0 = mezi(+q.jadro || 0, 0, 100);
      const c = [z.cx, q.stred === 'dole' ? z.y1 : q.stred === 'uprostred' ? z.cy : z.y0];
      const dosah = Math.max(Math.hypot(z.x0 - c[0], z.y0 - c[1]), Math.hypot(z.x0 - c[0], z.y1 - c[1]));
      const da = TAU / n, vysece = [];
      for (let k = 0, r0 = j0; r0 < dosah; k++, r0 += krok) {
        const r1 = r0 + krok, posunA = q.stridat && k % 2 ? da / 2 : 0;
        for (let i = 0; i < n; i++) {
          const a0 = -Math.PI / 2 + i * da + posunA, a1 = a0 + da, am = (a0 + a1) / 2, rm = (r0 + r1) / 2;
          const sx = c[0] + rm * Math.cos(am), sy = c[1] + rm * Math.sin(am);
          if (sx < z.x0 - krok || sx > z.x1 + krok || sy < z.y0 - krok || sy > z.y1 + krok) continue;
          const kroku = Math.max(2, Math.ceil(da * r1 / 1.5));
          const vnejsi = G.oblouk(c[0], c[1], r1, a0, a1, kroku), vnitrni = r0 > 0.01 ? G.oblouk(c[0], c[1], r0, a1, a0, kroku) : [[c[0], c[1]]];
          vysece.push(G.kladne(vnejsi.concat(vnitrni)));
        }
      }
      return { diry: G.odsad(vysece, -s.mustek / 2, true) };
    } };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = registruj;
  else registruj(koren.PAPZAL);
})(typeof window !== 'undefined' ? window : globalThis);
