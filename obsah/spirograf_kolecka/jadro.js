/* Spirograf – ozubená rýsovací kolečka k 3D tisku: jádro generátoru (bez DOM a bez three.js, spustitelné v node).
   Díly: kolečka s vnějším ozubením a otvory pro hrot, prstence s vnitřním (a volitelně vnějším) ozubením,
   oválná dráha (stadion) a tyč s ozubenými konci, sada s řadou počtů zubů, kalibrační vzorek záběru.
   Ozubení evolventní (modul m, záběrový úhel, zkrácená hlava) nebo oblé (sinusové); vůle = ztenčení zubů.

   Souřadnice: díl leží v rovině XY, z = 0 je spodní plocha (na papíře i na podložce tiskárny), nahoře popisek.
   Zub vnějšího ozubení k leží v úhlu 2πk/z (zub 0 míří k +X); u prstence leží v úhlu 2πk/z mezera.
   Dráha: rovné úseky rovnoběžné s X, středy konců v (±Ls/2, 0).
   Rozměry hrotů psacích potřeb: typické, z paměti, stav 12/2026 – ověřit měřením (ZPRAVA). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;      // kontrola sítě
  const fmt = G.fmt;
  const rad = s => s * Math.PI / 180;
  const inv = a => Math.tan(a) - a;
  const AKTUALIZACE = '12/2026';
  const TAU = 2 * Math.PI;

  /* ---------------- tabulky (typické hodnoty – ověřit měřením) ---------------- */
  /** Hrot psací potřeby: prumer = Ø hrotu těsně nad papírem (mm), kuzel = poloviční úhel kužele hrotu (°, 0 = válcová trubička). */
  const HROTY = {
    propiska: { nazev: 'kuličková propiska 0,7', prumer: 1.0, kuzel: 20 },
    gel: { nazev: 'gelové pero 0,5', prumer: 0.9, kuzel: 18 },
    liner: { nazev: 'liner 0,3–0,5 (kovová trubička)', prumer: 0.9, kuzel: 0 },
    mikrotuzka: { nazev: 'mikrotužka 0,5 (vodicí trubička)', prumer: 1.0, kuzel: 0 },
    tuzka: { nazev: 'ořezaná tužka', prumer: 1.2, kuzel: 11 },
    fixa: { nazev: 'fixa / popisovač (vláknový hrot)', prumer: 2.0, kuzel: 0 },
    vlastni: { nazev: 'vlastní rozměr', prumer: 0, kuzel: 0 },
  };
  const MATERIALY = {
    PLA: { nazev: 'PLA', hustota: 1.24 },
    PETG: { nazev: 'PETG', hustota: 1.27 },
    ABS: { nazev: 'ABS / ASA', hustota: 1.05 },
  };
  const NAZVY = {
    druh: { sada: 'sada', kolecko: 'kolečko', prstenec: 'prstenec', draha: 'dráha', kalibrace: 'kalibrační vzorek' },
    profil: { evolventa: 'evolventní', obly: 'oblý (sinusový)' },
    rozlozeni: { spirala: 'spirála', rada: 'paprsky (řady)' },
    upevneni: { spendliky: 'otvory pro špendlíky', kapsy: 'kapsy na protiskluzové podložky', nic: 'bez úchytu' },
    popisek: { razeny: 'ražené číslo', vystouply: 'vystouplé číslo', zadny: 'bez čísla' },
    tvar: { stadion: 'oválná dráha (stadion)', tyc: 'tyč s ozubenými konci' },
  };
  const BARVY = ['#2563eb', '#dc2626', '#16a34a', '#9333ea', '#ea580c', '#0891b2', '#db2777', '#4b5563'];

  const VYCHOZI = {
    verze: 1, nazev: 'Spirograf – základní sada', druh: 'sada',
    sada: { kolecka: '24, 30, 36, 45, 52, 63, 75', prstence: '96/144, 105/150', draha: false },
    kolecko: { zuby: 52 },
    prstenec: { vnitrni: 96, vnejsi: 144, okraj: 10 },
    draha: { tvar: 'stadion', oblouk: 64, rovne: 30, vnejsi: true, okraj: 10 },
    kalibrace: { zuby: 96, kolecko: 30, zubu: 5, skupin: 4, krok: 0.1 },
    ozubeni: { profil: 'evolventa', modul: 1, uhel: 20, hlava: 0.8, pata: 0.25, vule: 0.15 },
    dil: { kolecko: 2.4, prstenec: 3 },
    otvory: { hrot: 'propiska', prumer: 1.2, kuzel: 15, vule: 0.3, rozlozeni: 'spirala', krok: 1.6, odStredu: 3, okraj: 1.2 },
    upevneni: { typ: 'spendliky', pocet: 4, spendlik: 1.2, podlozka: 8, hloubka: 0.6 },
    popisek: { typ: 'razeny', vyska: 4, hloubka: 0.5 },
    sim: { aktivni: 0, tloustka: 0.5, vrstvy: [] },
    tisk: { material: 'PLA', vrstva: 0.2, uhel: 45, kusu: 1, podlozka: 220, vnorit: true },
  };
  const MEZE = {
    'kolecko.zuby': [12, 240, 1],
    'prstenec.vnitrni': [24, 300, 1], 'prstenec.vnejsi': [0, 400, 1], 'prstenec.okraj': [3, 40],
    'draha.oblouk': [12, 200, 1], 'draha.rovne': [0, 200, 1], 'draha.okraj': [3, 40],
    'kalibrace.zuby': [36, 300, 1], 'kalibrace.kolecko': [12, 120, 1], 'kalibrace.zubu': [3, 10, 1], 'kalibrace.skupin': [3, 5, 1], 'kalibrace.krok': [0.02, 0.3],
    'ozubeni.modul': [0.5, 3], 'ozubeni.uhel': [14.5, 25], 'ozubeni.hlava': [0.5, 1.1], 'ozubeni.pata': [0.1, 0.5], 'ozubeni.vule': [0, 0.8],
    'dil.kolecko': [1.2, 8], 'dil.prstenec': [1.2, 8],
    'otvory.prumer': [0.4, 5], 'otvory.kuzel': [0, 35], 'otvory.vule': [0, 1], 'otvory.krok': [0.5, 10], 'otvory.odStredu': [0, 60], 'otvory.okraj': [0.6, 10],
    'upevneni.pocet': [2, 12, 1], 'upevneni.spendlik': [0.6, 4], 'upevneni.podlozka': [3, 20], 'upevneni.hloubka': [0.3, 2],
    'popisek.vyska': [2, 12], 'popisek.hloubka': [0.2, 1.5],
    'sim.aktivni': [0, 7, 1], 'sim.tloustka': [0.1, 3],
    'tisk.vrstva': [0.05, 0.4], 'tisk.uhel': [20, 75], 'tisk.kusu': [1, 10, 1], 'tisk.podlozka': [100, 500],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), 'ozubeni.profil': Object.keys(NAZVY.profil),
    'otvory.hrot': Object.keys(HROTY), 'otvory.rozlozeni': Object.keys(NAZVY.rozlozeni),
    'upevneni.typ': Object.keys(NAZVY.upevneni), 'popisek.typ': Object.keys(NAZVY.popisek),
    'draha.tvar': Object.keys(NAZVY.tvar), 'tisk.material': Object.keys(MATERIALY),
  };
  const vrstva = (pevny, kolecko, otvor, i, posun = 0) => ({ pevny, kolecko, otvor, posun, barva: BARVY[i % BARVY.length], skryta: false });

  /** Předvolby: jen odchylky od výchozího projektu (ozubení, otvory a tisk zůstávají uživatelovy). Skupina = druh. */
  const PREDVOLBY = [
    { id: 'zakladni', skupina: 'Sady', nazev: 'Základní sada', popis: '7 koleček 24–75 zubů, prstence 96/144 a 105/150',
      p: { sim: { vrstvy: [vrstva('R96', 52, 3, 0), vrstva('R105', 63, 6, 1), vrstva('V144', 30, 2, 2)] } } },
    { id: 'cestovni', skupina: 'Sady', nazev: 'Malá cestovní sada', popis: '3 kolečka a prstenec 72/96 – vejde se do kapsy',
      p: { nazev: 'Spirograf – cestovní sada', sada: { kolecka: '24, 30, 40', prstence: '72/96' },
        sim: { vrstvy: [vrstva('R72', 30, 2, 0), vrstva('R72', 40, 4, 1)] } } },
    { id: 'velka', skupina: 'Sady', nazev: 'Velká sada s dráhou', popis: '12 koleček 24–84, dva prstence a oválná dráha',
      p: { nazev: 'Spirograf – velká sada', sada: { kolecka: '24, 30, 32, 36, 40, 45, 48, 52, 56, 63, 72, 84', prstence: '96/144, 105/150', draha: true },
        sim: { vrstvy: [vrstva('D', 40, 3, 0), vrstva('R105', 84, 8, 1), vrstva('R96', 56, 4, 2)] } } },
    { id: 'kolecko52', skupina: 'Kolečka', nazev: 'Jedno kolečko 52 zubů', popis: 'spirála otvorů od okraje ke středu',
      p: { nazev: 'Kolečko 52', druh: 'kolecko', kolecko: { zuby: 52 }, sim: { vrstvy: [vrstva('R96', 52, 1, 0), vrstva('R96', 52, 8, 1)] } } },
    { id: 'kolecko30', skupina: 'Kolečka', nazev: 'Malé kolečko 30 – řady otvorů', popis: 'otvory v paprscích, pro fixu',
      p: { nazev: 'Kolečko 30 pro fixu', druh: 'kolecko', kolecko: { zuby: 30 }, otvory: { hrot: 'fixa', rozlozeni: 'rada', krok: 1.5, odStredu: 0 },
        sim: { vrstvy: [vrstva('R96', 30, 1, 0)] } } },
    { id: 'dvojity', skupina: 'Prstence', nazev: 'Dvojitý prstenec 96/144', popis: 'vnitřní i vnější ozubení, 4 otvory pro špendlíky',
      p: { nazev: 'Prstenec 96/144', druh: 'prstenec', prstenec: { vnitrni: 96, vnejsi: 144 }, sim: { vrstvy: [vrstva('R96', 52, 3, 0), vrstva('V144', 36, 3, 1)] } } },
    { id: 'hladky', skupina: 'Prstence', nazev: 'Prstenec 105 s hladkým okrajem', popis: 'kapsy na protiskluzové podložky zespodu',
      p: { nazev: 'Prstenec 105', druh: 'prstenec', prstenec: { vnitrni: 105, vnejsi: 0, okraj: 12 }, upevneni: { typ: 'kapsy', pocet: 3 },
        sim: { vrstvy: [vrstva('R105', 45, 3, 0)] } } },
    { id: 'stadion', skupina: 'Dráhy', nazev: 'Oválná dráha', popis: 'oblouky 64 zubů + 2 × 30 zubů rovně, ozubení uvnitř i vně',
      p: { nazev: 'Oválná dráha', druh: 'draha', sim: { vrstvy: [vrstva('D', 40, 3, 0), vrstva('DV', 30, 2, 1)] } } },
    { id: 'tyc', skupina: 'Dráhy', nazev: 'Tyč s ozubenými konci', popis: 'kolečko obíhá kolem tyče – protáhlé smyčky',
      p: { nazev: 'Tyč', druh: 'draha', draha: { tvar: 'tyc', oblouk: 16, rovne: 40 }, sim: { vrstvy: [vrstva('DV', 30, 2, 0)] } } },
    { id: 'kalibrace', skupina: 'Kalibrace', nazev: 'Kalibrační vzorek záběru', popis: 'výsek prstence 96 se 4 vůlemi + kolečko 30',
      p: { nazev: 'Kalibrace záběru', druh: 'kalibrace', sim: { vrstvy: [vrstva('R96', 30, 2, 0)] } } },
  ];

  const kopie = G.kopie;
  const nsd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };

  /** Seznam počtů zubů koleček „24, 30 36“ → [24, 30, 36] (bez opakování, 12–240, nejvýš 16). */
  function ctiKolecka(t) {
    const out = [], chyby = [];
    for (const x of String(t || '').split(/[\s,;]+/).filter(Boolean)) {
      const n = Number(x);
      if (!Number.isInteger(n) || n < 12 || n > 240) { chyby.push(x); continue; }
      if (!out.includes(n)) out.push(n);
    }
    return { seznam: out.slice(0, 16), chyby, navic: Math.max(0, out.length - 16) };
  }
  /** Seznam prstenců „96/144, 105“ → [{vnitrni, vnejsi}] (nejvýš 4). */
  function ctiPrstence(t) {
    const out = [], chyby = [];
    for (const x of String(t || '').split(/[\s,;]+/).filter(Boolean)) {
      const m = /^(\d{2,3})(?:\/(\d{2,3}))?$/.exec(x);
      const a = m ? Number(m[1]) : NaN, b = m && m[2] ? Number(m[2]) : 0;
      if (!m || a < 24 || a > 300 || (b && (b <= a || b > 400))) { chyby.push(x); continue; }
      if (!out.some(q => q.vnitrni === a && q.vnejsi === b)) out.push({ vnitrni: a, vnejsi: b });
    }
    return { seznam: out.slice(0, 4), chyby, navic: Math.max(0, out.length - 4) };
  }

  function normalizujVrstvu(v, i) {
    const x = v && typeof v === 'object' ? v : {};
    const cele = (h, a, b, vych) => { const n = Math.round(G.ctiCislo(h)); return Number.isFinite(n) ? Math.min(b, Math.max(a, n)) : vych; };
    const pevny = typeof x.pevny === 'string' && /^(R\d{2,3}|V\d{2,3}|D|DV)$/.test(x.pevny) ? x.pevny : 'R96';
    return {
      pevny, kolecko: cele(x.kolecko, 12, 240, 52), otvor: cele(x.otvor, 1, 99, 1), posun: cele(x.posun, 0, 999, 0),
      barva: typeof x.barva === 'string' && /^#[0-9a-f]{6}$/i.test(x.barva) ? x.barva.toLowerCase() : BARVY[i % BARVY.length],
      skryta: !!x.skryta,
    };
  }
  /** Normalizace: G3D.normalizuj + vrstvy simulace, sudý oblouk dráhy. */
  function normalizuj(v) {
    const r = G.normalizuj(v, { VYCHOZI, MEZE, VYCTY });
    const p = r.p, vs = v && v.sim && Array.isArray(v.sim.vrstvy) ? v.sim.vrstvy : [];
    p.sim.vrstvy = vs.slice(0, 8).map(normalizujVrstvu);
    if (!p.sim.vrstvy.length) p.sim.vrstvy = [vrstva('R96', 52, 3, 0)];
    p.sim.aktivni = Math.min(p.sim.aktivni, p.sim.vrstvy.length - 1);
    if (p.draha.oblouk % 2) { r.hlaseni.push(`draha.oblouk: ${p.draha.oblouk} → ${p.draha.oblouk + 1} (oblouky potřebují sudý počet zubů)`); p.draha.oblouk += 1; }
    return r;
  }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id);
    return normalizuj(G.slij(kopie(VYCHOZI), pv ? pv.p : {})).p;
  }

  /* ---------------- ozubení ---------------- */
  /** Parametry ozubení v mm. ha = hlava, hf = pata, b = vůle (celková ve dvojici, na roztečné kružnici). */
  function zub(p) {
    const z = p.ozubeni, m = z.modul;
    return { m, alfa: rad(z.uhel), ha: z.hlava * m, hf: (z.hlava + z.pata) * m, b: z.vule, profil: z.profil, roztec: Math.PI * m,
      minRozdil: z.profil === 'obly' ? 8 : Math.max(8, Math.ceil(12 * z.hlava)) };
  }
  /** Tloušťka zubu vnějšího kola na roztečné kružnici (oblouk) – ztenčená o polovinu vůle. */
  const sVnejsi = (Z, b = Z.b) => Z.roztec / 2 - b / 2;
  /** Šířka mezery vnitřního ozubení (= tloušťka „zubu“ obrysu díry). */
  const sDiry = (Z, b = Z.b) => Z.roztec / 2 + b / 2;
  /** Díra prstence = obrys vnějšího kola s prohozenou hlavou a patou. */
  const dira = (Z, b) => ({ s: sDiry(Z, b), ha: Z.hf, hf: Z.ha });
  const vnejsi = (Z, b) => ({ s: sVnejsi(Z, b), ha: Z.ha, hf: Z.hf });

  /** Obrys vnějšího ozubení (body proti směru hodinek). z zubů, modul Z.m; t = {s, ha, hf}; rot = natočení (rad).
      Evolventa: úsečka pod základní kružnicí, evolventa, oblouk hlavy; oblý: sinusovka (tloušťka podle ha/hf, vůli přidá offset). */
  function obrysKola(z, Z, t, rot = 0) {
    const r = Z.m * z / 2, ra = r + t.ha, rf = Math.max(0.25 * r, r - t.hf), body = [], kz = TAU / z;
    if (Z.profil === 'obly') {
      const A = (t.ha + t.hf) / 2, c0 = (t.ha - t.hf) / 2, n = Math.max(16, Math.min(40, Math.ceil(TAU * r / z / 0.12)));
      for (let k = 0; k < z; k++) for (let i = 0; i < n; i++) {
        const u = -0.5 + i / n, a = rot + kz * (k + u);
        const rr = r + c0 + A * Math.cos(TAU * u);
        body.push([rr * Math.cos(a), rr * Math.sin(a)]);
      }
      return body;
    }
    const rb = r * Math.cos(Z.alfa), psi = t.s / (2 * r) + inv(Z.alfa);
    const th = rho => (rho <= rb ? psi : psi - inv(Math.acos(rb / rho)));
    let raE = ra;
    while (raE > r && th(raE) * raE < 0.12) raE -= 0.01;        // špička aspoň 0,24 mm
    const r0 = Math.max(rf, rb), thf = th(rf);
    const bok = [];                                             // poloměry boku od paty ke hlavě
    if (rf < rb && rb < raE) bok.push(rf);
    if (r0 < raE) {
      const u0 = Math.sqrt(Math.max(0, (r0 / rb) ** 2 - 1)), u1 = Math.sqrt(Math.max(0, (raE / rb) ** 2 - 1)), n = 7;
      for (let i = 0; i < n; i++) bok.push(rb * Math.sqrt(1 + (u0 + (u1 - u0) * i / n) ** 2));
    } else bok.push(rf);
    const thA = th(raE), nTip = Math.max(1, Math.ceil(2 * thA * raE / 0.35));
    const mezera = kz - 2 * thf, nRoot = mezera > 1e-6 ? Math.max(1, Math.ceil(mezera * rf / 0.35)) : 0;
    const bod = (rr, a) => body.push([rr * Math.cos(a), rr * Math.sin(a)]);
    for (let k = 0; k < z; k++) {
      const f = rot + kz * k;
      for (const rr of bok) bod(rr, f - (rr === rf && rf < rb ? psi : th(rr)));
      for (let i = 0; i <= nTip; i++) bod(raE, f - thA + 2 * thA * i / nTip);
      for (let j = bok.length - 1; j >= 0; j--) { const rr = bok[j]; bod(rr, f + (rr === rf && rf < rb ? psi : th(rr))); }
      for (let i = 1; i < nRoot; i++) bod(rf, f + thf + mezera * i / nRoot);
    }
    return body;
  }
  /** Tloušťka špičky zubu vnějšího evolventního kola (mm). */
  function spickaZubu(z, Z, t) {
    const r = Z.m * z / 2, rb = r * Math.cos(Z.alfa), psi = t.s / (2 * r) + inv(Z.alfa), ra = r + t.ha;
    const th = ra <= rb ? psi : psi - inv(Math.acos(rb / ra));
    return 2 * th * ra;
  }
  /** Ozubená hrana hřebenu (zuby míří k +y, roztečná přímka y = 0) – body od x0 do x1, středy zubů v x0 + j·p. */
  function hrebenHrana(x0, x1, Z, t) {
    const p = Z.roztec, body = [], n = Math.ceil((x1 - x0) / p);
    if (Z.profil === 'obly') {
      const A = (t.ha + t.hf) / 2, c0 = (t.ha - t.hf) / 2, k = 24;
      for (let j = 0; j <= n * k; j++) { const x = x0 + j * p / k; body.push([x, c0 + A * Math.cos(TAU * (x - x0) / p)]); }
      return body;
    }
    const tg = Math.tan(Z.alfa);
    const wa = Math.max(0.12, t.s / 2 - t.ha * tg), wf = Math.min(p / 2 - 0.01, t.s / 2 + t.hf * tg);
    for (let j = 0; j <= n; j++) {
      const xc = x0 + j * p;
      body.push([xc - wf, -t.hf], [xc - wa, t.ha], [xc + wa, t.ha], [xc + wf, -t.hf]);
    }
    return body;
  }

  /* ---------------- odvozené rozměry ---------------- */
  const roztecR = (Z, z) => Z.m * z / 2;
  /** Geometrie dráhy (stadion nebo tyč). Rp = poloměr roztečné kružnice konců, Ls = délka rovného úseku. */
  function geometrieDrahy(p, Z) {
    const d = p.draha, Rp = roztecR(Z, d.oblouk), Ls = d.rovne * Z.roztec;
    if (d.tvar === 'tyc') return { tvar: 'tyc', vnitrni: null, vnejsi: { oblouk: d.oblouk, Rp, N: d.oblouk + 2 * d.rovne }, Ls, Rp, rozmerX: Ls + 2 * (Rp + Z.ha), rozmerY: 2 * (Rp + Z.ha) };
    const koren = Rp + Z.hf;
    let ven = null, Rvnej;
    if (d.vnejsi) {
      const zo = 2 * Math.ceil((koren + d.okraj + Z.hf) / Z.m);
      ven = { oblouk: zo, Rp: roztecR(Z, zo), N: zo + 2 * d.rovne };
      Rvnej = ven.Rp + Z.ha;
    } else Rvnej = koren + d.okraj;
    return { tvar: 'stadion', vnitrni: { oblouk: d.oblouk, Rp, N: d.oblouk + 2 * d.rovne }, vnejsi: ven, Ls, Rp, Rvnej, rozmerX: Ls + 2 * Rvnej, rozmerY: 2 * Rvnej,
      okraj: ven ? ven.Rp - Z.hf - koren : d.okraj };
  }
  /** Otvory pro hrot: Ø dole (u papíru) a nahoře (kužel podle hrotu). */
  function otvorHrotu(p, tl) {
    const o = p.otvory, h = o.hrot === 'vlastni' ? { prumer: o.prumer, kuzel: o.kuzel } : HROTY[o.hrot];
    const D0 = h.prumer + o.vule, D1 = D0 + 2 * tl * Math.tan(rad(h.kuzel));
    return { D0, D1, r0: D0 / 2, r1: D1 / 2, hrot: h.prumer, kuzel: h.kuzel };
  }
  /** Otvory kolečka se z zuby: [{x, y, d, a}] od okraje ke středu (číslo otvoru = index + 1). */
  function otvoryKolecka(p, z) {
    const Z = zub(p), o = p.otvory, oh = otvorHrotu(p, p.dil.kolecko), rT = oh.r1, stena = 0.8, D = 2 * rT + stena;
    const rf = roztecR(Z, z) - Z.hf, rMax = rf - o.okraj - rT, rMin = Math.min(o.odStredu, rMax), out = [];
    if (rMax < 0) return out;
    const volno = (x, y) => out.every(q => Math.hypot(q.x - x, q.y - y) >= D - 1e-9);
    const pridej = (d, a) => out.push({ x: d * Math.cos(a), y: d * Math.sin(a), d, a });
    if (o.rozlozeni === 'rada') {
      const ramen = Math.max(1, Math.ceil(D / o.krok - 1e-9));
      for (let i = 0, d = rMax; d >= rMin - 1e-9 && i < 200; i++, d -= o.krok) {
        if (d < 1e-6) { if (volno(0, 0)) pridej(0, 0); break; }
        let a = TAU * (i % ramen) / ramen;
        if (!volno(d * Math.cos(a), d * Math.sin(a))) {         // u středu se ramena sbíhají – zkus jiný úhel
          let ok = false;
          for (let k = 1; k < 72 && !ok; k++) { const b = a + TAU * k / 72; if (volno(d * Math.cos(b), d * Math.sin(b))) { a = b; ok = true; } }
          if (!ok) continue;
        }
        pridej(d, a);
      }
      return out;
    }
    let a = 0, posl = null;
    for (let d = rMax; d >= rMin - 1e-9 && out.length < 200; d -= o.krok) {
      if (d < 1e-6) { if (volno(0, 0)) pridej(0, 0); break; }
      let start = a;
      if (posl) {
        const c = (d * d + posl.d * posl.d - D * D) / (2 * d * posl.d);
        start = posl.a + (c >= 1 ? 0 : c <= -1 ? Math.PI : Math.acos(c));
      }
      let nasel = null;
      for (let k = 0; k < 120 && nasel === null; k++) { const b = start + rad(3) * k; if (volno(d * Math.cos(b), d * Math.sin(b))) nasel = b; }
      if (nasel === null) continue;
      pridej(d, nasel); posl = out[out.length - 1]; a = nasel;
    }
    return out;
  }

  /** Seznam dílů podle druhu (specifikace pro postav). */
  function seznamDilu(p) {
    const Z = zub(p), out = [], H = [];
    const kolecko = z => ({ druh: 'kolecko', zuby: z, jmeno: 'kolecko_' + z, nazev: `Kolečko ${z}` });
    const prstenec = (a, b) => ({ druh: 'prstenec', vnitrni: a, vnejsi: b, jmeno: 'prstenec_' + a + (b ? '_' + b : ''), nazev: `Prstenec ${a}${b ? '/' + b : ''}` });
    const draha = () => {
      const g = geometrieDrahy(p, Z);
      return { druh: 'draha', jmeno: g.tvar === 'tyc' ? 'tyc' : 'draha', nazev: g.tvar === 'tyc' ? `Tyč ${p.draha.oblouk}+2×${p.draha.rovne}` : `Dráha ${p.draha.oblouk}+2×${p.draha.rovne}` };
    };
    if (p.druh === 'sada') {
      const k = ctiKolecka(p.sada.kolecka), r = ctiPrstence(p.sada.prstence);
      for (const x of r.seznam) out.push(prstenec(x.vnitrni, x.vnejsi));
      if (p.sada.draha) out.push(draha());
      for (const z of k.seznam.slice().sort((a, b) => b - a)) out.push(kolecko(z));
      if (k.chyby.length) H.push({ uroven: 'varovani', text: `Kolečka: neplatné položky „${k.chyby.join('“, „')}“ (celá čísla 12–240) – vynechány.`, pole: 'sada.kolecka' });
      if (r.chyby.length) H.push({ uroven: 'varovani', text: `Prstence: neplatné položky „${r.chyby.join('“, „')}“ (zápis 96 nebo 96/144, vnější > vnitřní) – vynechány.`, pole: 'sada.prstence' });
      if (k.navic) H.push({ uroven: 'info', text: `Sada má nejvýš 16 koleček – ${k.navic} vynecháno.`, pole: 'sada.kolecka' });
      if (r.navic) H.push({ uroven: 'info', text: `Sada má nejvýš 4 prstence – ${r.navic} vynecháno.`, pole: 'sada.prstence' });
    } else if (p.druh === 'kolecko') out.push(kolecko(p.kolecko.zuby));
    else if (p.druh === 'prstenec') out.push(prstenec(p.prstenec.vnitrni, p.prstenec.vnejsi));
    else if (p.druh === 'draha') out.push(draha());
    else {
      out.push({ druh: 'kalibrace', jmeno: 'kalibrace_vysek', nazev: `Výsek prstence ${p.kalibrace.zuby} – ${p.kalibrace.skupin} vůle` });
      out.push(Object.assign(kolecko(p.kalibrace.kolecko), { jmeno: 'kalibrace_kolecko_' + p.kalibrace.kolecko }));
    }
    return { dily: out, hlaseni: H };
  }

  /** Rozměry dílu (bez manifoldu): poloměry, tloušťka, vnější obrys, dutina pro vnoření. */
  function rozmeryDilu(p, spec) {
    const Z = zub(p);
    if (spec.druh === 'kolecko') {
      const r = roztecR(Z, spec.zuby);
      return { tl: p.dil.kolecko, roztec: 2 * r, hlava: 2 * (r + Z.ha), pata: 2 * (r - Z.hf), R: r + Z.ha, dutina: null };
    }
    if (spec.druh === 'prstenec') {
      const ri = roztecR(Z, spec.vnitrni), ro = spec.vnejsi ? roztecR(Z, spec.vnejsi) : 0;
      const Rv = spec.vnejsi ? ro + Z.ha : ri + Z.hf + p.prstenec.okraj;
      const okraj = spec.vnejsi ? (ro - Z.hf) - (ri + Z.hf) : p.prstenec.okraj;
      return { tl: p.dil.prstenec, roztec: 2 * ri, roztecVnejsi: 2 * ro, hlava: 2 * (ri - Z.ha), pata: 2 * (ri + Z.hf), R: Rv, okraj,
        stredOkraje: (ri + Z.hf + (spec.vnejsi ? ro - Z.hf : Rv)) / 2, dutina: { R: ri - Z.ha, Ls: 0 } };
    }
    if (spec.druh === 'draha') {
      const g = geometrieDrahy(p, Z);
      return { tl: p.dil.prstenec, g, R: Math.hypot(g.rozmerX / 2, g.rozmerY / 2), rozmerX: g.rozmerX, rozmerY: g.rozmerY,
        dutina: g.vnitrni ? { R: g.Rp - Z.ha, Ls: g.Ls } : null };
    }
    const k = p.kalibrace, ri = roztecR(Z, k.zuby);
    return { tl: p.dil.prstenec, roztec: 2 * ri, R: ri + Z.hf + 8, dutina: null };
  }

  /** Odvozené hodnoty projektu (bez manifoldu). */
  function odvozene(p) {
    const Z = zub(p), s = seznamDilu(p);
    const dily = s.dily.map(d => Object.assign(d, { roz: rozmeryDilu(p, d) }));
    return { Z, dily, hlaseniSeznamu: s.hlaseni, otvor: otvorHrotu(p, p.dil.kolecko), draha: geometrieDrahy(p, Z) };
  }

  /* ---------------- popisek: jednotahové číslice ---------------- */
  /** Číslice na mřížce 0,6 × 1 (y nahoru) – lomené čáry. */
  const ZNAKY = {
    0: [[[0, 0], [0.6, 0], [0.6, 1], [0, 1], [0, 0]]], 1: [[[0.3, 0], [0.3, 1], [0.08, 0.8]]],
    2: [[[0, 1], [0.6, 1], [0.6, 0.5], [0, 0.5], [0, 0], [0.6, 0]]], 3: [[[0, 1], [0.6, 1], [0.6, 0], [0, 0]], [[0.12, 0.5], [0.6, 0.5]]],
    4: [[[0, 1], [0, 0.45], [0.6, 0.45]], [[0.45, 0.75], [0.45, 0]]], 5: [[[0.6, 1], [0, 1], [0, 0.5], [0.6, 0.5], [0.6, 0], [0, 0]]],
    6: [[[0.6, 1], [0, 1], [0, 0], [0.6, 0], [0.6, 0.5], [0, 0.5]]], 7: [[[0, 1], [0.6, 1], [0.2, 0]]],
    8: [[[0, 0], [0.6, 0], [0.6, 1], [0, 1], [0, 0]], [[0, 0.5], [0.6, 0.5]]], 9: [[[0.6, 0.5], [0, 0.5], [0, 1], [0.6, 1], [0.6, 0], [0, 0]]],
    '/': [[[0, 0], [0.45, 1]]], '+': [[[0.05, 0.5], [0.55, 0.5]], [[0.3, 0.25], [0.3, 0.75]]],
  };
  /** Rozměry popisku: šířka, výška, tloušťka čáry (mm). */
  function rozmerPopisku(text, h) {
    const w = Math.max(0.6, 0.14 * h), krok = 0.6 * h + 0.32 * h + w;
    return { w, sirka: text.length * krok - 0.32 * h, vyska: h + w, krok };
  }
  /** Úsečky popisku (střed textu v 0,0) – [[x0,y0,x1,y1], …]. */
  function usekyPopisku(text, h) {
    const R = rozmerPopisku(text, h), out = [];
    let x = -R.sirka / 2 + R.w / 2;
    for (const ch of text) {
      for (const cara of ZNAKY[ch] || []) for (let i = 1; i < cara.length; i++) out.push([x + cara[i - 1][0] * h, cara[i - 1][1] * h - h / 2, x + cara[i][0] * h, cara[i][1] * h - h / 2]);
      x += R.krok;
    }
    return out;
  }
  /** Najde místo pro popisek kolečka mimo otvory: {x, y, h} nebo null. */
  function mistoPopisku(text, hMax, rf, otvory, rT) {
    for (let h = hMax; h >= 2 - 1e-9; h -= 0.5) {
      const R = rozmerPopisku(text, h), rl = Math.hypot(R.sirka, R.vyska) / 2 + 0.5;
      const ok = (x, y) => Math.hypot(x, y) + rl <= rf - 0.8 && otvory.every(q => Math.hypot(q.x - x, q.y - y) >= rl + rT + 0.5);
      if (ok(0, 0)) return { x: 0, y: 0, h };
      for (let d = 1; d + rl <= rf - 0.8; d += 0.5) for (let k = 0; k < 48; k++) {
        const a = Math.PI / 2 + TAU * k / 48, x = d * Math.cos(a), y = d * Math.sin(a);
        if (ok(x, y)) return { x, y, h };
      }
    }
    return null;
  }

  /* ---------------- stavba přes manifold ---------------- */
  const segmenty = r => Math.max(32, Math.min(360, Math.ceil(TAU * r / 0.6 / 4) * 4));

  /** Postaví díly. w = inicializovaný manifold; volby.dily = vlastní seznam specifikací (jinak podle projektu).
      → {dily: [{jmeno, nazev, poz, idx, objem, barva, otocit, teles, spec, roz, obrys, diry, popisek, kapsy, spendliky}], o, cas} */
  function postav(w, p, volby = {}) {
    const t0 = Date.now(), o = odvozene(p), Z = o.Z;
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const poly = body => kk(new CS([body], 'NonZero'));
    const kruh = (r, x = 0, y = 0, n) => kk(kk(CS.circle(r, n || segmenty(r))).translate([x, y]));
    const kruhDira = (r, x = 0, y = 0) => { const n = Math.max(16, segmenty(r)); return kk(kk(CS.circle(r / Math.cos(Math.PI / n), n)).translate([x, y])); };
    const obdelnik = (x0, y0, x1, y1) => kk(kk(CS.square([x1 - x0, y1 - y0])).translate([x0, y0]));
    const vysun = (cs, za, zb) => kk(kk(cs.extrude(zb - za)).translate([0, 0, za]));
    /** Oblý profil: vůle = posun obrysu (podil = ztenčení zubu na roztečné kružnici, výchozí polovina vůle). */
    const oblyOffset = (cs, ven, podil = Z.b / 2) => (Z.profil === 'obly' && Math.abs(podil) > 1e-6 ? kk(cs.offset((ven ? 1 : -1) * podil / 2, 'Round', 2, 12)) : cs);
    /** Ozubené kolo (vnější zuby) jako CrossSection; t = vnejsi()/dira(). */
    const kolo = (z, t, rot = 0) => poly(obrysKola(z, Z, t, rot));
    /** Stadion s ozubením po obvodu: konce = kolo z (zuby v ±90°), rovné úseky = hřeben, Ls = délka rovného úseku. */
    function stadion(zo, ns, t) {
      const Ls = ns * Z.roztec, Rp = roztecR(Z, zo);
      if (ns === 0) return kolo(zo, t, zo % 4 === 0 ? 0 : Math.PI / zo);
      const rot = zo % 4 === 0 ? 0 : Math.PI / zo, g = kolo(zo, t, rot), B = Rp + t.ha + 5, e = 0.004;
      const prava = kk(kk(g.translate([Ls / 2, 0])).intersect(obdelnik(Ls / 2, -B, Ls / 2 + B, B)));
      const leva = kk(kk(g.translate([-Ls / 2, 0])).intersect(obdelnik(-Ls / 2 - B, -B, -Ls / 2, B)));
      const horni = hrebenHrana(-Ls / 2 - Z.roztec, Ls / 2 + Z.roztec, Z, t).map(([x, y]) => [x, Rp + y]);
      const dolni = horni.map(([x, y]) => [x, -y]);                 // spodní hrana zleva doprava, horní zprava doleva
      const stred = kk(poly(dolni.concat(horni.slice().reverse())).intersect(obdelnik(-Ls / 2 - e, -B, Ls / 2 + e, B)));
      return kk(CS.union([prava, leva, stred]));
    }
    const stadionHladky = (R, Ls) => kk(CS.union([kruh(R, Ls / 2, 0), kruh(R, -Ls / 2, 0), obdelnik(-Ls / 2, -R, Ls / 2, R)]));

    /** Popisek jako CrossSection (střed v x, y, natočení uhel °). */
    function popisekCS(text, h, x, y, uhel) {
      const R = rozmerPopisku(text, h), cary = [];
      for (const [x0, y0, x1, y1] of usekyPopisku(text, h)) cary.push(kk(CS.hull([kruh(R.w / 2, x0, y0, 12), kruh(R.w / 2, x1, y1, 12)])));
      return kk(kk(kk(CS.union(cary)).rotate(uhel || 0)).translate([x, y]));
    }

    /** 2D obrys + 3D prvky jednoho dílu. */
    function dil2D(spec) {
      const roz = spec.roz || rozmeryDilu(p, spec), tl = roz.tl;
      const r = { cs: null, diry: [], kapsy: [], spendliky: [], popisek: null, tl, roz, roztece: [] };
      const pp = p.popisek, up = p.upevneni;
      if (spec.druh === 'kolecko') {
        const z = spec.zuby, rp = roztecR(Z, z), rf = rp - Z.hf;
        r.cs = oblyOffset(kolo(z, vnejsi(Z)), false);
        r.roztece.push({ typ: 'kruh', r: rp });
        const oh = otvorHrotu(p, tl);
        r.diry = otvoryKolecka(p, z).map(q => Object.assign({ r0: oh.r0, r1: oh.r1 }, q));
        if (pp.typ !== 'zadny') {
          const m = mistoPopisku(String(z), pp.vyska, rf, r.diry, oh.r1);
          if (m) r.popisek = { text: String(z), x: m.x, y: m.y, h: m.h, uhel: 0 };
        }
        return r;
      }
      if (spec.druh === 'prstenec') {
        const ri = roztecR(Z, spec.vnitrni);
        const ven = spec.vnejsi ? oblyOffset(kolo(spec.vnejsi, vnejsi(Z)), false) : kruh(roz.R);
        let cs = kk(ven.subtract(oblyOffset(kolo(spec.vnitrni, dira(Z)), true)));
        r.roztece.push({ typ: 'kruh', r: ri }); if (spec.vnejsi) r.roztece.push({ typ: 'kruh', r: roztecR(Z, spec.vnejsi) });
        const rs = roz.stredOkraje, n = up.pocet;
        for (let i = 0; i < n && up.typ !== 'nic'; i++) {
          const a = rad(90 + 180 / n + 360 * i / n);
          (up.typ === 'kapsy' ? r.kapsy : r.spendliky).push({ x: rs * Math.cos(a), y: rs * Math.sin(a), r: (up.typ === 'kapsy' ? up.podlozka + 0.4 : up.spendlik) / 2 });
        }
        if (r.spendliky.length) cs = kk(cs.subtract(kk(CS.union(r.spendliky.map(q => kruhDira(q.r, q.x, q.y))))));
        r.cs = cs;
        const text = spec.vnitrni + (spec.vnejsi ? '/' + spec.vnejsi : '');
        if (pp.typ !== 'zadny') {
          for (let h = pp.vyska; h >= 2 - 1e-9; h -= 0.5) {
            const R = rozmerPopisku(text, h);
            if (R.vyska + 1.2 <= roz.okraj && R.sirka < rs * 1.2) { r.popisek = { text, x: 0, y: rs, h, uhel: 0 }; break; }
          }
        }
        return r;
      }
      if (spec.druh === 'draha') {
        const g = roz.g;
        if (g.tvar === 'tyc') {
          r.cs = oblyOffset(stadion(g.vnejsi.oblouk, p.draha.rovne, vnejsi(Z)), false);
          r.roztece.push({ typ: 'stadion', R: g.Rp, Ls: g.Ls });
          const sir = g.Rp - Z.hf;
          if (up.typ === 'spendliky' && g.Ls > 20) for (const x of [-g.Ls / 4, g.Ls / 4]) r.spendliky.push({ x, y: 0, r: up.spendlik / 2 });
          if (r.spendliky.length) r.cs = kk(r.cs.subtract(kk(CS.union(r.spendliky.map(q => kruhDira(q.r, q.x, q.y))))));
          const text = String(g.vnejsi.N);
          if (pp.typ !== 'zadny') for (let h = pp.vyska; h >= 2 - 1e-9; h -= 0.5) {
            const R = rozmerPopisku(text, h);
            if (R.vyska + 1.2 <= 2 * sir && R.sirka + 2 < Math.max(g.Ls / 2 - up.spendlik, 2 * sir)) { r.popisek = { text, x: 0, y: 0, h, uhel: 0 }; break; }
          }
          return r;
        }
        const ven = g.vnejsi ? oblyOffset(stadion(g.vnejsi.oblouk, p.draha.rovne, vnejsi(Z)), false) : stadionHladky(g.Rvnej, g.Ls);
        let cs = kk(ven.subtract(oblyOffset(stadion(g.vnitrni.oblouk, p.draha.rovne, dira(Z)), true)));
        r.roztece.push({ typ: 'stadion', R: g.Rp, Ls: g.Ls }); if (g.vnejsi) r.roztece.push({ typ: 'stadion', R: g.vnejsi.Rp, Ls: g.Ls });
        const ys = (g.Rp + Z.hf + (g.vnejsi ? g.vnejsi.Rp - Z.hf : g.Rvnej)) / 2;
        if (up.typ !== 'nic') {
          const body = [[g.Ls / 2 + ys, 0], [-g.Ls / 2 - ys, 0]];
          if (g.Ls > 30) body.push([g.Ls / 4, -ys], [-g.Ls / 4, -ys], [g.Ls / 4, ys], [-g.Ls / 4, ys]);
          else body.push([0, -ys]);
          for (const [x, y] of body.slice(0, Math.max(2, up.pocet))) (up.typ === 'kapsy' ? r.kapsy : r.spendliky).push({ x, y, r: (up.typ === 'kapsy' ? up.podlozka + 0.4 : up.spendlik) / 2 });
        }
        if (r.spendliky.length) cs = kk(cs.subtract(kk(CS.union(r.spendliky.map(q => kruhDira(q.r, q.x, q.y))))));
        r.cs = cs;
        const text = `${g.vnitrni.N}${g.vnejsi ? '/' + g.vnejsi.N : ''}`;
        if (pp.typ !== 'zadny') for (let h = pp.vyska; h >= 2 - 1e-9; h -= 0.5) {
          const R = rozmerPopisku(text, h), volne = g.Ls / 2 - 2 - (r.spendliky.length || r.kapsy.length ? (up.typ === 'kapsy' ? up.podlozka : up.spendlik) : 0);
          if (R.vyska + 1.2 <= g.okraj && R.sirka / 2 <= Math.max(volne, 0)) { r.popisek = { text, x: 0, y: -ys, h, uhel: 0 }; break; }
        }
        return r;
      }
      // kalibrace: výsek prstence se skupinami zubů s různou vůlí, zářezy na vnějším oblouku
      const k = p.kalibrace, z = k.zuby, ri = roztecR(Z, z), kz = TAU / z, n = k.zubu, S = k.skupin;
      const rIn = ri - Z.ha - 1.5, rOut = ri + Z.hf + 8;
      const hranice = i => kz / 2 + (i * n - S * n / 2) * kz;      // středy zubů prstence
      const a0 = hranice(0) - kz, a1 = hranice(S) + kz;
      const sektor = (b0, b1, rr0, rr1) => {
        const N = Math.max(8, Math.ceil((b1 - b0) * rr1 / 0.6)), pts = [];
        for (let i = 0; i <= N; i++) { const a = b0 + (b1 - b0) * i / N; pts.push([rr1 * Math.cos(a), rr1 * Math.sin(a)]); }
        for (let i = N; i >= 0; i--) { const a = b0 + (b1 - b0) * i / N; pts.push([rr0 * Math.cos(a), rr0 * Math.sin(a)]); }
        return poly(pts);
      };
      const telo = sektor(a0, a1, rIn, rOut);
      const kousky = [kk(oblyOffset(kolo(z, dira(Z)), true).intersect(sektor(a0 - 0.01, hranice(0), 0.5, rOut + 5)))];
      const vule = [];
      for (let i = 0; i < S; i++) {
        const b = Math.max(0, Z.b + (i - 1) * k.krok);
        vule.push(b);
        // podíl prstence = celková vůle − podíl kolečka (Z.b / 2)
        const bp = 2 * (b - Z.b / 2);
        const Zi = Object.assign({}, Z, { b: bp });
        kousky.push(kk(oblyOffset(kolo(z, dira(Zi, bp)), true, bp / 2).intersect(sektor(hranice(i), hranice(i + 1), 0.5, rOut + 5))));
      }
      kousky.push(kk(oblyOffset(kolo(z, dira(Z)), true).intersect(sektor(hranice(S), a1 + 0.01, 0.5, rOut + 5))));
      let cs = kk(telo.subtract(kk(CS.union(kousky))));
      // zářezy: skupina i má i + 1 zářezů (V, hloubka 1,2 mm) uprostřed svého oblouku
      const zarezy = [];
      for (let i = 0; i < S; i++) {
        const am = (hranice(i) + hranice(i + 1)) / 2, kr = 2.2 / rOut;
        for (let j = 0; j <= i; j++) {
          const a = am + (j - i / 2) * kr, c = Math.cos(a), s = Math.sin(a), tx = -s, ty = c;
          zarezy.push(poly([[(rOut + 1) * c - 0.8 * tx, (rOut + 1) * s - 0.8 * ty], [(rOut - 1.2) * c, (rOut - 1.2) * s], [(rOut + 1) * c + 0.8 * tx, (rOut + 1) * s + 0.8 * ty]]));
        }
      }
      cs = kk(cs.subtract(kk(CS.union(zarezy))));
      // natočit střed výseku nahoru (90°)
      const otoc = 90 - ((a0 + a1) / 2) * 180 / Math.PI;
      r.cs = kk(cs.rotate(otoc));
      r.roztece.push({ typ: 'oblouk', r: ri, a0: a0 + rad(otoc), a1: a1 + rad(otoc) });
      r.kalibrace = { vule, skupin: S, zubu: n, natoceni: otoc };
      return r;
    }

    try {
      const specs = volby.dily || o.dily, dily = [];
      for (const spec0 of specs) {
        const spec = Object.assign({}, spec0, { roz: spec0.roz || rozmeryDilu(p, spec0) });
        const d = dil2D(spec), tl = d.tl;
        const obrys = d.cs.toPolygons().map(pl => pl.map(q => [q[0], q[1]]));
        let telo = vysun(d.cs, 0, tl);
        const odeber = [], pridat = [];
        for (const q of d.diry) {
          const n = Math.max(16, segmenty(q.r1)), k0 = 1 / Math.cos(Math.PI / n);
          odeber.push(kk(kk(M.cylinder(tl + 0.02, q.r0 * k0, (q.r1 + (q.r1 - q.r0) * 0.01 / tl) * k0, n)).translate([q.x, q.y, -0.01])));
        }
        for (const q of d.kapsy) odeber.push(kk(kk(M.cylinder(p.upevneni.hloubka + 0.01, q.r, q.r, segmenty(q.r))).translate([q.x, q.y, -0.01])));
        if (d.popisek) {
          const pc = popisekCS(d.popisek.text, d.popisek.h, d.popisek.x, d.popisek.y, d.popisek.uhel);
          if (p.popisek.typ === 'razeny') { const hl = Math.min(p.popisek.hloubka, tl - 0.8); odeber.push(vysun(pc, tl - hl, tl + 0.01)); d.popisek.hloubka = hl; }
          else { pridat.push(vysun(pc, tl - 0.01, tl + 0.4)); d.popisek.hloubka = -0.4; }
        }
        if (pridat.length) telo = kk(M.union([telo].concat(pridat)));
        if (odeber.length) telo = kk(M.difference([telo].concat(odeber)));
        const barva = spec.druh === 'kolecko' ? '#4F86D9' : spec.druh === 'prstenec' ? '#D9A441' : spec.druh === 'draha' ? '#5FAF6A' : '#C0504D';
        const s = sit(kk, telo, spec.jmeno, spec.nazev, barva);
        dily.push(Object.assign(s, { spec, roz: spec.roz, obrys, diry: d.diry, kapsy: d.kapsy, spendliky: d.spendliky, popisek: d.popisek, roztece: d.roztece, tl, kalibrace: d.kalibrace || null }));
      }
      return { dily, o, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /** Manifold → síť pro náhled a export (svaření shodných vrcholů ve float32, kontrola těles). */
  function sit(kk, m0, jmeno, nazev, barva, otocit) {
    const m = kk(m0.simplify(1e-4));
    const st = m.status();
    if (st !== 'NoError') throw new Error(`${nazev}: manifold hlásí ${st}`);
    if (m.isEmpty()) throw new Error(`${nazev}: výsledné těleso je prázdné`);
    const casti = m.decompose(), teles = casti.filter(c => c.volume() > 1e-6).length;
    for (const c of casti) c.delete();
    const mesh = m.getMesh(), np = mesh.numProp, vp = mesh.vertProperties, tv = mesh.triVerts;
    const f32 = new Float32Array(3), mapa = new Map(), novy = new Int32Array(vp.length / np), poz0 = [];
    for (let i = 0, v = 0; i < vp.length; i += np, v++) {
      f32[0] = vp[i]; f32[1] = vp[i + 1]; f32[2] = vp[i + 2];
      const kl = f32[0] + ',' + f32[1] + ',' + f32[2];
      let j = mapa.get(kl);
      if (j === undefined) { j = poz0.length / 3; mapa.set(kl, j); poz0.push(f32[0], f32[1], f32[2]); }
      novy[v] = j;
    }
    const idx = [];
    for (let t = 0; t < tv.length; t += 3) {
      const a = novy[tv[t]], b = novy[tv[t + 1]], c = novy[tv[t + 2]];
      if (a !== b && b !== c && a !== c) idx.push(a, b, c);
    }
    let poz = new Float32Array(poz0), ix = new Uint32Array(idx);
    if (!KRAB.kontrolaSite(poz, ix).uzavrena) {
      poz = new Float32Array(vp.length / np * 3);
      for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
      ix = new Uint32Array(tv);
    }
    return { jmeno, nazev, poz, idx: ix, objem: m.volume(), barva, otocit: !!otocit, teles };
  }

  /* ---------------- tisk: rozložení s vnořením koleček do prstenců ---------------- */
  function posun(d, dx, dy) {
    const P = new Float32Array(d.poz);
    for (let i = 0; i < P.length; i += 3) { P[i] += dx; P[i + 1] += dy; }
    return Object.assign({}, d, { poz: P });
  }
  /** Díly na podložce: kusu sad, kolečka (vnorit) uvnitř dutin prstenců a dráhy, ostatní v řadách. */
  function rozlozeni(dily, kusu = 1, podlozka = 220, vnorit = true) {
    const vse = [];
    for (let i = 0; i < kusu; i++) for (const d of dily) vse.push(Object.assign({}, d, { nazev: d.nazev + (kusu > 1 ? ` (${i + 1})` : '') }));
    if (!vnorit) return G.tiskoveRozlozeni(vse, 1, 6, podlozka);
    const hostitele = vse.filter(d => d.roz && d.roz.dutina && d.roz.dutina.R > 10);
    const hoste = vse.filter(d => d.spec && d.spec.druh === 'kolecko').sort((a, b) => b.roz.R - a.roz.R);
    const umisteni = new Map(), vnoreny = new Set(), MEZ = 3;
    for (const g of hoste) {
      const rg = g.roz.R;
      for (const h of hostitele) {
        const { R, Ls } = h.roz.dutina, seznam = umisteni.get(h) || [];
        let nej = null;
        for (let y = -R; y <= R && !nej; y += 1.5) for (let x = -Ls / 2 - R; x <= Ls / 2 + R; x += 1.5) {
          const dx = Math.max(0, Math.abs(x) - Ls / 2);
          if (Math.hypot(dx, y) + rg > R - MEZ) continue;
          if (seznam.some(q => Math.hypot(q.x - x, q.y - y) < q.r + rg + MEZ)) continue;
          nej = { x, y, r: rg, d: g }; break;
        }
        if (nej) { seznam.push(nej); umisteni.set(h, seznam); vnoreny.add(g); break; }
      }
    }
    const vnejsi = vse.filter(d => !vnoreny.has(d));
    const pol = G.tiskoveRozlozeni(vnejsi, 1, 6, podlozka), out = pol.slice();
    pol.forEach((d, i) => {
      const puv = vnejsi[i], s = umisteni.get(puv);
      if (!s) return;
      const dx = d.poz[0] - puv.poz[0], dy = d.poz[1] - puv.poz[1];
      for (const q of s) out.push(posun(q.d, dx + q.x, dy + q.y));
    });
    return out;
  }

  /* ---------------- kontroly ---------------- */
  /** Kód pevného dílu simulace → popis a počet zubů. */
  function pevnyDil(p, kod) {
    const Z = zub(p), g = geometrieDrahy(p, Z);
    if (kod === 'D') return g.vnitrni ? { typ: 'stadion', vne: false, N: g.vnitrni.N, oblouk: g.vnitrni.oblouk, R: g.Rp, Ls: g.Ls, nazev: `dráha uvnitř (${g.vnitrni.N} z)` } : null;
    if (kod === 'DV') return g.vnejsi ? { typ: 'stadion', vne: true, N: g.vnejsi.N, oblouk: g.vnejsi.oblouk, R: g.vnejsi.Rp, Ls: g.Ls, nazev: `${g.tvar === 'tyc' ? 'tyč' : 'dráha'} zvenku (${g.vnejsi.N} z)` } : null;
    const n = Number(kod.slice(1));
    return { typ: 'kruh', vne: kod[0] === 'V', N: n, oblouk: n, R: roztecR(Z, n), Ls: 0, nazev: kod[0] === 'V' ? `${n} zvenku` : `prstenec ${n} uvnitř` };
  }
  /** Vrstva simulace → rozbor (bez bodů): zuby, otvor, cípy, oběhy, chyby. */
  function rozborVrstvy(p, v) {
    const Z = zub(p), f = pevnyDil(p, v.pevny), zw = v.kolecko, ot = otvoryKolecka(p, zw);
    const r = { f, zw, rw: roztecR(Z, zw), otvory: ot, otvor: null, chyba: '', varovani: '' };
    if (!f) { r.chyba = v.pevny === 'D' ? 'Tyč nemá vnitřní ozubení – zvolte „zvenku“.' : 'Dráha nemá vnější ozubení.'; return r; }
    if (!ot.length) { r.chyba = `Kolečko ${zw} nemá žádný otvor pro hrot.`; return r; }
    r.otvor = ot[Math.min(v.otvor, ot.length) - 1];
    r.otvorCislo = Math.min(v.otvor, ot.length);
    if (!f.vne) {
      const rozdil = f.oblouk - zw;
      if (rozdil <= 0) r.chyba = `Kolečko ${zw} se do ${f.typ === 'kruh' ? 'prstence ' + f.N : 'oblouku dráhy (' + f.oblouk + ' z)'} nevejde.`;
      else if (rozdil < Z.minRozdil) r.chyba = `Kolečko ${zw} je na ${f.typ === 'kruh' ? 'prstenec ' + f.N : 'oblouk dráhy ' + f.oblouk + ' z'} moc velké – rozdíl ${rozdil} zubů, zuby se zadřou (nejméně ${Z.minRozdil}).`;
    }
    const g = nsd(f.N, zw);
    r.nsd = g; r.cipu = f.N / g; r.obehu = zw / g; r.otacek = Math.abs(f.vne ? f.N + zw : f.N - zw) / g;
    r.delkaDrahy = f.N * Z.roztec;
    return r;
  }

  function kontroly(p) {
    const H = [], o = odvozene(p), Z = o.Z;
    const hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava });
    for (const h of o.hlaseniSeznamu) hl(h.uroven, h.text, h.pole);
    if (!o.dily.length) hl('chyba', 'Sada je prázdná – zadejte aspoň jedno kolečko nebo prstenec.', 'sada.kolecka', { text: 'základní sada', zmeny: { 'sada.kolecka': VYCHOZI.sada.kolecka, 'sada.prstence': VYCHOZI.sada.prstence } });
    const kolecka = o.dily.filter(d => d.druh === 'kolecko'), prstence = o.dily.filter(d => d.druh === 'prstenec');

    /* ozubení */
    const t = vnejsi(Z);
    if (Z.profil === 'evolventa' && kolecka.length) {
      const zmin = Math.min(...kolecka.map(d => d.zuby)), sp = spickaZubu(zmin, Z, t);
      if (sp < 0.45) hl('varovani', `Špička zubu kolečka ${zmin} má jen ${fmt(sp, 2)} mm – tryska 0,4 ji nevytiskne; zvětšete modul nebo zkraťte hlavu.`, ['ozubeni.modul', 'ozubeni.hlava'],
        { text: 'modul 1', pole: 'ozubeni.modul', hodnota: Math.max(1, p.ozubeni.modul) });
    }
    if (Z.m < 0.8) hl('varovani', `Modul ${fmt(Z.m, 2)} mm je na tisk tryskou 0,4 jemný – zuby se slijí; doporučeno 0,8–1,5 mm.`, 'ozubeni.modul', { text: 'modul 1', pole: 'ozubeni.modul', hodnota: 1 });
    const zMale = kolecka.filter(d => d.zuby < 18).map(d => d.zuby);
    if (zMale.length && Z.profil === 'evolventa') hl('varovani', `Kolečko ${zMale.join(', ')} má méně než 18 zubů – evolventa se podřezává a v záběru drhne; volte aspoň 18 nebo oblý profil.`, ['kolecko.zuby', 'sada.kolecka']);
    if (Z.b < 0.05) hl('varovani', 'Bez vůle se tištěné zuby zadírají – nastavte aspoň 0,1 mm (vyzkoušejte kalibrační vzorek).', 'ozubeni.vule', { text: 'vůle 0,15', pole: 'ozubeni.vule', hodnota: 0.15 });

    /* kolečka a otvory */
    const oh = o.otvor;
    for (const d of kolecka) {
      const ot = otvoryKolecka(p, d.zuby), rf = roztecR(Z, d.zuby) - Z.hf;
      if (!ot.length) hl('chyba', `Do kolečka ${d.zuby} se nevejde žádný otvor Ø ${fmt(oh.D1, 1)} (pata zubů Ø ${fmt(2 * rf, 1)}, stěna ${fmt(p.otvory.okraj, 1)}).`, ['otvory.okraj', 'otvory.hrot'],
        rf - 0.8 - oh.r1 >= 0 ? { text: 'stěna 0,8 mm', pole: 'otvory.okraj', hodnota: 0.8 } : undefined);
      else if (ot.length < 3 && p.druh !== 'kalibrace') hl('info', `Kolečko ${d.zuby} má jen ${ot.length} ${ot.length === 1 ? 'otvor' : 'otvory'}.`, 'otvory.krok');
      for (const q of ot) if (q.d + oh.r1 > rf - p.otvory.okraj + 1e-6) hl('chyba', `Otvor kolečka ${d.zuby} zasahuje do ozubení.`, 'otvory.okraj');
    }
    if (oh.D0 < 0.8) hl('varovani', `Otvor Ø ${fmt(oh.D0, 2)} mm je na tisk malý – zalije se.`, 'otvory.vule');
    if (p.otvory.hrot === 'vlastni' && p.otvory.prumer > 3) hl('info', 'Velký hrot: menší kolečka budou mít málo otvorů.', 'otvory.prumer');

    /* prstence */
    for (const d of prstence) {
      const roz = d.roz;
      if (d.vnejsi && roz.okraj < 3) {
        const min = Math.ceil((roztecR(Z, d.vnitrni) + 2 * Z.hf + 3) * 2 / Z.m);
        hl('chyba', `Prstenec ${d.vnitrni}/${d.vnejsi}: mezi patami vnitřních a vnějších zubů zbývá ${fmt(roz.okraj, 1)} mm (nejméně 3).`, ['prstenec.vnejsi', 'sada.prstence'],
          p.druh === 'prstenec' ? { text: `vnější ${min} zubů`, pole: 'prstenec.vnejsi', hodnota: min } : undefined);
      }
      const up = p.upevneni;
      if (up.typ === 'kapsy' && roz.okraj < up.podlozka + 2.4) hl('varovani', `Prstenec ${d.vnitrni}: kapsa Ø ${fmt(up.podlozka + 0.4, 1)} se do okraje ${fmt(roz.okraj, 1)} mm nevejde.`, 'upevneni.podlozka',
        { text: 'špendlíky', pole: 'upevneni.typ', hodnota: 'spendliky' });
      if (up.typ === 'spendliky' && roz.okraj < up.spendlik + 2) hl('varovani', `Prstenec ${d.vnitrni}: otvor pro špendlík se do okraje ${fmt(roz.okraj, 1)} mm nevejde.`, 'upevneni.spendlik');
      if (p.popisek.typ !== 'zadny' && roz.okraj < 2 + 1.6) hl('info', `Prstenec ${d.vnitrni}: číslo se do úzkého okraje nevejde – bude bez popisku.`, 'popisek.vyska');
    }
    if (p.upevneni.typ === 'kapsy' && p.upevneni.hloubka > Math.min(p.dil.prstenec - 1, 1.2)) hl('varovani', `Kapsa hloubky ${fmt(p.upevneni.hloubka, 1)} mm zeslabí prstenec – stačí 0,4–0,8 mm.`, 'upevneni.hloubka',
      { text: 'hloubka 0,6', pole: 'upevneni.hloubka', hodnota: 0.6 });
    if (p.upevneni.typ === 'kapsy' && (prstence.length || o.dily.some(d => d.druh === 'draha'))) hl('info', `Kapsy zespodu mají strop – tiskárna ho přemostí (Ø ${fmt(p.upevneni.podlozka + 0.4, 1)} mm).`, 'upevneni.typ');

    /* dráha */
    const dr = o.dily.find(d => d.druh === 'draha');
    if (dr) {
      const g = dr.roz.g;
      if (g.tvar === 'stadion' && g.okraj < 3) hl('chyba', `Okraj dráhy ${fmt(g.okraj, 1)} mm je příliš úzký.`, 'draha.okraj', { text: 'okraj 8', pole: 'draha.okraj', hodnota: 8 });
      if (g.tvar === 'tyc' && g.Rp - Z.hf < 3) hl('chyba', 'Tyč je příliš úzká – zvětšete počet zubů oblouku.', 'draha.oblouk', { text: 'oblouk 16 zubů', pole: 'draha.oblouk', hodnota: 16 });
      if (g.tvar === 'tyc' && p.draha.oblouk < 16 && Z.profil === 'evolventa') hl('info', 'Konce tyče s méně než 16 zuby: kolečko kolem nich přeskakuje snadněji – kreslete pomalu.', 'draha.oblouk');
    }

    /* kalibrace */
    if (p.druh === 'kalibrace') {
      const k = p.kalibrace;
      if (k.zuby - k.kolecko < Z.minRozdil) hl('chyba', `Kolečko ${k.kolecko} je na výsek prstence ${k.zuby} moc velké (rozdíl nejméně ${Z.minRozdil} zubů).`, 'kalibrace.kolecko',
        { text: `kolečko ${k.zuby - Z.minRozdil - 4}`, pole: 'kalibrace.kolecko', hodnota: Math.max(12, k.zuby - Z.minRozdil - 4) });
      const vule = Array.from({ length: k.skupin }, (_, i) => Math.max(0, Z.b + (i - 1) * k.krok));
      hl('info', `Vzorek: skupiny zubů s vůlí ${vule.map((b, i) => `${i + 1} zářez${i ? (i < 4 ? 'y' : 'ů') : ''} = ${fmt(b, 2)} mm`).join(' · ')}.`, 'kalibrace.krok');
      if (Z.b - k.krok < 0) hl('info', 'Nejtěsnější skupina vyšla se zápornou vůlí – použita nula.', 'kalibrace.krok');
    }

    /* velikost a tloušťka */
    for (const d of o.dily) {
      const roz = d.roz, sx = d.druh === 'draha' ? roz.rozmerX : 2 * roz.R, sy = d.druh === 'draha' ? roz.rozmerY : 2 * roz.R;
      if (Math.min(sx, sy) > p.tisk.podlozka || Math.max(sx, sy) > p.tisk.podlozka * Math.SQRT2 - 5) hl('varovani', `${d.nazev} (${fmt(sx, 0)} × ${fmt(sy, 0)} mm) se na podložku ${fmt(p.tisk.podlozka, 0)} mm nevejde.`, ['tisk.podlozka', 'ozubeni.modul']);
      else if (Math.max(sx, sy) > p.tisk.podlozka) hl('info', `${d.nazev}: delší než podložka – na tisk ho ve sliceru natočte úhlopříčně.`, 'tisk.podlozka');
    }
    if (p.dil.kolecko > p.dil.prstenec + 0.01 && (prstence.length || dr)) hl('info', 'Kolečko je silnější než prstenec – hrot propisky se o hranu prstence může zachytit.', 'dil.kolecko');
    if (p.popisek.typ === 'razeny' && p.popisek.hloubka > p.dil.kolecko - 0.8) hl('info', `Ražené číslo omezeno na hloubku ${fmt(p.dil.kolecko - 0.8, 1)} mm (pod ním aspoň 0,8 mm).`, 'popisek.hloubka');

    /* simulace */
    p.sim.vrstvy.forEach((v, i) => {
      const r = rozborVrstvy(p, v);
      if (r.chyba) hl('varovani', `Obrazec – vrstva ${i + 1}: ${r.chyba}`, null,
        r.f && !r.f.vne && r.f.oblouk - Z.minRozdil >= 12 ? { text: `kolečko ${Math.min(r.f.oblouk - Z.minRozdil, 84)}`, pole: `sim.vrstvy.${i}.kolecko`, hodnota: Math.min(r.f.oblouk - Z.minRozdil, 84) } : undefined);
      else if (v.otvor > r.otvory.length) hl('info', `Obrazec – vrstva ${i + 1}: kolečko ${v.kolecko} má jen ${r.otvory.length} otvorů, použit otvor ${r.otvory.length}.`);
    });
    return H;
  }

  /** Rozbor převisů v tiskové poloze (díly leží spodní plochou na podložce). */
  function rozborDilu(p, model) {
    return model.dily.map(d => Object.assign({ d }, G.rozborTisku(d, p.tisk.uhel)));
  }
  function kontrolyModelu(p, model) {
    const H = [];
    for (const { d, previs, most } of rozborDilu(p, model)) {
      if (previs > 3) H.push({ uroven: 'varovani', pole: [], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(previs, 0)} mm² – potřebuje podpory.` });
      if (most > 0.5 && !(d.kapsy && d.kapsy.length)) H.push({ uroven: 'info', pole: [], text: `${d.nazev}: vodorovné stropy ${fmt(most, 0)} mm² – tiskárna je přemostí.` });
      if (d.teles !== 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť má ${d.teles} oddělená tělesa.` });
    }
    for (const d of model.dily) if (d.spec.druh !== 'kalibrace' && p.popisek.typ !== 'zadny' && !d.popisek && !(d.spec.druh === 'prstenec' && d.roz.okraj < 3.6))
      H.push({ uroven: 'info', pole: ['popisek.vyska'], text: `${d.nazev}: číslo se nevešlo mezi otvory – díl je bez popisku.` });
    return H;
  }

  /** Kusovník: tištěné díly a doplňky. */
  function kusovnik(p, model) {
    const r = [], ks = p.tisk.kusu, Z = zub(p), mat = MATERIALY[p.tisk.material];
    for (const d of model.dily) {
      const s = d.spec;
      let zuby = '', pozn = '';
      if (s.druh === 'kolecko') { zuby = String(s.zuby); pozn = `Ø ${fmt(Z.m * s.zuby, 1)} roztečný · ${d.diry.length} otvorů`; }
      else if (s.druh === 'prstenec') { zuby = s.vnitrni + (s.vnejsi ? '/' + s.vnejsi : ''); pozn = `vnitřní Ø ${fmt(Z.m * s.vnitrni, 1)}${s.vnejsi ? ` · vnější Ø ${fmt(Z.m * s.vnejsi, 1)}` : ''}`; }
      else if (s.druh === 'draha') { const g = d.roz.g; zuby = `${g.vnitrni ? g.vnitrni.N : ''}${g.vnitrni && g.vnejsi ? '/' : ''}${g.vnejsi ? g.vnejsi.N : ''}`; pozn = `${fmt(g.rozmerX, 0)} × ${fmt(g.rozmerY, 0)} mm`; }
      else { zuby = String(p.kalibrace.zuby); pozn = `${p.kalibrace.skupin} skupiny vůle`; }
      r.push({ druh: 'tisk', nazev: d.nazev, ks, zuby, d, g: d.objem * mat.hustota / 1000, pozn });
    }
    const pr = model.dily.filter(d => d.spendliky.length).reduce((s, d) => s + d.spendliky.length, 0);
    const kap = model.dily.filter(d => d.kapsy.length).reduce((s, d) => s + d.kapsy.length, 0);
    if (pr) r.push({ druh: 'nakup', nazev: 'Špendlík / připínáček', ks: pr * ks, zuby: '', pozn: `Ø do ${fmt(p.upevneni.spendlik - 0.2, 1)} mm, do korkové nebo kartonové podložky` });
    if (kap) r.push({ druh: 'nakup', nazev: `Protiskluzová samolepicí podložka Ø ${fmt(p.upevneni.podlozka, 0)}`, ks: kap * ks, zuby: '', pozn: `silnější než ${fmt(p.upevneni.hloubka, 1)} mm` });
    const h = p.otvory.hrot === 'vlastni' ? 'psací potřeba podle vlastního rozměru' : HROTY[p.otvory.hrot].nazev;
    r.push({ druh: 'nakup', nazev: h[0].toUpperCase() + h.slice(1), ks: 1, zuby: '', pozn: 'několik barev' });
    return r;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const n = NAZVY, o = odvozene(p);
    return `${n.druh[p.druh]} · m ${fmt(p.ozubeni.modul, 2)} · ${o.dily.map(d => d.druh === 'kolecko' ? d.zuby : d.druh === 'prstenec' ? `${d.vnitrni}${d.vnejsi ? '/' + d.vnejsi : ''}` : d.druh === 'draha' ? 'dráha' : 'výsek').join(', ')}`;
  }
  const TYP = 'spirograf_kolecka';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Spirograf – kolečka');

  const API = {
    AKTUALIZACE, HROTY, MATERIALY, NAZVY, BARVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, ZNAKY,
    normalizuj, normalizujVrstvu, predvolba, zub, sVnejsi, sDiry, vnejsi, dira, obrysKola, spickaZubu, hrebenHrana,
    ctiKolecka, ctiPrstence, geometrieDrahy, otvorHrotu, otvoryKolecka, seznamDilu, rozmeryDilu, odvozene,
    rozmerPopisku, usekyPopisku, mistoPopisku, postav, rozlozeni, pevnyDil, rozborVrstvy, kontroly, kontrolyModelu, rozborDilu,
    kusovnik, popis, ulozProjekt, nactiProjekt, segmenty, nsd, roztecR,
    kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, obal: G.obal,
  };
  if (uzel) module.exports = API; else window.SPK = API;
})();
