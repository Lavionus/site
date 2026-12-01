/* ============================================================
   sliceform/jadro.js – jádro Sliceform generátoru (bez DOM, require v node).
   Převede 3D model na soustavu plátů (řezů) z papíru, kartonu nebo překližky:
   mřížka X × Y (dvě kolmé sady), radiální (pláty kolem svislé osy + vodorovné
   prstence nebo náboje na středovém sloupku), žebra na páteři / navlečená
   na tyčích, vrstvy na sebe s otvory pro kolíky.
   Drážky do poloviny průsečíku (jedna sada shora, druhá zdola – součet hloubek
   = výška průsečíku), šířka = tloušťka + vůle, kompenzace šířky řezu laseru
   (kerf), rozšířené ústí, kontrola tenkých míst, krátkých průsečíků a ostrůvků
   (rozdělit / spojit můstkem), popisky čárovým písmem, rozmístění na desky
   (sliceform/rozmisteni.js), návod sestavení a kusovník.

   Souřadnice: model v mm, osa z nahoru, x/y vystředěné, spodek z = 0.
   Plát = rovina s rámcem {O, U, V, N}; 2D tvar plátu v (u, v) = ((p−O)·U, (p−O)·V).
   V prohlížeči window.SLF (potřebuje SLF_GEO, SLF_ROZ, G3D.normalizuj), v node require.
   ============================================================ */
(function (koren, tovarna) {
  const uzel = typeof module !== 'undefined' && module.exports;
  const G = uzel ? require('./geometrie.js') : koren.SLF_GEO;
  const R = uzel ? require('./rozmisteni.js') : koren.SLF_ROZ;
  const Z = uzel ? require('../gen3d/zaklad.js') : koren.G3D;
  const API = tovarna(G, R, Z);
  if (uzel) module.exports = API;
  else koren.SLF = API;
})(typeof self !== 'undefined' ? self : this, function (G, R, Z) {
  'use strict';
  const VELKE = 1e4;
  const fmt = (x, d = 1) => (Number.isFinite(x) ? String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ',').replace('-', '−') : '–');

  /* ---------- materiály (typické hodnoty 11/2026 – ověřit měřením posuvkou) ---------- */
  const MATERIALY = {
    papir300: { nazev: 'Kreslicí karton 300 g/m²', tl: 0.35, gramaz: 300, hustota: 0, vule: 0.15, kerf: 0.1, rezani: 'plotr', minMat: 1.5 },
    karton1: { nazev: 'Šedá lepenka 1 mm', tl: 1, gramaz: 0, hustota: 650, vule: 0.1, kerf: 0.15, rezani: 'laser', minMat: 2 },
    karton2: { nazev: 'Šedá lepenka 2 mm', tl: 2, gramaz: 0, hustota: 650, vule: 0.1, kerf: 0.2, rezani: 'laser', minMat: 3 },
    vlnita3: { nazev: 'Vlnitá lepenka 3vrstvá (vlna B) ~3 mm', tl: 3, gramaz: 0, hustota: 150, vule: 0, kerf: 0.2, rezani: 'laser', minMat: 5 },
    preklizka3: { nazev: 'Překližka 3 mm (bříza / topol)', tl: 3, gramaz: 0, hustota: 650, vule: 0.1, kerf: 0.18, rezani: 'laser', minMat: 3 },
    preklizka4: { nazev: 'Překližka 4 mm', tl: 4, gramaz: 0, hustota: 650, vule: 0.1, kerf: 0.2, rezani: 'laser', minMat: 4 },
    preklizka6: { nazev: 'Překližka 6 mm', tl: 6, gramaz: 0, hustota: 650, vule: 0.15, kerf: 0.25, rezani: 'laser', minMat: 6 },
    mdf3: { nazev: 'MDF 3 mm', tl: 3, gramaz: 0, hustota: 750, vule: 0.1, kerf: 0.2, rezani: 'laser', minMat: 4 },
    mdf6: { nazev: 'MDF 6 mm', tl: 6, gramaz: 0, hustota: 750, vule: 0.15, kerf: 0.25, rezani: 'laser', minMat: 6 },
    akryl3: { nazev: 'Akrylát (PMMA) 3 mm', tl: 3, gramaz: 0, hustota: 1190, vule: 0.1, kerf: 0.15, rezani: 'laser', minMat: 4 },
    vlastni: { nazev: 'Vlastní materiál', tl: 2, gramaz: 0, hustota: 700, vule: 0.1, kerf: 0.15, rezani: 'laser', minMat: 3 },
  };
  const DATUM_MATERIALU = '11/2026';
  const FORMATY = {
    A4: { nazev: 'A4 297 × 210', w: 297, h: 210 }, A3: { nazev: 'A3 420 × 297', w: 420, h: 297 }, A2: { nazev: 'A2 594 × 420', w: 594, h: 420 },
    L300: { nazev: 'Deska 300 × 200', w: 300, h: 200 }, L400: { nazev: 'Deska 400 × 300', w: 400, h: 300 },
    L600: { nazev: 'Deska 600 × 400', w: 600, h: 400 }, L900: { nazev: 'Deska 900 × 600', w: 900, h: 600 },
    vlastni: { nazev: 'Vlastní rozměr', w: 0, h: 0 },
  };
  const DRUHY = {
    mrizka: { nazev: 'Mřížka X × Y', znak: '▦' },
    radial: { nazev: 'Radiální', znak: '✳' },
    pater: { nazev: 'Žebra na páteři', znak: '🦴' },
    vrstvy: { nazev: 'Vrstvy na sebe', znak: '☰' },
  };
  const ZDROJE = ['koule', 'torus', 'busta', 'zvire', 'vaza', 'srdce', 'soubor'];

  const VYCHOZI = {
    verze: 1, nazev: '',
    druh: 'mrizka',
    model: { zdroj: 'koule', soubor: '', velikost: 120, rozmer: 'max', rotX: 0, rotY: 0, rotZ: 0 },
    mrizka: { rezim: 'pocet', nA: 7, nB: 7, roztecA: 16, roztecB: 16, okraj: 8 },
    radial: { n: 12, prstence: 4, spoj: 'prstence', otvor: 10, tyc: 8, naboj: 22, okraj: 10, natoceni: 0 },
    pater: { rezim: 'pocet', n: 12, roztec: 15, okraj: 6, spoj: 'pater', pocet: 1, odstup: 24, tyc: 6 },
    vrstvy: { profil: 'stred', koliky: 2, kolik: 4, rysky: true },
    mat: { druh: 'karton2', tl: 2, hustota: 650, gramaz: 0, vule: 0.1, rezani: 'laser', kerf: 0.2 },
    drazky: { usti: 0.5, minMat: 3, minPrus: 6, kratke: 'prorez', ostruvky: 'rozdelit', mustek: 4, partneri: true },
    plan: { format: 'A3', w: 600, h: 400, okraj: 5, mezera: 2, otaceni: 'vse', popisky: 'gravir', pismo: 5 },
    laser: { rychlost: 15, gravir: 80, propal: 0.4 },
  };
  const MEZE = {
    'model.velikost': [10, 3000], 'model.rotX': [-360, 360], 'model.rotY': [-360, 360], 'model.rotZ': [-360, 360],
    'mrizka.nA': [1, 80, 1], 'mrizka.nB': [1, 80, 1], 'mrizka.roztecA': [1, 1000], 'mrizka.roztecB': [1, 1000], 'mrizka.okraj': [0, 500],
    'radial.n': [2, 72, 1], 'radial.prstence': [1, 60, 1], 'radial.otvor': [0, 500], 'radial.tyc': [1, 200], 'radial.naboj': [2, 1000], 'radial.okraj': [0, 500], 'radial.natoceni': [-180, 180],
    'pater.n': [1, 120, 1], 'pater.roztec': [1, 1000], 'pater.okraj': [0, 500], 'pater.pocet': [1, 2, 1], 'pater.odstup': [0, 1000], 'pater.tyc': [1, 100],
    'vrstvy.koliky': [0, 4, 1], 'vrstvy.kolik': [1, 50],
    'mat.tl': [0.05, 40], 'mat.hustota': [0, 5000], 'mat.gramaz': [0, 5000], 'mat.vule': [-2, 3], 'mat.kerf': [0, 2],
    'drazky.usti': [0, 5], 'drazky.minMat': [0, 100], 'drazky.minPrus': [0, 500], 'drazky.mustek': [0.5, 50],
    'plan.w': [50, 5000], 'plan.h': [50, 5000], 'plan.okraj': [0, 100], 'plan.mezera': [0, 50], 'plan.pismo': [1.5, 40],
    'laser.rychlost': [0.5, 1000], 'laser.gravir': [0.5, 2000], 'laser.propal': [0, 10],
  };
  const VYCTY = {
    druh: Object.keys(DRUHY), 'model.zdroj': ZDROJE, 'model.rozmer': ['max', 'vyska', 'sirka'],
    'mrizka.rezim': ['pocet', 'roztec'], 'radial.spoj': ['prstence', 'sloupek'], 'pater.rezim': ['pocet', 'roztec'], 'pater.spoj': ['pater', 'tyce'],
    'vrstvy.profil': ['stred', 'vnejsi', 'vnitrni'], 'mat.druh': Object.keys(MATERIALY), 'mat.rezani': ['laser', 'plotr', 'rucne'],
    'drazky.kratke': ['prorez', 'vynechat'], 'drazky.ostruvky': ['rozdelit', 'mustek'],
    'plan.format': Object.keys(FORMATY), 'plan.otaceni': ['ne', '180', 'vse', 'volne'], 'plan.popisky': ['gravir', 'zadne'],
  };
  const normalizuj = q => Z.normalizuj(q, { VYCHOZI, MEZE, VYCTY, fmt: Z.fmt });

  /** Předvolby: druh, model, materiál a arch (název projektu zůstává). */
  const PREDVOLBY = {
    koule_karton: { nazev: 'Koule – mřížka z lepenky 2 mm', zmeny: { druh: 'mrizka', model: { zdroj: 'koule', velikost: 120, rozmer: 'max', rotX: 0, rotY: 0, rotZ: 0 }, mrizka: { rezim: 'pocet', nA: 7, nB: 7, okraj: 8 }, mat: 'karton2', plan: { format: 'A3' } } },
    torus_papir: { nazev: 'Kobliha z kreslicího kartonu (plotr)', zmeny: { druh: 'mrizka', model: { zdroj: 'torus', velikost: 160, rozmer: 'max', rotX: 0, rotY: 0, rotZ: 0 }, mrizka: { rezim: 'pocet', nA: 11, nB: 11, okraj: 5 }, mat: 'papir300', plan: { format: 'A4', mezera: 2 } } },
    busta_preklizka: { nazev: 'Busta z překližky 3 mm', zmeny: { druh: 'mrizka', model: { zdroj: 'busta', velikost: 220, rozmer: 'vyska', rotX: 0, rotY: 0, rotZ: 0 }, mrizka: { rezim: 'roztec', roztecA: 18, roztecB: 18, okraj: 5 }, mat: 'preklizka3', plan: { format: 'L600' } } },
    vaza_radial: { nazev: 'Váza – radiální s prstenci', zmeny: { druh: 'radial', model: { zdroj: 'vaza', velikost: 200, rozmer: 'vyska', rotX: 0, rotY: 0, rotZ: 0 }, radial: { n: 12, prstence: 4, spoj: 'prstence', otvor: 12, okraj: 14 }, mat: 'karton2', plan: { format: 'A3' } } },
    koule_sloupek: { nazev: 'Koule – radiální na sloupku', zmeny: { druh: 'radial', model: { zdroj: 'koule', velikost: 150, rozmer: 'max', rotX: 0, rotY: 0, rotZ: 0 }, radial: { n: 8, prstence: 3, spoj: 'sloupek', tyc: 10, naboj: 30, okraj: 25 }, mat: 'preklizka3', plan: { format: 'L400' } } },
    dino_pater: { nazev: 'Dinosaurus – žebra na páteři', zmeny: { druh: 'pater', model: { zdroj: 'zvire', velikost: 300, rozmer: 'max', rotX: 0, rotY: 0, rotZ: 0 }, pater: { rezim: 'pocet', n: 16, okraj: 6, spoj: 'pater', pocet: 1 }, mat: 'preklizka3', plan: { format: 'L600' } } },
    srdce_tyce: { nazev: 'Srdce – žebra na dvou tyčích', zmeny: { druh: 'pater', model: { zdroj: 'srdce', velikost: 150, rozmer: 'max', rotX: 0, rotY: 0, rotZ: 0 }, pater: { rezim: 'pocet', n: 14, okraj: 4, spoj: 'tyce', pocet: 2, tyc: 6 }, mat: 'preklizka4', plan: { format: 'L400' } } },
    srdce_vrstvy: { nazev: 'Srdce – vrstvy MDF 3 mm s kolíky', zmeny: { druh: 'vrstvy', model: { zdroj: 'srdce', velikost: 110, rozmer: 'max', rotX: 90, rotY: 0, rotZ: 0 }, vrstvy: { profil: 'stred', koliky: 2, kolik: 4, rysky: true }, mat: 'mdf3', plan: { format: 'L400' } } },
  };
  function materialZmeny(id) {
    const m = MATERIALY[id];
    return { druh: id, tl: m.tl, hustota: m.hustota, gramaz: m.gramaz, vule: m.vule, kerf: m.kerf, rezani: m.rezani };
  }
  function predvolba(id, zaklad) {
    const p = Z.kopie(zaklad || VYCHOZI), pv = PREDVOLBY[id];
    if (!pv) return normalizuj(p).p;
    const z = Z.kopie(pv.zmeny);
    if (typeof z.mat === 'string') { z.drazky = Object.assign({}, z.drazky, { minMat: MATERIALY[z.mat].minMat }); z.mat = materialZmeny(z.mat); }
    Z.slij(p, z);
    return normalizuj(p).p;
  }
  function popis(p) {
    const d = DRUHY[p.druh].nazev, m = MATERIALY[p.mat.druh];
    let x = '';
    if (p.druh === 'mrizka') x = p.mrizka.rezim === 'pocet' ? `${p.mrizka.nA} × ${p.mrizka.nB}` : `rozteč ${fmt(p.mrizka.roztecA)} / ${fmt(p.mrizka.roztecB)} mm`;
    else if (p.druh === 'radial') x = `${p.radial.n} plátů, ${p.radial.prstence} ${p.radial.spoj === 'sloupek' ? 'nábojů' : 'prstenců'}`;
    else if (p.druh === 'pater') x = `${p.pater.rezim === 'pocet' ? p.pater.n : 'rozteč ' + fmt(p.pater.roztec)} žeber`;
    else x = `vrstvy ${fmt(p.mat.tl, 2)} mm`;
    return `${d} · ${x} · ${m ? m.nazev : ''} ${fmt(p.mat.tl, 2)} mm · ${fmt(p.model.velikost, 0)} mm`;
  }
  /** Odvozené veličiny: tloušťka, šířka drážky skutečná (w) a kreslená (wk = w − kerf). */
  function odvozene(p) {
    const t = p.mat.tl, kerf = p.mat.rezani === 'laser' ? p.mat.kerf : 0, w = Math.max(0.01, t + p.mat.vule);
    return { t, kerf, w, wk: w - kerf, rucne: p.mat.rezani === 'rucne' };
  }

  /* ---------- rozvržení plátů ---------- */
  function polohy(lo, hi, rezim, n, roztec, okraj) {
    const a = lo + okraj, b = hi - okraj, stred = (lo + hi) / 2;
    if (rezim === 'roztec') {
      const k = b > a ? Math.floor((b - a) / roztec + 1e-9) + 1 : 1;
      return Array.from({ length: k }, (_, i) => stred + (i - (k - 1) / 2) * roztec);
    }
    if (n <= 1 || b <= a) return [stred];
    return Array.from({ length: n }, (_, i) => a + (b - a) * i / (n - 1));
  }
  /** Seznam plátů: {id, sada, cislo, ram, slab: [n0, n1], meze: {rIn}, plus/minus role určí průsečíky. */
  function planujPlaty(box, p, o) {
    const [lo, hi] = box, t = o.t, out = [];
    const svisly = (sada, cislo, O, U) => ({ id: sada + cislo, sada, cislo, ram: G.ram(O, U, [0, 0, 1]), slab: [-t / 2, t / 2], svisly: true });
    const vodor = (sada, cislo, z, slab) => ({ id: sada + cislo, sada, cislo, ram: G.ram([0, 0, z], [1, 0, 0], [0, 1, 0]), slab: slab || [-t / 2, t / 2], svisly: false });
    if (p.druh === 'mrizka') {
      const m = p.mrizka;
      polohy(lo[0], hi[0], m.rezim, m.nA, m.roztecA, m.okraj).forEach((x, i) => out.push(Object.assign(svisly('A', i + 1, [x, 0, 0], [0, 1, 0]), { poloha: x })));
      polohy(lo[1], hi[1], m.rezim, m.nB, m.roztecB, m.okraj).forEach((y, i) => out.push(Object.assign(svisly('B', i + 1, [0, y, 0], [1, 0, 0]), { poloha: y })));
    } else if (p.druh === 'pater') {
      const m = p.pater;
      polohy(lo[0], hi[0], m.rezim, m.n, m.roztec, m.okraj).forEach((x, i) => out.push(Object.assign(svisly('A', i + 1, [x, 0, 0], [0, 1, 0]), { poloha: x })));
      if (m.spoj === 'pater') {
        const ys = m.pocet === 2 ? [-m.odstup / 2, m.odstup / 2] : [0];
        ys.forEach((y, i) => out.push(Object.assign(svisly('S', i + 1, [0, y, 0], [1, 0, 0]), { poloha: y })));
      }
    } else if (p.druh === 'radial') {
      const m = p.radial, sl = m.spoj === 'sloupek';
      const rIn = sl ? m.tyc / 2 + Math.max(0, p.mat.vule) / 2 : m.otvor;
      for (let i = 0; i < m.n; i++) {
        const th = (m.natoceni + 360 * i / m.n) * Math.PI / 180;
        out.push(Object.assign(svisly('R', i + 1, [0, 0, 0], [Math.cos(th), Math.sin(th), 0]), { uhel: th, rIn }));
      }
      polohy(lo[2], hi[2], 'pocet', m.prstence, 0, m.okraj).forEach((z, i) => out.push(Object.assign(vodor(sl ? 'N' : 'P', i + 1, z), { poloha: z, rIn, rOut: sl ? m.naboj : Infinity })));
    } else {
      const H = hi[2] - lo[2], K = Math.max(1, Math.round(H / t));
      for (let k = 0; k < K; k++) {
        const z0 = lo[2] + H * k / K, z1 = lo[2] + H * (k + 1) / K;
        out.push(Object.assign(vodor('V', k + 1, z0, [0, t]), { poloha: z0, vzorky: [z0 + (z1 - z0) * 0.02, (z0 + z1) / 2, z1 - (z1 - z0) * 0.02], zFyz: k * t }));
      }
    }
    return out;
  }

  /* ---------- řez modelem ---------- */
  function rezPlatu(sit, pl, p, o) {
    const tol = Math.min(0.03, (sit.velikost || 100) / 4000);
    const rez = r => {
      const x = G.rezSite(sit, r);
      return { K: G.zeSmycek(x.smycky.map(s => G.zjednodus(s, tol))), otevrenych: x.otevrenych, surove: x.smycky };
    };
    let K, otevrenych = 0, surove = null;
    if (pl.vzorky) {
      const rezy = pl.vzorky.map(z => rez(G.ram([0, 0, z], [1, 0, 0], [0, 1, 0])));
      otevrenych = rezy.reduce((s, x) => s + x.otevrenych, 0);
      const st = rezy[1];
      surove = st.surove;
      if (p.vrstvy.profil === 'vnejsi') K = rezy.reduce((a, x) => G.sjednotSady(a, x.K), []);
      else if (p.vrstvy.profil === 'vnitrni') K = rezy.slice(1).reduce((a, x) => G.prunikSad(a, x.K), rezy[0].K);
      else K = st.K;
    } else {
      const x = rez(pl.ram); K = x.K; otevrenych = x.otevrenych; surove = x.surove;
    }
    // omezení radiálních plátů (polorovina u ≥ rIn) a prstenců / nábojů (mezikruží)
    if (pl.sada === 'R') K = G.prunik(K, [G.obdelnik(pl.rIn, -VELKE, VELKE, VELKE)]);
    if (pl.sada === 'P' || pl.sada === 'N') {
      if (Number.isFinite(pl.rOut)) K = G.prunik(K, [G.kruh(0, 0, pl.rOut, 96)]);
      if (pl.rIn > 0) K = G.rozdil(K, [G.kruh(0, 0, pl.rIn / Math.cos(Math.PI / 96), 96)]);
    }
    const minPl = Math.max(0.5, o.t * o.t * 0.5);
    const male = K.filter(k => G.plochaKomp(k) < minPl).length;
    K = K.filter(k => G.plochaKomp(k) >= minPl);
    return { K, otevrenych, male, surove };
  }

  /* ---------- průsečíky a drážky ---------- */
  /** Přímka průsečíku v souřadnicích plátu: bod, směr, kolmice. */
  function primka2d(pl, P0, D) {
    const p2 = G.do2d(pl.ram, P0), d = [G.dot(D, pl.ram.U), G.dot(D, pl.ram.V)], l = Math.hypot(d[0], d[1]) || 1;
    const d2 = [d[0] / l, d[1] / l];
    return { p2, d2, n2: [-d2[1], d2[0]] };
  }
  const bodNa = (L, t, s) => [L.p2[0] + t * L.d2[0] + s * L.n2[0], L.p2[1] + t * L.d2[1] + s * L.n2[1]];
  const intNaPrimce = (K, L, s) => G.intervaly(K, bodNa(L, 0, s), L.d2);
  /** Polygon drážky v plátu: t od ta do tb, šířka w; ústí v tUsti rozšířené o c (zkosení na délce 2c), smer = +1 ústí nahoře (tb), −1 dole (ta). */
  function polyDrazky(L, ta, tb, w, c, tUsti, smer) {
    const h = w / 2;
    if (!(c > 0)) return [bodNa(L, ta, -h), bodNa(L, tb, -h), bodNa(L, tb, h), bodNa(L, ta, h)];
    const Lf = Math.min(2 * c, Math.abs(tb - ta) / 2);
    const cc = c * Lf / (2 * c);
    if (smer > 0) {
      const t1 = Math.max(ta, tUsti - Lf);
      return [bodNa(L, ta, -h), bodNa(L, t1, -h), bodNa(L, tUsti, -h - cc), bodNa(L, tb, -h - cc), bodNa(L, tb, h + cc), bodNa(L, tUsti, h + cc), bodNa(L, t1, h), bodNa(L, ta, h)];
    }
    const t1 = Math.min(tb, tUsti + Lf);
    return [bodNa(L, ta, -h - cc), bodNa(L, tUsti, -h - cc), bodNa(L, t1, -h), bodNa(L, tb, -h), bodNa(L, tb, h), bodNa(L, t1, h), bodNa(L, tUsti, h + cc), bodNa(L, ta, h + cc)];
  }
  /** Páry plátů, které se kříží: plus = drážka otevřená k +t (shora / u prstence zvenku), minus = k −t. */
  function paryPrusecuku(platy, p) {
    const pary = [];
    if (p.druh === 'mrizka' || (p.druh === 'pater' && p.pater.spoj === 'pater')) {
      const A = platy.filter(x => x.sada === 'A'), B = platy.filter(x => x.sada === 'B' || x.sada === 'S');
      for (const a of A) for (const b of B) pary.push({ plus: a, minus: b, P0: [a.poloha, b.poloha, 0], D: [0, 0, 1] });
    } else if (p.druh === 'radial') {
      const Rr = platy.filter(x => x.sada === 'R'), P = platy.filter(x => x.sada === 'P' || x.sada === 'N');
      for (const r of Rr) for (const q of P) pary.push({ plus: q, minus: r, P0: [0, 0, q.poloha], D: [Math.cos(r.uhel), Math.sin(r.uhel), 0] });
    }
    return pary;
  }
  /** Sjednocení seřazených seznamů intervalů. */
  function sjednotIntervaly(seznamy) {
    const v = seznamy.flat().sort((a, b) => a[0] - b[0]), out = [];
    for (const x of v) { const posl = out[out.length - 1]; if (posl && x[0] <= posl[1] + 1e-9) posl[1] = Math.max(posl[1], x[1]); else out.push(x.slice()); }
    return out;
  }
  const PAS = [0, -0.5, -0.25, 0.25, 0.5];   // přímky v pásu drážky (násobky šířky) – kde se pláty mohou potkat
  /** Rozsah intervalu plátu (v pásu drážky), do kterého padne oblast [Y0, Y1], a sousední intervaly. */
  function rozsahPasu(U, Y0, Y1) {
    let top = Y1, bot = Y0, dalsi = Infinity, pred = -Infinity;
    for (const x of U) if (x[1] > Y0 - 1e-6 && x[0] < Y1 + 1e-6) { top = Math.max(top, x[1]); bot = Math.min(bot, x[0]); }
    for (const x of U) { if (x[0] > top + 1e-9) dalsi = Math.min(dalsi, x[0]); if (x[1] < bot - 1e-9) pred = Math.max(pred, x[1]); }
    return { top, bot, dalsi, pred };
  }
  function spoctiPrusecik(par, o, p) {
    const w = o.w, ext = Math.max(1, o.t);
    const L = [primka2d(par.plus, par.P0, par.D), primka2d(par.minus, par.P0, par.D)];
    const pl = [par.plus, par.minus];
    const pasy = pl.map((x, i) => PAS.map(f => intNaPrimce(x.K, L[i], f * w)));
    const U = pasy.map(sjednotIntervaly);
    const oblasti = G.prunikIntervalu(U[0], U[1]);        // kde se v pásu mohou pláty potkat
    const osa = G.prunikIntervalu(pasy[0][0], pasy[1][0]);  // průsečík na ose (skutečná výška spoje)
    const konec = e => Math.min(e.top + ext, (e.dalsi + e.top) / 2), zacatek = e => Math.max(e.bot - ext, (e.pred + e.bot) / 2);
    const vysledky = [];
    oblasti.forEach(([Y0, Y1], io) => {
      const E = U.map(u => rozsahPasu(u, Y0, Y1));
      const naOse = osa.filter(x => x[0] >= Y0 - 1e-6 && x[1] <= Y1 + 1e-6);
      const h = naOse.reduce((s, x) => s + x[1] - x[0], 0);
      const kratky = naOse.length !== 1 || h < p.drazky.minPrus;
      const [y0, y1] = naOse.length ? [naOse[0][0], naOse[naOse.length - 1][1]] : [Y0, Y1];
      // kolik jiných oblastí na téže přímce by otevřená drážka „spolkla“
      const spolkne = (a, b) => oblasti.filter((x, j) => j !== io && (x[0] + x[1]) / 2 > a && (x[0] + x[1]) / 2 < b).length;
      // varianta: shora = plát s (0 = sada plus, 1 = obráceně)
      const varianta = sh => {
        const zd = 1 - sh, m = (y0 + y1) / 2;
        return { sh, zd, m, horni: [m, konec(E[sh])], dolni: [zacatek(E[zd]), m], spolk: spolkne(m, E[sh].top) + spolkne(E[zd].bot, m) };
      };
      const zaznam = { y0, y1, h, Y0, Y1, kratky, P0: par.P0, D: par.D };
      if (kratky && p.drazky.kratke === 'vynechat') { vysledky.push(Object.assign(zaznam, { plus: par.plus.id, minus: par.minus.id, LA: L[0], LB: L[1], stav: 'vynechano' })); return; }
      if (kratky) {
        // celý průřez jednoho plátu – toho, kde prořez nespolkne jiný spoj
        const k = spolkne(E[0].bot, E[0].top) > spolkne(E[1].bot, E[1].top) ? 1 : 0;
        const ta = zacatek(E[k]), tb = konec(E[k]);
        vysledky.push(Object.assign(zaznam, { plus: pl[k].id, minus: pl[1 - k].id, LA: L[k], LB: L[1 - k], stav: 'prorez', polyA: polyDrazky(L[k], ta, tb, w, 0, y1, 1), drA: { ta, tb }, obraceno: k === 1 }));
        return;
      }
      let V = varianta(0);
      if (V.spolk) { const W2 = varianta(1); if (W2.spolk < V.spolk) V = W2; }
      const { sh, zd, m } = V;
      const c = Math.min(p.drazky.usti, (y1 - m) / 3);
      vysledky.push(Object.assign(zaznam, {
        plus: pl[sh].id, minus: pl[zd].id, LA: L[sh], LB: L[zd], stav: 'ok', m, hloubkaA: y1 - m, hloubkaB: m - y0, obraceno: sh === 1, spolkne: V.spolk,
        polyA: polyDrazky(L[sh], m, V.horni[1], w, c, y1, 1), polyB: polyDrazky(L[zd], V.dolni[0], m, w, c, y0, -1),
        drA: { ta: m, tb: V.horni[1] }, drB: { ta: V.dolni[0], tb: m },
        // tenká místa: materiál vedle drážky (u dna a v půlce hloubky)
        bokA: bokDrazky(pl[sh].K, L[sh], m, y1, w), bokB: bokDrazky(pl[zd].K, L[zd], m, y0, w),
      }));
    });
    return vysledky;
  }
  /** Nejužší materiál po stranách drážky (kolmice k přímce v několika místech podél drážky). */
  function bokDrazky(K, L, tDno, tUsti, w) {
    let min = Infinity;
    for (const f of [0.04, 0.5]) {
      const t = tDno + (tUsti - tDno) * f;
      const P = bodNa(L, t, 0);
      const iv = G.intervaly(K, P, L.n2).find(x => x[0] <= 1e-6 && x[1] >= -1e-6);
      if (!iv) continue;
      const vlevo = -iv[0] - w / 2, vpravo = iv[1] - w / 2;
      for (const s of [vlevo, vpravo]) if (s > -1e-6 && s < min) min = s;
    }
    return min;
  }

  /* ---------- otvory pro tyče a kolíky ---------- */
  /** Vybere až n bodů (u, v) společných co nejvíce tvarům, kam se vejde kruh r + stěna. */
  function vyberBody(tvary, r, n, box2) {
    if (!n || !tvary.length) return [];
    const [x0, y0, x1, y1] = box2, krok = Math.max(r, Math.min(x1 - x0, y1 - y0) / (tvary.length > 60 ? 18 : 30));
    const kand = [];
    for (let x = x0 + krok / 2; x < x1; x += krok) for (let y = y0 + krok / 2; y < y1; y += krok) {
      let pocet = 0;
      const sez = [];
      tvary.forEach((K, i) => { if (K.length && G.vSade(K, x, y) && G.vzdHranice(K, x, y) >= r) { pocet++; sez.push(i); } });
      if (pocet >= 2) kand.push({ x, y, pocet, sez });
    }
    if (!kand.length) return [];
    const vel = Math.hypot(x1 - x0, y1 - y0);
    const vybrane = [];
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    kand.sort((a, b) => b.pocet - a.pocet || Math.hypot(a.x - cx, a.y - cy) - Math.hypot(b.x - cx, b.y - cy));
    vybrane.push(kand[0]);
    while (vybrane.length < n) {
      let nej = null, sk = -Infinity;
      const kryte = new Set(vybrane.flatMap(v => v.sez));
      for (const k of kand) {
        const d = Math.min(...vybrane.map(v => Math.hypot(k.x - v.x, k.y - v.y)));
        if (d < 4 * r) continue;
        const nove = k.sez.filter(i => !kryte.has(i)).length;
        const s = (k.pocet + 1.5 * nove) * (0.6 + 0.4 * Math.min(1, d / (0.45 * vel)));
        if (s > sk) { sk = s; nej = k; }
      }
      if (!nej) break;
      vybrane.push(nej);
    }
    return vybrane;
  }

  /* ---------- popisky ---------- */
  function rohyBoxu(cx, cy, w, h, uhel) {
    const c = Math.cos(uhel), s = Math.sin(uhel);
    return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
  }
  function boxVejde(K, cx, cy, w, h, uhel, prekazky) {
    const r = rohyBoxu(cx, cy, w + 0.6, h + 0.6, uhel);
    if (!G.obdelnikUvnitr(K, r)) return false;
    if (prekazky) {
      const bb = q => [Math.min(...q.map(x => x[0])), Math.min(...q.map(x => x[1])), Math.max(...q.map(x => x[0])), Math.max(...q.map(x => x[1]))];
      const a = bb(r);
      for (const pr of prekazky) { const b = bb(pr); if (a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]) return false; }
    }
    return true;
  }
  /** Hlavní popisek: nejvolnější místo dílu (nejdál od hranice), výška se případně zmenší. */
  function umistiPopisek(K, text, h0, prekazky) {
    const bb = G.obalSady(K), W = bb[2] - bb[0], H = bb[3] - bb[1];
    for (const f of [1, 0.8, 0.62, 0.48, 0.36]) {
      const h = h0 * f;
      if (h < 1.5 && f < 1) break;
      const w = G.sirkaTextu(text, h);
      if (w > W || h > H) continue;
      const krok = Math.max(h / 3, Math.min(W, H) / 26, 0.4);
      let nej = null;
      for (let x = bb[0] + w / 2; x <= bb[2] - w / 2; x += krok) for (let y = bb[1] + h / 2; y <= bb[3] - h / 2; y += krok) {
        if (!G.vSade(K, x, y)) continue;
        const d = G.vzdHranice(K, x, y);
        if (d < Math.min(w, h) / 2 || (nej && d <= nej.d)) continue;
        if (!boxVejde(K, x, y, w, h, 0, prekazky)) continue;
        nej = { x, y, d };
      }
      if (nej) return { text, x: nej.x, y: nej.y, h, w, uhel: 0 };
    }
    return null;
  }
  /** Popisek protikusu u konce drážky (uvnitř materiálu za dnem drážky). */
  function popisekProtikusu(K, L, tDno, smer, text, h) {
    const vodorovne = Math.abs(L.d2[1]) > 0.7;   // svislá přímka v plátu → text vodorovně napříč
    let uhel = 0, delka;
    const w = G.sirkaTextu(text, h);
    if (vodorovne) delka = h;
    else { uhel = Math.atan2(L.d2[1], L.d2[0]); if (uhel > Math.PI / 2 + 1e-6) uhel -= Math.PI; else if (uhel <= -Math.PI / 2) uhel += Math.PI; delka = w; }
    const t = tDno - smer * (0.8 + delka / 2);
    const P = bodNa(L, t, 0);
    if (!boxVejde(K, P[0], P[1], w, h, uhel)) return null;
    return { text, x: P[0], y: P[1], h, w, uhel };
  }

  /* ---------- hlavní výpočet ---------- */
  /**
   * sit = připravený model {poz, idx, box} (SLF_MODELY.priprav), p = normalizovaný projekt.
   * volby.bezRozmisteni – jen pláty (rychlý náhled), volby.cas – měření.
   */
  function vypocet(sit, p, volby = {}) {
    const t0 = Date.now(), o = odvozene(p), H = [];
    const box = sit.box, velikost = Math.max(box[1][0] - box[0][0], box[1][1] - box[0][1], box[1][2] - box[0][2]);
    sit.velikost = velikost;
    const platy = planujPlaty(box, p, o);
    if (platy.length > 400) throw new Error(`Příliš mnoho plátů (${platy.length}) – zvětšete rozteč nebo tloušťku.`);
    let otevrenych = 0, malych = 0;
    for (const pl of platy) {
      const r = rezPlatu(sit, pl, p, o);
      pl.K = r.K; pl.surove = r.surove; pl.zSurove = pl.vzorky ? pl.vzorky[1] - pl.ram.O[2] : 0; otevrenych += r.otevrenych; malych += r.male;
      pl.polyDrazek = []; pl.drazky = []; pl.otvory = [];
    }
    const prazdne = platy.filter(pl => !pl.K.length);
    const aktivni = platy.filter(pl => pl.K.length);
    // průsečíky
    const pruseciky = [];
    for (const par of paryPrusecuku(aktivni, p)) {
      for (const z of spoctiPrusecik(par, o, p)) {
        pruseciky.push(z);
        const hor = z.plus === par.plus.id ? par.plus : par.minus, dol = hor === par.plus ? par.minus : par.plus;
        if (z.polyA) { hor.polyDrazek.push(z.polyA); hor.drazky.push({ protikus: dol.id, L: z.LA, ta: z.drA.ta, tb: z.drA.tb, smer: 1, dno: z.stav === 'ok' ? z.m : null, stav: z.stav, h: z.h }); }
        if (z.polyB) { dol.polyDrazek.push(z.polyB); dol.drazky.push({ protikus: hor.id, L: z.LB, ta: z.drB.ta, tb: z.drB.tb, smer: -1, dno: z.m, stav: z.stav, h: z.h }); }
      }
    }
    // otvory: tyče žeber, kolíky vrstev
    const tyce = [], koliky = [];
    if (p.druh === 'pater' && p.pater.spoj === 'tyce') {
      const A = aktivni.filter(x => x.sada === 'A'), r = (p.pater.tyc + Math.max(0, p.mat.vule)) / 2, stena = Math.max(2, 1.5 * o.t);
      const body = vyberBody(A.map(x => x.K), r + stena, p.pater.pocet, [box[0][1], box[0][2], box[1][1], box[1][2]]);
      body.forEach((b, i) => {
        const pl = b.sez.map(k => A[k]);
        pl.forEach(x => x.otvory.push({ x: b.x, y: b.y, r, typ: 'tyc', id: 'T' + (i + 1) }));
        const xs = pl.map(x => x.poloha);
        tyce.push({ id: 'T' + (i + 1), u: b.x, v: b.y, d: p.pater.tyc, platu: pl.length, od: Math.min(...xs), do: Math.max(...xs), delka: Math.max(...xs) - Math.min(...xs) + o.t + 2 * Math.max(5, p.pater.tyc) });
      });
      if (body.length < p.pater.pocet) H.push({ uroven: 'varovani', text: `Našlo se jen ${body.length} z ${p.pater.pocet} míst pro tyč Ø ${fmt(p.pater.tyc)} mm – model je na tyč příliš tenký. Zmenšete průměr tyče nebo zvětšete model.`, pole: 'pater.tyc' });
    }
    if (p.druh === 'vrstvy' && p.vrstvy.koliky > 0) {
      const r = (p.vrstvy.kolik + Math.max(0, p.mat.vule)) / 2, stena = Math.max(2, p.vrstvy.kolik * 0.6);
      const body = vyberBody(aktivni.map(x => x.K), r + stena, p.vrstvy.koliky, [box[0][0], box[0][1], box[1][0], box[1][1]]);
      body.forEach((b, i) => {
        // souvislé běhy vrstev (aspoň 2) – jeden kolík na běh
        const idx = b.sez.slice().sort((a, c) => a - c), behy = [];
        for (const k of idx) { const posl = behy[behy.length - 1]; if (posl && k === posl[posl.length - 1] + 1) posl.push(k); else behy.push([k]); }
        for (const beh of behy) {
          if (beh.length < 2) continue;
          beh.forEach(k => aktivni[k].otvory.push({ x: b.x, y: b.y, r, typ: 'kolik', id: 'K' + (i + 1) }));
          koliky.push({ id: 'K' + (i + 1) + (behy.filter(x => x.length >= 2).length > 1 ? '-' + (koliky.filter(x => x.misto === i).length + 1) : ''), misto: i, u: b.x, v: b.y, d: p.vrstvy.kolik, od: aktivni[beh[0]].id, do: aktivni[beh[beh.length - 1]].id, vrstev: beh.length, delka: Math.max(1, beh.length * o.t - 1) });
        }
      });
      if (body.length < p.vrstvy.koliky) H.push({ uroven: 'varovani', text: `Kolíků Ø ${fmt(p.vrstvy.kolik)} mm se vešlo jen ${body.length} z ${p.vrstvy.koliky}.`, pole: 'vrstvy.koliky' });
    }
    // díly plátů: tvar minus drážky a otvory, ostrůvky
    const dily = [], ostrovy = [];
    const minPl = Math.max(0.5, o.t * o.t * 0.5);
    for (const pl of aktivni) {
      const odecist = pl.polyDrazek.concat(pl.otvory.map(x => G.kruh(x.x, x.y, x.r / Math.cos(Math.PI / 40), 40)));
      let kusy = odecist.length ? G.rozdil(pl.K, odecist) : pl.K;
      kusy = kusy.filter(k => G.plochaKomp(k) >= minPl);
      // rozpad drážkami: kus v původní komponentě, kterých je víc
      const puvodni = pl.K.map(k => ({ k, kusy: [] }));
      for (const kus of kusy) {
        const q = vnitrniBod(kus), cil = puvodni.find(x => G.vSade([x.k], q[0], q[1])) || puvodni[0];
        cil.kusy.push(kus);
      }
      let mustky = 0, nepovedlo = 0;
      const vysledne = [];
      for (const x of puvodni) {
        if (x.kusy.length <= 1) { vysledne.push(...x.kusy); continue; }
        if (p.drazky.ostruvky === 'mustek') {
          const r = spojMustky(x.kusy, odecist, p.drazky.mustek, minPl);
          mustky += r.mustku; nepovedlo += r.kusy.length - 1;
          vysledne.push(...r.kusy);
          if (r.kusy.length > 1) ostrovy.push({ plat: pl.id, kusu: r.kusy.length, mustek: true });
          else ostrovy.push({ plat: pl.id, kusu: x.kusy.length, spojeno: true });
        } else {
          ostrovy.push({ plat: pl.id, kusu: x.kusy.length });
          vysledne.push(...x.kusy);
        }
      }
      pl.mustku = mustky;
      pl.kusy = vysledne.sort((a, b) => G.plochaKomp(b) - G.plochaKomp(a));
      const vice = pl.kusy.length > 1;
      pl.kusy.forEach((kus, i) => {
        const id = pl.id + (vice ? '-' + (i + 1) : '');
        // drážky, které daný kus opravdu má (bod uprostřed dna drážky v blízkosti kusu)
        const drz = pl.drazky.filter(d => {
          const q = bodNa(d.L, d.smer > 0 ? d.ta - 0.5 : d.tb + 0.5, 0);
          return G.vSade([kus], q[0], q[1]) || G.vzdHranice([kus], q[0], q[1]) < o.w;
        });
        dily.push({ id, plat: pl.id, sada: pl.sada, kus: [kus], drazky: drz, otvory: pl.otvory.filter(x => G.vzdHranice([kus], x.x, x.y) < x.r + 0.5) });
      });
    }
    // kerf, popisky, rysky
    const pismo = p.plan.pismo, popisky = p.plan.popisky === 'gravir';
    const podleId = new Map(aktivni.map(x => [x.id, x]));
    for (const d of dily) {
      d.rez = G.ofset(d.kus, o.kerf / 2);
      d.plocha = G.plochaSady(d.kus);
      d.obvod = G.smyckySady(d.rez).reduce((s, sm) => s + G.obvodSm(sm), 0);
      d.gravir = []; d.texty = [];
      if (popisky) {
        const prek = [];
        if (p.drazky.partneri) for (const dr of d.drazky) {
          if (dr.stav !== 'ok') continue;
          const tx = popisekProtikusu(d.kus, dr.L, dr.dno, dr.smer, dr.protikus, Math.max(1.8, pismo * 0.5));
          if (tx) { d.texty.push(tx); prek.push(rohyBoxu(tx.x, tx.y, tx.w + 1, tx.h + 1, tx.uhel)); }
        }
        const pl = podleId.get(d.plat);
        const hl = umistiPopisek(d.kus, d.id + (pl.svisly ? ' ↑' : ''), pismo, prek) || umistiPopisek(d.kus, d.id, pismo, prek);
        if (hl) { hl.hlavni = true; d.texty.push(hl); }
        else d.bezPopisku = true;
        for (const tx of d.texty) d.gravir.push(...G.textCary(tx.text, tx.x, tx.y, tx.h, tx.uhel));
      }
      if (p.druh === 'vrstvy' && p.vrstvy.rysky) {
        const pl = podleId.get(d.plat), dalsi = aktivni[aktivni.indexOf(pl) + 1];
        if (dalsi) {
          // obrys následující vrstvy (jen uvnitř dílu, 0,4 mm od hrany) jako ryska pro přiložení
          const uvnitr = G.ofset(d.kus, -0.4);
          d.gravir.push(...G.orizniCary(G.smyckySady(dalsi.K).map(sm => sm.concat([sm[0]])), uvnitr).filter(c => G.delkaCar([c]) > 1));
        }
      }
      d.delkaGravir = G.delkaCar(d.gravir);
    }
    const vysl = {
      p, o, box, velikost, platy, pruseciky, dily, tyce, koliky, ostrovy, otevrenych, malych,
      prazdne: prazdne.map(x => x.id), hlaseni: H,
    };
    if (!volby.bezRozmisteni) {
      const arch = rozmerArchu(p);
      vysl.arch = arch;
      vysl.rozmisteni = R.rozmisti(dily.map(d => ({ id: d.id, smycky: G.smyckySady(d.rez).map(sm => sm.map(q => [q[0], -q[1]])) })), {
        w: arch.w, h: arch.h, okraj: p.plan.okraj, mezera: Math.max(p.plan.mezera, o.kerf), otaceni: p.plan.otaceni,
      });
    }
    vysl.stat = statistika(vysl);
    vysl.hlaseni = H.concat(kontroly(vysl));
    vysl.navod = navod(vysl);
    vysl.ms = Date.now() - t0;
    return vysl;
  }

  /** Bod uvnitř komponenty (střed nejdelšího vodorovného úseku v půlce výšky). */
  function vnitrniBod(k) {
    const bb = G.obalSady([k]);
    for (const f of [0.5, 0.37, 0.63, 0.25, 0.75, 0.13, 0.87]) {
      const y = bb[1] + (bb[3] - bb[1]) * f, iv = G.intervaly([k], [bb[0] - 1, y], [1, 0]);
      if (iv.length) { const n = iv.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a)); return [bb[0] - 1 + (n[0] + n[1]) / 2, y]; }
    }
    return k.v[0];
  }
  /** Spojí kusy můstky (obdélník šířky b mezi nejbližšími vrcholy); drážky zůstanou volné. */
  function spojMustky(kusy, odecist, b, minPl) {
    let K = kusy.slice(), mustku = 0;
    for (let pokus = 0; pokus < 12 && K.length > 1; pokus++) {
      K.sort((x, y) => G.plochaKomp(y) - G.plochaKomp(x));
      const hl = K[0], kand = [];
      for (let j = 1; j < K.length; j++) {
        for (const a of G.smyckySady([hl])) for (const q of G.smyckySady([K[j]])) {
          for (let ia = 0; ia < a.length; ia += Math.max(1, a.length >> 6)) for (let iq = 0; iq < q.length; iq += Math.max(1, q.length >> 6)) {
            kand.push({ d: Math.hypot(a[ia][0] - q[iq][0], a[ia][1] - q[iq][1]), A: a[ia], B: q[iq] });
          }
        }
      }
      kand.sort((x, y) => x.d - y.d);
      let povedlo = false;
      for (const k of kand.slice(0, 40).filter((_, i) => i % 4 === 0)) {
        const dx = k.B[0] - k.A[0], dy = k.B[1] - k.A[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy * b / 2, ny = ux * b / 2;
        const A = [k.A[0] - ux * b, k.A[1] - uy * b], B = [k.B[0] + ux * b, k.B[1] + uy * b];
        const most = [[A[0] + nx, A[1] + ny], [B[0] + nx, B[1] + ny], [B[0] - nx, B[1] - ny], [A[0] - nx, A[1] - ny]];
        let nove = G.sjednot(K, [most]);
        if (odecist.length) nove = G.rozdil(nove, odecist);
        nove = nove.filter(x => G.plochaKomp(x) >= minPl);
        if (nove.length < K.length) { K = nove; mustku++; povedlo = true; break; }
      }
      if (!povedlo) break;
    }
    return { kusy: K, mustku };
  }

  function rozmerArchu(p) {
    const f = FORMATY[p.plan.format];
    return p.plan.format === 'vlastni' ? { w: p.plan.w, h: p.plan.h, nazev: `${fmt(p.plan.w, 0)} × ${fmt(p.plan.h, 0)}` } : { w: f.w, h: f.h, nazev: f.nazev };
  }

  /* ---------- výsledky ---------- */
  function statistika(v) {
    const { p, o, dily } = v;
    const plocha = dily.reduce((s, d) => s + d.plocha, 0);
    const rez = dily.reduce((s, d) => s + d.obvod, 0), gravir = dily.reduce((s, d) => s + d.delkaGravir, 0);
    const smycek = dily.reduce((s, d) => s + G.smyckySady(d.rez).length, 0);
    const R0 = v.rozmisteni;
    const desek = R0 ? R0.desky.length : 0, plochaDesek = R0 ? desek * v.arch.w * v.arch.h : 0;
    const hmotnost = p.mat.gramaz > 0 ? plocha / 1e6 * p.mat.gramaz : plocha * o.t / 1e9 * p.mat.hustota * 1000;
    // přejezdy hlavy: hladový průchod středy smyček na každé desce
    let prejezd = 0;
    if (R0) for (const d of R0.desky) {
      const body = d.dily.map(u => u.stred);
      let akt = [0, 0];
      const zbyva = body.slice();
      while (zbyva.length) {
        let k = 0, m = Infinity;
        zbyva.forEach((b, i) => { const x = Math.hypot(b[0] - akt[0], b[1] - akt[1]); if (x < m) { m = x; k = i; } });
        prejezd += m; akt = zbyva.splice(k, 1)[0];
      }
    }
    const casS = rez / p.laser.rychlost + gravir / p.laser.gravir + smycek * p.laser.propal + prejezd / 200;
    const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const pl of v.platy) if (pl.K && pl.K.length) for (const sm of G.smyckySady(pl.K)) for (const q of sm) for (const n of pl.slab) {
      const P = G.do3d(pl.ram, q[0], q[1], n);
      for (let i = 0; i < 3; i++) { bb[i] = Math.min(bb[i], P[i]); bb[i + 3] = Math.max(bb[i + 3], P[i]); }
    }
    const sady = {};
    for (const pl of v.platy) if (pl.K && pl.K.length) sady[pl.sada] = (sady[pl.sada] || 0) + 1;
    return {
      platu: v.platy.filter(x => x.K && x.K.length).length, dilu: dily.length, sady,
      drazek: dily.reduce((s, d) => s + d.drazky.length, 0), pruseciku: v.pruseciky.filter(x => x.stav === 'ok').length,
      plocha, plochaDesek, vyuziti: plochaDesek ? plocha / plochaDesek : 0, desek,
      hmotnost, rez, gravir, smycek, prejezd, casS, rozmery: [bb[3] - bb[0], bb[4] - bb[1], bb[5] - bb[2]],
    };
  }

  function kontroly(v) {
    const { p, o, pruseciky, dily } = v, H = [];
    const s = v.stat;
    if (!s.platu) { H.push({ uroven: 'chyba', text: 'Žádný plát neprotíná model – zkontrolujte počet plátů, odsazení od okraje a velikost modelu.', pole: p.druh === 'radial' ? 'radial.okraj' : p.druh === 'pater' ? 'pater.okraj' : 'mrizka.okraj' }); return H; }
    if (o.wk <= 0.05) H.push({ uroven: 'chyba', text: `Kreslená šířka drážky ${fmt(o.wk, 2)} mm je po odečtení šířky řezu prakticky nulová – zvětšete vůli nebo zmenšete kerf.`, pole: 'mat.kerf' });
    if (p.mat.vule < -0.25 * o.t) H.push({ uroven: 'varovani', text: `Vůle ${fmt(p.mat.vule, 2)} mm je hodně záporná – drážka bude o ${fmt(-p.mat.vule, 2)} mm užší než materiál; to snese jen stlačitelná lepenka.`, pole: 'mat.vule' });
    if (v.otevrenych) H.push({ uroven: 'varovani', text: `Model není uzavřený (${v.otevrenych}× neuzavřený obrys v řezu) – obrysy se uzavřely úsečkou, kde to šlo. Opravte síť (např. v Modeláři).`, pole: 'model.zdroj' });
    if (v.prazdne.length) H.push({ uroven: 'info', text: `Pláty mimo model (vynechány): ${v.prazdne.join(', ')}.`, pole: null });
    if (v.malych) H.push({ uroven: 'info', text: `Vynecháno ${v.malych} drobných kousků řezu (menších než ${fmt(Math.max(0.5, o.t * o.t * 0.5), 1)} mm²).`, pole: null });
    // rozteč proti šířce drážky
    const roz = (pole, hodn) => { if (hodn - o.w < p.drazky.minMat) H.push({ uroven: 'varovani', text: `Mezi sousedními drážkami zbude jen ${fmt(hodn - o.w, 1)} mm materiálu (rozteč ${fmt(hodn, 1)} mm) – méně než ${fmt(p.drazky.minMat, 1)} mm.`, pole }); };
    const rozt = sada => { const x = v.platy.filter(q => q.sada === sada).map(q => q.poloha).sort((a, b) => a - b); let m = Infinity; for (let i = 1; i < x.length; i++) m = Math.min(m, x[i] - x[i - 1]); return m; };
    if (p.druh === 'mrizka') { roz(p.mrizka.rezim === 'pocet' ? 'mrizka.nA' : 'mrizka.roztecA', rozt('A')); roz(p.mrizka.rezim === 'pocet' ? 'mrizka.nB' : 'mrizka.roztecB', rozt('B')); }
    if (p.druh === 'pater' && p.pater.spoj === 'pater' && p.pater.pocet === 2 && p.pater.odstup - o.w < p.drazky.minMat) H.push({ uroven: 'varovani', text: `Páteře jsou u sebe jen ${fmt(p.pater.odstup, 1)} mm – mezi drážkami žebra zbude ${fmt(p.pater.odstup - o.w, 1)} mm.`, pole: 'pater.odstup' });
    if (p.druh === 'radial') {
      const m = p.radial, dth = Math.PI * 2 / m.n, rMin = (o.t / 2) / Math.sin(dth / 2) + 0.2;
      const rIn = m.spoj === 'sloupek' ? m.tyc / 2 : m.otvor;
      if (rIn < rMin) H.push({ uroven: 'chyba', text: `Pláty se u osy překrývají: při ${m.n} plátech tloušťky ${fmt(o.t, 2)} mm musí začínat aspoň ${fmt(rMin, 1)} mm od osy (teď ${fmt(rIn, 1)} mm).`, pole: m.spoj === 'sloupek' ? 'radial.tyc' : 'radial.otvor', oprava: { text: `nastavit ${fmt(Math.ceil(rMin), 0)} mm`, pole: m.spoj === 'sloupek' ? 'radial.tyc' : 'radial.otvor', hodnota: m.spoj === 'sloupek' ? 2 * Math.ceil(rMin) : Math.ceil(rMin) } });
      if (m.spoj === 'sloupek' && m.naboj <= m.tyc / 2 + p.drazky.minMat * 2) H.push({ uroven: 'chyba', text: `Náboj o poloměru ${fmt(m.naboj)} mm je na tyč Ø ${fmt(m.tyc)} mm malý.`, pole: 'radial.naboj' });
      const ms = pruseciky.filter(x => x.stav === 'ok').map(x => x.m);
      if (ms.length) {
        const rm = Math.min(...ms), mezera = 2 * Math.PI * rm / m.n - o.w;
        if (mezera < p.drazky.minMat) H.push({ uroven: 'varovani', text: `Mezi drážkami ${m.spoj === 'sloupek' ? 'náboje' : 'prstence'} zbude u dna jen ${fmt(Math.max(0, mezera), 1)} mm materiálu (poloměr ${fmt(rm, 1)} mm) – zvětšete ${m.spoj === 'sloupek' ? 'náboj' : 'otvor'} nebo snižte počet plátů.`, pole: m.spoj === 'sloupek' ? 'radial.naboj' : 'radial.otvor' });
      }
    }
    // průsečíky
    const kratke = pruseciky.filter(x => x.kratky);
    if (kratke.length) {
      const sez = kratke.slice(0, 8).map(x => `${x.plus}×${x.minus} (${fmt(x.h, 1)} mm)`).join(', ') + (kratke.length > 8 ? ' …' : '');
      if (p.drazky.kratke === 'vynechat') H.push({ uroven: 'varovani', text: `${kratke.length}× krátký průsečík bez drážek – pláty se tam překrývají, je potřeba je zbrousit nebo přistřihnout: ${sez}.`, pole: 'drazky.kratke' });
      else H.push({ uroven: 'info', text: `${kratke.length}× krátký průsečík (pod ${fmt(p.drazky.minPrus, 1)} mm) – plát se sadou „shora“ je tam prořezaný celý: ${sez}.`, pole: 'drazky.minPrus' });
    }
    const obr = pruseciky.filter(x => x.stav === 'ok' && x.obraceno);
    if (obr.length) H.push({ uroven: 'info', text: `${obr.length}× obrácený spoj (díl jinak spodní sady má drážku shora, protože by otevřená drážka prořízla jiný spoj): ${obr.slice(0, 8).map(x => `${x.plus}×${x.minus}`).join(', ')}${obr.length > 8 ? ' …' : ''}. Tyto díly nasaďte až nakonec, shora.`, pole: null });
    const spolk = pruseciky.filter(x => x.stav === 'ok' && x.spolkne);
    if (spolk.length) H.push({ uroven: 'varovani', text: `${spolk.length}× drážka prochází přes jiný spoj na téže přímce (tvar s „patry“) – tam pláty nedrží: ${spolk.slice(0, 6).map(x => `${x.plus}×${x.minus}`).join(', ')}. Pomůže jiné natočení modelu nebo posun plátů.`, pole: 'model.rotZ' });
    const tenke = [];
    for (const x of pruseciky) if (x.stav === 'ok') {
      if (x.bokA < p.drazky.minMat) tenke.push(`${x.plus} u ${x.minus}: ${fmt(Math.max(0, x.bokA), 1)} mm`);
      if (x.bokB < p.drazky.minMat) tenke.push(`${x.minus} u ${x.plus}: ${fmt(Math.max(0, x.bokB), 1)} mm`);
    }
    if (tenke.length) H.push({ uroven: 'varovani', text: `${tenke.length}× úzký proužek materiálu vedle drážky (pod ${fmt(p.drazky.minMat, 1)} mm, snadno se ulomí): ${tenke.slice(0, 6).join('; ')}${tenke.length > 6 ? ' …' : ''}. Posuňte pláty (odsazení / rozteč).`, pole: p.druh === 'radial' ? 'radial.okraj' : p.druh === 'pater' ? 'pater.okraj' : 'mrizka.okraj' });
    // ostrůvky
    const rozpad = v.ostrovy.filter(x => !x.spojeno);
    if (rozpad.length) {
      const sez = rozpad.map(x => `${x.plat} (${x.kusu} kusy)`).join(', ');
      H.push({ uroven: 'varovani', text: p.drazky.ostruvky === 'mustek' ? `Drážky rozdělí plát na víc kusů a můstek se nepodařil: ${sez} – kusy jsou v plánu zvlášť.` : `Drážky rozdělí plát na víc kusů: ${sez} – kusy jsou v plánu jako samostatné díly (číslo -1, -2…).`, pole: 'drazky.ostruvky', oprava: p.drazky.ostruvky === 'mustek' ? null : { text: 'spojit můstkem', pole: 'drazky.ostruvky', hodnota: 'mustek' } });
    }
    const spojene = v.ostrovy.filter(x => x.spojeno);
    if (spojene.length) H.push({ uroven: 'info', text: `Ostrůvky spojené můstkem (materiál navíc mimo model): ${spojene.map(x => x.plat).join(', ')}.`, pole: 'drazky.mustek' });
    // volné díly bez spoje
    if (p.druh !== 'vrstvy') {
      const volne = dily.filter(d => !d.drazky.length && !d.otvory.length);
      if (volne.length) H.push({ uroven: 'varovani', text: `${volne.length} díl(ů) bez jediné drážky – v sestavě nebude držet (jen lepidlem): ${volne.slice(0, 10).map(d => d.id).join(', ')}${volne.length > 10 ? ' …' : ''}.`, pole: null });
    }
    const bezPop = dily.filter(d => d.bezPopisku);
    if (bezPop.length && p.plan.popisky === 'gravir') H.push({ uroven: 'info', text: `${bezPop.length} díl(ů) je na popisek příliš malých: ${bezPop.slice(0, 10).map(d => d.id).join(', ')}.`, pole: 'plan.pismo' });
    // rozmístění
    const R0 = v.rozmisteni;
    if (R0 && R0.nezarazeno.length) H.push({ uroven: 'chyba', text: `Na desku ${v.arch.nazev} se nevejde ${R0.nezarazeno.length} díl(ů): ${R0.nezarazeno.slice(0, 8).join(', ')} – zvolte větší desku nebo menší model.`, pole: 'plan.format' });
    if (R0 && R0.desky.length > 12) H.push({ uroven: 'info', text: `Řezný plán má ${R0.desky.length} desek.`, pole: 'plan.format' });
    if (p.druh === 'vrstvy') {
      const vys = v.platy.length * o.t, Hm = v.box[1][2] - v.box[0][2];
      if (Math.abs(vys - Hm) > 0.05) H.push({ uroven: 'info', text: `Výška sestavy ${fmt(vys, 1)} mm (${v.platy.length} vrstev × ${fmt(o.t, 2)} mm) proti modelu ${fmt(Hm, 1)} mm.`, pole: 'model.velikost' });
      if (v.platy.length > 150) H.push({ uroven: 'varovani', text: `${v.platy.length} vrstev je hodně práce – zvolte silnější materiál.`, pole: 'mat.tl' });
    }
    if (o.rucne && o.t > 3.5) H.push({ uroven: 'info', text: 'Ruční řezání materiálu nad 3 mm: drážky vyřezávejte lupenkovou pilkou a dočistěte pilníkem.', pole: 'mat.rezani' });
    return H;
  }

  /* ---------- návod ---------- */
  function navod(v) {
    const { p, o } = v, k = [];
    const ids = s => v.platy.filter(x => x.sada === s && x.K && x.K.length).map(x => x.id);
    const odStredu = a => { const s = a.slice(), out = []; let i = Math.floor((s.length - 1) / 2), j = i + 1; while (i >= 0 || j < s.length) { if (i >= 0) out.push(s[i--]); if (j < s.length) out.push(s[j++]); } return out; };
    const prip = [];
    prip.push(o.rucne ? 'Vytiskněte PDF v měřítku 100 % (kontrolní čtverec 10 mm), nalepte list na materiál a řežte nožem podle pravítka; drážky prořízněte dvěma řezy a vylomte.' : p.mat.rezani === 'plotr' ? 'Pošlete SVG do plotru: vrstva „rez“ řezat, „gravir“ kreslit perem nebo rýhovat.' : 'Pošlete SVG nebo DXF do laseru: vrstva „rez“ řezat, „gravir“ jen gravírovat (nízký výkon). Nejdřív vyřežte zkušební drážku a ověřte lícování.');
    prip.push(`Šířka drážky ${fmt(o.w, 2)} mm (materiál ${fmt(o.t, 2)} + vůle ${fmt(p.mat.vule, 2)} mm)${o.kerf ? `, v souboru ${fmt(o.wk, 2)} mm kvůli šířce řezu ${fmt(o.kerf, 2)} mm` : ''}. Změřte materiál posuvkou – skutečná tloušťka se liší od jmenovité.`);
    k.push({ nadpis: 'Příprava', kroky: prip });
    if (p.druh === 'mrizka' || (p.druh === 'pater' && p.pater.spoj === 'pater')) {
      const A = ids('A'), B = ids(p.druh === 'mrizka' ? 'B' : 'S'), sb = p.druh === 'mrizka' ? 'B' : 'S';
      k.push({ nadpis: 'Sestavení', kroky: [
        `Pláty ${p.druh === 'mrizka' ? 'sady A' : '(žebra) A'} mají drážky nahoru, ${p.druh === 'mrizka' ? 'sada B' : 'páteř S'} dolů. Šipka ↑ v popisku míří vzhůru, číslo u drážky říká, který plát do ní patří.`,
        `Postavte ${p.druh === 'mrizka' ? 'pláty A' : 'žebra'} na stůl v pořadí ${A[0]} … ${A[A.length - 1]} (drážkami nahoru), přibližně v roztečích podle modelu.`,
        `Nasazujte shora ${sb === 'B' ? 'pláty B' : 'páteř'} od středu k okrajům: ${odStredu(B).join(', ')}. Každý plát zasuňte do drážek všech ${p.druh === 'mrizka' ? 'plátů A' : 'žeber'} najednou, rovnoměrně, bez páčení.`,
        'Jde-li to ztuha, drážku rozšiřte brusným papírem omotaným kolem pravítka – nepoužívejte sílu, pláty praskají u dna drážky.',
        p.mat.druh === 'papir300' ? 'Papírový sliceform s rovnoběžnými sadami jde po sestavení složit naplocho a zase rozevřít (pláty se v drážkách natáčejí).' : 'Lepidlo obvykle není potřeba; pro trvalou sestavu kápněte do průsečíků řídké lepidlo na dřevo.',
      ] });
    } else if (p.druh === 'pater') {
      const A = ids('A');
      k.push({ nadpis: 'Sestavení', kroky: [
        `Prostrčte tyče (${v.tyce.map(t => `${t.id} Ø ${fmt(t.d, 1)} × ${fmt(t.delka, 0)} mm`).join(', ') || '—'}) otvory žeber ${A[0]} … ${A[A.length - 1]} v tomto pořadí.`,
        `Mezi žebra nasuňte rozpěrky (trubička nebo kroužky) délky podle kusovníku, nebo žebra na tyči zajistěte kapkou lepidla.`,
        'Konce tyčí zajistěte (podložka a kapka lepidla, matice na závitové tyči).',
      ] });
    } else if (p.druh === 'radial') {
      const R0 = ids('R'), P = ids(p.radial.spoj === 'sloupek' ? 'N' : 'P'), sl = p.radial.spoj === 'sloupek';
      const par = []; const n = R0.length;
      for (let i = 0; i < Math.ceil(n / 2); i++) { par.push(R0[i]); if (i + Math.floor(n / 2) < n && n % 2 === 0) par.push(R0[i + n / 2]); }
      const poradi = n % 2 === 0 ? par.filter((x, i, a) => a.indexOf(x) === i) : R0;
      k.push({ nadpis: 'Sestavení', kroky: [
        sl ? `Navlékněte náboje ${P.join(', ')} na tyč Ø ${fmt(p.radial.tyc, 1)} mm do výšek podle modelu (zajistěte lepidlem nebo kroužkem); drážky nábojů míří ven.` : `Prstence ${P.join(', ')} (zdola nahoru) podepřete ve výšce podle modelu (provizorní stojánek, krabička); drážky prstenců jsou na vnějším okraji.`,
        `Radiální pláty mají drážky na vnitřní hraně (u osy). Zasouvejte je zvenku směrem k ose, protilehlé dvojice po sobě: ${poradi.join(', ')}.`,
        'Po zasunutí dvou protilehlých plátů je sestava stabilní – zbylé pláty už jdou snadno.',
      ] });
    } else {
      const V = ids('V');
      k.push({ nadpis: 'Sestavení', kroky: [
        `Vrstvy ${V[0]} … ${V[V.length - 1]} lepte zdola nahoru; ${p.vrstvy.rysky ? 'na každé vrstvě je vyrytý obrys následující vrstvy – přiložte ji přesně na rysku.' : 'zarovnejte je podle modelu.'}`,
        v.koliky.length ? `Kolíky ${v.koliky.map(x => `${x.id} Ø ${fmt(x.d, 1)} × ${fmt(x.delka, 0)} mm (${x.od}–${x.do})`).join(', ')} zasuňte do otvorů – drží vrstvy v zákrytu při lepení.` : 'Bez kolíků: první dvě vrstvy srovnejte podle rysky a nechte zaschnout, pak pokračujte.',
        'Lepidlo na dřevo (D2/D3) nanášejte tence, vrstvy zatěžte; přetoky hned setřete. Hotový blok lze obrousit do hladka (profil „obálka“ nechá materiál na broušení).',
      ] });
    }
    return k;
  }

  /** Kusovník: díly + tyče/kolíky + rozpěrky. */
  function kusovnik(v) {
    const radky = v.dily.map(d => {
      const bb = G.obalSady(d.kus);
      const misto = v.rozmisteni ? v.rozmisteni.kde[d.id] : null;
      return { id: d.id, sada: d.sada, w: bb[2] - bb[0], h: bb[3] - bb[1], plocha: d.plocha, drazek: d.drazky.length, deska: misto ? misto.deska + 1 : null };
    });
    const navic = [];
    for (const t of v.tyce) navic.push({ nazev: `Tyč ${t.id} Ø ${fmt(t.d, 1)} mm`, ks: 1, rozmer: `${fmt(t.delka, 0)} mm` });
    if (v.tyce.length && v.p.druh === 'pater') {
      const A = v.platy.filter(x => x.sada === 'A').map(x => x.poloha).sort((a, b) => a - b);
      if (A.length > 1) { const roz = A[1] - A[0]; navic.push({ nazev: `Rozpěrka (trubička) na tyč Ø ${fmt(v.p.pater.tyc, 1)}`, ks: (A.length - 1) * v.tyce.length, rozmer: `${fmt(roz - v.o.t, 1)} mm` }); }
    }
    for (const k of v.koliky) navic.push({ nazev: `Kolík ${k.id} Ø ${fmt(k.d, 1)} mm (${k.od}–${k.do})`, ks: 1, rozmer: `${fmt(k.delka, 0)} mm` });
    if (v.p.druh === 'radial' && v.p.radial.spoj === 'sloupek') navic.push({ nazev: `Středový sloupek (tyč) Ø ${fmt(v.p.radial.tyc, 1)} mm`, ks: 1, rozmer: `${fmt(v.box[1][2] - v.box[0][2] + 20, 0)} mm` });
    return { radky, navic };
  }

  /* ---------- projekt ---------- */
  const ulozProjekt = (p, model) => JSON.stringify({ typ: 'sliceform', verze: 1, projekt: p, model: model || undefined }, null, 1);
  function nactiProjekt(text) {
    let j;
    try { j = JSON.parse(text); } catch (e) { throw new Error('Soubor není platný JSON.'); }
    if (!j || typeof j !== 'object') throw new Error('Soubor není projekt Sliceform.');
    if (j.projekt === undefined) return Object.assign(normalizuj(j), { model: null });
    if (j.typ !== 'sliceform') throw new Error(`Soubor není projekt Sliceform${j.typ ? ` (je to „${j.typ}“)` : ''}.`);
    return Object.assign(normalizuj(j.projekt), { model: j.model || null });
  }

  return {
    MATERIALY, DATUM_MATERIALU, FORMATY, DRUHY, ZDROJE, VYCHOZI, MEZE, VYCTY, PREDVOLBY,
    normalizuj, predvolba, materialZmeny, popis, odvozene, fmt,
    polohy, planujPlaty, vypocet, kusovnik, rozmerArchu, primka2d, bodNa, ulozProjekt, nactiProjekt,
  };
});
