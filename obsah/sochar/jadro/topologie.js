/* ============================================================
   sochar/jadro/topologie.js – dynamická topologie a přesíťování (bez DOM, běží i v node).
   Síť je uzavřená 2-varieta s orientovanými trojúhelníky. Během tahu:
   - mrtvý trojúhelník = (a, a, a) (nekreslí se, paprsek ho mine), mrtvý vrchol = prázdné vt[v]
   - nové trojúhelníky jdou do bvh.navic (BVH je projde lineárně), strom se přestaví, až jich je moc (Tah);
     mrtvé uklidí uklid() bez přečíslování (v klidu), přečíslování kompaktuj() jen v kroku se snímkem celé sítě
   Otevřená síť je povolená: okrajové hrany se nedělí ani neslučují přes okraj (nevzniknou nemanifoldní vrcholy).
   Operace: rozdělení hrany, sloučení hrany (s kontrolou podmínky spojení a převrácení normál),
   překlopení hrany (cílová valence 6).
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH = globalThis.SCH || {};

  /** Trojúhelník s orientovanou hranou a→b: [t, třetí vrchol] nebo null. */
  function hranaTri(s, a, b) {
    const T = s.tri, l = s.vt[a];
    for (let k = 0; k < l.length; k++) {
      const o = l[k] * 3;
      if (T[o] === a && T[o + 1] === b) return [l[k], T[o + 2]];
      if (T[o + 1] === a && T[o + 2] === b) return [l[k], T[o]];
      if (T[o + 2] === a && T[o] === b) return [l[k], T[o + 1]];
    }
    return null;
  }
  function odeber(l, t) { const i = l.indexOf(t); if (i >= 0) { l[i] = l[l.length - 1]; l.pop(); } }
  function nastav(s, t, a, b, c) { const o = t * 3; s.tri[o] = a; s.tri[o + 1] = b; s.tri[o + 2] = c; }
  const delka2 = (P, a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
  function valence(s, v) { return s.vt[v].length; }   // uzavřená varieta: počet trojúhelníků = počet sousedů

  /** Rozdělí hranu a–b v polovině. Vrátí {m, nove:[t3,t4], zmenene:[t1,t2]} nebo null. */
  function rozdel(s, a, b) {
    const h1 = hranaTri(s, a, b), h2 = hranaTri(s, b, a);
    if (!h1 || !h2) return null;
    const [t1, c] = h1, [t2, d] = h2;
    const m = s.pridejV(0, 0, 0), P = s.poz, N = s.nor, B = s.barva, M = s.maska;
    for (let q = 0; q < 3; q++) {
      P[m * 3 + q] = (P[a * 3 + q] + P[b * 3 + q]) / 2; N[m * 3 + q] = N[a * 3 + q] + N[b * 3 + q];
      B[m * 3 + q] = (B[a * 3 + q] + B[b * 3 + q]) >> 1;
    }
    const dn = Math.hypot(N[m * 3], N[m * 3 + 1], N[m * 3 + 2]) || 1; N[m * 3] /= dn; N[m * 3 + 1] /= dn; N[m * 3 + 2] /= dn;
    M[m] = (M[a] + M[b]) / 2;
    nastav(s, t1, a, m, c); const t3 = s.pridejT(m, b, c);
    nastav(s, t2, b, m, d); const t4 = s.pridejT(m, a, d);
    odeber(s.vt[a], t2); odeber(s.vt[b], t1); s.vt[m].push(t1, t2);
    return { m, nove: [t3, t4], zmenene: [t1, t2] };
  }

  /** Normála trojúhelníku (u, v, w) s nahrazením polohy vrcholu x bodem p. */
  function normalaS(P, u, v, w, x, p, out) {
    const A = u === x ? p : [P[u * 3], P[u * 3 + 1], P[u * 3 + 2]], Bv = v === x ? p : [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]], C = w === x ? p : [P[w * 3], P[w * 3 + 1], P[w * 3 + 2]];
    const ux = Bv[0] - A[0], uy = Bv[1] - A[1], uz = Bv[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    out[0] = uy * vz - uz * vy; out[1] = uz * vx - ux * vz; out[2] = ux * vy - uy * vx;
  }

  /** Sloučí hranu a–b do vrcholu a (uprostřed). Vrátí seznam změněných trojúhelníků nebo null (nejde). */
  function sluc(s, a, b, nb1, nb2, cil = null) {
    const h1 = hranaTri(s, a, b), h2 = hranaTri(s, b, a);
    if (!h1 || !h2) return null;
    const [t1, c] = h1, [t2, d] = h2;
    if (c === d || valence(s, c) <= 3 || valence(s, d) <= 3 || valence(s, a) + valence(s, b) - 4 < 3) return null;
    // podmínka spojení: společní sousedé a a b jsou jen c a d
    // (sousede() si bere vlastní razítko → nejdřív načíst oba seznamy, pak teprve značit)
    const na = s.sousede(a, nb1), nbN = s.sousede(b, nb2), raz = s.razitko(), R = s._razitko;
    for (let k = 0; k < na; k++) R[nb1[k]] = raz;
    let spol = 0;
    for (let k = 0; k < nbN; k++) if (R[nb2[k]] === raz) spol++;
    if (spol !== 2) return null;
    // otevřená síť: dva okrajové vrcholy spojené vnitřní hranou by po sloučení slepily dva okraje (nemanifoldní vrchol)
    if (na !== s.vt[a].length && nbN !== s.vt[b].length) return null;
    const P = s.poz, T = s.tri, p = cil || [(P[a * 3] + P[b * 3]) / 2, (P[a * 3 + 1] + P[b * 3 + 1]) / 2, (P[a * 3 + 2] + P[b * 3 + 2]) / 2];
    // žádný okolní trojúhelník se nesmí převrátit ani zdegenerovat
    const n0 = [0, 0, 0], n1 = [0, 0, 0];
    for (const [x, l] of [[a, s.vt[a]], [b, s.vt[b]]]) for (const t of l) {
      if (t === t1 || t === t2) continue;
      const o = t * 3; s.normalaT(t, n0);
      normalaS(P, T[o], T[o + 1], T[o + 2], x, p, n1);
      const d0 = Math.hypot(n0[0], n0[1], n0[2]), d1 = Math.hypot(n1[0], n1[1], n1[2]);
      if (d1 < 1e-12 || (n0[0] * n1[0] + n0[1] * n1[1] + n0[2] * n1[2]) < 0.2 * d0 * d1) return null;
    }
    // provést
    const zmenene = [];
    for (const t of s.vt[b]) {
      if (t === t1 || t === t2) continue;
      const o = t * 3; for (let q = 0; q < 3; q++) if (T[o + q] === b) T[o + q] = a;
      s.vt[a].push(t);
    }
    odeber(s.vt[a], t1); odeber(s.vt[a], t2); odeber(s.vt[c], t1); odeber(s.vt[d], t2);
    nastav(s, t1, a, a, a); nastav(s, t2, a, a, a);
    s.vt[b] = [];
    P[a * 3] = p[0]; P[a * 3 + 1] = p[1]; P[a * 3 + 2] = p[2];
    s.maska[a] = (s.maska[a] + s.maska[b]) / 2;
    for (let q = 0; q < 3; q++) s.barva[a * 3 + q] = (s.barva[a * 3 + q] + s.barva[b * 3 + q]) >> 1;
    s.mrtvychT = (s.mrtvychT || 0) + 2;
    for (const t of s.vt[a]) zmenene.push(t);
    zmenene.push(t1, t2);        // mrtvé – i ty se musí poslat na GPU (jinak se dál kreslí)
    return zmenene;
  }

  /** Překlopí hranu a–b na c–d, když to zlepší valence a nic se nepřevrátí. Vrátí [t1, t2] nebo null. */
  function preklop(s, a, b, vynutit = false) {
    const h1 = hranaTri(s, a, b), h2 = hranaTri(s, b, a);
    if (!h1 || !h2) return null;
    const [t1, c] = h1, [t2, d] = h2;
    if (c === d) return null;
    const va = valence(s, a), vb = valence(s, b), vc = valence(s, c), vd = valence(s, d);
    if (va <= 3 || vb <= 3) return null;
    const pred = Math.abs(va - 6) + Math.abs(vb - 6) + Math.abs(vc - 6) + Math.abs(vd - 6);
    const po = Math.abs(va - 7) + Math.abs(vb - 7) + Math.abs(vc - 5) + Math.abs(vd - 5);
    if (po >= pred && !vynutit) return null;
    if (hranaTri(s, c, d) || hranaTri(s, d, c)) return null;   // hrana c–d už existuje
    const P = s.poz, n0 = [0, 0, 0], n1 = [0, 0, 0], n2 = [0, 0, 0];
    s.normalaT(t1, n0); const m0 = [n0[0], n0[1], n0[2]]; s.normalaT(t2, n0);
    const st = [m0[0] + n0[0], m0[1] + n0[1], m0[2] + n0[2]];
    normalaS(P, a, d, c, -1, null, n1); normalaS(P, d, b, c, -1, null, n2);
    const d1 = Math.hypot(...n1), d2 = Math.hypot(...n2), ds = Math.hypot(...st);
    if (d1 < 1e-12 || d2 < 1e-12) return null;
    if ((n1[0] * st[0] + n1[1] * st[1] + n1[2] * st[2]) < 0.5 * d1 * ds || (n2[0] * st[0] + n2[1] * st[1] + n2[2] * st[2]) < 0.5 * d2 * ds) return null;
    nastav(s, t1, a, d, c); nastav(s, t2, d, b, c);
    odeber(s.vt[a], t2); odeber(s.vt[b], t1); s.vt[c].push(t2); s.vt[d].push(t1);
    return [t1, t2];
  }

  /**
   * Oprava (skoro) degenerovaných trojúhelníků – jehly a „čepice“ vzniklé štětci, které promítají body
   * do roviny (Zploštit, Štípnout na přeložených místech): překlopit nejdelší hranu, jinak sloučit nejkratší.
   * tri = seznam kandidátů (nebo null = celá síť). Vrátí počet oprav.
   */
  function opravDegenerovane(s, tri, nb1, nb2, zmeneneOut) {
    const T = s.tri, P = s.poz, n = [0, 0, 0];
    nb1 = nb1 || new Int32Array(4096); nb2 = nb2 || new Int32Array(4096);
    let oprav = 0;
    const seznam = tri || Array.from({ length: s.nT }, (_, i) => i);
    for (let kolo = 0; kolo < 3; kolo++) {
      let zmena = 0;
      for (const t of seznam) {
        const o = t * 3, v = [T[o], T[o + 1], T[o + 2]];
        if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
        if (s.maska[v[0]] > 0.5 || s.maska[v[1]] > 0.5 || s.maska[v[2]] > 0.5) continue;   // zamaskované se nemění
        const L = [delka2(P, v[0], v[1]), delka2(P, v[1], v[2]), delka2(P, v[2], v[0])], Lmax = Math.max(...L);
        s.normalaT(t, n);
        if (Math.hypot(n[0], n[1], n[2]) > 1e-3 * Lmax) continue;     // plocha v pořádku
        const iMax = L.indexOf(Lmax), iMin = L.indexOf(Math.min(...L));
        let z = preklop(s, v[iMax], v[(iMax + 1) % 3], true);
        if (!z) z = sluc(s, v[iMin], v[(iMin + 1) % 3], nb1, nb2) || sluc(s, v[(iMin + 1) % 3], v[iMin], nb1, nb2);
        if (z) { oprav++; zmena++; if (zmeneneOut) zmeneneOut.push(...z); }
      }
      if (!zmena) break;
    }
    return oprav;
  }

  /** Hrany trojúhelníků u zadaných vrcholů (každá jednou) → pole [u, v, délka²]. */
  function hranyVrcholu(s, vrcholy, n, podminka) {
    const T = s.tri, P = s.poz, vt = s.vt, videne = new Set(), vys = [], nV = s.kapV;
    for (let k = 0; k < n; k++) {
      const l = vt[vrcholy[k]]; if (!l) continue;
      for (const t of l) {
        const o = t * 3;
        for (let q = 0; q < 3; q++) {
          const u = T[o + q], v = T[o + (q + 1) % 3]; if (u === v) continue;
          const key = u < v ? u * nV + v : v * nV + u; if (videne.has(key)) continue; videne.add(key);
          const d2 = delka2(P, u, v); if (podminka(d2)) vys.push([u, v, d2]);
        }
      }
    }
    return vys;
  }

  /**
   * Dynamická topologie v kouli (c, r): dlouhé hrany (> maxL) rozdělí, krátké (< minL) sloučí, překlopí hrany.
   * Nové trojúhelníky zapíše do bvh.navic, změněné vrátí pro refit. limit = max. dělení na jedno volání.
   */
  function upravOblast(s, bvh, c, r, maxL, minL, limit = 4000) {
    // pozor: rozdel() může zvětšit pole sítě (zajistiV) → masku číst vždy znovu z s.maska, ne z uložené proměnné
    const vys = { zmena: false, zmenene: [], deleni: 0, slouceni: 0 };
    const max2 = maxL * maxL, min2 = minL * minL, nb1 = new Int32Array(4096), nb2 = new Int32Array(4096);
    // 1) dělení
    for (let kolo = 0; kolo < 6 && vys.deleni < limit; kolo++) {
      const n = bvh.koule(c, r), vr = bvh.vysl.slice(0, n);
      const hrany = hranyVrcholu(s, vr, n, d2 => d2 > max2).sort((x, y) => y[2] - x[2]);
      if (!hrany.length) break;
      for (const [u, v] of hrany) {
        if (vys.deleni >= limit) break;
        if (s.maska[u] > 0.5 && s.maska[v] > 0.5) continue;        // zamaskované se nemění
        if (delka2(s.poz, u, v) <= max2) continue;
        const z = rozdel(s, u, v); if (!z) continue;
        vys.deleni++; vys.zmena = true;
        for (const t of z.nove) bvh.navic.push(t);
        vys.zmenene.push(...z.zmenene, ...z.nove);
      }
    }
    // 2) slučování (každý vrchol nejvýš jednou za kolo)
    {
      const n = bvh.koule(c, r), vr = bvh.vysl.slice(0, n);
      const hrany = hranyVrcholu(s, vr, n, d2 => d2 < min2).sort((x, y) => x[2] - y[2]);
      const pouzite = new Set();
      for (const [u, v] of hrany) {
        if (pouzite.has(u) || pouzite.has(v) || !s.vt[u].length || !s.vt[v].length) continue;
        if (s.maska[u] > 0.5 || s.maska[v] > 0.5) continue;
        if (delka2(s.poz, u, v) >= min2) continue;
        const z = sluc(s, u, v, nb1, nb2); if (!z) continue;
        vys.slouceni++; vys.zmena = true; pouzite.add(u); pouzite.add(v);
        for (const t of z) { const o = t * 3; for (let q = 0; q < 3; q++) pouzite.add(s.tri[o + q]); vys.zmenene.push(t); }
      }
    }
    // 3) překlápění (zlepší valence → pravidelnější trojúhelníky)
    if (vys.zmena) {
      const n = bvh.koule(c, r), vr = bvh.vysl.slice(0, n);
      for (const [u, v] of hranyVrcholu(s, vr, n, () => true)) {
        if (!s.vt[u].length || !s.vt[v].length || (s.maska[u] > 0.5 && s.maska[v] > 0.5)) continue;
        const z = preklop(s, u, v); if (z) vys.zmenene.push(...z);
      }
    }
    return vys;
  }

  /** Odstraní mrtvé trojúhelníky a vrcholy, přečísluje (ve stejném objektu sítě), sestaví sousednosti. */
  function kompaktuj(s, kandidati = null) {
    opravDegenerovane(s, kandidati);
    const T = s.tri, vt = s.vt, nV = s.nV, mapa = new Int32Array(nV).fill(-1);
    let m = 0;
    for (let i = 0; i < nV; i++) if (vt[i] && vt[i].length) mapa[i] = m++;
    for (let i = 0; i < nV; i++) {
      const j = mapa[i]; if (j < 0 || j === i) continue;
      for (let q = 0; q < 3; q++) { s.poz[j * 3 + q] = s.poz[i * 3 + q]; s.nor[j * 3 + q] = s.nor[i * 3 + q]; s.barva[j * 3 + q] = s.barva[i * 3 + q]; }
      s.maska[j] = s.maska[i];
    }
    let nt = 0;
    for (let t = 0; t < s.nT; t++) {
      const o = t * 3, a = T[o], b = T[o + 1], c = T[o + 2];
      if (a === b || b === c || a === c) continue;
      T[nt * 3] = mapa[a]; T[nt * 3 + 1] = mapa[b]; T[nt * 3 + 2] = mapa[c]; nt++;
    }
    const zmena = m !== nV || nt !== s.nT;
    s.nV = m; s.nT = nt; s.mrtvychT = 0;
    s.sousednosti();
    return zmena;
  }

  /**
   * Přesíťování celé sochy na délku hrany L (izotropní: dělení > 4/3 L, slučování < 4/5 L, překlápění,
   * tangenciální vyrovnání s průmětem zpět na původní povrch). Vrátí novou síť.
   */
  function zjemniVse(sit, L, kol = 4, prubeh) {
    const s = sit.kopie(), puvodni = sit.kopie(), bvhP = new SCH.Bvh(puvodni);
    const max2 = (4 / 3 * L) ** 2, min2 = (4 / 5 * L) ** 2, nb1 = new Int32Array(4096), nb2 = new Int32Array(4096), nb = new Int32Array(4096);
    const vse = () => { const v = new Int32Array(s.nV); for (let i = 0; i < s.nV; i++) v[i] = i; return v; };
    for (let kolo = 0; kolo < kol; kolo++) {
      // dělení (opakovat, dokud jsou dlouhé hrany)
      for (let k = 0; k < 8; k++) {
        const hr = hranyVrcholu(s, vse(), s.nV, d2 => d2 > max2).sort((x, y) => y[2] - x[2]);
        if (!hr.length) break;
        for (const [u, v] of hr) if (delka2(s.poz, u, v) > max2) rozdel(s, u, v);
      }
      // slučování
      const pouzite = new Set();
      for (const [u, v] of hranyVrcholu(s, vse(), s.nV, d2 => d2 < min2).sort((x, y) => x[2] - y[2])) {
        if (pouzite.has(u) || pouzite.has(v) || !s.vt[u].length || !s.vt[v].length || delka2(s.poz, u, v) >= min2) continue;
        if (sluc(s, u, v, nb1, nb2)) { pouzite.add(u); pouzite.add(v); }
      }
      kompaktuj(s);
      for (const [u, v] of hranyVrcholu(s, vse(), s.nV, () => true)) preklop(s, u, v);
      s.normaly();
      // tangenciální vyrovnání + průmět na původní povrch
      const P = s.poz, N = s.nor, nova = new Float32Array(s.nV * 3);
      for (let i = 0; i < s.nV; i++) {
        const c = s.sousede(i, nb); let x = 0, y = 0, z = 0;
        for (let q = 0; q < c; q++) { const o = nb[q] * 3; x += P[o]; y += P[o + 1]; z += P[o + 2]; }
        const o = i * 3; x = x / c - P[o]; y = y / c - P[o + 1]; z = z / c - P[o + 2];
        const dn = x * N[o] + y * N[o + 1] + z * N[o + 2];
        nova[o] = P[o] + (x - dn * N[o]) * 0.5; nova[o + 1] = P[o + 1] + (y - dn * N[o + 1]) * 0.5; nova[o + 2] = P[o + 2] + (z - dn * N[o + 2]) * 0.5;
      }
      for (let i = 0; i < s.nV; i++) {
        const q = bvhP.nejblizsi([nova[i * 3], nova[i * 3 + 1], nova[i * 3 + 2]], L * 3);
        const p = q ? q.bod : [nova[i * 3], nova[i * 3 + 1], nova[i * 3 + 2]];
        P[i * 3] = p[0]; P[i * 3 + 1] = p[1]; P[i * 3 + 2] = p[2];
      }
      s.normaly();
      if (prubeh) prubeh((kolo + 1) / kol);
    }
    return s;
  }

  /**
   * Úklid po dynamické topologii BEZ přečíslování vrcholů: pryč jen mrtvé trojúhelníky, nové BVH.
   * Čísla vrcholů zůstanou → záznamy historie (posuny vrcholů) platí dál. Smí se kdykoli.
   */
  function uklid(s, bvh) {
    const T = s.tri; let nt = 0;
    for (let t = 0; t < s.nT; t++) {
      const o = t * 3; if (T[o] === T[o + 1]) continue;
      if (nt !== t) { T[nt * 3] = T[o]; T[nt * 3 + 1] = T[o + 1]; T[nt * 3 + 2] = T[o + 2]; }
      nt++;
    }
    const zmena = nt !== s.nT || !!(bvh && bvh.navic.length);
    if (!zmena) return false;
    s.nT = nt; s.mrtvychT = 0; s.sousednosti();
    if (bvh) bvh.postav();
    return true;
  }
  /** Podíl mrtvých vrcholů (bez trojúhelníků). */
  function mrtveVrcholy(s) { let n = 0; for (let i = 0; i < s.nV; i++) if (!s.vt[i].length) n++; return s.nV ? n / s.nV : 0; }

  SCH.topologie = { uklid, mrtveVrcholy, hranaTri, rozdel, sluc, preklop, opravDegenerovane, upravOblast, kompaktuj, zjemniVse };
})();
