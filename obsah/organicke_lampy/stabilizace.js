/* ============================================================
   organicke_lampy/stabilizace.js – stabilizace tisku štíhlých jazyků (bez DOM, běží i v node).
   Vysoký jazyk na malém čepu se při tisku rozkmitá (pojízdná podložka, tryska o něj zavadí) – tělo se proto tiskne
   s odlamovací kostrou. Zásady (5. 12. 2026, po prvním skutečném tisku a připomínkách uživatele):
     • ŽÁDNÁ vodorovná výztuha. Každá výztuha roste šikmo vzhůru, osa aspoň tisk.minSklon od vodorovné – tiskne se bez
       podpor. Kořen má v masivu (stožár, podložka), nebo – u provázání – na jazyku silnějším krčkem.
     • Konec výztuhy: krček (Ø tisk.krcek, kapkový průřez špičkou dolů) kolmo k povrchu jazyka, za ním kužel SOUOSÝ
       s výztuhou (obal čela krčku a koncové koule tyče) – výztuha je s krčkem spojená celým průřezem.
     • Dotyk jen na zadní straně / boku jazyka – nikdy v drážce, na zacvakávacích okrajích, na otočce ani na kopuli.
   Druhy: provazani = podložka + vzpěry z jazyka na jazyk (dole silnější krček tisk.krcekDole, z něj vzpěra vyrůstá; směr se
                     po úrovních střídá → cik-cak příhradovina; přání uživatele 6. 12. – štíhlé stožáry „nic moc nevydrží“),
          podlozka = jen společná podložka pod patami + krátké šikmé vzpěry od podložky k jazykům nad čepem,
          svazek   = podložka + společné stožáry (tři nohy, límec) s rameny ke všem jazykům v několika výškách,
          zebro    = totéž pro jediný jazyk (stožár vedle jazyka).
   Podložka (tisk.podlozkaTl) se čepů NEdotýká: kolem čepu je mezera 0,5 mm, k jazyku vedou šikmé vzpěry nad čepem –
   čep (D-profil, rozměr do hrdla) i ražené číslo zůstanou čisté.
   stabilizuj(w, p, sitC, dr, L, telo, capyCS, k) → {pouzita, info, S (manifold kostry)}
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const K = uzel ? require('./jadro.js') : window.ORL;
  const { sub, add, mul, dot, cross, len, norm } = K.vec;
  const fmt = K.fmt;
  /** Konvexní obal bodů (monotónní řetězec), proti směru hodinových ručiček. */
  function obal(B) {
    const P = B.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], hi = [];
    for (const q of P) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
    for (const q of P.slice().reverse()) { while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], q) <= 0) hi.pop(); hi.push(q); }
    return lo.slice(0, -1).concat(hi.slice(0, -1));
  }
  const MEZ_STIHLOSTI = 15;     // výška / nejmenší rozměr čepu – nad tím se jazyk při tisku rozkmitá (Plamen 26 : 1 selhal kolem Z ≈ 200 mm)
  const R_STOZARU = 3, MEZERA = 0.8;

  /** Štíhlost jazyků v tiskové poloze (nastojato na čepu): pro každou patu výška nad podložkou, základna (nejmenší rozměr
      čepu D), poměr a vyložení (nejdál vodorovně od středu čepu). */
  function stihlost(p, sitC, L) {
    const zb = p.podstava.vyska - (p.podstava.zakotveni - 0.6);
    return L.paty.map((pa, i) => {
      // trasa paty i s odbočkami (větve stromu, úponky, příčky), které z ní vyrůstají
      const strom = [pa.cesta];
      for (let zm = true; zm;) { zm = false; sitC.cesty.forEach((c2, j) => { if (!strom.includes(j) && c2.rodic && strom.includes(c2.rodic.cesta)) { strom.push(j); zm = true; } }); }
      let zMax = -Infinity, vyl = 0, rTop = 3;
      for (const j of strom) for (const P of sitC.cesty[j].P) { if (P[2] > zMax) { zMax = P[2]; rTop = Math.min(sitC.cesty[j].r1 || 3, 6); } vyl = Math.max(vyl, Math.hypot(P[0] - pa.P[0], P[1] - pa.P[1])); }
      const vyska = zMax + rTop - zb, zakl = Math.max(1, Math.min(2 * pa.rp, pa.rp + pa.f));
      return { pata: i, cesta: pa.cesta, vyska, zakladna: zakl, pomer: vyska / zakl, vylozeni: vyl };
    });
  }
  /** Potřebuje díl stabilizaci? (štíhlost nad mezí, nebo velké vyložení u středně štíhlého) */
  const potrebuje = m => m.pomer > MEZ_STIHLOSTI || (m.pomer > 9 && m.vylozeni > 3 * m.zakladna);

  /** Průsečíky trasy s vodorovnou rovinou z: [{i, P, T, U, V, r, s}] (rámec z nejbližšího vzorku). */
  function pruseciky(c, z) {
    const out = [];
    for (let i = 0; i < c.P.length - 1; i++) {
      const a = c.P[i][2], b = c.P[i + 1][2];
      if ((a - z) * (b - z) > 0 || a === b) continue;
      const f = (z - a) / (b - a), j = f < 0.5 ? i : i + 1, s = c.S[i] + (c.S[i + 1] - c.S[i]) * f;
      out.push({ i: j, s, P: add(c.P[i], mul(sub(c.P[i + 1], c.P[i]), f)), T: c.T[j], U: c.U[j], V: c.V[j], r: K.polomer(c, s) });
    }
    return out;
  }

  function stabilizuj(w, p, sitC, dr, L, telo, capyCS, k) {
    const tisk = p.tisk, CS = w.CrossSection, M = w.Manifold;
    const zb = p.podstava.vyska - (p.podstava.zakotveni - 0.6), Hb = p.podstava.vyska;
    const metriky = stihlost(p, sitC, L), stihle = metriky.filter(potrebuje);
    const info = { zadano: tisk.stabilizace, druh: 'zadna', metriky, stihle: stihle.map(m => m.pata), mustku: 0, pricek: 0, ramen: 0, stozaru: 0, vzper: 0, krcku: [], vyztuhy: [], chybi: [], poznamky: [], minSklon: tisk.minSklon };
    let druh = tisk.stabilizace;
    const hlavniSPatou = [...new Set(L.paty.map(pa => pa.cesta))];
    // trasy kostry: hlavní s patou + jejich odbočky (větve stromu, úponky) dost silné na krček; kořen = hlavní trasa
    const korenCesty = new Map(hlavniSPatou.map(ci => [ci, ci]));
    for (let zm = true; zm;) { zm = false; sitC.cesty.forEach((c2, j) => { if (!korenCesty.has(j) && c2.rodic && korenCesty.has(c2.rodic.cesta) && c2.druh !== 'pricka' && Math.min(c2.r0, c2.r1) >= 2.5) { korenCesty.set(j, korenCesty.get(c2.rodic.cesta)); zm = true; } }); }
    const cestyKostry = [...korenCesty.keys()];
    // víc jazyků → provázat je mezi sebou šikmými vzpěrami (tuhá příhradovina bez štíhlých stožárů), jeden jazyk → opěrné žebro
    if (druh === 'auto') druh = !stihle.length ? 'zadna' : hlavniSPatou.length > 1 ? 'provazani' : 'zebro';
    if ((druh === 'svazek' || druh === 'provazani') && hlavniSPatou.length < 2) { if (druh === 'provazani') info.poznamky.push('Provázat jde aspoň dva jazyky – u jediného jazyka je použito opěrné žebro.'); druh = 'zebro'; }
    info.druh = druh;
    if (druh === 'zadna') return { pouzita: false, info };

    const sirkaDr = (dr && (dr.sirkaNa || dr.sirka)) || 8;
    const rb = tisk.mustek / 2, rk = tisk.krcek / 2, rkD = Math.max(tisk.krcek, tisk.krcekDole) / 2;
    const sklon = Math.max(45, tisk.minSklon) * Math.PI / 180, tanS = Math.tan(sklon);
    const casti = [];   // manifoldy kostry
    // --- tvary: kapkový průřez (špička dolů) krčku jako tenký disk, koule, tyč = obal dvou koulí, kužel stožáru ---
    const kapka = r => { const B = []; for (let i = 0; i <= 20; i++) { const a = -Math.PI / 2 + 0.73 + (2 * Math.PI - 1.46) * i / 20; B.push([r * Math.cos(a), r * Math.sin(a)]); } B.push([0, -1.5 * r]); return B; };
    const kruh = (r, n = 16) => Array.from({ length: n }, (_, i) => [r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n)]);
    const disk = (Q, d, prof) => {
      // rovina ⟂ d, „nahoru“ v rovině = průmět +z (špička kapky míří dolů); svislá osa → libovolně
      let e2 = sub([0, 0, 1], mul(d, d[2]));
      if (len(e2) < 1e-3) e2 = sub([1, 0, 0], mul(d, d[0]));
      e2 = norm(e2); const e1 = cross(e2, d);
      const m = k(k(new CS([prof], 'Positive')).extrude(0.02));
      return k(m.transform([e1[0], e1[1], e1[2], 0, e2[0], e2[1], e2[2], 0, d[0], d[1], d[2], 0, Q[0], Q[1], Q[2], 1]));
    };
    const koule = (C, r) => k(k(M.sphere(r, 16)).translate(C));
    const tyc = (A, B, r) => k(M.hull([koule(A, r), koule(B, r)]));
    const kuzel = (A, rA, B, rB, n = 24) => k(M.hull([disk(A, [0, 0, 1], kruh(rA, n)), disk(B, [0, 0, 1], kruh(rB, n))]));

    // --- volnost: vzorky všech tras (střed, poloměr) a čáry drážek (otvor drážky ± okraje) ---
    const vzorky = [], drazky = [];
    sitC.cesty.forEach((c, ci) => {
      for (let i = 0; i < c.P.length; i++) {
        const r = K.polomer(c, c.S[i]);
        vzorky.push({ ci, s: c.S[i], P: c.P[i], r });
        if (c.svetlo !== false && c.druh === 'hlavni') { drazky.push(add(c.P[i], mul(c.U[i], r))); if (c.obe) drazky.push(add(c.P[i], mul(c.U[i], -r))); }
      }
    });
    // čepy (pod patou, v tiskové poloze nad podložkou): kostra se jich nesmí dotknout ani u sousední paty
    L.paty.forEach((pa, i) => { for (let z = zb; z <= Hb + 0.01; z += 1.5) vzorky.push({ ci: -1 - i, s: 0, P: [pa.P[0], pa.P[1], z], r: pa.rp + 0.6 }); });
    const vzdUsecky = (A, B, X) => { const d = sub(B, A), l2 = dot(d, d) || 1, t = Math.max(0, Math.min(1, dot(sub(X, A), d) / l2)); return len(sub(add(A, mul(d, t)), X)); };
    /** Úsečka A–B (tyč poloměru r) je volná: nezasáhne žádnou trasu (kromě okolí vlastních dotyků) ani zónu drážky. */
    const volna = (A, B, r, vyjimky) => {
      for (const v of vzorky) {
        if (vyjimky.some(x => x.ci === v.ci && Math.abs(x.s - v.s) < Math.max(7, x.r * 1.2))) continue;
        if (vzdUsecky(A, B, v.P) < v.r + r + MEZERA) return false;
      }
      for (const G of drazky) if (vzdUsecky(A, B, G) < sirkaDr / 2 + 1 + r) return false;
      return true;
    };
    // --- úhel dotyku: od U (drážka) aspoň α, u drážek na obou stranách i od −U; ne v zóně špičky (kopule, otočka) ---
    const povoleny = (c, r, th) => {
      const a = Math.min(Math.PI / 2 - 0.05, Math.asin(Math.min(1, (sirkaDr / 2 + 1.5) / Math.max(r, 1))) + 0.26);
      const t = ((th % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), od0 = Math.min(t, 2 * Math.PI - t), odPi = Math.abs(t - Math.PI);
      return od0 >= a && (!c.obe || odPi >= a);
    };
    /** Povolené úhly dotyku seřazené od nejbližšího k th (po 10°). */
    const povoleneOd = (c, r, th) => {
      const out = [];
      for (let d = 0; d <= Math.PI + 1e-9; d += Math.PI / 18) for (const sg of d ? [1, -1] : [1]) if (povoleny(c, r, th + sg * d)) out.push(th + sg * d);
      return out;
    };
    const vSpicce = (c, s) => s > c.L - (c.Ld || 0) - (c.Lr || 0) - 6;
    // skutečný povrch těla (průřez nemusí být kruh – elipsa, kapka, list): paprsek ze středu trasy, první průsečík se sítí
    const mt = telo.getMesh(), VP = mt.vertProperties, NP = mt.numProp, TV = mt.triVerts;
    const paprsek = (O, d, tMax) => {
      let best = Infinity, nb = null;
      for (let t3 = 0; t3 < TV.length; t3 += 3) {
        const a = NP * TV[t3], b = NP * TV[t3 + 1], c = NP * TV[t3 + 2];
        const ax = VP[a] - O[0], ay = VP[a + 1] - O[1], az = VP[a + 2] - O[2];
        if (ax * ax + ay * ay + az * az > (tMax + 6) * (tMax + 6)) continue;
        const e1 = [VP[b] - VP[a], VP[b + 1] - VP[a + 1], VP[b + 2] - VP[a + 2]], e2 = [VP[c] - VP[a], VP[c + 1] - VP[a + 1], VP[c + 2] - VP[a + 2]];
        const pv = cross(d, e2), det = dot(e1, pv);
        if (Math.abs(det) < 1e-12) continue;
        const tv = [-ax, -ay, -az], u = dot(tv, pv) / det;
        if (u < 0 || u > 1) continue;
        const qv = cross(tv, e1), v = dot(d, qv) / det;
        if (v < 0 || u + v > 1) continue;
        const t = dot(e2, qv) / det;
        if (t > 0.05 && t < best) { best = t; nb = norm(cross(e1, e2)); }
      }
      return best <= tMax ? { t: best, n: nb } : null;
    };
    /** Dotyk na trase v průsečíku x pod úhlem th (od U): bod na skutečném povrchu a normála povrchu (krček stojí kolmo). */
    const dotyk = (x, th, odhad) => {
      const n = norm(add(mul(x.U, Math.cos(th)), mul(x.V, Math.sin(th))));
      if (odhad) return { Q: add(x.P, mul(n, x.r)), n, t: x.r };   // při hledání místa stožáru stačí jmenovitý poloměr
      // paprsek zvenku dovnitř (zevnitř by první zásah mohl být tunel nebo dno drážky); jiná trasa v cestě → zevnitř
      const R0 = 3 * x.r + 4, hv = paprsek(add(x.P, mul(n, R0)), mul(n, -1), R0 - 0.2);
      const h = hv && R0 - hv.t <= 2.2 * x.r ? { t: R0 - hv.t, n: hv.n } : paprsek(x.P, n, R0);
      if (!h) return { Q: add(x.P, mul(n, x.r)), n, t: null };
      return { Q: add(x.P, mul(n, h.t)), n: h.n && dot(h.n, n) > 0.5 ? h.n : n, t: h.t };
    };
    const vyjimka = (x, ci) => ({ ci, s: x.s, r: x.r });
    const VEN = 0.7, LK = 3.2;   // krček vyčnívá z jazyka, délka kužele krček → tyč
    // kužel tak dlouhý, aby konec tyče (koule poloměru r) zůstal aspoň 1 mm nad povrchem jazyka – dotýká se jen krček
    const delkaKuzele = (b, n, r) => Math.max(LK, (r + 1 - VEN) / Math.max(0.05, dot(b, n)));
    const rTyce = delka => rb * (1 + Math.max(0, delka - 40) / 80);   // dlouhá výztuha silnější (při tisku volně roste, než dosáhne k jazyku)
    // odstup výztuh od sebe: dotyky (krčky) aspoň 6 mm, tyče se nesmějí křížit ani k sobě přirůst (kromě společného kořene na stožáru)
    const postavene = [];   // {R, C, Q, r}
    const mimoOstatni = (R, C, Q, r) => {
      for (const o of postavene) {
        if (len(sub(o.Q, Q)) < 6) return false;
        const spolecny = Math.hypot(o.R[0] - R[0], o.R[1] - R[1]) < 0.5;   // ramena téhož stožáru se u kořene smějí potkat
        for (let i = 0; i <= 10; i++) {
          const X = add(C, mul(sub(R, C), i / 10));
          if (spolecny && Math.hypot(X[0] - R[0], X[1] - R[1]) < 5) continue;
          if (vzdUsecky(o.R, o.C, X) < o.r + r + 0.8 || vzdUsecky(o.C, o.Q, X) < r + 1.2) return false;
        }
        if (vzdUsecky(R, C, o.Q) < r + 1.5) return false;
      }
      return true;
    };
    /** Návrh výztuhy od kořene (Rx, Ry, výška se dopočítá ze sklonu) k průřezu x: dotyk co nejblíž směru ke kořeni,
        tyč pod úhlem sklonu, od povrchu jazyka odchází (ne podél něj) a nic nekříží. zMin = nejnižší kořen.
        → {d, N, R, C, delka} | null */
    const navrh = (Rx, Ry, x, zMin, odhad) => {
      const c = sitC.cesty[x.ci], h = norm([Rx - x.P[0], Ry - x.P[1], 0]);
      if (!Number.isFinite(h[0])) return null;
      for (const th of povoleneOd(c, x.r, Math.atan2(dot(h, x.V), dot(h, x.U))).slice(0, odhad ? 3 : 7)) {
        const d = dotyk(x, th, odhad);
        if (d.t == null) continue;
        const N = add(d.Q, mul(d.n, VEN)), dh = Math.hypot(Rx - N[0], Ry - N[1]);
        if (dh < 2.5) continue;
        const R = [Rx, Ry, N[2] - dh * tanS], delka = len(sub(N, R));
        if (R[2] < zMin || delka > tisk.maxMost) continue;
        const b = norm(sub(R, N));
        if (dot(b, d.n) < 0.3) continue;   // tyč by vedla podél povrchu jazyka (přirostla by k němu)
        const r = rTyce(delka), lk = delkaKuzele(b, d.n, r);
        if (lk > 0.6 * delka) continue;
        const C = add(N, mul(b, lk));
        if (!volna(R, C, r, [vyjimka(x, x.ci)]) || !volna(C, d.Q, rk, [vyjimka(x, x.ci)])) continue;
        if (!mimoOstatni(R, C, d.Q, r)) continue;
        return { d, N, R, C, delka, x, r };
      }
      return null;
    };
    /** Postaví výztuhu podle návrhu: tyč kořen → C, kužel souosý s tyčí C → čelo krčku, krček kolmo do jazyka (0,5 mm dovnitř). */
    const postavVyztuhu = (q, druhV) => {
      const celo = disk(q.N, q.d.n, kapka(rk));
      casti.push(k(M.hull([disk(sub(q.d.Q, mul(q.d.n, 0.5)), q.d.n, kapka(rk)), celo])));
      const r = q.r || rb;
      casti.push(k(M.hull([celo, koule(q.C, r)])));
      casti.push(tyc(q.R, q.C, r));
      const b = sub(q.N, q.R), s = Math.atan2(b[2], Math.hypot(b[0], b[1])) * 180 / Math.PI;
      postavene.push({ R: q.R, C: q.C, Q: q.d.Q, r });
      info.krcku.push({ Q: q.d.Q, n: q.d.n, d: tisk.krcek });
      info.vyztuhy.push({ druh: druhV, R: q.R, C: q.C, N: q.N, Q: q.d.Q, n: q.d.n, sklon: s, delka: q.delka, r, ci: q.x.ci });
    };

    const zTop = Math.max(...cestyKostry.map(ci => Math.max(...sitC.cesty[ci].P.map(P => P[2]))));
    const vyskaTela = zTop - Hb, zVzpery = Hb + Math.max(10, Math.min(28, 0.12 * vyskaTela));
    // --- společná podložka: obal pat, stožárů a pat vzpěr; kolem čepů mezera 0,5 mm (čep stojí na podložce tiskárny);
    //     od podložky šikmé vzpěry k jazyku nad čepem (až tři na patu, aspoň 60° od sebe) – tím podložka jazyk opravdu drží ---
    const body2 = [], vzpery = [];
    L.paty.forEach((pa, i) => {
      const c = sitC.cesty[pa.cesta];
      let n = 0;
      // dotyk co nejvýš do zVzpery (delší rameno páky), když tam vzpěra nejde, tak níž
      for (const zt of [zVzpery, Hb + 0.6 * (zVzpery - Hb), Hb + 6]) {
        if (n >= 3) break;
        // smyčka má dvě paty na jedné trase – každá pata bere průsečík na své straně (podél trasy nejblíž svému konci)
        const sPaty = pa.konec ? c.L : 0;
        const X = pruseciky(c, zt).filter(x => Math.abs(x.s - sPaty) < 2.5 * (zt - Hb) + 10).sort((x1, x2) => Math.abs(x1.s - sPaty) - Math.abs(x2.s - sPaty));
        if (!X.length) continue;
        const x = Object.assign(X[0], { ci: pa.cesta });
        for (let a = 0; a < 18 && n < 3; a++) {
          const th0 = Math.PI + (a % 2 ? 1 : -1) * Math.ceil(a / 2) * Math.PI / 9;
          if (!povoleny(c, x.r, th0)) continue;
          const d = dotyk(x, th0);
          if (d.t == null) continue;
          const h = norm([d.n[0], d.n[1], 0]);
          if (!Number.isFinite(h[0])) continue;
          const N = add(d.Q, mul(d.n, VEN)), rise = N[2] - (zb + tisk.podlozkaTl - 0.3), F = [N[0] + h[0] * rise / tanS, N[1] + h[1] * rise / tanS, zb + tisk.podlozkaTl - 0.3];
          const b = norm(sub(F, N)), delka = len(sub(F, N));
          if (dot(b, d.n) < 0.3) continue;
          const lk = delkaKuzele(b, d.n, rb);
          if (lk > 0.6 * delka) continue;
          const C = add(N, mul(b, lk));
          if (!volna(F, C, rb, [vyjimka(x, pa.cesta)]) || !volna(C, d.Q, rk, [vyjimka(x, pa.cesta)])) continue;
          if (!mimoOstatni(F, C, d.Q, rb)) continue;
          // pata vzpěry nesmí stát v mezeře kolem čepů; od předchozí vzpěry téže paty aspoň 60°
          if (L.paty.some(q => Math.hypot(q.P[0] - F[0], q.P[1] - F[1]) < q.rp + 2 + rb)) continue;
          if (vzpery.some(v => v.pata === i && dot(norm([v.F[0] - v.N[0], v.F[1] - v.N[1], 0]), norm([F[0] - N[0], F[1] - N[1], 0])) > 0.5)) continue;
          postavVyztuhu({ d, N, R: F, C, delka, x }, 'vzpera');
          body2.push(F); vzpery.push({ pata: i, F, N, E: N }); n++; info.vzper++;
        }
      }
      if (!n) info.poznamky.push(`Pata ${i + 1}: k jazyku nad čepem nevede vzpěra od podložky (drážky / sousední jazyk).`);
    });
    // --- výšky ramen: od 25 mm nad podstavou (a nad vzpěrami od podložky), rozteč, v horní polovině hustěji; ne ve špičce ---
    const urovne = [];
    for (let z = Math.max(Hb + 25, zVzpery + 14); z < zTop - 8;) { urovne.push(z); z += z - Hb > 0.55 * (zTop - Hb) ? 0.65 * tisk.rozestupMustku : tisk.rozestupMustku; }
    const cile = [];   // průřezy jazyků v úrovních – každý má dostat rameno
    urovne.forEach((z, li) => { for (const ci of cestyKostry) { const c = sitC.cesty[ci]; for (const x of pruseciky(c, z)) if (!vSpicce(c, x.s)) cile.push(Object.assign(x, { ci, z, li, strom: korenCesty.get(ci) })); } });

    // --- provázání: vzpěry z jazyka na jazyk. Dolní konec sedí na jazyku silnějším krčkem (z něj vzpěra při tisku vyrůstá),
    //     vzpěra stoupá pod min. sklonem k sousednímu jazyku a končí tenkým krčkem. V každé úrovni kostra nejbližších jazyků
    //     (Kruskal), směr se po úrovních střídá → mezi dvojicí jazyků vznikne cik-cak příhradovina, která se nemá jak rozkmitat ---
    const mimoDotyk = (Q, r) => postavene.every(o => len(sub(o.Q, Q)) >= 6 && vzdUsecky(o.R, o.C, Q) >= o.r + 1.5 + r);
    /** Vzpěra z průřezu A (dole, úroveň z) šikmo vzhůru k trase jazyka B → návrh | null */
    const navrhPricky = (A, B0) => {
      const cA = sitC.cesty[A.ci], cB = sitC.cesty[B0.ci];
      const hAB = norm([B0.P[0] - A.P[0], B0.P[1] - A.P[1], 0]);
      if (!Number.isFinite(hAB[0])) return null;
      for (const thA of povoleneOd(cA, A.r, Math.atan2(dot(hAB, A.V), dot(hAB, A.U))).slice(0, 5)) {
        const dA = dotyk(A, thA);
        if (dA.t == null || !mimoDotyk(dA.Q, 0)) continue;
        const NA = add(dA.Q, mul(dA.n, VEN));
        let e2 = sub([0, 0, 1], mul(dA.n, dA.n[2])); if (len(e2) < 1e-3) continue; e2 = norm(e2);
        const dno = sub(NA, mul(e2, 1.5 * rkD));   // špička kapky dolního krčku – odtud vede spodní hrana vzpěry
        // první odhad dotyku na B: o tolik výš, kolik vzpěra nastoupá přes mezeru mezi jazyky
        const naB = z2 => { const X = pruseciky(cB, z2).sort((p1, p2) => Math.abs(p1.s - B0.s) - Math.abs(p2.s - B0.s)); return X.length && Math.abs(X[0].s - B0.s) < 120 ? Object.assign(X[0], { ci: B0.ci, z: z2, strom: B0.strom }) : null; };
        const mez0 = Math.max(4, Math.hypot(B0.P[0] - NA[0], B0.P[1] - NA[1]) - B0.r - VEN);
        let xB = naB(NA[2] + mez0 * tanS + 1), nejl = null;
        for (let it = 0; it < 6 && xB && !nejl; it++) {
          const hBA = norm([A.P[0] - xB.P[0], A.P[1] - xB.P[1], 0]);
          for (const thB of povoleneOd(cB, xB.r, Math.atan2(dot(hBA, xB.V), dot(hBA, xB.U))).slice(0, 5)) {
            const dB = dotyk(xB, thB);
            if (dB.t == null) continue;
            const NB = add(dB.Q, mul(dB.n, VEN)), a0 = norm(sub(NB, NA));
            if (a0[2] < 0.3) { nejl = { malo: 3 }; break; }
            if (dot(a0, dA.n) < 0.25) continue;
            const delka = len(sub(NB, NA)), r = rTyce(delka);
            if (delka > tisk.maxMost || delka < 8) continue;
            // dolní náběh: koule tyče leží nad spodní hranou (spodek náběhu stoupá stejně jako tyč) a ≥ 0,9 mm nad povrchem jazyka A
            let nu = sub([0, 0, 1], mul(a0, a0[2])); nu = norm(nu);
            const zaklad = add(dno, mul(nu, r)), odstup = dot(sub(zaklad, dA.Q), dA.n);
            const lA = Math.max(LK, (r + 0.9 - odstup) / dot(a0, dA.n));
            if (lA > 0.45 * delka) continue;
            const CA = add(zaklad, mul(a0, lA));
            const b = norm(sub(CA, NB));
            if (dot(b, dB.n) < 0.3) continue;
            const lB = delkaKuzele(b, dB.n, r);
            if (lB > 0.45 * delka) continue;
            const CB = add(NB, mul(b, lB)), osa = sub(NB, CA), s = Math.atan2(osa[2], Math.hypot(osa[0], osa[1]));
            if (s < sklon - 1e-3) { nejl = { malo: (Math.hypot(osa[0], osa[1]) * tanS - osa[2]) + 1 }; break; }   // moc plochá → dotyk na B výš
            if (vSpicce(cB, xB.s)) continue;
            if (!volna(CA, CB, r, [vyjimka(A, A.ci), vyjimka(xB, xB.ci)]) || !volna(NA, CA, rkD, [vyjimka(A, A.ci)]) || !volna(CB, dB.Q, rk, [vyjimka(xB, xB.ci)])) continue;
            if (!mimoOstatni(CA, CB, dB.Q, r) || !mimoDotyk(dB.Q, 0)) continue;
            return { dA, dB, NA, NB, CA, CB, r, delka, sklon: s * 180 / Math.PI, A, B: xB };
          }
          if (nejl && nejl.malo) {
            // posunout dotyk na B výš po jeho trase (nejbližší průsečík k dosavadnímu místu)
            xB = naB(xB.P[2] + nejl.malo); nejl = null;
          } else break;
        }
      }
      return null;
    };
    const postavPricku = q => {
      const celoA = disk(q.NA, q.dA.n, kapka(rkD)), celoB = disk(q.NB, q.dB.n, kapka(rk));
      casti.push(k(M.hull([disk(sub(q.dA.Q, mul(q.dA.n, 0.5)), q.dA.n, kapka(rkD)), celoA])));   // dolní krček (silnější)
      casti.push(k(M.hull([celoA, koule(q.CA, q.r)])));                                          // náběh z krčku na tyč
      casti.push(tyc(q.CA, q.CB, q.r));
      casti.push(k(M.hull([celoB, koule(q.CB, q.r)])));                                          // kužel souosý s tyčí
      casti.push(k(M.hull([disk(sub(q.dB.Q, mul(q.dB.n, 0.5)), q.dB.n, kapka(rk)), celoB])));    // horní krček
      postavene.push({ R: q.CA, C: q.CB, Q: q.dB.Q, r: q.r }, { R: q.CA, C: q.CB, Q: q.dA.Q, r: q.r });
      info.krcku.push({ Q: q.dA.Q, n: q.dA.n, d: 2 * rkD, dole: true }, { Q: q.dB.Q, n: q.dB.n, d: tisk.krcek });
      info.vyztuhy.push({ druh: 'pricka', R: q.CA, C: q.CB, N: q.NB, Q: q.dB.Q, n: q.dB.n, sklon: q.sklon, delka: q.delka, r: q.r, ci: q.B.ci, zCi: q.A.ci,
        dole: { Q: q.dA.Q, n: q.dA.n, N: q.NA, d: 2 * rkD } });
      info.pricek++;
    };
    const propojeni = new Map(hlavniSPatou.map(ci => [ci, ci]));   // které jazyky jsou (přes všechny úrovně) provázané
    const korenP = ci => (propojeni.get(ci) === ci ? ci : korenP(propojeni.get(ci)));
    if (druh === 'provazani') {
      const smery = new Map();   // dvojice jazyků → kolikrát už spojena (střídání směru)
      urovne.forEach((z, li) => {
        const X = cile.filter(x => x.li === li);
        const rod = new Map(hlavniSPatou.map(ci => [ci, ci])), kor = ci => (rod.get(ci) === ci ? ci : kor(rod.get(ci)));
        const hrany = [];
        for (let a = 0; a < X.length; a++) for (let b = a + 1; b < X.length; b++) if (X[a].strom !== X[b].strom) hrany.push([Math.hypot(X[a].P[0] - X[b].P[0], X[a].P[1] - X[b].P[1]) - X[a].r - X[b].r, a, b]);
        hrany.sort((x, y) => x[0] - y[0]);
        for (const [mezera, a, b] of hrany) {
          if (kor(X[a].strom) === kor(X[b].strom) || mezera / Math.cos(sklon) > tisk.maxMost) continue;
          const klic = [X[a].strom, X[b].strom].sort().join('-'), n = smery.get(klic) || 0;
          // směr střídat (cik-cak); když v jednom směru nejde, zkusit opačný
          const poradi = (n + (X[a].strom < X[b].strom ? 0 : 1)) % 2 ? [[X[b], X[a]], [X[a], X[b]]] : [[X[a], X[b]], [X[b], X[a]]];
          for (const [dole, nahore] of poradi) {
            const q = navrhPricky(dole, nahore);
            if (!q) continue;
            postavPricku(q); smery.set(klic, n + 1);
            rod.set(kor(X[a].strom), kor(X[b].strom)); propojeni.set(korenP(X[a].strom), korenP(X[b].strom));
            break;
          }
        }
      });
      const skupiny = new Set(hlavniSPatou.map(korenP));
      info.provazano = hlavniSPatou.length - skupiny.size + 1;
      if (!info.pricek) { info.poznamky.push('Jazyky nešlo provázat (jsou od sebe dál než nejdelší výztuha nebo mezi nimi vedou drážky) – použity opěrné stožáry.'); druh = 'svazek'; info.druh = 'svazek'; }
      else if (skupiny.size > 1) {
        const hlavni = [...skupiny].map(s => hlavniSPatou.filter(ci => korenP(ci) === s)).sort((x, y) => y.length - x.length)[0];
        const sami = hlavniSPatou.filter(ci => !hlavni.includes(ci)).map(ci => L.paty.findIndex(pa => pa.cesta === ci) + 1).filter(i => i > 0);
        info.poznamky.push(`Jazyky ${sami.join(', ')} se nepodařilo provázat s ostatními (daleko nebo drážka v cestě) – drží je jen vzpěry od podložky; zvětšete nejdelší výztuhu nebo zvolte svazek se stožáry.`);
      }
    }

    // --- stožáry: hladově – místo, odkud jde šikmým ramenem obsloužit nejvíc zbylých průřezů ---
    const R0S = 3.0, R1S = 2.0;   // poloměr stožáru dole / nahoře (kužel) – tuhost dává spojení s jazyky a nohy, ne průměr
    const stozary = [];
    /** Do jaké výšky je svislý stožár v (Mx, My) volný (nejnižší vzorek tras a čepů v dosahu). */
    const volnaVyska = (Mx, My) => {
      let h = Infinity;
      for (const v of vzorky) if (Math.hypot(v.P[0] - Mx, v.P[1] - My) < v.r + R0S + 2) h = Math.min(h, v.P[2] - v.r - 2);
      for (const s2 of stozary) if (Math.hypot(s2.M[0] - Mx, s2.M[1] - My) < 2 * R0S + 8) return -Infinity;
      // už postavené výztuhy (vzpěry od podložky, ramena a nohy jiných stožárů): stožár jimi nesmí projít ani stát u jejich krčku
      for (const o of postavene) {
        if (Math.hypot(o.Q[0] - Mx, o.Q[1] - My) < R0S + 3) h = Math.min(h, o.Q[2] - 3);
        for (let i = 0; i <= 8; i++) { const X = add(o.C, mul(sub(o.R, o.C), i / 8)); if (Math.hypot(X[0] - Mx, X[1] - My) < R0S + o.r + 1) h = Math.min(h, X[2] - o.r - 1); }
      }
      return h;
    };
    const tez = (() => { let x = 0, y = 0, n = 0, rMax = 0; for (const v of vzorky) { x += v.P[0]; y += v.P[1]; n++; } x /= n; y /= n; for (const v of vzorky) rMax = Math.max(rMax, Math.hypot(v.P[0] - x, v.P[1] - y) + v.r); return { x, y, rMax }; })();
    const mista = [];
    for (let rr = 0; rr <= tez.rMax + 28; rr += 3) { const na = rr ? Math.max(8, Math.round(2 * Math.PI * rr / 4)) : 1; for (let i = 0; i < na; i++) { const a = 2 * Math.PI * i / na; mista.push([tez.x + rr * Math.cos(a), tez.y + rr * Math.sin(a)]); } }
    const ZMIN = zb + 8;   // kořen ramene nejníž (pod ním drží vzpěry od podložky)
    // váha průřezu: nahoře je výkyv největší (páka), dole drží vzpěry od podložky
    const vaha = x => 1 + 2 * (x.z - Hb) / Math.max(1, zTop - Hb);
    const odhad = (Mx, My, zbyva) => {
      const hv = volnaVyska(Mx, My);
      if (hv < ZMIN + 10) return null;
      let n = 0, dl = 0, v = 0;
      for (const x of zbyva) {
        // rychlý odhad bez paprsků: vodorovná vzdálenost a výška kořene
        const dh = Math.hypot(Mx - x.P[0], My - x.P[1]) - x.r - VEN, zr = x.P[2] - dh * tanS;
        if (dh < 2.5 || zr < ZMIN || zr > hv || dh / Math.cos(sklon) > tisk.maxMost) continue;
        n++; dl += dh; v += vaha(x);
      }
      return n ? { Mx, My, n, dl, v, hv } : null;
    };
    const postavStozar = (zbyva, minZisk) => {
      const kand = mista.map(([Mx, My]) => odhad(Mx, My, zbyva)).filter(Boolean).sort((a, b) => b.v - a.v || a.dl - b.dl).slice(0, 12);
      if (!kand.length) return [];
      // nejlepších pár míst ověřit doopravdy (dotyk na povrchu, volná cesta) a vzít to s největší váhou obsloužených
      let vyber = null;
      for (const q of kand) {
        const R = zbyva.map(x => { const r = navrh(q.Mx, q.My, x, ZMIN, true); return r && r.R[2] <= q.hv ? r : null; }), v = R.reduce((s, r, j) => s + (r ? vaha(zbyva[j]) : 0), 0);
        if (v > 0 && (!vyber || v > vyber.v2)) vyber = Object.assign({ v2: v }, q);
        if (vyber && vyber.v2 >= 0.98 * kand[0].v) break;
      }
      if (!vyber || vyber.v2 < minZisk) return [];
      const R = zbyva.map(x => { const r = navrh(vyber.Mx, vyber.My, x, ZMIN, false); return r && r.R[2] <= vyber.hv ? r : null; });
      if (!R.some(Boolean)) return [];
      const st = { M: [vyber.Mx, vyber.My], zHore: 0, ci: [] }, obslouzene = [], pred = postavene.length;
      R.forEach((q, j) => {
        if (!q || !mimoOstatni(q.R, q.C, q.d.Q, q.r)) return;
        postavVyztuhu(q, 'rameno'); info.ramen++;
        st.zHore = Math.max(st.zHore, q.R[2] + 2.5); st.ci.push(q.x.ci); obslouzene.push(zbyva[j]);
      });
      st.ci = [...new Set(st.ci)];
      if (postavene.length === pred) return [];
      // kuželový stožár + tři nohy (≈ 63° od vodorovné) + límce
      casti.push(kuzel([vyber.Mx, vyber.My, zb], R0S, [vyber.Mx, vyber.My, st.zHore], R1S));
      const hN = Math.min(60, 0.4 * (st.zHore - zb)), patky = [];
      for (let j = 0; j < 3; j++) {
        for (let rot = 0; rot < 12; rot++) {   // nohy natočit tak, aby nezasáhly trasy
          const a = 2 * Math.PI * j / 3 + rot * Math.PI / 18, F = [vyber.Mx + Math.cos(a) * hN * 0.5, vyber.My + Math.sin(a) * hN * 0.5, zb], T2 = [vyber.Mx, vyber.My, zb + hN];
          if (!volna(F, T2, 1.8, []) || !mimoOstatni(F, T2, T2, 1.8)) continue;
          casti.push(tyc(T2, F, 1.8)); patky.push(F); postavene.push({ R: F, C: T2, Q: T2, r: 1.8 }); break;
        }
      }
      for (const F of patky) casti.push(k(k(k(CS.circle(4.5, 24)).extrude(tisk.podlozkaTl)).translate([F[0], F[1], zb])));
      casti.push(k(k(k(CS.circle(8, 32)).extrude(tisk.podlozkaTl)).translate([vyber.Mx, vyber.My, zb])));
      st.patky = patky; stozary.push(st); info.stozaru++;
      return obslouzene;
    };
    if (druh === 'svazek' || druh === 'zebro') {
      let zbyva = cile.slice();
      const celkem = cile.reduce((s, x) => s + vaha(x), 0);
      // nejvýš tři stožáry; další se přidá, jen když obslouží aspoň 12 % váhy všech průřezů (víc kostry by vážilo víc než lampa)
      for (let n = 0; n < 3 && zbyva.length; n++) {
        const ob = postavStozar(zbyva, n ? 0.12 * celkem : 0);
        if (!ob.length) break;
        zbyva = zbyva.filter(x => !ob.includes(x));
      }
      for (const x of zbyva) info.chybi.push({ ci: x.ci, z: x.z });
      if (!info.stozaru) info.poznamky.push('Opěrný stožár nebylo kam postavit (jazyky blízko u sebe nebo samé drážky) – zůstala jen společná podložka se vzpěrami.');
    }

    if (!info.stozaru && !info.vzper && !info.pricek) { info.poznamky.push('Kostru nebylo kam připojit – tiskne se bez stabilizace.'); info.druh = 'zadna'; return { pouzita: false, info }; }
    const poly = B => k(new CS([B], 'Positive'));
    const kandidati = [];
    for (const pa of L.paty) for (const q of kruh(pa.rp + tisk.podlozkaPresah, 24)) kandidati.push([pa.P[0] + q[0], pa.P[1] + q[1]]);
    for (const F of body2) for (const q of kruh(3.5, 12)) kandidati.push([F[0] + q[0], F[1] + q[1]]);
    for (const st of stozary) { for (const q of kruh(8, 16)) kandidati.push([st.M[0] + q[0], st.M[1] + q[1]]); for (const F of st.patky) for (const q of kruh(4.5, 12)) kandidati.push([F[0] + q[0], F[1] + q[1]]); }
    let deska = poly(obal(kandidati));
    deska = k(deska.subtract(k(capyCS.offset(0.5, 'Round'))));
    casti.push(k(k(deska.extrude(tisk.podlozkaTl)).translate([0, 0, zb])));

    // nic pod podložku tiskárny (konce noh a vzpěr by vyčuhovaly dolů)
    // a nic do mezery kolem čepů (límce a patky noh stožáru by se jich jinak mohly dotknout)
    const kolemCepu = k(k(k(capyCS.offset(0.5, 'Round')).extrude(Hb - zb + 1)).translate([0, 0, zb - 1]));
    const S = k(k(k(k(M.union(casti)).trimByPlane([0, 0, 1], zb)).subtract(kolemCepu)).asOriginal());
    info.stozary = stozary.map(s => ({ M: s.M, zHore: s.zHore, ci: s.ci }));
    info.urovne = druh === 'podlozka' || druh === 'provazani' ? [] : urovne.map((z, li) => ({ z, prurezu: cile.filter(x => x.li === li).length, spojeno: cile.filter(x => x.li === li && !info.chybi.some(q => q.ci === x.ci && q.z === x.z)).length }));
    info.vzpery = vzpery;
    return { pouzita: true, info, S };
  }

  /** Natočení dílu kolem svislé osy, aby jeho nejdelší rozměr (hlavní osa půdorysu) ležel v ose Y – u tiskárny
      s pojízdnou podložkou (pohyb v Y) je tak svazek proti zrychlení nejtužší. → úhel (rad) */
  function natoceniDoY(poz) {
    let cx = 0, cy = 0, n = poz.length / 3;
    for (let i = 0; i < poz.length; i += 3) { cx += poz[i]; cy += poz[i + 1]; }
    cx /= n; cy /= n;
    let sxx = 0, syy = 0, sxy = 0;
    for (let i = 0; i < poz.length; i += 3) { const x = poz[i] - cx, y = poz[i + 1] - cy; sxx += x * x; syy += y * y; sxy += x * y; }
    const a = 0.5 * Math.atan2(2 * sxy, sxx - syy);   // směr hlavní osy
    return { uhel: Math.PI / 2 - a, cx, cy };
  }

  const API = { stabilizuj, stihlost, potrebuje, pruseciky, natoceniDoY, MEZ_STIHLOSTI };
  if (uzel) module.exports = API; else window.ORL_STAB = API;
})();
