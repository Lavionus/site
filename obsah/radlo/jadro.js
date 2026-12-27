/* Rádlo na těsto – jádro bez DOM (běží i v node): těsta, schéma projektu, předvolby, odvozené rozměry, kontroly s opravami,
   kalibrační řady, kusovník. Stavba dílů přes manifold je ve stavba.js (RADLO.postav).
   Druhy: radlo (jedno kolečko ve vidlici s rukojetí), pasky (víc koleček na jedné ose s rozpěrkami – stejně široké pásky),
   kruzitko (rameno s kolečkem a patou uprostřed – vykrajuje kolečka zvolených průměrů).
   Kolečko: osa = z, z = 0 je rovná strana (na podložce, u kružítka ke středu). Tloušťky těst jsou typické (12/2026). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = G.fmt, kopie = G.kopie, vezmi = G.vezmi;
  const S3 = Math.sqrt(3), TAU = 2 * Math.PI;
  const AKTUALIZACE = '12/2026';

  const TESTA = {
    linecke: { nazev: 'linecké / křehké', tl: 4 }, listove: { nazev: 'listové', tl: 3 }, pernik: { nazev: 'perník', tl: 5 },
    nudle: { nazev: 'nudle a těstoviny', tl: 1.5 }, ravioli: { nazev: 'ravioli – dvě vrstvy', tl: 2 },
    kynute: { nazev: 'kynuté / pizza', tl: 6 }, krekry: { nazev: 'krekry', tl: 2 }, fondan: { nazev: 'fondán a marcipán', tl: 3 },
    vlastni: { nazev: 'vlastní tloušťka', tl: 4 },
  };
  const MATERIALY = {
    petg: { nazev: 'PETG', hustota: 1.27 }, pla: { nazev: 'PLA', hustota: 1.24 }, pp: { nazev: 'PP', hustota: 0.9 }, asa: { nazev: 'ASA', hustota: 1.07 },
  };
  const BARVY = {
    modra: { nazev: 'modrá', hex: '#4F86D9' }, zelena: { nazev: 'zelená', hex: '#2EAD5B' }, fialova: { nazev: 'fialová', hex: '#9C6ADE' },
    tyrkys: { nazev: 'tyrkysová', hex: '#22A6B3' }, seda: { nazev: 'šedá', hex: '#8A929C' }, bila: { nazev: 'bílá', hex: '#E3E6EA' }, cerna: { nazev: 'černá', hex: '#3B4048' },
  };
  /** Šrouby osy: d, výška pojistné matice, klíč (s). */
  const SROUBY = { m4: { d: 4, matice: 5, s: 7, nazev: 'M4' }, m5: { d: 5, matice: 5, s: 8, nazev: 'M5' }, m6: { d: 6, matice: 6, s: 10, nazev: 'M6' } };
  const DELKY_SROUBU = [20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200];

  const NAZVY = {
    druh: { radlo: 'Rádlo', pasky: 'Rádlo na pásky', kruzitko: 'Kružítko na kolečka' },
    typ: { hladke: 'hladké', vlnka: 'vlnka', cikcak: 'cik-cak', perforace: 'perforace' },
    osa: { cep: 'tištěný čep s krytkou', m4: 'nerezový šroub M4', m5: 'nerezový šroub M5', m6: 'nerezový šroub M6' },
    rukojet: { ergo: 'tvarovaná', rovna: 'rovná', kapka: 'rozšířená ke konci' },
  };

  /* ---------------- schéma projektu ---------------- */
  const VYCHOZI = {
    verze: 1, nazev: 'Rádlo na těsto', druh: 'radlo', diry: 'kapka',
    testo: { druh: 'linecke', tl: 4 },
    kolo: { d: 54, tl: 4.5, naboj: 8, nabojD: 18 },
    ostri: { typ: 'vlnka', hloubka: 9, brit: 0.6, roztec: 8, vlna: 3, mustek: 2 },
    zatav: { pouzit: false, nuz: 1.5, sirka: 4, zebra: true },
    osa: { typ: 'cep', d: 6, vule: 0.3, vuleKrytky: 0, bocni: 0.5 },
    pasky: { pocet: 4, sirka: 20 },
    rukojet: { tvar: 'ergo', delka: 110, sirka: 24, tl: 14, rameno: 6, oko: true, okoD: 6 },
    kruz: { dmin: 100, dmax: 240, krok: 20, cep: 7, vule: 0.3, pata: 32, sirka: 28, tl: 13, knoflik: true },
    text: { pouzit: false, obsah: '', vyska: 7, hloubka: 0.6, styl: 'vyrazeny' },
    hrany: { druh: 'zaobleni', r: 1.5, spodni: 'stejna', dole: 0.4 },
    vzhled: { barva: 'tyrkys' },
    tisk: { material: 'petg', vypln: 30, steny: 4, uhel: 45, kusu: 1, krokKalibrace: 0.1 },
  };
  const MEZE = {
    'testo.tl': [0.5, 15], 'kolo.d': [24, 120], 'kolo.tl': [2, 12], 'kolo.naboj': [3, 30], 'kolo.nabojD': [9, 60],
    'ostri.hloubka': [2, 25], 'ostri.brit': [0.3, 2], 'ostri.roztec': [3, 25], 'ostri.vlna': [0.5, 6], 'ostri.mustek': [0.8, 6],
    'zatav.nuz': [0.5, 3], 'zatav.sirka': [2, 8],
    'osa.d': [4, 12], 'osa.vule': [0, 1], 'osa.vuleKrytky': [-0.3, 0.4], 'osa.bocni': [0.2, 2],
    'pasky.pocet': [2, 10, true], 'pasky.sirka': [5, 80],
    'rukojet.delka': [60, 180], 'rukojet.sirka': [14, 40], 'rukojet.tl': [8, 25], 'rukojet.rameno': [3, 12], 'rukojet.okoD': [3, 15],
    'kruz.dmin': [40, 380], 'kruz.dmax': [40, 400], 'kruz.krok': [5, 100], 'kruz.cep': [5, 12], 'kruz.vule': [0.1, 1], 'kruz.pata': [15, 60],
    'kruz.sirka': [18, 45], 'kruz.tl': [8, 25],
    'text.vyska': [3, 20], 'text.hloubka': [0.2, 2], 'hrany.r': [0.2, 4], 'hrany.dole': [0, 1.5],
    'tisk.vypln': [5, 100], 'tisk.steny': [1, 8, true], 'tisk.uhel': [30, 70], 'tisk.kusu': [1, 8, true], 'tisk.krokKalibrace': [0.05, 0.3],
  };
  const VYCTY = {
    druh: ['radlo', 'pasky', 'kruzitko'], diry: ['kapka', 'kruh'], 'testo.druh': Object.keys(TESTA), 'ostri.typ': ['hladke', 'vlnka', 'cikcak', 'perforace'],
    'osa.typ': ['cep', 'm4', 'm5', 'm6'], 'rukojet.tvar': ['ergo', 'rovna', 'kapka'],
    'text.styl': ['vyrazeny', 'vystouply'], 'hrany.druh': ['zadne', 'srazeni', 'zaobleni'], 'hrany.spodni': ['stejna', 'vlastni', 'zadna'],
    'vzhled.barva': Object.keys(BARVY), 'tisk.material': Object.keys(MATERIALY),
  };
  function normalizuj(q) {
    const r = G.normalizuj(q, { VYCHOZI, MEZE, VYCTY }), t = r.p.testo;
    if (Math.abs(TESTA[t.druh].tl - t.tl) > 1e-6) t.druh = 'vlastni';   // jiná tloušťka než typická = vlastní
    return r;
  }

  /* ---------------- předvolby ---------------- */
  const PREDVOLBY = [
    { id: 'vlnka', skupina: 'Rádlo', nazev: 'Klasické rádlo s vlnkou', popis: 'Ø 54, vlnka 8 mm', p: {} },
    { id: 'hladke', skupina: 'Rádlo', nazev: 'Hladké rádlo na pizzu', popis: 'Ø 80, rovný řez', p: { testo: { druh: 'kynute', tl: 6 }, kolo: { d: 80, tl: 5, naboj: 9, nabojD: 22 }, ostri: { typ: 'hladke', hloubka: 14 }, rukojet: { delka: 120, sirka: 26, tl: 16 }, vzhled: { barva: 'seda' } } },
    { id: 'cikcak', skupina: 'Rádlo', nazev: 'Cik-cak na listové těsto', popis: 'Ø 50, zub 6 mm', p: { testo: { druh: 'listove', tl: 3 }, kolo: { d: 50 }, ostri: { typ: 'cikcak', roztec: 6, vlna: 2.5, hloubka: 8 }, vzhled: { barva: 'fialova' } } },
    { id: 'krekry', skupina: 'Rádlo', nazev: 'Perforace na krekry', popis: 'můstky 2 mm – po upečení se rozlomí', p: { testo: { druh: 'krekry', tl: 2 }, kolo: { d: 46 }, ostri: { typ: 'perforace', roztec: 9, hloubka: 7, mustek: 2 }, vzhled: { barva: 'zelena' } } },
    { id: 'ravioli', skupina: 'Rádlo', nazev: 'Ravioli – řez a zatavení', popis: 'řeže vlnkou a přitiskne okraje', p: { testo: { druh: 'ravioli', tl: 2 }, kolo: { d: 48, naboj: 14.5 }, ostri: { typ: 'vlnka', roztec: 7, vlna: 2 }, zatav: { pouzit: true }, vzhled: { barva: 'modra' } } },
    { id: 'mrizka', skupina: 'Rádlo na pásky', nazev: 'Pásky na mřížku koláče', popis: '4 kolečka po 15 mm, vlnka', p: { druh: 'pasky', kolo: { d: 50 }, pasky: { pocet: 4, sirka: 15 } } },
    { id: 'nudle', skupina: 'Rádlo na pásky', nazev: 'Široké nudle 10 mm', popis: '6 hladkých koleček, osa M5', p: { druh: 'pasky', testo: { druh: 'nudle', tl: 1.5 }, kolo: { d: 44, tl: 3, naboj: 6, nabojD: 16 }, ostri: { typ: 'hladke', hloubka: 7 }, osa: { typ: 'm5' }, pasky: { pocet: 6, sirka: 10 }, vzhled: { barva: 'modra' } } },
    { id: 'kruh', skupina: 'Kružítko na kolečka', nazev: 'Kolečka 100–240 mm', popis: 'dortové korpusy, tortilly, po 20 mm', p: { druh: 'kruzitko', ostri: { typ: 'hladke' } } },
    { id: 'kruhvlnka', skupina: 'Kružítko na kolečka', nazev: 'Koláče s vlnkou 100–200 mm', popis: 'zvlněný okraj, po 25 mm', p: { druh: 'kruzitko', kolo: { d: 50 }, kruz: { dmin: 100, dmax: 200, krok: 25 }, vzhled: { barva: 'fialova' } } },
  ];
  function predvolba(id) {
    const v = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[0];
    const q = G.slij(kopie(VYCHOZI), v.p);
    q.nazev = v.nazev;
    return normalizuj(q).p;
  }

  /* ---------------- odvozené rozměry ---------------- */
  function odvozene(p) {
    const R = p.kolo.d / 2, os = p.ostri, tl = p.testo.tl, sr = SROUBY[p.osa.typ];
    const d = sr ? sr.d : p.osa.d, rh = (d + p.osa.vule) / 2;         // osa a díra (kolečko i vidlice)
    const zatav = p.zatav.pouzit, typ = zatav && os.typ === 'perforace' ? 'hladke' : os.typ;
    const vlni = typ === 'vlnka' || typ === 'cikcak';
    /* kolečko */
    const k = { R, rb: rh, e: os.brit, typ, zatav, h0: 0.1 };          // h0 = sražení 0,1 mm u podložky
    k.rn = Math.max(p.kolo.nabojD / 2, rh + 1.2);
    k.Hchci = vlni ? os.vlna : 0;
    k.D = Math.min(os.hloubka, R - k.rn - 1.5);
    if (k.D < 1) k.D = 1;
    k.H = zatav ? k.Hchci : Math.min(k.Hchci, Math.max(0, k.D - 0.5));
    if (zatav) {
      k.nuz = p.zatav.nuz; k.c = p.zatav.sirka; k.zeb = p.zatav.zebra ? 0.8 : 0;
      k.Rc = R - k.nuz; k.z0 = k.c + k.nuz + k.zeb;                    // spodek břitu; stoupání ≥ 45° i v drážce žebra
      k.zB = k.z0 + k.H + k.e + 0.5 * k.nuz + 0.4;
      k.T = k.zB + k.c; k.nz = Math.max(12, Math.round(TAU * k.Rc / 4));
      k.rn = Math.min(k.rn, k.Rc - k.zeb - 1);
    } else { k.z0 = k.h0; k.T = Math.max(p.kolo.tl, k.H + k.e + k.h0 + 0.3); }
    k.Th = Math.max(p.kolo.naboj, k.T);
    k.rn2 = k.rn + (k.Th - k.T > 0.05 ? (k.Th - k.T) / 2 : 0);        // náboj se svažuje do kotouče
    if (zatav) k.rn2 = Math.min(k.rn2, k.Rc - k.zeb - 0.6);            // … a nepřečnívá přes přítlačný kroužek
    k.Rb = zatav ? k.Rc : Math.min(R - 0.6 - k.H, Math.max(R - k.D, k.rn2 + 0.3));
    k.vln = typ === 'hladke' ? 0 : Math.max(6, Math.round(TAU * R / os.roztec));
    k.lambda = k.vln ? TAU * R / k.vln : 0;
    k.hPerf = typ === 'perforace' ? Math.max(0.5, Math.min(tl + 1, R - k.Rb - 0.8)) : 0;
    k.zm = k.z0 + k.H / 2 + k.e / 2;                                   // střed řezu od rovné strany
    /* osa, krytka */
    const o = { k, d, rh, sr, tl };
    o.krS = sr ? sr.s : d + 6; o.krT = sr ? sr.matice : 5;             // krytka (šestihran přes plochy) nebo matice
    o.hlR = 0.85 * d; o.hlT = Math.max(2.5, d * 0.45);                 // hlava čepu
    /* vidlice s rukojetí */
    const n = p.druh === 'pasky' ? p.pasky.pocet : 1, P = p.pasky.sirka, bo = p.osa.bocni;
    const v = { n, P, t: p.rukojet.tl, a: p.rukojet.rameno };
    v.rozperka = P - k.Th - 0.2;
    v.stoh = (n - 1) * P + k.Th; v.g = v.stoh + 2 * bo; v.B = v.g + 2 * v.a;
    v.rt = Math.max(rh + 4, 7); v.cs = Math.min(v.t * 0.3, v.rt - rh - 1.5);
    v.dosah = Math.max(Math.hypot(v.rt - v.cs, v.t / 2), Math.hypot(v.rt, v.t / 2 - v.cs));   // nejvzdálenější bod ramene od osy
    v.xs = R + 3; v.yk = Math.max(8, v.B > 70 ? 11 : 0);
    v.x0 = -(v.xs + v.yk); v.L = p.rukojet.delka; v.xk = v.x0 - v.L;
    o.v = v;
    /* kružítko: řez v x = 0, rameno k −x, díry na polovině průměru */
    const kr = p.kruz, c = { t: kr.tl, w: kr.sirka, rp: kr.cep / 2, rd: (kr.cep + kr.vule) / 2, pl: 7 };
    c.xF = -k.zm - bo; c.okno = o.krT + 9; c.oknoW = sr ? 2 * o.krS : 2 * o.krS / S3 + 2.5;
    c.xw = c.xF - c.pl - c.okno; c.xKnof = c.xw - 10; c.rKnof = 8;
    c.lim = (kr.knoflik ? c.xKnof - c.rKnof : c.xw) - 3 - c.rd;        // první díra smí být nejblíž tady
    c.dminMin = Math.ceil(-2 * c.lim); c.krokMin = Math.ceil(2 * (2 * c.rd + 2.5)); c.sirkaMin = Math.ceil(Math.max(c.oknoW + 8, 2 * c.rd + 8));
    c.prumery = [];
    for (let x = kr.dmin; x <= Math.max(kr.dmax, kr.dmin) + 1e-6 && c.prumery.length < 40; x += Math.max(kr.krok, 1)) c.prumery.push(Math.round(x * 100) / 100);
    c.posl = c.prumery[c.prumery.length - 1]; c.xe = -c.posl / 2 - c.rd - 5;
    c.cisH = Math.min(4.5, c.w / 2 - hranyR(p) - c.rd - 2.4);           // výška čísel průměrů vedle děr
    c.hs = R - c.t / 2 - tl;                                            // osazení paty: stojí na těstě, rameno vodorovně
    c.uchop = 24;
    o.c = c;
    /* délka osy */
    const sevreni = p.druh === 'kruzitko' ? k.Th + 2 * bo + c.pl : v.B;
    o.sevreni = sevreni;
    o.cepL = sevreni + o.krT + 0.6;
    if (sr) { o.sroubMin = sevreni + sr.matice + 2; o.sroubL = DELKY_SROUBU.find(x => x >= o.sroubMin) || Math.ceil((o.sroubMin + sr.matice) / 10) * 10; o.tyc = o.sroubMin > DELKY_SROUBU[DELKY_SROUBU.length - 1]; }   // delší než šrouby = závitová tyč se dvěma maticemi
    o.tMin = Math.ceil(2 * (Math.SQRT2 * rh + 1.5) * 2) / 2;           // nejmenší tloušťka dílu kolem vodorovné díry (kapka)
    return o;
  }
  /** Poloviční šířka rukojeti ve vzdálenosti s od třmenu. */
  function pulSirka(p, s) {
    const r = p.rukojet, u = Math.max(0, Math.min(1, s / r.delka));
    const f = r.tvar === 'rovna' ? 1 : r.tvar === 'kapka' ? 0.62 + 0.38 * u : 0.72 + 0.28 * Math.sin(Math.PI * 0.9 * u) ** 2;
    return r.sirka / 2 * f;
  }

  /** Nejtenčí stěna mezi okem a obrysem konce rukojeti (konec je půlelipsa – stejný obrys staví stavba.js). */
  function stenaOka(p, okoD = p.rukojet.okoD) {
    const L = p.rukojet.delka, he = pulSirka(p, L), se = L - he, hs = pulSirka(p, se), sc = L - okoD / 2 - 4.5;
    let m = Infinity;
    for (let i = 0; i <= 60; i++) { const a = Math.PI / 2 * i / 60; m = Math.min(m, Math.hypot(se + he * Math.sin(a) - sc, hs * Math.cos(a))); }
    for (let s = Math.max(0, se - 25); s <= se; s += 0.5) m = Math.min(m, Math.hypot(s - sc, pulSirka(p, s)));
    return m - okoD / 2;
  }

  /* ---------------- text ---------------- */
  const hranyR = p => (p.hrany.druh === 'zadne' ? 0 : p.hrany.r);
  const PISMO = () => (uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO);
  /** Místo pro text na horní ploše rukojeti: od 15 % délky k oku (nebo zaoblenému konci). */
  function textPro(p) {
    const P2 = PISMO(), t = p.text, L = p.rukojet.delka, hr = hranyR(p);
    const obsah = P2.bezDiakritiky(String(t.obsah || '')).toUpperCase().trim().slice(0, 24);
    const nepodporovane = [...new Set([...obsah].filter(c => !P2.ZNAKY[c] && c !== ' '))].join('');
    const s0 = 0.15 * L, s1 = L - (p.rukojet.oko ? p.rukojet.okoD + 10 : p.rukojet.sirka / 2);
    const mista = p.druh === 'kruzitko' ? 0 : s1 - s0;
    let h = Infinity; for (let i = 0; i <= 10; i++) h = Math.min(h, pulSirka(p, s0 + (s1 - s0) * i / 10));
    const maxVyska = Math.max(3, 2 * h - 2 * hr - 2.5), vyska = t.vyska, tah = x => 2 * Math.max(0.42, x * 0.085);
    const sirkaH = x => (obsah ? P2.text(obsah, x).sirka + tah(x) : 0), sirka = sirkaH(vyska);
    const vyskaVejde = Math.max(3, obsah && sirka > 0 ? Math.floor(vyska * mista / sirka * 10) / 10 : vyska);
    return { obsah, nepodporovane, mista, stred: (s0 + s1) / 2, maxVyska, vyska, sirka, prilisDlouhy: sirka > mista + 0.01, vyskaVejde, nevejde: !!obsah && sirkaH(3) > mista };
  }

  /* ---------------- kontroly ---------------- */
  function kontroly(p) {
    const H = [], o = odvozene(p), k = o.k, v = o.v, c = o.c, f = (x, d = 1) => fmt(x, d), dr = p.druh, tl = p.testo.tl, R = k.R;
    const add = (uroven, text, pole, oprava) => H.push({ uroven, text, pole, oprava });
    const nahoru = (x, kr = 1) => Math.ceil(x / kr - 1e-9) * kr;
    /* kolečko */
    if (p.kolo.nabojD / 2 - o.rh < 2.5) { const x = nahoru(2 * o.rh + 6); add('chyba', `Náboj Ø ${f(p.kolo.nabojD)} mm má kolem osy stěnu jen ${f(p.kolo.nabojD / 2 - o.rh)} mm (potřeba 2,5 mm).`, ['kolo.nabojD'], { text: `náboj Ø ${f(x)} mm`, pole: 'kolo.nabojD', hodnota: x }); }
    if (!k.zatav) {
      const misto = R - (p.kolo.nabojD / 2 + Math.max(0, k.Th - k.T) / 2) - 1.5;
      if (p.ostri.hloubka > misto + 0.01) { const x = nahoru(2 * (R - misto + p.ostri.hloubka)); add('chyba', `Břit hluboký ${f(p.ostri.hloubka)} mm se na kolečko Ø ${f(p.kolo.d)} mm vedle náboje nevejde (místo ${f(Math.max(0, misto))} mm).`, ['kolo.d', 'ostri.hloubka'], x <= MEZE['kolo.d'][1] ? { text: `kolečko Ø ${f(x)} mm`, pole: 'kolo.d', hodnota: x } : { text: 'největší kolečko a menší náboj', zmeny: { 'kolo.d': MEZE['kolo.d'][1], 'kolo.nabojD': Math.floor(MEZE['kolo.d'][1] - 2 * p.ostri.hloubka - 3 - Math.max(0, k.Th - k.T)) } }); }
      if (k.Hchci > p.ostri.hloubka - 0.5) { const x = nahoru(k.Hchci + 1, 0.5); add('chyba', `Vlna ${f(k.Hchci)} mm potřebuje hlubší břit – jinak by se nedala vytisknout bez podpor.`, ['ostri.hloubka', 'ostri.vlna'], { text: `břit ${f(x)} mm`, pole: 'ostri.hloubka', hodnota: x }); }
      const T = k.Hchci + k.e + k.h0 + 0.3;
      if (p.kolo.tl < T - 0.01) { const x = nahoru(T, 0.5); add('varovani', `Kotouč ${f(p.kolo.tl)} mm je na vlnu ${f(k.Hchci)} mm tenký – použije se ${f(T)} mm.`, ['kolo.tl'], { text: `kotouč ${f(x)} mm`, pole: 'kolo.tl', hodnota: x }); }
      if (p.ostri.hloubka < tl + (k.typ === 'perforace' ? 1.8 : 0.5)) { const x = nahoru(tl + 2, 0.5); add('varovani', `Břit je hluboký ${f(p.ostri.hloubka)} mm a těsto má ${f(tl)} mm – kotouč bude těsto roztlačovat.`, ['ostri.hloubka'], { text: `břit ${f(x)} mm`, pole: 'ostri.hloubka', hodnota: x }); }
    } else {
      if (p.ostri.typ === 'perforace') add('chyba', 'Perforace a zatavení nejdou spojit – ravioli by se neoddělily. Použije se hladký břit.', ['ostri.typ'], { text: 'hladký břit', pole: 'ostri.typ', hodnota: 'hladke' });
      if (p.zatav.nuz > tl) { const x = Math.max(0.5, Math.round(tl * 7.5) / 10); add('varovani', `Břit přečnívá o ${f(p.zatav.nuz)} mm, ale těsto má jen ${f(tl)} mm – přítlačné kroužky se ho nedotknou.`, ['zatav.nuz'], { text: `přesah ${f(x)} mm`, pole: 'zatav.nuz', hodnota: x }); }
      if (k.Rc - k.zeb - p.kolo.nabojD / 2 < 1) { const x = nahoru(2 * (p.kolo.nabojD / 2 + k.nuz + k.zeb + 3)); add('chyba', `Náboj Ø ${f(p.kolo.nabojD)} mm je větší než přítlačné kroužky – zvětšete kolečko.`, ['kolo.d', 'kolo.nabojD'], { text: `kolečko Ø ${f(x)} mm`, pole: 'kolo.d', hodnota: x }); }
    }
    if (k.zatav && p.zatav.nuz < 0.4 * tl) { const x = Math.min(3, Math.round(tl * 7.5) / 10); add('varovani', `Kroužky by musely stlačit těsto z ${f(tl)} mm na ${f(p.zatav.nuz)} mm – na tak silné těsto jsou moc blízko břitu.`, ['zatav.nuz'], x > p.zatav.nuz + 0.01 ? { text: `přesah ${f(x)} mm`, pole: 'zatav.nuz', hodnota: x } : undefined); }
    if (k.Th > p.kolo.naboj + 0.05) { const x = nahoru(k.Th, 0.5); add('info', `Kolečko je široké ${f(k.Th)} mm, náboj ${f(p.kolo.naboj)} mm se tomu přizpůsobí.`, ['kolo.naboj'], x <= MEZE['kolo.naboj'][1] ? { text: `náboj ${f(x)} mm`, pole: 'kolo.naboj', hodnota: x } : undefined); }
    if (p.ostri.brit < 0.45) add('varovani', `Břit ${f(p.ostri.brit, 2)} mm je tenčí než běžná stopa tisku – slicer ho může vynechat a snadno se vylomí.`, ['ostri.brit'], { text: 'břit 0,6 mm', pole: 'ostri.brit', hodnota: 0.6 });
    if (p.ostri.brit > 1.2) add('info', `Břit ${f(p.ostri.brit)} mm těsto spíš promáčkne než uřízne.`, ['ostri.brit']);
    if (k.typ === 'perforace' && k.lambda < p.ostri.mustek + 2.5) { const x = nahoru(p.ostri.mustek + 4); add('chyba', `Rozteč ${f(k.lambda)} mm nechá mezi můstky moc krátký řez.`, ['ostri.roztec', 'ostri.mustek'], { text: `rozteč ${f(x)} mm`, pole: 'ostri.roztec', hodnota: x }); }
    if ((k.typ === 'vlnka' || k.typ === 'cikcak') && k.H > 0.75 * k.lambda) { const x = nahoru(k.H / 0.6); add('varovani', `Vlna ${f(k.H)} mm je na rozteč ${f(k.lambda)} mm strmá – těsto v ní bude ulpívat.`, ['ostri.vlna', 'ostri.roztec'], { text: `rozteč ${f(x)} mm`, pole: 'ostri.roztec', hodnota: x }); }
    /* osa */
    if (p.osa.vule < 0.15) add('varovani', `Vůle osy ${f(p.osa.vule, 2)} mm – kolečko se po vytištění nejspíš nebude točit.`, ['osa.vule'], { text: 'vůle 0,3 mm', pole: 'osa.vule', hodnota: 0.3 });
    if (!o.sr && p.osa.d < 5) add('varovani', `Tištěný čep Ø ${f(p.osa.d)} mm je slabý.`, ['osa.d'], { text: 'čep Ø 6 mm', pole: 'osa.d', hodnota: 6 });
    if (!o.sr && o.sevreni > 70) add('varovani', `Tištěný čep dlouhý ${f(o.cepL, 0)} mm se bude prohýbat – vezměte nerezový šroub.`, ['osa.typ'], { text: 'šroub M6', pole: 'osa.typ', hodnota: 'm6' });
    if (o.tyc) add('info', `Šroub ${f(o.sroubMin, 0)} mm dlouhý se běžně neprodává – osa bude závitová tyč ${o.sr.nazev} se dvěma maticemi.`, ['osa.typ', 'pasky.pocet']);
    /* vidlice */
    if (dr !== 'kruzitko') {
      const delka = v.rt - v.xk;
      if (delka > 210) add('info', `Rukojeť s vidlicí je dlouhá ${f(delka, 0)} mm – ověřte, že se vejde na podložku (i úhlopříčně).`, ['rukojet.delka', 'kolo.d']);
      if (v.t < o.tMin) add('chyba', `Rukojeť ${f(v.t)} mm je na díru pro osu tenká (potřeba ${f(o.tMin)} mm).`, ['rukojet.tl'], { text: `tloušťka ${f(o.tMin)} mm`, pole: 'rukojet.tl', hodnota: o.tMin });
      if (R - v.dosah < tl + 1) { const x = nahoru(2 * (v.dosah + tl + 1.5)); add('chyba', `Ramena vidlice by drhla o těsto (od stolu ${f(R - v.dosah)} mm, těsto ${f(tl)} mm).`, ['kolo.d', 'rukojet.tl'], { text: `kolečko Ø ${f(x)} mm`, pole: 'kolo.d', hodnota: x }); }
      if (v.a < 4) add('varovani', `Rameno vidlice ${f(v.a)} mm je tenké – může se rozevřít.`, ['rukojet.rameno'], { text: 'rameno 6 mm', pole: 'rukojet.rameno', hodnota: 6 });
      if (p.rukojet.oko && stenaOka(p) < 3) {
        let x = Math.ceil(p.rukojet.okoD) - 1; while (x > 3 && stenaOka(p, x) < 3) x--;
        add('chyba', `Oko Ø ${f(p.rukojet.okoD)} mm je na konec rukojeti velké (stěna ${f(Math.max(0, stenaOka(p)))} mm, potřeba 3 mm).`, ['rukojet.okoD', 'rukojet.sirka'], x >= 3 && stenaOka(p, x) >= 3 ? { text: `oko Ø ${f(x)} mm`, pole: 'rukojet.okoD', hodnota: x } : { text: 'bez oka', pole: 'rukojet.oko', hodnota: false }); }
    }
    if (dr === 'pasky' && v.rozperka < 1) {
      const nb = Math.floor((v.P - 1.2) * 2) / 2;
      if (nb >= k.T && nb >= 3) add('chyba', `Náboj ${f(k.Th)} mm se do pásku ${f(v.P)} mm s rozpěrkou nevejde.`, ['kolo.naboj', 'pasky.sirka'], { text: `náboj ${f(nb)} mm`, pole: 'kolo.naboj', hodnota: nb });
      else { const x = nahoru(k.Th + 1.5); add('chyba', `Pásek ${f(v.P)} mm je užší než kolečko s rozpěrkou (nejméně ${f(x)} mm).`, ['pasky.sirka'], { text: `pásek ${f(x)} mm`, pole: 'pasky.sirka', hodnota: x }); }
    }
    if (dr === 'pasky' && v.B > 200) add('varovani', `Vidlice je široká ${f(v.B, 0)} mm – ověřte, že se vejde na podložku, a tlačte oběma rukama.`, ['pasky.pocet']);
    /* kružítko */
    if (dr === 'kruzitko') {
      const q = p.kruz;
      if (c.t < o.tMin) add('chyba', `Rameno ${f(c.t)} mm je na díru pro osu tenké (potřeba ${f(o.tMin)} mm).`, ['kruz.tl'], { text: `tloušťka ${f(o.tMin)} mm`, pole: 'kruz.tl', hodnota: o.tMin });
      if (c.hs < 5) { const x = nahoru(2 * (c.t / 2 + tl + 6)); add('chyba', `Rameno by bylo jen ${f(c.hs)} mm nad těstem (potřeba 5 mm) – zvětšete kolečko.`, ['kolo.d'], { text: `kolečko Ø ${f(x)} mm`, pole: 'kolo.d', hodnota: x }); }
      if (c.w < c.sirkaMin) add('chyba', `Rameno ${f(c.w)} mm je úzké na okno pro ${o.sr ? 'matici' : 'krytku'} (potřeba ${c.sirkaMin} mm).`, ['kruz.sirka'], { text: `šířka ${c.sirkaMin} mm`, pole: 'kruz.sirka', hodnota: c.sirkaMin });
      if (c.cisH < 2.4) { const x = nahoru(2 * (c.rd + hranyR(p) + 4.8)); add('varovani', `Vedle děr nezbylo místo na čísla průměrů (rameno ${f(c.w)} mm).`, ['kruz.sirka'], { text: `šířka ${f(x)} mm`, pole: 'kruz.sirka', hodnota: x }); }
      if (q.dmin < c.dminMin) add('chyba', `Nejmenší kolečko může mít Ø ${c.dminMin} mm – blíž je okno osy${q.knoflik ? ' a knoflík' : ''}. Menší kolečka vykrojí vykrajovátko.`, ['kruz.dmin'], { text: `od Ø ${c.dminMin} mm`, zmeny: { 'kruz.dmin': c.dminMin, 'kruz.dmax': Math.max(q.dmax, c.dminMin) } });
      if (q.dmax < q.dmin) add('chyba', 'Největší průměr je menší než nejmenší.', ['kruz.dmax'], { text: `do Ø ${f(q.dmin)} mm`, pole: 'kruz.dmax', hodnota: q.dmin });
      if (q.krok < c.krokMin && c.prumery.length > 1) add('chyba', `Díry po ${f(q.krok)} mm by se slily – nejmenší krok průměru je ${c.krokMin} mm.`, ['kruz.krok', 'kruz.cep'], { text: `krok ${c.krokMin} mm`, pole: 'kruz.krok', hodnota: c.krokMin });
      if (q.pata > q.dmin - 15) { const x = Math.max(15, Math.floor(q.dmin - 20)); add('varovani', `Pata Ø ${f(q.pata)} mm zabere skoro celé nejmenší kolečko.`, ['kruz.pata'], { text: `pata Ø ${f(x)} mm`, pole: 'kruz.pata', hodnota: x }); }
      if (q.pata < q.cep + 8) { const x = nahoru(q.cep + 14); add('varovani', `Pata Ø ${f(q.pata)} mm se zaboří do těsta.`, ['kruz.pata'], { text: `pata Ø ${f(x)} mm`, pole: 'kruz.pata', hodnota: x }); }
      if (c.xF - c.xe > 210) add('info', `Rameno je dlouhé ${f(c.xF - c.xe, 0)} mm – ověřte, že se vejde na podložku (i úhlopříčně).`, ['kruz.dmax']);
    }
    /* text */
    if (p.text.pouzit && dr !== 'kruzitko') {
      const tx = textPro(p);
      if (!tx.obsah) add('info', 'Text je zapnutý, ale prázdný.', ['text.obsah']);
      else if (tx.nevejde) add('varovani', `Text „${tx.obsah}“ se na rukojeť nevejde – vynechá se.`, ['text.obsah'], { text: 'bez textu', pole: 'text.pouzit', hodnota: false });
      else if (tx.prilisDlouhy) add('varovani', `Text „${tx.obsah}“ je dlouhý – písmo se zmenší na ${f(tx.vyskaVejde)} mm.`, ['text.vyska'], { text: `písmo ${f(tx.vyskaVejde)} mm`, pole: 'text.vyska', hodnota: tx.vyskaVejde });
      else if (tx.vyska > tx.maxVyska + 0.01) { const x = Math.floor(tx.maxVyska * 10) / 10; add('varovani', `Písmo je vyšší než plocha rukojeti – zmenší se na ${f(x)} mm.`, ['text.vyska'], { text: `písmo ${f(x)} mm`, pole: 'text.vyska', hodnota: x }); }
      if (tx.nepodporovane) add('info', `Znaky ${tx.nepodporovane} písmo nemá – vynechají se.`, ['text.obsah']);
    }
    if (p.tisk.uhel > 50) add('info', `Povolený převis ${f(p.tisk.uhel, 0)}° – díly jsou navržené na 45°.`, ['tisk.uhel']);
    add('info', 'Výtisk má mezi vrstvami spáry, ve kterých drží těsto. Myjte ho hned ručně ve vlažné vodě; vhodnost pro potraviny závisí na filamentu i trysce.', []);
    return H;
  }

  /* ---------------- kalibrace, kusovník, odhady ---------------- */
  function kalibrace(p) {
    const zao = x => Math.round(x * 100) / 100, o = odvozene(p), R = [];
    /* čtyři různé hodnoty kolem nynější vůle, vždy uvnitř mezí pole (jinak by se po „Použít“ tiše ořízly) */
    const rada = pole => {
      const [a, b] = MEZE[pole], k = Math.min(p.tisk.krokKalibrace, Math.floor((b - a) / 3 * 100) / 100), z = Math.min(b - 2 * k, Math.max(a + k, vezmi(p, pole)));
      return [-1, 0, 1, 2].map(i => zao(z + i * k));
    };
    R.push({ id: 'vule', nazev: 'Díra kolečka na ose', hodnoty: rada('osa.vule'), jednotka: 'mm vůle', pole: 'osa.vule', vzorek: o.sr ? '' : 'cep', navod: o.sr ? 'Zkuste skutečným šroubem: nejtěsnější díra, ve které se volně otáčí.' : 'Nejtěsnější díra, ve které se zkušební čep volně otáčí.' });
    if (!o.sr) R.push({ id: 'krytka', nazev: 'Krytka na čep', hodnoty: rada('osa.vuleKrytky'), jednotka: 'mm vůle', pole: 'osa.vuleKrytky', vzorek: 'cep', navod: 'Díra, na které čep drží sám, ale rukou jde ještě stáhnout.' });
    if (p.druh === 'kruzitko') R.push({ id: 'pata', nazev: 'Čep paty v rameni', hodnoty: rada('kruz.vule'), jednotka: 'mm vůle', pole: 'kruz.vule', vzorek: 'pata', navod: 'Díra, ve které se čep paty točí lehce a neviklá se.' });
    return R;
  }
  function kusovnik(p, model) {
    const o = odvozene(p), ks = p.tisk.kusu, r = [];
    for (const d of model ? model.dily : []) {
      const jiz = r.find(x => x.d.skupina && x.d.skupina === d.skupina);
      if (jiz) jiz.ks += ks; else r.push({ druh: 'tisk', nazev: d.skupina || d.nazev, ks, d, pozn: d.pozn || '' });
    }
    if (o.tyc) {
      r.push({ druh: 'nakup', nazev: `Nerezová závitová tyč ${o.sr.nazev} × ${o.sroubL} mm`, ks, pozn: 'zkrátit na míru' });
      r.push({ druh: 'nakup', nazev: `Nerezová pojistná matice ${o.sr.nazev}`, ks: 2 * ks, pozn: 'dotáhnout jen tak, aby se kolečko točilo' });
    } else if (o.sr) {
      r.push({ druh: 'nakup', nazev: `Nerezový šroub ${o.sr.nazev} × ${o.sroubL} mm`, ks, pozn: `potřeba nejméně ${fmt(o.sroubMin, 0)} mm` });
      r.push({ druh: 'nakup', nazev: `Nerezová pojistná matice ${o.sr.nazev}`, ks, pozn: 'dotáhnout jen tak, aby se kolečko točilo' });
    }
    return r;
  }
  function odhadSlicer(dily, p) {
    const mat = MATERIALY[p.tisk.material], ks = p.tisk.kusu, vypln = p.tisk.vypln / 100;
    let V = 0, Vp = 0;
    for (const d of dily) { const sk = Math.min(d.objem, (d.plocha || 0) * p.tisk.steny * 0.45); V += sk + (d.objem - sk) * vypln; Vp += d.objem; }
    return Object.assign(G.odhadTisku(V * ks, mat.hustota, { dilu: dily.length * ks }), { gPlny: Vp * ks / 1000 * mat.hustota });
  }
  /** „100–240“, u jediného průměru jen „100“. */
  const rozsahPrumeru = o => (o.c.prumery.length > 1 ? fmt(o.c.prumery[0]) + '–' : '') + fmt(o.c.posl);
  /** Klíčové rozměry do výkresu a výsledků: [[popis, hodnota]]. */
  function rozmery(p, o) {
    const k = o.k, r = [['Kolečko', `Ø ${fmt(p.kolo.d)} mm`], ['Břit', `${fmt(k.e, 2)} mm`]];
    if (k.H) r.push(['Vlna × rozteč', `${fmt(k.H)} × ${fmt(k.lambda)} mm`]);
    if (k.hPerf) r.push(['Řez / můstek', `${fmt(k.lambda - p.ostri.mustek)} / ${fmt(p.ostri.mustek)} mm`]);
    if (k.zatav) r.push(['Přesah břitu', `${fmt(k.nuz)} mm`], ['Přítlačné kroužky', `2 × ${fmt(k.c)} mm`]);
    r.push(['Náboj', `Ø ${fmt(2 * k.rn)} × ${fmt(k.Th)} mm`], ['Osa', o.sr ? `${o.sr.nazev} × ${o.sroubL} mm` : `Ø ${fmt(o.d)} × ${fmt(o.cepL)} mm`], ['Díra osy', `Ø ${fmt(2 * o.rh, 2)} mm`]);
    if (p.druh === 'pasky') r.push(['Šířka pásku', `${fmt(o.v.P)} mm`], ['Koleček', String(o.v.n)]);
    if (p.druh === 'kruzitko') r.push(['Průměry koleček', `${rozsahPrumeru(o)} mm`], ['Krok průměru', `${fmt(p.kruz.krok)} mm`], ['Rameno', `${fmt(-o.c.xe + o.c.xF)} × ${fmt(o.c.w)} × ${fmt(o.c.t)} mm`]);
    else r.push(['Mezera vidlice', `${fmt(o.v.g)} mm`], ['Rukojeť', `${fmt(p.rukojet.delka)} × ${fmt(p.rukojet.sirka)} × ${fmt(o.v.t)} mm`]);
    r.push(['Těsto', `${fmt(p.testo.tl)} mm`]);
    return r;
  }
  function popis(p) {
    const o = odvozene(p), z = `${NAZVY.druh[p.druh]} · Ø ${fmt(p.kolo.d, 0)} mm · ${NAZVY.typ[o.k.typ]}`;
    return z + (p.druh === 'pasky' ? ` · ${p.pasky.pocet} × ${fmt(p.pasky.sirka)} mm` : p.druh === 'kruzitko' ? ` · ${rozsahPrumeru(o)} mm` : '');
  }

  const TYP = 'radlo';
  const API = {
    AKTUALIZACE, TESTA, MATERIALY, BARVY, SROUBY, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY,
    normalizuj, predvolba, odvozene, pulSirka, stenaOka, hranyR, textPro, kontroly, kalibrace, kusovnik, odhadSlicer, rozsahPrumeru, rozmery, popis,
    ulozProjekt: p => G.projektJson(TYP, p, 1), nactiProjekt: t => G.nactiProjektJson(t, TYP, normalizuj, 'Rádlo na těsto'),
    kopie, vezmi, poloz: G.poloz, fmt,
  };
  API.postav = (w, p, volby) => (uzel ? require('./stavba.js') : window.RADLO_STAVBA).postav(w, p, volby, API);
  if (uzel) module.exports = API; else window.RADLO = API;
})();
