/* Převodovka na míru – jádro návrhu (bez DOM a bez three.js, spustitelné v node; geometrii staví prevodovka/stavba.js).
   Uživatel zadá převodový poměr, největší rozměry skříně a průměry hřídelí; jádro rozloží poměr na 1–6 stupňů čelních kol,
   najde celé počty zubů, modul z ohybové pevnosti zubu (Lewis), rozmístí osy v rovině (lineárně, cik-cak, skládaně, souose),
   zkontroluje kolize a rozměry a vrátí několik seřazených variant. Vybraná varianta se rozvrhne do dílů (kola, dvojkola,
   hřídele, ložiska, distanční trubky, skříň spodek + víko).

   Souřadnice sestavy: osy hřídelí ve směru Z (svisle), dno skříně z = 0, víko nahoře. Stupeň 1 (vstup) leží nahoře,
   stupeň N (výstup) dole. Vstupní hřídel vychází víkem, výstupní dnem (souosá vždy, rovnoběžná podle volby).
   Skříň = spodek (dno, stěny, nálitky ložisek, ucha šroubů M3 s kapsou matice) + víko (deska s nálitky a límcem) –
   dělicí rovina vodorovně v horní hraně stěn, oba díly se tisknou bez podpor (víko vzhůru nohama).
   Ozubení: evolventa z obsah/ozubena_kola/jadro.js (Ozub.dvojice, pulZubu, lewisY), ložiska z obsah/loziska/jadro.js. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  /* global Ozub */
  const O = uzel ? require('../ozubena_kola/jadro.js').Ozub : Ozub;
  const LJ = uzel ? require('../loziska/jadro.js') : window.LoziskaJadro;
  const fmt = G.fmt, kopie = G.kopie;
  const PI = Math.PI, rad = s => s * PI / 180, deg = r => r * 180 / PI;

  /* ---------------- tabulky ---------------- */
  /** hustota g/cm³, sigma = dovolené ohybové napětí zubu (MPa), eta = účinnost jednoho stupně.
      Typické hodnoty (stejné jako Návrhář soukolí, 11/2026) – tištěné kolo záleží na výplni a teplotě, ověřit zkouškou. */
  const MATERIALY = {
    PLA: { nazev: 'PLA', hustota: 1.24, sigma: 18, eta: 0.97 },
    PETG: { nazev: 'PETG', hustota: 1.27, sigma: 16, eta: 0.97 },
    ASA: { nazev: 'ASA', hustota: 1.07, sigma: 17, eta: 0.97 },
    PA: { nazev: 'PA (nylon)', hustota: 1.14, sigma: 25, eta: 0.975 },
    ocel: { nazev: 'ocel C45 – jen orientačně', hustota: 7.85, sigma: 160, eta: 0.98, kov: true },
  };
  /** Metrické šrouby a matice ISO 4032: d, klíč s, výška matice mH, díra pro šroub. */
  const ZAVITY = { M3: { d: 3, s: 5.5, mH: 2.4, dira: 3.4 }, M4: { d: 4, s: 7, mH: 3.2, dira: 4.5 } };
  /** Moduly řady ISO 54 (I a část II), které má smysl tisknout. */
  const MODULY = [0.5, 0.6, 0.7, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6];
  /** Délky šroubů s válcovou hlavou ISO 4762 M3/M4. */
  const DELKY_SROUBU = [6, 8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 60, 70, 80];
  /** Pera DIN 6885: od průměru hřídele d → šířka b, hloubka drážky v náboji t2, výška pera h. */
  const PERA = [[6, 2, 1.0, 2], [8, 3, 1.4, 3], [10, 4, 1.8, 4], [12, 5, 2.3, 5], [17, 6, 2.8, 6], [22, 8, 3.3, 7], [30, 10, 3.3, 8]];
  const pero = d => { let v = null; for (const [od, b, t2, h] of PERA) if (d >= od) v = { b, t2, h }; return v; };
  /** Nejběžnější ložisko pro průměr hřídele (rychlé dodání, levné). */
  const BEZNA = { 3: '623', 4: '624', 5: '625', 6: '626', 7: '627', 8: '608', 9: '609', 10: '6000', 12: '6001', 15: '6002', 17: '6003', 20: '6004', 25: '6005', 30: '6006' };
  const PORADI_RAD = ['mini', '60', '62', '618', '619', '160', 'MR', '63'];
  const MAX_STUPEN = 6.5;          // největší poměr jednoho stupně
  const VULE_KOLIZE = 0.8;         // nejmenší mezera hlavy kola od cizí hřídele, trubky, náboje
  const MEZI_KAPSAMI = 1.2;        // nejtenčí stěna mezi kapsami ložisek sousedních hřídelí

  const NAZVY = {
    usporadani: { auto: 'automaticky', souosa: 'souosá', rovnobezne: 'rovnoběžné osy' },
    typ: { linearni: 'osy v řadě', cikcak: 'cik-cak', skladane: 'skládané', souosa: 'souosá' },
    prenos: { D: 'D-profil', pero: 'pero', sestihran: 'šestihran', stavaci: 'stavěcí šroub M3' },
    smer: { auto: 'libovolný', stejny: 'stejný', opacny: 'opačný' },
    montaz: { patky: 'patky', priruba: 'příruba na víku', zadna: 'bez úchytu' },
  };

  const VYCHOZI = {
    verze: 1, nazev: 'Převodovka', diry: 'kapka',
    cil: { pomer: 10, druh: 'pomala', odchylka: 2, smer: 'auto', usporadani: 'auto', maxStupnu: 4 },
    max: { d: 160, s: 110, v: 80 },
    hridel: { vstup: 5, vystup: 8, mezi: 5, material: 'kov', prenos: 'D', presahVstup: 15, presahVystup: 20, vystupStrana: 'dole' },
    ulozeni: { typ: 'lozisko', vstup: 'auto', vystup: 'auto', mezi: 'auto', vule: 0.05, vulePouzdra: 0.2 },
    kola: { material: 'PETG', minModul: 1, sirka: 0, sikme: false, beta: 15, alfa: 20, minZubu: 13, vule: 0.15, bezpecnost: 1.5 },
    zatizeni: { otacky: 3000, moment: 0.05 },
    skrin: { stena: 2.4, vule: 2, mezera: 1, montaz: 'patky', sroub: 'M3' },
    tisk: { uhel: 45, vule: 0.15, kusu: 1, krok: 0.1, kalibrace: false },
    varianta: 0,
    rucne: { zapnuto: false, stupne: [] },
  };
  const MEZE = {
    'cil.pomer': [1, 500], 'cil.odchylka': [0, 20], 'cil.maxStupnu': [1, 6, true],
    'max.d': [20, 600], 'max.s': [20, 600], 'max.v': [15, 400],
    'hridel.vstup': [2, 30], 'hridel.vystup': [2, 30], 'hridel.mezi': [2, 30], 'hridel.presahVstup': [0, 150], 'hridel.presahVystup': [0, 150],
    'ulozeni.vule': [-0.2, 0.5], 'ulozeni.vulePouzdra': [0, 1],
    'kola.minModul': [0.5, 6], 'kola.sirka': [0, 60], 'kola.beta': [5, 35], 'kola.alfa': [14.5, 25], 'kola.minZubu': [8, 30, true],
    'kola.vule': [0, 1], 'kola.bezpecnost': [1, 5],
    'zatizeni.otacky': [0, 30000], 'zatizeni.moment': [0, 500],
    'skrin.stena': [1.2, 8], 'skrin.vule': [0.8, 15], 'skrin.mezera': [0.4, 5],
    'tisk.uhel': [30, 70], 'tisk.vule': [0, 1], 'tisk.kusu': [1, 10, true], 'tisk.krok': [0.02, 0.5],
    'varianta': [0, 20, true],
  };
  const VYCTY = {
    diry: ['kapka', 'kruh'], 'cil.druh': ['pomala', 'rychla'], 'cil.smer': ['auto', 'stejny', 'opacny'],
    'cil.usporadani': ['auto', 'souosa', 'rovnobezne'],
    'hridel.material': ['kov', 'tisk'], 'hridel.prenos': ['D', 'pero', 'sestihran', 'stavaci'], 'hridel.vystupStrana': ['dole', 'nahore'],
    'ulozeni.typ': ['lozisko', 'pouzdro'], 'kola.material': Object.keys(MATERIALY),
    'skrin.montaz': ['patky', 'priruba', 'zadna'], 'skrin.sroub': ['M3', 'M4'],
  };

  const PREDVOLBY = [
    { id: 'motor10', nazev: 'Motorek 1 : 10', popis: 'DC motorek s hřídelí 5 mm, výstup 8 mm, 2 stupně, ložiska 625 a 608', p: {} },
    { id: 'souosa', nazev: 'Souosá 1 : 16', popis: 'vstup a výstup v jedné ose (vratná osa), stejné osové vzdálenosti, příruba na víku',
      p: { nazev: 'Souosá 1 : 16', cil: { pomer: 16, usporadani: 'souosa' }, skrin: { montaz: 'priruba' } } },
    { id: 'pomaly', nazev: 'Pomaloběžná 1 : 100', popis: 'otáčení antény, kamery nebo míchadla; 3 stupně, šikmé zuby',
      p: { nazev: 'Pomaloběžná 1 : 100', cil: { pomer: 100, odchylka: 3 }, max: { d: 200, s: 140, v: 90 }, kola: { sikme: true, beta: 15 }, zatizeni: { otacky: 3000, moment: 0.03 } } },
    { id: 'krokac', nazev: 'Krokový motor NEMA 17, 1 : 5', popis: 'hřídel 5 mm D, výstup 8 mm, jeden stupeň, PETG, velký moment',
      p: { nazev: 'NEMA 17 – 1 : 5', cil: { pomer: 5, maxStupnu: 2 }, hridel: { vstup: 5, vystup: 8 }, zatizeni: { otacky: 300, moment: 0.4 }, max: { d: 160, s: 110, v: 70 } } },
    { id: 'rychla', nazev: 'Do rychla 3 : 1', popis: 'klika nebo pomalý pohon roztáčí rychlejší výstup, stejný směr otáčení',
      p: { nazev: 'Do rychla 3 : 1', cil: { pomer: 3, druh: 'rychla', smer: 'stejny' }, hridel: { vstup: 8, vystup: 6, mezi: 6 }, zatizeni: { otacky: 60, moment: 0.5 } } },
    { id: 'tistena', nazev: 'Celá tištěná 1 : 37', popis: 'hřídele i kola z tiskárny, šestihranný přenos, kluzná pouzdra – bez kupovaných dílů kromě šroubů',
      p: { nazev: 'Tištěná 1 : 37', cil: { pomer: 37, odchylka: 3 }, max: { d: 180, s: 120, v: 90 }, hridel: { vstup: 8, vystup: 8, mezi: 8, material: 'tisk', prenos: 'sestihran' },
        ulozeni: { typ: 'pouzdro' }, kola: { minModul: 1.25 }, zatizeni: { otacky: 200, moment: 0.05 } } },
  ];

  /** Normalizace + úprava pole ručních stupňů (pole objektů normalizuj neřeší). */
  function normalizuj(v) {
    const r = G.normalizuj(v, { VYCHOZI, MEZE, VYCTY });
    const s = r.p.rucne.stupne;
    r.p.rucne.stupne = (Array.isArray(s) ? s : []).slice(0, 6).map(x => {
      const c = (h, a, b, cele) => { let y = G.ctiCislo(h); if (!Number.isFinite(y)) y = a; if (cele) y = Math.round(y); return Math.min(b, Math.max(a, y)); };
      return { za: c(x && x.za, 6, 300, true), zb: c(x && x.zb, 6, 300, true), m: c(x && x.m, 0.3, 8) };
    });
    for (const k of ['vstup', 'vystup', 'mezi']) if (!/^[\w-]{1,12}$/.test(r.p.ulozeni[k])) r.p.ulozeni[k] = 'auto';
    return r;
  }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id);
    return normalizuj(G.slij(kopie(VYCHOZI), pv ? pv.p : {})).p;
  }

  /* ---------------- ložiska a odvozené konstanty ---------------- */
  /** Ložisko (nebo kluzné pouzdro) pro hřídel role 'vstup' | 'vystup' | 'mezi'. */
  function lozisko(p, role) {
    const d = p.hridel[role];
    if (p.ulozeni.typ === 'pouzdro') {
      const L = Math.max(6, Math.round(1.5 * d));
      return { pouzdro: true, o: 'pouzdro', d, D: d + p.ulozeni.vulePouzdra, B: L };
    }
    const kod = p.ulozeni[role];
    if (kod && kod !== 'auto') {
      const l = LJ.LOZISKA.find(x => x.o === kod);
      if (l) return Object.assign({}, l, { rucne: true, nesedi: Math.abs(l.d - d) > 0.01 });
      const a = autoLozisko(d);
      return a ? Object.assign(a, { chybi: kod }) : { pouzdro: true, o: 'pouzdro', d, D: d + p.ulozeni.vulePouzdra, B: Math.max(6, Math.round(1.5 * d)), chybi: kod, zadne: true };
    }
    return autoLozisko(d) || { pouzdro: true, o: 'pouzdro', d, D: d + p.ulozeni.vulePouzdra, B: Math.max(6, Math.round(1.5 * d)), zadne: true };
  }
  function autoLozisko(d) {
    const b = BEZNA[d] && LJ.LOZISKA.find(x => x.o === BEZNA[d]);
    if (b) return Object.assign({}, b);
    const s = LJ.najdiLoziska({ d, typ: 'kulickove' }).sort((x, y) => {
      const rx = PORADI_RAD.indexOf(x.rada), ry = PORADI_RAD.indexOf(y.rada);
      return (rx < 0 ? 99 : rx) - (ry < 0 ? 99 : ry) || x.D - y.D;
    });
    return s.length ? Object.assign({}, s[0]) : null;
  }
  /** Ložiska vhodná pro průměr d (pro výběr v rozhraní). */
  const loziskaPro = d => LJ.najdiLoziska({ d, typ: 'kulickove' }).sort((x, y) => x.D - y.D || x.B - y.B).slice(0, 24);

  function odvoz(p) {
    const st = p.skrin.stena, tf = Math.max(2, st), v = p.tisk.vule;
    const L = { vstup: lozisko(p, 'vstup'), vystup: lozisko(p, 'vystup'), mezi: lozisko(p, 'mezi') };
    const M3 = ZAVITY.M3, S = ZAVITY[p.skrin.sroub];
    const eMat = (S.s + v) / Math.cos(PI / 6);                 // průměr matice přes rohy (s vůlí)
    const rUcho = eMat / 2 + 1.6;
    const an = rad(p.kola.alfa), beta = p.kola.sikme ? rad(p.kola.beta) : 0;
    const at = Math.atan(Math.tan(an) / Math.cos(beta));
    const mat = MATERIALY[p.kola.material];
    // náboj se stavěcím šroubem M3 (snek/jadro.js): výška a poloměr podle díry
    const hNaboj = M3.s + v + 2.2;
    const rNaboj = d => { const r = (d + v) / 2; return Math.max(r + 3, r + M3.mH + v + 2.5, Math.hypot(r + M3.mH + v + 0.8, (M3.s + v) / Math.cos(PI / 6) / 2) + 1); };
    const tTrubky = d => Math.max(1.2, Math.round(0.2 * d * 10) / 10);
    const rBoss = l => (l.pouzdro ? l.d / 2 + Math.max(3, 0.5 * l.d) : l.D / 2 + Math.max(2, st));
    return {
      st, tf, v, L, S, eMat, rUcho, an, beta, at, mat, hNaboj, rNaboj, tTrubky, rBoss,
      gs: p.skrin.mezera, gp: p.skrin.mezera, vk: VULE_KOLIZE, zmin: p.kola.minZubu, vuleKapsy: p.ulozeni.vule,
      dHr: { vstup: p.hridel.vstup, vystup: p.hridel.vystup, mezi: p.hridel.mezi },
      stavaci: p.hridel.prenos === 'stavaci',
    };
  }
  const sirkaAuto = m => Math.min(40, Math.max(5, Math.round(6 * m * 2) / 2));

  /* ---------------- jeden stupeň ---------------- */
  /** Pár kol: za = hnací (na hřídeli k−1), zb = hnané (na hřídeli k). aw = vynucená osová vzdálenost (souosá). */
  function stupen(za, zb, m, b, o, aw) {
    const zv = z => z / Math.cos(o.beta) ** 3;
    const xMin = z => O.rozmeryKola(z, m, o.an, o.beta, 0, 1, 0.25, 0).xMin;
    let D;
    if (aw > 0) {
      try { D = O.dvojice({ mn: m, an: o.an, beta: o.beta, z1: za, z2: zb, aw, ha: 1, c: 0.25, b }); } catch (e) { return null; }
    } else {
      // korekce V-0: menší kolo dostane kladné posunutí proti podřezání, větší záporné (pokud snese)
      const xs = z => Math.max(0, Math.ceil(xMin(z) * 20) / 20);
      let xa = xs(za), xb = xs(zb);
      if (za <= zb && xa > 0) xb = Math.max(-xa, Math.ceil(xMin(zb) * 20) / 20);
      else if (zb < za && xb > 0) xa = Math.max(-xb, Math.ceil(xMin(za) * 20) / 20);
      D = O.dvojice({ mn: m, an: o.an, beta: o.beta, z1: za, z2: zb, x1: xa, x2: xb, ha: 1, c: 0.25, b });
    }
    const eps = D.epsA + (o.beta ? D.epsB : 0);
    return {
      za, zb, m, b, i: zb / za, aw: D.aw, x1: D.x1, x2: D.x2, k: D.k, epsA: D.epsA, eps, mt: D.mt, at: D.at, atw: D.atw,
      ka: D.k1, kb: D.k2, raA: D.k1.da / 2, raB: D.k2.da / 2, rfA: D.k1.df / 2, rfB: D.k2.df / 2, rA: D.k1.d / 2, rB: D.k2.d / 2,
      zvA: zv(za), zvB: zv(zb), san: Math.min(D.k1.san, D.k2.san),
      spravny: D.k1.san > 0.2 * m && D.k2.san > 0.2 * m && eps >= 1.1,
    };
  }
  /** Nejmenší modul řady, při kterém zub vydrží moment T (N·m) s bezpečností; null = ani modul 6 nestačí. */
  function modulPro(T, n, za, zb, p, o) {
    const Ymin = Math.min(O.lewisY(za / Math.cos(o.beta) ** 3), O.lewisY(zb / Math.cos(o.beta) ** 3));
    for (const m of MODULY) {
      if (m < p.kola.minModul - 1e-9) continue;
      if (!(T > 0)) return m;
      const b = p.kola.sirka > 0 ? p.kola.sirka : sirkaAuto(m);
      const d = m * za / Math.cos(o.beta), Ft = 2000 * T / d, v = PI * d * n / 60000, Kv = (6.1 + v) / 6.1;
      if (o.mat.sigma / (Ft * Kv / (b * m * Ymin)) >= p.kola.bezpecnost) return m;
    }
    return null;
  }

  /* ---------------- rozklad poměru na zuby ---------------- */
  /** Seznam kombinací [[malé, velké]…] pro N stupňů (malé = pastorek), s chybou poměru proti |i| ≥ 1. */
  function kombinace(N, I, zmin) {
    const out = [], hrube = N >= 5;
    const male = hrube ? [zmin] : [zmin, zmin + 3], fak = hrube ? [0.93, 1, 1.07] : [0.88, 1, 1.12];
    (function rek(k, zbyva, dosud) {
      const L = N - k;
      if (L === 1) {
        const kand = [];
        for (let zs = zmin; zs <= zmin + 14; zs++) {
          const zl0 = Math.round(zs * zbyva);
          for (const zl of [zl0, zl0 + 1]) {
            if (zl < zs || zl / zs > MAX_STUPEN) continue;
            kand.push({ zs, zl, chyba: Math.abs(zl / zs / zbyva - 1) });
          }
        }
        kand.sort((a, b) => a.chyba - b.chyba || a.zs - b.zs);
        const vzate = new Set();
        for (const c of kand) {
          const kl = (c.zl / c.zs).toFixed(6);
          if (vzate.has(kl)) continue;
          vzate.add(kl);
          const st = dosud.concat([[c.zs, c.zl]]);
          let i = 1; for (const [a, b] of st) i *= b / a;
          out.push({ st, i });
          if (vzate.size >= 3) break;
        }
        return;
      }
      const rk = Math.pow(zbyva, 1 / L), vid = new Set();
      for (const zs of male) for (const f of fak) {
        const zl = Math.max(zs, Math.round(zs * rk * f));
        if (zl / zs > MAX_STUPEN || vid.has(zs + '/' + zl)) continue;
        vid.add(zs + '/' + zl);
        rek(k + 1, zbyva / (zl / zs), dosud.concat([[zs, zl]]));
      }
    })(0, I, []);
    return out;
  }
  /** Souosá dvoustupňová: stejný součet zubů obou stupňů (stejný modul → stejná osová vzdálenost). */
  function kombinaceSouose(I, zmin, tol) {
    const out = [];
    for (let S = 2 * zmin; S <= 2 * zmin + 140; S++) {
      for (let a = zmin; 2 * a <= S; a++) {
        const r1 = (S - a) / a;
        if (r1 > MAX_STUPEN) continue;
        // druhý stupeň: (S − c)/c ≈ I / r1  →  c ≈ S / (1 + I/r1)
        const c0 = S / (1 + I / r1);
        for (const c of [Math.floor(c0), Math.ceil(c0)]) {
          if (c < zmin || S - c < c || (S - c) / c > MAX_STUPEN) continue;
          const i = r1 * (S - c) / c, ch = Math.abs(i / I - 1);
          if (ch <= Math.max(tol, 0.002) * 1.0001) out.push({ st: [[a, S - a], [c, S - c]], i, S });
        }
      }
      if (out.length > 400) break;
    }
    // menší soukolí napřed, pak přesnost
    out.sort((x, y) => x.S - y.S || Math.abs(x.i / I - 1) - Math.abs(y.i / I - 1));
    return out.slice(0, 40);
  }

  /* ---------------- výška (stoh rovin po ose Z) ---------------- */
  /** Díly na osách nezávisle na rozmístění v rovině. Rovnoběžná: osa s = díl s (kolo stupně s nahoře, pastorek s+1 dole).
      Souosá: osa 0 nese vstupní pastorek (rovina 1) i výstupní kolo (rovina N) na dvou různých hřídelích. */
  function sestavDily(N, souosa, jedn) {
    const dily = [];
    for (let s = 0; s <= N; s++) {
      const kola = [];
      if (s >= 1) kola.push({ stupen: s, role: 'hnane' });
      if (s <= N - 1) kola.push({ stupen: s + 1, role: 'hnaci' });
      const role = s === 0 ? 'vstup' : s === N ? 'vystup' : 'mezi';
      // uložení hřídele: obě strany, nebo jen víko / jen dno (dvě ložiska nad sebou, hřídel končí v kole)
      const ulozeni = souosa && s === 0 ? 'viko' : souosa && s === N ? 'dno' : (jedn && jedn[s]) || 'obe';
      dily.push({ s, osa: souosa && s === N ? 0 : s, role, kola, ulozeni });
    }
    return dily;
  }
  /** Z-souřadnice: roviny stupňů, nálitky ložisek, prostor pro náboje se stavěcím šroubem, celková výška. */
  function stoh(N, st, p, o, souosa, jedn) {
    const dily = sestavDily(N, souosa, jedn);
    const B = l => l.B;
    // ložiska dole a nahoře (souosá: vstup jen ve víku, výstup jen ve dně – po dvou)
    let hbF = 0, hbL = 0;
    for (const d of dily) {
      const l = o.L[d.role];
      if (d.ulozeni === 'viko') { hbL = Math.max(hbL, 2 * B(l)); continue; }
      if (d.ulozeni === 'dno') { hbF = Math.max(hbF, 2 * B(l)); continue; }
      hbF = Math.max(hbF, B(l)); hbL = Math.max(hbL, B(l));
    }
    const zBossF = o.tf + hbF;
    let extraB = 0, extraT = 0, z;
    const roviny = new Array(N + 1);
    for (let pokus = 0; pokus < 3; pokus++) {
      z = zBossF + o.gs + extraB;
      for (let k = N; k >= 1; k--) { roviny[k] = { z0: z, z1: z + st[k - 1].b }; z = roviny[k].z1 + o.gp; }
      const zTop = roviny[1].z1, zLB = zTop + o.gs + extraT;
      // rozsah dílů
      for (const d of dily) {
        const ks = d.kola.map(k => k.stupen);
        d.z0 = Math.min(...ks.map(k => roviny[k].z0)); d.z1 = Math.max(...ks.map(k => roviny[k].z1));
        d.naboj = null;
      }
      if (!o.stavaci) return hotovo(zLB);
      let chybiB = 0, chybiT = 0;
      for (const d of dily) {
        if (d.kola.length !== 1) continue;      // dvojkolo nepřenáší moment přes hřídel – bez náboje
        const sous = dily.filter(x => x !== d && x.osa === d.osa);
        const dolu = d.z0 - Math.max(zBossF, ...sous.filter(x => x.z1 <= d.z0 + 1e-9).map(x => x.z1 + (x.naboj && x.naboj.strana > 0 ? o.hNaboj : 0))) - 0.5;
        const nahoru = Math.min(zLB, ...sous.filter(x => x.z0 >= d.z1 - 1e-9).map(x => x.z0 - (x.naboj && x.naboj.strana < 0 ? o.hNaboj : 0))) - d.z1 - 0.5;
        // výstup souosé dolů, vstup souosé nahoru (mezi nimi je jen mezera rovin)
        const pref = d.ulozeni === 'viko' ? 1 : d.ulozeni === 'dno' ? -1 : (nahoru > dolu ? 1 : -1);
        const vol = pref > 0 ? nahoru : dolu;
        d.naboj = { strana: pref };
        if (vol < o.hNaboj) { if (pref > 0) chybiT = Math.max(chybiT, o.hNaboj - vol); else chybiB = Math.max(chybiB, o.hNaboj - vol); }
      }
      if (chybiB < 1e-6 && chybiT < 1e-6) return hotovo(zLB);
      extraB += Math.ceil(chybiB * 10) / 10; extraT += Math.ceil(chybiT * 10) / 10;
    }
    return hotovo(roviny[1].z1 + o.gs + extraT);
    function hotovo(zLB) {
      const zL = zLB + hbL, V = zL + o.tf;
      for (const d of dily) if (d.naboj) {
        const s = d.naboj.strana;
        d.naboj.z0 = s > 0 ? d.z1 : d.z0 - o.hNaboj; d.naboj.z1 = s > 0 ? d.z1 + o.hNaboj : d.z0;
      }
      return { dily, roviny, zBossF, zLB, zL, V, hbF, hbL, extraB, extraT };
    }
  }

  /* ---------------- rozmístění os v rovině ---------------- */
  /** Typy rozmístění k vyzkoušení: {typ, uhel}. */
  function typyRozmisteni(N, usp) {
    const t = [];
    if (usp !== 'souosa') {
      t.push({ typ: 'linearni', uhel: 0 });
      if (N >= 2) for (const u of [30, 45, 60]) t.push({ typ: 'cikcak', uhel: u });
      if (N >= 3) for (const u of [60, 90, 120]) t.push({ typ: 'skladane', uhel: u });
    }
    if (usp !== 'rovnobezne' && N >= 2 && N <= 4) {
      if (N === 4) for (const u of [70, 100, 130]) t.push({ typ: 'souosa', uhel: u }); else t.push({ typ: 'souosa', uhel: 0 });
    }
    return t;
  }
  const prusecik = (P, r1, Q, r2, znam) => {
    const dx = Q[0] - P[0], dy = Q[1] - P[1], d = Math.hypot(dx, dy);
    if (d < 1e-9 || d > r1 + r2 || d < Math.abs(r1 - r2)) return null;
    const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
    const mx = P[0] + a * dx / d, my = P[1] + a * dy / d;
    return [mx - znam * h * dy / d, my + znam * h * dx / d];
  };
  /** Polohy os [x, y] pro díly 0..N (souosá: díl N = osa 0). null = nejde. */
  function polohy(st, typ, uhel) {
    const N = st.length, P = [[0, 0]];
    if (typ !== 'souosa') {
      let smer = 0;
      for (let k = 1; k <= N; k++) {
        smer = typ === 'linearni' ? 0 : typ === 'cikcak' ? (k % 2 ? 1 : -1) * rad(uhel) / 2 : (k - 1) * rad(uhel);
        P.push([P[k - 1][0] + st[k - 1].aw * Math.cos(smer), P[k - 1][1] + st[k - 1].aw * Math.sin(smer)]);
      }
      return P;
    }
    const a = st.map(s => s.aw);
    if (N === 2) return Math.abs(a[0] - a[1]) < 1e-6 ? [[0, 0], [a[0], 0], [0, 0]] : null;
    if (N === 3) { const C = prusecik([a[0], 0], a[1], [0, 0], a[2], 1); return C ? [[0, 0], [a[0], 0], C, [0, 0]] : null; }
    if (N === 4) {
      const Dd = [a[3] * Math.cos(rad(uhel)), a[3] * Math.sin(rad(uhel))];
      const C = prusecik([a[0], 0], a[1], Dd, a[2], 1);
      return C ? [[0, 0], [a[0], 0], C, Dd, [0, 0]] : null;
    }
    return null;
  }
  /** Poloměr „překážky“ na ose díl d (hřídel, distanční trubka, náboj) – kolo z jiné osy od ní musí držet odstup. */
  function rPrekazky(d, o) {
    const dh = o.dHr[d.role];
    return Math.max(dh / 2 + o.tTrubky(dh), d.naboj ? o.rNaboj(dh) : 0);
  }
  /** Rozsah hřídele dílu po Z (bez přesahů ven): souosá vstup jen od pastorku nahoru, výstup jen od dna k výstupnímu kolu. */
  function rozsahHridele(d, Z) {
    if (d.ulozeni === 'viko') return [d.naboj && d.naboj.strana < 0 ? d.naboj.z0 : d.z0, Z.zL];
    if (d.ulozeni === 'dno') return [0, d.naboj && d.naboj.strana > 0 ? d.naboj.z1 : d.z1];
    return [0, Z.zL];
  }
  /** Kolize kol s cizími hřídelemi a nezabírajícími koly; vrací seznam textů. */
  function kolize(st, P, Z, o, souosa) {
    const out = [];
    const kola = [];
    for (const d of Z.dily) for (const k of d.kola) {
      const s = st[k.stupen - 1], r = Z.roviny[k.stupen];
      kola.push({ d, k, ra: k.role === 'hnaci' ? s.raA : s.raB, z0: r.z0, z1: r.z1, xy: P[d.s] });
    }
    // úseky hřídele mimo kola vlastní osy (tam je trubka nebo náboj); v rovinách vlastních kol je překážkou kolo samo
    const useky = d => {
      const [h0, h1] = rozsahHridele(d, Z);
      const obs = [];
      for (const x of Z.dily) if (x.osa === d.osa) for (const k of x.kola) obs.push([Z.roviny[k.stupen].z0 - o.gp, Z.roviny[k.stupen].z1 + o.gp]);
      obs.sort((a, b) => a[0] - b[0]);
      const out = []; let z = h0;
      for (const [a, b] of obs) { if (a > z) out.push([z, Math.min(a, h1)]); z = Math.max(z, b); }
      if (z < h1) out.push([z, h1]);
      return out.filter(([a, b]) => b - a > 1e-6);
    };
    for (const g of kola) for (const d of Z.dily) {
      if (d.osa === g.d.osa) continue;
      if (!useky(d).some(([h0, h1]) => !(h1 < g.z0 - 0.3 || h0 > g.z1 + 0.3))) continue;
      const dist = Math.hypot(P[d.s][0] - g.xy[0], P[d.s][1] - g.xy[1]), pot = g.ra + rPrekazky(d, o) + o.vk;
      if (dist < pot - 1e-6) out.push({ prekazka: d, pod: g.z1 <= d.z0 + 1e-6, text: `kolo ${g.k.role === 'hnaci' ? 'pastorek' : 'kolo'} ${g.k.stupen}. stupně zasahuje do hřídele ${d.role === 'mezi' ? 'č. ' + d.s : d.role === 'vstup' ? 'vstupu' : 'výstupu'} (chybí ${fmt(pot - dist, 1)} mm)`, chybi: pot - dist });
    }
    for (let i = 0; i < kola.length; i++) for (let j = i + 1; j < kola.length; j++) {
      const a = kola[i], b = kola[j];
      if (a.d.osa === b.d.osa || a.z1 < b.z0 - 0.3 || b.z1 < a.z0 - 0.3) continue;
      if (a.k.stupen === b.k.stupen && a.k.role !== b.k.role) continue;   // pár v záběru
      const dist = Math.hypot(a.xy[0] - b.xy[0], a.xy[1] - b.xy[1]);
      if (dist < a.ra + b.ra + o.vk) out.push({ text: `kola ${a.k.stupen}. a ${b.k.stupen}. stupně se překrývají`, chybi: a.ra + b.ra + o.vk - dist });
    }
    // kapsy ložisek různých os na stejné straně skříně – mezi nimi musí zůstat stěna
    const strany = d => (d.ulozeni === 'obe' ? ['dno', 'viko'] : [d.ulozeni]);
    for (let i = 0; i < Z.dily.length; i++) for (let j = i + 1; j < Z.dily.length; j++) {
      const a = Z.dily[i], b = Z.dily[j];
      if (a.osa === b.osa || !strany(a).some(s => strany(b).includes(s))) continue;
      const dist = Math.hypot(P[a.s][0] - P[b.s][0], P[a.s][1] - P[b.s][1]), pot = rozestupLozisek(o, a.role, b.role);
      if (dist < pot - 1e-6) out.push({ text: `ložiska hřídelí ${a.s} a ${b.s} se překrývají`, chybi: pot - dist });
    }
    return out;
  }
  /** Nejmenší vzdálenost os, aby se kapsy ložisek (pouzder) dvou hřídelí nepřekrývaly. */
  function rozestupLozisek(o, ra, rb) {
    const kapsa = l => (l.pouzdro ? l.D : l.D + o.vuleKapsy);
    return (kapsa(o.L[ra]) + kapsa(o.L[rb])) / 2 + MEZI_KAPSAMI;
  }
  /** Kruhy, které musí být uvnitř skříně: kola (hlava + vůle), nálitky ložisek. [x, y, r] */
  function kruhySkrine(st, P, Z, o, p) {
    const K = [];
    for (const d of Z.dily) {
      for (const k of d.kola) { const s = st[k.stupen - 1]; K.push([P[d.s][0], P[d.s][1], (k.role === 'hnaci' ? s.raA : s.raB) + p.skrin.vule]); }
      K.push([P[d.s][0], P[d.s][1], o.rBoss(o.L[d.role]) + 0.5]);
    }
    return K;
  }
  /** Natočení rozmístění (krok 5°), aby se vešlo do max. rozměrů; vrací {psi, D, S, ...}. */
  function natoceni(K, p, o) {
    const plus = 2 * o.st, patky = p.skrin.montaz === 'patky' ? 2 * delkaPatky(p) : 0, priruba = p.skrin.montaz === 'priruba' ? 2 * sirkaPriruby(p) : 0;
    let nej = null;
    for (let u = 0; u < 180; u += 5) {
      const c = Math.cos(rad(u)), s = Math.sin(rad(u));
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const [x, y, r] of K) { const X = c * x - s * y, Y = s * x + c * y; x0 = Math.min(x0, X - r); x1 = Math.max(x1, X + r); y0 = Math.min(y0, Y - r); y1 = Math.max(y1, Y + r); }
      const D = x1 - x0 + plus + Math.max(patky, priruba), S = y1 - y0 + plus + priruba;
      const pomer = Math.max(D / p.max.d, S / p.max.s), plocha = D * S;
      if (!nej || pomer < nej.pomer - 1e-9 || (Math.abs(pomer - nej.pomer) < 1e-9 && plocha < nej.plocha)) nej = { psi: u, D, S, pomer, plocha };
    }
    return nej;
  }
  const delkaPatky = p => ZAVITY[p.skrin.sroub].dira + 9;
  const sirkaPriruby = p => ZAVITY[p.skrin.sroub].dira + 7;

  /* ---------------- návrh variant ---------------- */
  let mezipamet = null;
  function klicNavrhu(p) {
    return JSON.stringify([p.cil, p.max, p.hridel, p.ulozeni, p.kola, p.zatizeni, p.skrin, p.tisk.vule]);
  }
  /** Najde a seřadí varianty. → {varianty: [...], duvody: [...], nejblizsi, iCil} */
  function navrh(p) {
    const klic = klicNavrhu(p);
    if (mezipamet && mezipamet.klic === klic) return mezipamet.v;
    const t0 = Date.now(), o = odvoz(p);
    const rychla = p.cil.druh === 'rychla', I = p.cil.pomer, tol = p.cil.odchylka / 100;
    const Nmin = Math.max(1, Math.ceil(Math.log(I) / Math.log(MAX_STUPEN) - 1e-9));
    const Nmax = p.cil.maxStupnu;
    const varianty = [], diag = { nejChyba: Infinity, nejI: null, modulMalo: 0, loziska: 0, kolize: 0, velke: null, parita: 0, souosaNe: 0, zkouseno: 0 };
    const souosaVynucena = p.cil.usporadani === 'souosa';
    for (let N = Math.max(Nmin, souosaVynucena ? 2 : 1); N <= Math.min(Nmax, Nmin + 2); N++) {
      if ((p.cil.smer === 'stejny' && N % 2) || (p.cil.smer === 'opacny' && !(N % 2))) { diag.parita++; continue; }
      const typy = typyRozmisteni(N, p.cil.usporadani);
      if (!typy.length) { diag.souosaNe++; continue; }
      let komb = kombinace(N, I, o.zmin);
      if (N === 2 && typy.some(t => t.typ === 'souosa')) komb = komb.concat(kombinaceSouose(I, o.zmin, tol).map(k => Object.assign(k, { souosa: true })));
      for (const kb of komb) {
        const ch = Math.abs(kb.i / I - 1);
        if (ch < diag.nejChyba) { diag.nejChyba = ch; diag.nejI = kb.i; }
        if (ch > tol + 1e-9) continue;
        const v = vyhodnot(kb.st, rychla, typy.filter(t => !kb.souosa || t.typ === 'souosa'), p, o, diag, kb.souosa);
        for (const x of v) { x.i = rychla ? 1 / kb.i : kb.i; x.chyba = ch; varianty.push(x); }
      }
    }
    // skóre: méně stupňů, menší skříň, přesnost, rovnoměrnost
    const Vmax = p.max.d * p.max.s * p.max.v;
    for (const v of varianty) {
      const nerov = Math.max(...v.st.map(s => Math.max(s.i, 1 / s.i))) / Math.pow(I, 1 / v.N);
      v.objem = v.D * v.S * v.V;
      v.skore = 2.2 * v.N + 6 * v.objem / Vmax + (tol > 0 ? 1.5 * v.chyba / tol : 0) + 0.6 * (nerov - 1) + (v.typ === 'souosa' && p.cil.usporadani === 'auto' ? 0.5 : 0);
    }
    varianty.sort((a, b) => a.skore - b.skore);
    // výběr rozmanitých variant
    const vyber = [], klice = new Set(), druhy = new Set();
    const oo = odvoz(p);
    const pridej = v => {
      const k = v.st.map(s => `${s.za}/${s.zb}/${s.m}`).join('|') + v.typ;
      if (klice.has(k)) return;
      klice.add(k);
      // přesné rozměry (ucha šroubů odsunutá kvůli kolům) – co se nevejde, nebrat
      const r = rozvrhVarianty(p, v, null, null, oo).rozmery;
      if (r.D > p.max.d + 1e-6 || r.S > p.max.s + 1e-6) {
        const pr = Math.max(r.D / p.max.d, r.S / p.max.s, r.V / p.max.v);
        if (!diag.velke || pr < diag.velke.pomer) diag.velke = { pomer: pr, D: r.D, S: r.S, V: r.V, N: v.N, typ: v.typ };
        return;
      }
      v.D = r.D; v.S = r.S; v.objem = r.D * r.S * r.V;
      vyber.push(v);
    };
    for (const v of varianty) { const d = v.N + v.typ; if (!druhy.has(d)) { druhy.add(d); pridej(v); } }
    const doplnek = (f) => { const x = varianty.slice().sort(f)[0]; if (x) pridej(x); };
    doplnek((a, b) => a.objem - b.objem);
    doplnek((a, b) => a.chyba - b.chyba || a.skore - b.skore);
    for (let j = 0; j < varianty.length && vyber.length < 8 && j < 400; j++) pridej(varianty[j]);
    vyber.sort((a, b) => a.skore - b.skore);
    const vyb = vyber.slice(0, 8);
    if (vyb.length) {
      vyb[0].stitky = ['doporučeno'];
      const st = (f, t) => { const x = vyb.slice().sort(f)[0]; if (x) (x.stitky = x.stitky || []).push(t); };
      st((a, b) => a.N - b.N || a.skore - b.skore, 'nejméně stupňů');
      st((a, b) => a.objem - b.objem, 'nejmenší skříň');
      st((a, b) => a.chyba - b.chyba || a.skore - b.skore, 'nejpřesnější');
      for (const v of vyb) v.stitky = [...new Set(v.stitky || [])];
    }
    const vysl = { varianty: vyb, vsech: vyb.length ? varianty.length : 0, diag, I, tol, Nmin, cas: Date.now() - t0 };
    mezipamet = { klic, v: vysl };
    return vysl;
  }

  /** Moduly, osové vzdálenosti, výška a rozmístění pro jednu kombinaci zubů → platné varianty. */
  function vyhodnot(stZ, rychla, typy, p, o, diag, jenSouosa) {
    const N = stZ.length, eta = o.mat.eta;
    // hnací a hnané zuby (do rychla hnací = velké)
    const zz = stZ.map(([s, l]) => (rychla ? [l, s] : [s, l]));
    // moment a otáčky na hnacím kole stupně k
    let T = p.zatizeni.moment, n = p.zatizeni.otacky;
    const moduly = [];
    for (const [za, zb] of zz) {
      const m = modulPro(T, n, za, zb, p, o);
      if (m == null) { diag.modulMalo++; return []; }
      moduly.push(m);
      T = T * zb / za * eta; n = n * za / zb;
    }
    // sousední hřídele musí být od sebe aspoň tak daleko, aby se vešla ložiska → případně větší modul
    const role = s => (s === 0 ? 'vstup' : s === N ? 'vystup' : 'mezi');
    for (let k = 0; k < N; k++) {
      const [za, zb] = zz[k], a0 = m => m * (za + zb) / 2 / Math.cos(o.beta), awMin = rozestupLozisek(o, role(k), role(k + 1));
      if (a0(moduly[k]) >= awMin) continue;
      const m = MODULY.find(x => x > moduly[k] && a0(x) >= awMin);
      if (m == null) { diag.loziska++; return []; }
      moduly[k] = m;
    }
    if (jenSouosa) { const m = Math.max(...moduly); moduly.fill(m); }
    let st = zz.map(([za, zb], k) => stupen(za, zb, moduly[k], p.kola.sirka > 0 ? p.kola.sirka : sirkaAuto(moduly[k]), o));
    if (st.some(s => !s.spravny)) return [];
    const out = [];
    for (const t of typy) {
      let s2 = st;
      if (t.typ === 'souosa' && N === 2 && Math.abs(st[0].aw - st[1].aw) > 1e-6) {
        // vyrovnat osové vzdálenosti posunutím profilu menšího páru (Σx ≤ 1)
        const aw = Math.max(st[0].aw, st[1].aw), j = st[0].aw < aw ? 0 : 1, s = st[j];
        const a0 = s.m * (s.za + s.zb) / 2 / Math.cos(o.beta);
        if ((aw - a0) / s.m > 1) { diag.souosaNe++; continue; }
        const n2 = stupen(s.za, s.zb, s.m, s.b, o, aw);
        if (!n2 || !n2.spravny || n2.x1 + n2.x2 > 1.05) { diag.souosaNe++; continue; }
        s2 = st.slice(); s2[j] = n2;
      }
      const v = rozvrhni(s2, t, p, o);
      diag.zkouseno++;
      if (!v) { diag.souosaNe++; continue; }
      if (v.kolize.length) { diag.kolize++; continue; }
      if (v.D > p.max.d + 1e-6 || v.S > p.max.s + 1e-6 || v.V > p.max.v + 1e-6) {
        const pr = Math.max(v.D / p.max.d, v.S / p.max.s, v.V / p.max.v);
        if (!diag.velke || pr < diag.velke.pomer) diag.velke = { pomer: pr, D: v.D, S: v.S, V: v.V, N, typ: t.typ };
        continue;
      }
      out.push(v);
    }
    return out;
  }
  /** Rozmístění jedné varianty (bez dílů geometrie): polohy os, výška, kolize, rozměry. */
  function rozvrhni(st, t, p, o) {
    const N = st.length, souosa = t.typ === 'souosa';
    const P0 = polohy(st, t.typ, t.uhel);
    if (!P0) return null;
    // kolo naráží do cizí mezihřídele pod/nad jejím dvojkolem → ta hřídel se uloží jen z druhé strany (dvě ložiska)
    const jedn = {};
    let Z, kol;
    for (let pokus = 0; pokus < 4; pokus++) {
      Z = stoh(N, st, p, o, souosa, jedn);
      kol = kolize(st, P0, Z, o, souosa);
      let zmena = false;
      for (const k of kol) if (k.prekazka && k.prekazka.role === 'mezi' && !jedn[k.prekazka.s]) { jedn[k.prekazka.s] = k.pod ? 'viko' : 'dno'; zmena = true; }
      if (!zmena) break;
    }
    const K = kruhySkrine(st, P0, Z, o, p);
    const nat = natoceni(K, p, o);
    return { N, typ: t.typ, uhel: t.uhel, st, P0, psi: nat.psi, D: nat.D, S: nat.S, V: Z.V, kolize: kol, Z };
  }

  /* ---------------- vybraná varianta → rozvrh dílů ---------------- */
  /** Vybraná varianta (případně s ručně upravenými zuby a moduly). */
  function zvolena(p) {
    const nv = navrh(p);
    const v = nv.varianty[Math.min(p.varianta, nv.varianty.length - 1)] || null;
    if (!v) return { nv, v: null };
    const R = p.rucne;
    if (!R.zapnuto || R.stupne.length !== v.N) return { nv, v };
    const o = odvoz(p), rychla = p.cil.druh === 'rychla';
    let st = R.stupne.map(s => stupen(s.za, s.zb, s.m, p.kola.sirka > 0 ? p.kola.sirka : sirkaAuto(s.m), o));
    if (v.typ === 'souosa' && v.N === 2 && Math.abs(st[0].aw - st[1].aw) > 1e-6) {
      const aw = Math.max(st[0].aw, st[1].aw), j = st[0].aw < aw ? 0 : 1;
      const n2 = stupen(st[j].za, st[j].zb, st[j].m, st[j].b, o, aw);
      if (n2) { st = st.slice(); st[j] = n2; }
    }
    const r = rozvrhni(st, { typ: v.typ, uhel: v.uhel }, p, o);
    if (!r) return { nv, v, rucneChyba: 'Ruční zuby nejdou rozmístit souose (osové vzdálenosti se liší víc, než dovolí posunutí profilu).' };
    let i = 1; for (const s of st) i *= s.zb / s.za;
    r.i = i; r.chyba = Math.abs((rychla ? 1 / i : i) / p.cil.pomer - 1); r.rucne = true; r.stitky = ['ručně'];
    return { nv, v: r };
  }

  /** Úplný rozvrh vybrané varianty: polohy os po natočení a vystředění, Z, díly, hřídele, ložiska, trubky, skříň. */
  function rozvrh(p) {
    const { nv, v, rucneChyba } = zvolena(p);
    if (!v) return { ok: false, nv, rucneChyba };
    return rozvrhVarianty(p, v, nv, rucneChyba, odvoz(p));
  }
  function rozvrhVarianty(p, v, nv, rucneChyba, o) {
    const N = v.N, souosa = v.typ === 'souosa', st = v.st, Z = v.Z;
    // natočit a vystředit podle vnitřku skříně
    const c = Math.cos(rad(v.psi)), s = Math.sin(rad(v.psi));
    let P = v.P0.map(([x, y]) => [c * x - s * y, s * x + c * y]);
    const K = kruhySkrine(st, P, Z, o, p);
    let xi0 = Infinity, xi1 = -Infinity, yi0 = Infinity, yi1 = -Infinity;
    for (const [x, y, r] of K) { xi0 = Math.min(xi0, x - r); xi1 = Math.max(xi1, x + r); yi0 = Math.min(yi0, y - r); yi1 = Math.max(yi1, y + r); }
    const cx = (xi0 + xi1) / 2, cy = (yi0 + yi1) / 2;
    P = P.map(([x, y]) => [x - cx, y - cy]);
    xi0 -= cx; xi1 -= cx; yi0 -= cy; yi1 -= cy;
    const st0 = o.st;
    const xo0 = xi0 - st0, xo1 = xi1 + st0, yo0 = yi0 - st0, yo1 = yi1 + st0;
    // úhly stupňů (od hnací osy k hnané) a natočení zubů pro záběr: pastorek zubem k protikolu, kolo mezerou
    const theta = st.map((_, k) => Math.atan2(P[k + 1][1] - P[k][1], P[k + 1][0] - P[k][0]));
    // rychlost os (vstup = 1), znaménko = směr
    const w = [1];
    for (let k = 1; k <= N; k++) w.push(-w[k - 1] * st[k - 1].za / st[k - 1].zb);
    const ruka = k => (o.beta ? (k % 2 ? 1 : -1) : 0);   // šroubovice hnacího kola stupně k (hnané opačně)
    const dily = Z.dily.map(d => {
      const kola = d.kola.map(k => {
        const S = st[k.stupen - 1], r = Z.roviny[k.stupen], hn = k.role === 'hnaci';
        const z = hn ? S.za : S.zb;
        return {
          stupen: k.stupen, role: k.role, z, m: S.m, x: hn ? S.x1 : S.x2, k: S.k, ra: hn ? S.raA : S.raB, rf: hn ? S.rfA : S.rfB, r: hn ? S.rA : S.rB,
          z0: r.z0, z1: r.z1, zr0: r.z0, b: S.b, faze: hn ? theta[k.stupen - 1] : theta[k.stupen - 1] + PI + PI / z, ruka: hn ? ruka(k.stupen) : -ruka(k.stupen),
        };
      });
      // dvojkolo: menší kolo protáhnout přes mezeru k většímu (díl vcelku)
      if (kola.length === 2) {
        const [h, dl] = kola[0].z0 > kola[1].z0 ? kola : [kola[1], kola[0]];   // h = horní
        if (h.ra < dl.ra) h.z0 = dl.z1; else dl.z1 = h.z0;
      }
      const dh = o.dHr[d.role];
      const dira = d.kola.length === 2 && (p.hridel.prenos === 'pero' || p.hridel.prenos === 'stavaci') ? 'kruh' : p.hridel.prenos === 'stavaci' ? 'kruh' : p.hridel.prenos;
      // tisková poloha: větší kolo na podložce; s nábojem naboj nahoru, pokud je užší než pata kola, jinak dolů
      const zMin = Math.min(...kola.map(k => k.z0)), zMax = Math.max(...kola.map(k => k.z1));
      const dolni = kola.find(k => k.z0 === zMin), horni = kola.find(k => k.z1 === zMax);
      let otocit = horni.ra > dolni.ra + 1e-9;
      let naboj = null;
      if (d.naboj) {
        const rN = o.rNaboj(dh);
        naboj = { strana: d.naboj.strana, z0: d.naboj.z0, z1: d.naboj.z1, r: rN };
        const kolo = kola[0];
        const nahoruVTisku = rN <= kolo.rf - 0.4;               // náboj užší než pata → navrch
        otocit = (d.naboj.strana > 0) !== nahoruVTisku;
        naboj.navrchu = nahoruVTisku;
      }
      const nazev = kola.length === 2 ? `Dvojkolo ${d.s} (${kola.map(k => k.z).join(' + ')} z)` : d.role === 'vstup' ? `Vstupní pastorek (${kola[0].z} z)` : `Výstupní kolo (${kola[0].z} z)`;
      return {
        s: d.s, osa: d.osa, role: d.role, ulozeni: d.ulozeni, xy: P[d.s], w: w[d.s], kola, naboj, dira, d: dh, otocit,
        z0: Math.min(zMin, naboj ? naboj.z0 : Infinity), z1: Math.max(zMax, naboj ? naboj.z1 : -Infinity),
        jmeno: kola.length === 2 ? 'dvojkolo_' + d.s : d.role === 'vstup' ? 'pastorek_vstup' : 'kolo_vystup', nazev,
      };
    });
    // hřídele (tyče) a ložiska
    const tf = o.tf, hridele = [], loziska = [], trubky = [];
    for (const d of dily) {
      const l = o.L[d.role], dh = d.d;
      let z0, z1, vycniva = null;
      const lF = d.ulozeni !== 'viko', lL = d.ulozeni !== 'dno';
      const dvojite = d.ulozeni !== 'obe';
      // hřídel končí na vnějším čele ložiska – kapsa je hluboká jen na ložisko (nálitek pod ním je plný)
      const zDno = Z.zBossF - (dvojite ? 2 : 1) * l.B, zVik = Z.zLB + (dvojite ? 2 : 1) * l.B;
      if (d.ulozeni === 'viko') { z0 = d.z0; z1 = d.role === 'vstup' ? Z.V + p.hridel.presahVstup : zVik; vycniva = d.role === 'vstup' ? 'nahore' : null; }
      else if (d.ulozeni === 'dno') { z0 = d.role === 'vystup' ? -p.hridel.presahVystup : zDno; z1 = d.z1; vycniva = d.role === 'vystup' ? 'dole' : null; }
      else if (d.role === 'vstup') { z0 = zDno; z1 = Z.V + p.hridel.presahVstup; vycniva = 'nahore'; }
      else if (d.role === 'vystup') {
        if (p.hridel.vystupStrana === 'dole') { z0 = -p.hridel.presahVystup; z1 = zVik; vycniva = 'dole'; } else { z0 = zDno; z1 = Z.V + p.hridel.presahVystup; vycniva = 'nahore'; }
      } else { z0 = zDno; z1 = zVik; }
      hridele.push({ s: d.s, role: d.role, xy: d.xy, d: dh, z0, z1, delka: Math.round((z1 - z0) * 2) / 2, vycniva, w: d.w });
      if (lF) for (let i = 0; i < (dvojite ? 2 : 1); i++) loziska.push({ s: d.s, role: d.role, xy: d.xy, l, z0: Z.zBossF - (i + 1) * l.B, z1: Z.zBossF - i * l.B, strana: 'dno', w: d.w });
      if (lL) for (let i = 0; i < (dvojite ? 2 : 1); i++) loziska.push({ s: d.s, role: d.role, xy: d.xy, l, z0: Z.zLB + i * l.B, z1: Z.zLB + (i + 1) * l.B, strana: 'viko', w: d.w });
      // distanční trubky mezi ložisky a dílem (axiální poloha)
      const zA = lF ? Z.zBossF : d.z0, zB = lL ? Z.zLB : d.z1;
      for (const [a, b] of [[zA, d.z0], [d.z1, zB]]) if (b - a > 0.25) trubky.push({ s: d.s, role: d.role, xy: d.xy, d: dh, z0: a, z1: b, t: o.tTrubky(dh), w: d.w });
    }
    // ucha šroubů v rozích (uvnitř obrysu stěn; při kolizi s kolem nebo kapsou ložiska se posunou ven po úhlopříčce)
    const kruhyKol = [];
    for (const d of dily) for (const k of d.kola) kruhyKol.push([d.xy[0], d.xy[1], k.ra + 0.6]);
    for (const l of loziska) kruhyKol.push([l.xy[0], l.xy[1], (l.l.D + 0.5) / 2 + o.eMat / 2 + 0.8]);
    for (const t of trubky) kruhyKol.push([t.xy[0], t.xy[1], t.d / 2 + t.t + 0.6]);
    const a0 = o.rUcho - 0.3;           // střed ucha od vnějšího rohu (ucho lícuje se stěnami)
    const ucha = [[xo0, yo0, 1, 1], [xo1, yo0, -1, 1], [xo1, yo1, -1, -1], [xo0, yo1, 1, -1]].map(([x, y, sx, sy]) => {
      let a = a0;
      for (let i = 0; i < 200; i++) {
        const X = x + sx * a, Y = y + sy * a;
        if (kruhyKol.every(([kx, ky, r]) => Math.hypot(kx - X, ky - Y) >= r + o.rUcho)) return [X, Y];
        a -= 0.5;
      }
      return [x + sx * a, y + sy * a];
    });
    // celkové rozměry
    let fx0 = xo0, fx1 = xo1, fy0 = yo0, fy1 = yo1;
    for (const [x, y] of ucha) { fx0 = Math.min(fx0, x - o.rUcho); fx1 = Math.max(fx1, x + o.rUcho); fy0 = Math.min(fy0, y - o.rUcho); fy1 = Math.max(fy1, y + o.rUcho); }
    const montaz = p.skrin.montaz, lp = delkaPatky(p), lf = sirkaPriruby(p);
    if (montaz === 'patky') { fx0 = Math.min(fx0, xo0 - lp); fx1 = Math.max(fx1, xo1 + lp); }
    if (montaz === 'priruba') { fx0 = Math.min(fx0, xo0 - lf); fx1 = Math.max(fx1, xo1 + lf); fy0 = Math.min(fy0, yo0 - lf); fy1 = Math.max(fy1, yo1 + lf); }
    const kol = kolize(st, P, Z, o, souosa);
    let i = 1; for (const S of st) i *= S.zb / S.za;
    const skrin = { xi0, xi1, yi0, yi1, xo0, xo1, yo0, yo1, fx0, fx1, fy0, fy1, ucha, zF: tf, zBossF: Z.zBossF, zLB: Z.zLB, zL: Z.zL, V: Z.V, montaz, lp, lf };
    return {
      ok: true, nv, v, o, N, souosa, st, P, Z, w, theta, dily, hridele, loziska, trubky, skrin, kolize: kol,
      rozmery: { D: fx1 - fx0, S: fy1 - fy0, V: Z.V }, i, iSkut: v.i, chyba: v.chyba, rucneChyba,
    };
  }

  /* ---------------- výpočty ---------------- */
  function vypocty(p, R) {
    const o = R.o, mat = o.mat;
    const st = R.st.map((S, k) => {
      const wa = Math.abs(R.w[k]), n = p.zatizeni.otacky * wa;
      let T = p.zatizeni.moment; for (let j = 0; j < k; j++) T *= R.st[j].zb / R.st[j].za * mat.eta;
      const dA = S.m * S.za / Math.cos(o.beta), Ft = dA > 0 ? 2000 * T / dA : 0, v = PI * dA * n / 60000, Kv = (6.1 + v) / 6.1;
      const sa = Ft * Kv / (S.b * S.m * O.lewisY(S.zvA)), sb = Ft * Kv / (S.b * S.m * O.lewisY(S.zvB));
      return { T, n, Ft, v, Kv, sa, sb, Sa: sa > 0 ? mat.sigma / sa : Infinity, Sb: sb > 0 ? mat.sigma / sb : Infinity, Fa: Ft * Math.tan(o.beta), Fr: Ft * Math.tan(S.atw) };
    });
    const hridele = R.w.map((w, k) => {
      let T = p.zatizeni.moment; for (let j = 0; j < k; j++) T *= R.st[j].zb / R.st[j].za * mat.eta;
      return { n: p.zatizeni.otacky * Math.abs(w), T, smer: Math.sign(w), P: T * 2 * PI * p.zatizeni.otacky * Math.abs(w) / 60 };
    });
    const eta = Math.pow(mat.eta, R.N), P1 = hridele[0].P, P2 = P1 * eta;
    const Smin = Math.min(...st.map(s => Math.min(s.Sa, s.Sb)));
    return { st, hridele, eta, P1, P2, Smin };
  }

  /* ---------------- kontroly ---------------- */
  function kontroly(p, R0) {
    const H = [], R = R0 || rozvrh(p), o = odvoz(p);
    const chyba = (pole, text, oprava) => H.push({ uroven: 'chyba', pole, text, oprava });
    const var_ = (pole, text, oprava) => H.push({ uroven: 'varovani', pole, text, oprava });
    const info = (pole, text) => H.push({ uroven: 'info', pole, text });
    const opr = (pole, hodnota, text) => ({ text: text || `nastavit ${typeof hodnota === 'number' ? fmt(hodnota, 2) : hodnota}`, pole, hodnota });
    // vstupy, které návrh nezávisle na variantě nepřipustí
    if (p.hridel.material === 'tisk' && p.hridel.prenos === 'pero') chyba(['hridel.prenos', 'hridel.material'], 'Tištěná hřídel s drážkou pro pero se nevytiskne pevná – zvolte D-profil nebo šestihran.', opr('hridel.prenos', 'D', 'D-profil'));
    if (p.hridel.material === 'kov' && p.hridel.prenos === 'sestihran') var_(['hridel.prenos', 'hridel.material'], 'Šestihranná ocelová tyč nejde do kruhových ložisek bez osoustružených čepů – zvolte tištěnou hřídel (šestihran s kruhovými čepy) nebo D-profil.', opr('hridel.material', 'tisk', 'tištěná hřídel'));
    for (const r of ['vstup', 'vystup', 'mezi']) {
      const l = o.L[r], jm = { vstup: 'vstupu', vystup: 'výstupu', mezi: 'mezihřídelí' }[r];
      if (l.chybi) var_(['ulozeni.' + r], `Ložisko „${l.chybi}“ není v databázi – použito ${l.zadne ? 'kluzné pouzdro' : l.o}.`, opr('ulozeni.' + r, 'auto', 'automaticky'));
      else if (l.zadne && p.ulozeni.typ === 'lozisko') info(['hridel.' + r, 'ulozeni.typ'], `Pro hřídel ${jm} Ø ${fmt(p.hridel[r], 2)} není v databázi kuličkové ložisko – použije se kluzné pouzdro.`);
      if (l.nesedi) chyba(['ulozeni.' + r, 'hridel.' + r], `Ložisko ${l.o} má díru Ø ${fmt(l.d, 2)}, hřídel ${jm} je Ø ${fmt(p.hridel[r], 2)}.`, opr('ulozeni.' + r, 'auto', 'ložisko automaticky'));
    }
    if (p.hridel.prenos === 'pero') for (const r of ['vstup', 'vystup']) if (!pero(p.hridel[r])) var_(['hridel.' + r, 'hridel.prenos'], `Pero DIN 6885 se používá až od hřídele Ø 6 – ${r === 'vstup' ? 'vstup' : 'výstup'} dostane kruhovou díru.`, opr('hridel.prenos', 'D', 'D-profil'));
    if (p.cil.druh === 'rychla' && p.cil.pomer > 30) var_(['cil.pomer', 'cil.druh'], `Převod do rychla ${fmt(p.cil.pomer, 1)} : 1 je u tištěných kol extrém – výstup se točí ${fmt(p.cil.pomer, 0)}× rychleji, tření a hluk rostou.`);
    if (!R.ok) {
      const d = R.nv.diag, nv = R.nv;
      if (R.rucneChyba) { chyba(['rucne.zapnuto'], R.rucneChyba, opr('rucne.zapnuto', false, 'vypnout ruční úpravu')); return H; }
      const nPotreba = Math.max(nv.Nmin, p.cil.usporadani === 'souosa' ? 2 : 1);
      if (p.cil.maxStupnu < nPotreba) {
        chyba(['cil.maxStupnu'], p.cil.maxStupnu < nv.Nmin
          ? `Převod ${fmt(p.cil.pomer, 1)} potřebuje aspoň ${nPotreba} stupně (nejvýš ${fmt(MAX_STUPEN, 1)} na stupeň), povoleno je ${p.cil.maxStupnu}.`
          : 'Souosá převodovka potřebuje aspoň 2 stupně (vratná osa).', opr('cil.maxStupnu', nPotreba, `povolit ${nPotreba} stupně`));
        return H;
      }
      if (d.parita && !d.zkouseno && !nv.vsech) chyba(['cil.smer'], `S požadovaným směrem otáčení (${NAZVY.smer[p.cil.smer]}) a nejvýš ${p.cil.maxStupnu} stupni nejde převod sestavit – každý stupeň obrací směr, sudý počet stupňů = stejný směr.`, opr('cil.smer', 'auto', 'směr libovolný'));
      if (Number.isFinite(d.nejChyba) && d.nejChyba > nv.tol + 1e-9) {
        const pr = Math.ceil(d.nejChyba * 1000) / 10;
        chyba(['cil.odchylka', 'cil.pomer'], `Nejbližší sestavitelný převod je 1 : ${fmt(d.nejI, 3)} (odchylka ${fmt(100 * d.nejChyba, d.nejChyba < 1e-3 ? 4 : 2)} %) – povolte větší odchylku nebo víc stupňů.`, opr('cil.odchylka', Math.min(20, pr), `povolit ${fmt(pr, 1)} %`));
      }
      if (d.modulMalo && !d.zkouseno) chyba(['zatizeni.moment', 'kola.material'], `Zuby by při momentu ${fmt(p.zatizeni.moment, 3)} N·m potřebovaly modul větší než 6 – zmenšete moment, zvolte pevnější materiál nebo víc stupňů.`, opr('kola.material', 'PA', 'materiál PA'));
      if (d.loziska && !d.zkouseno) chyba(['hridel.vstup', 'hridel.vystup', 'hridel.mezi', 'ulozeni.typ'], 'Ložiska sousedních hřídelí se nevejdou vedle sebe ani s modulem 6 – zmenšete hřídele, zvolte užší ložiska nebo kluzná pouzdra.', opr('ulozeni.typ', 'pouzdro', 'kluzná pouzdra'));
      if (d.velke) {
        const { D, S, V } = d.velke;
        chyba(['max.d', 'max.s', 'max.v'], `Do skříně ${fmt(p.max.d, 0)} × ${fmt(p.max.s, 0)} × ${fmt(p.max.v, 0)} mm se žádná varianta nevejde – nejmenší vychází ${fmt(D, 0)} × ${fmt(S, 0)} × ${fmt(V, 0)} mm. Zvětšete rozměry, zmenšete moment (menší modul) nebo hřídele.`,
          { text: 'zvětšit max. rozměry', zmeny: { 'max.d': Math.ceil(Math.max(p.max.d, D) + 2), 'max.s': Math.ceil(Math.max(p.max.s, S) + 2), 'max.v': Math.ceil(Math.max(p.max.v, V) + 2) } });
      }
      if (p.cil.usporadani === 'souosa' && d.souosaNe && !nv.vsech) chyba(['cil.usporadani'], 'Souosé uspořádání se s těmito zuby nepodařilo sestavit (osové vzdálenosti nebo kolize) – zkuste rovnoběžné osy nebo jiný počet stupňů.', opr('cil.usporadani', 'auto', 'uspořádání automaticky'));
      if (d.kolize && !nv.vsech && !d.velke) chyba(['skrin.vule', 'hridel.mezi'], 'Ve všech zkoušených rozmístěních kola zasahují do cizích hřídelí – zmenšete průměr hřídelí nebo povolte víc stupňů.', opr('cil.maxStupnu', Math.min(6, p.cil.maxStupnu + 1), 'víc stupňů'));
      if (!H.some(h => h.uroven === 'chyba')) chyba(['cil.pomer'], 'Žádná varianta nevyhověla – zkuste povolit víc stupňů, větší odchylku nebo větší skříň.', opr('cil.maxStupnu', Math.min(6, p.cil.maxStupnu + 1), 'víc stupňů'));
      return H;
    }
    // vybraná varianta
    if (p.varianta >= R.nv.varianty.length) info(['varianta'], `Zvolená varianta č. ${p.varianta + 1} už neexistuje – zobrazena poslední.`);
    if (R.chyba > p.cil.odchylka / 100 + 1e-9) var_(['rucne.zapnuto', 'cil.odchylka'], `Ruční zuby dávají převod 1 : ${fmt(R.i, 3)} – odchylka ${fmt(100 * R.chyba, 2)} % je větší než povolená.`);
    for (const k of R.kolize) chyba(['rucne.zapnuto', 'skrin.vule'], 'Kolize: ' + k.text + '.', opr('rucne.zapnuto', false, 'vypnout ruční úpravu'));
    R.st.forEach((S, k) => {
      if (S.san <= 0.2 * S.m) chyba(['rucne.zapnuto'], `${k + 1}. stupeň: zuby jsou na hlavě špičaté (${fmt(S.san, 2)} mm).`);
      if (S.eps < 1.1) chyba(['rucne.zapnuto'], `${k + 1}. stupeň: součinitel záběru ${fmt(S.eps, 2)} je malý – záběr se přerušuje.`);
      if (Math.max(S.i, 1 / S.i) > MAX_STUPEN) var_(['rucne.zapnuto'], `${k + 1}. stupeň má poměr ${fmt(Math.max(S.i, 1 / S.i), 2)} – nad ${fmt(MAX_STUPEN, 1)} vychází kolo zbytečně velké.`);
      if (Math.min(S.za, S.zb) < 10) var_(['rucne.zapnuto'], `${k + 1}. stupeň: pastorek s ${Math.min(S.za, S.zb)} zuby je hodně podřezaný.`);
    });
    const { D, S, V } = R.rozmery;
    if (D > p.max.d + 0.05 || S > p.max.s + 0.05 || V > p.max.v + 0.05) chyba(['max.d', 'max.s', 'max.v'], `Skříň ${fmt(D, 1)} × ${fmt(S, 1)} × ${fmt(V, 1)} mm přesahuje povolené rozměry (ucha šroubů se musela odsunout).`,
      { text: 'zvětšit max. rozměry', zmeny: { 'max.d': Math.ceil(Math.max(p.max.d, D)), 'max.s': Math.ceil(Math.max(p.max.s, S)), 'max.v': Math.ceil(Math.max(p.max.v, V)) } });
    const vy = vypocty(p, R);
    if (p.zatizeni.moment > 0) {
      if (vy.Smin < 1) chyba(['zatizeni.moment', 'kola.minModul'], `Zuby při momentu ${fmt(p.zatizeni.moment, 3)} N·m nevydrží (bezpečnost ${fmt(vy.Smin, 2)}).`, opr('rucne.zapnuto', false, 'vypnout ruční úpravu'));
      else if (vy.Smin < p.kola.bezpecnost - 1e-6) var_(['kola.bezpecnost'], `Bezpečnost zubů ${fmt(vy.Smin, 2)} je pod požadovanou ${fmt(p.kola.bezpecnost, 1)}.`);
      const vmax = Math.max(...vy.st.map(s => s.v));
      if (vmax > 5 && !o.mat.kov) var_(['zatizeni.otacky'], `Obvodová rychlost ${fmt(vmax, 1)} m/s je na tištěná kola vysoká – zahřívání a hluk; nad ~5 m/s mazat a počítat s opotřebením.`);
    }
    // trubky a ložiska
    for (const r of ['vstup', 'vystup', 'mezi']) {
      const l = o.L[r], dh = p.hridel[r], t = o.tTrubky(dh);
      if (!l.pouzdro && dh + 2 * t > dh + 0.5 * (l.D - dh) + 0.01) info(['hridel.' + r], `Distanční trubka Ø ${fmt(dh + 2 * t, 1)} sahá až na vnější kroužek ložiska ${l.o} – podložte tenkou podložkou jen pod vnitřní kroužek.`);
    }
    R.dily.forEach(d => {
      const kolo = d.kola[0];
      const rD = d.dira === 'sestihran' ? (d.d + o.v) / 2 / Math.cos(PI / 6) : (d.d + o.v) / 2 + (d.dira === 'pero' && pero(d.d) ? pero(d.d).t2 : 0);
      const minRf = Math.min(...d.kola.map(k => k.rf));
      if (minRf - rD < Math.max(1.2, 0.8 * kolo.m)) chyba(['hridel.' + d.role, 'kola.minZubu'], `${d.nazev}: mezi dírou Ø ${fmt(2 * rD, 1)} a patou zubů zbývá ${fmt(minRf - rD, 1)} mm – zvětšete počet zubů pastorku nebo zmenšete hřídel.`,
        opr('kola.minZubu', Math.min(30, p.kola.minZubu + 3)));
      if (d.naboj && !d.naboj.navrchu) info(['hridel.prenos'], `${d.nazev}: náboj se stavěcím šroubem je širší než pastorek – tiskne se nábojem dolů (zuby převisají ${fmt(Math.max(0, kolo.ra - d.naboj.r), 1)} mm).`);
    });
    if (p.hridel.prenos === 'stavaci') info(['hridel.prenos'], 'Dvojkola na mezihřídelích nepřenášejí moment přes hřídel – mají kruhovou díru, stavěcí šroub mají jen vstupní pastorek a výstupní kolo.');
    if (p.hridel.prenos === 'pero') info(['hridel.prenos'], 'Pero mají vstup a výstup; dvojkola na mezihřídelích moment přes hřídel nepřenášejí – kruhová díra.');
    if (R.souosa) info(['cil.usporadani'], 'Souosá převodovka: vstupní hřídel nesou dvě ložiska ve víku, výstupní dvě ve dně; obě hřídele končí uvnitř.');
    const jedn = R.dily.filter(d => d.role === 'mezi' && d.ulozeni !== 'obe');
    if (jedn.length) info(['cil.usporadani'], `Mezihřídel ${jedn.map(d => d.s).join(', ')} je uložena jen ${jedn[0].ulozeni === 'viko' ? 've víku' : 've dně'} (dvě ložiska nad sebou) – jinak by do ní narazilo kolo jiného stupně.`);
    if (!R.souosa && p.hridel.vystupStrana === 'dole' && p.skrin.montaz === 'patky') info(['hridel.vystupStrana', 'skrin.montaz'], 'Výstupní hřídel vychází dnem – patky přišroubujte na podložky nebo nad otvor v podkladu.');
    const sr = delkaSroubu(R, p);
    if (!sr.L) var_(['skrin.sroub'], `Skříň je vysoká ${fmt(R.skrin.V, 0)} mm – šroub ${p.skrin.sroub} tak dlouhý není běžný; použijte závitovou tyč s maticemi.`);
    if (p.diry === 'kruh' && p.hridel.prenos === 'stavaci') info([], 'Kruhová díra stavěcího šroubu má převislý strop – zvolte kapku (👁 Zobrazení → 💧 Díry jako kapka).');
    return H;
  }
  /** Šroub skříně: délka standardní řady ≤ výška, matice v kapse zespodu. */
  function delkaSroubu(R, p) {
    const S = ZAVITY[p.skrin.sroub], V = R.skrin.V;
    const L = DELKY_SROUBU.filter(x => x <= V + 0.5 && V - x + S.mH + 0.5 <= R.skrin.zL - 3).pop() || null;
    return { L, kapsa: L ? Math.max(S.mH + 0.4, V - L + S.mH + 0.5) : S.mH + 0.4 };
  }

  /* ---------------- popis a projekt ---------------- */
  function popis(p) {
    const r = rozvrh(p);
    const cil = p.cil.druh === 'rychla' ? `${fmt(p.cil.pomer, 2)} : 1` : `1 : ${fmt(p.cil.pomer, 2)}`;
    if (!r.ok) return `${cil} – bez platné varianty`;
    return `${cil} · ${r.N} ${r.N === 1 ? 'stupeň' : r.N < 5 ? 'stupně' : 'stupňů'} · ${NAZVY.typ[r.v.typ]} · ${fmt(r.rozmery.D, 0)} × ${fmt(r.rozmery.S, 0)} × ${fmt(r.rozmery.V, 0)} mm`;
  }
  /** Převod jako text „1 : 10“ / „3 : 1“ podle skutečného i = n_vstup / n_výstup. */
  const textPrevodu = (i, des = 3) => (i >= 1 ? `1 : ${fmt(i, des)}` : `${fmt(1 / i, des)} : 1`);
  const TYP = 'prevodovka';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Převodovky');
  /** Náhodné, ale smysluplné zadání (🎲). */
  function nahodny(p0, rnd = Math.random) {
    const vyber = a => a[Math.floor(rnd() * a.length)];
    const p = kopie(p0 || VYCHOZI);
    p.cil.pomer = vyber([1.5, 2, 3, 4.5, 7, 10, 16, 25, 37, 50, 80, 120]);
    p.cil.druh = rnd() < 0.15 ? 'rychla' : 'pomala';
    if (p.cil.druh === 'rychla') p.cil.pomer = Math.min(p.cil.pomer, 6);
    p.cil.odchylka = vyber([1, 2, 3, 5]);
    p.cil.smer = vyber(['auto', 'auto', 'stejny', 'opacny']);
    p.cil.usporadani = vyber(['auto', 'auto', 'souosa', 'rovnobezne']);
    p.cil.maxStupnu = 5;
    p.max = { d: 260, s: 200, v: 140 };
    p.hridel.vstup = vyber([3, 4, 5, 6, 8]); p.hridel.vystup = vyber([5, 6, 8, 10]); p.hridel.mezi = vyber([4, 5, 6, 8]);
    p.hridel.prenos = vyber(['D', 'D', 'sestihran', 'stavaci', 'pero']);
    p.hridel.material = p.hridel.prenos === 'sestihran' ? 'tisk' : p.hridel.prenos === 'pero' ? 'kov' : vyber(['kov', 'tisk']);
    p.ulozeni.typ = vyber(['lozisko', 'lozisko', 'pouzdro']);
    p.ulozeni.vstup = p.ulozeni.vystup = p.ulozeni.mezi = 'auto';
    p.kola.sikme = rnd() < 0.3;
    p.kola.material = vyber(['PLA', 'PETG', 'PA', 'ASA']);
    p.zatizeni.moment = vyber([0, 0.02, 0.05, 0.1]);
    p.skrin.montaz = vyber(['patky', 'priruba', 'zadna']);
    p.varianta = 0; p.rucne = { zapnuto: false, stupne: [] };
    return normalizuj(p).p;
  }

  const API = {
    MATERIALY, ZAVITY, MODULY, PERA, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, MAX_STUPEN,
    normalizuj, predvolba, lozisko, loziskaPro, odvoz, stupen, modulPro, kombinace, kombinaceSouose, stoh, polohy, kolize,
    navrh, zvolena, rozvrh, vypocty, kontroly, delkaSroubu, pero, sirkaAuto, textPrevodu,
    popis, ulozProjekt, nactiProjekt, nahodny, kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, Ozub: O,
  };
  if (uzel) module.exports = API; else window.PREVOD = API;
})();
