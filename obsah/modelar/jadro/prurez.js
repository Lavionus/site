/* Modelář 3D – průřez trojúhelníkové sítě rovinou (bez DOM, jde v node i ve workeru).
   Síť {poz, idx} ve světových souřadnicích, rovina {puvod: [x,y,z], osy: [u, v, n]} (nebo zkráceně
   {bod, normala}). Výsledek jsou uzavřené obrysy s otvory v souřadnicích roviny (u, v) v mm:
   bod = puvod + u·osy[0] + v·osy[1]. Z průřezu jde udělat skica (M.skicaZPrurezu), SVG a DXF pro laser.

   Postup:
   1) Každý vrchol dostane stranu roviny. Vrchol přesně v rovině (do tolerance) patří na KLADNOU stranu
      (symbolická perturbace: řez je stejný, jako kdyby rovina ležela o nekonečně málo níž proti normále).
      Strana je vlastnost vrcholu, takže se na ní shodnou všechny trojúhelníky kolem něj a smyčky se vždy
      uzavřou – i když rovina prochází vrcholy, hranami nebo leží v ploše tělesa. Trojúhelníky ležící
      celé v rovině mají všechny vrcholy na jedné straně a obrys netvoří. Důsledek: rovina v horní ploše
      kvádru (normála roviny ven z tělesa) dá plný obrys, rovina ve spodní ploše nic; dotyk vrcholem
      nebo hranou nedá nic (smyčka nulové plochy se zahodí). Opačné pravidlo: volby.vRovine = -1.
   2) Trojúhelník s vrcholy na obou stranách dá jednu úsečku mezi dvěma hranami sítě. Průsečík na hraně
      je sdílený oběma trojúhelníky u hrany – klíčem bodu je dvojice indexů vrcholů hrany, ne souřadnice
      (přesné a rychlé). Úsečky se poskládají do smyček procházkou po grafu bodů.
   3) Zbylé otevřené řetězce (nesvařená polévka z STL, síť s dírou) se zkusí spojit podle polohy konců
      (tolerance); co nejde uzavřít, se spočítá do `otevrene` a do obrysů se nedostane.
   4) Smyčky se vyčistí (zdvojené a kolineární body), zanoří a zorientují: vnější proti směru hodin,
      otvory po směru. Zanoření jde podle parity (sudá hloubka = obrys, lichá = otvor). U sítě s důsledně
      orientovanými stěnami (i celé naruby) se navíc ví, která smyčka do materiálu vstupuje a která z něj
      vystupuje – smyčka ležící celá uvnitř materiálu jiného tělesa (dvě tělesa přes sebe, kopie na
      stejném místě, čep zapuštěný v desce) se pak vypustí, místo aby z ní parita udělala otvor.
   Omezení: obrysy těles, která se překrývají jen zčásti (smyčky se kříží), se nesjednocují – takovou
   síť je třeba nejdřív sjednotit booleanem. Zanoření je kvadratické v počtu smyček (20 tisíc smyček
   ≈ 0,5 s). */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';

  const TOL = 1e-6;                 // výchozí tolerance (relativně k rozměru sítě)
  const PI = Math.PI;

  const norm3 = v => {
    if (!v || !(v.length >= 3)) return null;
    const d = Math.hypot(v[0], v[1], v[2]);
    return d > 0 && isFinite(d) ? [v[0] / d, v[1] / d, v[2] / d] : null;
  };
  const cisty = x => Math.abs(x) < 1e-12 ? 0 : x;

  /** Rovina řezu v plném tvaru {puvod, osy: [u, v, n]} (jednotkové vektory). Přijme i zkrácený zápis
      {bod: [x,y,z], normala: [nx,ny,nz]} – osa u je pak průmět světové X (nebo Y, když normála míří
      podél X), v = n × u; stejně jako M.rovinaZBodu. */
  M.rovinaPrurezu = function (rovina) {
    if (!rovina) throw new Error('chybí rovina řezu');
    const puvod = Array.from(rovina.puvod || rovina.bod || [0, 0, 0]).slice(0, 3).map(Number);
    if (puvod.length < 3 || !puvod.every(isFinite)) throw new Error('rovina řezu nemá platný bod');
    if (Array.isArray(rovina.osy) && rovina.osy.length === 3) {
      const osy = rovina.osy.map(norm3);
      if (!osy.every(Boolean)) throw new Error('rovina řezu má nulovou osu');
      return { puvod, osy };
    }
    const n = norm3(rovina.normala);
    if (!n) throw new Error('rovina řezu nemá normálu');
    let u = [1 - n[0] * n[0], -n[0] * n[1], -n[0] * n[2]];
    if (u[0] * u[0] + u[1] * u[1] + u[2] * u[2] < 1e-6) u = [-n[1] * n[0], 1 - n[1] * n[1], -n[1] * n[2]];
    u = norm3(u);
    const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    return { puvod, osy: [u.map(cisty), v.map(cisty), n.map(cisty)] };
  };

  // ------------------------------------------------------------ skládání úseček do smyček
  /** Rozloží neorientovaný graf (uzly 0 … nU − 1, hrana h spojuje hA[h] a hB[h]) na uzavřené smyčky
      a otevřené řetězce. Cesta = pole kódů h·2 + (1 = hrana projitá od B k A). Nejdřív se vyjde
      z uzlů lichého stupně (konce otevřených řetězců), zbytek jsou samé smyčky. Když cesta přijde
      do uzlu, kterým už prošla, odštípne se smyčka – i v uzlu se čtyřmi hranami tak vyjdou jednoduché smyčky. */
  function rozlozGraf(nU, hA, hB) {
    const nH = hA.length;
    const zac = new Int32Array(nU + 1);
    for (let h = 0; h < nH; h++) { zac[hA[h] + 1]++; zac[hB[h] + 1]++; }
    for (let u = 0; u < nU; u++) zac[u + 1] += zac[u];
    const sez = new Int32Array(nH * 2), pln = zac.slice(0, nU);
    for (let h = 0; h < nH; h++) { sez[pln[hA[h]]++] = h; sez[pln[hB[h]]++] = h; }
    const pouzita = new Uint8Array(nH), ukaz = zac.slice(0, nU), naCeste = new Int32Array(nU).fill(-1);
    const smycky = [], otevrene = [];

    function jdi(start) {
      const uzly = [start], kody = [];
      naCeste[start] = 0;
      let u = start, smer = -1;                    // směr poslední hrany (0 od A k B, 1 zpět, −1 zatím žádná)
      for (;;) {
        // nepoužitá hrana v uzlu; v uzlu s více hranami má přednost ta, která drží směr (orientace smyčky zůstane čitelná)
        while (ukaz[u] < zac[u + 1] && pouzita[sez[ukaz[u]]]) ukaz[u]++;
        let h = -1;
        for (let q = ukaz[u]; q < zac[u + 1]; q++) {
          const x = sez[q];
          if (pouzita[x]) continue;
          if (h < 0) h = x;
          if (smer < 0 || (hA[x] === u ? 0 : 1) === smer) { h = x; break; }
        }
        if (h < 0) break;
        pouzita[h] = 1;
        const zpet = hA[h] !== u ? 1 : 0, v = zpet ? hA[h] : hB[h];
        smer = zpet;
        kody.push(h * 2 + zpet);
        const k = naCeste[v];
        if (k >= 0) {
          // uzel už na cestě je: část od něj je uzavřená smyčka
          smycky.push(kody.slice(k));
          for (let i = k + 1; i < uzly.length; i++) naCeste[uzly[i]] = -1;
          uzly.length = k + 1; kody.length = k;
        } else { naCeste[v] = uzly.length; uzly.push(v); }
        u = v;
      }
      if (kody.length) otevrene.push(kody);
      for (const x of uzly) naCeste[x] = -1;
    }

    // liché uzly: stupeň se počítá z dosud nepoužitých hran (konec jedné cesty už lichý není)
    for (let u = 0; u < nU; u++) {
      if (((zac[u + 1] - zac[u]) & 1) === 0) continue;
      let volnych = 0;
      for (let q = ukaz[u]; q < zac[u + 1]; q++) if (!pouzita[sez[q]]) volnych++;
      if (volnych & 1) jdi(u);
    }
    for (let h = 0; h < nH; h++) if (!pouzita[h]) jdi(hA[h]);
    return { smycky, otevrene };
  }
  /** Směr cesty vůči hranám: 1 = všechny po směru, −1 = všechny proti, 0 = smíšeně. */
  function smerKodu(kody) {
    let zpet = 0;
    for (const k of kody) zpet += k & 1;
    return zpet === 0 ? 1 : zpet === kody.length ? -1 : 0;
  }

  /** Spojí otevřené řetězce {ids: indexy bodů, smer} podle polohy konců: konce blíž než eps jsou jeden uzel.
      Vrací {smycky: [{ids, smer}], otevrenych}. Řetězce nulové délky se zahodí. */
  function spojPodlePolohy(retezce, PU, PV, eps) {
    const e = Math.max(eps, 1e-12), e2 = e * e;
    const bunky = new Map(), uzlyU = [], uzlyV = [];
    const uzel = p => {
      const x = PU[p], y = PV[p], ix = Math.floor(x / e), iy = Math.floor(y / e);
      for (let a = ix - 1; a <= ix + 1; a++) for (let b = iy - 1; b <= iy + 1; b++) {
        const s = bunky.get(a + ',' + b);
        if (s) for (const j of s) { const dx = uzlyU[j] - x, dy = uzlyV[j] - y; if (dx * dx + dy * dy <= e2) return j; }
      }
      const j = uzlyU.length;
      uzlyU.push(x); uzlyV.push(y);
      const k = ix + ',' + iy, s = bunky.get(k);
      if (s) s.push(j); else bunky.set(k, [j]);
      return j;
    };
    const zive = [], hA = [], hB = [];
    for (const ret of retezce) {
      const r = ret.ids;
      let delka = 0;
      for (let i = 1; i < r.length && delka <= e; i++) delka += Math.hypot(PU[r[i]] - PU[r[i - 1]], PV[r[i]] - PV[r[i - 1]]);
      if (delka <= e) continue;
      zive.push(ret); hA.push(uzel(r[0])); hB.push(uzel(r[r.length - 1]));
    }
    const g = rozlozGraf(uzlyU.length, hA, hB);
    const smycky = g.smycky.map(kody => {
      const ids = [];
      let smer = null;
      for (const k of kody) {
        const r = zive[k >> 1].ids, s = zive[k >> 1].smer * ((k & 1) ? -1 : 1);
        smer = smer === null || smer === s ? s : 0;
        if (k & 1) for (let i = r.length - 1; i >= 0; i--) ids.push(r[i]);
        else for (let i = 0; i < r.length; i++) ids.push(r[i]);
      }
      return { ids, smer: smer || 0 };
    });
    return { smycky, otevrenych: g.otevrene.length };
  }

  // ------------------------------------------------------------ čištění a zanoření smyček
  /** Vypustí po sobě jdoucí body bližší než eps (i přes konec smyčky). */
  function bezZdvojenych(b, eps) {
    const e2 = eps * eps, out = [];
    for (const p of b) {
      const q = out[out.length - 1];
      if (q && (p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]) <= e2) continue;
      out.push(p);
    }
    while (out.length > 1) {
      const p = out[0], q = out[out.length - 1];
      if ((p[0] - q[0]) * (p[0] - q[0]) + (p[1] - q[1]) * (p[1] - q[1]) > e2) break;
      out.pop();
    }
    return out;
  }

  /** Vypustí kolineární body uzavřené smyčky: bod zmizí, jen když leží (se všemi vypuštěnými sousedy)
      do eps od spojnice ponechaných bodů. Oblouky zůstanou, rohy také. Lineární čas (zužující se
      rozsah směrů z kotvy: každý mezilehlý bod povolí směry v ±asin(eps/d) kolem sebe). */
  function bezKolinearnich(b, eps) {
    const n = b.length;
    if (n < 4) return b;
    const beh = start => {
      const nech = [0];
      let oa = 0;
      while (oa < n) {
        const a = b[(start + oa) % n];
        let lo = -Infinity, hi = Infinity, rx = 0, ry = 0, dMin = 0, posl = oa + 1;
        for (let j = oa + 1; j <= n; j++) {
          const p = b[(start + j) % n], dx = p[0] - a[0], dy = p[1] - a[1], d = Math.hypot(dx, dy);
          let fi = 0;
          if (j === oa + 1) {
            if (!(d > 0)) { posl = j; break; }
            rx = dx / d; ry = dy / d;
          } else {
            const sk = dx * rx + dy * ry;
            if (sk <= 0 || d <= dMin) break;                     // vrací se zpět: roh
            fi = Math.atan2(rx * dy - ry * dx, sk);
            if (fi < lo || fi > hi) break;                       // některý mezilehlý bod by byl dál než eps
          }
          const w = d > eps ? Math.asin(eps / d) : PI;
          if (fi - w > lo) lo = fi - w;
          if (fi + w < hi) hi = fi + w;
          dMin = d; posl = j;
        }
        if (posl < n) nech.push(posl);
        oa = posl;
      }
      return nech;
    };
    // první běh najde zlom (roh); druhý začne v něm, ať bod uprostřed rovné hrany na začátku nezůstane
    const prvni = beh(0);
    if (prvni.length < 2) return [b[0]];
    const start = prvni[1];
    return beh(start).map(o => b[(start + o) % n]);
  }

  const plochaSmycky = b => {
    let s = 0;
    for (let i = 0, n = b.length; i < n; i++) { const p = b[i], q = b[i + 1 < n ? i + 1 : 0]; s += p[0] * q[1] - q[0] * p[1]; }
    return s / 2;
  };
  const delkaSmycky = b => {
    let s = 0;
    for (let i = 0, n = b.length; i < n; i++) { const p = b[i], q = b[i + 1 < n ? i + 1 : 0]; s += Math.hypot(q[0] - p[0], q[1] - p[1]); }
    return s;
  };
  /** Leží bod uvnitř mnohoúhelníku? (sudá/lichá, polootevřené pravidlo) */
  function bodVeSmycce(x, y, b) {
    let uvnitr = false;
    for (let i = 0, n = b.length, j = n - 1; i < n; j = i++) {
      const p = b[i], q = b[j];
      if ((p[1] > y) !== (q[1] > y) && x < (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]) + p[0]) uvnitr = !uvnitr;
    }
    return uvnitr;
  }

  /** Bod ležící jistě uvnitř smyčky (ne na jejím okraji): střed nejširšího úseku, který ze smyčky
      vytne vodorovná přímka. Podle něj se pozná zanoření i u smyček, které se dotýkají. */
  function bodUvnitr(b, v0, v1) {
    const n = b.length;
    let nej = -1, bx = b[0][0], by = b[0][1];
    for (const k of [0.5, 0.31, 0.69]) {
      const y = v0 + (v1 - v0) * k, xs = [];
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const p = b[i], q = b[j];
        if ((p[1] > y) !== (q[1] > y)) xs.push(p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]));
      }
      xs.sort((a, c) => a - c);
      for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > nej) { nej = xs[i + 1] - xs[i]; bx = (xs[i] + xs[i + 1]) / 2; by = y; }
    }
    return [bx, by];
  }

  const PRAZDNY = (rovina, otevrene) => ({ obrysy: [], plocha: 0, obvod: 0, obalka: { min: [0, 0], max: [0, 0] }, otevrene, bodu: 0, rovina });

  /** Průřez sítě rovinou.
      sit = {poz, idx} (typovaná i obyčejná pole; bez idx = polévka po trojicích vrcholů),
      rovina = {puvod, osy: [u, v, n]} nebo {bod, normala},
      volby: tol (1e-6, relativně k rozměru sítě: vrchol v rovině, slučování bodů, kolinearita),
             zjednodusit (true = vypustit kolineární body; oblouky zůstanou),
             vRovine (1 = vrchol přesně v rovině patří na kladnou stranu, −1 = na zápornou),
             parita (true = zanořit čistě podle parity, i když je síť důsledně orientovaná – smyčka
             uvnitř materiálu jiného tělesa je pak otvor, ne vypuštěná).
      Vrací { obrysy: [{ vnejsi: [[u,v],…], otvory: [[[u,v],…],…], plocha, uroven, rodic, rodicOtvor }],
              plocha, obvod, obalka: {min: [u,v], max: [u,v]}, otevrene, bodu, rovina }.
      Vnější obrysy proti směru hodin, otvory po směru (při pohledu proti normále, osa u doprava, v nahoru).
      uroven = 0 pro obrys ležící volně, 1 pro těleso v dutině (obrys uvnitř otvoru obrysu `rodic`,
      v jeho otvoru číslo `rodicOtvor`) atd.; plocha obrysu = vnější − otvory; obvod = délka všech smyček. */
  M.prurezSite = function (sit, rovina, volby = {}) {
    const R = M.rovinaPrurezu(rovina);
    const U = R.osy[0], V = R.osy[1], N = R.osy[2], P0 = R.puvod;
    const tol = volby.tol >= 0 ? +volby.tol : TOL;
    const poz = sit.poz, idx = sit.idx && sit.idx.length ? sit.idx : null;
    const nV = Math.floor(poz.length / 3), nT = Math.floor((idx ? idx.length : nV) / 3);
    if (!nV || !nT) return PRAZDNY(R, 0);

    // rozměr sítě: úhlopříčka obálky, ale aspoň největší souřadnice (šum float32 roste s polohou, ne s velikostí)
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let i = 0, k = 0; i < nV; i++, k += 3) {
      const x = poz[k], y = poz[k + 1], z = poz[k + 2];
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    const rozmer = Math.max(Math.hypot(x1 - x0, y1 - y0, z1 - z0), Math.abs(x0), Math.abs(x1), Math.abs(y0), Math.abs(y1), Math.abs(z0), Math.abs(z1));
    if (!isFinite(rozmer)) throw new Error('síť má neplatné souřadnice');
    const eps = tol * rozmer;

    // strana každého vrcholu (1 = kladná); vrchol do eps od roviny je „v rovině“
    const nx = N[0], ny = N[1], nz = N[2], d0 = nx * P0[0] + ny * P0[1] + nz * P0[2];
    const kladnaVRovine = volby.vRovine !== -1;
    const S = new Uint8Array(nV);
    let kladnych = 0;
    for (let i = 0, k = 0; i < nV; i++, k += 3) {
      const d = nx * poz[k] + ny * poz[k + 1] + nz * poz[k + 2] - d0;
      if (d > eps || (kladnaVRovine && d >= -eps)) { S[i] = 1; kladnych++; }
    }
    if (kladnych === 0 || kladnych === nV) return PRAZDNY(R, 0);

    // průsečíky na hranách (klíč = dvojice indexů vrcholů) a úsečky mezi nimi
    const mapa = new Map(), PU = [], PV = [], sA = [], sB = [];
    const vzdal = i => { const d = nx * poz[i * 3] + ny * poz[i * 3 + 1] + nz * poz[i * 3 + 2] - d0; return d <= eps && d >= -eps ? 0 : d; };
    const bod = (a, b) => {
      if (a > b) { const x = a; a = b; b = x; }          // vždy od nižšího indexu: oba trojúhelníky u hrany počítají totéž
      const klic = a * nV + b;
      let j = mapa.get(klic);
      if (j !== undefined) return j;
      const da = vzdal(a), db = vzdal(b), t = da / (da - db);
      const ax = poz[a * 3] - P0[0], ay = poz[a * 3 + 1] - P0[1], az = poz[a * 3 + 2] - P0[2];
      const bx = poz[b * 3] - P0[0], by = poz[b * 3 + 1] - P0[1], bz = poz[b * 3 + 2] - P0[2];
      const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
      j = PU.length;
      PU.push(x * U[0] + y * U[1] + z * U[2]); PV.push(x * V[0] + y * V[1] + z * V[2]);
      mapa.set(klic, j);
      return j;
    };
    for (let t = 0, k = 0; t < nT; t++, k += 3) {
      const a = idx ? idx[k] : k, b = idx ? idx[k + 1] : k + 1, c = idx ? idx[k + 2] : k + 2;
      const sa = S[a], sb = S[b], sc = S[c];
      if (sa === sb && sb === sc) continue;
      if (sa === undefined || sb === undefined || sc === undefined) continue;      // index mimo síť
      // právě dvě hrany mají konce na opačných stranách; x = vrchol, který je na své straně sám, p leží na hraně
      // z něj, q na hraně do něj. Úsečka míří p → q, je-li x na kladné straně (jinak obráceně): u sítě
      // orientované ven tak obrys materiálu obíhá proti směru hodin a otvor po směru.
      let p, q, kladny;
      if (sa !== sb && sa !== sc) { p = bod(a, b); q = bod(c, a); kladny = sa; }
      else if (sa !== sb) { p = bod(b, c); q = bod(a, b); kladny = sb; }
      else { p = bod(c, a); q = bod(b, c); kladny = sc; }
      if (p === q) continue;
      if (kladny) { sA.push(p); sB.push(q); } else { sA.push(q); sB.push(p); }
    }
    if (!sA.length) return PRAZDNY(R, 0);

    // smyčky podle sdílených hran, zbytek podle polohy konců
    const g = rozlozGraf(PU.length, sA, sB);
    const zacatek = k => (k & 1) ? sB[k >> 1] : sA[k >> 1], konec = k => (k & 1) ? sA[k >> 1] : sB[k >> 1];
    const smyckyBodu = g.smycky.map(kody => ({ ids: kody.map(zacatek), smer: smerKodu(kody) }));
    let otevrene = 0;
    if (g.otevrene.length) {
      const r = spojPodlePolohy(g.otevrene.map(kody => { const ids = kody.map(zacatek); ids.push(konec(kody[kody.length - 1])); return { ids, smer: smerKodu(kody) }; }), PU, PV, eps);
      for (const s of r.smycky) smyckyBodu.push(s);
      otevrene = r.otevrenych;
    }

    // vyčištění: zdvojené a kolineární body, smyčky bez plochy pryč
    const zjednodusit = volby.zjednodusit !== false;
    const L = [];
    let orientovana = true;                       // všechny smyčky mají čitelný směr (síť je důsledně orientovaná)
    for (const s of smyckyBodu) {
      let b = bezZdvojenych(s.ids.map(i => [PU[i], PV[i]]), eps);
      if (b.length >= 3 && zjednodusit) b = bezKolinearnich(b, eps);
      if (b.length < 3) continue;
      const pl = plochaSmycky(b), del = delkaSmycky(b);
      if (!(Math.abs(pl) > eps * del / 2)) continue;
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const p of b) { if (p[0] < u0) u0 = p[0]; if (p[0] > u1) u1 = p[0]; if (p[1] < v0) v0 = p[1]; if (p[1] > v1) v1 = p[1]; }
      // smysl smyčky podle orientace stěn: 1 = obíhá materiál proti směru hodin, −1 = po směru, 0 = nejde určit
      if (!s.smer) orientovana = false;
      L.push({ b, pl, abs: Math.abs(pl), del, u0, u1, v0, v1, smysl: s.smer * (pl > 0 ? 1 : -1), vne: 0, rodic: -1, hloubka: 0, typ: 0, uvnitr: null, obrys: -1, otvor: -1 });
    }
    if (!L.length) return PRAZDNY(R, otevrene);

    // zanoření: rodič = nejmenší smyčka, ve které leží vnitřní bod téhle
    L.sort((a, b) => b.abs - a.abs);
    for (let i = 1; i < L.length; i++) {
      const a = L[i];
      for (let j = i - 1; j >= 0; j--) {
        const b = L[j];
        if (a.u0 < b.u0 - eps || a.u1 > b.u1 + eps || a.v0 < b.v0 - eps || a.v1 > b.v1 + eps) continue;
        if (!a.uvnitr) a.uvnitr = bodUvnitr(a.b, a.v0, a.v1);
        if (bodVeSmycce(a.uvnitr[0], a.uvnitr[1], b.b)) { a.rodic = j; a.hloubka = b.hloubka + 1; break; }
      }
    }

    // typ smyčky: 1 = obrys, −1 = otvor, 0 = vypustit. Počet obalů materiálu vně smyčky (vne) a uvnitř (vne + smysl):
    // z nuly do nenuly = obrys, z nenuly do nuly = otvor, jinak smyčka leží celá v materiálu jiného tělesa.
    // Bez čitelné orientace se smysl střídá s hloubkou (parita) a nevypouští se nic.
    const parita = !orientovana || !!volby.parita;
    const obrysy = [];
    let plocha = 0, obvod = 0, bodu = 0;
    const min = [Infinity, Infinity], max = [-Infinity, -Infinity];
    for (const s of L) {
      const r0 = s.rodic >= 0 ? L[s.rodic] : null;
      if (parita) s.smysl = s.hloubka % 2 === 0 ? 1 : -1;
      s.vne = r0 ? r0.vne + r0.smysl : 0;
      // nejbližší ponechaný předek
      let r = r0;
      while (r && !r.typ) r = r.rodic >= 0 ? L[r.rodic] : null;
      s.typ = s.vne === 0 ? 1 : s.vne + s.smysl === 0 ? -1 : 0;
      if (s.typ === -1 && !(r && r.typ === 1)) s.typ = 1;          // otvor bez obrysu kolem (křížící se smyčky): raději obrys
      if (!s.typ) continue;
      obvod += s.del; bodu += s.b.length;
      if (s.typ === 1) {
        if (s.pl < 0) s.b.reverse();
        const vOtvoru = r && r.typ === -1;
        s.obrys = obrysy.length;
        obrysy.push({ vnejsi: s.b, otvory: [], plocha: s.abs, uroven: vOtvoru ? obrysy[r.obrys].uroven + 1 : 0, rodic: vOtvoru ? r.obrys : -1, rodicOtvor: vOtvoru ? r.otvor : -1 });
        if (s.u0 < min[0]) min[0] = s.u0; if (s.u1 > max[0]) max[0] = s.u1;
        if (s.v0 < min[1]) min[1] = s.v0; if (s.v1 > max[1]) max[1] = s.v1;
        plocha += s.abs;
      } else {
        if (s.pl > 0) s.b.reverse();
        const o = obrysy[r.obrys];
        s.obrys = r.obrys; s.otvor = o.otvory.length;
        o.otvory.push(s.b);
        o.plocha -= s.abs;
        plocha -= s.abs;
      }
    }
    return { obrysy, plocha, obvod, obalka: { min, max }, otevrene, bodu, rovina: R };
  };

  // ------------------------------------------------------------ skica z průřezu
  /** Průřez → parametry skici a umístění uzlu: { param, prepis } pro M.novaSkica(param, prepis, dok).
      Skica leží ve světě přesně v rovině řezu (počátek skici = puvod roviny, osy skici = u, v)
      a vytahuje se od roviny ve směru normály o volby.vyska (výchozí 2 mm).
      Vnější obrysy jsou plné tvary 'polygony', otvory tvary s otvor: true. Otvor, ve kterém leží další
      těleso (ostrov), je místo toho vnitřní konturou svého obrysu (po směru hodin, pravidlo NonZero) –
      samostatný otvor by se odečetl i od ostrova.
      rovina smí chybět (vezme se prurez.rovina). Potřebuje jadro/skica.js, model.js a transformace.js. */
  M.skicaZPrurezu = function (prurez, rovina, volby = {}) {
    if (!prurez || !prurez.obrysy || !prurez.obrysy.length) throw new Error('průřez je prázdný – rovina těleso neprotíná');
    const R = M.rovinaPrurezu(rovina || prurez.rovina);
    const [U, V, N] = R.osy;
    const vyska = volby.vyska > 0 ? +volby.vyska : 2;
    const z = x => { const r = Math.round(x * 1e6) / 1e6; return r === 0 ? 0 : r; };
    const kontura = b => b.map(p => [z(p[0]), z(p[1])]);
    // otvory s ostrovem uvnitř
    const sOstrovem = new Set();
    for (const o of prurez.obrysy) if (o.rodic >= 0 && o.rodicOtvor >= 0) sOstrovem.add(o.rodic + ':' + o.rodicOtvor);
    const tvary = [];
    prurez.obrysy.forEach((o, i) => {
      const kontury = [kontura(o.vnejsi)], zvlast = [];
      o.otvory.forEach((h, j) => { if (sOstrovem.has(i + ':' + j)) kontury.push(kontura(h)); else zvlast.push(h); });
      tvary.push({ typ: 'polygony', x: 0, y: 0, meritko: 1, kontury, otvor: false });
      for (const h of zvlast) tvary.push({ typ: 'polygony', x: 0, y: 0, meritko: 1, kontury: [kontura(h)], otvor: true });
    });
    const param = M.normalizujParamSkici({ tvary, rezim: 'vytazeni', vyska });
    // uzel: svět = poloha + B·(bod skici − stred), B = [u v n] → poloha = puvod + B·stred
    const st = M.rozmeryTelesaSkici(param).stred;
    const poloha = [0, 1, 2].map(k => { const x = Math.round((R.puvod[k] + st[0] * U[k] + st[1] * V[k] + st[2] * N[k]) * 1e9) / 1e9; return x === 0 ? 0 : x; });
    // levotočivé osy (u × v = −n): natočení podle u, v a zrcadlo v ose Z skici
    const w = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]];
    const leva = w[0] * N[0] + w[1] * N[1] + w[2] * N[2] < 0;
    const prepis = { poloha, rotace: M.rotaceZQuat(M.quatRoviny({ puvod: R.puvod, osy: [U, V, leva ? w : N] })) };
    if (leva) prepis.zrcadlo = [false, false, true];
    if (volby.nazev) prepis.nazev = String(volby.nazev);
    return { param, prepis };
  };

  // ------------------------------------------------------------ export pro laser
  const cis = x => { const r = Math.round(x * 1e4) / 1e4; return (r === 0 ? 0 : r).toString(); };
  const smyckyPrurezu = prurez => {
    const out = [];
    for (const o of (prurez && prurez.obrysy) || []) { out.push({ b: o.vnejsi, otvor: false }); for (const h of o.otvory) out.push({ b: h, otvor: true }); }
    return out;
  };

  /** Průřez → SVG v mm pro laser: jedna cesta (fill-rule evenodd), tah 0,1 mm černý, osa v převrácená
      (SVG má Y dolů), levý horní roh obálky v [okraj, okraj]. volby: okraj (2 mm), vypln ('none'), nazev (<title>). */
  M.prurezSvg = function (prurez, volby = {}) {
    const okraj = volby.okraj >= 0 ? +volby.okraj : 2;
    const ob = prurez.obalka, sm = smyckyPrurezu(prurez);
    const w = (sm.length ? ob.max[0] - ob.min[0] : 0) + 2 * okraj, h = (sm.length ? ob.max[1] - ob.min[1] : 0) + 2 * okraj;
    const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const d = sm.map(s => 'M' + s.b.map(p => cis(p[0] - ob.min[0] + okraj) + ' ' + cis(ob.max[1] - p[1] + okraj)).join('L') + 'Z').join('');
    const out = ['<?xml version="1.0" encoding="UTF-8"?>',
      `<svg xmlns="http://www.w3.org/2000/svg" width="${cis(w)}mm" height="${cis(h)}mm" viewBox="0 0 ${cis(w)} ${cis(h)}">`];
    if (volby.nazev) out.push(`<title>${esc(volby.nazev)}</title>`);
    if (d) out.push(`<path d="${d}" fill="${esc(volby.vypln || 'none')}" fill-rule="evenodd" stroke="#000" stroke-width="0.1" stroke-linejoin="round"/>`);
    out.push('</svg>');
    return out.join('\n') + '\n';
  };

  /** Průřez → text DXF (mm, stejná kostra jako M.vykresDxf: R12 bez úchytů, sekce HEADER, TABLES, ENTITIES):
      uzavřené LWPOLYLINE v hladinách OBRYS (vnější) a OTVORY, souřadnice roviny (u, v), osa Y nahoru.
      volby.r12 = true: místo LWPOLYLINE klasické POLYLINE + VERTEX + SEQEND (pro programy, které čtou jen čisté R12). */
  M.prurezDxf = function (prurez, volby = {}) {
    const o = [], sm = smyckyPrurezu(prurez), ob = prurez.obalka;
    const g = (kod, hod) => o.push(String(kod), String(hod));
    g(0, 'SECTION'); g(2, 'HEADER');
    g(9, '$ACADVER'); g(1, 'AC1009'); g(9, '$INSUNITS'); g(70, 4); g(9, '$MEASUREMENT'); g(70, 1);
    g(9, '$EXTMIN'); g(10, cis(ob.min[0])); g(20, cis(ob.min[1])); g(30, 0);
    g(9, '$EXTMAX'); g(10, cis(ob.max[0])); g(20, cis(ob.max[1])); g(30, 0);
    g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'TABLES');
    g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 1);
    g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0);
    g(0, 'ENDTAB');
    g(0, 'TABLE'); g(2, 'LAYER'); g(70, 2);
    for (const [jm, barva] of [['OBRYS', 7], ['OTVORY', 1]]) { g(0, 'LAYER'); g(2, jm); g(70, 0); g(62, barva); g(6, 'CONTINUOUS'); }
    g(0, 'ENDTAB'); g(0, 'ENDSEC');
    g(0, 'SECTION'); g(2, 'ENTITIES');
    for (const s of sm) {
      const vrstva = s.otvor ? 'OTVORY' : 'OBRYS';
      if (volby.r12) {
        g(0, 'POLYLINE'); g(8, vrstva); g(66, 1); g(70, 1); g(10, 0); g(20, 0); g(30, 0);
        for (const p of s.b) { g(0, 'VERTEX'); g(8, vrstva); g(10, cis(p[0])); g(20, cis(p[1])); g(30, 0); }
        g(0, 'SEQEND'); g(8, vrstva);
      } else {
        g(0, 'LWPOLYLINE'); g(8, vrstva); g(90, s.b.length); g(70, 1);
        for (const p of s.b) { g(10, cis(p[0])); g(20, cis(p[1])); }
      }
    }
    g(0, 'ENDSEC'); g(0, 'EOF');
    return o.join('\r\n') + '\r\n';
  };

  // ------------------------------------------------------------ popis
  const cesky = (x, des = 1) => {
    let s = (Math.round(x * 10 ** des) / 10 ** des).toFixed(des);
    if (s.includes('.')) s = s.replace(/\.?0+$/, '');
    return (s === '-0' ? '0' : s).replace('.', ',');
  };
  const sklonuj = (n, jeden, dva, pet) => n + ' ' + (n === 1 ? jeden : n >= 2 && n <= 4 ? dva : pet);

  /** Česká věta o průřezu: „Průřez: 2 obrysy, 1 otvor, plocha 314,2 mm², obvod 125,7 mm.“
      Prázdný řez: „Rovina těleso neprotíná.“ Neuzavřená síť přidá větu o otevřených řetězcích. */
  M.popisPrurezu = function (prurez) {
    const otevrene = (prurez && prurez.otevrene) || 0;
    const dodatek = otevrene ? ` Síť není uzavřená – ${sklonuj(otevrene, 'otevřený řetězec se nepodařilo', 'otevřené řetězce se nepodařilo', 'otevřených řetězců se nepodařilo')} spojit.` : '';
    if (!prurez || !prurez.obrysy || !prurez.obrysy.length) return 'Rovina těleso neprotíná.' + dodatek;
    const otvoru = prurez.obrysy.reduce((s, o) => s + o.otvory.length, 0);
    return 'Průřez: ' + sklonuj(prurez.obrysy.length, 'obrys', 'obrysy', 'obrysů')
      + (otvoru ? ', ' + sklonuj(otvoru, 'otvor', 'otvory', 'otvorů') : '')
      + `, plocha ${cesky(prurez.plocha)} mm², obvod ${cesky(prurez.obvod)} mm.` + dodatek;
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
