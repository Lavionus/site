/* Kombinační zámky – jádro generátoru (bez DOM a bez three.js, běží v node). Mechanické kotoučové zámky k 3D tisku.
   Společný mechanismus všech druhů: kotouče (kroužky se symboly) se otáčejí na drážkované ose (stator kryptexu, rameno třmenu,
   závora krabičky). Každý kotouč má nahoře VNITŘNÍ LEMEC se ZÁŘEZEM a pod ním volný KANÁL; na pohyblivém dílu (pouzdro kryptexu,
   třmen, závora) je pro každý kotouč VÝSTUPEK, který v zamčené poloze sedí v kanálu pod lemcem. Pohyblivý díl se vysune (+z) jen tehdy,
   když jsou zářezy všech kotoučů nad výstupky = správná kombinace. Kryptex: výstupky projdou všemi lemci nad sebou i límcem (pouzdro ven),
   visací zámek a krabička: každý výstupek projde jen svým lemcem (zdvih pár mm), třmen se pak otočí / závora vyjede z protikusu.
   Aretace (cvakání): v lemci je obloukové PERO s hrbolkem, který zapadá do P podélných V drážek osy → počet poloh = počet drážek.
   Kombinace je buď pevná (zářez natištěný u zvoleného symbolu), nebo přestavitelná: kotouč = vnější kroužek se symboly + vnitřní kroužek
   se zářezem, spojené P zuby (zubová spojka) – vnitřní kroužek se nasadí pootočený o kombinaci.

   Souřadnice sestavy: osa mechanismu = osa z, z = 0 dole, čtecí poloha (a výstupky) na úhlu φ0 = −90° (vpředu, −y).
   Kotouč k v poloze s_k je natočený o ψ_k = s_k·Δ (Δ = 360°/P); symbol i leží v místním úhlu −i·Δ, zářez kotouče v místním úhlu −c_k·Δ.
   Díly v modelu: poz = TISKOVÁ poloha (z ≥ 0, na podložce), sestava[].poz = poloha v sestavě (kotouče v poloze 0, pohyblivý díl zamčený).
   Hračka a hlavolam – NE bezpečnostní zámek. Rozměry šroubů a lepidel: typické, ověřit (stav 12/2026). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const SYM = uzel ? require('./symboly.js') : window.KZ_SYMBOLY;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;      // kontrola sítě
  const fmt = G.fmt;
  const TAU = 2 * Math.PI, RAD = Math.PI / 180;
  const AKTUALIZACE = '12/2026';
  const FI0 = -90;                       // čtecí poloha a výstupky (°)
  const K50 = Math.tan(50 * RAD);        // sklon spodní / horní plochy výstupku (tisk bez podpor)
  const kopie = G.kopie;
  const omez = (x, a, b) => Math.min(b, Math.max(a, x));

  const MATERIALY = {
    PLA: { nazev: 'PLA', hustota: 1.24 },
    PETG: { nazev: 'PETG', hustota: 1.27 },
    ABS: { nazev: 'ABS / ASA', hustota: 1.05 },
  };
  const NAZVY = {
    druh: { kryptex: 'kryptex', visaci: 'visací zámek', krabicka: 'zámek krabičky', detsky: 'dětský symbolový', kalibrace: 'kalibrační vzorek' },
    provedeni: { pevne: 'pevná kombinace (natištěná)', prestavitelne: 'přestavitelná (dvoudílný kotouč se zubovou spojkou)' },
    sada: Object.fromEntries(Object.entries(SYM.SADY).map(([k, v]) => [k, v.nazev])),
    symboly: { razene: 'ražené (V drážka)', vystouple: 'vystouplé (hřbet)' },
  };
  /** Barvy dílů – mimo barvy legendy převisů (žlutá = strop / most, červená = převis). */
  const BARVY = { kostra: '#5B7FA8', kotouc: '#2E9E8F', kotouc2: '#3F8FB8', vnitrni: '#7E62C9', pohyb: '#8C96A3', limec: '#4F86D9', zadni: '#6E86A3', protikus: '#5F9A6E', spravne: '#3BAA5C' };

  const VYCHOZI = {
    verze: 1, nazev: 'Kryptex – 5 písmen', druh: 'kryptex',
    kotouce: { pocet: 5, pozic: 26, sada: 'pismena', prumer: 46, vyska: 11, provedeni: 'pevne' },
    kombinace: { kod: [11, 14, 19, 20, 18], skryt: false },
    symboly: { typ: 'razene', hloubka: 0.6, vyska: 6.5 },
    mech: { vule: 0.3, vuleCepu: 0.4, cep: 2, aretace: 0.7 },
    kryptex: { podstavec: 8, vicko: 6 },
    visaci: { prumer: 8, vyska: 24 },
    krabicka: { prumer: 8, mezera: 1, usi: true },
    kalibrace: { stupnu: 4, krok: 0.1 },
    diry: 'kapka',
    tisk: { material: 'PLA', vrstva: 0.2, uhel: 45, kusu: 1, podlozka: 220 },
  };
  const MEZE = {
    'kotouce.pocet': [3, 6, 1], 'kotouce.pozic': [6, 26, 1], 'kotouce.prumer': [24, 90], 'kotouce.vyska': [6, 24],
    'symboly.hloubka': [0.3, 1.2], 'symboly.vyska': [3, 16],
    'mech.vule': [0.05, 0.8], 'mech.vuleCepu': [0.1, 0.8], 'mech.cep': [1.2, 4], 'mech.aretace': [0, 1.2],
    'kryptex.podstavec': [5, 80], 'kryptex.vicko': [3, 15],
    'visaci.prumer': [5, 12], 'visaci.vyska': [10, 60],
    'krabicka.prumer': [5, 12], 'krabicka.mezera': [0, 5],
    'kalibrace.stupnu': [3, 5, 1], 'kalibrace.krok': [0.03, 0.25],
    'tisk.vrstva': [0.05, 0.4], 'tisk.uhel': [20, 75], 'tisk.kusu': [1, 10, 1], 'tisk.podlozka': [100, 500],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), 'kotouce.sada': Object.keys(SYM.SADY), 'kotouce.provedeni': Object.keys(NAZVY.provedeni),
    'symboly.typ': Object.keys(NAZVY.symboly), diry: ['kapka', 'kruh'], 'tisk.material': Object.keys(MATERIALY),
  };
  /** Text kombinace → pole indexů („LOTUS“ → [11, 14, 19, 20, 18]). */
  function kodZTextu(sada, t) {
    const s = SYM.ABECEDA;
    return [...String(t || '').toUpperCase()].filter(ch => (sada === 'cislice' ? /\d/.test(ch) : s.includes(ch))).map(ch => (sada === 'cislice' ? Number(ch) : s.indexOf(ch)));
  }
  const kodText = (p, kod) => (kod || p.kombinace.kod).map(i => SYM.znak(p.kotouce.sada, i)).join(p.kotouce.sada === 'obrazky' ? ' ' : '');

  /** Předvolby: druh je první skupina; jen odchylky od výchozího projektu. */
  const PREDVOLBY = [
    { id: 'kryptex5', skupina: 'Druhy', druh: 'kryptex', nazev: 'Kryptex – 5 písmen', popis: 'válcová schránka, 26 písmen, tajný prostor uvnitř', p: {} },
    { id: 'visaci4', skupina: 'Druhy', druh: 'visaci', nazev: 'Visací zámek – 4 číslice', popis: 'třmen se zvedne o pár mm a otočí',
      p: { nazev: 'Visací zámek – 4 číslice', druh: 'visaci', kotouce: { pocet: 4, pozic: 10, sada: 'cislice', prumer: 32, vyska: 9 }, kombinace: { kod: [4, 7, 2, 1] }, symboly: { vyska: 5 } } },
    { id: 'krabicka3', skupina: 'Druhy', druh: 'krabicka', nazev: 'Krabička / šuplík – 3 číslice', popis: 'závora do protikusu, přišroubovat na víko',
      p: { nazev: 'Zámek krabičky – 3 číslice', druh: 'krabicka', kotouce: { pocet: 3, pozic: 10, sada: 'cislice', prumer: 32, vyska: 9 }, kombinace: { kod: [3, 0, 8] }, symboly: { vyska: 5 } } },
    { id: 'detsky', skupina: 'Druhy', druh: 'detsky', nazev: 'Dětský symbolový zámek', popis: '3 velké kotouče s obrázky, 6 poloh, větší vůle',
      p: { nazev: 'Dětská pokladnička s obrázky', druh: 'detsky', kotouce: { pocet: 3, pozic: 6, sada: 'obrazky', prumer: 56, vyska: 15 }, kombinace: { kod: [1, 0, 3] },
        symboly: { vyska: 9, hloubka: 0.8 }, mech: { vule: 0.35, vuleCepu: 0.5, aretace: 0.8 }, kryptex: { podstavec: 10, vicko: 8 } } },
    { id: 'kalibrace', skupina: 'Druhy', druh: 'kalibrace', nazev: 'Kalibrační vzorek', popis: 'jeden kotouč + stupňovitá hřídel: vůle a cvaknutí',
      p: { nazev: 'Kalibrace vůle kotouče', druh: 'kalibrace', kotouce: { pocet: 3, pozic: 10, sada: 'cislice', prumer: 36, vyska: 10 }, kombinace: { kod: [0, 0, 0] }, symboly: { vyska: 5 } } },
    { id: 'kryptex4c', skupina: 'Další', druh: 'kryptex', nazev: 'Kryptex – 4 číslice, přestavitelný', popis: 'kombinaci změníte pootočením vnitřních kroužků',
      p: { nazev: 'Kryptex – přestavitelný', kotouce: { pocet: 4, pozic: 10, sada: 'cislice', prumer: 46, vyska: 11, provedeni: 'prestavitelne' }, kombinace: { kod: [2, 0, 2, 6] } } },
    { id: 'kryptex6', skupina: 'Další', druh: 'kryptex', nazev: 'Velký kryptex – 6 písmen', popis: 'Ø 54 mm, delší tajný prostor',
      p: { nazev: 'Kryptex – 6 písmen', kotouce: { pocet: 6, prumer: 54, vyska: 12 }, kombinace: { kod: [7, 4, 18, 11, 14, 17] }, symboly: { vyska: 7 }, kryptex: { podstavec: 14 } } },
    { id: 'visaci3', skupina: 'Další', druh: 'visaci', nazev: 'Malý visací – 3 číslice', popis: 'na zip batohu nebo krabičku',
      p: { nazev: 'Malý visací zámek', druh: 'visaci', kotouce: { pocet: 3, pozic: 10, sada: 'cislice', prumer: 28, vyska: 8 }, kombinace: { kod: [5, 1, 9] }, symboly: { vyska: 4.5, hloubka: 0.5 },
        visaci: { prumer: 7, vyska: 18 } } },
    { id: 'pismena4', skupina: 'Další', druh: 'visaci', nazev: 'Visací – slovo ze 4 písmen', popis: 'písmena A–Z, přestavitelná kombinace',
      p: { nazev: 'Visací zámek – slovo', druh: 'visaci', kotouce: { pocet: 4, pozic: 26, sada: 'pismena', prumer: 40, vyska: 10, provedeni: 'prestavitelne' }, kombinace: { kod: [10, 11, 8, 2] },
        symboly: { vyska: 5.5 }, mech: { aretace: 0.5 }, visaci: { prumer: 12 } } },
  ];

  /* ---------------- normalizace ---------------- */
  function normalizuj(v) {
    const r = G.normalizuj(v, { VYCHOZI, MEZE, VYCTY });
    const p = r.p, K = p.kotouce, mx = SYM.SADY[K.sada].max;
    if (K.pozic > mx) { r.hlaseni.push(`kotouce.pozic: ${K.pozic} → ${mx} (${SYM.SADY[K.sada].nazev})`); K.pozic = mx; }
    const vstup = v && v.kombinace && v.kombinace.kod;
    let kod = Array.isArray(vstup) ? vstup.map(x => Math.round(G.ctiCislo(x))) : typeof vstup === 'string' ? kodZTextu(K.sada, vstup) : VYCHOZI.kombinace.kod.slice();
    kod = kod.filter(Number.isFinite).map(x => ((x % K.pozic) + K.pozic) % K.pozic).slice(0, K.pocet);
    while (kod.length < K.pocet) kod.push((kod.length * 3 + 1) % K.pozic);
    p.kombinace.kod = kod;
    return r;
  }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id);
    return normalizuj(G.slij(kopie(VYCHOZI), pv ? pv.p : {})).p;
  }
  /** Náhodná kombinace (rnd = funkce 0–1). */
  const nahodnyKod = (p, rnd = Math.random) => Array.from({ length: p.kotouce.pocet }, () => Math.floor(rnd() * p.kotouce.pozic) % p.kotouce.pozic);

  /* ---------------- odvozené rozměry ---------------- */
  const typMech = druh => (druh === 'kryptex' || druh === 'detsky' ? 'kryptex' : druh);
  function odvozene(p) {
    const K = p.kotouce, M = p.mech, S = p.symboly, typ = typMech(p.druh);
    const N = typ === 'kalibrace' ? 1 : K.pocet, P = K.pozic, D = 360 / P;
    const c = M.vule, cc = M.vuleCepu, cep = M.cep, df = M.aretace, hl = S.hloubka, vyst = S.typ === 'vystouple';
    const H = K.vyska, hr = H - 0.2, tl = omez(Math.round(H * 0.28 * 10) / 10, 2.4, 4);
    const Rout = K.prumer / 2, prest = K.provedeni === 'prestavitelne' && typ !== 'kalibrace';
    const sp = { to: 1.4 + (vyst ? 0 : hl), h: 0.8, c: 0.15, tw: 1.4 };
    const stena = prest ? sp.to + sp.c + sp.h + sp.tw : 1.8 + (vyst ? 0 : hl);
    let Ra, Rch;
    if (typ === 'visaci' || typ === 'krabicka') { Ra = (typ === 'visaci' ? p.visaci.prumer : p.krabicka.prumer) / 2; Rch = Ra + cep + cc; }
    else { Rch = Rout - stena; Ra = Rch - cc - cep; }
    const Rb = Ra + c, Rtip = Ra + cep;
    const g = { typ, druh: p.druh, N, P, D, c, cc, cep, df, hl, vyst, H, hr, tl, Rout, prest, sp, stena, Ra, Rch, Rb, Rtip };
    g.stenaKotouce = Rout - Rch;
    // aretace: pero v lemci (oblouk), hrbolek do V drážky osy
    g.ws = df > 0 ? df + 0.3 : 0;
    g.tPero = Rch - Rb - g.ws;
    g.Rhrb = Ra - df + 0.15;                                     // špička hrbolku (0,15 nad dnem drážky)
    g.hrbVyska = Rb - g.Rhrb;
    g.hrbPul = (Rb + 0.25 - g.Rhrb) * Math.tan(38 * RAD);
    g.m = Math.round(P / 2);                                     // hrbolek o m poloh proti zářezu
    g.Lpero = omez(Rb * 1.1, 8, 20);
    g.prohnuti = Math.max(0, df - 0.15);
    g.pomerneProdl = g.tPero > 0 ? 3 * g.prohnuti * g.tPero / (2 * g.Lpero * g.Lpero) : 0;
    g.roztecDrazek = TAU * Ra / P;
    // výstupek (čep) a zářez
    g.wp = omez(Ra * 0.3, 2.4, 3.6);
    g.wn = g.wp + 2 * cc;
    g.ht = 1;
    g.Ri2 = Rch + sp.tw; g.Ro1 = g.Ri2 + sp.c;
    if (typ === 'kryptex') {
      g.tSt = df + 1.3; g.Rsi = Ra - g.tSt; g.Rso = g.Rsi - c; g.Rsec = g.Rso - 1.6; g.rIn = g.Rso - 0.3;
    } else g.rIn = Ra - df - 0.3;
    // výška výstupku nad spodní plochou v poloměru r od osy: boční hrany výstupku (±wp/2) leží v poloměru r nejblíž ose (x = √(r² − wp²/4))
    g.vyskaCepu = r => g.ht + (Rtip - Math.sqrt(Math.max(0, r * r - g.wp * g.wp / 4))) * K50;
    g.hPa = g.vyskaCepu(Rb);
    g.kanal = hr - tl;
    // osové polohy
    const z = {};
    if (typ === 'kryptex') {
      z.f = 2; z.Hb = p.kryptex.podstavec; z.zs = z.Hb; z.Hc = 5;
      z.limec0 = z.Hb + N * H + 0.1; z.zc1 = z.limec0 + z.Hc;
      z.s0 = z.f + 0.3; z.vicko0 = z.zc1 + 0.3; z.vicko1 = z.vicko0 + p.kryptex.vicko;
      g.Rzakl = Rout + 1;
    } else if (typ === 'visaci' || typ === 'krabicka') {
      z.tb = 7; z.zs = z.tb;
      g.hPaMax = g.vyskaCepu(Ra + c);
      z.Hsp = g.hPaMax + 2 * cc + 0.6;
      z.zct = z.tb + N * H + z.Hsp + 0.2;
    } else {
      z.Hb = 4; z.hs = hr + 1.5; z.S = p.kalibrace.stupnu; z.zs = z.Hb + z.hs + 0.5;   // kotouč na 2. stupni (jmenovitá vůle)
    }
    g.z = z;
    g.kotZ = k => z.zs + 0.1 + k * H;                             // spodek kotouče k
    g.lemecDole = k => g.kotZ(k) + hr - tl;
    g.cepZ = k => g.lemecDole(k) - cc - g.hPa;                     // spodek výstupku k
    g.zdvihVlastni = tl + 2 * cc + g.hPa;                           // výstupek projde svým lemcem
    if (typ === 'kryptex') {
      g.zdvih = z.zc1 + cc + 0.2 - g.cepZ(0);                         // výstupky projdou všemi lemci i límcem
      g.zdvihAnim = g.zdvih + z.zc1 * 0.6;
    } else if (typ === 'visaci' || typ === 'krabicka') {
      g.zdvih = g.zdvihVlastni;
      g.doraz = z.zct - (g.cepZ(N - 1) + g.hPaMax);
      z.tt = Math.max(8, g.zdvih + 1.5); z.zTop = z.zct + z.tt;
      g.zapust = Math.max(2, g.zdvih - cc - 0.5);                   // hloubka krátkého ramene / závory v protikusu
      g.Rc = Rout + 0.5 + (vyst ? hl : 0);
      g.yf = -g.Rc * Math.cos(52 * RAD); g.yb = g.Rc + 2.4;
      g.a = typ === 'visaci' ? g.Rc : 0;
      g.x0 = -g.Rc - 2.4; g.x1 = typ === 'visaci' ? Math.max(g.Rc + 2.4, g.a + Ra + c + 2.6) : g.Rc + 2.4;
      g.zdvihAnim = g.zdvih;
      if (typ === 'visaci') {
        z.hS = p.visaci.vyska; z.bar = z.zTop + z.hS + Ra;
        g.sx = Math.min(0.3 * g.a, (z.hS - 1) / Math.tan(55 * RAD)); g.sz = g.sx * Math.tan(55 * RAD); z.c = z.bar - g.sz;
        z.krat = z.zTop - g.zapust + 0.2;
      } else {
        g.Rk = Ra + 5; z.knof0 = z.zTop + 0.15; z.knof1 = z.knof0 + 8;
        z.hrot = -p.krabicka.mezera - g.zapust; z.prot1 = -p.krabicka.mezera; z.prot0 = z.prot1 - 12;
      }
    } else { g.zdvih = 0; g.zdvihAnim = 0; }
    // symboly
    const sada = K.sada, pomer = SYM.pomerSirky(sada, P), obvod = TAU * Rout / P;
    g.symVyska = Math.min(S.vyska, hr - 2.5 * 1.25 * hl - 0.6, (obvod * 0.86 - 2.5 * hl) / pomer);
    g.symZmenseno = g.symVyska < S.vyska - 1e-6;
    g.kombinaci = Math.pow(P, N);
    return g;
  }

  /* ---------------- geometrie (manifold-3d) ---------------- */
  const segmenty = r => Math.max(48, Math.min(240, Math.ceil(TAU * r / 0.6 / 4) * 4));
  /** Postaví díly zámku. → {dily: [{jmeno, nazev, poz, idx, objem, barva, teles, sk}], sestava: [{dil, role, k, poz, uhel0, rozlozit}], g, cas} */
  function postav(w, p, volby = {}) {
    const t0 = Date.now(), g = odvozene(p), z = g.z;
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const kk = x => { smaz.push(x); return x; };
    const poly = b => kk(new CS([b], 'NonZero'));
    const kruh = (r, n) => kk(CS.circle(r, n || segmenty(r)));
    const kruhVen = (r, n) => { n = n || segmenty(r); return kk(CS.circle(r / Math.cos(Math.PI / n), n)); };   // díra: nejužší místo ≥ r
    const obd = (x0, y0, x1, y1) => kk(kk(CS.square([x1 - x0, y1 - y0])).translate([x0, y0]));
    const vysun = (cs, za, zb) => kk(kk(cs.extrude(zb - za)).translate([0, 0, za]));
    const rotZ = (m, deg) => kk(m.rotate([0, 0, deg]));
    const pos = (m, x, y, zz) => kk(m.translate([x, y, zz]));
    const unie = l => (l.length === 1 ? l[0] : kk(M.union(l)));
    const odeber = (m, l) => (l.length ? kk(M.difference([m].concat(l))) : m);
    /** Rotační těleso z profilu [[r, z]…] (proti směru hodinových ručiček v rovině r–z). */
    const rotace = (prof, n) => kk(kk(new CS([prof], 'NonZero')).revolve(n || segmenty(Math.max(...prof.map(q => q[0])))));
    const sektor = (a0, a1, r0, r1) => {
      const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) * r1 / 0.5)), b = [];
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; b.push([r1 * Math.cos(a), r1 * Math.sin(a)]); }
      for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; b.push([r0 * Math.cos(a), r0 * Math.sin(a)]); }
      return poly(b);
    };
    /** Díra ve tvaru kapky / kruhu (p.diry) se špičkou ve směru úhlu „spicka“ (°) – 2D. */
    const dira2D = (r, spicka) => kk(poly(G.obrysDiry(r, segmenty(r), p.diry !== 'kruh')).rotate(spicka - 90));
    /** V drážka (rytina) nebo hřbet po lomených čarách na válci R (úhel, z) nebo na rovině (osa z). */
    const kuzelR = (hl, ven) => {
      const e = 0.3, h = hl + e;
      return ven ? kk(M.cylinder(h, 1.25 * h, 0, 8)) : kk(M.cylinder(h, 0, 1.25 * h, 8));
    };
    function rytinaValec(R, prvky, hl, ven) {
      // prvky: [{a: úhel středu (rad), zc: z středu, cary: [[[u, v]…]…]}]; u po obvodu (mm), v nahoru
      const sablona = kuzelR(hl, ven), e = 0.3, out = [];
      for (const pr of prvky) for (const l0 of pr.cary) {
        const l = SYM.zhusti(l0, 1.4), kuz = l.map(([u, v]) => {
          const a = pr.a + u / R, deg = a / RAD;
          const r0 = ven ? R - e : R - hl;
          return pos(kk(sablona.rotate([0, 90, deg])), r0 * Math.cos(a), r0 * Math.sin(a), pr.zc + v);
        });
        if (kuz.length === 1) out.push(kuz[0]);
        for (let i = 1; i < kuz.length; i++) out.push(kk(M.hull([kuz[i - 1], kuz[i]])));
      }
      return out.length ? unie(out) : null;
    }
    const symbolyKotouce = zc => {
      const prvky = [];
      for (let i = 0; i < g.P; i++) prvky.push({ a: -i * g.D * RAD, zc, cary: SYM.symbol(p.kotouce.sada, i, g.symVyska).cary });
      return prvky;
    };
    /** Svislá čtecí ryska na válci R v úhlu a (rad) od z0 do z1. */
    const ryska = (R, a, z0, z1) => rytinaValec(R, [{ a, zc: 0, cary: [[[0, z0], [0, z1]]] }], 0.5, false);
    /** V drážky osy (aretace): P drážek na poloměru r od z0 do z1, natočení fi (°). */
    function drazky(r, z0, z1, fi) {
      if (g.df <= 0) return null;
      const df = g.df, l = [];
      for (let j = 0; j < g.P; j++) {
        const t = kk(poly([[r + 0.6, -(df + 0.6)], [r + 0.6, df + 0.6], [r - df, 0]]).rotate(fi + j * g.D));
        l.push(t);
      }
      return vysun(kk(CS.union(l)), z0, z1);
    }
    /** Zářez (lemec) + štěrbina pera + hrbolek: řezy a přídavek v místním rámu (zářez v úhlu 0), z = lemec. */
    function rezyLemce(z0, z1) {
      const rezy = [obd(g.Rb - 0.6, -g.wn / 2, Math.sqrt(g.Rch * g.Rch - g.wn * g.wn / 4) - 0.01, g.wn / 2)];
      let hrb = null;
      if (g.df > 0) {
        const aB = g.m * g.D * RAD, b1 = aB + (g.hrbPul + 0.4) / g.Rb, b0 = b1 - g.Lpero / g.Rb, b2 = b1 + g.ws / g.Rb;
        const Rs0 = g.Rb + g.tPero, Rs1 = Rs0 + g.ws;
        rezy.push(sektor(b0, b2, Rs0, Rs1), sektor(b1, b2, g.Rb - 0.6, Rs1 - 0.01));
        const u = [Math.cos(aB), Math.sin(aB)], t = [-u[1], u[0]], rb = g.Rb + 0.25;
        hrb = vysun(poly([[g.Rhrb * u[0], g.Rhrb * u[1]], [rb * u[0] + g.hrbPul * t[0], rb * u[1] + g.hrbPul * t[1]], [rb * u[0] - g.hrbPul * t[0], rb * u[1] - g.hrbPul * t[1]]]), z0, z1);
      }
      return { rez: vysun(kk(CS.union(rezy)), z0 - 0.01, z1 + 0.01), hrb };
    }
    /** Výstupek (čep) v úhlu fi (°) se spodní plochou v zb; sklon nahoře k ose (tisk vzhůru nohama bez podpor). */
    function cep(fi, zb) {
      const r0 = g.rIn, r1 = g.Rtip, h1 = g.ht, h0 = g.ht + (r1 - r0) * K50;
      const pr = kk(poly([[r0, 0], [r1, 0], [r1, h1], [r0, h0]]).extrude(g.wp));       // x = r, y = z, extruze = tečný směr
      return kk(kk(kk(pr.translate([0, 0, -g.wp / 2])).rotate([90, 0, fi])).translate([0, 0, zb]));
    }
    function sit(m0, jmeno, nazev, barva) {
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
      for (let t = 0; t < tv.length; t += 3) { const a = novy[tv[t]], b = novy[tv[t + 1]], c = novy[tv[t + 2]]; if (a !== b && b !== c && a !== c) idx.push(a, b, c); }
      let poz = new Float32Array(poz0), ix = new Uint32Array(idx);
      if (!KRAB.kontrolaSite(poz, ix).uzavrena) {      // svaření ve float32 slilo blízké vrcholy – vzít síť tak, jak ji dal manifold
        poz = new Float32Array(vp.length / np * 3);
        for (let i = 0, j = 0; i < vp.length; i += np, j += 3) { poz[j] = vp[i]; poz[j + 1] = vp[i + 1]; poz[j + 2] = vp[i + 2]; }
        ix = new Uint32Array(tv);
      }
      return { jmeno, nazev, poz, idx: ix, objem: m.volume(), barva, teles, otocit: false };
    }
    const dily = [], sestava = [];
    /** Díl v sestavě (manifold v souřadnicích sestavy) → tisková poloha (otoceni = [rx, ry, rz]) + záznam sestavy. */
    function pridej(mSest, jmeno, nazev, barva, otoceni, inst) {
      const d = sit(mSest, jmeno, nazev, barva);
      const mt = otoceni ? kk(mSest.rotate(otoceni)) : mSest;
      const bb = mt.boundingBox();
      const tisk = sit(kk(mt.translate([-(bb.min[0] + bb.max[0]) / 2, -(bb.min[1] + bb.max[1]) / 2, -bb.min[2]])), jmeno, nazev, barva);
      tisk.sest = d.poz; tisk.sestIdx = d.idx;
      dily.push(tisk);
      for (const i of [].concat(inst || [{}])) sestava.push(Object.assign({ dil: dily.length - 1, role: 'pevny', k: -1, poz: d.poz, idx: d.idx, barva, uhel0: 0, rozlozit: [0, 0, 0] }, i));
      return tisk;
    }
    /** Stejný tištěný díl ještě jednou (přestavitelné kotouče): sdílí sítě. */
    function znovu(d, jmeno, nazev) { dily.push(Object.assign({}, d, { jmeno, nazev })); return dily.length - 1; }

    try {
      const K = p.kotouce, kod = p.kombinace.kod;
      /* ---- kotouče ---- */
      let zakladKotouce = null;
      const kotoucPevny = (k, c) => {
        if (!zakladKotouce) {
          const prof = [[g.Rch, 0], [g.Rout, 0], [g.Rout, g.hr], [g.Rb, g.hr], [g.Rb, g.hr - g.tl], [g.Rch, g.hr - g.tl]];
          zakladKotouce = rotace(prof, segmenty(g.Rout));
          const sym = rytinaValec(g.Rout, symbolyKotouce(g.hr / 2), g.hl, g.vyst);
          if (sym) zakladKotouce = g.vyst ? kk(M.union([zakladKotouce, sym])) : kk(zakladKotouce.subtract(sym));
        }
        let m = zakladKotouce;
        const { rez, hrb } = rezyLemce(g.hr - g.tl, g.hr);
        const a = -c * g.D;
        m = kk(m.subtract(rotZ(rez, a)));
        if (hrb) m = kk(M.union([m, rotZ(hrb, a)]));
        return m;
      };
      const zub = () => {
        const wb = Math.min(0.5 * TAU * g.Ri2 / g.P, 3), wt = wb * 0.6;
        return poly([[g.Ri2 - 0.25, -wb / 2], [g.Ri2 + g.sp.h, -wt / 2], [g.Ri2 + g.sp.h, wt / 2], [g.Ri2 - 0.25, wb / 2]]);
      };
      const zubyKolem = (cs) => kk(CS.union(Array.from({ length: g.P }, (_, j) => kk(cs.rotate(j * g.D + g.D / 2)))));
      const vnitrniKrouzek = () => {
        const prof = [[g.Rch, 0], [g.Ri2, 0], [g.Ri2, g.hr], [g.Rb, g.hr], [g.Rb, g.hr - g.tl], [g.Rch, g.hr - g.tl]];
        let m = kk(M.union([rotace(prof), vysun(zubyKolem(zub()), 0, g.hr)]));
        const { rez, hrb } = rezyLemce(g.hr - g.tl, g.hr);
        m = kk(m.subtract(rez));
        if (hrb) m = kk(M.union([m, hrb]));
        return m;
      };
      const vnejsiKrouzek = () => {
        let m = rotace([[g.Ro1, 0], [g.Rout, 0], [g.Rout, g.hr], [g.Ro1, g.hr]]);
        m = kk(m.subtract(vysun(zubyKolem(kk(zub().offset(g.sp.c, 'Miter'))), -0.01, g.hr + 0.01)));
        const sym = rytinaValec(g.Rout, symbolyKotouce(g.hr / 2), g.hl, g.vyst);
        if (sym) m = g.vyst ? kk(M.union([m, sym])) : kk(m.subtract(sym));
        return m;
      };
      const vyskaRozl = k => k * 8 + (g.typ === 'kryptex' ? 40 : 30);
      const kotouce = () => {
        const N = g.N;
        if (g.prest) {
          const vn = vnejsiKrouzek(), vi = vnitrniKrouzek();
          let dV = null, dI = null;
          for (let k = 0; k < N; k++) {
            const zk = g.kotZ(k), inst = { role: 'kotouc', k, rozlozit: [0, 0, vyskaRozl(k)] };
            const mv = pos(rotZ(vn, FI0), 0, 0, zk), mi = pos(rotZ(vi, FI0 - kod[k] * g.D), 0, 0, zk);
            if (!dV) {
              dV = pridej(mv, 'kotouc_vnejsi_1', 'Kotouč 1 – vnější kroužek se symboly', k % 2 ? BARVY.kotouc2 : BARVY.kotouc, [180, 0, 0], inst);
              dI = pridej(mi, 'kotouc_vnitrni_1', 'Kotouč 1 – vnitřní kroužek se zářezem', BARVY.vnitrni, [180, 0, 0], Object.assign({ uhel0: 0 }, inst, { rozlozit: [0, 0, vyskaRozl(k)] }));
            } else {
              const iv = znovu(dV, `kotouc_vnejsi_${k + 1}`, `Kotouč ${k + 1} – vnější kroužek se symboly`);
              const sv = sit(mv, '', '', ''); sestava.push({ dil: iv, role: 'kotouc', k, poz: sv.poz, idx: sv.idx, barva: k % 2 ? BARVY.kotouc2 : BARVY.kotouc, uhel0: 0, rozlozit: [0, 0, vyskaRozl(k)] });
              const ii = znovu(dI, `kotouc_vnitrni_${k + 1}`, `Kotouč ${k + 1} – vnitřní kroužek se zářezem`);
              const si = sit(mi, '', '', ''); sestava.push({ dil: ii, role: 'kotouc', k, poz: si.poz, idx: si.idx, barva: BARVY.vnitrni, uhel0: 0, rozlozit: [0, 0, vyskaRozl(k)] });
            }
          }
        } else {
          for (let k = 0; k < N; k++) {
            const m = pos(rotZ(kotoucPevny(k, kod[k]), FI0), 0, 0, g.kotZ(k));
            pridej(m, `kotouc_${k + 1}`, `Kotouč ${k + 1} (zářez u „${SYM.popisek(K.sada, kod[k])}“)`, k % 2 ? BARVY.kotouc2 : BARVY.kotouc, [180, 0, 0], { role: 'kotouc', k, rozlozit: [0, 0, vyskaRozl(k)] });
          }
        }
      };

      if (g.typ === 'kryptex') {
        /* ---- podstavec se statorem ---- */
        const ch = 0.8;
        let st = rotace([[0, 0], [g.Rzakl, 0], [g.Rzakl, z.Hb - ch], [g.Rzakl - ch, z.Hb], [g.Ra, z.Hb], [g.Ra, z.zc1], [g.Rsi, z.zc1], [g.Rsi, z.f], [0, z.f]]);
        const odb = [];
        const dr = drazky(g.Ra, z.Hb - 0.01, z.zc1 + 0.01, FI0); if (dr) odb.push(dr);
        odb.push(rotZ(vysun(obd(g.Rsi - 0.6, -g.wn / 2, g.Ra + 0.6, g.wn / 2), g.cepZ(0) - g.cc, z.zc1 + 1), FI0));
        const r1 = ryska(g.Rzakl, FI0 * RAD, 1, z.Hb - 1.5); if (r1) odb.push(r1);
        st = odeber(st, odb);
        pridej(st, 'podstavec', 'Podstavec se statorem', BARVY.kostra, null, { role: 'pevny', rozlozit: [0, 0, 0] });
        kotouce();
        /* ---- límec ---- */
        let li = rotace([[g.Ra + 0.1, 0], [g.Rout, 0], [g.Rout, z.Hc], [g.Ra + 0.1, z.Hc]]);
        li = kk(li.subtract(vysun(obd(g.Ra - 0.6, -g.wn / 2, g.Rch, g.wn / 2), -0.01, z.Hc + 0.01)));
        const rl = ryska(g.Rout, 0, 0.8, z.Hc - 0.8); if (rl) li = kk(li.subtract(rl));
        if (g.df > 0) {     // pevný klínek do drážky – límec se neotočí
          const aB = g.m * g.D * RAD, u = [Math.cos(aB), Math.sin(aB)], t = [-u[1], u[0]], rb = g.Ra + 0.35, rt = g.Ra - g.df + 0.15, hw = (rb - rt) * Math.tan(38 * RAD);
          li = kk(M.union([li, vysun(poly([[rt * u[0], rt * u[1]], [rb * u[0] + hw * t[0], rb * u[1] + hw * t[1]], [rb * u[0] - hw * t[0], rb * u[1] - hw * t[1]]]), 0, z.Hc)]));
        }
        pridej(pos(rotZ(li, FI0), 0, 0, z.limec0), 'limec', 'Horní límec', BARVY.limec, null, { role: 'pevny', rozlozit: [0, 0, vyskaRozl(g.N) + 4] });
        /* ---- pouzdro s víčkem a výstupky ---- */
        const vc = 0.8, Rv = g.Rout - 0.5;
        let po = rotace([[g.Rsec, z.s0], [g.Rso, z.s0], [g.Rso, z.vicko0], [Rv, z.vicko0], [Rv, z.vicko1 - vc], [Rv - vc, z.vicko1], [0, z.vicko1], [0, z.vicko0 + 1.2], [g.Rsec, z.vicko0 + 1.2]]);
        const cepy = []; for (let k = 0; k < g.N; k++) cepy.push(cep(FI0, g.cepZ(k)));
        po = kk(M.union([po].concat(cepy)));
        pridej(po, 'pouzdro', 'Pouzdro s víčkem a výstupky (tajný prostor)', BARVY.pohyb, [180, 0, 0], { role: 'zavora', rozlozit: [0, 0, z.vicko1 + vyskaRozl(g.N) + 14] });
      } else if (g.typ === 'visaci' || g.typ === 'krabicka') {
        const vis = g.typ === 'visaci';
        /* ---- těleso (přední a zadní půlka) ---- */
        const zr = 3, x0 = g.x0, x1 = g.x1;
        const ob = [];
        for (let i = 0; i <= 6; i++) { const a = -Math.PI / 2 + i * Math.PI / 12; ob.push([x1 - zr + zr * Math.cos(a), g.yf + zr + zr * Math.sin(a)]); }
        ob.push([x1, g.yb - 3], [x1 - 2, g.yb], [x0 + 2, g.yb], [x0, g.yb - 3]);
        for (let i = 0; i <= 6; i++) { const a = Math.PI + i * Math.PI / 12; ob.push([x0 + zr + zr * Math.cos(a), g.yf + zr + zr * Math.sin(a)]); }
        const obrys = poly(ob);
        let tel = vysun(obrys, 0, z.zTop);
        const odb = [vysun(kruh(g.Rc), z.tb, z.zct)];
        const vrt = (x, z0, z1) => pos(vysun(dira2D(g.Ra + g.c, FI0), z0, z1), x, 0, 0);
        odb.push(vrt(0, z.zct - 0.1, z.zTop + 0.1), vrt(0, -0.1, z.tb + 0.1));
        if (vis) odb.push(vrt(g.a, z.zTop - g.zapust, z.zTop + 0.1));
        // čtecí značky (trojúhelníky) na čele nad a pod oknem
        const troj = (zc, dolu) => { const s = dolu ? -1 : 1; return poly(s > 0 ? [[-1.6, zc - 1], [1.6, zc - 1], [0, zc + 1]] : [[-1.6, zc + 1], [0, zc - 1], [1.6, zc + 1]]); };
        for (const [zc, dolu] of [[z.tb - 2.2, false], [z.zct + 2.2, true]]) odb.push(kk(kk(kk(troj(zc, dolu).extrude(1.2)).rotate([90, 0, 0])).translate([0, g.yf + 0.6, 0])));
        if (!vis) {     // V drážka pro klínek knoflíku (proti otočení závory)
          const hz = 1.2, sir = hz * Math.tan(50 * RAD);
          odb.push(kk(kk(kk(poly([[-sir - 0.4, 0.4], [0, -hz], [sir + 0.4, 0.4]]).extrude(g.Rk + 2)).rotate([90, 0, 90])).translate([g.Ra * 0.5, 0, z.zTop])));
        }
        tel = odeber(tel, odb);
        const sroub = [[g.Rc * 0.55, z.tb / 2], [-g.Rc * 0.55, z.zTop - z.tt / 2]];
        const pul = (y0, y1) => kk(tel.intersect(vysun(obd(x0 - 30, y0, x1 + 30, y1), -50, z.zTop + 50)));
        let pred = pul(g.yf - 1, 0), zad = pul(0, g.yb + 1);
        const valY = (r, y0, y1, x, zz) => kk(kk(kk(kruhVen(r, 24).extrude(y1 - y0)).rotate([-90, 0, 0])).translate([x, y0, zz]));
        pred = odeber(pred, sroub.flatMap(([x, zz]) => [valY(1.65, g.yf - 1, 0.1, x, zz), valY(2.8, g.yf - 1, g.yf + 2.5, x, zz)]));
        zad = odeber(zad, sroub.map(([x, zz]) => valY(1.2, -0.1, 10, x, zz)));
        if (!vis && p.krabicka.usi) {
          const ucho = (xa, xb) => vysun(obd(xa, g.yb - 4, xb, g.yb), z.zTop * 0.15, z.zTop * 0.85);
          let u = kk(M.union([ucho(x0 - 11, x0 + 1), ucho(x1 - 1, x1 + 11)]));
          u = odeber(u, [valY(1.75, g.yb - 5, g.yb + 1, x0 - 5.5, z.zTop / 2), valY(1.75, g.yb - 5, g.yb + 1, x1 + 5.5, z.zTop / 2)]);
          zad = kk(M.union([zad, u]));
        }
        pridej(pred, 'teleso_predni', 'Těleso – přední půlka s okénkem', BARVY.kostra, [-90, 0, 0], { role: 'pevny', rozlozit: [0, -g.Rout - 14, 0] });
        pridej(zad, 'teleso_zadni', 'Těleso – zadní půlka', BARVY.zadni, [-90, 0, 0], { role: 'pevny', rozlozit: [0, g.Rout + 14, 0] });
        kotouce();
        /* ---- rozpěrka nad kotouči ---- */
        const rp = rotace([[g.Rch + g.cc, 0], [g.Rout, 0], [g.Rout, z.Hsp], [g.Rch + g.cc, z.Hsp]]);
        pridej(pos(rp, 0, 0, g.kotZ(g.N)), 'rozperka', 'Rozpěrka nad kotouči', BARVY.limec, null, { role: 'pevny', rozlozit: [0, 0, vyskaRozl(g.N) + 4] });
        /* ---- pohyblivý díl: třmen / závora ---- */
        const cepy = []; for (let k = 0; k < g.N; k++) cepy.push(cep(FI0, g.cepZ(k)));
        let rameno, roz;
        if (vis) {
          const R = g.Ra, a = g.a;
          const dlouhe = vysun(kruh(R), 1, z.c + 0.5 * R), kratke = pos(vysun(kruh(R), z.krat, z.c + 0.5 * R), a, 0, 0);
          const ctv = (x, y) => obd(x - R, y - R, x + R, y + R);
          const tyc = (ax, ay, bx, by) => kk(CS.hull([ctv(ax, ay), ctv(bx, by)]));
          const obl = kk(CS.union([tyc(0, z.c, g.sx, z.bar), tyc(g.sx, z.bar, a - g.sx, z.bar), tyc(a - g.sx, z.bar, a, z.c)]));
          const oblouk = kk(kk(kk(obl.extrude(2 * R)).translate([0, 0, -R])).rotate([90, 0, 0]));
          rameno = kk(M.union([dlouhe, kratke, oblouk].concat(cepy)));
          roz = [-g.a - 10, 0, 40];
        } else {
          const R = g.Ra;
          let tyc = vysun(kruh(R), z.hrot, z.knof0 + 0.5);
          const kn = rotace([[0, z.knof0], [g.Rk - 1, z.knof0], [g.Rk, z.knof0 + 1], [g.Rk, z.knof1 - 1], [g.Rk - 1, z.knof1], [0, z.knof1]]);
          const hz = 1.0, sir = hz * Math.tan(50 * RAD);
          const klin = kk(kk(kk(poly([[-sir, 0], [0, -hz], [sir, 0]]).extrude(g.Rk - 0.3 - R)).rotate([90, 0, 90])).translate([R - 0.5, 0, z.knof0 + 0.01]));
          rameno = kk(M.union([tyc, kn, klin].concat(cepy)));
          roz = [-g.Rk - g.Rc - 12, 0, 30];
        }
        const dr = drazky(g.Ra, vis ? 0.5 : z.hrot - 0.5, z.zct, FI0);
        if (dr) rameno = kk(rameno.subtract(kk(dr.subtract(kk(M.union(cepy))))));
        pridej(rameno, vis ? 'trmen' : 'zavora', vis ? 'Třmen' : 'Závora s knoflíkem', BARVY.pohyb, vis ? [180, 0, 0] : [180, 0, 0], { role: 'zavora', rozlozit: roz });
        if (!vis) {
          /* ---- protikus (pod víko / na čelo krabičky) ---- */
          const pr0 = z.prot0, pr1 = z.prot1, xs = g.Ra + 5.5, sx = g.Ra + 10;
          let pk = vysun(kk(kk(obd(-sx + 2, -g.Ra - 4 + 2, sx - 2, g.yb - 2)).offset(2, 'Round', 2, 16)), pr0, pr1);
          const odp = [pos(vysun(kruhVen(g.Ra + g.c), pr1 - g.zapust - 1, pr1 + 0.1), 0, 0, 0)];
          for (const x of [-xs, xs]) odp.push(kk(kk(kk(kk(poly(G.obrysDiry(1.75, 24, p.diry !== 'kruh'))).extrude(g.yb + g.Ra + 6)).rotate([90, 0, 0])).translate([x, g.yb + 1, (pr0 + pr1) / 2])));
          pk = odeber(pk, odp);
          pridej(pk, 'protikus', 'Protikus závory (na krabičku)', BARVY.protikus, null, { role: 'pevny', rozlozit: [0, 0, -14] });
        }
      } else {
        /* ---- kalibrace: stupňovitá drážkovaná hřídel + kotouč ---- */
        const S = z.S, v = Array.from({ length: S }, (_, i) => Math.max(0.02, g.c + (i - 1) * p.kalibrace.krok));
        const r = v.map(x => g.Rb - x), Hb = z.Hb, ch = 0.8;
        const rIn = Math.max(1.5, Math.min(...r) - Math.max(g.df, 0) - 1.8);
        const prof = [[0, 0], [g.Rout + 2, 0], [g.Rout + 2, Hb - ch], [g.Rout + 2 - ch, Hb]];
        for (let i = 0; i < S; i++) prof.push([r[i], Hb + i * z.hs], [r[i], Hb + (i + 1) * z.hs]);
        prof.push([rIn, Hb + S * z.hs], [rIn, 2], [0, 2]);
        let h = rotace(prof);
        const odb = [];
        for (let i = 0; i < S; i++) {
          const dr = drazky(r[i], Hb + i * z.hs - 0.01, Hb + (i + 1) * z.hs + 0.01, FI0); if (dr) odb.push(dr);
          const tecky = []; for (let j = 0; j <= i; j++) tecky.push([[(j - i / 2) * 2.4, 0], [(j - i / 2) * 2.4 + 0.01, 0]]);
          const rt = rytinaValec(r[i], [{ a: (FI0 + 180) * RAD + g.D * RAD / 2, zc: Hb + (i + 0.5) * z.hs, cary: tecky }], 0.5, false); if (rt) odb.push(rt);
        }
        h = odeber(h, odb);
        pridej(h, 'hridel', `Stupňovitá hřídel (vůle ${v.map(x => fmt(x, 2)).join(' / ')} mm zdola)`, BARVY.kostra, null, { role: 'pevny', rozlozit: [0, 0, 0] });
        g.kalibraceVule = v;
        const m = pos(rotZ(kotoucPevny(0, 0), FI0), 0, 0, g.kotZ(0));
        pridej(m, 'kotouc_vzorek', 'Zkušební kotouč', BARVY.kotouc, [180, 0, 0], { role: 'kotouc', k: 0, rozlozit: [0, 0, 40] });
      }
      return { dily, sestava, g, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  /* ---------------- mechanika a simulace ---------------- */
  /** Zářez kotouče k (svět, °) při poloze s. */
  const uhelZarezu = (g, s, c) => FI0 + (s - c) * g.D;
  const sedi = (p, polohy) => p.kombinace.kod.map((c, k) => ((polohy[k] - c) % p.kotouce.pozic + p.kotouce.pozic) % p.kotouce.pozic === 0);
  /** Jak daleko se pohyblivý díl vysune při daných polohách: celý zdvih (otevřeno), nebo jen vůle k nejnižšímu lemci, který nesedí. */
  function vysunuti(p, g, polohy) {
    const ok = sedi(p, polohy);
    if (g.typ === 'kalibrace') return { otevreno: false, zdvih: 0, blokuje: -1 };
    if (ok.every(Boolean)) return { otevreno: true, zdvih: g.zdvih, blokuje: -1 };
    if (g.typ === 'kryptex') {
      // výstupek j narazí na první nesedící lemec k ≥ j: vůle = lemec k zespodu − vrchol výstupku j (v poloměru Rb)
      let min = Infinity, blok = -1;
      for (let j = 0; j < g.N; j++) for (let k = j; k < g.N; k++) if (!ok[k]) { const d = g.lemecDole(k) - (g.cepZ(j) + g.hPa); if (d < min) { min = d; blok = k; } break; }
      return { otevreno: false, zdvih: Math.max(0, min), blokuje: blok };
    }
    const k = ok.indexOf(false);
    return { otevreno: false, zdvih: g.cc, blokuje: k };
  }
  /** Průnik pohyblivého dílu s ostatními díly sestavy po dráze otevření (měření manifoldem, pro testy).
      polohy = poloha každého kotouče; → {max, prvni (zdvih první kolize | −1), objemy[], staticky (průnik pevných dílů s kotouči)}. */
  function kolize(w, model, p, polohy, volby = {}) {
    const { Manifold: M, Mesh } = w, g = model.g, smaz = [];
    const kk = x => { smaz.push(x); return x; };
    try {
      const doM = (poz, idx) => kk(new M(new Mesh({ numProp: 3, vertProperties: new Float32Array(poz), triVerts: new Uint32Array(idx) })));
      const pevne = [], pohyb = [];
      for (const s of model.sestava) {
        let m = doM(s.poz, s.idx);
        if (s.role === 'kotouc') m = kk(m.rotate([0, 0, polohy[s.k] * g.D]));
        (s.role === 'zavora' ? pohyb : pevne).push({ m, s });
      }
      const zav = pohyb.length === 1 ? pohyb[0].m : kk(M.union(pohyb.map(x => x.m)));
      const zdvih = volby.zdvih !== undefined ? volby.zdvih : g.zdvih, kroky = volby.kroky || 24, prah = volby.prah || 1e-3;
      const objemy = [];
      let max = 0, prvni = -1;
      for (let i = 0; i <= kroky; i++) {
        const t = zdvih * i / kroky, m = kk(zav.translate([0, 0, t]));
        let v = 0;
        for (const x of pevne) v += kk(m.intersect(x.m)).volume();
        objemy.push(v);
        if (v > max) max = v;
        if (v > prah && prvni < 0) prvni = t;
      }
      // visací zámek: po zdvihu se třmen otočí kolem dlouhého ramene (osa z) – volby.otoc = úhel (°);
      // volné kotouče hrbolky v drážkách se otáčejí s ním, kontroluje se proti tělesu a rozpěrce
      if (volby.otoc) for (let i = 1; i <= kroky; i++) {
        const u = volby.otoc * i / kroky, m = kk(kk(zav.translate([0, 0, zdvih])).rotate([0, 0, u]));
        let v = 0;
        for (const x of pevne) if (x.s.role !== 'kotouc') v += kk(m.intersect(x.m)).volume();
        objemy.push(v);
        if (v > max) max = v;
        if (v > prah && prvni < 0) prvni = zdvih;
      }
      let staticky = 0;
      if (volby.staticky) for (let i = 0; i < pevne.length; i++) for (let j = i + 1; j < pevne.length; j++) staticky += kk(pevne[i].m.intersect(pevne[j].m)).volume();
      return { max, prvni, objemy, staticky };
    } finally { for (const x of smaz) { try { x.delete(); } catch (e) { /* */ } } }
  }
  /** Výpočty pro záložku (bezpečnost, hrubá síla, vůle). */
  function vypocty(p, g, pokusuZaSek = 0.5) {
    const N = g.N, P = g.P, kom = Math.pow(P, N), bity = N * Math.log2(P);
    const sek = kom / Math.max(1e-6, pokusuZaSek);
    return {
      kombinaci: kom, bity, prumerSek: sek / 2, maxSek: sek, citem: N * P,
      vule: g.c, vuleCepu: g.cc, zaber: Math.max(0, g.df - 0.15), hrbolek: g.hrbVyska, pero: g.tPero, prodlouzeni: g.pomerneProdl,
      tolerance: g.cc / g.Rb / (g.D * RAD), uhelVule: g.cc / g.Rb / RAD,
      zdvih: g.zdvih, kanal: g.kanal, potrebaKanal: g.hPa + 2 * g.cc,
    };
  }
  const trvani = s => {
    if (!Number.isFinite(s)) return '–';
    if (s < 60) return `${fmt(s, 0)} s`;
    if (s < 3600) return `${fmt(s / 60, s < 600 ? 1 : 0)} min`;
    if (s < 86400) return `${fmt(s / 3600, 1)} h`;
    if (s < 86400 * 365) return `${fmt(s / 86400, 1)} dne`;
    return `${fmt(s / 86400 / 365, 1)} roku`;
  };

  /* ---------------- kontroly ---------------- */
  function kontroly(p) {
    const H = [], g = odvozene(p), K = p.kotouce;
    const hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava });
    if (g.kanal < g.hPa + 2 * g.cc - 1e-6) {
      const Hmin = Math.ceil((g.hPa + 2 * g.cc + g.tl + 0.2) * 2) / 2;
      hl('chyba', `Kanál pod lemcem (${fmt(g.kanal, 1)} mm) je nižší než výstupek s vůlí (${fmt(g.hPa + 2 * g.cc, 1)} mm) – zvětšete výšku kotouče.`, 'kotouce.vyska', { text: `výška ${fmt(Hmin, 1)} mm`, pole: 'kotouce.vyska', hodnota: Hmin });
    }
    if (g.df > 0 && g.tPero < 0.8) hl('chyba', `Pero aretace vyšlo jen ${fmt(g.tPero, 2)} mm silné – zvětšete výšku výstupku nebo zmenšete hloubku aretace.`, ['mech.cep', 'mech.aretace'],
      { text: `výstupek ${fmt(g.cep + 0.8 - g.tPero, 1)} mm`, pole: 'mech.cep', hodnota: Math.min(4, Math.round((g.cep + 0.8 - g.tPero) * 10) / 10 + 0.1) });
    if (g.df > 0 && g.df + 0.2 > g.roztecDrazek / 2) hl('chyba', `Drážky aretace (${g.P} × na Ø ${fmt(2 * g.Ra, 1)} mm) se slévají – zmenšete hloubku aretace nebo počet pozic.`, 'mech.aretace',
      { text: `aretace ${fmt(Math.max(0, Math.floor((g.roztecDrazek / 2 - 0.25) * 10) / 10), 1)}`, pole: 'mech.aretace', hodnota: Math.max(0, Math.floor((g.roztecDrazek / 2 - 0.25) * 10) / 10) });
    if (g.df === 0) hl('varovani', 'Bez aretace kotouče necvakají a nedrží polohu – kombinace se těžko nastavuje.', 'mech.aretace', { text: 'aretace 0,7', pole: 'mech.aretace', hodnota: 0.7 });
    else if (g.pomerneProdl > 0.02) hl('varovani', `Pero se ohne o ${fmt(g.pomerneProdl * 100, 1)} % (PLA snese asi 2 %) – může prasknout; zmenšete aretaci.`, 'mech.aretace');
    if (g.stenaKotouce < 1.6 + (g.vyst ? 0 : g.hl) - 1e-6) hl('chyba', `Stěna kotouče vně kanálu má jen ${fmt(g.stenaKotouce, 1)} mm – zvětšete průměr kotouče.`, ['kotouce.prumer'],
      { text: `Ø ${Math.ceil(2 * (g.Rch + 2.6 + g.hl))} mm`, pole: 'kotouce.prumer', hodnota: Math.ceil(2 * (g.Rch + 2.6 + g.hl)) });
    if (g.typ === 'kryptex') {
      if (g.Rsec < 4) hl('chyba', `Tajný prostor vyšel jen Ø ${fmt(2 * g.Rsec, 1)} mm – zvětšete průměr kotoučů.`, 'kotouce.prumer', { text: `Ø ${Math.ceil(K.prumer + 2 * (4 - g.Rsec) + 2)} mm`, pole: 'kotouce.prumer', hodnota: Math.ceil(K.prumer + 2 * (4 - g.Rsec) + 2) });
      else hl('info', `Tajný prostor: Ø ${fmt(2 * g.Rsec, 1)} × ${fmt(g.z.vicko0 - g.z.f, 0)} mm (do pouzdra), po vytažení pouzdra Ø ${fmt(2 * g.Rsi, 1)} mm.`, 'kryptex.podstavec');
    }
    if (g.typ === 'visaci' || g.typ === 'krabicka') {
      if (g.doraz < g.zdvih + 0.3) hl('chyba', 'Doraz třmenu / závory vychází před plným zdvihem.', 'kotouce.vyska');
      if (g.Ra < 3.5) hl('varovani', `Rameno Ø ${fmt(2 * g.Ra, 1)} mm je tenké – snadno se ohne.`, g.typ === 'visaci' ? 'visaci.prumer' : 'krabicka.prumer');
      if (g.typ === 'visaci' && p.visaci.vyska < g.sz + 6) hl('info', 'Nízký třmen – za co ho zavěsíte?', 'visaci.vyska');
    }
    if (g.symZmenseno) hl('info', `Symboly zmenšeny na výšku ${fmt(g.symVyska, 1)} mm, aby se vešly na obvod a výšku kotouče.`, 'symboly.vyska',
      { text: `výška ${fmt(Math.floor(g.symVyska * 2) / 2, 1)}`, pole: 'symboly.vyska', hodnota: Math.max(3, Math.floor(g.symVyska * 2) / 2) });
    if (g.symVyska < 3.5) hl('varovani', `Symboly ${fmt(g.symVyska, 1)} mm jsou na tisk tryskou 0,4 drobné – zvětšete průměr nebo ubrat pozic.`, ['kotouce.prumer', 'kotouce.pozic']);
    if (g.c < 0.15) hl('varovani', `Vůle uložení ${fmt(g.c, 2)} mm je malá – kotouče se mohou zadírat (vyzkoušejte kalibrační vzorek).`, 'mech.vule', { text: 'vůle 0,3', pole: 'mech.vule', hodnota: 0.3 });
    if (g.c > 0.55) hl('varovani', `Vůle uložení ${fmt(g.c, 2)} mm je velká – kotouče se budou viklat a hrbolek nezapadne.`, 'mech.vule', { text: 'vůle 0,3', pole: 'mech.vule', hodnota: 0.3 });
    if (g.cc < 0.25) hl('varovani', `Vůle výstupku v zářezu ${fmt(g.cc, 2)} mm je malá – zámek půjde ztuha otevřít.`, 'mech.vuleCepu', { text: 'vůle 0,4', pole: 'mech.vuleCepu', hodnota: 0.4 });
    if (g.df > 0 && g.df <= g.c + 0.1) hl('varovani', `Aretace ${fmt(g.df, 2)} mm je jen o málo větší než vůle – kotouče skoro necvaknou.`, 'mech.aretace');
    const kod = p.kombinace.kod;
    if (g.typ !== 'kalibrace') {
      if (kod.every(x => x === kod[0])) hl('info', 'Všechny kotouče mají stejný symbol – taková kombinace se uhodne první.', 'kombinace.kod');
      else if (kod.every((x, i) => i === 0 || x === (kod[i - 1] + 1) % g.P)) hl('info', 'Kombinace je řada za sebou – snadno uhodnutelná.', 'kombinace.kod');
      if (p.kombinace.skryt) hl('info', 'Sdílený odkaz kombinaci neprozradí (ve sdíleném návrhu bude náhodná).', 'kombinace.skryt');
    }
    for (const [x, y, co] of rozmeryDilu(p, g)) if (Math.min(x, y) > p.tisk.podlozka || Math.max(x, y) > p.tisk.podlozka * Math.SQRT2 - 5) hl('varovani', `${co} (${fmt(x, 0)} × ${fmt(y, 0)} mm) se na podložku ${fmt(p.tisk.podlozka, 0)} mm nevejde.`, 'tisk.podlozka');
    hl('info', 'Hračka a hlavolam, ne bezpečnostní zámek: tištěný zámek jde otevřít citem i silou za pár minut.', null);
    return H;
  }
  /** Hrubé půdorysy největších dílů v tiskové poloze (pro kontrolu podložky bez stavby). */
  function rozmeryDilu(p, g) {
    if (g.typ === 'kryptex') return [[2 * g.Rzakl, 2 * g.Rzakl, 'Podstavec']];
    if (g.typ === 'visaci' || g.typ === 'krabicka') return [[g.x1 - g.x0 + (g.typ === 'krabicka' && p.krabicka.usi ? 22 : 0), g.z.zTop, 'Těleso']];
    return [[2 * g.Rout + 4, 2 * g.Rout + 4, 'Hřídel']];
  }
  function kontrolyModelu(p, model) {
    const H = [];
    const videne = new Set();
    for (const d of model.dily) {
      if (videne.has(d.poz)) continue; videne.add(d.poz);
      const r = G.rozborTisku(d, p.tisk.uhel);
      if (r.previs > 3) H.push({ uroven: 'varovani', pole: [], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(r.previs, 0)} mm² – potřebuje podpory.` });
      if (r.most > 4) H.push({ uroven: 'info', pole: [], text: `${d.nazev}: vodorovné stropy ${fmt(r.most, 0)} mm² – tiskárna je přemostí.` });
      if (d.teles !== 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť má ${d.teles} oddělená tělesa.` });
    }
    return H;
  }

  /* ---------------- kusovník a postup ---------------- */
  function kusovnik(p, model) {
    const r = [], mat = MATERIALY[p.tisk.material], ks = p.tisk.kusu, g = model.g;
    const skup = new Map();
    for (const d of model.dily) {
      const kl = d.poz, x = skup.get(kl);
      if (x) { x.ks += ks; x.cisla.push(d.nazev.replace(/^Kotouč (\d+).*$/, '$1')); } else skup.set(kl, { druh: 'tisk', nazev: d.nazev, ks, g: d.objem * mat.hustota / 1000, pozn: '', cisla: [d.nazev.replace(/^Kotouč (\d+).*$/, '$1')], d });
    }
    for (const x of skup.values()) {
      if (x.ks > ks && /^Kotouč \d+/.test(x.nazev)) x.nazev = x.nazev.replace(/^Kotouč \d+/, 'Kotouč');
      const j = x.d.jmeno;
      if (/kotouc/.test(j)) x.pozn = g.prest && /vnitrni/.test(j) ? 'lemcem dolů; při sestavení pootočit o kombinaci' : 'lemcem dolů (symboly na boku)';
      else if (j === 'pouzdro') x.pozn = 'víčkem dolů, výstupky bez podpor';
      else if (j === 'trmen') x.pozn = 'obloukem dolů (ramena 55°), výstupky bez podpor';
      else if (j === 'zavora') x.pozn = 'knoflíkem dolů, výstupky bez podpor';
      else if (j === 'limec') x.pozn = g.prest ? 'jen natlačit na stator (kvůli změně kombinace)' : 'přilepit na stator, klínek do drážky';
      else if (j === 'teleso_predni') x.pozn = 'dělicí plochou dolů (okénko nahoře)';
      else if (j === 'teleso_zadni') x.pozn = 'zadní plochou dolů';
      else if (j === 'protikus') x.pozn = 'spodkem dolů, otvory pro vruty jako kapka';
      else if (j === 'hridel') x.pozn = 'podstavcem dolů; tečky = číslo stupně';
      r.push(x);
    }
    if (g.typ === 'kryptex') r.push({ druh: 'nakup', nazev: 'Vteřinové lepidlo (kyanoakrylát)', ks: 1, pozn: g.prest ? 'límec jen nasadit natěsno, aby šel sundat' : 'límec na stator' });
    if (g.typ === 'visaci' || g.typ === 'krabicka') r.push({ druh: 'nakup', nazev: 'Vrut do plastu 2,9 × 16 (půlkulatá hlava)', ks: 2 * ks, pozn: 'spojí půlky tělesa – typické, ověřit' });
    if (g.typ === 'krabicka') r.push({ druh: 'nakup', nazev: 'Vrut do dřeva 3,5 × 16 (půlkulatá hlava)', ks: (p.krabicka.usi ? 4 : 2) * ks, pozn: 'těleso na víko, protikus na krabičku' });
    return r;
  }
  function postup(p, g) {
    const kod = kodText(p), S = [];
    const nast = g.prest ? `Do každého vnějšího kroužku nasaďte vnitřní kroužek lemcem nahoru tak, aby zářez ukazoval na symbol kombinace (kotouč 1 „${SYM.popisek(p.kotouce.sada, p.kombinace.kod[0])}“ …) – zuby spojky drží natočení.`
      : 'Kotouče jsou číslované odspodu (kotouč 1 dole); zářez v lemci je natištěný u symbolu kombinace.';
    if (g.typ === 'kryptex') {
      S.push('Vytiskněte díly (kotouče lemcem dolů, pouzdro víčkem dolů, vše bez podpor). Odstraňte sloní nohu z kotoučů.', nast,
        'Na stator nasouvejte kotouče lemcem NAHORU, kotouč 1 první; hrbolek pera jede v drážce statoru, kotouč musí cvakat v každé poloze.',
        g.prest ? 'Nasaďte horní límec (zářez nad štěrbinou statoru) a jen ho natlačte; kotouče musí mít malou osovou vůli.' : 'Nasaďte horní límec (zářez nad štěrbinou statoru, klínek do drážky) a přilepte ho; kotouče musí mít malou osovou vůli.',
        `Nastavte kombinaci ${kod} proti rysce a zasuňte pouzdro výstupky do štěrbiny až dolů. Zamíchejte kotouče – pouzdro nejde vytáhnout.`);
    } else if (g.typ === 'visaci' || g.typ === 'krabicka') {
      S.push('Vytiskněte díly (půlky tělesa dělicí a zadní plochou dolů, kotouče lemcem dolů, třmen / závoru obloukem či knoflíkem dolů).', nast,
        'Do zadní půlky vložte kotouče lemcem NAHORU (kotouč 1 dole) a nahoru rozpěrku.',
        g.typ === 'visaci' ? `Nastavte kombinaci ${kod} proti značkám a zasuňte dlouhé rameno třmenu shora skrz kotouče (výstupky projdou zářezy).` : `Nastavte kombinaci ${kod} proti značkám a zasuňte závoru shora skrz kotouče (výstupky projdou zářezy).`,
        'Přiložte přední půlku a sešroubujte oba vruty. Vyzkoušejte otevření a pak zamíchejte kotouče.');
      if (g.typ === 'krabicka') S.push('Těleso přišroubujte ušima na čelo víka, protikus pod něj na čelo krabičky tak, aby do něj závora zapadla.');
    } else {
      S.push('Vytiskněte hřídel a zkušební kotouč (lemcem dolů).', 'Nasuňte kotouč shora na nejtenčí stupeň (nejvíc teček nahoře) a postupně níž: hledejte stupeň, kde se kotouč točí volně a zřetelně cvaká.',
        `Stupně mají vůli ${(g.kalibraceVule || []).map(x => fmt(x, 2)).join(' / ')} mm zdola (1 tečka dole = nejtěsnější). Nejlepší hodnotu zadejte jako „Vůle uložení“.`);
    }
    return S;
  }

  /* ---------------- tisk ---------------- */
  const rozlozeni = (dily, kusu = 1, podlozka = 220) => G.tiskoveRozlozeni(dily, kusu, 6, podlozka);

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const g = odvozene(p);
    return `${NAZVY.druh[p.druh]} · ${g.N} × ${g.P} (${NAZVY.sada[p.kotouce.sada]}) · Ø ${fmt(p.kotouce.prumer, 0)}${p.kotouce.provedeni === 'prestavitelne' ? ' · přestavitelný' : ''}`;
  }
  const TYP = 'kombinacni_zamky';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Kombinační zámky');

  const API = {
    AKTUALIZACE, FI0, MATERIALY, NAZVY, BARVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY,
    normalizuj, predvolba, nahodnyKod, kodZTextu, kodText, odvozene, typMech, postav, kolize, uhelZarezu, sedi, vysunuti, vypocty, trvani,
    kontroly, kontrolyModelu, kusovnik, postup, rozlozeni, popis, ulozProjekt, nactiProjekt, segmenty,
    kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, obal: G.obal,
  };
  if (uzel) module.exports = API; else window.KZ = API;
})();
