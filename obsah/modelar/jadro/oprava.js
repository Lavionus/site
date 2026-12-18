/* Modelář 3D – oprava poškozené trojúhelníkové sítě z importu (bez DOM, jde v node i ve workeru).
   Cíl: z „polévky“ nebo děravé sítě (STL, OBJ) udělat uzavřené těleso použitelné v booleanech manifold-3d.
   Postup M.opravSit:
   1. svaření vrcholů – nejdřív bitově shodné (hash v typovaných polích), pak blízké do tolerance (mřížka);
      vrcholy s NaN/Infinity a trojúhelníky, které na ně nebo mimo rozsah ukazují, se zahodí,
   2. vyřazení zdegenerovaných trojúhelníků (dva stejné vrcholy; nulová plocha jen když nezapadá do pláště)
      a zdvojených (stejná trojice vrcholů): zůstane jedna kopie, jen vnitřní přepážka mezi dvěma tělesy
      zmizí celá (osamělou dvojici proti sobě pak uklidí krok 6),
   3. sjednocení orientace průchodem po sousedech přes hrany se dvěma trojúhelníky (přes nemanifoldní se nejde),
   4. rozštěpení nemanifoldních hran mezi součástmi (každá součást dostane vlastní kopii vrcholů) – těleso
      s přilepenou ploškou nebo dvě tělesa dotýkající se hranou se tím rozpojí,
   5. zacelení děr: okrajové smyčky (dělené ve vrcholech, kde se dvě díry dotýkají) dostanou záplatu nejmenší
      plochy (do 256 hran; u rovinné díry je to triangulace bez přesahů, i nekonvexní), rovinné hvězdicové
      smyčky vějíř z těžiště a dlouhé členité se promítnou do proložené roviny a odřezávají se uši,
   6. smetí: malé otevřené útržky a placky bez objemu pryč – uzavřená tělesa se nezahazují nikdy,
   7. orientace součástí ven (kladný objem); vnořená součást si drží smysl vůči té, ve které leží (dutina zůstane
      dutinou).
   Součást = trojúhelníky propojené hranami se dvěma trojúhelníky. Vše v typovaných polích, bez rekurze,
   bez řetězcových klíčů – milion trojúhelníků polévky do sekundy až dvou. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';

  const TOL_ROZMER = 1e-6;         // výchozí tolerance svaření = úhlopříčka obálky × tohle
  const TOL_SOURADNICE = 5e-7;     // … nebo největší |souřadnice| × tohle (≈ 4 kroky float32), co je větší
  const PLACKA = 1e-4;             // kompaktnost 6√π·V/A^1,5 (koule = 1), pod kterou je zacelená součást placka
  const PLACKA_MALA = 0.1;         // totéž pro malé útržky (mělká čočka ze dvou tří trojúhelníků)
  const VEJIR_OD = 16;             // delší rovinné hvězdicové smyčky se zacelí vějířem z těžiště (jehly místo plochých čepiček)
  const ROVINNA = 0.02;            // smyčka je „rovinná“, když z proložené roviny nevybočí o víc než tento díl svého poloměru
  const DP_MAX = 256;              // do tolika hran se záplata hledá jako triangulace nejmenší plochy (n³), delší odřezáváním uší
  const DP_PRACE = 3e9;            // strop součtu n³ za jednu opravu (tisíce středních děr), pak už jen uši
  const PODIL_ZAPLATY = 0.4;       // malá součást, jejíž záplata dělá přes 40 % povrchu, byla spíš díra než těleso
  const KOMPAKT = 6 * Math.sqrt(Math.PI);
  const NASOBIC = 67108864;        // 2^26 – klíč hrany lo·2^26 + hi

  // ------------------------------------------------------------ vstup
  /** Bezpečně přečte síť: poz jako Float32Array, idx nebo null (polévka), počty. Nesmyslný vstup = prázdná síť. */
  function nactiVstup(sit) {
    const pole = x => Array.isArray(x) || (ArrayBuffer.isView(x) && !(x instanceof DataView));
    if (!sit || typeof sit !== 'object' || !pole(sit.poz)) return { poz: new Float32Array(0), idx: null, nV: 0, nT: 0 };
    const nV = Math.floor(sit.poz.length / 3);
    const poz = sit.poz instanceof Float32Array ? sit.poz : new Float32Array(sit.poz);
    const idx = pole(sit.idx) ? sit.idx : null;
    return { poz, idx, nV, nT: idx ? Math.floor(idx.length / 3) : Math.floor(nV / 3) };
  }

  // ------------------------------------------------------------ svaření vrcholů
  /** Svaří vrcholy: mapa[i] = nový index nebo −1 (neplatný / nepoužitý). */
  function svarVrcholy(f, nV, pouzity, tolVolba) {
    const mapa = new Int32Array(nV).fill(-1);
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, platnych = 0;
    for (let i = 0, o = 0; i < nV; i++, o += 3) {
      if (pouzity && !pouzity[i]) continue;
      const x = f[o], y = f[o + 1], z = f[o + 2];
      if (!(x - x === 0 && y - y === 0 && z - z === 0)) continue;        // NaN, ±Infinity
      mapa[i] = 0; platnych++;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (z < z0) z0 = z; if (z > z1) z1 = z;
    }
    if (!platnych) return { mapa, P: new Float64Array(0), nV: 0, tol: 0, platnych: 0, uhlopricka: 0 };
    const uhlopricka = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const maxAbs = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(y0), Math.abs(y1), Math.abs(z0), Math.abs(z1));
    const tol = typeof tolVolba === 'number' && tolVolba >= 0 && isFinite(tolVolba) ? tolVolba
      : Math.max(TOL_ROZMER * uhlopricka, TOL_SOURADNICE * maxAbs);

    // přesná shoda: bitově stejné float32 (−0 = +0), otevřené adresování
    const bity = new Int32Array(f.buffer, f.byteOffset, nV * 3);
    let kap = 16;
    while (kap < platnych * 2) kap *= 2;
    const tab = new Int32Array(kap).fill(-1), maska = kap - 1;
    const uniq = new Int32Array(platnych);
    let nU = 0;
    for (let i = 0, o = 0; i < nV; i++, o += 3) {
      if (mapa[i] < 0) continue;
      const x = f[o], y = f[o + 1], z = f[o + 2];
      let bx = bity[o], by = bity[o + 1], bz = bity[o + 2];
      if (bx === -2147483648) bx = 0;
      if (by === -2147483648) by = 0;
      if (bz === -2147483648) bz = 0;
      let h = Math.imul(bx, -1640531535) ^ Math.imul(by, -2048144777) ^ Math.imul(bz, -1028477379);
      h ^= h >>> 15; h = Math.imul(h, 739982445); h ^= h >>> 13;
      let s = h & maska;
      for (;;) {
        const j = tab[s];
        if (j < 0) { tab[s] = nU; uniq[nU] = i; mapa[i] = nU++; break; }
        const q = uniq[j] * 3;
        if (f[q] === x && f[q + 1] === y && f[q + 2] === z) { mapa[i] = j; break; }
        s = (s + 1) & maska;
      }
    }

    // blízké do tolerance: mřížka s buňkou 8·tol, hledá se jen v buňkách, kam koule o poloměru tol zasahuje;
    // první vrchol shluku je jeho zástupce (poloha se neprůměruje)
    const cil = new Int32Array(nU);
    let nR = 0;
    const P = new Float64Array(nU * 3);
    const zapis = j => { const q = uniq[j] * 3, o = nR * 3; P[o] = f[q]; P[o + 1] = f[q + 1]; P[o + 2] = f[q + 2]; cil[j] = nR++; };
    if (tol > 0 && nU > 1) {
      const inv = 1 / (8 * tol), tol2 = tol * tol;
      let kap2 = 16;
      while (kap2 < nU * 2) kap2 *= 2;
      const hl = new Int32Array(kap2).fill(-1), dal = new Int32Array(nU), m2 = kap2 - 1;
      const hash = (a, b, c) => {
        let h = Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791);
        h ^= h >>> 15; h = Math.imul(h, 739982445); h ^= h >>> 13;
        return h & m2;
      };
      for (let j = 0; j < nU; j++) {
        const q = uniq[j] * 3, x = f[q], y = f[q + 1], z = f[q + 2];
        const gx = (x - x0) * inv, gy = (y - y0) * inv, gz = (z - z0) * inv;
        const ix = Math.floor(gx), iy = Math.floor(gy), iz = Math.floor(gz);
        const fx = gx - ix, fy = gy - iy, fz = gz - iz;
        const ax = fx < 0.125 ? ix - 1 : ix, bx = fx > 0.875 ? ix + 1 : ix;
        const ay = fy < 0.125 ? iy - 1 : iy, by = fy > 0.875 ? iy + 1 : iy;
        const az = fz < 0.125 ? iz - 1 : iz, bz = fz > 0.875 ? iz + 1 : iz;
        let nal = -1;
        hledani:
        for (let cx = ax; cx <= bx; cx++) for (let cy = ay; cy <= by; cy++) for (let cz = az; cz <= bz; cz++) {
          for (let r = hl[hash(cx, cy, cz)]; r >= 0; r = dal[r]) {
            const p = uniq[r] * 3, dx = f[p] - x, dy = f[p + 1] - y, dz = f[p + 2] - z;
            if (dx * dx + dy * dy + dz * dz <= tol2) { nal = r; break hledani; }
          }
        }
        if (nal >= 0) cil[j] = cil[nal];
        else { const s = hash(ix, iy, iz); dal[j] = hl[s]; hl[s] = j; zapis(j); }
      }
    } else for (let j = 0; j < nU; j++) zapis(j);
    for (let i = 0; i < nV; i++) if (mapa[i] >= 0) mapa[i] = cil[mapa[i]];
    return { mapa, P: P.subarray(0, nR * 3), nV: nR, tol, platnych, uhlopricka };
  }

  // ------------------------------------------------------------ sousednost
  /** Půlhrana h = 3·t + k vede z T[h] do T[dalsiVTroj(h)]. Pro každou půlhranu vrátí
      kruh[h] = další půlhrana na téže (neorientované) hraně – kruhový seznam (sama na sebe = okraj, dvojice = soused),
      pocet[h] = kolik trojúhelníků hranu sdílí (nejvýš 255). Bez hashování: půlhrany se roztřídí podle menšího
      vrcholu a v jeho přihrádce se spárují značkou na větším vrcholu. */
  function sestavHrany(T, nT, nV) {
    const nH = nT * 3;
    const kruh = new Int32Array(nH), pocet = new Uint8Array(nH);
    const zac = new Int32Array(nV + 1);
    for (let h = 0; h < nH; h += 3) {
      const a = T[h], b = T[h + 1], c = T[h + 2];
      zac[(a < b ? a : b) + 1]++; zac[(b < c ? b : c) + 1]++; zac[(c < a ? c : a) + 1]++;
    }
    for (let v = 0; v < nV; v++) zac[v + 1] += zac[v];
    const sez = new Int32Array(nH), pln = zac.slice(0, nV);
    for (let h = 0; h < nH; h += 3) {
      const a = T[h], b = T[h + 1], c = T[h + 2];
      sez[pln[a < b ? a : b]++] = h; sez[pln[b < c ? b : c]++] = h + 1; sez[pln[c < a ? c : a]++] = h + 2;
    }
    const zn = new Int32Array(nV).fill(-1), prvni = new Int32Array(nV), poc = new Int32Array(nV), druhy = new Int32Array(nH);
    for (let v = 0; v < nV; v++) {
      const q0 = zac[v], q1 = zac[v + 1];
      for (let q = q0; q < q1; q++) {
        const h = sez[q], a = T[h], b = T[h % 3 === 2 ? h - 2 : h + 1], w = a === v ? b : a;
        druhy[q] = w;
        if (zn[w] !== v) { zn[w] = v; prvni[w] = h; poc[w] = 1; kruh[h] = h; }
        else { const p = prvni[w]; kruh[h] = kruh[p]; kruh[p] = h; poc[w]++; }
      }
      for (let q = q0; q < q1; q++) { const n = poc[druhy[q]]; pocet[sez[q]] = n > 255 ? 255 : n; }
    }
    return { kruh, pocet };
  }

  /** Rohy u vrcholu jako plochá pole: půlhrany začínající ve vrcholu v jsou sez[zac[v] … zac[v+1]). */
  function vrcholRohy(T, nT, nV) {
    const zac = new Int32Array(nV + 1), nH = nT * 3;
    for (let i = 0; i < nH; i++) zac[T[i] + 1]++;
    for (let v = 0; v < nV; v++) zac[v + 1] += zac[v];
    const sez = new Int32Array(nH), pln = zac.slice(0, nV);
    for (let i = 0; i < nH; i++) sez[pln[T[i]]++] = i;
    return { zac, sez };
  }

  /** Počty hran podle druhu: otevřené (1 trojúhelník), nemanifoldní (3+), rozporné (2 jdoucí stejným směrem). */
  function spoctiHrany(T, nT, kruh, pocet) {
    let otevrenych = 0, nemanifoldnich = 0, rozpornych = 0;
    for (let h = 0, nH = nT * 3; h < nH; h++) {
      const p = pocet[h];
      if (p === 1) otevrenych++;
      else if (p === 2) { const g = kruh[h]; if (g > h && T[g] === T[h]) rozpornych++; }
      else {
        let nejmensi = true;
        for (let g = kruh[h]; g !== h; g = kruh[g]) if (g < h) { nejmensi = false; break; }
        if (nejmensi) nemanifoldnich++;
      }
    }
    return { otevrenych, nemanifoldnich, rozpornych };
  }

  // ------------------------------------------------------------ orientace
  /** Projde součásti do šířky přes hrany se dvěma trojúhelníky; soused musí hranu procházet opačně.
      Vrací komp[t], otoc[t] (1 = trojúhelník je třeba přetočit), počet součástí. */
  function sjednotOrientaci(T, nT, kruh, pocet) {
    const komp = new Int32Array(nT).fill(-1), otoc = new Uint8Array(nT), fronta = new Int32Array(nT);
    let nK = 0;
    for (let s = 0; s < nT; s++) {
      if (komp[s] >= 0) continue;
      const c = nK++;
      let hl = 0, kon = 0;
      fronta[kon++] = s; komp[s] = c;
      while (hl < kon) {
        const t = fronta[hl++], ot = otoc[t];
        for (let h = t * 3, e = h + 3; h < e; h++) {
          if (pocet[h] !== 2) continue;
          const g = kruh[h], u = (g / 3) | 0;
          if (komp[u] >= 0) continue;
          komp[u] = c; otoc[u] = ot ^ (T[g] === T[h] ? 1 : 0); fronta[kon++] = u;
        }
      }
    }
    return { komp, otoc, nK };
  }

  // ------------------------------------------------------------ rostoucí síť
  function pridejVrchol(S, x, y, z) {
    if ((S.nV + 1) * 3 > S.P.length) { const n = new Float64Array(Math.max(48, Math.ceil(S.P.length * 1.5)) + 3); n.set(S.P); S.P = n; }
    const o = S.nV * 3;
    S.P[o] = x; S.P[o + 1] = y; S.P[o + 2] = z;
    return S.nV++;
  }
  function pridejTroj(S, a, b, c, k) {
    if ((S.nT + 1) * 3 > S.T.length) { const n = new Int32Array(Math.max(48, Math.ceil(S.T.length * 1.5)) + 3); n.set(S.T); S.T = n; }
    if (S.nT + 1 > S.komp.length) { const n = new Int32Array(Math.max(16, Math.ceil(S.komp.length * 1.5)) + 1); n.set(S.komp); S.komp = n; }
    const o = S.nT * 3;
    S.T[o] = a; S.T[o + 1] = b; S.T[o + 2] = c;
    S.komp[S.nT] = k;
    S.nT++;
  }
  function rohy(S) { return S.rohy || (S.rohy = vrcholRohy(S.T, S.nT, S.nV)); }

  // ------------------------------------------------------------ nemanifoldní hrany
  /** Hrany se 3+ trojúhelníky: každá další součást na takové hraně dostane vlastní kopie obou vrcholů
      (ve všech svých trojúhelnících kolem nich). Vrací počet přidaných vrcholů. */
  function rozstepNemanifoldni(S, nK) {
    const T = S.T, pocet = S.pocet, komp = S.komp, nH = S.nT * 3;
    let h0 = 0;
    while (h0 < nH && pocet[h0] < 3) h0++;
    if (h0 === nH) return 0;
    S.rohy = null;
    const r = rohy(S), prvniK = new Map(), hotovo = new Set();
    let pridano = 0;
    for (let h = h0; h < nH; h++) {
      if (pocet[h] < 3) continue;
      const c = komp[(h / 3) | 0];
      for (let kolo = 0; kolo < 2; kolo++) {
        const v = kolo ? S.puvodni(T[h % 3 === 2 ? h - 2 : h + 1]) : S.puvodni(T[h]);
        const klic = v * nK + c;
        if (hotovo.has(klic)) continue;
        hotovo.add(klic);
        if (!prvniK.has(v)) { prvniK.set(v, c); continue; }
        const novy = pridejVrchol(S, S.P[v * 3], S.P[v * 3 + 1], S.P[v * 3 + 2]);
        S.kopieZ.push(v);
        pridano++;
        for (let q = r.zac[v], e = r.zac[v + 1]; q < e; q++) { const i = r.sez[q]; if (komp[(i / 3) | 0] === c) T[i] = novy; }
      }
    }
    S.rohy = null;
    return pridano;
  }

  // ------------------------------------------------------------ okrajové smyčky
  /** Další okrajová půlhrana za h (a→b): otáčí se kolem b vějířem trojúhelníků až na jeho druhý okraj.
      −1 = cestou je nemanifoldní nebo rozporná hrana. */
  function dalsiOkraj(S, h) {
    const T = S.T, kruh = S.kruh, pocet = S.pocet;
    let g = h;
    for (let pojistka = S.nT * 3 + 3; pojistka > 0; pojistka--) {
      const n = g % 3 === 2 ? g - 2 : g + 1;
      const p = pocet[n];
      if (p === 1) return n;
      if (p !== 2) return -1;
      const dvoj = kruh[n];
      if (T[dvoj] === T[n]) return -1;
      g = dvoj;
    }
    return -1;
  }

  /** Najde okrajové smyčky. Smyčka, která prochází vrcholem dvakrát (dvě díry dotýkající se ve vrcholu),
      se v něm rozdělí. Vrací vrcholy smyček za sebou (ve směru okrajových půlhran), začátky, součást každé
      smyčky a počet řetězů, které se nepodařilo uzavřít; hrany[i] = okrajová půlhrana vycházející z vrcholy[i]. */
  function najdiSmycky(S) {
    const T = S.T, pocet = S.pocet, komp = S.kompFyz, nH = S.nT * 3;
    let nOkr = 0;
    for (let h = 0; h < nH; h++) if (pocet[h] === 1) nOkr++;
    const vrcholy = new Int32Array(nOkr), hrany = new Int32Array(nOkr), zac = [0], kompS = [];
    let nOut = 0, retezu = 0;
    if (!nOkr) return { vrcholy, hrany, zac, kompS, retezu };
    const navst = new Uint8Array(nH), buf = new Int32Array(nOkr), zas = new Int32Array(nOkr), zasH = new Int32Array(nOkr), naZas = new Int32Array(S.nV).fill(-1);
    for (let h0 = 0; h0 < nH; h0++) {
      if (pocet[h0] !== 1 || navst[h0]) continue;
      const c = komp[(h0 / 3) | 0];
      let n = 0, h = h0, uzavrena = false;
      for (;;) {
        navst[h] = 1; buf[n++] = h;
        let d = dalsiOkraj(S, h);
        if (d < 0) {
          // nouzově: jiná nenavštívená okrajová půlhrana téže součásti vycházející z koncového vrcholu
          const b = T[h % 3 === 2 ? h - 2 : h + 1];
          if (T[h0] === b) d = h0;
          else {
            const r = rohy(S);
            for (let q = r.zac[b], e = r.zac[b + 1]; q < e; q++) {
              const i = r.sez[q];
              if (pocet[i] === 1 && !navst[i] && komp[(i / 3) | 0] === c) { d = i; break; }
            }
          }
        }
        if (d === h0) { uzavrena = true; break; }
        if (d < 0 || navst[d]) break;
        h = d;
      }
      if (!uzavrena) { retezu++; continue; }
      let nz = 0;
      for (let i = 0; i < n; i++) {
        const v = T[buf[i]], od = naZas[v];
        if (od >= 0) {
          for (let j = od; j < nz; j++) { vrcholy[nOut] = zas[j]; hrany[nOut++] = zasH[j]; if (j > od) naZas[zas[j]] = -1; }
          zac.push(nOut); kompS.push(c);
          nz = od + 1; zasH[od] = buf[i];
        } else { naZas[v] = nz; zasH[nz] = buf[i]; zas[nz++] = v; }
      }
      for (let j = 0; j < nz; j++) { vrcholy[nOut] = zas[j]; hrany[nOut++] = zasH[j]; naZas[zas[j]] = -1; }
      zac.push(nOut); kompS.push(c);
    }
    return { vrcholy, hrany, zac, kompS, retezu };
  }

  // ------------------------------------------------------------ zacelení díry
  /** Existuje už hrana a–b (v původní síti nebo jako úhlopříčka dřívější záplaty)? Záplata ji nesmí použít
      znovu, vznikla by hrana se třemi trojúhelníky. */
  function maHranu(S, a, b) {
    const T = S.T, r = rohy(S);
    for (let q = r.zac[a], e = r.zac[a + 1]; q < e; q++) {
      const i = r.sez[q], o = i - i % 3;
      if (T[o] === b || T[o + 1] === b || T[o + 2] === b) return true;
    }
    return S.noveHrany.has(a < b ? a * NASOBIC + b : b * NASOBIC + a);
  }

  /** Záplata nejmenší plochy (Barequet–Sharir): dynamické programování přes úhlopříčky smyčky V[0 … n).
      U rovinné díry má nejmenší plochu právě triangulace bez přesahů (i nekonvexní), u nerovinné vyjde
      „napnutá“ plocha; při shodě rozhodne kratší úhlopříčka. Úhlopříčky, které už v síti jsou, se nepoužijí
      a trojúhelník přeložený zpět přes stěnu, na kterou navazuje, je penalizovaný (Hp[i] = okrajová půlhrana
      stávající sítě pod hranou V[i] → V[i+1]). false = žádná taková triangulace není.
      jenCena: nic nepřidá a vrátí váhu nejlepší triangulace (Infinity, když žádná není). */
  function zacelNejmensiPlochou(S, V, Hp, n, k, meritko, jenCena) {
    const P = S.P, T = S.T, W = new Float64Array(n * n), J = new Int32Array(n * n), zak = new Int8Array(n * n);
    const X = new Float64Array(n), Y = new Float64Array(n), Z = new Float64Array(n);
    for (let i = 0; i < n; i++) { const a = V[i] * 3; X[i] = P[a]; Y[i] = P[a + 1]; Z[i] = P[a + 2]; }
    // jednotková normála stávajícího trojúhelníku za hranou V[i] → V[i+1] (nulová, nemá-li plochu)
    const mx = new Float64Array(n), my = new Float64Array(n), mz = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const t = ((Hp[i] / 3) | 0) * 3, a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z);
      if (l > 0) { mx[i] = x / l; my[i] = y / l; mz[i] = z / l; }
    }
    /** Pokuta za ostrý zlom vůči okolí: přes 90° úměrně, přeložení zpět přes sousední stěnu prakticky zákaz. */
    const zlom = (kx, ky, kz, e) => {
      const d = kx * mx[e] + ky * my[e] + kz * mz[e];       // = 2·plocha · kosinus
      return d >= 0 ? 0 : (d < -0.9 * Math.sqrt(kx * kx + ky * ky + kz * kz) ? -1000 * d : -0.5 * d);
    };
    const lam = 1e-9 * meritko;                             // jen rozhodčí při shodě ploch, nesmí přebít skutečný rozdíl
    for (let len = 2; len < n; len++) {
      for (let i = 0; i + len < n; i++) {
        const c = i + len, o = i * n + c;
        let nej = Infinity, nejJ = -1;
        if (len < n - 1 && maHranu(S, V[i], V[c])) zak[o] = 1;
        if (!zak[o]) {
          const ex = X[c] - X[i], ey = Y[c] - Y[i], ez = Z[c] - Z[i];
          const zaklad = lam * Math.sqrt(ex * ex + ey * ey + ez * ez);
          for (let j = i + 1; j < c; j++) {
            const w0 = W[i * n + j] + W[j * n + c];
            if (w0 >= nej) continue;
            const fx = X[j] - X[i], fy = Y[j] - Y[i], fz = Z[j] - Z[i];
            const kx = fy * ez - fz * ey, ky = fz * ex - fx * ez, kz = fx * ey - fy * ex;
            let w = w0 + 0.5 * Math.sqrt(kx * kx + ky * ky + kz * kz) + zaklad;
            if (j === i + 1) w += zlom(kx, ky, kz, i);
            if (c === j + 1) w += zlom(kx, ky, kz, j);
            if (len === n - 1) w += zlom(kx, ky, kz, n - 1);
            if (w < nej) { nej = w; nejJ = j; }
          }
        }
        W[o] = nej; J[o] = nejJ;
      }
    }
    if (jenCena) return W[n - 1];
    if (!(W[n - 1] < Infinity)) return false;
    const zas = [0, n - 1];
    while (zas.length) {
      const c = zas.pop(), i = zas.pop();
      if (c - i < 2) continue;
      const j = J[i * n + c];
      pridejTroj(S, V[i], V[j], V[c], k);
      if (c - i < n - 1) { const a = V[i], b = V[c]; S.noveHrany.add(a < b ? a * NASOBIC + b : b * NASOBIC + a); }
      zas.push(i, j, j, c);
    }
    return true;
  }

  /** Pořadí záplaty (proti směru okraje) pro smyčku L s půlhranami H: V[i] = vrchol, Hp[i] = okrajová půlhrana
      pod hranou V[i] → V[i+1]. */
  function poradiZaplaty(L, H) {
    const n = L.length, V = new Int32Array(n), Hp = new Int32Array(n);
    for (let i = 0; i < n; i++) { V[i] = L[n - 1 - i]; Hp[i] = H[(2 * n - 2 - i) % n]; }
    return { V, Hp };
  }

  /** Váha nejlepší záplaty smyčky (plocha + pokuty), aniž by se cokoli přidalo. */
  function cenaSmycky(S, L, H) {
    const n = L.length, P = S.P, { V, Hp } = poradiZaplaty(L, H);
    let gx = 0, gy = 0, gz = 0, r2 = 0;
    for (let i = 0; i < n; i++) { const a = V[i] * 3; gx += P[a]; gy += P[a + 1]; gz += P[a + 2]; }
    gx /= n; gy /= n; gz /= n;
    for (let i = 0; i < n; i++) { const a = V[i] * 3; r2 += (P[a] - gx) * (P[a] - gx) + (P[a + 1] - gy) * (P[a + 1] - gy) + (P[a + 2] - gz) * (P[a + 2] - gz); }
    return zacelNejmensiPlochou(S, V, Hp, n, 0, Math.sqrt(r2 / n), true);
  }

  /** Díry, které plášť rozdělily na kusy spojené jen vrcholy (dva vyříznuté klíny kužele se středem podstavy):
      okraj každého kusu je smyčka přes oba společné vrcholy, ale díry jsou mezi kusy. Dvě smyčky různých součástí
      se dvěma společnými vrcholy u, v se zkusí složit jinak – u→A1→v→B2 a u→B1→v→A2 – a když záplaty vyjdou
      výrazně menší, vezme se to; součásti se tím spojí (sluc). U smyčky je kf součást podle hran (−1 = smyčka už
      složená ze dvou) a k součást po spojení. Vrací, jestli se něco změnilo. */
  function prehodSmycky(S, smycky, koren, sluc) {
    const MAXN = 128;
    let zmena = false;
    for (let kolo = 0; kolo < 200; kolo++) {
      const prvni = new Int32Array(S.nV).fill(-1), pary = new Map();
      for (let s = 0; s < smycky.length; s++) {
        const L = smycky[s].L;
        if (L.length > MAXN) continue;
        for (let i = 0; i < L.length; i++) {
          const v = L[i], p = prvni[v];
          if (p < 0) { prvni[v] = s; continue; }
          if (p === s || (smycky[p].kf === smycky[s].kf && smycky[s].kf >= 0)) continue;
          const klic = p * smycky.length + s;
          let seznam = pary.get(klic);
          if (!seznam) pary.set(klic, seznam = []);
          seznam.push(v);
        }
      }
      let prohozeno = false;
      for (const [klic, spolecne] of pary) {
        if (spolecne.length !== 2) continue;
        const ia = Math.floor(klic / smycky.length), ib = klic % smycky.length, A = smycky[ia], B = smycky[ib];
        if (A.zmenena || B.zmenena) continue;
        const [u, v] = spolecne;
        /** Úsek smyčky od vrcholu a (včetně) po vrchol b (bez něj), cyklicky. */
        const usek = (sm, a, b, L, H) => {
          const n = sm.L.length;
          let i = sm.L.indexOf(a);
          for (; sm.L[i] !== b; i = i + 1 === n ? 0 : i + 1) { L.push(sm.L[i]); H.push(sm.H[i]); }
        };
        const CL = [], CH = [], DL = [], DH = [];
        usek(A, u, v, CL, CH); usek(B, v, u, CL, CH);
        usek(B, u, v, DL, DH); usek(A, v, u, DL, DH);
        if (CL.length < 3 || DL.length < 3) continue;
        if (A.cena === undefined) A.cena = cenaSmycky(S, A.L, A.H);
        if (B.cena === undefined) B.cena = cenaSmycky(S, B.L, B.H);
        const C = { L: Int32Array.from(CL), H: Int32Array.from(CH), k: A.k, kf: -1 }, D = { L: Int32Array.from(DL), H: Int32Array.from(DH), k: A.k, kf: -1 };
        C.cena = cenaSmycky(S, C.L, C.H); D.cena = cenaSmycky(S, D.L, D.H);
        if (!(C.cena + D.cena < 0.5 * (A.cena + B.cena))) continue;
        sluc(A.k, B.k);
        smycky[ia] = C; smycky[ib] = D;
        C.zmenena = D.zmenena = true;         // v tomto kole už s nimi nic (sdílené vrcholy se musí spočítat znovu)
        prohozeno = zmena = true;
      }
      if (!prohozeno) break;
      for (const sm of smycky) sm.zmenena = false;
    }
    return zmena;
  }

  /** Zatrianguluje jednu okrajovou smyčku L (vrcholy ve směru okraje, H = jejich okrajové půlhrany) a přidá
      trojúhelníky součásti k. Záplata obíhá proti směru okraje, takže na okolí navazuje orientací. */
  function zacelSmycku(S, L, H, k) {
    const n = L.length;
    if (n === 3) { pridejTroj(S, L[2], L[1], L[0], k); return; }
    const P = S.P, { V, Hp } = poradiZaplaty(L, H);
    let gx = 0, gy = 0, gz = 0;
    for (let i = 0; i < n; i++) { const v = V[i]; gx += P[v * 3]; gy += P[v * 3 + 1]; gz += P[v * 3 + 2]; }
    gx /= n; gy /= n; gz /= n;
    // Newellova normála = proložená rovina i pro mírně nerovinnou smyčku
    let nx = 0, ny = 0, nz = 0, r2 = 0;
    for (let i = 0; i < n; i++) {
      const a = V[i] * 3, b = V[i + 1 === n ? 0 : i + 1] * 3;
      const ax = P[a] - gx, ay = P[a + 1] - gy, az = P[a + 2] - gz, bx = P[b] - gx, by = P[b + 1] - gy, bz = P[b + 2] - gz;
      nx += ay * bz - az * by; ny += az * bx - ax * bz; nz += ax * by - ay * bx;
      r2 += ax * ax + ay * ay + az * az;
    }
    const nl = Math.hypot(nx, ny, nz);
    const rovina = nl > 0 && nl > 1e-10 * r2;         // jinak je smyčka úsečka (T-spoj) nebo se kříží – jen topologicky
    const X = new Float64Array(n), Y = new Float64Array(n);
    const meritko = Math.sqrt(r2 / n);
    let epsA = 0, minX = 0, minY = 0, maxX = 0, maxY = 0, hvezda = false;
    if (rovina) {
      nx /= nl; ny /= nl; nz /= nl;
      let ux, uy, uz;
      const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
      if (ax <= ay && ax <= az) { ux = 0; uy = -nz; uz = ny; }
      else if (ay <= az) { ux = nz; uy = 0; uz = -nx; }
      else { ux = -ny; uy = nx; uz = 0; }
      const ul = Math.hypot(ux, uy, uz);
      ux /= ul; uy /= ul; uz /= ul;
      const wx = ny * uz - nz * uy, wy = nz * ux - nx * uz, wz = nx * uy - ny * ux;      // u × w = n → smyčka obíhá kladně
      minX = minY = Infinity; maxX = maxY = -Infinity;
      let odchylka = 0;
      for (let i = 0; i < n; i++) {
        const a = V[i] * 3, dx = P[a] - gx, dy = P[a + 1] - gy, dz = P[a + 2] - gz;
        const x = dx * ux + dy * uy + dz * uz, y = dx * wx + dy * wy + dz * wz, vyska = Math.abs(dx * nx + dy * ny + dz * nz);
        X[i] = x; Y[i] = y;
        if (vyska > odchylka) odchylka = vyska;
        if (x < minX) minX = x; if (x > maxX) maxX = x;
        if (y < minY) minY = y; if (y > maxY) maxY = y;
      }
      epsA = 1e-10 * ((maxX - minX) * (maxX - minX) + (maxY - minY) * (maxY - minY));
      // velká hvězdicová smyčka (rovinná, nebo tak dlouhá, že se nejmenší plocha nehledá): vějíř z těžiště
      if (n > VEJIR_OD && (n > DP_MAX || odchylka <= ROVINNA * meritko)) {
        hvezda = true;
        for (let i = 0; i < n; i++) { const j = i + 1 === n ? 0 : i + 1; if (X[i] * Y[j] - Y[i] * X[j] <= epsA) { hvezda = false; break; } }
      }
    }
    const vejir = () => {              // nový vrchol v těžišti: žádná hrana se nemůže zdvojit
      const s = pridejVrchol(S, gx, gy, gz);
      for (let i = 0; i < n; i++) pridejTroj(S, s, V[i], V[i + 1 === n ? 0 : i + 1], k);
    };
    if (hvezda) { vejir(); return; }
    if (n <= DP_MAX && S.praceDP + n * n * n <= DP_PRACE) {
      S.praceDP += n * n * n;
      if (!zacelNejmensiPlochou(S, V, Hp, n, k, meritko, false)) vejir();
      return;
    }

    // odřezávání uší nad spojovým seznamem; mřížka vrcholů zrychluje test „v uchu neleží jiný vrchol“
    const pred = new Int32Array(n), nasl = new Int32Array(n), vypukly = new Uint8Array(n), zivy = new Uint8Array(n).fill(1);
    for (let i = 0; i < n; i++) { pred[i] = i === 0 ? n - 1 : i - 1; nasl[i] = i + 1 === n ? 0 : i + 1; }
    const kriz = (a, b, c) => (X[b] - X[a]) * (Y[c] - Y[a]) - (Y[b] - Y[a]) * (X[c] - X[a]);
    let G = 1, sx = 1, sy = 1, bZac = null, bSez = null;
    if (rovina) {
      for (let i = 0; i < n; i++) vypukly[i] = kriz(pred[i], i, nasl[i]) > epsA ? 1 : 0;
      G = Math.max(1, Math.min(256, Math.floor(Math.sqrt(n / 2))));
      sx = (maxX - minX) / G || 1; sy = (maxY - minY) / G || 1;
      bZac = new Int32Array(G * G + 1); bSez = new Int32Array(n);
      const bunka = new Int32Array(n);
      for (let i = 0; i < n; i++) {
        const cx = Math.min(G - 1, Math.max(0, Math.floor((X[i] - minX) / sx))), cy = Math.min(G - 1, Math.max(0, Math.floor((Y[i] - minY) / sy)));
        bunka[i] = cy * G + cx; bZac[bunka[i] + 1]++;
      }
      for (let b = 0; b < G * G; b++) bZac[b + 1] += bZac[b];
      const pln = bZac.slice(0, G * G);
      for (let i = 0; i < n; i++) bSez[pln[bunka[i]]++] = i;
    }
    /** rezim 0 = plné ucho, 1 = vypuklý roh bez testu vnitřku, 2 = jen topologicky (úhlopříčka ještě neexistuje). */
    const jeUcho = (b, rezim) => {
      const a = pred[b], c = nasl[b];
      if (rezim < 2 && !vypukly[b]) return false;
      if (maHranu(S, V[a], V[c])) return false;
      if (rezim > 0) return true;
      const x0 = Math.min(X[a], X[b], X[c]) - sx * 1e-9, x1 = Math.max(X[a], X[b], X[c]) + sx * 1e-9;
      const y0 = Math.min(Y[a], Y[b], Y[c]) - sy * 1e-9, y1 = Math.max(Y[a], Y[b], Y[c]) + sy * 1e-9;
      const i0 = Math.min(G - 1, Math.max(0, Math.floor((x0 - minX) / sx))), i1 = Math.min(G - 1, Math.max(0, Math.floor((x1 - minX) / sx)));
      const j0 = Math.min(G - 1, Math.max(0, Math.floor((y0 - minY) / sy))), j1 = Math.min(G - 1, Math.max(0, Math.floor((y1 - minY) / sy)));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        for (let q = bZac[j * G + i], e = bZac[j * G + i + 1]; q < e; q++) {
          const p = bSez[q];
          if (!zivy[p] || vypukly[p] || p === a || p === b || p === c) continue;
          if (kriz(a, b, p) >= -epsA && kriz(b, c, p) >= -epsA && kriz(c, a, p) >= -epsA) return false;
        }
      }
      return true;
    };
    let m = n, cur = 0, neusp = 0, rezim = rovina ? 0 : 2;
    while (m > 3) {
      if (jeUcho(cur, rezim)) {
        const a = pred[cur], c = nasl[cur], va = V[a], vc = V[c];
        pridejTroj(S, va, V[cur], vc, k);
        S.noveHrany.add(va < vc ? va * NASOBIC + vc : vc * NASOBIC + va);
        zivy[cur] = 0; nasl[a] = c; pred[c] = a; m--;
        if (rovina) { vypukly[a] = kriz(pred[a], a, c) > epsA ? 1 : 0; vypukly[c] = kriz(a, c, nasl[c]) > epsA ? 1 : 0; }
        cur = nasl[c];                    // ob jeden vrchol: uši se berou dokola, ne všechny z jednoho rohu
        neusp = 0;
        if (rovina) rezim = 0;
      } else {
        cur = nasl[cur];
        if (++neusp >= m) {
          if (rezim < 2) { rezim++; neusp = 0; } else break;
        }
      }
    }
    if (m === 3) { pridejTroj(S, V[pred[cur]], V[cur], V[nasl[cur]], k); return; }
    // nouze: zbytek vějířem z těžiště zbylých vrcholů
    let sxx = 0, syy = 0, szz = 0;
    for (let i = cur, j = 0; j < m; j++, i = nasl[i]) { const a = V[i] * 3; sxx += S.P[a]; syy += S.P[a + 1]; szz += S.P[a + 2]; }
    const s = pridejVrchol(S, sxx / m, syy / m, szz / m);
    for (let i = cur, j = 0; j < m; j++, i = nasl[i]) pridejTroj(S, s, V[i], V[nasl[i]], k);
  }

  // ------------------------------------------------------------ hlavní postup
  function novaZprava(vst) {
    return {
      vrcholuPred: vst.nV, trojPred: vst.nT, vrcholuPo: 0, trojPo: 0,
      svareno: 0, degenerovanych: 0, zdvojenych: 0, neplatnych: 0, otoceno: 0, rozstepeno: 0,
      zaceleno: 0, pridanoTroj: 0, nezacelenychDer: 0, smeti: 0, smetiTroj: 0,
      nemanifoldnichHran: 0, rozpornychHran: 0, otevrenychHran: 0, casti: 0,
      vodotesna: false, objem: 0, tol: 0,
    };
  }

  function proved(sit, volby, jenDiagnoza) {
    const prubeh = !jenDiagnoza && typeof volby.prubeh === 'function' ? volby.prubeh : null;
    const hlas = p => { if (prubeh) prubeh(p); };
    const vst = nactiVstup(sit);
    const z = novaZprava(vst);
    hlas(0);

    // --- 1. svaření vrcholů
    const idx = vst.idx, nVst = vst.nV;
    let pouzity = null;
    if (idx) {
      pouzity = new Uint8Array(nVst);
      for (let i = 0, e = vst.nT * 3; i < e; i++) { const v = idx[i]; if (v >= 0 && v < nVst) pouzity[v] = 1; }
    }
    const sv = svarVrcholy(vst.poz, nVst, pouzity, volby.tol);
    const mapa = sv.mapa;
    z.tol = sv.tol;
    z.svareno = sv.platnych - sv.nV;
    hlas(0.2);

    // --- 2. trojúhelníky: neplatné a se stejnými vrcholy pryč
    let nT = 0;
    const T0 = new Int32Array(vst.nT * 3);
    let puv = new Int32Array(vst.nT);
    const celeIdx = !idx || idx instanceof Uint32Array || idx instanceof Uint16Array || idx instanceof Uint8Array;
    for (let t = 0, o = 0; t < vst.nT; t++, o += 3) {
      let a, b, c;
      if (idx) {
        a = idx[o]; b = idx[o + 1]; c = idx[o + 2];
        if (!(a >= 0 && a < nVst && b >= 0 && b < nVst && c >= 0 && c < nVst)) { z.neplatnych++; continue; }
        if (!celeIdx && ((a | 0) !== a || (b | 0) !== b || (c | 0) !== c)) { z.neplatnych++; continue; }
        a = mapa[a]; b = mapa[b]; c = mapa[c];
      } else { a = mapa[o]; b = mapa[o + 1]; c = mapa[o + 2]; }
      if (a < 0 || b < 0 || c < 0) { z.neplatnych++; continue; }
      if (a === b || b === c || a === c) { z.degenerovanych++; continue; }
      T0[nT * 3] = a; T0[nT * 3 + 1] = b; T0[nT * 3 + 2] = c; puv[nT++] = t;
    }
    const kopieZ = [];
    const nV0 = sv.nV;
    const S = {
      T: T0, nT, P: sv.P, nV: nV0, komp: null, kruh: null, pocet: null, rohy: null, noveHrany: new Set(), kopieZ, praceDP: 0,
      puvodni: v => (v < nV0 ? v : kopieZ[v - nV0]),
    };
    let hr = sestavHrany(S.T, S.nT, S.nV);
    hlas(0.3);

    // --- 2b. nulová plocha mimo plášť a zdvojené trojúhelníky
    {
      const T = S.T, P = S.P, kruh = hr.kruh, pocet = hr.pocet;
      const zrus = new Uint8Array(nT);
      let zruseno = 0;
      for (let t = 0, h = 0; t < nT; t++, h += 3) {
        if (pocet[h] === 2 && pocet[h + 1] === 2 && pocet[h + 2] === 2) continue;     // zapadá do pláště: nechat
        const a = T[h] * 3, b = T[h + 1] * 3, c = T[h + 2] * 3;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2];
        const vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const wx = vx - ux, wy = vy - uy, wz = vz - uz;
        const kx = uy * vz - uz * vy, ky = uz * vx - ux * vz, kz = ux * vy - uy * vx;
        const d2 = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz);
        // výška nad nejdelší stranou pod tolerancí svaření = trojúhelník bez plochy
        if (kx * kx + ky * ky + kz * kz <= sv.tol * sv.tol * d2) { zrus[t] = 1; zruseno++; z.degenerovanych++; }
      }
      // skupiny shodných trojúhelníků (stejná trojice vrcholů): skupina[t] = vedoucí + 1, 0 = jediný svého druhu
      const skupina = new Int32Array(nT);
      let jsouSkupiny = false;
      for (let t = 0; t < nT; t++) {
        const h0 = t * 3;
        if (zrus[t] || skupina[t] || pocet[h0] < 2) continue;
        const treti = T[h0 + 2];
        let nasel = false;
        for (let g = kruh[h0]; g !== h0; g = kruh[g]) {
          const u = (g / 3) | 0;
          if (zrus[u] || skupina[u] || T[g % 3 === 0 ? g + 2 : g - 1] !== treti) continue;
          skupina[u] = t + 1; nasel = true;
        }
        if (nasel) { skupina[t] = t + 1; jsouSkupiny = true; }
      }
      // Ze skupiny zůstane jeden (i oboustranně exportovaná síť tak dá jeden plášť; osamělou dvojici pak uklidí
      // smetí). Celá skupina zmizí, když by hrana s už dvěma jedinými trojúhelníky dostala třetí – přepážka mezi
      // tělesy – a s ní i skupiny, které na ni navazují přes hrany bez jediných trojúhelníků (zbytek přepážky).
      // Rozhoduje se podle hran, ne podle orientace: ta je u poškozené sítě nespolehlivá.
      if (jsouSkupiny) {
        const pryc = new Uint8Array(nT), fronta = [];
        const jedinych = h => {
          let n = 0;
          for (let g = kruh[h]; g !== h; g = kruh[g]) { const u = (g / 3) | 0; if (!zrus[u] && !skupina[u]) n++; }
          return n;
        };
        for (let t = 0; t < nT; t++) {
          if (skupina[t] !== t + 1) continue;
          const h0 = t * 3;
          if (jedinych(h0) >= 2 || jedinych(h0 + 1) >= 2 || jedinych(h0 + 2) >= 2) { pryc[t] = 1; fronta.push(t); }
        }
        while (fronta.length) {
          const t = fronta.pop();
          for (let h = t * 3, e = h + 3; h < e; h++) {
            if (jedinych(h) > 0) continue;
            for (let g = kruh[h]; g !== h; g = kruh[g]) {
              const v = skupina[(g / 3) | 0] - 1;
              if (v >= 0 && v !== t && !pryc[v]) { pryc[v] = 1; fronta.push(v); }
            }
          }
        }
        for (let t = 0; t < nT; t++) {
          const v = skupina[t] - 1;
          if (v >= 0 && (v !== t || pryc[v])) { zrus[t] = 1; zruseno++; z.zdvojenych++; }
        }
      }
      if (zruseno) {
        let n = 0;
        for (let t = 0; t < nT; t++) {
          if (zrus[t]) continue;
          T[n * 3] = T[t * 3]; T[n * 3 + 1] = T[t * 3 + 1]; T[n * 3 + 2] = T[t * 3 + 2]; puv[n++] = puv[t];
        }
        nT = S.nT = n;
        hr = sestavHrany(S.T, S.nT, S.nV);
      }
    }
    hlas(0.4);

    // --- 3. orientace uvnitř součástí
    const or = sjednotOrientaci(S.T, nT, hr.kruh, hr.pocet);
    const nK = or.nK, otoc = or.otoc;
    S.komp = or.komp;
    S.kompFyz = or.komp;                              // součásti podle hran; S.komp se liší až po spojení záplatou
    let diagHrany = null, diagDer = 0;
    if (jenDiagnoza) diagHrany = spoctiHrany(S.T, nT, hr.kruh, hr.pocet);       // rozporné hrany se počítají před přetočením
    {
      // každá součást předběžně ven (objem kolem vlastního těžiště, u otevřené jen odhad) – ať okraje součástí,
      // které k sobě patří, obíhají souhlasně; definitivně se rozhodne až po zacelení
      const T = S.T, P = S.P, kc = or.komp;
      const sx = new Float64Array(nK), sy = new Float64Array(nK), sz = new Float64Array(nK), pc = new Int32Array(nK), Vp = new Float64Array(nK), Ap = new Float64Array(nK);
      for (let t = 0; t < nT; t++) {
        const c = kc[t], a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, d = T[t * 3 + 2] * 3;
        sx[c] += P[a] + P[b] + P[d]; sy[c] += P[a + 1] + P[b + 1] + P[d + 1]; sz[c] += P[a + 2] + P[b + 2] + P[d + 2]; pc[c]++;
      }
      for (let c = 0; c < nK; c++) { const n = pc[c] * 3 || 1; sx[c] /= n; sy[c] /= n; sz[c] /= n; }
      for (let t = 0; t < nT; t++) {
        const c = kc[t], a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, d = T[t * 3 + 2] * 3;
        const ax = P[a] - sx[c], ay = P[a + 1] - sy[c], az = P[a + 2] - sz[c];
        const bx = P[b] - sx[c], by = P[b + 1] - sy[c], bz = P[b + 2] - sz[c];
        const dx = P[d] - sx[c], dy = P[d + 1] - sy[c], dz = P[d + 2] - sz[c];
        const kx = by * dz - bz * dy, ky = bz * dx - bx * dz, kz = bx * dy - by * dx;
        const w = ax * kx + ay * ky + az * kz;
        Vp[c] += otoc[t] ? -w : w;
        Ap[c] += Math.hypot((by - ay) * (dz - az) - (bz - az) * (dy - ay), (bz - az) * (dx - ax) - (bx - ax) * (dz - az), (bx - ax) * (dy - ay) - (by - ay) * (dx - ax));
      }
      let otoceno = 0;
      for (let t = 0; t < nT; t++) {
        const c = kc[t];
        if (Vp[c] < -1e-9 * Math.pow(Ap[c], 1.5)) otoc[t] ^= 1;
        if (otoc[t]) { const o = t * 3, x = T[o + 1]; T[o + 1] = T[o + 2]; T[o + 2] = x; otoceno++; }
      }
      if (otoceno) hr = sestavHrany(S.T, S.nT, S.nV);
    }
    S.kruh = hr.kruh; S.pocet = hr.pocet;
    hlas(0.5);

    // --- 4. nemanifoldní hrany mezi součástmi (diagnóza je jen spočítá)
    if (jenDiagnoza) {
      const sm = najdiSmycky(S);
      diagDer = sm.kompS.length + sm.retezu;
    } else {
      z.rozstepeno = rozstepNemanifoldni(S, nK);
      if (z.rozstepeno) { hr = sestavHrany(S.T, S.nT, S.nV); S.kruh = hr.kruh; S.pocet = hr.pocet; }
    }
    let nT0 = nT;                                     // trojúhelníky od nT0 dál jsou záplaty
    const nVPredZacelenim = S.nV;
    let okrajuPred, zacelenoHran, zaceleneK, T, komp, P, pocT, Vo, Vz, Ao, Az, Vin, nOt, bezZaplat, smeti, otevrena, cMax;
    // Dvě kola: útržek uvnitř díry (ostrůvek) blokuje hrany, které záplata potřebuje. Když se v prvním kole
    // najde smetí, zahodí se i se záplatami a díry se zacelí znovu už bez něj.
    const rodicK = new Int32Array(nK);                // sjednocení součástí spojených záplatou přes společné vrcholy
    for (let c = 0; c < nK; c++) rodicK[c] = c;
    const koren = c => { while (rodicK[c] !== c) { rodicK[c] = rodicK[rodicK[c]]; c = rodicK[c]; } return c; };
    const sluc = (a, b) => { a = koren(a); b = koren(b); if (a !== b) rodicK[b] = a; };
    for (let kolo = 0; ; kolo++) {
      // --- 5. zacelení děr
      zaceleneK = [];                                 // součást každé zacelené díry
      z.nezacelenychDer = 0;
      const smycky = [];
      if (!jenDiagnoza && volby.zacelit !== false) {
        const sm = najdiSmycky(S);
        z.nezacelenychDer = sm.retezu;
        for (let i = 0; i < sm.kompS.length; i++) smycky.push({ L: sm.vrcholy.subarray(sm.zac[i], sm.zac[i + 1]), H: sm.hrany.subarray(sm.zac[i], sm.zac[i + 1]), kf: sm.kompS[i], k: koren(sm.kompS[i]) });
        if (smycky.length > 1 && prehodSmycky(S, smycky, koren, sluc)) {
          if (S.komp === S.kompFyz) S.komp = S.kompFyz.slice();
          const kp = S.komp;
          for (let t = 0; t < nT0; t++) kp[t] = koren(kp[t]);
          for (const s of smycky) s.k = koren(s.k);
        }
      }
      okrajuPred = new Int32Array(nK); zacelenoHran = new Int32Array(nK);
      for (let h = 0, e = nT0 * 3; h < e; h++) if (S.pocet[h] === 1) okrajuPred[S.komp[(h / 3) | 0]]++;
      {
        const maxDira = volby.maxDira > 0 ? volby.maxDira : Infinity, pocetS = smycky.length;
        for (let i = 0; i < pocetS; i++) {
          const s = smycky[i], n = s.L.length;
          if (n < 3 || n > maxDira) { z.nezacelenychDer++; continue; }
          zacelSmycku(S, s.L, s.H, s.k);
          zacelenoHran[s.k] += n;
          zaceleneK.push(s.k);
          if (prubeh && kolo === 0 && (i & 1023) === 0) hlas(0.5 + 0.25 * i / pocetS);
        }
      }
      nT = S.nT;
      if (kolo === 0) hlas(0.75);

      // --- 6. míry součástí: plocha, objem kolem vlastního těžiště (zvlášť původní trojúhelníky a záplaty)
      T = S.T; komp = S.komp; P = S.P;
      const tx = new Float64Array(nK), ty = new Float64Array(nK), tz = new Float64Array(nK);
      pocT = new Int32Array(nK);
      for (let t = 0; t < nT0; t++) {
        const c = komp[t], a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, d = T[t * 3 + 2] * 3;
        tx[c] += P[a] + P[b] + P[d]; ty[c] += P[a + 1] + P[b + 1] + P[d + 1]; tz[c] += P[a + 2] + P[b + 2] + P[d + 2]; pocT[c]++;
      }
      for (let c = 0; c < nK; c++) { const n = pocT[c] * 3 || 1; tx[c] /= n; ty[c] /= n; tz[c] /= n; }
      Vo = new Float64Array(nK); Vz = new Float64Array(nK); Ao = new Float64Array(nK); Az = new Float64Array(nK);
      Vin = new Float64Array(nK); nOt = new Int32Array(nK);
      for (let t = 0; t < nT; t++) {
        const c = komp[t], a = T[t * 3] * 3, b = T[t * 3 + 1] * 3, d = T[t * 3 + 2] * 3;
        const ax = P[a] - tx[c], ay = P[a + 1] - ty[c], az = P[a + 2] - tz[c];
        const bx = P[b] - tx[c], by = P[b + 1] - ty[c], bz = P[b + 2] - tz[c];
        const dx = P[d] - tx[c], dy = P[d + 1] - ty[c], dz = P[d + 2] - tz[c];
        const kx = by * dz - bz * dy, ky = bz * dx - bx * dz, kz = bx * dy - by * dx;
        const w = (ax * kx + ay * ky + az * kz) / 6;
        const ex = bx - ax, ey = by - ay, ez = bz - az, fx = dx - ax, fy = dy - ay, fz = dz - az;
        const pl = Math.hypot(ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx) / 2;
        if (t < nT0) { Vo[c] += w; Ao[c] += pl; if (otoc[t]) { Vin[c] -= w; nOt[c]++; } else Vin[c] += w; }
        else { Vz[c] += w; Az[c] += pl; }
      }

      // --- 6b. placky a smetí. Kandidát je jen součást, která byla před zacelením otevřená.
      bezZaplat = new Uint8Array(nK); smeti = new Uint8Array(nK); otevrena = new Uint8Array(nK);
      cMax = 0;
      for (let c = 1; c < nK; c++) if (Ao[c] > Ao[cMax]) cMax = c;
      let noveSmeti = 0;
      if (!jenDiagnoza && nK) {
        const podil = volby.podilSmeti >= 0 ? volby.podilSmeti : 0.001;
        const prah = podil * Ao[cMax];
        const placka = new Uint8Array(nK);
        let plochaPlacek = 0, plochaVse = 0;
        for (let c = 0; c < nK; c++) {
          plochaVse += Ao[c];
          if (!okrajuPred[c]) continue;
          otevrena[c] = okrajuPred[c] - zacelenoHran[c] > 0 ? 1 : 0;
          if (otevrena[c]) continue;
          const A = Ao[c] + Az[c], kompaktnost = A > 0 ? KOMPAKT * Math.abs(Vo[c] + Vz[c]) / Math.pow(A, 1.5) : 0;
          if (kompaktnost < PLACKA) { placka[c] = 1; bezZaplat[c] = 1; otevrena[c] = 1; if (c !== cMax) plochaPlacek += Ao[c]; }
          else if (volby.smeti !== false && Ao[c] < prah && (kompaktnost < PLACKA_MALA || Az[c] > PODIL_ZAPLATY * A)) { bezZaplat[c] = 1; otevrena[c] = 1; }
        }
        if (volby.smeti !== false) {
          // placka libovolné velikosti je smetí, ale jen když placky netvoří většinu modelu (nesvařená polévka)
          const iVelke = plochaPlacek <= 0.5 * plochaVse;
          for (let c = 0; c < nK; c++) {
            if (!okrajuPred[c] || c === cMax || !otevrena[c]) continue;
            if (Ao[c] < prah || (iVelke && placka[c])) { smeti[c] = 1; z.smeti++; noveSmeti++; }
          }
        }
      } else for (let c = 0; c < nK; c++) otevrena[c] = okrajuPred[c] > 0 ? 1 : 0;
      if (kolo > 0 || !noveSmeti || !zaceleneK.length) break;

      // druhé kolo: síť bez smetí a bez záplat, sousednost znovu
      let n = 0;
      for (let t = 0; t < nT0; t++) {
        if (smeti[komp[t]]) { z.smetiTroj++; continue; }
        T[n * 3] = T[t * 3]; T[n * 3 + 1] = T[t * 3 + 1]; T[n * 3 + 2] = T[t * 3 + 2];
        puv[n] = puv[t]; otoc[n] = otoc[t]; komp[n] = komp[t]; S.kompFyz[n] = S.kompFyz[t]; n++;
      }
      nT = nT0 = S.nT = n;
      S.nV = nVPredZacelenim; S.rohy = null; S.noveHrany = new Set();
      hr = sestavHrany(S.T, S.nT, S.nV);
      S.kruh = hr.kruh; S.pocet = hr.pocet;
    }
    /** Žije trojúhelník t ve výsledku? */
    const zije = t => { const c = komp[t]; return !smeti[c] && !(t >= nT0 && bezZaplat[c]); };

    // --- 7. orientace součástí ven; vnořené podle vztahu k té, ve které leží
    const otocK = new Uint8Array(nK), Vk = new Float64Array(nK);
    for (let c = 0; c < nK; c++) {
      if (smeti[c]) continue;
      const V = Vo[c] + (bezZaplat[c] ? 0 : Vz[c]), A = Ao[c] + (bezZaplat[c] ? 0 : Az[c]);
      // bez objemu (rovná ploška) rozhodne menší počet přetočených trojúhelníků
      if (Math.abs(V) <= 1e-9 * Math.pow(A, 1.5)) otocK[c] = nOt[c] * 2 > pocT[c] ? 1 : 0;
      else otocK[c] = V < 0 ? 1 : 0;
      Vk[c] = Math.abs(V);
    }
    vnoreni: {
      let zivych = 0, uzavrenych = 0;
      for (let c = 0; c < nK; c++) if (!smeti[c]) { zivych++; if (!otevrena[c] && Vk[c] > 0) uzavrenych++; }
      if (zivych < 2 || !uzavrenych || zivych > 2000 || typeof M.bodVSiti !== 'function') break vnoreni;
      const ob = new Float64Array(nK * 6);
      for (let c = 0; c < nK; c++) { ob[c * 6] = ob[c * 6 + 1] = ob[c * 6 + 2] = Infinity; ob[c * 6 + 3] = ob[c * 6 + 4] = ob[c * 6 + 5] = -Infinity; }
      const prvniT = new Int32Array(nK).fill(-1), pocZ = new Int32Array(nK);
      for (let t = 0; t < nT; t++) {
        if (!zije(t)) continue;
        const c = komp[t], o = c * 6;
        if (prvniT[c] < 0) prvniT[c] = t;
        pocZ[c]++;
        for (let k = 0; k < 3; k++) {
          const a = T[t * 3 + k] * 3;
          for (let s = 0; s < 3; s++) { const v = P[a + s]; if (v < ob[o + s]) ob[o + s] = v; if (v > ob[o + 3 + s]) ob[o + 3 + s] = v; }
        }
      }
      const uvnitrObalky = (c, p) => {
        for (let s = 0; s < 3; s++) if (ob[c * 6 + s] < ob[p * 6 + s] || ob[c * 6 + 3 + s] > ob[p * 6 + 3 + s]) return false;
        return true;
      };
      const sitK = new Map();
      const sitSoucasti = p => {
        let s = sitK.get(p);
        if (!s) {
          const i = new Uint32Array(pocZ[p] * 3);
          let o = 0;
          for (let t = 0; t < nT; t++) if (komp[t] === p && zije(t)) { i[o++] = T[t * 3]; i[o++] = T[t * 3 + 1]; i[o++] = T[t * 3 + 2]; }
          s = { poz: P, idx: i };
          sitK.set(p, s);
        }
        return s;
      };
      const rodic = new Int32Array(nK).fill(-1), hloubka = new Int32Array(nK);
      let prace = 0, vnorenych = 0;
      for (let c = 0; c < nK && prace < 5e7; c++) {
        if (smeti[c] || prvniT[c] < 0) continue;
        let q = null;
        for (let p = 0; p < nK; p++) {
          if (p === c || smeti[p] || otevrena[p] || !(Vk[p] > 0) || !uvnitrObalky(c, p)) continue;
          if (!q) { const t = prvniT[c] * 3, a = T[t] * 3, b = T[t + 1] * 3, d = T[t + 2] * 3; q = [(P[a] + P[b] + P[d]) / 3, (P[a + 1] + P[b + 1] + P[d + 1]) / 3, (P[a + 2] + P[b + 2] + P[d + 2]) / 3]; }
          prace += pocZ[p] + nT / 8;
          if (!M.bodVSiti(sitSoucasti(p), q)) continue;
          hloubka[c]++;
          if (rodic[c] < 0 || Vk[p] < Vk[rodic[c]]) rodic[c] = p;
        }
        if (rodic[c] >= 0) vnorenych++;
      }
      if (!vnorenych) break vnoreni;
      // smysl vůči rodiči podle vstupu: byla-li ve vstupu opačně než rodič (dutina), zůstane opačně
      const poradi = [];
      for (let c = 0; c < nK; c++) if (rodic[c] >= 0) poradi.push(c);
      poradi.sort((a, b) => hloubka[a] - hloubka[b]);
      const smysl = new Int8Array(nK).fill(1);
      for (const c of poradi) {
        const p = rodic[c];
        smysl[c] = smysl[p] * (Vin[c] < 0 ? -1 : 1) * (Vin[p] < 0 ? -1 : 1);
        if (smysl[c] < 0) otocK[c] ^= 1;
      }
    }
    hlas(0.85);

    if (jenDiagnoza) {
      let obracenych = 0;
      for (let t = 0; t < nT0; t++) if (otoc[t] ^ otocK[komp[t]]) obracenych++;
      const cista = diagHrany.otevrenych === 0 && diagHrany.nemanifoldnich === 0 && diagHrany.rozpornych === 0;
      return {
        vodotesna: nT0 > 0 && cista && z.degenerovanych === 0 && z.zdvojenych === 0 && z.neplatnych === 0,
        otevrenychHran: diagHrany.otevrenych, der: diagDer, nemanifoldnichHran: diagHrany.nemanifoldnich,
        rozpornychHran: diagHrany.rozpornych, degenerovanych: z.degenerovanych, zdvojenych: z.zdvojenych,
        neplatnych: z.neplatnych, casti: nK, obracenych, vrcholu: S.nV, trojuhelniku: nT0, tol: z.tol,
      };
    }

    // --- 8. výstup: jen živé trojúhelníky a použité vrcholy
    let nOut = 0;
    for (let t = 0; t < nT; t++) if (zije(t)) nOut++;
    const oIdx = new Uint32Array(nOut * 3), puvod = new Int32Array(nOut), novy = new Int32Array(S.nV).fill(-1);
    let nv = 0, o = 0, on = 0;
    const kZivy = new Uint8Array(nK);
    for (let t = 0; t < nT; t++) {
      if (!zije(t)) { if (t < nT0) z.smetiTroj++; continue; }
      const c = komp[t], ot = otocK[c];
      kZivy[c] = 1;
      let a = T[t * 3], b = T[t * 3 + (ot ? 2 : 1)], d = T[t * 3 + (ot ? 1 : 2)];
      if (novy[a] < 0) novy[a] = nv++;
      if (novy[b] < 0) novy[b] = nv++;
      if (novy[d] < 0) novy[d] = nv++;
      oIdx[o++] = novy[a]; oIdx[o++] = novy[b]; oIdx[o++] = novy[d];
      if (t < nT0) { puvod[on] = puv[t]; if (otoc[t] ^ ot) z.otoceno++; }
      else { puvod[on] = -1; z.pridanoTroj++; }
      on++;
    }
    P = S.P;
    const oPoz = new Float32Array(nv * 3);
    for (let v = 0; v < S.nV; v++) {
      const m = novy[v];
      if (m < 0) continue;
      oPoz[m * 3] = P[v * 3]; oPoz[m * 3 + 1] = P[v * 3 + 1]; oPoz[m * 3 + 2] = P[v * 3 + 2];
    }
    // díry, jejichž záplata se zahodila (placka, smetí), se nepočítají jako zacelené
    for (const c of zaceleneK) if (!smeti[c] && !bezZaplat[c]) z.zaceleno++;
    for (let c = 0; c < nK; c++) if (kZivy[c]) z.casti++;
    const vysl = { poz: oPoz, idx: oIdx };
    hlas(0.92);
    const kon = sestavHrany(oIdx, nOut, nv), hrany = spoctiHrany(oIdx, nOut, kon.kruh, kon.pocet);
    z.vrcholuPo = nv; z.trojPo = nOut;
    z.otevrenychHran = hrany.otevrenych; z.nemanifoldnichHran = hrany.nemanifoldnich; z.rozpornychHran = hrany.rozpornych;
    // stejná podmínka jako M.zkontrolujSit (každá orientovaná hrana jednou a její protějšek jednou), jen bez Map
    z.vodotesna = nOut > 0 && hrany.otevrenych === 0 && hrany.nemanifoldnich === 0 && hrany.rozpornych === 0;
    z.objem = M.objemSite(vysl);
    hlas(1);
    return { sit: vysl, zprava: z, puvod };
  }

  // ------------------------------------------------------------ veřejné funkce
  /** Opraví síť {poz, idx} (idx smí chybět = polévka z STL; pole obyčejná i typovaná). Vstup nemění.
      volby:
        tol         tolerance svaření v mm; výchozí max(1e-6 · úhlopříčka obálky, 5e-7 · největší |souřadnice|),
                    tj. 0,1 µm u stomilimetrového modelu – nad šumem float32, hluboko pod čímkoli tisknutelným;
                    0 = svařit jen bitově shodné vrcholy,
        zacelit     true – zacelovat díry,
        maxDira     Infinity – největší počet hran díry, která se ještě zacelí,
        smeti       true – zahazovat otevřené útržky bez objemu,
        podilSmeti  0,001 – útržek je „malý“, má-li plochu pod tímto podílem plochy největší součásti,
        prubeh      f(podíl 0–1).
      Smetí je jen součást, která byla před zacelením otevřená a zároveň: je malá a nejde uzavřít, po zacelení
      nemá objem nebo by ji z většiny tvořila záplata; anebo je to placka (rovná ploška, po zacelení nulový
      objem) jakékoli velikosti – pokud placky netvoří většinu modelu.
      Největší součást a součásti uzavřené už na vstupu se nezahazují nikdy.
      Vrací { sit: {poz: Float32Array, idx: Uint32Array}, zprava, puvod }:
        zprava = { vrcholuPred, trojPred, vrcholuPo, trojPo, svareno, degenerovanych, zdvojenych, neplatnych,
                   otoceno, rozstepeno, zaceleno, pridanoTroj, nezacelenychDer, smeti, smetiTroj,
                   nemanifoldnichHran, rozpornychHran, otevrenychHran, casti, vodotesna, objem, tol },
        puvod  = Int32Array: index vstupního trojúhelníku pro každý výstupní, −1 = záplata (kvůli barvám). */
  M.opravSit = function (sit, volby = {}) {
    return proved(sit, volby || {}, false);
  };

  /** Rychlá diagnóza bez opravy (po svaření a vyřazení vadných trojúhelníků):
      { vodotesna, otevrenychHran, der, nemanifoldnichHran, rozpornychHran, degenerovanych, zdvojenych,
        neplatnych, casti, obracenych, vrcholu, trojuhelniku, tol }.
      der = počet okrajových smyček, casti = souvislé části, obracenych = kolik trojúhelníků by oprava přetočila. */
  M.diagnozaSite = function (sit, volby = {}) {
    return proved(sit, { tol: volby && volby.tol }, true);
  };

  const cislo = n => Math.round(n).toLocaleString('cs');
  const sklon = (n, jedna, dve, pet) => (n === 1 ? jedna : n >= 2 && n <= 4 ? dve : pet);

  /** Krátká česká věta o tom, co oprava udělala a jak dopadla. */
  M.popisOpravy = function (zprava) {
    const z = zprava || {};
    if (!z.trojPo) return z.trojPred ? 'Po opravě nezbyl žádný trojúhelník – síť se opravit nedá.' : 'Síť je prázdná, není co opravovat.';
    const casti = [];
    if (z.zaceleno > 0) {
      let t = `${sklon(z.zaceleno, 'zacelena', 'zaceleny', 'zaceleno')} ${cislo(z.zaceleno)} ${sklon(z.zaceleno, 'díra', 'díry', 'děr')}`;
      const p = z.pridanoTroj;
      if (p > 0) t += ` (${sklon(p, 'přidán', 'přidány', 'přidáno')} ${cislo(p)} ${sklon(p, 'trojúhelník', 'trojúhelníky', 'trojúhelníků')})`;
      casti.push(t);
    }
    if (z.svareno > 0) casti.push(`${sklon(z.svareno, 'sloučen', 'sloučeny', 'sloučeno')} ${cislo(z.svareno)} ${sklon(z.svareno, 'vrchol', 'vrcholy', 'vrcholů')}`);
    const vadnych = (z.degenerovanych || 0) + (z.zdvojenych || 0) + (z.neplatnych || 0);
    if (vadnych > 0) casti.push(`${sklon(vadnych, 'vyřazen', 'vyřazeny', 'vyřazeno')} ${cislo(vadnych)} ${sklon(vadnych, 'vadný trojúhelník', 'vadné trojúhelníky', 'vadných trojúhelníků')}`);
    if (z.otoceno > 0) casti.push(`${sklon(z.otoceno, 'přetočen', 'přetočeny', 'přetočeno')} ${cislo(z.otoceno)} ${sklon(z.otoceno, 'trojúhelník', 'trojúhelníky', 'trojúhelníků')}`);
    if (z.smeti > 0) casti.push(`${sklon(z.smeti, 'zahozen', 'zahozeny', 'zahozeno')} ${cislo(z.smeti)} ${sklon(z.smeti, 'útržek', 'útržky', 'útržků')}`);
    let text = casti.join(', ');
    if (text) text = text[0].toUpperCase() + text.slice(1) + '. ';
    if (z.vodotesna) return text + (casti.length ? 'Síť je teď uzavřená.' : 'Síť je v pořádku, nebylo co opravovat.');
    const vady = [];
    if (z.otevrenychHran > 0) vady.push(`${cislo(z.otevrenychHran)} ${sklon(z.otevrenychHran, 'otevřená hrana', 'otevřené hrany', 'otevřených hran')}`);
    if (z.nemanifoldnichHran > 0) vady.push(`${cislo(z.nemanifoldnichHran)} ${sklon(z.nemanifoldnichHran, 'nemanifoldní hrana', 'nemanifoldní hrany', 'nemanifoldních hran')}`);
    if (z.rozpornychHran > 0) vady.push(`${cislo(z.rozpornychHran)} ${sklon(z.rozpornychHran, 'hrana', 'hrany', 'hran')} s rozpornou orientací`);
    return text + 'Síť stále není uzavřená' + (vady.length ? ` (${vady.join(', ')})` : '') + '.';
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
