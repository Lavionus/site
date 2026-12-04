/* Texturovací válečky na keramiku – jádro generátoru bez DOM a bez three.js (spustitelné v node).
   Druhy: váleček s rukojetmi (osa = kovová tyč nebo tištěné čepy, otočné rukojeti), kolečko s vidlicí (okraje, pásky),
   návlek na váleček / trubku (dělený na segmenty se zámkem – osazení + zuby, přítlačná žebra uvnitř),
   razítko-deska (stejný vzor naplocho), kalibrační vzorek (hloubky × šířky žeber).
   Reliéf = výšková mapa na válci (θ × z): vzor z TVAL_VZORY se opakuje po obvodu CELÝ-krát (bezešvě) a volitelně i podél osy,
   pozitiv / negativ, zaoblení (rozmazání), ÚKOS BOKŮ (omezení sklonu |∇h| ≤ cotg úkosu – měřeno na trojúhelnících sítě,
   úhlopříčky čtyřúhelníků se volí podle menšího sklonu) a TISKOVÁ POJISTKA: váleček se tiskne nastojato, takže reliéf směrem
   nahoru smí růst nejvýš o tg(převis) – spodní boky výstupků jsou ≤ 45° od svislice (bez podpor).
   Síť válce se skládá přímo (řady profilu + výšková mapa) a přes manifold-3d se ověří / doplní (zámek návleku, vidlice).
   Každý díl je postavený v TISKOVÉ POLOZE (z = 0 na podložce). Smrštění hlíny typické – ověřit (12/2026). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const KRAB = uzel ? require('../krabicky/jadro.js') : window.KRAB;
  const VZ = uzel ? require('./vzory.js') : window.TVAL_VZORY;
  const PISMO = uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO;
  const fmt = G.fmt, kopie = G.kopie;
  const TAU = 2 * Math.PI, rad = s => s * Math.PI / 180;
  const fr = v => v - Math.floor(v);
  const AKTUALIZACE = '12/2026';
  const KZ = 0.84;          // dr/dz zkosení a kuželů tištěných nastojato (≈ 40° od svislice)
  const MAX_BODU = 450000;  // strop výškové mapy (výkon)

  const MATERIALY = {
    PETG: { nazev: 'PETG', hustota: 1.27 },
    PLA: { nazev: 'PLA', hustota: 1.24 },
    ABS: { nazev: 'ABS / ASA', hustota: 1.05 },
    TPU: { nazev: 'TPU 95A (pružné)', hustota: 1.21 },
  };
  const NAZVY = {
    druh: { rukojeti: 'váleček s rukojetmi', kolecko: 'kolečko s vidlicí', navlek: 'návlek na váleček / trubku', deska: 'razítko – deska', kalibrace: 'kalibrační vzorek' },
    polarita: { pozitiv: 'pozitiv – motiv vystupuje (v hlíně prohlubeň)', negativ: 'negativ – motiv vyhloubený (v hlíně vystoupí)' },
    kruzky: { zadne: 'bez kroužků', oba: 'distanční kroužky na obou koncích' },
    osa: { tyc: 'kovová / závitová tyč skrz', cepy: 'tištěné čepy v obou koncích' },
    rukojet: { soudek: 'soudkovitá', valec: 'válcová' },
    uchyt: { sroub: 'šroub s maticí', cep: 'tištěný čep (zalisovat)' },
    pismo: { tah: 'jednotahové (čára)', obrys: 'obrysové (dvojitá linka)' },
  };
  /** Barvy dílů – odlišné od legendy převisů (žlutá = strop/most, červená = převis). */
  const BARVY = { valec: '#2FA58F', rukojet: '#7E6BC9', cep: '#5E6E80', vidlice: '#4F86D9', navlek: '#2FA58F', deska: '#2E8FC4', kalibrace: '#5E6E80', nakup: '#8E979F', trubka: '#C9C2B0' };

  const VYCHOZI = {
    verze: 1, nazev: 'Rybí kost', druh: 'rukojeti', diry: 'kapka',
    vzor: { id: 'rybikost', sirka: 20, osa: true, otocit: false, par: {}, text: 'KERAMIKA', pismo: 'tah', obrazek: null },
    relief: { hloubka: 1.2, polarita: 'pozitiv', ukos: 15, zaobleni: 0.3 },
    valec: { D: 40, L: 70, okraj: 2, hrana: 0.8 },
    kruzky: { typ: 'oba', plat: 5, sirka: 6 },
    osa: { typ: 'tyc', d: 8, vule: 0.3, lis: 0.1 },
    rukojet: { D: 24, L: 90, tvar: 'soudek' },
    kolecko: { osaD: 4, vule: 0.3, uchyt: 'sroub', delka: 110, tl: 9, bocni: 0.5 },
    navlek: { trubka: 50, vule: 0.4, stena: 2.4, segmenty: 0, zamek: true, zuby: 3, vuleZamku: 0.25, zebra: 3 },
    deska: { sirka: 0, delka: 0, tl: 4 },
    kalibrace: { hloubky: '0,4; 0,8; 1,2; 1,6; 2', zebra: '0,8; 1,2; 1,6; 2,4', tl: 3 },
    hlina: { smrsteni: 12 },
    sit: { rozliseni: 0.35 },
    tisk: { material: 'PETG', vrstva: 0.2, uhel: 45, podlozka: 220, vyska: 200, mezera: 6, pojistka: true },
  };
  const MEZE = {
    'vzor.sirka': [3, 300], 'relief.hloubka': [0.2, 6], 'relief.ukos': [0, 45], 'relief.zaobleni': [0, 5],
    'valec.D': [8, 200], 'valec.L': [4, 600], 'valec.okraj': [0, 50], 'valec.hrana': [0, 5],
    'kruzky.plat': [1, 40], 'kruzky.sirka': [2, 40],
    'osa.d': [2, 30], 'osa.vule': [0, 1.5], 'osa.lis': [-0.3, 0.5],
    'rukojet.D': [12, 60], 'rukojet.L': [30, 200],
    'kolecko.osaD': [2, 12], 'kolecko.vule': [0, 1], 'kolecko.delka': [40, 250], 'kolecko.tl': [5, 30], 'kolecko.bocni': [0.1, 3],
    'navlek.trubka': [10, 150], 'navlek.vule': [-0.2, 2], 'navlek.stena': [1.2, 10], 'navlek.segmenty': [0, 12, 1], 'navlek.zuby': [2, 8, 1],
    'navlek.vuleZamku': [0, 1], 'navlek.zebra': [0, 8, 1],
    'deska.sirka': [0, 400], 'deska.delka': [0, 400], 'deska.tl': [1.2, 20], 'kalibrace.tl': [1.2, 10],
    'hlina.smrsteni': [0, 30], 'sit.rozliseni': [0.1, 2],
    'tisk.vrstva': [0.05, 0.4], 'tisk.uhel': [20, 75], 'tisk.podlozka': [80, 600], 'tisk.vyska': [30, 600], 'tisk.mezera': [2, 30],
  };
  const VYCTY = {
    druh: Object.keys(NAZVY.druh), diry: ['kapka', 'kruh'], 'vzor.id': VZ.SEZNAM().map(v => v.id), 'vzor.pismo': Object.keys(NAZVY.pismo),
    'relief.polarita': Object.keys(NAZVY.polarita), 'kruzky.typ': Object.keys(NAZVY.kruzky), 'osa.typ': Object.keys(NAZVY.osa),
    'rukojet.tvar': Object.keys(NAZVY.rukojet), 'kolecko.uchyt': Object.keys(NAZVY.uchyt), 'tisk.material': Object.keys(MATERIALY),
  };

  /** Předvolby: jen odchylky od výchozího projektu. Skupina = druh (první skupina Předvoleb). */
  const PREDVOLBY = [
    { id: 'rybikost', skupina: 'Váleček s rukojetmi', nazev: 'Rybí kost', popis: 'Ø 40 × 70, hloubka 1,2, kroužky na plát 5 mm', p: {} },
    { id: 'plastev', skupina: 'Váleček s rukojetmi', nazev: 'Plástev', popis: 'vystouplé stěny šestiúhelníků → v hlíně buňky',
      p: { nazev: 'Plástev', vzor: { id: 'plastev', sirka: 21, par: { pocet: 2, stena: 0.14 } }, relief: { hloubka: 1.2 } } },
    { id: 'listy', skupina: 'Váleček s rukojetmi', nazev: 'Listy', popis: 'negativ – listy se žilkami v hlíně vystoupí',
      p: { nazev: 'Listy', vzor: { id: 'listy', sirka: 35, par: { pocet: 2 } }, relief: { hloubka: 1.4, polarita: 'negativ', zaobleni: 0.4 }, valec: { D: 45 } } },
    { id: 'vlny', skupina: 'Váleček s rukojetmi', nazev: 'Vlny', popis: 'zvlněné linky napříč',
      p: { nazev: 'Vlny', vzor: { id: 'vlny', sirka: 24, otocit: true, par: { pocet: 5, zvlneni: 0.14 } }, relief: { hloubka: 1, zaobleni: 0.4 } } },
    { id: 'krajka', skupina: 'Váleček s rukojetmi', nazev: 'Krajka', popis: 'kosočtverce s kroužky a tečkami, mělká',
      p: { nazev: 'Krajka', vzor: { id: 'krajka', sirka: 24, par: { pocet: 3, cara: 0.05 } }, relief: { hloubka: 0.8, zaobleni: 0.15 }, valec: { D: 38 } } },
    { id: 'napis', skupina: 'Váleček s rukojetmi', nazev: 'Nápis', popis: 'KERAMIKA jednotahovým písmem 8 mm, zrcadlově',
      p: { nazev: 'Nápis', vzor: { id: 'napis', text: 'KERAMIKA', osa: true, par: { vyska: 8, tah: 1.4, mezera: 1.2, radkovani: 2 } }, relief: { hloubka: 1, zaobleni: 0.2 }, valec: { D: 40, L: 60 } } },
    { id: 'dlazba', skupina: 'Váleček s rukojetmi', nazev: 'Kachlová dlažba', popis: 'kachle s rámečkem a rozetou',
      p: { nazev: 'Kachle', vzor: { id: 'kachle', sirka: 21, par: { pocet: 1 } }, relief: { hloubka: 1.2, zaobleni: 0.3 } } },
    { id: 'kura', skupina: 'Váleček s rukojetmi', nazev: 'Kůra stromu', popis: 'podélné brázdy, tištěné čepy místo tyče',
      p: { nazev: 'Kůra', vzor: { id: 'kura', sirka: 42, otocit: true, par: { pocet: 9 } }, relief: { hloubka: 1.6, zaobleni: 0.5 }, osa: { typ: 'cepy', d: 10 } } },
    { id: 'navlek50', skupina: 'Návlek na váleček', nazev: 'Návlek na váleček Ø 50', popis: 'plástev, 2 segmenty se zámkem, přítlačná žebra',
      p: { nazev: 'Návlek Ø 50', druh: 'navlek', vzor: { id: 'plastev', sirka: 22, par: { pocet: 2 } }, relief: { hloubka: 1.2 }, valec: { L: 240, okraj: 0 }, kruzky: { typ: 'zadne' }, sit: { rozliseni: 0.5 } } },
    { id: 'kolecko', skupina: 'Kolečko s vidlicí', nazev: 'Kolečko na okraj', popis: 'keltský pruh Ø 30 × 12, vidlice se šroubem M4',
      p: { nazev: 'Kolečko na okraj', druh: 'kolecko', vzor: { id: 'keltsky', sirka: 12, osa: true }, relief: { hloubka: 1, zaobleni: 0.2 }, valec: { D: 30, L: 12, okraj: 0.6, hrana: 0.5 }, kruzky: { typ: 'zadne' }, sit: { rozliseni: 0.25 } } },
    { id: 'deska', skupina: 'Razítko – deska', nazev: 'Deska – rybí kost', popis: 'rozvin válečku Ø 40 naplocho, tl. 4 mm',
      p: { nazev: 'Deska rybí kost', druh: 'deska' } },
    { id: 'kalibrace', skupina: 'Kalibrace', nazev: 'Kalibrační vzorek', popis: 'hloubky 0,4–2 mm × žebra 0,8–2,4 mm s úkosem',
      p: { nazev: 'Kalibrace reliéfu', druh: 'kalibrace' } },
  ];

  /* ---------------- normalizace ---------------- */
  function normalizuj(v) {
    const r = G.normalizuj(v, { VYCHOZI, MEZE, VYCTY });
    const p = r.p, H = r.hlaseni;
    const vin = v && v.vzor && typeof v.vzor === 'object' ? v.vzor : {};
    const def = VZ.podleId(p.vzor.id), par = VZ.vychoziParametry(p.vzor.id), pin = vin.par && typeof vin.par === 'object' ? vin.par : {};
    for (const q of def.parametry) {
      if (pin[q.id] === undefined || pin[q.id] === null) continue;
      let x = G.ctiCislo(pin[q.id]);
      if (!Number.isFinite(x)) { H.push(`vzor.par.${q.id}: neplatné číslo → ${fmt(q.vych, 2)}`); continue; }
      if (q.krok >= 1) x = Math.round(x / q.krok) * q.krok;
      if (x < q.min || x > q.max) { const y = Math.min(q.max, Math.max(q.min, x)); H.push(`vzor.par.${q.id}: ${fmt(x, 2)} mimo rozsah → ${fmt(y, 2)}`); x = y; }
      par[q.id] = x;
    }
    p.vzor.par = par;
    p.vzor.text = String(p.vzor.text).slice(0, 60);
    const ob = vin.obrazek;
    p.vzor.obrazek = null;
    if (ob && typeof ob === 'object' && Number.isInteger(ob.w) && Number.isInteger(ob.h) && ob.w > 1 && ob.h > 1 && ob.w * ob.h <= 40000
      && typeof ob.d === 'string' && /^[A-Za-z0-9+/=]+$/.test(ob.d) && ob.d.length <= 60000) p.vzor.obrazek = { w: ob.w, h: ob.h, d: ob.d };
    for (const k of ['hloubky', 'zebra']) p.kalibrace[k] = String(p.kalibrace[k]).slice(0, 200);
    return r;
  }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id);
    return normalizuj(G.slij(kopie(VYCHOZI), pv ? pv.p : {})).p;
  }
  /** Seznam čísel „0,4; 0,8 1,2“ → [0.4, 0.8, 1.2] v mezích [a, b], nejvýš max položek. */
  function ctiSeznam(t, a, b, max = 8) {
    const sez = [], chyby = [];
    for (const s of String(t || '').split(/[;\s]+/).filter(Boolean)) {
      const x = G.ctiCislo(s);
      if (!Number.isFinite(x) || x < a || x > b) { chyby.push(s); continue; }
      if (!sez.some(y => Math.abs(y - x) < 1e-9)) sez.push(x);
    }
    return { seznam: sez.slice(0, max), chyby, navic: Math.max(0, sez.length - max) };
  }

  /* ---------------- odvozené veličiny ---------------- */
  const valcovy = druh => druh === 'rukojeti' || druh === 'kolecko' || druh === 'navlek';
  function odvozene(p) {
    const h = p.relief.hloubka, druh = p.druh, vz = VZ.priprav(p.vzor), o = { vz, h, druh };
    if (druh === 'navlek') {
      o.rb = (p.navlek.trubka + p.navlek.vule) / 2;
      o.D = 2 * (o.rb + p.navlek.stena + h);
    } else {
      o.D = p.valec.D;
      o.rb = druh === 'kolecko' ? (p.kolecko.osaD + p.kolecko.vule) / 2 : (p.osa.d + (p.osa.typ === 'cepy' ? p.osa.lis : p.osa.vule)) / 2;
    }
    o.R = o.D / 2; o.Rb = o.R - h; o.L = p.valec.L;
    o.stena = o.Rb - o.rb;                       // stěna pod reliéfem
    o.kruzky = valcovy(druh) && p.kruzky.typ === 'oba';
    o.Rk = o.Rb + p.kruzky.plat;
    o.C = Math.PI * o.D;                          // obvod na vrcholech reliéfu
    const w0 = vz.sirkaPrirozena || p.vzor.sirka;
    o.sirkaZadana = w0;
    o.n = Math.max(1, Math.round(o.C / w0));
    o.tileW = o.C / o.n;
    o.zmenaSirky = (o.tileW - w0) / w0;
    o.tileH0 = o.tileW * vz.pomer;
    // podélný profil a pásmo vzoru
    if (valcovy(druh)) Object.assign(o, profilValce(p, o));
    else { o.za = 0; o.zb = 0; }
    o.zona = Math.max(0, o.zb - o.za);
    if (p.vzor.osa && o.zona > 0) { o.m = Math.max(1, Math.round(o.zona / o.tileH0)); o.tileH = o.zona / o.m; }
    else { o.m = o.zona / o.tileH0; o.tileH = o.tileH0; }
    o.zmenaVysky = (o.tileH - o.tileH0) / o.tileH0;
    // segmenty návleku
    if (druh === 'navlek') {
      const zam = p.navlek.zamek, hz = Math.min(8, Math.max(4, o.L / 8));
      o.hz = hz;
      const nAuto = Math.max(1, Math.ceil((o.L + (zam ? hz : 0)) / (p.tisk.vyska - (zam ? hz : 0) - 0.5)));
      o.segmentu = p.navlek.segmenty > 0 ? p.navlek.segmenty : nAuto;
      o.Ls = o.L / o.segmentu;
      o.rt = o.rb + o.stena / 2;                      // osazení (čep) zámku
      o.rs = o.rt + p.navlek.vuleZamku;               // objímka
      o.zamek = zam && o.segmentu > 1 && o.Rb - o.rs >= 0.8 && o.rt - o.rb >= 0.9;
    } else { o.segmentu = 1; o.Ls = o.L; o.zamek = false; }
    // výpočty pro hlínu
    o.Rval = o.kruzky ? o.Rk : o.R - h / 2;             // valivý poloměr
    o.delkaOtacky = TAU * o.Rval;
    o.prokluz = o.kruzky ? (o.Rk - (o.R - h / 2)) / o.Rk : 0;
    o.plat = o.Rk - o.Rb;                               // tloušťka plátu pod válečkem s kroužky
    o.podOtiskem = o.Rk - o.R;
    const s = p.hlina.smrsteni / 100;
    o.po = { tileW: o.tileW * (1 - s), tileH: o.tileH * (1 - s), h: h * (1 - s), plat: o.plat * (1 - s), delkaOtacky: o.delkaOtacky * (1 - s) };
    o.s = 1 / Math.tan(rad(Math.max(0.5, p.relief.ukos)));          // největší sklon |∇h| (úkos boků)
    o.t = Math.tan(rad(Math.max(5, p.tisk.uhel - 3)));                // největší růst reliéfu nahoru (tisk nastojato)
    // ploché druhy
    if (druh === 'deska') {
      o.desW = p.deska.sirka > 0 ? p.deska.sirka : Math.round(o.C * 10) / 10;
      o.desL = p.deska.delka > 0 ? p.deska.delka : p.valec.L;
    }
    if (druh === 'kalibrace') o.kal = geometrieKalibrace(p);
    if (druh === 'kolecko') o.vid = geometrieVidlice(p, o);
    if (druh === 'rukojeti') o.ruk = geometrieRukojeti(p, o);
    return o;
  }

  /** Podélný profil válečku: dolní a horní konec (kroužky / zkosení), pásmo vzoru [za, zb]. */
  function profilValce(p, o) {
    const L = o.L, Rb = o.Rb, Rk = o.Rk, wk = p.kruzky.sirka, okraj = p.valec.okraj, dolni = [], horni = [];
    let z0, z1;
    if (o.kruzky) {
      const ck = Math.min(p.valec.hrana, wk * 0.35, Rk - o.rb - 0.6);
      if (ck > 0.05) { dolni.push([0, Rk - ck], [ck / KZ, Rk]); } else dolni.push([0, Rk]);
      dolni.push([wk, Rk], [wk, Rb]); z0 = wk;
      const zc = L - wk - (Rk - Rb) / KZ;
      z1 = zc;
      horni.push([zc, Rb], [zc + (Rk - Rb) / KZ, Rk]);
      if (ck > 0.05) horni.push([L - ck, Rk], [L, Rk - ck]); else horni.push([L, Rk]);
    } else {
      const cb = Math.min(p.valec.hrana, (Rb - o.rb) * 0.45);
      if (cb > 0.05) { dolni.push([0, Rb - cb], [cb / KZ, Rb]); z0 = cb / KZ; horni.push([L - cb, Rb], [L, Rb - cb]); z1 = L - cb; }
      else { dolni.push([0, Rb]); z0 = 0; horni.push([L, Rb]); z1 = L; }
    }
    return { dolni, horni, za: z0 + okraj, zb: z1 - okraj, z0, z1 };
  }
  function geometrieRukojeti(p, o) {
    const Lr = p.rukojet.L, Rr = p.rukojet.D / 2, rbh = (p.osa.d + p.osa.vule) / 2;
    const cep = p.osa.typ === 'cepy' ? { rc: p.osa.d / 2, rh: p.osa.d / 2 + 3, hh: 3, Li: Math.min(25, o.L / 2 - 2) } : null;
    if (cep) cep.Ltot = cep.hh + Lr + 1 + cep.Li;
    return { Lr, Rr, rbh, cep, tycDelka: o.L + 2 * (Lr + 1) + 2 * (0.8 * p.osa.d + 2 + 3) };
  }
  function geometrieVidlice(p, o) {
    const K = p.kolecko, d = K.osaD, a = Math.max(d + 3.6, 5), g = o.L + 2 * K.bocni, B = g + 2 * a, t = K.tl;
    const xs = -(o.Rk > o.R && o.kruzky ? o.Rk : o.R) - 2;   // dno drážky (osa v x = 0)
    return { a, g, B, t, xs, yoke: 8, xKonec: xs - 8 - K.delka, dHole1: d + K.vule, dHole2: K.uchyt === 'cep' ? d + 0.1 : d + K.vule, delkaCepu: B + 0.6, hh: 2, rh: d / 2 + 2 };
  }
  function geometrieKalibrace(p) {
    const hl = ctiSeznam(p.kalibrace.hloubky, 0.2, 6, 8), zb = ctiSeznam(p.kalibrace.zebra, 0.3, 6, 6);
    const hloubky = hl.seznam.length ? hl.seznam : [1], zebra = zb.seznam.length ? zb.seznam : [1];
    const tg = Math.tan(rad(Math.max(0.5, p.relief.ukos))) / 0.97;
    const hmax = Math.max(...hloubky);
    // pole: 3 žebra; rozteč = horní šířka + 2 × náběh boku + mezera
    const runMax = hmax * tg, wmax = Math.max(...zebra);
    const fw = Math.max(12, 3 * (wmax + 2 * runMax) + 2 * (wmax + 1) + 2), fh = 12, okraj = 3, stitekX = 13, stitekY = 7, mez = 2.5;
    const W = okraj * 2 + stitekX + hloubky.length * (fw + mez) - mez, H = okraj * 2 + stitekY + zebra.length * (fh + mez) - mez;
    return { hloubky, zebra, chyby: hl.chyby.concat(zb.chyby), fw, fh, okraj, stitekX, stitekY, mez, W, H, tg };
  }

  /* ---------------- výšková mapa ---------------- */
  /** Volba úhlopříčky čtyřúhelníku a(i,j) b(i+1,j) c(i+1,j+1) d(i,j+1): true = a–c. Vrací i větší sklon zvolených trojúhelníků. */
  function uhlopricka(a, b, c, d, dx, dy) {
    const g = (x, y) => Math.hypot(x / dx, y / dy);
    const ac = Math.max(g(b - a, c - b), g(c - d, d - a)), bd = Math.max(g(b - a, d - a), g(c - d, c - b));
    return ac <= bd ? [true, ac] : [false, bd];
  }
  function rozmaz(H, NX, NY, rx, ry, perX) {
    if (rx < 1 && ry < 1) return;
    const tmp = new Float32Array(Math.max(NX, NY));
    for (let pr = 0; pr < 2; pr++) {
      if (rx >= 1) for (let j = 0; j < NY; j++) {
        const o = j * NX;
        for (let i = 0; i < NX; i++) {
          let s = 0, n = 0;
          for (let k = -rx; k <= rx; k++) { let ii = i + k; if (perX) ii = ((ii % NX) + NX) % NX; else if (ii < 0 || ii >= NX) continue; s += H[o + ii]; n++; }
          tmp[i] = s / n;
        }
        for (let i = 0; i < NX; i++) H[o + i] = tmp[i];
      }
      if (ry >= 1) for (let i = 0; i < NX; i++) {
        for (let j = 0; j < NY; j++) {
          let s = 0, n = 0;
          for (let k = -ry; k <= ry; k++) { const jj = j + k; if (jj < 0 || jj >= NY) continue; s += H[jj * NX + i]; n++; }
          tmp[j] = s / n;
        }
        for (let j = 0; j < NY; j++) H[j * NX + i] = tmp[j];
      }
    }
  }
  /** Omezí sklon výškové mapy (jen snižuje): |Δ| ≤ s·d v osách, každý čtyřúhelník má úhlopříčku se sklonem trojúhelníků ≤ s;
      pojistka t: h(j+1) ≤ h(j) + t·dy (reliéf roste nahoru nejvýš o tg převisu). */
  function omezSklon(H, NX, NY, dx, dy, s, perX, t) {
    const sx = Number.isFinite(s) ? s * 0.985 : Infinity, ax = sx * dx, ay = sx * dy, ty = t ? t * dy : Infinity;
    const qx = ax / Math.SQRT2, qy = ay / Math.SQRT2, EPS = 1e-5;   // Float32: zaokrouhlení nesmí točit smyčku
    for (let it = 0; it < 60; it++) {
      let zmena = false;
      if (Number.isFinite(ax)) {
        for (let j = 0; j < NY; j++) {
          const o = j * NX;
          for (let k = 0; k < (perX ? 2 : 1); k++) {
            for (let i = 1; i < NX; i++) { const m = H[o + i - 1] + ax; if (H[o + i] > m + EPS) { H[o + i] = m; zmena = true; } }
            if (perX) { const m = H[o + NX - 1] + ax; if (H[o] > m + EPS) { H[o] = m; zmena = true; } }
            for (let i = NX - 2; i >= 0; i--) { const m = H[o + i + 1] + ax; if (H[o + i] > m + EPS) { H[o + i] = m; zmena = true; } }
            if (perX) { const m = H[o] + ax; if (H[o + NX - 1] > m + EPS) { H[o + NX - 1] = m; zmena = true; } }
          }
        }
        for (let i = 0; i < NX; i++) {
          for (let j = 1; j < NY; j++) { const m = H[(j - 1) * NX + i] + ay; if (H[j * NX + i] > m + EPS) { H[j * NX + i] = m; zmena = true; } }
          for (let j = NY - 2; j >= 0; j--) { const m = H[(j + 1) * NX + i] + ay; if (H[j * NX + i] > m + EPS) { H[j * NX + i] = m; zmena = true; } }
        }
      }
      if (Number.isFinite(ty)) for (let i = 0; i < NX; i++) for (let j = 1; j < NY; j++) {
        const m = H[(j - 1) * NX + i] + ty; if (H[j * NX + i] > m + EPS) { H[j * NX + i] = m; zmena = true; }
      }
      // čtyřúhelníky, kde ani jedna úhlopříčka nedá sklon ≤ s: snížit nejvyšší roh
      if (Number.isFinite(sx)) {
        const NI = perX ? NX : NX - 1;
        for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NI; i++) {
          const i1 = (i + 1) % NX, ia = j * NX + i, ib = j * NX + i1, ic = (j + 1) * NX + i1, id = (j + 1) * NX + i;
          const [, g] = uhlopricka(H[ia], H[ib], H[ic], H[id], dx, dy);
          if (g <= sx * 1.0001) continue;
          // rohy od nejvyššího: první, který má k sousedovi ve čtyřúhelníku (v ose x / y) větší rozdíl než s·d/√2, se sníží
          // (při rozdílech ≤ s·d/√2 v obou osách má každý trojúhelník sklon ≤ s)
          const rohy = [ia, ib, ic, id].sort((p1, p2) => H[p2] - H[p1]);
          for (const k of rohy) {
            const nx = k === ia ? ib : k === ib ? ia : k === ic ? id : ic, ny = k === ia ? id : k === ib ? ic : k === ic ? ib : ia;
            const m = Math.min(H[nx] + qx, H[ny] + qy);
            if (H[k] > m + EPS) { H[k] = m; zmena = true; break; }
          }
        }
      }
      if (!zmena) break;
    }
  }

  /** Výšková mapa reliéfu válce: sloupce i = úhel θ = 2πi/NT, řádky j = z (j = 0 a NZ−1 jsou okraje pásma, h = 0). */
  function mapaValce(p, o, volby = {}) {
    let res = volby.rozliseni || p.sit.rozliseni, NT, NZ, za, zb, dz, zvetseno = false;
    const L = o.L, nSeg = o.segmentu || 1, Ls = L / nSeg;
    for (let k = 0; k < 6; k++) {
      NT = Math.min(3600, o.n * Math.max(6, Math.ceil(o.tileW / res)));
      const dzg = Ls / Math.max(1, Math.round(Ls / res));   // mřížka podél osy ukotvená v z = 0 (hranice segmentů = řádky)
      za = Math.ceil(o.za / dzg - 1e-9) * dzg; zb = Math.floor(o.zb / dzg + 1e-9) * dzg; dz = dzg;
      NZ = Math.max(0, Math.round((zb - za) / dz) + 1);
      if (NT * NZ <= MAX_BODU) break;
      res *= Math.sqrt(NT * NZ / MAX_BODU) * 1.02; zvetseno = true;
    }
    const m = { NT, NZ, za, zb, dz, rozliseni: res, zvetseno, Rb: o.Rb, h: o.h, n: o.n };
    m.ds = 2 * o.Rb * Math.sin(Math.PI / NT);
    if (NZ < 3) { m.data = new Float32Array(0); m.hmax = 0; m.NZ = 0; return m; }
    const H = new Float32Array(NT * NZ), F = o.vz.f, pol = p.relief.polarita === 'pozitiv', hh = o.h;
    const U = new Float64Array(NT);
    for (let i = 0; i < NT; i++) U[i] = fr(-i * o.n / NT);                 // zrcadlově: otisk v hlíně se čte správně
    const zmid = (za + zb) / 2;
    const vOd = z => (p.vzor.osa ? (z - za) / ((zb - za) / Math.max(1, Math.round((zb - za) / o.tileH0))) : (z - zmid) / o.tileH + 0.5);
    for (let j = 1; j < NZ - 1; j++) {
      const v = fr(vOd(za + j * dz)), r0 = j * NT;
      for (let i = 0; i < NT; i++) { const f = F(U[i], v); H[r0 + i] = hh * (pol ? f : 1 - f); }
    }
    rozmaz(H, NT, NZ, Math.round(p.relief.zaobleni / m.ds), Math.round(p.relief.zaobleni / dz), true);
    for (let i = 0; i < NT; i++) { H[i] = 0; H[(NZ - 1) * NT + i] = 0; }
    omezSklon(H, NT, NZ, m.ds, dz, p.relief.ukos > 0 ? o.s : Infinity, true, p.tisk.pojistka ? o.t : 0);
    let hmax = 0; for (let k = 0; k < H.length; k++) if (H[k] > hmax) hmax = H[k];
    m.data = H; m.hmax = hmax;
    return m;
  }
  /** Výška vzoru (před úkosem a zaoblením) v bodě válce – pro kontrolu bezešvosti: θ v radiánech, z v mm. */
  function vyskaVzoru(p, o, theta, z) {
    const f = o.vz.f(fr(-theta / TAU * o.n), fr(p.vzor.osa ? (z - o.za) / o.tileH : (z - (o.za + o.zb) / 2) / o.tileH + 0.5));
    return o.h * (p.relief.polarita === 'pozitiv' ? f : 1 - f);
  }

  /* ---------------- sítě ---------------- */
  function pridejRadu(R, z, r) {
    const l = R[R.length - 1];
    if (l && Math.abs(l.z - z) < 1e-9 && typeof l.r === 'number' && typeof r === 'number' && Math.abs(l.r - r) < 1e-9) return;
    R.push({ z, r });
  }
  /** Rotační těleso z řad profilu: V = vnější řady [{z, r}] (r číslo nebo pole NT poloměrů), N = vnitřní řady (díra) nebo null (plné). */
  function sitRotacni(V, N, NT, ds) {
    const nv = V.length, nn = N ? N.length : 0, plne = !N;
    const P = new Float32Array(((nv + nn) * NT + (plne ? 2 : 0)) * 3);
    const cs = new Float64Array(NT), sn = new Float64Array(NT);
    for (let i = 0; i < NT; i++) { cs[i] = Math.cos(TAU * i / NT); sn[i] = Math.sin(TAU * i / NT); }
    let k = 0;
    const rR = (row, i) => (typeof row.r === 'number' ? row.r : row.r[i]);
    for (const row of V.concat(N || [])) for (let i = 0; i < NT; i++) { const r = rR(row, i); P[k++] = r * cs[i]; P[k++] = r * sn[i]; P[k++] = row.z; }
    const c0 = (nv + nn) * NT;
    if (plne) { P[k++] = 0; P[k++] = 0; P[k++] = V[0].z; P[k++] = 0; P[k++] = 0; P[k++] = V[nv - 1].z; }
    const I = new Uint32Array(((nv - 1) * NT * 2 + Math.max(0, nn - 1) * NT * 2 + 2 * NT * (plne ? 1 : 2)) * 3);
    let t = 0;
    const tri = (a, b, c) => { I[t++] = a; I[t++] = b; I[t++] = c; };
    for (let j = 0; j < nv - 1; j++) {
      const A = V[j], B = V[j + 1], dz = B.z - A.z, pole = typeof A.r !== 'number' || typeof B.r !== 'number';
      for (let i = 0; i < NT; i++) {
        const i1 = (i + 1) % NT, a = j * NT + i, b = j * NT + i1, c = (j + 1) * NT + i1, d = (j + 1) * NT + i;
        const ac = pole && dz > 1e-9 ? uhlopricka(rR(A, i), rR(A, i1), rR(B, i1), rR(B, i), ds, dz)[0] : true;
        if (ac) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); }
      }
    }
    for (let j = 0; j < nn - 1; j++) for (let i = 0; i < NT; i++) {
      const i1 = (i + 1) % NT, o = nv * NT, a = o + j * NT + i, b = o + j * NT + i1, c = o + (j + 1) * NT + i1, d = o + (j + 1) * NT + i;
      tri(a, c, b); tri(a, d, c);
    }
    const top = (nv - 1) * NT;
    if (plne) {
      for (let i = 0; i < NT; i++) { const i1 = (i + 1) % NT; tri(c0, i1, i); tri(c0 + 1, top + i, top + i1); }
    } else {
      const n0 = nv * NT, nTop = (nv + nn - 1) * NT;
      for (let i = 0; i < NT; i++) {
        const i1 = (i + 1) % NT;
        tri(i, n0 + i, n0 + i1); tri(i, n0 + i1, i1);
        tri(top + i, nTop + i1, nTop + i); tri(top + i, top + i1, nTop + i1);
      }
    }
    return { poz: P, idx: I };
  }
  /** Deska s výškovou mapou nahoře: H (NX × NY) nad rovinou z0, svislé boky, dno z = 0. */
  function sitDesky(H, NX, NY, dx, dy, z0) {
    const per = [];
    for (let i = 0; i < NX; i++) per.push([i, 0]);
    for (let j = 1; j < NY; j++) per.push([NX - 1, j]);
    for (let i = NX - 2; i >= 0; i--) per.push([i, NY - 1]);
    for (let j = NY - 2; j >= 1; j--) per.push([0, j]);
    const np = per.length, nTop = NX * NY;
    const P = new Float32Array((nTop + np + 1) * 3);
    let k = 0;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { P[k++] = i * dx; P[k++] = j * dy; P[k++] = z0 + H[j * NX + i]; }
    for (const [i, j] of per) { P[k++] = i * dx; P[k++] = j * dy; P[k++] = 0; }
    P[k++] = (NX - 1) * dx / 2; P[k++] = (NY - 1) * dy / 2; P[k++] = 0;
    const I = new Uint32Array(((NX - 1) * (NY - 1) * 2 + np * 3) * 3);
    let t = 0;
    const tri = (a, b, c) => { I[t++] = a; I[t++] = b; I[t++] = c; };
    for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
      const a = j * NX + i, b = a + 1, c = a + NX + 1, d = a + NX;
      if (uhlopricka(H[a], H[b], H[c], H[d], dx, dy)[0]) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); }
    }
    const cB = nTop + np;
    for (let q = 0; q < np; q++) {
      const q1 = (q + 1) % np, Tq = per[q][1] * NX + per[q][0], Tq1 = per[q1][1] * NX + per[q1][0], Bq = nTop + q, Bq1 = nTop + q1;
      tri(Bq, Bq1, Tq1); tri(Bq, Tq1, Tq); tri(cB, Bq1, Bq);
    }
    return { poz: P, idx: I };
  }

  /** Řady vnějšího profilu válce s reliéfem (globální z). */
  function radyValce(o, mapa) {
    const V = [];
    for (const [z, r] of o.dolni) pridejRadu(V, z, r);
    if (mapa.NZ >= 3) {
      pridejRadu(V, mapa.za, o.Rb);
      for (let j = 1; j < mapa.NZ - 1; j++) {
        const r = new Float32Array(mapa.NT), r0 = j * mapa.NT;
        for (let i = 0; i < mapa.NT; i++) r[i] = o.Rb + mapa.data[r0 + i];
        V.push({ z: mapa.za + j * mapa.dz, r });
      }
      pridejRadu(V, mapa.zb, o.Rb);
    }
    for (const [z, r] of o.horni) pridejRadu(V, z, r);
    return V;
  }
  /** Výřez řad v rozsahu [z0, z1] posunutý do z0 = 0 (hranice: v pásmu přesně na řádku, mimo něj lineárně). */
  function vyrez(V, z0, z1) {
    const out = [], eps = 1e-6;
    const naZ = (z, dolni) => {
      const stejne = V.filter(r => Math.abs(r.z - z) < eps);
      if (stejne.length) return dolni ? stejne[stejne.length - 1] : stejne[0];
      for (let j = 0; j < V.length - 1; j++) if (V[j].z < z && V[j + 1].z > z) {
        const t = (z - V[j].z) / (V[j + 1].z - V[j].z), a = V[j].r, b = V[j + 1].r;
        if (typeof a === 'number' && typeof b === 'number') return { z, r: a + (b - a) * t };
        const n = typeof a === 'number' ? b.length : a.length, r = new Float32Array(n);
        for (let i = 0; i < n; i++) { const x = typeof a === 'number' ? a : a[i], y = typeof b === 'number' ? b : b[i]; r[i] = x + (y - x) * t; }
        return { z, r };
      }
      return V[0];
    };
    const zac = naZ(z0, true);
    out.push({ z: 0, r: zac.r });
    for (const r of V) if (r.z > z0 + eps && r.z < z1 - eps) out.push({ z: r.z - z0, r: r.r });
    const kon = naZ(z1, false);
    out.push({ z: z1 - z0, r: kon.r });
    return out;
  }

  /* ---------------- stavba ---------------- */
  /** Síť → manifold (+ booleany) → síť pro náhled a export (svaření shodných vrcholů, kontrola těles). */
  function doManifoldu(w, kk, s) {
    const { Manifold: M, Mesh } = w;
    return kk(new M(new Mesh({ numProp: 3, vertProperties: s.poz, triVerts: s.idx })));
  }
  function sit(kk, m0, jmeno, nazev, barva, zjednodusit = true) {
    const m = zjednodusit ? kk(m0.simplify(1e-4)) : m0;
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
    return { jmeno, nazev, poz, idx: ix, objem: m.volume(), barva, otocit: false, teles, ks: 1 };
  }
  /** Jednoduché rotační těleso z bodů profilu [[z, r]…] (+ díra rb, nebo plné). */
  function rotacni(body, rb, NT, zTop) {
    const V = [];
    for (const [z, r] of body) pridejRadu(V, z, r);
    const N = rb > 0 ? [{ z: V[0].z, r: rb }, { z: V[V.length - 1].z, r: rb }] : null;
    return sitRotacni(V, N, NT, 1);
  }
  const segmentyKruhu = r => Math.max(24, Math.min(160, Math.ceil(TAU * r / 0.8)));

  function postav(w, p, volby = {}) {
    const t0 = Date.now(), o = volby.o || odvozene(p);
    const { Manifold: M, CrossSection: CS } = w;
    const smaz = [];
    const kk = x => { smaz.push(x); return x; };
    try {
      const dily = [];
      let mapa = null;
      if (valcovy(p.druh)) {
        mapa = mapaValce(p, o);
        const V = radyValce(o, mapa), NT = mapa.NT;
        if (p.druh === 'navlek') dily.push(...postavNavlek(w, kk, p, o, V, NT, mapa));
        else {
          const N = [{ z: 0, r: o.rb }, { z: o.L, r: o.rb }];
          const s = sitRotacni(V, N, NT, mapa.ds);
          const nz = p.druh === 'kolecko' ? 'Kolečko' : 'Váleček';
          dily.push(sit(kk, doManifoldu(w, kk, s), p.druh === 'kolecko' ? 'kolecko' : 'valec', `${nz} Ø ${fmt(o.D, 1)} × ${fmt(o.L, 1)}`, BARVY.valec));
        }
        if (p.druh === 'rukojeti') dily.push(...postavRukojeti(w, kk, p, o));
        if (p.druh === 'kolecko') dily.push(...postavVidlici(w, kk, p, o, CS, M));
      } else if (p.druh === 'deska') {
        mapa = mapaDesky(p, o);
        const s = sitDesky(mapa.data, mapa.NX, mapa.NY, mapa.dx, mapa.dy, p.deska.tl);
        dily.push(sit(kk, doManifoldu(w, kk, s), 'deska', `Deska ${fmt(o.desW, 0)} × ${fmt(o.desL, 0)}`, BARVY.deska));
      } else {
        mapa = mapaKalibrace(p, o);
        const s = sitDesky(mapa.data, mapa.NX, mapa.NY, mapa.dx, mapa.dy, p.kalibrace.tl);
        dily.push(sit(kk, doManifoldu(w, kk, s), 'kalibrace', `Kalibrační vzorek ${fmt(o.kal.W, 0)} × ${fmt(o.kal.H, 0)}`, BARVY.kalibrace));
      }
      return { dily, o, mapa, cas: Date.now() - t0 };
    } finally {
      for (const x of smaz) { try { x.delete(); } catch (e) { /* už uvolněno */ } }
    }
  }

  function postavRukojeti(w, kk, p, o) {
    const g = o.ruk, Lr = g.Lr, Rr = g.Rr, NT = segmentyKruhu(Rr), out = [];
    const c = Math.min(1, Rr - g.rbh - 1), body = [[0, Rr * 0.94 - c], [c / KZ, Rr * 0.94]];
    const nB = p.rukojet.tvar === 'soudek' ? 10 : 1;
    for (let k = 1; k < nB; k++) { const t = k / nB, z = c / KZ + (Lr - c / KZ - 1.5) * t; body.push([z, p.rukojet.tvar === 'soudek' ? Rr * (0.94 + 0.06 * Math.sin(Math.PI * t)) : Rr * 0.94]); }
    body.push([Lr - 1.5, Rr * 0.94], [Lr, Rr * 0.94 - 1.5]);
    if (p.rukojet.tvar !== 'soudek') for (const b of body) b[1] = b[1] / 0.94;
    const s = rotacni(body, g.rbh, NT);
    const ruk = sit(kk, doManifoldu(w, kk, s), 'rukojet', `Rukojeť Ø ${fmt(p.rukojet.D, 0)} × ${fmt(Lr, 0)}`, BARVY.rukojet);
    ruk.ks = 2; out.push(ruk);
    if (g.cep) {
      const q = g.cep, nt = segmentyKruhu(q.rh), ch = 0.5;
      const body2 = [[0, q.rh - ch], [ch / KZ, q.rh], [q.hh, q.rh], [q.hh, q.rc], [q.Ltot - 0.6, q.rc], [q.Ltot, q.rc - 0.6]];
      const cep = sit(kk, doManifoldu(w, kk, rotacni(body2, 0, nt)), 'cep', `Čep Ø ${fmt(2 * q.rc, 1)} × ${fmt(q.Ltot, 0)}`, BARVY.cep);
      cep.ks = 2; out.push(cep);
    }
    return out;
  }

  function postavVidlici(w, kk, p, o, CS, M) {
    const g = o.vid, out = [], t = g.t, d = p.kolecko.osaD;
    const kruh = (r, x, y) => kk(kk(CS.circle(r, segmentyKruhu(r))).translate([x, y]));
    const obd = (x0, y0, x1, y1) => kk(new CS([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], 'Positive'));
    const yIn = g.g / 2, yOut = g.B / 2, ym = (yIn + yOut) / 2, rr = Math.min(9, g.B / 2);
    const rukojet = kk(CS.hull([obd(g.xs - g.yoke, -yOut, g.xs, yOut), kruh(rr, g.xKonec + rr, 0)]));
    const ramena = [obd(g.xs - 0.5, yIn, 0, yOut), obd(g.xs - 0.5, -yOut, 0, -yIn), kruh(g.a / 2, 0, ym), kruh(g.a / 2, 0, -ym)];
    const obrys = kk(CS.union([rukojet].concat(ramena)));
    let teleso = kk(obrys.extrude(t));
    // díry pro osu: vodorovně podél y ve výšce t/2 (kapka se špičkou nahoru)
    const kapka = p.diry !== 'kruh';
    const dira = (dd, y0, y1) => {
      const cs = kk(new CS([G.obrysDiry(dd / 2, segmentyKruhu(dd / 2), kapka)], 'Positive'));
      // rovina obrysu (x, y) → svět (x, z); vysunutí podél −y
      return kk(kk(kk(cs.extrude(y1 - y0)).rotate([90, 0, 0])).translate([0, y1, t / 2]));
    };
    teleso = kk(M.difference([teleso, dira(g.dHole1, -yOut - 1, -yIn + 0.01), dira(g.dHole2, yIn - 0.01, yOut + 1)]));
    out.push(sit(kk, teleso, 'vidlice', `Vidlice s rukojetí ${fmt(-g.xKonec + g.a / 2, 0)} mm`, BARVY.vidlice));
    if (p.kolecko.uchyt === 'cep') {
      const nt = segmentyKruhu(g.rh), body = [[0, g.rh - 0.4], [0.4 / KZ, g.rh], [g.hh, g.rh], [g.hh, d / 2], [g.hh + g.delkaCepu - 0.5, d / 2], [g.hh + g.delkaCepu, d / 2 - 0.5]];
      out.push(sit(kk, doManifoldu(w, kk, rotacni(body, 0, nt)), 'cep', `Čep Ø ${fmt(d, 1)} × ${fmt(g.hh + g.delkaCepu, 0)}`, BARVY.cep));
    }
    return out;
  }

  function postavNavlek(w, kk, p, o, V, NT, mapa) {
    const { Manifold: M, CrossSection: CS } = w;
    const out = [], n = o.segmentu, Ls = o.Ls, N = p.navlek, vz = N.vuleZamku, hz = o.hz, g = 0.3;
    const rin = o.rb, rt = o.rt, rs = o.rs, rtop = rin + 0.5;
    const hCone = (rs - rin) / KZ;
    for (let k = 0; k < n; k++) {
      const z0 = k * Ls, z1 = (k + 1) * Ls;
      const Vk = vyrez(V, z0, z1);
      const dolniZamek = o.zamek && k > 0, horniZamek = o.zamek && k < n - 1;
      let zTop = Ls;
      if (horniZamek) {
        const zt = Ls + hz - g + (rt - rtop) / KZ;
        pridejRadu(Vk, Ls, rt); pridejRadu(Vk, Ls + hz - g, rt); pridejRadu(Vk, zt, rtop);
        zTop = zt;
      }
      const Nk = [];
      if (dolniZamek) { Nk.push({ z: 0, r: rs }, { z: hz, r: rs }, { z: hz + hCone, r: rin }); } else Nk.push({ z: 0, r: rin });
      Nk.push({ z: zTop, r: rin });
      let m = doManifoldu(w, kk, sitRotacni(Vk, Nk, NT, mapa.ds));
      const pridat = [], ubrat = [];
      const kvadr = (x0, x1, sy, z0_, z1_, uhel) => kk(kk(kk(M.cube([x1 - x0, sy, z1_ - z0_])).translate([x0, -sy / 2, z0_])).rotate([0, 0, uhel]));
      if (dolniZamek || horniZamek) for (let q = 0; q < N.zuby; q++) {
        const uhel = 360 * q / N.zuby, sir = q === 0 ? 6 : 3;           // první zub dvojitý = jediná poloha (vzor navazuje)
        if (dolniZamek) pridat.push(kvadr(rin + 0.4, rs + 0.3, sir, 0, hz - 0.3, uhel));
        if (horniZamek) ubrat.push(kvadr(rin - 1, rt + 0.6, sir + 2 * vz, Ls - 0.2, zTop + 1, uhel));
      }
      if (N.zebra > 0) {
        const zz0 = dolniZamek ? hz + hCone + 0.5 : 0, zz1 = Ls - 0.5, r0 = rin - (N.vule / 2 + 0.15), r1 = rin + 0.3;
        if (zz1 - zz0 > 4) for (let q = 0; q < N.zebra; q++) {
          const uhel = 180 / N.zebra + 360 * q / N.zebra;
          const pr = [[r1, zz0], [r1, zz1], [r0, zz1], [r0, zz0 + 1.2 * (r1 - r0)]];
          if (zz0 === 0) pr[3] = [r0, 0];
          const cs = kk(new CS([pr], 'Positive'));
          pridat.push(kk(kk(kk(cs.extrude(1.2)).translate([0, 0, -0.6])).rotate([90, 0, uhel])));
        }
      }
      if (pridat.length) m = kk(M.union([m].concat(pridat)));
      if (ubrat.length) m = kk(M.difference([m].concat(ubrat)));
      const d = sit(kk, m, n > 1 ? `segment${k + 1}` : 'navlek', n > 1 ? `Segment ${k + 1}/${n} (${fmt(Ls, 0)} mm)` : `Návlek Ø ${fmt(o.D, 1)} × ${fmt(o.L, 0)}`, BARVY.navlek);
      d.info = { k, z0 };
      out.push(d);
    }
    return out;
  }

  /** Výšková mapa razítka-desky: x = délka válce (rozvin obvodu), y = osa; vzor zrcadlově (otisk se čte správně). */
  function mapaDesky(p, o) {
    let res = p.sit.rozliseni, NX, NY;
    for (let k = 0; k < 6; k++) { NX = Math.round(o.desW / res) + 1; NY = Math.round(o.desL / res) + 1; if (NX * NY <= MAX_BODU) break; res *= Math.sqrt(NX * NY / MAX_BODU) * 1.02; }
    const dx = o.desW / (NX - 1), dy = o.desL / (NY - 1), H = new Float32Array(NX * NY), F = o.vz.f, pol = p.relief.polarita === 'pozitiv';
    const tileH = p.vzor.osa ? o.desL / Math.max(1, Math.round(o.desL / o.tileH0)) : o.tileH0;
    for (let j = 0; j < NY; j++) { const v = fr(j * dy / tileH); for (let i = 0; i < NX; i++) { const f = F(fr(-i * dx / o.tileW), v); H[j * NX + i] = o.h * (pol ? f : 1 - f); } }
    rozmaz(H, NX, NY, Math.round(p.relief.zaobleni / dx), Math.round(p.relief.zaobleni / dy), false);
    omezSklon(H, NX, NY, dx, dy, p.relief.ukos > 0 ? o.s : Infinity, false, 0);
    let hmax = 0; for (const x of H) if (x > hmax) hmax = x;
    return { NX, NY, dx, dy, data: H, hmax, rozliseni: res, zvetseno: res > p.sit.rozliseni * 1.001, h: o.h };
  }
  /** Výšková mapa kalibračního vzorku: sloupce = hloubky, řádky = šířky žeber (horní plocha), štítky vyryté 0,4 mm. */
  function mapaKalibrace(p, o) {
    const K = o.kal, res = Math.min(0.2, p.sit.rozliseni);
    const NX = Math.round(K.W / res) + 1, NY = Math.round(K.H / res) + 1, dx = K.W / (NX - 1), dy = K.H / (NY - 1);
    const H = new Float32Array(NX * NY);
    const x0 = K.okraj + K.stitekX, y0 = K.okraj;   // pole odspodu; štítky hloubek nahoře, šířek vlevo
    for (let c = 0; c < K.hloubky.length; c++) for (let r = 0; r < K.zebra.length; r++) {
      const hd = K.hloubky[c], wz = K.zebra[r], run = hd * K.tg, roz = wz + 2 * run + Math.max(1.2, wz + 0.8);
      const fx0 = x0 + c * (K.fw + K.mez), fy0 = y0 + (K.zebra.length - 1 - r) * (K.fh + K.mez);
      const i0 = Math.max(0, Math.floor(fx0 / dx)), i1 = Math.min(NX - 1, Math.ceil((fx0 + K.fw) / dx));
      const j0 = Math.max(0, Math.floor(fy0 / dy)), j1 = Math.min(NY - 1, Math.ceil((fy0 + K.fh) / dy));
      const xs = [-roz, 0, roz].map(q => fx0 + K.fw / 2 + q);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = i * dx, y = j * dy;
        let hh = 0;
        for (const xc of xs) {
          const across = hd - Math.max(0, Math.abs(x - xc) - wz / 2) / K.tg;
          const along = hd - Math.max(0, Math.max(fy0 + 1 + run - y, y - (fy0 + K.fh - 1 - run))) / K.tg;
          hh = Math.max(hh, Math.min(across, along));
        }
        if (hh > H[j * NX + i]) H[j * NX + i] = hh;
      }
    }
    // vyryté štítky (jednotahové písmo, drážka 0,4 mm)
    const ryhy = [];
    const stitek = (txt, cx, cy, vys) => { const t = PISMO.text(txt, vys); for (const l of t.cary) for (let q = 1; q < l.length; q++) ryhy.push([cx - t.sirka / 2 + l[q - 1][0], cy - vys / 2 + l[q - 1][1], cx - t.sirka / 2 + l[q][0], cy - vys / 2 + l[q][1]]); };
    K.hloubky.forEach((hd, c) => stitek(fmt(hd, 1), x0 + c * (K.fw + K.mez) + K.fw / 2, K.H - K.okraj - K.stitekY / 2, 3.2));
    K.zebra.forEach((wz, r) => stitek(fmt(wz, 1), K.okraj + K.stitekX / 2, y0 + (K.zebra.length - 1 - r) * (K.fh + K.mez) + K.fh / 2, 3.2));
    const sirRyhy = 0.6, hlRyhy = 0.4;
    for (const [ax, ay, bx, by] of ryhy) {
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - 1) / dx)), i1 = Math.min(NX - 1, Math.ceil((Math.max(ax, bx) + 1) / dx));
      const j0 = Math.max(0, Math.floor((Math.min(ay, by) - 1) / dy)), j1 = Math.min(NY - 1, Math.ceil((Math.max(ay, by) + 1) / dy));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = i * dx, y = j * dy, ux = bx - ax, uy = by - ay, l = ux * ux + uy * uy;
        const tt = l > 1e-12 ? Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / l)) : 0;
        if (Math.hypot(x - ax - tt * ux, y - ay - tt * uy) < sirRyhy / 2) H[j * NX + i] = Math.min(H[j * NX + i], -hlRyhy);
      }
    }
    omezSklon(H, NX, NY, dx, dy, p.relief.ukos > 0 ? o.s : Infinity, false, 0);
    let hmax = 0; for (const x of H) if (x > hmax) hmax = x;
    return { NX, NY, dx, dy, data: H, hmax, rozliseni: res, zvetseno: false, h: Math.max(...K.hloubky) };
  }

  /* ---------------- otisk v hlíně ---------------- */
  /** Výšková mapa otisku v plátu (pohled shora na hlínu): {w, h, data (výška hlíny 0…hloubka), mmX, mmY}. Válec: jedna otáčka. */
  function otisk(model) {
    const m = model.mapa, o = model.o;
    if (!m) return null;
    if (m.NT) {
      if (m.NZ < 3) return null;
      const w = m.NT, h = m.NZ, data = new Float32Array(w * h);
      for (let j = 0; j < h; j++) for (let c = 0; c < w; c++) { const i = (w - c) % w; data[(h - 1 - j) * w + c] = o.h - m.data[j * w + i]; }
      return { w, h, data, mmX: o.C / w, mmY: m.dz, hloubka: o.h, valec: true };
    }
    const w = m.NX, h = m.NY, data = new Float32Array(w * h), hl = m.h;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) data[(h - 1 - j) * w + (w - 1 - i)] = Math.max(0, hl - m.data[j * w + i]);
    return { w, h, data, mmX: m.dx, mmY: m.dy, hloubka: hl, valec: false };
  }

  /* ---------------- tisk a sestava ---------------- */
  function kusy(model, p) {
    const vse = [];
    for (const d of model.dily) for (let i = 0; i < (d.ks || 1); i++) vse.push(Object.assign({}, d, { nazev: d.nazev + (d.ks > 1 ? ` (${i + 1})` : '') }));
    return G.tiskoveRozlozeni(vse, 1, p.tisk.mezera, p.tisk.podlozka);
  }
  const tiskovaPoloha = d => G.tiskoveRozlozeni([d], 1, 6, 1000)[0];
  /** Transformace vrcholů funkcí (x, y, z) → [x', y', z'] (vlastní otočení – vždy s determinantem +1). */
  function transformuj(d, fn) {
    const P = new Float32Array(d.poz.length);
    for (let i = 0; i < P.length; i += 3) { const q = fn(d.poz[i], d.poz[i + 1], d.poz[i + 2]); P[i] = q[0]; P[i + 1] = q[1]; P[i + 2] = q[2]; }
    return Object.assign({}, d, { poz: P });
  }
  const valecSite = (r, z0, z1, barva, nazev) => Object.assign(rotacni([[z0, r], [z1, r]], 0, segmentyKruhu(r)), { barva, nazev, nakup: true });
  /** Sestava v poloze použití: váleček vodorovně (osa x), rukojeti, tyč / čepy; kolečko ve vidlici; návlek na trubce. */
  function sestava(p, model) {
    const o = model.o, dily = [], navic = [];
    const najdi = j => model.dily.find(d => d.jmeno === j);
    if (p.druh === 'rukojeti') {
      const R = Math.max(o.R, o.kruzky ? o.Rk : 0), L = o.L, g = o.ruk, zv = R;
      const naOsu = (d, x0) => transformuj(d, (x, y, z) => [z + x0, y, -x + zv]);
      dily.push(naOsu(najdi('valec'), -L / 2));
      const ruk = najdi('rukojet');
      dily.push(naOsu(ruk, -L / 2 - 1 - g.Lr), naOsu(ruk, L / 2 + 1));
      if (g.cep) {
        const c = najdi('cep'), q = g.cep;
        dily.push(naOsu(c, -L / 2 + q.Li - q.Ltot));
        dily.push(transformuj(c, (x, y, z) => [L / 2 - q.Li + q.Ltot - z, y, x + zv]));
      } else {
        const t = valecSite(p.osa.d / 2, 0, g.tycDelka, BARVY.nakup, 'Tyč');
        navic.push(transformuj(t, (x, y, z) => [z - g.tycDelka / 2, y, -x + zv]));
        for (const s of [-1, 1]) {
          const mat = valecSite(p.osa.d * 0.9, 0, 0.8 * p.osa.d, BARVY.nakup, 'Matice'), x0 = s > 0 ? L / 2 + 1 + g.Lr + 1.5 : -L / 2 - 1 - g.Lr - 1.5 - 0.8 * p.osa.d;
          navic.push(transformuj(mat, (x, y, z) => [z + x0, y, -x + zv]));
        }
      }
    } else if (p.druh === 'kolecko') {
      const f = najdi('vidlice'), k = najdi('kolecko'), v = o.vid;
      dily.push(f);
      dily.push(transformuj(k, (x, y, z) => [x, z - o.L / 2, -y + v.t / 2]));
      const c = najdi('cep');
      if (c) dily.push(transformuj(c, (x, y, z) => [x, z - v.B / 2 - v.hh, -y + v.t / 2]));
      else { const s = valecSite(p.kolecko.osaD / 2, 0, v.B + 6, BARVY.nakup, 'Šroub'); navic.push(transformuj(s, (x, y, z) => [x, z - v.B / 2 - 3, -y + v.t / 2])); }
    } else if (p.druh === 'navlek') {
      const R = o.R, L = o.L;
      for (const d of model.dily) { const x0 = (d.info ? d.info.z0 : 0) - L / 2; dily.push(transformuj(d, (x, y, z) => [z + x0, y, -x + R])); }
      const t = valecSite(p.navlek.trubka / 2, 0, L + 80, BARVY.trubka, 'Váleček / trubka');
      navic.push(transformuj(t, (x, y, z) => [z - L / 2 - 40, y, -x + R]));
    } else dily.push(...model.dily);
    return { dily, navic };
  }

  /* ---------------- kontroly ---------------- */
  function kontroly(p, oo) {
    const o = oo || odvozene(p), H = [], h = p.relief.hloubka;
    const hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole ? [].concat(pole) : [], oprava });
    const vz = o.vz.def;
    if (vz.text && !VZ.znakyPisma(p.vzor.text).trim()) hl('chyba', 'Nápis je prázdný nebo nemá znaky jednotahového písma (velká písmena bez diakritiky, číslice).', 'vzor.text');
    if (vz.obrazek && !p.vzor.obrazek) hl('varovani', 'Vzor „Vlastní obrázek“ zatím nemá obrázek – načtěte ho tlačítkem 📂 Obrázek (povrch je hladký).', 'vzor.id');
    if (valcovy(p.druh)) {
      const poleD = p.druh === 'navlek' ? 'navlek.stena' : 'valec.D';
      if (o.stena < 1.2) hl('chyba', `Stěna pod reliéfem ${fmt(o.stena, 2)} mm je příliš tenká (nejméně 1,2 mm) – zvětšete průměr nebo zmenšete díru / hloubku.`, poleD,
        p.druh === 'navlek' ? { text: 'Stěna 2,4 mm', zmeny: { 'navlek.stena': 2.4 } } : { text: `Ø ${fmt(Math.ceil(2 * (o.rb + h + 2.4)), 0)}`, zmeny: { 'valec.D': Math.ceil(2 * (o.rb + h + 2.4)) } });
      else if (o.stena < 2) hl('varovani', `Stěna pod reliéfem jen ${fmt(o.stena, 2)} mm – při válení může prasknout.`, poleD);
      if (o.kruzky && o.Rk <= o.R + 0.3) hl('chyba', `Kroužky nepřesahují reliéf: tloušťka plátu ${fmt(p.kruzky.plat, 1)} mm musí být aspoň o 0,3 mm větší než hloubka reliéfu ${fmt(h, 1)} mm.`, 'kruzky.plat',
        { text: `Plát ${fmt(h + 3, 1)} mm`, zmeny: { 'kruzky.plat': Math.round((h + 3) * 10) / 10 } });
      if (o.zb - o.za < 3 * p.sit.rozliseni) hl('chyba', `Na vzor nezbylo místo: délka ${fmt(o.L, 1)} mm minus kroužky a okraje = ${fmt(o.zb - o.za, 1)} mm.`, ['valec.L', 'valec.okraj', 'kruzky.sirka']);
      if (o.L > p.tisk.vyska && p.druh !== 'navlek') hl('varovani', `Váleček ${fmt(o.L, 0)} mm je vyšší než tisková výška ${fmt(p.tisk.vyska, 0)} mm (tiskne se nastojato).`, ['valec.L', 'tisk.vyska']);
      if (Math.abs(o.zmenaSirky) > 0.1) hl('varovani', `Vzor se po obvodu opakuje ${o.n}× – dlaždice ${fmt(o.tileW, 1)} mm místo ${fmt(o.sirkaZadana, 1)} mm (${o.zmenaSirky > 0 ? '+' : ''}${fmt(100 * o.zmenaSirky, 0)} %). Upravte průměr nebo velikost vzoru.`, ['vzor.sirka', 'valec.D']);
      else hl('info', `Po obvodu ${o.n}× celý vzor (bez švu), dlaždice ${fmt(o.tileW, 2)} mm (${o.zmenaSirky >= 0 ? '+' : ''}${fmt(100 * o.zmenaSirky, 1)} % proti zadání).`, 'vzor.sirka');
      if (p.vzor.osa && o.zona > 0) hl('info', `Podél osy ${o.m}× celý vzor (výška dlaždice ${fmt(o.tileH, 2)} mm, ${o.zmenaVysky >= 0 ? '+' : ''}${fmt(100 * o.zmenaVysky, 1)} %).`, 'vzor.osa');
      if (o.kruzky && o.prokluz > 0.06) hl('info', `Kroužky jedou po podložce s poloměrem o ${fmt(o.Rk - (o.R - h / 2), 1)} mm větším – vzor v hlíně prokluzuje o ${fmt(100 * o.prokluz, 0)} % (protáhne se). Pro ostrý otisk veďte kroužky po lištách nebo zvolte nižší plát.`, 'kruzky.plat');
      if (p.druh === 'navlek') {
        if (p.navlek.zamek && o.segmentu > 1 && !o.zamek) hl('varovani', `Stěna ${fmt(o.stena, 1)} mm je na zámek segmentů tenká (osazení + objímka) – segmenty se jen přiloží. Zvětšete stěnu na ≥ ${fmt(2 * (0.9 + p.navlek.vuleZamku), 1)} mm.`, 'navlek.stena');
        if (o.Ls + (o.zamek ? o.hz : 0) > p.tisk.vyska) hl('varovani', `Segment ${fmt(o.Ls, 0)} mm se nevejde na výšku tisku ${fmt(p.tisk.vyska, 0)} mm – zvyšte počet segmentů.`, ['navlek.segmenty', 'tisk.vyska']);
        if (o.Ls < 10) hl('chyba', `Segmenty ${fmt(o.Ls, 1)} mm jsou příliš krátké.`, 'navlek.segmenty');
      }
      if (p.druh === 'kolecko') {
        const v = o.vid;
        if (o.L > 40) hl('info', `Kolečko ${fmt(o.L, 0)} mm je široké – na okraje a pásky bývá 8–20 mm (předvolba Kolečko na okraj).`, 'valec.L');
        if (o.R - v.t / 2 < 2) hl('chyba', `Kolečko Ø ${fmt(o.D, 1)} nepřesahuje vidlici tloušťky ${fmt(v.t, 1)} mm – zvětšete průměr nebo ztenčete rukojeť.`, ['valec.D', 'kolecko.tl']);
        if (v.t < p.kolecko.osaD * 1.42 + 3) hl('chyba', `Rukojeť ${fmt(v.t, 1)} mm je na díru pro osu Ø ${fmt(p.kolecko.osaD, 1)} tenká (kapka + 1,5 mm stěny).`, 'kolecko.tl',
          { text: `Tloušťka ${fmt(Math.ceil(p.kolecko.osaD * 1.42 + 3), 0)} mm`, zmeny: { 'kolecko.tl': Math.ceil(p.kolecko.osaD * 1.42 + 3) } });
      }
      if (p.druh === 'rukojeti' && p.osa.typ === 'cepy') hl('info', `Tištěné čepy Ø ${fmt(p.osa.d, 1)} drží v otvoru válečku na přesah (otvor o ${fmt(p.osa.lis, 2)} mm větší) – na tvrdou hlínu raději kovovou tyč.`, 'osa.typ');
      if (p.druh === 'rukojeti' && o.ruk && o.ruk.Rr - o.ruk.rbh < 2) hl('chyba', 'Rukojeť je na průměr osy příliš tenká.', 'rukojet.D');
    }
    if (p.druh === 'deska' && Math.max(o.desW, o.desL) > p.tisk.podlozka) hl('varovani', `Deska ${fmt(o.desW, 0)} × ${fmt(o.desL, 0)} mm je větší než podložka ${fmt(p.tisk.podlozka, 0)} mm.`, ['deska.sirka', 'deska.delka']);
    if (p.druh === 'kalibrace') {
      if (o.kal.chyby.length) hl('varovani', `Kalibrace: hodnoty ${o.kal.chyby.join(', ')} nejdou použít (mimo rozsah 0,2–6 / 0,3–6 mm).`, ['kalibrace.hloubky', 'kalibrace.zebra']);
      if (Math.max(o.kal.W, o.kal.H) > p.tisk.podlozka) hl('varovani', 'Kalibrační vzorek se nevejde na podložku.', 'kalibrace.hloubky');
    }
    if (p.relief.ukos < 10) hl('varovani', `Úkos boků ${fmt(p.relief.ukos, 0)}° je malý – hlína se může v reliéfu zachytávat. Doporučeno 10–15° a víc.`, 'relief.ukos', { text: 'Úkos 15°', zmeny: { 'relief.ukos': 15 } });
    if (p.druh !== 'kalibrace' && h > 0.45 * o.tileW) hl('varovani', `Hloubka ${fmt(h, 1)} mm je na dlaždici ${fmt(o.tileW, 1)} mm velká – úkos boků z motivu mnoho nenechá.`, ['relief.hloubka', 'vzor.sirka']);
    if (p.druh !== 'kalibrace' && o.tileW / p.sit.rozliseni < 12) hl('varovani', `Rozlišení ${fmt(p.sit.rozliseni, 2)} mm je na dlaždici ${fmt(o.tileW, 1)} mm hrubé (méně než 12 bodů).`, 'sit.rozliseni');
    if (valcovy(p.druh) && !p.tisk.pojistka) hl('info', 'Tisková pojistka je vypnutá – spodní boky reliéfu mohou převisat (válec se tiskne nastojato). Převisy ukáže Tisk → Převisy.', 'tisk.pojistka');
    if (p.hlina.smrsteni < 5 || p.hlina.smrsteni > 18) hl('info', `Smrštění ${fmt(p.hlina.smrsteni, 0)} % je mimo obvyklých 8–15 % – ověřte na vzorku hlíny.`, 'hlina.smrsteni');
    hl('info', 'PLA ani PETG nejsou bez úprav potravinově bezpečné (póry mezi vrstvami) – na fondán, marcipán a těsto použijte certifikovaný materiál, jinak jen na keramiku a modelínu.', 'tisk.material');
    return H;
  }
  function rozborDilu(p, model) { return model.dily.map(d => Object.assign({ d }, G.rozborTisku(tiskovaPoloha(d), p.tisk.uhel))); }
  function kontrolyModelu(p, model) {
    const H = [];
    for (const { d, previs, most } of rozborDilu(p, model)) {
      if (previs > 3) H.push({ uroven: 'varovani', pole: valcovy(p.druh) ? ['tisk.pojistka'] : [], text: `${d.nazev}: převisy nad ${fmt(p.tisk.uhel)}° od svislice ${fmt(previs, 0)} mm² – potřebuje podpory.` });
      if (most > 0.5) H.push({ uroven: 'info', pole: [], text: `${d.nazev}: vodorovné stropy ${fmt(most, 0)} mm² – tiskárna je přemostí.` });
      if (d.teles !== 1) H.push({ uroven: 'chyba', pole: [], text: `${d.nazev}: síť má ${d.teles} oddělená tělesa.` });
      const b = G.obal(tiskovaPoloha(d).poz);
      if (Math.max(b[3] - b[0], b[4] - b[1]) > p.tisk.podlozka + 0.01) H.push({ uroven: 'varovani', pole: ['tisk.podlozka'], text: `${d.nazev} (${fmt(b[3] - b[0], 0)} × ${fmt(b[4] - b[1], 0)} mm) se na podložku nevejde.` });
    }
    const m = model.mapa;
    if (m && m.h > 0 && (m.NZ || m.NX) && m.hmax < 0.7 * m.h && p.druh !== 'kalibrace')
      H.push({ uroven: 'varovani', pole: ['relief.hloubka', 'vzor.sirka', 'relief.ukos'], text: `Reliéf dosáhne jen ${fmt(m.hmax, 2)} z ${fmt(m.h, 2)} mm – úkos boků a tisková pojistka motiv zploštily. Zvětšete vzor nebo zmenšete hloubku.` });
    if (m && m.zvetseno) H.push({ uroven: 'info', pole: ['sit.rozliseni'], text: `Síť by byla příliš hustá – rozlišení zvětšeno na ${fmt(m.rozliseni, 2)} mm.` });
    return H;
  }

  /* ---------------- kusovník ---------------- */
  function kusovnik(p, model) {
    const r = [], mat = MATERIALY[p.tisk.material], o = model.o;
    for (const x of model.dily) {
      const b = G.obal(tiskovaPoloha(x).poz);
      r.push({ druh: 'tisk', nazev: x.nazev, ks: x.ks || 1, g: x.objem * mat.hustota / 1000, rozmer: `${fmt(b[3] - b[0], 0)} × ${fmt(b[4] - b[1], 0)} × ${fmt(b[5] - b[2], 1)}` });
    }
    if (p.druh === 'rukojeti' && p.osa.typ === 'tyc') {
      const m = Math.round(p.osa.d);
      r.push({ druh: 'nakup', nazev: `Závitová tyč M${m} (nebo hladká tyč Ø ${fmt(p.osa.d, 1)})`, ks: 1, rozmer: `${fmt(Math.ceil(o.ruk.tycDelka / 5) * 5, 0)} mm`, pozn: 'nerez / pozink – typické, ověřit' });
      r.push({ druh: 'nakup', nazev: `Matice M${m} samojistná`, ks: 2, pozn: 'utáhnout jen tak, aby se rukojeti volně točily' });
      r.push({ druh: 'nakup', nazev: `Podložka ${m}`, ks: 4, pozn: 'mezi rukojeť a váleček / matici' });
    }
    if (p.druh === 'kolecko' && p.kolecko.uchyt === 'sroub') {
      const m = Math.round(p.kolecko.osaD), dl = Math.ceil((o.vid.B + 0.8 * m + 2) / 5) * 5;
      r.push({ druh: 'nakup', nazev: `Šroub M${m} × ${dl}`, ks: 1, pozn: 'válcová hlava, nebo vrut / kolík' });
      r.push({ druh: 'nakup', nazev: `Matice M${m} samojistná`, ks: 1 });
    }
    if (p.druh === 'navlek') r.push({ druh: 'nakup', nazev: `Váleček na těsto / trubka Ø ${fmt(p.navlek.trubka, 1)}`, ks: 1, rozmer: `≥ ${fmt(o.L + 40, 0)} mm`, pozn: 'změřit posuvkou, vůle se nastavuje' });
    return r;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const o = odvozene(p), def = VZ.podleId(p.vzor.id);
    let t = NAZVY.druh[p.druh];
    if (valcovy(p.druh)) t += ` Ø ${fmt(o.D, 1)} × ${fmt(o.L, 0)}`;
    if (p.druh !== 'kalibrace') t += ` · ${def.nazev}${def.text ? ` „${p.vzor.text}“` : ''} · ${o.n}× po obvodu · hloubka ${fmt(p.relief.hloubka, 1)}`;
    return t;
  }
  const TYP = 'texturovaci_valecky';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Texturovací válečky');

  const API = {
    AKTUALIZACE, MATERIALY, NAZVY, BARVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, VZ, KZ,
    normalizuj, predvolba, ctiSeznam, odvozene, valcovy, profilValce, mapaValce, mapaDesky, mapaKalibrace, vyskaVzoru,
    uhlopricka, omezSklon, rozmaz, sitRotacni, sitDesky, radyValce, vyrez,
    postav, sit, kusy, tiskovaPoloha, transformuj, sestava, otisk,
    kontroly, kontrolyModelu, rozborDilu, kusovnik, popis, ulozProjekt, nactiProjekt,
    kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, obal: G.obal,
  };
  if (uzel) module.exports = API; else window.TVAL = API;
})();
