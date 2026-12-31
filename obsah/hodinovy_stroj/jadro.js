/* ============================================================
   Hodinový stroj – jádro návrhu (bez DOM, běží i v node). Obrysy dělá geometrie.js.

   SCHEMA, VYCHOZI, PREDVOLBY, normalizuj(vstup) → {p, hlaseni}
   postav(p) → model: perioda, dvojice, kola (obrys, výřezy, hřídel, vrstva, převod), krok, rozmístění, platiny, kyvadlo, pohon, kontroly, kusovník
   stav(M, t) → natočení všech hřídelů a kotvy v čase t (s)
   hledejChod, hledejRuckove – celočíselné počty zubů · kyvadlo – fyzické kyvadlo · tihove – g podle šířky a výšky
   Perioda se nezadává: vychází přesně z počtů zubů, T = 3600 · n2 · n3 / (N · z2 · z3), a délka kyvadla se dopočítá k ní.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined', G = uzel ? require('./geometrie.js') : window.HSTROJ_G, { PI, TAU, ST } = G;
  const f = (x, d = 1) => (Number.isFinite(x) ? (Math.round(x * 10 ** d) / 10 ** d).toFixed(d).replace(/\.?0+$/, m => (d ? '' : m)).replace('.', ',').replace(/^-(?=0*,?0*$)/, '').replace('-', '−') : '–');

  /* ---------- parametry: [klíč, skupina, popis, min, max, krok, jednotka, výchozí, nápověda] ---------- */
  const SCHEMA = [
    ['N', 'chod', 'Zuby krokového kola', 20, 60, 1, '', 30, ''],
    ['z3', 'chod', 'Mezikolo', 24, 140, 1, 'z', 60, ''],
    ['n3', 'chod', 'Pastorek kroku', 6, 20, 1, 'z', 8, ''],
    ['z2', 'chod', 'Minutové kolo', 24, 140, 1, 'z', 64, ''],
    ['n2', 'chod', 'Pastorek mezikola', 6, 20, 1, 'z', 8, ''],
    ['m', 'chod', 'Modul chodu', 1, 5, 0.1, 'mm', 2.5, ''],
    ['strana', 'chod', 'Mezikolo leží', [[1, 'vpravo'], [-1, 'vlevo']], 0, 0, '', 1, ''],
    ['druh', 'krok', 'Druh kroku', [['graham', 'klidový (Graham)'], ['zpetny', 'zpětný (kotva s rázem)']], 0, 0, '', 'graham', ''],
    ['R', 'krok', 'Poloměr kola', 20, 120, 1, 'mm', 55, ''],
    ['rozpeti', 'krok', 'Kotva přes', 'rozpeti', 0, 0, 'zubů', 7, ''],
    ['amplituda', 'krok', 'Výchylka kyvadla ±', 1, 10, 0.1, '°', 3.5, ''],
    ['zdvih', 'krok', 'Zdvih čelisti', 0.8, 8, 0.1, '°', 3, 'o kolik stupňů kotvu pootočí jeden impuls'],
    ['zamek', 'krok', 'Klid (zámek)', 0.2, 3, 0.1, '°', 1, 'jen klidový krok: jak hluboko zub dopadne na klidovou plochu'],
    ['pad', 'krok', 'Volný pád', 0.3, 4, 0.1, '°', 1.6, 'vůle kola mezi puštěním a dopadem dalšího zubu'],
    ['plocha', 'krok', 'Ploška špičky', 0.2, 2.5, 0.1, 'mm', 0.6, ''],
    ['sklon', 'krok', 'Sklon čela zubu', 2, 20, 1, '°', 10, 'klidový krok dopředu, zpětný dozadu'],
    ['tyc', 'kyvadlo', 'Tyč', [['smrk', 'smrk'], ['buk', 'buk'], ['dub', 'dub'], ['jasan', 'jasan'], ['ocel', 'ocel'], ['mosaz', 'mosaz'], ['hlinik', 'hliník'], ['invar', 'invar'], ['uhlik', 'uhlíková trubka (plná)']], 0, 0, '', 'smrk', ''],
    ['tycS', 'kyvadlo', 'Šířka tyče', 3, 40, 0.5, 'mm', 16, ''],
    ['tycT', 'kyvadlo', 'Tloušťka tyče', 2, 25, 0.5, 'mm', 8, ''],
    ['cocka', 'kyvadlo', 'Tvar závaží kyvadla', [['cocka', 'čočka'], ['kotouc', 'kotouč']], 0, 0, '', 'cocka', ''],
    ['cockaD', 'kyvadlo', 'Průměr čočky', 30, 250, 1, 'mm', 110, ''],
    ['cockaM', 'kyvadlo', 'Hmotnost čočky', 0.05, 10, 0.05, 'kg', 0.8, ''],
    ['ulozeni', 'kyvadlo', 'Čočka sedí na matici', [['spodek', 'spodním okrajem'], ['stred', 'středem']], 0, 0, '', 'spodek', 'opřená spodkem se teplem roztáhne nahoru a zčásti vyrovná prodloužení tyče'],
    ['zavit', 'kyvadlo', 'Stoupání matice', 0.25, 3, 0.05, 'mm', 0.8, 'M5 má 0,8 mm'],
    ['sirka', 'kyvadlo', 'Zeměpisná šířka', 0, 90, 0.1, '°', 50, ''],
    ['vyska', 'kyvadlo', 'Nadmořská výška', 0, 5000, 10, 'm', 300, ''],
    ['z1', 'pohon', 'Hnací kolo', 30, 140, 1, 'z', 60, ''],
    ['n1', 'pohon', 'Pastorek minutové hřídele', 6, 24, 1, 'z', 10, ''],
    ['m1', 'pohon', 'Modul pohonu', 1.5, 6, 0.1, 'mm', 3, ''],
    ['natah', 'pohon', 'Natahování', [['buben', 'buben s rohatkou, klíčem'], ['huygens', 'nekonečný provaz (Huygens)']], 0, 0, '', 'buben', ''],
    ['buben', 'pohon', 'Poloměr bubnu', 10, 60, 1, 'mm', 20, ''],
    ['snura', 'pohon', 'Průměr provazu', 0.8, 6, 0.1, 'mm', 2.5, ''],
    ['draha', 'pohon', 'Dráha závaží', 200, 3000, 10, 'mm', 1000, 'o kolik může závaží klesnout'],
    ['kladka', 'pohon', 'Zavěšení', [[1, 'přímo'], [2, 'přes volnou kladku']], 0, 0, '', 1, 'kladka zdvojnásobí dobu chodu a potřebuje dvojnásobné závaží'],
    ['zavazi', 'pohon', 'Závaží', 0.2, 30, 0.1, 'kg', 5, ''],
    ['prumZav', 'pohon', 'Průměr závaží', 30, 120, 1, 'mm', 60, ''],
    ['protizav', 'pohon', 'Protizávaží', 0.05, 8, 0.05, 'kg', 1, 'napíná provaz, aby na kladkách neprokluzoval'],
    ['treni', 'pohon', 'Tření provazu v drážce', 0.1, 0.8, 0.05, '', 0.25, 'odhad pro bavlněný provaz na dřevě; drážka 50°'],
    ['ucinnost', 'pohon', 'Účinnost soukolí', 10, 90, 1, '%', 40, 'odhad: dřevěné zuby a čepy'],
    ['Q', 'pohon', 'Jakost kyvadla Q', 50, 20000, 50, '', 600, 'odhad: kolikrát pomaleji než za kyv se vytratí energie; skutečnou změříte dokýváním'],
    ['nc', 'ruckove', 'Minutový pastorek', 6, 30, 1, 'z', 10, ''],
    ['zm', 'ruckove', 'Střídavé kolo', 12, 90, 1, 'z', 30, ''],
    ['nm', 'ruckove', 'Střídavý pastorek', 6, 30, 1, 'z', 8, ''],
    ['zh', 'ruckove', 'Hodinové kolo', 12, 120, 1, 'z', 32, ''],
    ['mr', 'ruckove', 'Modul', 1, 4, 0.1, 'mm', 2.2, ''],
    ['cifernik', 'ruckove', 'Průměr číselníku', 80, 600, 5, 'mm', 340, ''],
    ['prstenec', 'ruckove', 'Číselník jako', [['ano', 'prstenec (je vidět stroj)'], ['ne', 'plný kotouč']], 0, 0, '', 'ano', ''],
    ['cislice', 'ruckove', 'Číslice', [['rimske', 'římské'], ['arabske', 'arabské'], ['carky', 'jen čárky']], 0, 0, '', 'rimske', ''],
    ['tK', 'dily', 'Tloušťka kol', 3, 20, 0.5, 'mm', 6, ''],
    ['presah', 'dily', 'Přesah pastorku', 0, 8, 0.5, 'mm', 2, 'o kolik je pastorek na každé straně širší než kolo'],
    ['mezera', 'dily', 'Mezera mezi vrstvami', 1, 12, 0.5, 'mm', 3, ''],
    ['tP', 'dily', 'Tloušťka platin', 4, 30, 0.5, 'mm', 10, ''],
    ['platina', 'dily', 'Tvar platin', [['skelet', 'skeletové'], ['plna', 'plné desky']], 0, 0, '', 'skelet', ''],
    ['hridel', 'dily', 'Průměr hřídelí', 2, 12, 0.5, 'mm', 5, ''],
    ['ramen', 'dily', 'Ramena kol', 0, 10, 1, '', 5, '0 = plná kola'],
    ['vule', 'dily', 'Vůle v zubech', 0.05, 1.2, 0.05, 'mm', 0.6, 'na obvodu roztečné kružnice; chodu nevadí, závaží tlačí zuby pořád k jedné straně'],
    ['podil', 'dily', 'Šířka zubu pastorku', 30, 50, 1, '%', 42, 'podíl z rozteče; zbytek dostane zub kola'],
    ['frez', 'dily', 'Průměr frézy', 0.5, 8, 0.1, 'mm', 2, 'zaoblení vnitřních rohů; pro lupínkovou pilku a laser menší'],
    ['skrin', 'skrin', 'Skříň', [['stojaci', 'stojací, uzavřená'], ['nastenna', 'nástěnná, uzavřená'], ['budka', 'budka – kyvadlo a závaží visí pod ní']], 0, 0, '', 'stojaci', ''],
    ['tS', 'skrin', 'Tloušťka desek', 12, 30, 0.5, 'mm', 18, ''],
    ['vuleS', 'skrin', 'Volno kolem stroje', 10, 100, 1, 'mm', 25, 'od nejširšího místa po každé straně; kyvadlo se počítá v plném rozkyvu'],
    ['sokl', 'skrin', 'Výška soklu', 0, 400, 5, 'mm', 100, ''],
  ];
  const SKUPINY = [['chod', '⚙️ Soukolí chodu'], ['krok', '⚓ Krok'], ['kyvadlo', '🕰️ Kyvadlo'], ['pohon', '🪨 Závaží a pohon'], ['ruckove', '🕛 Ručky a číselník'], ['dily', '🪵 Díly a platiny'], ['skrin', '🗄️ Skříň']];
  const VYCHOZI = { nazev: 'Hodinový stroj' }; for (const s of SCHEMA) VYCHOZI[s[0]] = s[7];
  /** Výchozí hodnoty první verze stránky: staré odkazy ukládaly jen rozdíly proti nim. */
  const VYCHOZI_V1 = { pad: 1.2, vule: 0.35, zavazi: 3.5 };
  const PREDVOLBY = [
    { id: 'sekundove', nazev: 'Sekundové s klidovým krokem', popis: 'perioda 2 s, metrové kyvadlo, sekundová ručka', p: {} },
    { id: 'zpetne', nazev: 'Nástěnné se zpětným krokem', popis: 'perioda 1,5 s, kyvadlo přes půl metru', p: { druh: 'zpetny', z2: 80, n2: 8, z3: 64, n3: 8, m: 2, R: 50, amplituda: 4, zdvih: 4, sklon: 8, cockaD: 90, cockaM: 0.6, tycS: 12, tycT: 6, cifernik: 260, z1: 60, n1: 10, m1: 2.8, zavazi: 3.5 } },
    { id: 'pulsekundove', nazev: 'Půlsekundové', popis: 'perioda 1 s, kyvadlo čtvrt metru, jemné zuby', p: { z2: 84, n2: 7, z3: 70, n3: 7, N: 30, m: 1.9, R: 42, cockaD: 70, cockaM: 0.4, tycS: 10, tycT: 5, amplituda: 4, zdvih: 3.2, cifernik: 220, z1: 60, n1: 10, m1: 2.6, tK: 5, hridel: 3, frez: 1, mr: 2, zavazi: 2, plocha: 0.4, pad: 1.3, tP: 9 } },
    { id: 'tydenni', nazev: 'Týdenní chod', popis: 'natažení jednou za týden, volná kladka a velký převod', p: { z1: 108, n1: 9, m1: 2.2, buben: 16, snura: 2, kladka: 2, draha: 900, zavazi: 14, ucinnost: 45, Q: 1000, cifernik: 340 } },
    { id: 'velke', nazev: 'Velké dřevěné kusy', popis: 'modul 4, snadná výroba na pásové pile a lupínkovce', p: { m: 3.6, m1: 4.2, R: 80, tK: 10, presah: 3, mezera: 4, tP: 15, hridel: 8, mr: 3, cifernik: 470, frez: 3, plocha: 1, buben: 26, snura: 3.5, cockaD: 150, cockaM: 1.6, tycS: 22, tycT: 10, zavazi: 7.5, sklon: 10 } },
    { id: 'huygens', nazev: 'Nekonečný provaz', popis: 'natahuje se tahem za provaz a hodiny přitom jdou dál', p: { natah: 'huygens', buben: 24, snura: 4, zavazi: 11, protizav: 2.2, draha: 600 } },
  ];

  /** Rozumné rozpětí kotvy (celé číslo m; kotva sahá přes m + ½ zubu) podle počtu zubů: polovina úhlu 30–64°. */
  const rozpetiMoznosti = N => { const v = []; for (let m = 2; m < N / 2; m++) { const g = (m + 0.5) * 180 / N; if (g >= 32 && g <= 64) v.push(m); } return v; };
  function normalizuj(vst) {
    const p = {}, hlaseni = []; vst = vst && typeof vst === 'object' ? vst : {};
    p.nazev = String(vst.nazev ?? VYCHOZI.nazev).slice(0, 80);
    for (const [k, , popis, mn, mx, kr, , vy] of SCHEMA) {
      let x = vst[k]; if (x == null || x === '') { p[k] = vy; continue; }
      if (Array.isArray(mn)) { const n = mn.find(q => String(q[0]) === String(x)); p[k] = n ? n[0] : vy; if (!n) hlaseni.push(`${popis}: neznámá hodnota, použita výchozí`); continue; }
      x = typeof x === 'number' ? x : parseFloat(String(x).replace(',', '.')); if (!Number.isFinite(x)) { p[k] = vy; hlaseni.push(`${popis}: není číslo, použita výchozí hodnota`); continue; }
      if (mn === 'rozpeti') { p[k] = Math.round(x); continue; }
      const o = Math.min(mx, Math.max(mn, kr === 1 && !['mm', '°', '%', 'm'].includes(SCHEMA.find(s => s[0] === k)[6]) ? Math.round(x) : x)); if (Math.abs(o - x) > 1e-9) hlaseni.push(`${popis}: upraveno na ${f(o, 2)}`); p[k] = o;
    }
    const mo = rozpetiMoznosti(p.N); if (!mo.includes(p.rozpeti)) { const n = mo.reduce((a, b) => (Math.abs(b - p.rozpeti) < Math.abs(a - p.rozpeti) ? b : a)); if (vst.rozpeti != null) hlaseni.push(`Kotva: rozpětí upraveno na ${n},5 zubu`); p.rozpeti = n; }
    return { p, hlaseni };
  }

  /* ---------- hledání počtů zubů ---------- */
  const nsd = (a, b) => (b ? nsd(b, a % b) : a);
  const perioda = p => 3600 * p.n2 * p.n3 / (p.N * p.z2 * p.z3);
  /** Dvojice kol z2/n2 · z3/n3 pro cílovou periodu T. presne = jen kombinace dávající T přesně (celočíselně). */
  function hledejChod({ N, T, tol = 0.01, nMin = 7, nMax = 12, zMin = 36, zMax = 96, presne = false, max = 40 }) {
    const v = [];
    for (let n2 = nMin; n2 <= nMax; n2++) for (let n3 = nMin; n3 <= nMax; n3++) {
      const cil = 3600 * n2 * n3 / (N * T);
      for (let z2 = Math.max(zMin, Math.ceil(cil / zMax) - 1); z2 <= zMax; z2++) {
        const x = cil / z2; if (x < zMin - 1) break;
        for (const z3 of new Set([Math.floor(x + 1e-9), Math.ceil(x - 1e-9)])) {
          if (z3 < zMin || z3 > zMax || z3 > z2 + n2 - 8) continue;   // větší mezikolo by zavadilo o minutovou hřídel
          const Ts = 3600 * n2 * n3 / (N * z2 * z3), od = Ts / T - 1; if (Math.abs(od) > (presne ? 1e-12 : tol)) continue;
          const lov = (nsd(z2, n2) === 1) + (nsd(z3, n3) === 1);
          v.push({ N, z2, n2, z3, n3, T: Ts, odchylka: Math.abs(od) < 1e-12 ? 0 : od, kyvu: 7200 / Ts, lov, soucet: z2 + z3, cena: Math.abs(od) * 2000 + (z2 + z3) / 12 + Math.abs(n2 - n3) * 0.8 + Math.abs(z2 / n2 - z3 / n3) * 0.6 - lov * 0.8 - (Math.abs(od) < 1e-12 ? 4 : 0) + (n2 < 8) * 2 + (n3 < 8) * 2 });
        }
      }
    }
    v.sort((a, b) => a.cena - b.cena); const vid = new Set(), r = [];
    for (const q of v) { const k = [q.z2, q.n2, q.z3, q.n3].join(); if (vid.has(k)) continue; vid.add(k); r.push(q); if (r.length >= max) break; }
    return r;
  }
  /** Ručkové soukolí přesně 12 : 1 se stejným modulem obou dvojic (stejný součet zubů). */
  function hledejRuckove(nMin = 7, nMax = 18, zMax = 72) { const v = []; for (let nc = nMin; nc <= nMax; nc++) for (let nm = nMin; nm <= nMax; nm++) for (let zm = nc + 4; zm <= zMax; zm++) { const c = 12 * nc * nm; if (c % zm) continue; const zh = c / zm; if (zh > zMax || zh <= nm || nc + zm !== nm + zh) continue; v.push({ nc, zm, nm, zh, soucet: nc + zm }); } return v.sort((a, b) => a.soucet - b.soucet || a.nc - b.nc); }

  /* ---------- kyvadlo ---------- */
  // hustota (kg/m³, u dřeva orientační), délková teplotní roztažnost (1/K): dřevo podél vláken 3,1–4,5 · 10⁻⁶ (Wood Handbook FPL-GTR-190), kovy a kompozit běžné tabulkové hodnoty
  const MATERIALY = { smrk: [450, 3.8e-6, 1], buk: [700, 3.8e-6, 1], dub: [690, 3.8e-6, 1], jasan: [690, 3.8e-6, 1], ocel: [7850, 10.8e-6], mosaz: [8500, 19e-6], hlinik: [2700, 23.1e-6], invar: [8100, 1.2e-6], uhlik: [1600, -0.8e-6] };
  const ROZTAZ_COCKY = 19e-6;   // mosazná čočka
  /** Tíhové zrychlení: vzorec elipsoidu WGS84 + úbytek s nadmořskou výškou. */
  function tihove(sirka, vyska) { const s = Math.sin(sirka * ST) ** 2; return 9.7803253359 * (1 + 0.00193185265241 * s) / Math.sqrt(1 - 0.00669437999013 * s) - (1 - 1.39e-3 * s) * 3.0877e-6 * vyska + 7.2e-13 * vyska * vyska; }
  const kruhova = A => 1 + A * A / 16 + 11 * A ** 4 / 3072;   // prodloužení periody výchylkou (rad)
  const NAD = 20, POD = 45, ZA = 18;   // tyč přesahuje osu nahoru a čočku dolů (matice); ZA = o kolik je tyč za zadní platinou
  /** Perioda fyzického kyvadla, čočka středem ve vzdálenosti x (mm) od osy; o = {dT, vlh} ohřátí ve °C a poměrné prodloužení tyče vlhkostí. */
  function periodaFyz(p, x, g, o = {}) {
    const [ro, al] = MATERIALY[p.tyc], rt = 1 + al * (o.dT || 0) + (o.vlh || 0), rc = 1 + ROZTAZ_COCKY * (o.dT || 0), rb = p.cockaD / 2;
    const L1 = (o.x0 ?? x) + rb + POD, mt = ro * p.tycS * p.tycT * (L1 + NAD) * 1e-9;
    const a = -NAD * rt / 1000, b = L1 * rt / 1000, It = mt * (a * a + a * b + b * b) / 3, St = mt * (a + b) / 2;   // tyč jako úsečka
    const xs = (p.ulozeni === 'spodek' ? (x + rb) * rt - rb * rc : x * rt) / 1000, r = rb * rc / 1000, Ic = p.cockaM * (xs * xs + (p.cocka === 'kotouc' ? 0.5 : 1 / 3) * r * r);   // čočka: tloušťka klesá parabolou k okraji → I = m r²/3
    return { T: TAU * Math.sqrt((It + Ic) / (g * (St + p.cockaM * xs))) * kruhova(p.amplituda * ST), mt, I: It + Ic, S: St + p.cockaM * xs, L1 };
  }
  function kyvadlo(p, T) {
    const g = tihove(p.sirka, p.vyska), A = p.amplituda * ST, T0 = T / kruhova(A), Lt = g * (T0 / TAU) ** 2 * 1000, rb = p.cockaD / 2;
    let a = rb + 12, b = Lt * 1.6 + 200; const chyba = periodaFyz(p, a, g).T > T; let x = null;
    if (!chyba) { for (let i = 0; i < 60; i++) { const c = (a + b) / 2; if (periodaFyz(p, c, g).T < T) a = c; else b = c; } x = (a + b) / 2; }
    if (x == null) return { chyba: true, g, Lt };
    const z = periodaFyz(p, x, g), den = o => -86400 * (periodaFyz(p, x, g, Object.assign({ x0: x }, o)).T / T - 1);
    const matice = -86400 * (periodaFyz(p, x + p.zavit, g, { x0: x }).T / T - 1), E = z.S * g * (1 - Math.cos(A));
    return { chyba: false, g, Lt, x, rb, delkaTyce: z.L1 + NAD, mTyce: z.mt, matice, teplo1: den({ dT: 1 }), teplo10: den({ dT: 10 }), vlhkost: MATERIALY[p.tyc][2] ? [den({ vlh: 0.001 * 5 / 30 }), den({ vlh: 0.002 * 5 / 30 })] : null, E, ztrata: PI * E / p.Q, vychylkaMm: (x + rb) * Math.sin(A), vychylka: 86400 * (kruhova(A) / kruhova(A + 0.5 * ST) - 1), I: z.I };
  }

  /* ---------- rozmístění os a vrstev ---------- */
  const r2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function postav(vstup) {
    const { p, hlaseni } = normalizuj(vstup), M = { p, hlaseni, kontroly: [] }, o = { vule: p.vule, podil: p.podil / 100, frez: p.frez }, ko = (stav, text, detail) => M.kontroly.push({ stav, text, detail: detail || '' });
    M.T = perioda(p); M.kyvu = 7200 / M.T; M.minuta = M.sekundovka = 60 * p.n2 * p.n3 === p.z2 * p.z3;   // krokové kolo se otočí přesně za 60 s
    const Pc = M.P1 = G.par(p.z1, p.n1, p.m1, o), P2 = M.P2 = G.par(p.z2, p.n2, p.m, o), P3 = M.P3 = G.par(p.z3, p.n3, p.m, o);
    const mr2 = p.mr * (p.nc + p.zm) / (p.nm + p.zh), R1 = M.R1 = G.par(p.zm, p.nc, p.mr, o), R2 = M.R2 = G.par(p.zh, p.nm, mr2, o); M.mr2 = mr2;
    const K = M.krok = G.krok({ N: p.N, R: p.R, druh: p.druh, rozpeti: p.rozpeti, amplituda: p.amplituda, zdvih: p.zdvih, zamek: p.zamek, pad: p.pad, plocha: p.plocha, sklon: p.sklon, frez: p.frez, naboj: p.hridel / 2 + 11 });

    /* vrstvy (z od vnitřní strany zadní platiny dopředu) */
    const tp = p.tK + 2 * p.presah, mz = p.mezera, V = M.vrstvy = { tp };
    V.krok = mz + tp / 2; V.mezi = V.krok + tp + mz; V.hnaci = V.mezi + tp + mz; V.minut = V.hnaci + tp + mz;
    const hu = p.natah === 'huygens', previs = hu ? 2 : p.kladka, otacek = p.draha * previs / (TAU * (p.buben + p.snura / 2)), sirK = Math.ceil(2.6 * p.snura + 5), rozK = Math.max(36, sirK + 4), tR = p.tK, celo = 3;   // sirK, rozK = šířka kladky a rozteč obou kladek (= průměr kladky na závaží)
    const sirB = hu ? rozK + sirK - celo : Math.ceil((otacek + 1.5) * p.snura * 1.08 + 2);   // hloubka bubnu, u nekonečného provazu obou kladek
    M.pohon = { otacek, sirB, tR, celo, rCelo: p.buben + Math.max(5, 2 * p.snura), huygens: hu, previs, sirK, rozK };
    const zadBuben = V.hnaci - p.tK / 2 - 0.5 - tR - sirB - celo, posunV = Math.max(0, mz - zadBuben); V.hnaci += posunV; V.minut += posunV;
    /* pohon za hnacím kolem, odpředu: buben = rohatka (na bubnu), buben, čelo; nekonečný provaz = hnací kladka na kole, natahovací kladka, její rohatka */
    { const z1 = V.hnaci - p.tK / 2 - 0.5, zk = z1 - tR - sirB - celo; V.poh = hu ? { hnaci: [z1 - sirK, z1], natah: [zk + tR, zk + tR + sirK], rohatka: [zk, zk + tR], lana: [z1 - sirK / 2, zk + tR + sirK / 2], stred: (z1 + zk + tR) / 2 } : { rohatka: [z1 - tR, z1], buben: [z1 - tR - sirB, z1 - tR], celo: [zk, zk + celo], lana: [z1 - tR - sirB / 2], stred: z1 - tR - sirB / 2 }; }
    V.H = V.minut + tp / 2 + mz; V.ruc1 = V.H + p.tP + mz + tp / 2; V.ruc2 = V.ruc1 + tp / 2 + p.tK / 2 + 1; V.cif = V.ruc2 + tp / 2 + 3; V.tCif = 4; V.konec = V.cif + V.tCif + 14; V.sekunda = V.cif + V.tCif + 2.5;   // sekundová ručka leží těsně nad číselníkem, hodinová (+4 až +6) a minutová (+8 až +10) přes její hřídel přejíždějí

    /* osy: 0 buben, 1 minutová (střed číselníku), 2 mezikolo, 3 krokové kolo, 4 kotva, 5 střídavé kolo */
    const a1 = Pc.a, a2 = P2.a, a3 = P3.a, rh = p.hridel / 2, vul = 3, Rroh = p.buben + 14;
    const prvky = O => {
      const L = [], kot = (n, i, r, z0, z1, x) => L.push(Object.assign({ n, i, x: O[i][0], y: O[i][1], r, z0, z1 }, x));
      const vr = (z, t) => [z - t / 2, z + t / 2];
      kot('hnací kolo', 0, Pc.kolo.ra, ...vr(V.hnaci, p.tK), { d: 'a' }); kot(hu ? 'kladky provazu' : 'buben', 0, M.pohon.rCelo, V.hnaci - p.tK / 2 - 0.5 - tR - sirB - celo, V.hnaci - p.tK / 2); kot('rohatka se západkou', 0, Rroh + 22, V.poh.rohatka[0], V.poh.rohatka[1] + 0.5);
      kot('pastorek minutové hřídele', 1, Pc.past.ra, ...vr(V.hnaci, tp), { d: 'a' }); kot('minutové kolo', 1, P2.kolo.ra, ...vr(V.minut, p.tK), { d: 'b' });
      kot('pastorek mezikola', 2, P2.past.ra, ...vr(V.minut, tp), { d: 'b' }); kot('mezikolo', 2, P3.kolo.ra, ...vr(V.mezi, p.tK), { d: 'c' });
      kot('pastorek kroku', 3, P3.past.ra, ...vr(V.mezi, tp), { d: 'c' }); kot('krokové kolo', 3, p.R, ...vr(V.krok, p.tK), { d: 'k' }); kot('kotva', 4, K.dosah, ...vr(V.krok, tp), { d: 'k', kotva: 1 });
      if (O[5]) { kot('střídavé kolo', 5, R1.kolo.ra, ...vr(V.ruc1, p.tK), { d: 'r' }); kot('střídavý pastorek', 5, R2.past.ra, ...vr(V.ruc2, tp), { d: 's' }); kot('minutový pastorek', 1, R1.past.ra, ...vr(V.ruc1, tp), { d: 'r' }); kot('hodinové kolo', 1, R2.kolo.ra, ...vr(V.ruc2, p.tK), { d: 's' }); }
      const zC = V.cif + V.tCif;
      kot('hřídel bubnu', 0, rh + 1.5, -p.tP, hu ? V.H + p.tP : zC); kot('minutová hřídel', 1, rh, -p.tP, V.konec); kot('hřídel mezikola', 2, rh, -p.tP, V.H + p.tP); kot('hřídel krokového kola', 3, rh, -p.tP, M.sekundovka ? V.sekunda : V.H + p.tP); kot('hřídel kotvy', 4, rh, -p.tP - 25, V.H + p.tP);
      if (O[5]) kot('čep střídavého kola', 5, rh, V.H, V.ruc2 + tp / 2);
      return L;
    };
    const zabira = { a: [0, 1], b: [1, 2], c: [2, 3], r: [1, 5], s: [1, 5] }, hr = q => /hřídel( |$)|^čep/.test(q.n) && !q.d;   // hřídel protikusu leží uvnitř pastorku, se kterým kolo zabírá
    const kolize = L => {   // nejmenší volný prostor mezi díly na různých osách, které se kryjí v hloubce
      const v = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
        const A = L[i], B = L[j]; if (A.i === B.i || (A.d && A.d === B.d) || Math.min(A.z1, B.z1) - Math.max(A.z0, B.z0) <= 0.01 || (hr(A) && (zabira[B.d] || []).includes(A.i)) || (hr(B) && (zabira[A.d] || []).includes(B.i))) continue;
        if (A.kotva || B.kotva) { const kt = A.kotva ? A : B, x = A.kotva ? B : A, P = [kt.x, kt.y]; let d = Infinity; for (const al of [-K.A, 0, K.A]) { const po = G.posun(K.kotvaV(al), P[0], P[1] - K.D); d = Math.min(d, (G.uvnitr([x.x, x.y], po) ? -1 : 1) * G.odObrysu([x.x, x.y], po)); } v.push({ a: kt.n, b: x.n, m: d - x.r }); }
        else v.push({ a: A.n, b: B.n, m: Math.hypot(A.x - B.x, A.y - B.y) - A.r - B.r });
      }
      return v.sort((x, y) => x.m - y.m);
    };
    const osy = (e, s) => { const c = (a2 * a2 - a3 * a3 + e * e) / (2 * e), h = Math.sqrt(Math.max(0, a2 * a2 - c * c)); return [[0, -a1], [0, 0], [s * h, c], [0, e], [0, e + K.D]]; };
    let nej = null; for (let e = Math.max(Math.abs(a2 - a3) + 0.5, p.R * 0.6); e <= a2 + a3 - 0.01; e += 1) { const O = osy(e, p.strana), k = kolize(prvky(O)), q = k[0].m; if (!nej || q > nej.q) nej = { e, q, O }; if (q >= vul) break; }
    if (!nej) nej = { e: a2 + a3, O: osy(a2 + a3, p.strana) };
    // střídavé kolo: směr s největší vůlí; mezikolo je ve hloubce jinde, rozhodují vyčnívající hřídele
    let ns = null; for (const u of [0, 180, 10, 170, -10, 190, 20, 160, -20, 200, 30, 150, -30, 210, 40, 140, -40, 220, 55, 125, -55, 235]) { const O = nej.O.concat([G.pol(R1.a, u * ST)]), q = Math.min(vul, kolize(prvky(O))[0].m) - (Math.sign(O[5][0]) === p.strana ? 0.3 : 0) - Math.abs(Math.sin(u * ST)) * 0.2; if (!ns || q > ns.q + 1e-9) ns = { u, q, O }; }
    const O = M.osy = ns.O.map(q => [Math.round(q[0] * 1000) / 1000, Math.round(q[1] * 1000) / 1000]); M.roztece = { a1, a2, a3, D: K.D, ar: R1.a, ar2: R2.a, e: nej.e };
    M.rSek = Math.min(30, 0.66 * p.cifernik / 2 - O[3][1] - 2, 0.32 * O[3][1]); M.sekundovka = M.minuta && M.rSek >= 12;   // malý ciferník se musí vejít pod dvanáctku
    const pr = M.prvky = prvky(O); M.kolize = kolize(pr);

    /* převody hřídelů: natočení (proti směru hodin) = k · theta, theta = natočení krokového kola po směru hodin */
    const k3 = -1, k2 = p.n3 / p.z3, k1 = -k2 * p.n2 / p.z2, k0 = -k1 * p.n1 / p.z1, k5 = -k1 * p.nc / p.zm, kH = -k5 * p.nm / p.zh; M.prevody = [k0, k1, k2, k3, null, k5]; M.kHod = kH;
    const kola = M.kola = [], sm = (i, j) => Math.atan2(O[j][1] - O[i][1], O[j][0] - O[i][0]);
    const kolo = (id, nazev, dv, i, k, z, t, faze, x) => { const q = Object.assign({ id, nazev, z: dv.z, m: dv.m, dv, i, k, zs: z, t, faze, b: dv.b, vyrezy: [], otvor: p.hridel }, x); kola.push(q); return q; };
    const dvojice = M.dvojice = [];
    function zaber(A, B, P, id) { const chi = sm(A.i, B.i), s = Math.sign(A.k); A.faze = 0; B.faze = G.natoceniHnaneho(A.z, B.z, 0, chi, s, P.vule, B.dv.r); dvojice.push({ id, A, B, P, chi, hnaciKolo: A.dv === P.kolo }); }
    const naboj = Math.max(p.hridel / 2 + 7, 11), venec = d => Math.max(5, 2.2 * d.m), rz = d => d.rf - venec(d), sirR = d => Math.max(7, Math.min(16, 0.13 * d.r + 3));
    const odl = (q, r0) => { q.vyrezy = G.vyrezy(r0 ?? naboj, rz(q.dv), p.ramen, sirR(q.dv), Math.max(2.5, p.frez / 2)); return q; };
    const zap = M.rohatka = rohatka(Rroh, p.frez);
    const c1 = odl(kolo('z1', 'Hnací kolo', Pc.kolo, 0, k0, V.hnaci, p.tK), hu ? undefined : Math.hypot(...zap.cep) + 8); if (!hu) c1.dirky = [[...zap.cep, 2]];   // čep západky Ø 4 jako v západce a v platině
    const c2 = kolo('n1', 'Pastorek minutové hřídele', Pc.past, 1, k1, V.hnaci, tp), c3 = odl(kolo('z2', 'Minutové kolo', P2.kolo, 1, k1, V.minut, p.tK));
    const c4 = kolo('n2', 'Pastorek mezikola', P2.past, 2, k2, V.minut, tp), c5 = odl(kolo('z3', 'Mezikolo', P3.kolo, 2, k2, V.mezi, p.tK)), c6 = kolo('n3', 'Pastorek kroku', P3.past, 3, k3, V.mezi, tp);
    const c7 = kolo('nc', 'Minutový pastorek', R1.past, 1, k1, V.ruc1, tp), c8 = odl(kolo('zm', 'Střídavé kolo', R1.kolo, 5, k5, V.ruc1, p.tK)), c9 = kolo('nm', 'Střídavý pastorek', R2.past, 5, k5, V.ruc2, tp), c10 = odl(kolo('zh', 'Hodinové kolo', R2.kolo, 1, kH, V.ruc2, p.tK), Math.max(naboj, p.hridel / 2 + 11));
    c7.otvor = p.hridel + 4; c10.otvor = p.hridel + 9;   // hodinová trubka obíhá kolem minutové
    zaber(c1, c2, Pc, 'pohon'); zaber(c3, c4, P2, 'chod1'); zaber(c5, c6, P3, 'chod2'); zaber(c7, c8, R1, 'ruc1'); zaber(c9, c10, R2, 'ruc2');
    M.krokKolo = { id: 'kr', nazev: 'Krokové kolo', b: K.kolo, vyrezy: G.vyrezy(naboj, K.Rf - Math.max(5, 0.1 * p.R), p.ramen, Math.max(6, 0.11 * p.R), Math.max(2.5, p.frez / 2)), otvor: p.hridel, zs: V.krok, t: p.tK, i: 3 };
    M.kotva = { id: 'ko', nazev: 'Kotva', b: K.kotva, otvor: p.hridel, zs: V.krok, t: tp, i: 4 };

    /* platiny */
    { const R = p.cifernik / 2, kr = p.hridel / 2 + 4, y = O[0][1]; M.klic = !hu && y > -R + 6 && -y + kr > (p.prstenec === 'ano' ? R * 0.66 : 0) ? { x: 0, y, r: kr } : null; }   // otvor na klíč v číselníku
    M.platiny = platiny(M, prvky(O)); M.cifernik = { r: p.cifernik / 2 }; M.vlozky = vlozky(M);

    /* kyvadlo, pohon */
    const ky = M.kyvadlo = kyvadlo(p, M.T), po = M.pohon, rEf = (p.buben + p.snura / 2) / 1000;
    po.hodNaOtacku = p.z1 / p.n1; po.hodin = otacek * po.hodNaOtacku; po.zaDen = 24 / po.hodNaOtacku * TAU * rEf * 1000 / previs;
    const mz0 = hu ? p.protizav : 0; po.tah = (p.zavazi - mz0) * ky.g / previs;   // síla, která opravdu otáčí hnacím kolem
    po.moment = po.tah * rEf; po.silaZubu = po.moment / (Pc.kolo.r / 1000); po.Ekyv = (p.zavazi - mz0) * ky.g * (po.zaDen / 1000) / (86400 / (M.T / 2)) * p.ucinnost / 100;
    po.momentKroku = po.moment * (p.n1 / p.z1) * (p.n2 / p.z2) * (p.n3 / p.z3) * p.ucinnost / 100; po.silaSpicky = po.momentKroku / (p.R / 1000);
    M.snese = snese(M.krok, M.T);
    if (!ky.chyba) { po.rezerva = Math.max(0, po.Ekyv / ky.ztrata); po.potreba = mz0 + ky.ztrata / (ky.g * (po.zaDen / 1000) / (86400 / (M.T / 2)) * p.ucinnost / 100); po.rozkyv = Math.max(K.A, K.A * Math.sqrt(po.rezerva)); po.nejvic = mz0 + (po.potreba - mz0) * (M.snese / K.A) ** 2; }
    if (hu) { po.prilnavost = Math.exp(p.treni * PI / Math.sin(25 * ST)); po.minProtizav = p.zavazi / po.prilnavost; }   // Eulerův vztah pro opásání půl kladky, drážka 50°
    po.natahKlic = otacek * 2;   // odhad: dvě sekundy na otáčku klíče
    const ohyb = (F, d, t) => 6 * F * (d.ha + d.hf) / (t * (d.s * 0.95) ** 2); po.sigma = Math.max(ohyb(po.silaZubu, Pc.kolo, p.tK), ohyb(po.silaZubu, Pc.past, tp));
    M.vyskaZavazi = Math.max(60, p.zavazi * 1e6 / (7.85 * PI * p.prumZav ** 2 / 4));   // ocelová tyč
    { // kde závaží visí a kam klesne (y = horní hrana tělesa, x a z = osa)
      const rl = p.buben + p.snura / 2, rk = hu ? po.rozK / 2 : p.buben, nad = previs === 2 ? 2 * rk + 8 : 0, spodek = Math.min(M.platiny.bb[1] - 16, O[0][1] - Pc.kolo.ra), y = Math.min(M.platiny.bb[1] - 60, spodek - 15 - nad, p.skrin === 'budka' ? Math.min(spodek, -p.cifernik / 2) - p.vuleS - p.tS - 16 - nad : 0), rp = Math.max(8, Math.min(20, Math.floor(2 * rl - p.prumZav / 2 - 4))), hp = Math.max(40, p.protizav * 1e6 / (7.85 * PI * rp * rp));
      const na = w => V.poh.buben[0] + w * p.snura * 1.08, z0 = hu ? V.poh.stred : na(1.5), z1 = hu ? V.poh.stred : na(1.5 + otacek), pul = q => (previs === 2 && !hu ? (q + V.poh.stred) / 2 : q);   // provaz se po bubnu posouvá: plný končí vpředu, odvinutý vzadu
      const Q = M.zavesy = { r: p.prumZav / 2, h: M.vyskaZavazi, x: hu || previs === 1 ? -rl : -rl - rk, z: V.poh.stred, zHore: pul(z1), zDole: pul(z0), y, yDole: y - p.draha, rk, konec: M.platiny.konec, protiz: hu ? { r: rp, h: hp, x: rl, y, yDole: y - p.draha } : null };
      // délka provazu od osy bubnu k závaží v nejnižší poloze; nekonečný provaz má čtyři větve a obepíná čtyři půlkladky
      const oy = O[0][1], c = Q.yDole + rk + 6, ob = TAU * rl; if (hu) { po.smycka = 2 * (oy - c) + 2 * (oy - Q.y - rk - 6) + ob + TAU * (rk + p.snura / 2); po.provaz = po.smycka + 200; } else po.provaz = previs === 2 ? oy - c + Q.konec[1] - c + PI * (rk + p.snura / 2) + 1.5 * ob + 200 : oy - Q.yDole + 1.5 * ob + 200; }

    kontroluj(M, ko, vul); M.kusovnik = kusovnik(M);
    return M;
  }

  /** Největší výchylka kyvadla (rad), při které kotva ještě nenarazí do kola: měří se průnik obrysů v krajních polohách. */
  function snese(K, T) {
    const ok = A => { for (const i of [-0.03, -0.01, 0.01]) for (const f0 of [0.25, 0.75]) { const s = K.stav((f0 + i) * T, T, A); if (G.prunikKroku(K, s.theta, s.alfa) > 0.03) return false; } return true; };
    if (!ok(K.A)) return K.A; let a = K.A, b = Math.min(20 * ST, K.A * 3); if (ok(b)) return b; for (let i = 0; i < 8; i++) { const c = (a + b) / 2; if (ok(c)) a = c; else b = c; } return a;
  }

  /* ---------- rohatka a západka ----------
     Provaz táhne buben proti směru hodin; strmé čelo zubu tlačí na západku připevněnou na hnacím kole. Při natahování (po směru) západka přeskakuje. */
  function rohatka(R, frez, Z = 16) {
    const Rr = R - 5.5, p = TAU / Z, pod = 8 * ST, b = [], rad = [];   // čelo podříznuté o 8°, aby západku vtahovalo
    const dno = Math.atan2(5.5 * Math.tan(pod), Rr);
    for (let i = 0; i < Z; i++) { b.push(G.pol(R, i * p)); rad.push(0); b.push(G.pol(Rr, i * p - dno)); rad.push(Math.min(frez / 2, 1)); }   // proti směru hodin: špička, hned za ní dno, pak pozvolný hřbet
    // místní osy západky: x = proti směru hodin podél obvodu, y = od středu; čelo zubu 0 je na úhlu 0
    const na = (x, y) => [y, x], C = na(-Math.tan(pod) * 3.7 + 0.08, Rr + 1.8), F = na(Math.tan(pod) * 2.2 + 0.08, R + 2.2), L = Math.max(30, R * 0.95), cep = na(L, R + 12.5), oko = 7;
    const body = [C, F].concat(G.kruh(oko, 40, cep[0], cep[1])); body.sort((a, c) => a[0] - c[0] || a[1] - c[1]);
    const kr = (o, a, c) => (a[0] - o[0]) * (c[1] - o[1]) - (a[1] - o[1]) * (c[0] - o[0]), d = [], h = [];
    for (const q of body) { while (d.length > 1 && kr(d[d.length - 2], d[d.length - 1], q) <= 0) d.pop(); d.push(q); } for (const q of body.slice().reverse()) { while (h.length > 1 && kr(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); }
    return { Z, R, Rr, b: G.zaobli(b, rad), zapadka: d.slice(0, -1).concat(h.slice(0, -1)), cep, oko, krokUhel: p };
  }

  /** Distanční trubičky na hřídelích: mezery mezi díly a platinami odzadu, poslední je o půl milimetru kratší (vůle na délku). */
  function vlozky(M) {
    const { p, vrstvy: V } = M, h = V.poh, k = p.tK / 2, q = V.tp / 2, r = (nazev, kusy, od = 0, do_ = V.H) => { const v = []; let z = od; for (const [a, b] of kusy.concat([[do_, do_]])) { const l = a - z - (a === do_ ? 0.5 : 0); if (l > 0.8) v.push(l); z = b; } return { nazev, delky: v }; };
    return [r('Hřídel bubnu', M.pohon.huygens ? [[h.rohatka[0], h.natah[1]], [h.hnaci[0], V.hnaci + k]] : [[h.celo[0], V.hnaci + k]]), r('Minutová hřídel', [[V.hnaci - q, V.hnaci + q], [V.minut - k, V.minut + k]]), r('Hřídel mezikola', [[V.mezi - k, V.mezi + k], [V.minut - q, V.minut + q]]), r('Hřídel krokového kola', [[V.krok - k, V.krok + k], [V.mezi - q, V.mezi + q]]), r('Hřídel kotvy', [[V.krok - q, V.krok + q]]), r('Čep střídavého kola', [], V.H + p.tP, V.ruc1 - k + 0.5)];
  }

  /* ---------- platiny ---------- */
  function platiny(M, prvky) {
    const { p, osy: O, krok: K } = M, zapC = M.pohon.huygens ? [O[0][0] + M.rohatka.cep[0], O[0][1] + M.rohatka.cep[1]] : null, rs = 6, okr = 12, uvn = prvky.filter(q => q.z0 < M.vrstvy.H && q.z1 > 0 && !/hřídel|čep/.test(q.n));
    const nahore = O[4][1] + 4, dole = O[0][1] - 0.62 * M.P1.kolo.ra, sl = [];
    for (const [y, s] of [[nahore, -1], [nahore, 1], [dole, -1], [dole, 1]]) { let x = y === dole ? p.buben + 26 : 34; for (let n = 0; n < 400; n++, x += 1) if (uvn.every(q => Math.hypot(s * x - q.x, y - q.y) > (q.kotva ? K.dosah : q.r) + rs + 4)) break; sl.push([s * x, y]); }
    const xh = Math.max(sl[1][0], -sl[0][0]), xd = Math.max(sl[3][0], -sl[2][0]); sl[0][0] = -xh; sl[1][0] = xh; sl[2][0] = -xd; sl[3][0] = xd;
    const bb = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of sl.concat(O)) { bb[0] = Math.min(bb[0], x); bb[1] = Math.min(bb[1], y); bb[2] = Math.max(bb[2], x); bb[3] = Math.max(bb[3], y); }
    const loz = p.hridel / 2 + 9, w = Math.max(9, p.tP * 0.85);
    // s volnou kladkou visí druhý konec provazu na čepu v zadní platině, na příčce mezi bubnem a levým dolním sloupkem; když je kladka moc velká, tak přímo na sloupku
    const xk = -(3 * p.buben + p.snura / 2), kon = !M.pohon.huygens && M.pohon.previs === 2 ? (xk - 20 < sl[2][0] ? sl[2].slice() : [xk, O[0][1] + (sl[2][1] - O[0][1]) * xk / sl[2][0]]) : null;
    const udelej = celni => {
      const cz = celni ? null : zapC, uz = [0, 1, 2, 3, 4].concat(celni ? [5] : []), tyce = [[0, 1], [1, 2], [1, 3], [2, 3], [3, 4]].concat(celni ? [[1, 5]] : []).map(([a, b]) => [O[a], O[b]]).concat([[sl[2], O[0]], [sl[3], O[0]], [sl[0], O[4]], [sl[1], O[4]], [sl[0], sl[2]], [sl[1], sl[3]]]);
      const pevne = [[O[1], [sl[0][0] + (sl[2][0] - sl[0][0]) * (O[4][1] - 0) / (O[4][1] - sl[2][1]), 0]], [O[1], [sl[1][0] + (sl[3][0] - sl[1][0]) * (O[4][1] - 0) / (O[4][1] - sl[3][1]), 0]]];
      let sm; if (p.platina === 'plna') { const e = 16, b = [bb[0] - e, bb[1] - e, bb[2] + e, bb[3] + e], q = [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]; sm = [G.zaobli(q, 14)]; }
      else {
        const cary = tyce.concat(pevne, cz ? [[O[0], cz]] : []), fce = (x, y) => { let d = Infinity; for (const [a, b] of cary) d = G.hladkeMin(d, G.kapsle(x, y, a, b, w), 9); for (const i of uz) d = G.hladkeMin(d, Math.hypot(x - O[i][0], y - O[i][1]) - loz, 7); for (const s of sl) d = G.hladkeMin(d, Math.hypot(x - s[0], y - s[1]) - 14, 9); if (cz) d = G.hladkeMin(d, Math.hypot(x - cz[0], y - cz[1]) - 9, 7); return d; };
        const e = w + 26 + (cz ? 20 : 0); sm = G.obrysPole(fce, bb[0] - e, bb[1] - e, bb[2] + e, bb[3] + e, 2).filter(b => Math.abs(G.plocha(b)) > 120).map(b => G.zjednodus(b, 0.05));
      }
      const diry = uz.map(i => ({ x: O[i][0], y: O[i][1], d: i === 5 ? p.hridel : p.hridel, i, druh: 'ložisko' })).concat(sl.map((s, j) => ({ x: s[0], y: s[1], d: 6, i: 'S' + (j + 1), druh: 'sloupek' })), cz ? [{ x: cz[0], y: cz[1], d: 4, i: 'Z', druh: 'čep západky' }] : [], !celni && kon && r2(kon, sl[2]) > 20 ? [{ x: kon[0], y: kon[1], d: 6, i: 'K', druh: 'konec provazu' }] : []);
      return { b: sm[0], vyrezy: sm.slice(1), diry, tyce: tyce.concat(pevne) };
    };
    const zadni = udelej(false), predni = udelej(true), cs = sloupkyCiselniku(M, prvky, predni); predni.diry.push(...cs.cif.map((q, j) => ({ x: q[0], y: q[1], d: 3, i: 'C' + (j + 1), druh: 'číselník' })), ...cs.sek.map((q, j) => ({ x: q[0], y: q[1], d: 3, i: 'T' + (j + 1), druh: 'sekundový číselník' })));
    return { zadni, predni, konec: kon, cifSloupky: cs.cif, sekSloupky: cs.sek, sloupky: sl, bb, volno: Math.min(...sl.map(s => Math.min(...uvn.map(q => Math.hypot(s[0] - q.x, s[1] - q.y) - (q.kotva ? K.dosah : q.r) - rs)))) };
  }

  const SLOUPEK_C = 8;   // průměr sloupků číselníku
  /** Kam na přední platině postavit sloupky číselníku: na příčkách pod prstencem, mimo ručkové soukolí, hřídele a otvory; čtyři co nejrovnoměrněji kolem středu. */
  function sloupkyCiselniku(M, prvky, P) {
    const { p, osy: O, vrstvy: V } = M, R = p.cifernik / 2, r0 = p.prstenec === 'ano' ? R * 0.66 + 5 : Math.min(R * 0.5, 60), r1 = R - 6, sr = SLOUPEK_C / 2, dal = prvky.filter(q => q.z1 > V.H + p.tP + 0.1 && q.z0 < V.cif);
    const volne = (x, y) => dal.every(q => Math.hypot(x - q.x, y - q.y) > q.r + sr + 1.5) && P.diry.every(d => Math.hypot(x - d.x, y - d.y) > d.d / 2 + sr + 2), uvnitr = (x, y) => G.uvnitr([x, y], P.b) && P.vyrezy.every(b => !G.uvnitr([x, y], b)) && Math.min(G.odObrysu([x, y], P.b), ...P.vyrezy.map(b => G.odObrysu([x, y], b))) > 5.6;
    const kand = [], zkus = (x, y) => { const r = Math.hypot(x, y); if (r > r0 && r < r1 && !(M.klic && Math.hypot(x - M.klic.x, y - M.klic.y) < M.klic.r + sr + 1) && volne(x, y)) kand.push([x, y, Math.atan2(y, x)]); };
    if (p.platina === 'plna') for (let r = r0 + 1; r < r1; r += 6) for (let u = 0; u < 72; u++) zkus(...G.pol(r, u * TAU / 72)); else for (const [a, b] of P.tyce) { const n = Math.ceil(r2(a, b) / 3); for (let i = 1; i < n; i++) zkus(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n); }
    const cif = []; for (const u of [45, 135, 225, 315]) { const q = kand.map(k => [k, Math.abs(Math.atan2(Math.sin(k[2] - u * ST), Math.cos(k[2] - u * ST))) - (p.platina === 'plna' ? 0.001 * Math.hypot(k[0], k[1]) : 0)]).filter(k => k[1] < 44 * ST).sort((a, b) => a[1] - b[1]).find(([k]) => uvnitr(k[0], k[1]) && cif.every(c => r2(c, k) > 24)); if (q) cif.push([q[0][0], q[0][1]]); }
    const sek = []; if (M.sekundovka && p.prstenec === 'ano') for (const s of [1, -1]) { const x = 0, y = O[3][1] + s * Math.max(0.62 * M.rSek, p.hridel / 2 + sr + 2.2); if (volne(x, y) && uvnitr(x, y)) sek.push([x, y]); }
    return { cif, sek };
  }

  /* ---------- kontroly ---------- */
  const JMENA = { pohon: 'hnací kolo – minutová hřídel', chod1: 'minutové kolo – mezikolo', chod2: 'mezikolo – krokové kolo', ruc1: 'minutový pastorek – střídavé kolo', ruc2: 'střídavý pastorek – hodinové kolo' };
  /** O kolik mohou být osy vyvrtané blíž, než se zuby začnou zasekávat (mm). */
  function rezervaOs(P) { let a = 0, b = P.m * 1.2; const ok = d => { for (let i = 0; i < 10; i++) { const f1 = TAU / P.kolo.z * i / 10, f2 = G.natoceniHnaneho(P.kolo.z, P.past.z, f1, 0, 1, 0, P.past.r), v = G.mezeraParu(P.kolo, P.past, P.a - d, f1, f2, 0, 0.25); if (v.plus + v.minus <= 0 || v.hlava <= 0.02) return false; } return true; }; for (let i = 0; i < 9; i++) { const c = (a + b) / 2; if (ok(c)) a = c; else b = c; } return a; }
  function kontroluj(M, ko, vul) {
    const { p, krok: K, kyvadlo: ky, pohon: po } = M;
    ko('ok', `Převod na minutovou hřídel je přesný: ${p.z2} · ${p.z3} / (${p.n2} · ${p.n3}), za hodinu ${f(M.kyvu, 3)} kyvů`, `perioda ${f(M.T, 5)} s`);
    if (p.zm * p.zh === 12 * p.nc * p.nm) ko('ok', 'Hodinová ručka jde přesně 12× pomaleji než minutová', `${p.zm} · ${p.zh} = 12 · ${p.nc} · ${p.nm}`); else ko('chyba', `Ručkové soukolí nedává 12 : 1, ale ${f(p.zm * p.zh / (p.nc * p.nm), 3)} : 1`, 'V nabídce Výpočty → Hledat zuby vyberte přesnou kombinaci.');
    if (Math.abs(M.mr2 - p.mr) > 1e-9) ko('mez', `Druhá dvojice ručkového soukolí má jiný modul (${f(M.mr2, 3)} mm)`, 'Součty zubů se liší, modul se dopočítal na stejnou vzdálenost os.');
    M.mereni = {};
    for (const d of M.dvojice) {
      const v = G.merZaber(d.P, d.hnaciKolo, 24), rez = rezervaOs(d.P); M.mereni[d.id] = Object.assign({ rezerva: rez }, v);
      const jm = JMENA[d.id]; if (v.min < -0.02 || v.hlava < 0) ko('chyba', `Zuby se prolínají: ${jm}`, `${f(-Math.min(v.min, v.hlava), 3)} mm`);
      else if (d.P.zaber < 1.08) ko('chyba', `Zuby ztrácejí záběr: ${jm}`, `součinitel záběru ${f(d.P.zaber, 2)}, má být nad 1,1 – zvětšete pastorek`);
      else ko(rez < 0.2 ? 'mez' : 'ok', `Záběr bez průniku: ${jm}`, `součinitel záběru ${f(d.P.zaber, 2)}, boční vůle ${f(v.zadni, 2)} mm, osy smí být blíž až o ${f(rez, 2)} mm`);
    }
    const zdi = [['n1', M.P1.past], ['n2', M.P2.past], ['n3', M.P3.past], ['nc', M.R1.past], ['nm', M.R2.past]].map(([i, d]) => [M.kola.find(k => k.id === i), d.rf - M.kola.find(k => k.id === i).otvor / 2]).sort((a, b) => a[1] - b[1])[0];
    if (zdi[1] < 1) ko('chyba', `${zdi[0].nazev}: hřídel se do pastorku nevejde`, `stěna u paty zubu ${f(zdi[1], 1)} mm`); else if (zdi[1] < 2) ko('mez', `${zdi[0].nazev}: tenká stěna mezi hřídelí a patou zubu`, `${f(zdi[1], 1)} mm – zvětšete modul, počet zubů, nebo ztenčete hřídel`);
    const uz = M.kola.map(k => [k, k.dv.mezera]).sort((a, b) => a[1] - b[1])[0]; if (uz[1] < p.frez) ko('mez', `Fréza Ø ${f(p.frez)} mm se nedostane až na dno mezer`, `${uz[0].nazev.toLowerCase()}: nejužší místo ${f(uz[1], 2)} mm`);
    // krok
    const prk = G.merKrok(K, 1, 160); M.mereni.krok = prk;
    if (prk.max > 0.03) ko('chyba', 'Kotva se zasekává o krokové kolo', `průnik ${f(prk.max, 2)} mm, fáze ${prk.kde.faze}`); else ko('ok', 'Krok projde celou periodu bez zaseknutí', `největší naměřený průnik ${f(prk.max, 3)} mm`);
    if (K.w <= 0.2 * K.p) ko('chyba', 'Na čelist nezbývá místo', 'Zmenšete volný pád nebo plošku špičky.'); else if (K.celist < 3) ko('mez', `Čelist kotvy je tenká: ${f(K.celist, 1)} mm`, 'Ze dřeva nevydrží – zvětšete kolo, uberte zuby, nebo osaďte kovové čelisti.');
    if (K.A <= K.b) ko('chyba', 'Kyvadlo se kývá málo, zub se neuvolní', `výchylka ±${f(p.amplituda, 1)}°, potřeba aspoň ±${f(K.b / ST, 1)}°`); else if (K.A < K.b * 1.15) ko('mez', 'Výchylka je jen těsně nad potřebnou', `rezerva ${f((K.A - K.b) / ST, 1)}°`); else ko('ok', 'Výchylka kyvadla má rezervu', `kotva pustí zub při ±${f(K.b / ST, 1)}°, kyvadlo jde do ±${f(p.amplituda, 1)}°`);
    if (K.padMm < 0.5) ko('mez', `Volný pád je jen ${f(K.padMm, 2)} mm`, 'Malá nepřesnost dělení kola krok zasekne.');
    if (p.druh === 'graham' && K.a <= 0) ko('chyba', 'Klid je větší než zdvih', '');
    if (p.druh === 'graham' && p.zamek * ST * K.rCelisti < 0.6) ko('mez', `Zub dopadá jen ${f(p.zamek * ST * K.rCelisti, 2)} mm za hranu čelisti`, 'Při vůli čepů může prokluznout; zvětšete klid.');
    // rozmístění
    const kl = M.kolize[0]; if (kl.m < 0) ko('chyba', `Díly do sebe narážejí: ${kl.a} × ${kl.b}`, `chybí ${f(-kl.m, 1)} mm`); else if (kl.m < vul - 1.01) ko('mez', `Málo místa: ${kl.a} × ${kl.b}`, `${f(kl.m, 1)} mm`); else ko('ok', 'Kola ani hřídele do sebe nenarážejí', `nejtěsněji ${kl.a} × ${kl.b}: ${f(kl.m, 1)} mm`);
    if (M.platiny.volno < 2) ko('mez', 'Sloupky platin jsou těsně u kol', `${f(M.platiny.volno, 1)} mm`);
    const rR = Math.hypot(...M.osy[5]) + M.R1.kolo.ra; if (rR > p.cifernik / 2 - 2) ko('mez', 'Střídavé kolo vyčnívá zpod číselníku', `číselník aspoň Ø ${f(2 * rR + 4, 0)} mm`);
    if (M.minuta) ko('ok', M.sekundovka ? 'Krokové kolo se otočí přesně za minutu a nese sekundovou ručku' : 'Krokové kolo se otočí přesně za minutu', M.sekundovka ? '' : `sekundový ciferník se pod dvanáctku vejde až od Ø ${f(Math.ceil((M.osy[3][1] + 15) / 0.33 / 5) * 5, 0)} mm`);
    // kyvadlo a pohon
    if (ky.chyba) ko('chyba', 'S touto čočkou a tyčí kyvadlo tak rychle kývat nemůže', 'Zmenšete čočku, odlehčete tyč nebo prodlužte periodu.');
    else {
      if (po.Ekyv < ky.ztrata) ko('mez', `Závaží nejspíš nestačí: podle odhadu je potřeba ${f(po.potreba, 1)} kg`, 'Odhad stojí na zadané účinnosti a jakosti kyvadla.');
      else if (po.rozkyv > M.snese) ko('mez', `Závaží je příliš těžké: kyvadlo by se rozkývalo až na ±${f(po.rozkyv / ST, 1)}°, krok snese ±${f(M.snese / ST, 1)}°`, po.nejvic > po.potreba * 1.3 ? `podle odhadu stačí ${f(po.potreba * 1.3, 1)} kg a víc než ${f(po.nejvic, 1)} kg už vadí` : 'krok snese jen malý rozkyv, zvětšete zdvih palet nebo zmenšete výchylku');
      else if (po.rezerva < 1.3) ko('mez', `Závaží má podle odhadu rezervu jen ${f(po.rezerva, 1)}×`, `Účinnost i jakost jsou odhady, začněte raději s ${f(Math.min(po.nejvic * 0.9, po.potreba * 1.5), 1)} kg a potom ubírejte.`);
      else ko('ok', `Závaží má podle odhadu rezervu ${f(po.rezerva, 1)}×`, `na jeden kyv dodá ${f(po.Ekyv * 1e6, 0)} µJ, kyvadlo ztratí ${f(ky.ztrata * 1e6, 0)} µJ; rozkývá se asi na ±${f(po.rozkyv / ST, 1)}°, krok snese ±${f(M.snese / ST, 1)}°`);
    }
    if (!ky.chyba) {   // závaží klesá těsně před kyvadlem a provaz ho přitom po bubnu veze dozadu; měří se proti polovině tloušťky čočky (mosaz, parabolický řez) nebo tyče
      const Q = M.zavesy, tl = 2 * p.cockaM / (8500 * PI * (p.cockaD / 2000) ** 2) * 1000, y4 = M.osy[4][1], cy = y4 - ky.x, kon = y4 + NAD - ky.delkaTyce, okraj = ky.vychylkaMm + p.cockaD / 2; let vz = Infinity;
      for (const [q, smer] of [[Q, 1], [Q.protiz, -1]]) if (q && Math.abs(q.x) - q.r < okraj) for (let i = 0; i <= 50; i++) { const y = smer > 0 ? Q.y - p.draha * i / 50 : Q.yDole + p.draha * i / 50, z = Q.zHore + (Q.zDole - Q.zHore) * i / 50, pul = y > cy - ky.rb && y - q.h < cy + ky.rb ? Math.max(tl, p.tycT) / 2 : y > kon ? p.tycT / 2 : -Infinity; vz = Math.min(vz, z - q.r + p.tP + ZA - pul); }
      M.predKyvadlem = vz; if (vz < 4) ko(vz < 0 ? 'chyba' : 'mez', 'Závaží může při klesání zavadit o kyvadlo', vz < 0 ? `chybí asi ${f(-vz, 0)} mm – použijte štíhlejší závaží nebo plošší čočku` : `zbývá asi ${f(vz, 0)} mm – použijte štíhlejší závaží nebo plošší čočku`);
      const za = ZA - tl / 2; if (cy + ky.rb > M.platiny.bb[1] - 16 && za < 3) ko(za < 0 ? 'chyba' : 'mez', 'Čočka kyvadla drhne o zadní platinu', `tlustá je asi ${f(tl, 0)} mm – zvětšete její průměr, nebo uberte hmotnost`);
    }
    if (M.platiny.cifSloupky.length < 3) ko('mez', 'Číselník nemá na přední platině dost opory', `vhodných míst na sloupky: ${M.platiny.cifSloupky.length}, potřeba jsou aspoň tři – změňte průměr číselníku nebo tvar platin`);
    if (po.huygens) {
      const z = M.zavesy, mi = 2 * z.protiz.x - z.r - z.protiz.r; if (mi < 0) ko('chyba', 'Závaží a protizávaží se nevejdou vedle sebe', `chybí ${f(-mi, 1)} mm – zvětšete kladku, nebo zvolte štíhlejší závaží`); else if (mi < 2) ko('mez', 'Závaží a protizávaží se míjejí těsně', `${f(mi, 1)} mm`);
      if (p.zavazi <= p.protizav) ko('chyba', 'Protizávaží je těžší než závaží', ''); else if (p.protizav < po.minProtizav) ko('mez', `Provaz bude na kladce prokluzovat: protizávaží aspoň ${f(po.minProtizav, 1)} kg`, `při tření ${f(p.treni, 2)} udrží drážka poměr sil nejvýš ${f(po.prilnavost, 1)} : 1`); else ko('ok', 'Provaz na kladkách drží a hodiny jdou i při natahování', `poměr závaží ${f(p.zavazi / p.protizav, 1)} : 1, drážka podle odhadu udrží ${f(po.prilnavost, 1)} : 1`);
    }
    if (po.sigma > 12) ko('mez', `Zuby pohonu jsou hodně namáhané: ${f(po.sigma, 1)} MPa`, 'Orientační výpočet ohybu jediného zubu; tvrdé dřevo s vlákny podél zubu, větší modul nebo tlustší kolo.');
    if (!po.huygens && po.sirB > 90) ko('mez', `Buben je široký ${f(po.sirB, 0)} mm`, 'Pomůže tenčí provaz, větší převod nebo kladka.');
    if (po.hodin < 24) ko('mez', `Stroj jde jen ${f(po.hodin, 1)} h na natažení`, 'Přidejte dráhu závaží, kladku nebo větší převod hnacího kola.');
    M.stavKontrol = M.kontroly.some(k => k.stav === 'chyba') ? 'chyba' : M.kontroly.some(k => k.stav === 'mez') ? 'mez' : 'ok';
  }

  /* ---------- kusovník ---------- */
  function kusovnik(M) {
    const { p, vrstvy: V, pohon: po, kyvadlo: ky } = M, v = [], tp = V.tp, add = (id, nazev, ks, material, rozmer, pozn = '') => v.push({ poz: v.length + 1, id, nazev, ks, material, rozmer, pozn });
    const bbx = b => { let a = [1e9, 1e9, -1e9, -1e9]; for (const [x, y] of b) a = [Math.min(a[0], x), Math.min(a[1], y), Math.max(a[2], x), Math.max(a[3], y)]; return [a[2] - a[0], a[3] - a[1]]; };
    const kolo = (id, mat) => { const k = M.kola.find(q => q.id === id); add(id, k.nazev, 1, mat, `Ø ${f(2 * k.dv.ra, 1)} × ${f(k.t)} mm`, `${k.z} zubů, modul ${f(k.m, 2)}, otvor Ø ${f(k.otvor)}`); };
    kolo('z1', 'březová překližka'); const [rw, rh] = bbx(M.rohatka.b); add('ro', 'Rohatka', 1, 'březová překližka', `Ø ${f(Math.max(rw, rh), 1)} × ${f(po.tR)} mm`, `${M.rohatka.Z} zubů, ${po.huygens ? 'přilepit na natahovací kladku' : 'přilepit na buben'}`); add('za', 'Západka', 1, 'tvrdé dřevo nebo mosaz', `${f(bbx(M.rohatka.zapadka).sort((a, b) => b - a)[0], 0)} × ${f(po.tR)} mm`, po.huygens ? 'na čepu v zadní platině, přitlačuje ji pružinka' : 'na hnacím kole, přitlačuje ji pružinka');
    if (po.huygens) { const kl = `Ø ${f(2 * po.rCelo)} × ${f(po.sirK)} mm`; add('bu', 'Hnací kladka', 1, 'tvrdé dřevo, soustružit', kl, `drážka 50° na dno Ø ${f(2 * p.buben)}, přilepit na hnací kolo`); add('nk', 'Natahovací kladka', 1, 'tvrdé dřevo, soustružit', kl, 'stejná drážka, na hřídeli se volně otáčí'); }
    else add('bu', 'Buben', 1, 'tvrdé dřevo, soustružit', `Ø ${f(2 * p.buben)} × ${f(po.sirB)} mm`, `čelo Ø ${f(2 * po.rCelo)} × ${f(po.celo)} mm, otvor na uzel provazu`);
    kolo('n1', 'habr nebo javor'); kolo('z2', 'březová překližka'); kolo('n2', 'habr nebo javor'); kolo('z3', 'březová překližka'); kolo('n3', 'habr nebo javor');
    add('kr', 'Krokové kolo', 1, 'březová překližka', `Ø ${f(2 * p.R, 1)} × ${f(p.tK)} mm`, `${p.N} zubů, otvor Ø ${f(p.hridel)}`);
    const [kw, kh] = bbx(M.krok.kotva); add('ko', 'Kotva', 1, 'tvrdé dřevo, čelisti vyleštit', `${f(kw, 0)} × ${f(kh, 0)} × ${f(tp)} mm`, p.druh === 'graham' ? 'klidový krok' : 'zpětný krok');
    kolo('nc', 'habr nebo javor'); kolo('zm', 'březová překližka'); kolo('nm', 'habr nebo javor'); kolo('zh', 'březová překližka');
    const [pw, ph] = bbx(M.platiny.zadni.b); add('pz', 'Zadní platina', 1, 'překližka', `${f(pw, 0)} × ${f(ph, 0)} × ${f(p.tP)} mm`); const [qw, qh] = bbx(M.platiny.predni.b); add('pp', 'Přední platina', 1, 'překližka', `${f(qw, 0)} × ${f(qh, 0)} × ${f(p.tP)} mm`);
    add('sl', 'Sloupek platin', 4, 'kulatina', `Ø 12 × ${f(V.H, 1)} mm`, 'do čel závit nebo vrut 6 mm');
    const H = V.H + 2 * p.tP, hr = [['h0', 'Hřídel bubnu', po.huygens ? H : V.cif + V.tCif + p.tP, po.huygens ? '' : 'vpředu čtyřhran na klíč'], ['h1', 'Minutová hřídel', V.konec + p.tP, 'vpředu na ní drží minutová trubka'], ['h2', 'Hřídel mezikola', H, ''], ['h3', 'Hřídel krokového kola', M.sekundovka ? V.sekunda + p.tP : H, M.sekundovka ? 'vpředu sekundová ručka' : ''], ['h4', 'Hřídel kotvy', H + 25, 'vzadu kyvadlo'], ['h5', 'Čep střídavého kola', Math.floor(V.ruc2 + tp / 2 - V.H + 2.9), 'zalepit do přední platiny']];
    for (const [id, n, l, z] of hr) add(id, n, 1, 'stříbřenka nebo mosaz', `Ø ${f(p.hridel)} × ${f(Math.ceil(l), 0)} mm`, z);
    add('tr', 'Hodinová trubka', 1, 'mosaz', `Ø ${f(p.hridel + 9)} / ${f(p.hridel + 5)} × ${f(Math.ceil(V.cif + V.tCif + 6 - V.ruc2 + p.tK / 2), 0)} mm`, 'nese hodinové kolo a hodinovou ručku, točí se volně na minutové');
    add('tm', 'Minutová trubka', 1, 'mosaz', `Ø ${f(p.hridel + 4)} / ${f(p.hridel)} × ${f(Math.ceil(V.cif + V.tCif + 10 - V.ruc1 + tp / 2), 0)} mm`, 'nese minutový pastorek a ručku, na hřídeli drží třením, aby šly ručky přestavit');
    add('ci', 'Číselník', 1, 'překližka', `Ø ${f(p.cifernik)} × ${f(V.tCif)} mm`, M.klic ? `otvor na klíč Ø ${f(2 * M.klic.r)}` : ''); add('ru', 'Ručky', M.sekundovka ? 3 : 2, 'tvrdé dřevo nebo plech', `minutová ${f(p.cifernik * 0.43, 0)} mm, hodinová ${f(p.cifernik * 0.29, 0)} mm`);
    if (!ky.chyba) { add('kt', 'Tyč kyvadla', 1, p.tyc, `${f(p.tycS)} × ${f(p.tycT)} × ${f(Math.ceil(ky.delkaTyce), 0)} mm`, `osa závěsu ${NAD} mm od horního konce`); add('kc', p.cocka === 'kotouc' ? 'Kotouč kyvadla' : 'Čočka kyvadla', 1, 'mosaz, olovo v dřevě', `Ø ${f(p.cockaD)} mm, ${f(p.cockaM, 2)} kg`, p.ulozeni === 'spodek' ? 'sedí spodním okrajem na matici' : 'sedí středem na matici'); }
    add('zz', 'Závaží', 1, `ocelová tyč Ø ${f(p.prumZav)}`, `${f(p.zavazi, 1)} kg, asi ${f(M.vyskaZavazi, 0)} mm`, 'nahoře očko na zavěšení'); if (po.huygens) { add('kl', 'Kladka závaží a protizávaží', 2, 'tvrdé dřevo', `Ø ${f(po.rozK)} mm na dně drážky`, 'osa napříč, provazy visí za sebou'); add('zp', 'Protizávaží', 1, `ocelová tyč Ø ${f(2 * M.zavesy.protiz.r)}`, `${f(p.protizav, 2)} kg, asi ${f(M.zavesy.protiz.h, 0)} mm`); } else if (p.kladka === 2) add('kl', 'Volná kladka', 1, 'tvrdé dřevo', `Ø ${f(2 * p.buben)} mm`, 'v třmenu s čepem, mezi závažím a provazem'); add('pr', 'Provaz', 1, 'opletená šňůra', `Ø ${f(p.snura)} × ${f(Math.ceil(po.provaz / 50) * 50, 0)} mm`, po.huygens ? `spojit zapletením bez uzlu do smyčky ${f(po.smycka, 0)} mm` : '');
    // spojovací drobnosti: bez nich se stroj nesloží
    const nv = M.vlozky.reduce((a, q) => a + q.delky.length, 0), sek = M.sekundovka && p.prstenec === 'ano'; if (sek) add('cs', 'Sekundový číselník', 1, 'překližka', `Ø ${f(2 * M.rSek, 1)} × ${f(V.tCif)} mm`, 'na dvou sloupcích uvnitř prstence');
    add('cp', 'Sloupek číselníku', M.platiny.cifSloupky.length + M.platiny.sekSloupky.length, 'kulatina', `Ø ${SLOUPEK_C} × ${f(V.cif - V.H - p.tP, 1)} mm`, 'přišroubovat vrutem 3 mm zezadu na přední platinu, otvory C a T');
    add('vl', 'Distanční trubička', nv, 'mosaz nebo dřevo', `Ø ${f(p.hridel + 3)} / ${f(p.hridel)} mm`, `dohromady asi ${f(M.vlozky.reduce((a, q) => a + q.delky.reduce((c, d) => c + d, 0), 0), 0)} mm, délky jsou v postupu stavby`);
    add('sr', 'Šroub sloupku', 8, 'ocel', `Ø 6 × ${f(p.tP + 25)} mm`, 'skrz platinu do čela sloupku');
    add('cz', 'Čep západky', 1, 'mosaz nebo ocel', `Ø 4 × ${f(Math.ceil(po.huygens ? p.tP + V.poh.rohatka[1] + 2 : p.tK + po.tR + 2.5), 0)} mm`, po.huygens ? 'zalepit do zadní platiny, otvor Z' : 'zalepit do hnacího kola'); add('ps', 'Pružinka západky', 1, 'ocelová struna 0,5 mm', 'podle západky');
    if (M.platiny.konec) add('ck', 'Čep konce provazu', 1, 'ocel', `Ø 6 × ${f(Math.ceil(p.tP + V.poh.stred + 8), 0)} mm`, M.platiny.zadni.diry.some(d => d.i === 'K') ? 'zalepit do zadní platiny, otvor K' : 'místo čepu stačí očko na levém dolním sloupku');
    if (!po.huygens) add('kk', 'Klíč na natahování', 1, 'mosaz nebo tvrdé dřevo', `čtyřhran ${f(Math.floor(p.hridel * 1.4) / 2)} mm`, 'na předním konci hřídele bubnu');
    if (!ky.chyba) add('mt', 'Závit a matice kyvadla', 1, 'mosaz nebo ocel', `asi ${POD + 15} mm, stoupání ${f(p.zavit, 2)} mm`, 'zalepit do spodního konce tyče');
    add('po', 'Podložka čepu', 2, 'mosaz nebo dřevo', `Ø ${f(p.hridel + 5, 1)} / ${f(p.hridel, 1)} × 1 mm`, 'mezi střídavé kolo a pastorek a na přední konec čepu');
    return v;
  }

  /* ---------- chod ---------- */
  /** Stav stroje v čase t (s): alfa kotvy (po směru hodin), theta krokového kola, natočení hřídelů (proti směru hodin) a ukazovaný čas od začátku (s). */
  function stav(M, t) { const s = M.krok.stav(t, M.T), h = M.prevody.map(k => (k == null ? 0 : k * s.theta)); return { t, alfa: s.alfa, theta: s.theta, faze: s.faze, kyv: s.kyv, hridele: h, hodinova: M.kHod * s.theta, cas: s.theta / TAU * M.p.N * M.T }; }
  /** Obrys kola v sestavě při natočení hřídele. */
  const obrysV = (M, k, st) => G.posun(G.otoc(k.b, (k.id === 'zh' ? st.hodinova : st.hridele[k.i]) + k.faze), ...M.osy[k.i]);
  /** Průnik dvojice při stavu st (mm, záporné = průnik). */
  function mezera(M, d, st) { const u = q => (q.id === 'zh' ? st.hodinova : st.hridele[q.i]) + q.faze; return G.mezeraParu(d.A.dv, d.B.dv, d.P.a, u(d.A), u(d.B), d.chi); }

  const API = { SCHEMA, SKUPINY, VYCHOZI, VYCHOZI_V1, snese, PREDVOLBY, MATERIALY, JMENA, f, rozpetiMoznosti, normalizuj, perioda, hledejChod, hledejRuckove, tihove, kruhova, periodaFyz, kyvadlo, postav, stav, obrysV, mezera, rohatka, rezervaOs, ZA, SLOUPEK_C, G };
  if (uzel) module.exports = API; else window.HSTROJ = API;
})();
