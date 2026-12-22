/* Modelář 3D – spojky v řezu: rozdělené těleso dostane rovnou kolíky s dírami, díry na šrouby nebo rybinu
   (bez DOM, jde v node; potřebuje jadro/upravy.js, jadro/prurez.js, jadro/spoje.js).

   M.rezProSpojky(sit, rovina) → pomocník řezu: obrys v souřadnicích roviny a hloubka materiálu na obě strany.
   M.mistaSpojek(rez, volby)   → místa [[u, v], …] co nejdál od sebe, s odstupem od okraje a s dostatkem materiálu.
   M.rozdelSeSpojkami(dok, id, rovina, mezera, volby, rez) → {dok, ids, volne, info}.
   volby: typ 'koliky' | 'volne' | 'srouby' | 'rybina', prumer, hloubka (kolík nebo rybina do dílu), vule (na stranu),
     pocet (0 = automaticky), mista (vlastní, přebijí počet), velikost ('M3'…), zavit 'vlozka' | 'samorez',
     sirka, uhel, smer 'u' | 'v' (rybina).
   Díl „kladný“ (směr normály) nese díry, „záporný“ (u vodorovného řezu spodní) kolíky nebo pero – oba se tisknou
   řeznou plochou tak, že nic nevisí ve vzduchu. Výsledek zůstává parametrický (skupiny polovina + spojky). */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const V = THREE.Vector3, PI = Math.PI;
  const zaokr = (x, d = 1e6) => { const r = Math.round(x * d) / d; return r === 0 ? 0 : r; };
  const STENA = 1.2;                                     // nejmenší stěna kolem díry a za jejím dnem (mm)
  const AXIALNI = 0.5;                                   // o kolik je díra hlubší než kolík

  /** Obrys řezu a hloubka materiálu. hloubka(u, v, strana) = vzdálenost od roviny k povrchu na dané straně (±1),
      0 = bod mimo materiál. odstup(u, v) = vzdálenost od obrysu (záporná venku). */
  M.rezProSpojky = function (sit, rovina) {
    const prurez = M.prurezSite(sit, rovina), { puvod, osy } = prurez.rovina || M.rovinaPrurezu(rovina);
    const [U, W, N] = osy, p = sit.poz, idx = sit.idx, nt = idx.length / 3;
    const kontury = prurez.obrysy.map(o => [o.vnejsi, ...o.otvory]);
    // trojúhelníky promítnuté do roviny, rozdělené do buněk – paprsek podél normály pak zkouší jen pár z nich
    const uvn = new Float64Array(p.length);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, nMax = 0;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i] - puvod[0], y = p[i + 1] - puvod[1], z = p[i + 2] - puvod[2];
      const a = x * U[0] + y * U[1] + z * U[2], b = x * W[0] + y * W[1] + z * W[2];
      uvn[i] = a; uvn[i + 1] = b; uvn[i + 2] = x * N[0] + y * N[1] + z * N[2];
      if (a < u0) u0 = a; if (a > u1) u1 = a; if (b < v0) v0 = b; if (b > v1) v1 = b; if (uvn[i + 2] > nMax) nMax = uvn[i + 2];
    }
    const G = Math.max(1, Math.min(128, Math.round(Math.sqrt(nt / 2)))), du = (u1 - u0) / G || 1, dv = (v1 - v0) / G || 1;
    const bunky = new Map(), kam = (x, a, d) => Math.max(0, Math.min(G - 1, Math.floor((x - a) / d)));
    for (let t = 0; t < nt; t++) {
      const [a, b, c] = [idx[t * 3] * 3, idx[t * 3 + 1] * 3, idx[t * 3 + 2] * 3];
      const i0 = kam(Math.min(uvn[a], uvn[b], uvn[c]), u0, du), i1 = kam(Math.max(uvn[a], uvn[b], uvn[c]), u0, du);
      const j0 = kam(Math.min(uvn[a + 1], uvn[b + 1], uvn[c + 1]), v0, dv), j1 = kam(Math.max(uvn[a + 1], uvn[b + 1], uvn[c + 1]), v0, dv);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * G + i; let q = bunky.get(k); if (!q) bunky.set(k, q = []); q.push(t); }
    }
    const usecky = [];
    for (const k of kontury.flat()) for (let i = 0; i < k.length; i++) { const a = k[i], b = k[(i + 1) % k.length]; usecky.push([a[0], a[1], b[0], b[1]]); }
    const uvnitr = (x, y) => { let s = false; for (const [a, b, c, d] of usecky) if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) s = !s; return s; };
    const odstup = (x, y) => {
      let m = Infinity;
      for (const [a, b, c, d] of usecky) {
        const ex = c - a, ey = d - b, l = ex * ex + ey * ey, t = l > 0 ? Math.max(0, Math.min(1, ((x - a) * ex + (y - b) * ey) / l)) : 0;
        const q = (x - a - t * ex) ** 2 + (y - b - t * ey) ** 2;
        if (q < m) m = q;
      }
      return (uvnitr(x, y) ? 1 : -1) * Math.sqrt(m);
    };
    const hloubka = (x, y, strana) => {
      if (!uvnitr(x, y)) return 0;
      // drobné vychýlení: paprsek přesně hranou dvou trojúhelníků by mohl oba minout
      x += 1.7e-5; y += 2.3e-5;
      let m = Infinity;
      for (const t of bunky.get(kam(y, v0, dv) * G + kam(x, u0, du)) || []) {
        const [a, b, c] = [idx[t * 3] * 3, idx[t * 3 + 1] * 3, idx[t * 3 + 2] * 3];
        const d = (uvn[b + 1] - uvn[c + 1]) * (uvn[a] - uvn[c]) + (uvn[c] - uvn[b]) * (uvn[a + 1] - uvn[c + 1]);
        if (Math.abs(d) < 1e-12) continue;
        const l1 = ((uvn[b + 1] - uvn[c + 1]) * (x - uvn[c]) + (uvn[c] - uvn[b]) * (y - uvn[c + 1])) / d;
        const l2 = ((uvn[c + 1] - uvn[a + 1]) * (x - uvn[c]) + (uvn[a] - uvn[c]) * (y - uvn[c + 1])) / d;
        if (l1 < 0 || l2 < 0 || l1 + l2 > 1) continue;
        const n = (l1 * uvn[a + 2] + l2 * uvn[b + 2] + (1 - l1 - l2) * uvn[c + 2]) * strana;
        if (n > 1e-4 && n < m) m = n;
      }
      return isFinite(m) ? m : 0;
    };
    /** Nejmenší hloubka pod kruhem poloměru r. */
    const hloubkaKruhu = (x, y, r, strana) => {
      let m = hloubka(x, y, strana);
      for (let i = 0; i < 8 && m > 0; i++) m = Math.min(m, hloubka(x + r * Math.cos(i * PI / 4), y + r * Math.sin(i * PI / 4), strana));
      return m;
    };
    const o = { u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity };
    for (const k of kontury) for (const [x, y] of k[0]) { o.u0 = Math.min(o.u0, x); o.u1 = Math.max(o.u1, x); o.v0 = Math.min(o.v0, y); o.v1 = Math.max(o.v1, y); }
    return { kontury, prurez, rovina: { puvod, osy: [U, W, N] }, odstup, uvnitr, hloubka, hloubkaKruhu, obalka: o, nMax };
  };

  // ------------------------------------------------------------ rozměry spojek
  /** Skutečné rozměry šroubu pro spojku: díra pro hlavu, sevřený materiál, závit v druhém díle. */
  function rozmerySroubu(v) {
    const p = { velikost: v.velikost || 'M3', druh: 'zahloubena', delka: 100, vule: Math.max(0.1, v.vule) }, r = M.rozmeryDiry(p), d = M.udajeZavitu(p).d;
    const z = M.rozmeryDiry({ velikost: p.velikost, druh: v.zavit === 'samorez' ? 'samorez' : 'vlozka', vule: 0 });
    const vlozka = v.zavit !== 'samorez';
    return { d, hlava: r.hloubka, rHlavy: r.R, svirani: Math.max(3, 1.2 * d), rZavitu: z.r, delkaZavitu: vlozka ? z.vlozka + 1.5 : 2.5 * d, vlozka };
  }
  /** Poloměr a potřebná hloubka spojky na obou stranách řezu: {r, plus, minus, nejmensi}. */
  function naroky(v) {
    if (v.typ === 'srouby') {
      const s = rozmerySroubu(v);
      return { r: Math.max(s.rHlavy, s.rZavitu), plus: s.svirani + s.hlava, minus: s.delkaZavitu + 0.8, pevne: true };
    }
    return { r: v.prumer / 2 + v.vule, plus: v.hloubka + AXIALNI + STENA, minus: v.typ === 'volne' ? v.hloubka + AXIALNI + STENA : 1, pevne: false };
  }
  /** Hloubka kolíku, kterou místo snese (nejvýš žádaná), nebo 0, když se nevejde. */
  function hloubkaVMiste(rez, [x, y], v) {
    const n = naroky(v), a = rez.hloubkaKruhu(x, y, n.r, 1), b = rez.hloubkaKruhu(x, y, n.r, -1);
    if (n.pevne) return a >= n.plus - 1e-6 && b >= n.minus - 1e-6 ? 1 : 0;
    const h = Math.min(v.hloubka, a - AXIALNI - STENA, v.typ === 'volne' ? b - AXIALNI - STENA : b >= 1 ? Infinity : 0);
    return h >= Math.min(2, v.hloubka) ? h : 0;
  }
  M.hloubkaSpojkyVMiste = hloubkaVMiste;

  /** Kolik spojek dát samo: malý řez 2, velký 4; samostatné obrysy (nohy, ramena) každý aspoň jednu. */
  M.pocetSpojekAuto = function (rez) {
    const o = rez.obalka, a = Math.max(o.u1 - o.u0, o.v1 - o.v0), b = Math.min(o.u1 - o.u0, o.v1 - o.v0);
    return Math.min(12, Math.max(a > 70 && b > 35 ? 4 : 2, rez.kontury.length));
  };

  /** Místa pro spojky: co nejdál od sebe, celé v materiálu. Vrací {mista, rMax} (rMax = největší poloměr, který by se vešel). */
  M.mistaSpojek = function (rez, v) {
    const n = naroky(v), okraj = n.r + STENA, o = rez.obalka, pocet = v.pocet > 0 ? Math.round(v.pocet) : M.pocetSpojekAuto(rez);
    if (!rez.kontury.length) return { mista: [], rMax: 0 };
    const mrizka = krok => {
      const b = [], nu = Math.max(1, Math.ceil((o.u1 - o.u0) / krok)), nv = Math.max(1, Math.ceil((o.v1 - o.v0) / krok));
      // mřížka souměrná podle středu obrysu (u souměrného dílu vyjdou souměrná i místa)
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
        const x = (o.u0 + o.u1) / 2 + (i - nu / 2) * krok, y = (o.v0 + o.v1) / 2 + (j - nv / 2) * krok, d = rez.odstup(x, y);
        if (d > 0) b.push([x, y, d]);
      }
      return b;
    };
    const plocha = Math.max(1e-6, (o.u1 - o.u0) * (o.v1 - o.v0));
    const body = mrizka(Math.max(Math.sqrt(plocha / 3000), Math.max(o.u1 - o.u0, o.v1 - o.v0) / 300, 0.05));
    const rMax = Math.max(0, body.reduce((m, b) => Math.max(m, b[2]), 0) - STENA);
    const vhodne = body.filter(b => b[2] >= okraj - 1e-6), vyber = [], cx = (o.u0 + o.u1) / 2, cy = (o.v0 + o.v1) / 2;
    const vzdalenost = b => Math.min(...vyber.map(q => Math.hypot(q[0] - b[0], q[1] - b[1])));
    // nejdřív jen místa, kam se vejde celá hloubka; chybí-li pak spojky, i místa s kratším kolíkem
    for (const zkratit of [false, true]) {
      let kand = vhodne.slice();
      for (let zkousek = 0; kand.length && vyber.length < pocet && zkousek < 400; zkousek++) {
        // první nejdál od středu (jediná co nejblíž středu), další nejdál od už vybraných; při shodě s větším odstupem od okraje
        let b = null, naj = -Infinity;
        for (const q of kand) {
          const odStredu = Math.hypot(q[0] - cx, q[1] - cy);
          const h = pocet === 1 ? q[2] - 0.2 * odStredu : (vyber.length ? vzdalenost(q) : odStredu) + 0.05 * Math.min(q[2], 3 * okraj);
          if (h > naj + 1e-9) { naj = h; b = q; }
        }
        if (vyber.length && vzdalenost(b) < 2 * n.r + 2) break;
        const h = hloubkaVMiste(rez, b, v);
        if (h > 0 && (n.pevne || zkratit || h >= v.hloubka - 1e-6)) vyber.push([zaokr(b[0], 1e3), zaokr(b[1], 1e3)]);
        kand = kand.filter(q => q !== b);
      }
    }
    return { mista: vyber, rMax };
  };

  // ------------------------------------------------------------ rybina
  /** Rozměry a poloha rybiny v řezu; smer 'u' | 'v' = kudy se díly nasouvají. Vyhodí českou chybu, když se nevejde. */
  M.rybinaVRezu = function (rez, v) {
    const o = rez.obalka, podelU = v.smer !== 'v', delka = podelU ? o.u1 - o.u0 : o.v1 - o.v0, napric = podelU ? o.v1 - o.v0 : o.u1 - o.u0;
    const c = [(o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2], tg = Math.tan((v.uhel || 15) * PI / 180);
    const sirka = v.sirka > 0 ? v.sirka : Math.round(Math.max(3, Math.min(0.35 * napric, 40)) * 2) / 2;
    const hore = sirka / 2 + v.hloubka * tg + v.vule;
    if (2 * hore + 2 * STENA > napric) throw new Error(`rybina široká ${M.mm(2 * hore, 1)} mm se do řezu ${M.mm(napric, 1)} mm nevejde – zmenši šířku, hloubku nebo rozevření, případně otoč směr nasouvání`);
    // materiál nad perem po celé délce (vzorky uvnitř řezu)
    let min = Infinity, vMaterialu = 0;
    for (let i = 0; i <= 24; i++) for (const k of [-1, 0, 1]) {
      const a = -delka / 2 + delka * (0.5 + i) / 25, b = k * hore * 0.98, x = c[0] + (podelU ? a : b), y = c[1] + (podelU ? b : a);
      if (!rez.uvnitr(x, y)) continue;
      vMaterialu++;
      min = Math.min(min, rez.hloubka(x, y, 1));
    }
    if (vMaterialu < 12) throw new Error('uprostřed řezu není dost materiálu pro rybinu – zvol jiný směr nasouvání nebo kolíky');
    if (min < v.hloubka + v.vule + STENA) throw new Error(`nad rybinou by nezbyla stěna (materiálu je tam jen ${M.mm(min, 1)} mm) – zmenši hloubku nebo posuň řez`);
    return { stred: c, delka, sirka, podelU };
  };

  // ------------------------------------------------------------ rozdělení
  M.rozdelSeSpojkami = function (dok, id, rovina, mezera, v, rez) {
    const zdroj = M.najdiUzel(dok, id);
    if (!zdroj || zdroj.zamceno) return { dok, ids: [], volne: [], info: '' };
    if (zdroj.role === 'dira') throw new Error('spojky jdou jen do tělesa, ne do díry');
    v = Object.assign({ prumer: 6, hloubka: 8, vule: 0.2, uhel: 15, smer: 'u', velikost: 'M3', zavit: 'vlozka', pocet: 0 }, v);
    const { puvod, osy } = rez.rovina, [U, W, N] = osy.map(o => new V(...o)), n = N;
    const bod = (x, y, z = 0) => new V(...puvod).addScaledVector(U, x).addScaledVector(W, y).addScaledVector(n, z);
    let mista = [], hloubky = [];
    if (v.typ !== 'rybina') {
      mista = Array.isArray(v.mista) ? v.mista : M.mistaSpojek(rez, v).mista;
      hloubky = mista.map(m => hloubkaVMiste(rez, m, v));
      if (!mista.length) throw new Error('do řezu se žádná spojka nevejde – zmenši průměr nebo hloubku');
      if (hloubky.some(h => !(h > 0))) throw new Error('některá spojka by vyšla z materiálu ven – přesuň ji nebo zmenši');
    }
    const ryb = v.typ === 'rybina' ? M.rybinaVRezu(rez, v) : null;
    const r = M.rozdelRovinou(dok, id, rovina, 0);
    if (r.ids.length !== 2) return { dok, ids: [], volne: [], info: '' };
    let [a, z] = r.ids.map(i => M.najdiUzel(r.dok, i));

    const otoc = smer => new THREE.Quaternion().setFromUnitVectors(new V(0, 0, 1), smer);
    /** Díl s počátkem (z = 0) v bodě b a osou Z ve směru q. */
    const dil = (druh, param, role, b, q, nazev) => {
      const u = M.novyUzel(druh, { param, role, nazev, barva: zdroj.barva, rotace: M.rotaceZQuat(q), poloha: [0, 0, 0] });
      const st = new V(...u.stred).applyQuaternion(q);
      return M.normalizujUzel(Object.assign({}, u, { poloha: b.clone().add(st).toArray().map(x => zaokr(x)) }));
    };
    const doA = [], doZ = [], volne = [];
    let info = '';
    const qn = otoc(n), qm = otoc(n.clone().negate()), dira = 2 * v.vule + v.prumer;
    if (v.typ === 'koliky' || v.typ === 'volne') {
      mista.forEach(([x, y], i) => {
        const h = hloubky[i], cis = mista.length > 1 ? ' ' + (i + 1) : '';
        doA.push(dil('kolik', { prumer: dira, delka: h + AXIALNI + 1, konce: 'zadny', srazeni: 0 }, 'dira', bod(x, y, -1), qn, 'Díra kolíku' + cis));
        if (v.typ === 'koliky') {
          const koren = Math.min(2, rez.hloubkaKruhu(x, y, v.prumer / 2, -1) * 0.6);
          doZ.push(dil('kolik', { prumer: v.prumer, delka: h + koren, konce: 'horni', srazeni: Math.min(0.8, v.prumer / 6) }, 'teleso', bod(x, y, -koren), qn, 'Kolík' + cis));
        } else {
          doZ.push(dil('kolik', { prumer: dira, delka: h + AXIALNI + 1, konce: 'zadny', srazeni: 0 }, 'dira', bod(x, y, 1), qm, 'Díra kolíku' + cis));
          volne.push(M.novyUzel('kolik', { param: { prumer: v.prumer, delka: zaokr(2 * h, 100), konce: 'oba', srazeni: Math.min(0.8, v.prumer / 6) }, nazev: 'Kolík' + cis, barva: zdroj.barva }));
        }
      });
      info = v.typ === 'volne' ? `Kolíky: ${mista.length} · leží vedle tělesa na desce` : `Kolíky: ${mista.length}`;
    } else if (v.typ === 'srouby') {
      const s = rozmerySroubu(v);
      const delky = [];
      mista.forEach(([x, y], i) => {
        const cis = mista.length > 1 ? ' ' + (i + 1) : '', t = rez.hloubkaKruhu(x, y, s.rHlavy, 1), dole = rez.hloubkaKruhu(x, y, s.rZavitu, -1);
        // hlava co nejblíž povrchu, ale sevře nejvýš 4 průměry šroubu; zbytek nad ní je jen přístup pro klíč
        const svirani = Math.max(s.svirani, Math.min(t - s.hlava, 4 * s.d));
        doA.push(dil('diraSroub', { velikost: v.velikost, druh: 'zahloubena', delka: svirani + s.hlava, vule: Math.max(0.1, v.vule) }, 'dira', bod(x, y), qn, 'Díra pro šroub' + cis));
        const vnejsi = rez.nMax;                          // kudy musí šroubovák ven (nejvyšší povrch tělesa)
        if (vnejsi > svirani + s.hlava + 0.4) doA.push(dil('kolik', { prumer: 2 * s.rHlavy, delka: vnejsi + 1 - svirani - s.hlava, konce: 'zadny', srazeni: 0 }, 'dira', bod(x, y, svirani + s.hlava), qn, 'Přístup k hlavě' + cis));
        const dz = Math.min(dole - 0.8, s.delkaZavitu + (s.vlozka ? 3 : s.d));
        doZ.push(dil('diraSroub', { velikost: v.velikost, druh: s.vlozka ? 'vlozka' : 'samorez', delka: dz, vule: 0 }, 'dira', bod(x, y, -dz), qn, (s.vlozka ? 'Díra pro vložku' : 'Předvrt') + cis));
        delky.push(svirani + dz - 0.5);
      });
      const max = Math.min(...delky), nej = [4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 50, 60].filter(l => l <= max).pop();
      info = `Šrouby: ${mista.length}` + (nej ? ` · ${v.velikost} × ${nej} mm (válcová hlava)` : '');
    } else if (v.typ === 'rybina') {
      // osa Y dílu = směr nasouvání, Z = normála
      const Y = ryb.podelU ? U : W, X = new V().crossVectors(Y, n), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, n));
      const spol = { sirka: ryb.sirka, vyska: v.hloubka, uhel: v.uhel }, koren = Math.min(1, Math.max(0.2, rez.hloubka(ryb.stred[0], ryb.stred[1], -1) * 0.5 || 1));
      const b = bod(ryb.stred[0], ryb.stred[1]);
      // pero = původní těleso ∩ hranol (konce pera přesně kopírují povrch); drážka je delší a o vůli větší
      const hranol = dil('rybina', Object.assign({ delka: ryb.delka + 2, koren, vule: 0 }, spol), 'teleso', b, q, 'Hranol rybiny');
      const kopie = Object.assign(M.noveIdHluboko(zdroj), { skryto: false });
      const d0 = M.pridejUzly(M.novyDokument(), [hranol, kopie]), g = M.seskupUzly(d0, [hranol.id, kopie.id], { nazev: 'Pero rybiny', operace: 'prunik' });
      doZ.push(M.srovnejObalkuSkupiny(M.najdiUzel(g.dok, g.id)));
      doA.push(dil('rybina', Object.assign({ delka: ryb.delka + 20, koren: 1, vule: v.vule }, spol), 'dira', b, q, 'Drážka rybiny'));
      info = `Rybina ${M.mm(ryb.sirka, 1)} mm · díly se nasouvají ze strany`;
    }
    const pripoj = (g, casti) => {
      if (!casti.length) return g;
      const d0 = M.pridejUzly(M.novyDokument(), [g, ...casti]), s = M.seskupUzly(d0, d0.uzly.map(x => x.id), { nazev: g.nazev });
      return M.normalizujUzel(Object.assign({}, M.najdiUzel(s.dok, s.id), { barva: zdroj.barva }));
    };
    a = pripoj(a, doA); z = pripoj(z, doZ);
    // odsunout díl, který je výš (stejně jako M.rozdelRovinou)
    const odsun = (g, k) => M.normalizujUzel(Object.assign({}, g, { poloha: g.poloha.map((x, i) => zaokr(x + n.getComponent(i) * k)) }));
    if (n.z < -1e-6) z = odsun(z, -mezera); else a = odsun(a, mezera);
    // volné kolíky nastojato na desku vedle tělesa
    if (volne.length) {
      const ob = M.obalkaVice([a, z]), kr = v.prumer + 4;
      volne.forEach((k, i) => { volne[i] = M.normalizujUzel(Object.assign({}, k, { poloha: [zaokr(ob.max[0] + 5 + v.prumer / 2), zaokr(ob.min[1] + v.prumer / 2 + i * kr), k.rozmer[2] / 2] })); });
    }
    const uzly = [];
    for (const x of r.dok.uzly) uzly.push(x.id === r.ids[0] ? a : x.id === r.ids[1] ? z : x);
    return { dok: Object.assign({}, dok, { uzly: uzly.concat(volne) }), ids: [a.id, z.id], volne: volne.map(x => x.id), info };
  };

  if (typeof module !== 'undefined') module.exports = M;
})(MDL);
