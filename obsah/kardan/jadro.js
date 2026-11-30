/* Kardanový kloub – jádro generátoru (bez DOM a bez three.js, spustitelné v node).
   Díly: dvě vidlice (náboj + dvě ucha s otvory) a kříž se čtyřmi čepy; dvojitý kardan má navíc prostřední díl
   (dvojitou vidlici, obě vidlice ve fázi) – úhel se dělí na dva klouby a nerovnoměrnost se vyruší.

   Místní souřadnice vidlice: osa vidlice = z (od náboje ke kříži), střed kříže v počátku, osa čepů = x,
   ucha leží v |x| ≥ xi (vnitřní plocha ucha), široká |y| ≤ we, sahají od mostu z = −H po zaoblenou špičku z = +we.
   Most (plný kotouč Ø vidlice) z ∈ [−H − tb, −H], pod ním náboj (nebo plný čep) až po čelo z = zKonec.
   Kříž: čepy do vidlice A podél x, do vidlice B podél y, tloušťka těla podél z.

   Kinematika (rám K): vstupní hřídel = osa Z', lom v rovině X'Z', výstup b = (sin β, 0, cos β).
   φ = natočení vstupní vidlice, φ = 0 ⇔ čepy vstupní vidlice kolmo k rovině lomu (pA = Y').
   ω2/ω1 = cos β / (1 − sin²β · sin²φ), tan φ2 = cos β · tan φ.

   Tisk vcelku (print-in-place): celý kloub leží osou vodorovně a je pootočený o 45° kolem osy, takže všechny čtyři čepy
   míří šikmo 45° – kulaté čepy i otvory jsou bez převisu nad 45°. Spodek se zarovná rovinou podložky ve výšce
   dB = Ø vidlice / 2 · cos 45° pod osou (ucha se seříznou, menší náboje dostanou kýl 45° až na podložku).
   Ostatní způsoby: vidlice stojí nábojem na podložce (vodorovné otvory jako kapka), kříž leží naplocho.

   Tabulky: šrouby a matice ISO 4762 / 4032, pera DIN 6885 (stejná tabulka jako remenice/jadro.js), pevnosti materiálů –
   typické hodnoty tištěných dílů, ověřit měřením (11/2026). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = G.fmt, kopie = G.kopie;
  const S2 = Math.SQRT2, R2 = Math.SQRT1_2, RAD = Math.PI / 180;

  /* ---------------- tabulky ---------------- */
  /** Hustota (g/cm³), pevnost v tahu v rovině vrstvy a napříč vrstvami (MPa), přípustné přetvoření zacvaknutí (%) – typické, ověřit. */
  const MATERIALY = {
    PETG: { nazev: 'PETG', hustota: 1.27, sXY: 45, sZ: 28, eps: 4 },
    PLA: { nazev: 'PLA', hustota: 1.24, sXY: 55, sZ: 30, eps: 2.5 },
    ABS: { nazev: 'ABS', hustota: 1.04, sXY: 38, sZ: 20, eps: 3 },
    ASA: { nazev: 'ASA', hustota: 1.07, sXY: 40, sZ: 22, eps: 3 },
    PA: { nazev: 'PA (nylon)', hustota: 1.14, sXY: 50, sZ: 30, eps: 6 },
  };
  /** Šrouby ISO 4762 a matice ISO 4032: d, s = klíč matice, m = výška matice, dh / kh = hlava, predvrt = otvor pro závit do plastu,
      drzeni = orientační přídržná síla stavěcího šroubu (N), predpeti = rozumné předpětí do plastu (N) – typické, ověřit. */
  const SROUBY = {
    M3: { d: 3, s: 5.5, m: 2.4, dh: 5.5, kh: 3, predvrt: 2.5, drzeni: 350, predpeti: 500 },
    M4: { d: 4, s: 7, m: 3.2, dh: 7, kh: 4, predvrt: 3.3, drzeni: 550, predpeti: 800 },
  };
  /** Pera DIN 6885: [hřídel nad, do, šířka pera b, hloubka drážky v náboji t2] – stejná tabulka jako remenice/jadro.js (PERA). */
  const PERA = [[6, 8, 2, 1.0], [8, 10, 3, 1.4], [10, 12, 4, 1.8], [12, 17, 5, 2.3], [17, 22, 6, 2.8], [22, 30, 8, 3.3], [30, 38, 10, 3.3]];
  const PERO = d => { const x = PERA.find(([a, b]) => d > a && d <= b); return x ? { b: x[2], t2: x[3] } : null; };
  const DELKY_SROUBU = [4, 5, 6, 8, 10, 12, 14, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 70, 80];
  const delkaSroubu = L => DELKY_SROUBU.find(x => x >= L) || Math.ceil(L / 10) * 10;
  const STANDARD_SROUBU = L => [...DELKY_SROUBU].reverse().find(x => x <= L) || DELKY_SROUBU[0];

  /** Typické hřídele (ověřit posuvkou, 11/2026): tvar otvoru, průměr, přes plošku. */
  const HRIDELE = [
    { id: 'k3', nazev: 'kulatá 3 mm', otvor: 'kruh', hridel: 3 }, { id: 'k4', nazev: 'kulatá 4 mm', otvor: 'kruh', hridel: 4 },
    { id: 'k5', nazev: 'kulatá 5 mm', otvor: 'kruh', hridel: 5 }, { id: 'k6', nazev: 'kulatá 6 mm', otvor: 'kruh', hridel: 6 },
    { id: 'k8', nazev: 'kulatá 8 mm', otvor: 'kruh', hridel: 8 }, { id: 'k10', nazev: 'kulatá 10 mm', otvor: 'kruh', hridel: 10 },
    { id: 'k12', nazev: 'kulatá 12 mm', otvor: 'kruh', hridel: 12 }, { id: 'i14', nazev: 'kulatá 1/4″ (6,35 mm)', otvor: 'kruh', hridel: 6.35 },
    { id: 'd5', nazev: 'D 5 mm, přes plošku 4,5 (NEMA 17)', otvor: 'd', hridel: 5, ploska: 4.5 },
    { id: 'd6', nazev: 'D 6 mm, přes plošku 5,5', otvor: 'd', hridel: 6, ploska: 5.5 },
    { id: 'd8', nazev: 'D 8 mm, přes plošku 7,5 (NEMA 23)', otvor: 'd', hridel: 8, ploska: 7.5 },
    { id: 'h14', nazev: 'šestihran 1/4″ (bit 6,35)', otvor: 'sestihran', hridel: 6.35 },
    { id: 'h8', nazev: 'šestihran 8 mm', otvor: 'sestihran', hridel: 8 },
    { id: 'c8', nazev: 'čtyřhran 8 mm', otvor: 'ctyrhran', hridel: 8 }, { id: 'c38', nazev: 'čtyřhran 3/8″ (ořech 9,53)', otvor: 'ctyrhran', hridel: 9.53 },
    { id: 'p10', nazev: '10 mm s perem 3 mm', otvor: 'pero', hridel: 10 }, { id: 'p12', nazev: '12 mm s perem 4 mm', otvor: 'pero', hridel: 12 },
  ];
  /** Nastaví hřídel náboje A / B podle předvolby (u stejných nábojů obě strany). */
  function nastavHridel(q, strana, id) {
    const h = HRIDELE.find(x => x.id === id); if (!h) return;
    const n = q[strana === 'B' ? 'nabojB' : 'nabojA'];
    n.otvor = h.otvor; n.hridel = h.hridel; if (h.ploska) n.ploska = h.ploska;
    if (n.prumer < h.hridel + 7) n.prumer = Math.ceil(h.hridel + 9);
    if (q.stejne) q.nabojB = kopie(q.nabojA);
  }

  const NAZVY = {
    druh: { jednoduchy: 'jednoduchý kardan', dvojity: 'dvojitý kardan (homokinetický)' },
    ulozeni: { tisk: 'tisk vcelku (print-in-place)', kovove: 'kovové čepy (kolík, šroub)', zacvak: 'zacvakávací kříž' },
    kov: { kolik: 'kolík / drát / hřebík', sroub: 'šroub s maticí' },
    otvor: { kruh: 'kulatý', d: 'D (s ploškou)', sestihran: 'šestihran', ctyrhran: 'čtyřhran', pero: 'drážka pro pero', cep: 'plný čep kulatý', cepHex: 'plný čep šestihranný' },
    jisteni: { zadne: 'bez jištění', stavec: 'stavěcí šroub s maticí', svera: 'rozříznutý náboj se svěrným šroubem' },
  };

  const NABOJ = { otvor: 'd', hridel: 5, ploska: 4.5, vule: 0.15, prumer: 16, delka: 15, jisteni: 'stavec', sroub: 'M3' };
  const VYCHOZI = {
    verze: 1, nazev: 'Kardanový kloub', diry: 'kapka',
    druh: 'jednoduchy',
    ulozeni: 'tisk',
    kriz: { cep: 4, vule: 0.4, vuleOsova: 0.3, delkaCepu: 1.5 },
    kov: { typ: 'kolik', prumer: 3, sroub: 'M3', vule: 0.2, presah: 0.05 },
    vidlice: { prumer: 26, ucho: 6, hloubka: 13, most: 3, mezera: 0.8 },
    stred: { delka: 46 },
    stejne: true,
    nabojA: kopie(NABOJ),
    nabojB: kopie(NABOJ),
    tisk: { material: 'PETG', vrstva: 0.2, uhel: 45, krok: 0.1, kalibrace: false },
    mech: { moment: 0.15, uhel: 20, otacky: 300 },
  };
  const MEZE_NABOJE = { otvor: null, hridel: [1, 40], ploska: [0.5, 40], vule: [-0.3, 1], prumer: [4, 80], delka: [3, 120] };
  const MEZE = {
    'kriz.cep': [1.5, 20], 'kriz.vule': [0, 1.5], 'kriz.vuleOsova': [0, 1.5], 'kriz.delkaCepu': [0.3, 10],
    'kov.prumer': [1, 10], 'kov.vule': [-0.2, 1], 'kov.presah': [-0.3, 0.3],
    'vidlice.prumer': [8, 120], 'vidlice.ucho': [1.5, 30], 'vidlice.hloubka': [3, 120], 'vidlice.most': [1, 30], 'vidlice.mezera': [0.2, 5],
    'stred.delka': [10, 400],
    'tisk.vrstva': [0.05, 0.5], 'tisk.uhel': [20, 75], 'tisk.krok': [0.02, 0.3],
    'mech.moment': [0, 200], 'mech.uhel': [0, 80], 'mech.otacky': [1, 20000],
  };
  for (const s of ['A', 'B']) for (const [k, m] of Object.entries(MEZE_NABOJE)) if (m) MEZE[`naboj${s}.${k}`] = m;
  const VYCTY = {
    diry: ['kapka', 'kruh'], druh: Object.keys(NAZVY.druh), ulozeni: Object.keys(NAZVY.ulozeni),
    'kov.typ': Object.keys(NAZVY.kov), 'kov.sroub': Object.keys(SROUBY), 'tisk.material': Object.keys(MATERIALY),
  };
  for (const s of ['A', 'B']) { VYCTY[`naboj${s}.otvor`] = Object.keys(NAZVY.otvor); VYCTY[`naboj${s}.jisteni`] = Object.keys(NAZVY.jisteni); VYCTY[`naboj${s}.sroub`] = Object.keys(SROUBY); }

  /** Předvolby: druhy (první skupina), pak typické použití – jen odchylky od výchozího projektu. */
  const PREDVOLBY = [
    { id: 'jednoduchy', skupina: 'druh', nazev: 'Jednoduchý kardan', popis: 'tisk vcelku, vidlice Ø 26, hřídel 5 mm D, stavěcí šroub M3', p: {} },
    { id: 'dvojity', skupina: 'druh', nazev: 'Dvojitý kardan', popis: 'homokinetický, úhel se dělí na dva klouby, vidlice ve fázi',
      p: { nazev: 'Dvojitý kardan', druh: 'dvojity', mech: { uhel: 40 } } },
    { id: 'rc', nazev: 'Malý pro modely / RC', popis: 'hřídel 4 mm, vidlice Ø 21, čep Ø 3, tisk vcelku',
      p: { nazev: 'Kardan RC', kriz: { cep: 3 }, vidlice: { prumer: 21, ucho: 4.8, hloubka: 10.5, most: 2.5 },
        nabojA: { otvor: 'kruh', hridel: 4, prumer: 14, delka: 13, jisteni: 'stavec', sroub: 'M3' }, mech: { moment: 0.08, otacky: 1000 } } },
    { id: 'robot', nazev: 'Robotika / krokový motor', popis: 'vstup 5 mm D (NEMA 17), výstup 8 mm se svěrným nábojem',
      p: { nazev: 'Kardan 5–8 mm', kriz: { cep: 4.5 }, vidlice: { prumer: 28, ucho: 6.5, hloubka: 14, most: 3 }, stejne: false,
        nabojA: { otvor: 'd', hridel: 5, ploska: 4.5, prumer: 17, delka: 16, jisteni: 'stavec', sroub: 'M3' },
        nabojB: { otvor: 'kruh', hridel: 8, prumer: 20, delka: 18, jisteni: 'svera', sroub: 'M3' }, mech: { moment: 0.15 } } },
    { id: 'bit', nazev: 'Prodloužení klíče / kličkový pohon', popis: 'šestihran 1/4″ – vstup na bit, výstup plný šestihranný čep',
      p: { nazev: 'Kardanový nástavec 1/4″', kriz: { cep: 5 }, vidlice: { prumer: 32, ucho: 7.5, hloubka: 16, most: 3.5 }, stejne: false,
        nabojA: { otvor: 'sestihran', hridel: 6.35, vule: 0.2, prumer: 18, delka: 18, jisteni: 'zadne' },
        nabojB: { otvor: 'cepHex', hridel: 6.35, vule: 0, prumer: 14, delka: 22, jisteni: 'zadne' }, mech: { moment: 0.3, uhel: 25, otacky: 120 } } },
    { id: 'velky', nazev: 'Větší kloub 8–12 mm', popis: 'hřídel 10 mm s perem, vidlice Ø 40, čep Ø 8, stavěcí šroub M4',
      p: { nazev: 'Kardan 10 mm', kriz: { cep: 8, vule: 0.5, vuleOsova: 0.35 }, vidlice: { prumer: 40, ucho: 9, hloubka: 20.5, most: 4.5, mezera: 1 },
        nabojA: { otvor: 'pero', hridel: 10, vule: 0.2, prumer: 26, delka: 22, jisteni: 'stavec', sroub: 'M4' }, mech: { moment: 1, otacky: 200 } } },
    { id: 'dvojity_uhel', nazev: 'Dvojitý pro velký úhel', popis: 'dva klouby po 35°, celkem až 70°, střední díl 50 mm',
      p: { nazev: 'Dvojitý kardan 70°', druh: 'dvojity', stred: { delka: 50 }, mech: { uhel: 60 } } },
    { id: 'kovove', nazev: 'Na kovové kolíky Ø 3', popis: 'vidlice a kříž zvlášť, čepy z drátu / hřebíku Ø 3 mm',
      p: { nazev: 'Kardan s kolíky', ulozeni: 'kovove', kov: { typ: 'kolik', prumer: 3 }, vidlice: { prumer: 26, ucho: 4, hloubka: 13 } } },
    { id: 'sroub', nazev: 'Na šrouby M3', popis: 'osa A dlouhý šroub s maticí v uchu, osa B dva šrouby do kříže',
      p: { nazev: 'Kardan se šrouby', ulozeni: 'kovove', kov: { typ: 'sroub', sroub: 'M3', vule: 0.3 }, vidlice: { prumer: 28, ucho: 4.5, hloubka: 14 }, mech: { moment: 0.12 } } },
    { id: 'zacvak', nazev: 'Zacvakávací kříž', popis: 'tenká dlouhá ucha se roztáhnou, čepy s náběhem 45°',
      p: { nazev: 'Zacvakávací kardan', ulozeni: 'zacvak', kriz: { cep: 4, delkaCepu: 1.4 }, vidlice: { prumer: 18, ucho: 3, hloubka: 14, most: 2.5 }, nabojA: { prumer: 14, delka: 13 }, tisk: { material: 'PETG' } } },
  ];

  /* ---------------- normalizace ---------------- */
  function normalizuj(vstup) {
    const r = G.normalizuj(vstup, { VYCHOZI, MEZE, VYCTY });
    if (r.p.stejne) r.p.nabojB = kopie(r.p.nabojA);
    return r;
  }
  function predvolba(id) {
    const v = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[0];
    const q = G.slij(kopie(VYCHOZI), v.p);
    if (v.p.nabojA && !v.p.nabojB && q.stejne) q.nabojB = kopie(q.nabojA);
    return normalizuj(q).p;
  }
  const naboj = (p, s) => (s === 'B' && !p.stejne ? p.nabojB : p.nabojA);

  /* ---------------- odvozené rozměry ---------------- */
  /** Otvor náboje: r = poloměr (s vůlí), rMax = nejvzdálenější bod profilu od osy, prvek míří ve směru „nahoru“ profilu. */
  function otvorNaboje(n) {
    const v = n.vule, d = n.hridel, r = (d + v) / 2;
    switch (n.otvor) {
      case 'd': { const f = n.ploska - d / 2 + v / 2; return { typ: 'd', r, f, rMax: r, chyba: n.ploska <= d / 2 || n.ploska >= d ? `rozměr přes plošku musí být mezi ${fmt(d / 2, 2)} a ${fmt(d, 2)} mm` : '' }; }
      case 'sestihran': { const s = d + v; return { typ: 'sestihran', s, r: s / 2, rMax: s / Math.sqrt(3) }; }
      case 'ctyrhran': { const s = d + v; return { typ: 'ctyrhran', s, r: s / 2, rMax: s * R2 }; }
      case 'pero': {
        const pr = PERO(d);
        if (!pr) return { typ: 'pero', r, rMax: r, chyba: `pro hřídel Ø ${fmt(d, 2)} mm není pero DIN 6885 (hřídel 6–38 mm)` };
        const b = pr.b + v, x = d / 2 + pr.t2 + v / 2;
        return { typ: 'pero', r, rMax: Math.hypot(x, b / 2), pero: { b, bNom: pr.b, t2: pr.t2, x } };
      }
      case 'cep': return { typ: 'cep', r: d / 2, rMax: 0, plny: true };
      case 'cepHex': return { typ: 'cepHex', r: d / 2, s: d, rMax: 0, plny: true };
      default: return { typ: 'kruh', r, rMax: r };
    }
  }
  /** Náboj jedné strany: poloměr, délky, jištění (stavěcí šroub / svěrný). zTop = spodek mostu. */
  function odvozenyNaboj(p, n, zTop, Ry) {
    const ot = otvorNaboje(n), S = SROUBY[n.sroub];
    const out = { ot, S, zTop };
    if (ot.plny) {
      out.Rh = ot.typ === 'cepHex' ? ot.s / Math.sqrt(3) : ot.r;
      out.tr = Math.max(0, Ry - out.Rh);
      out.zKonec = zTop - out.tr - n.delka;
      out.Lvalec = n.delka;
      out.jisteni = 'zadne';
      return out;
    }
    out.Rh = n.prumer / 2;
    out.tr = Math.max(0, Ry - out.Rh);
    out.zKonec = zTop - n.delka;
    out.Lvalec = n.delka - out.tr;
    out.jisteni = n.jisteni;
    out.zs = out.zKonec + Math.max(out.Lvalec, 0) / 2;
    if (n.jisteni === 'stavec') {
      const sm = S.s + 0.3, mm = S.m + 0.3;
      out.stavec = { rd: S.d / 2 + 0.15, s: sm, m: mm, r0: Math.max(ot.rMax, ot.r) + 0.6 };
      out.stavec.r1 = out.stavec.r0 + mm;
    }
    if (n.jisteni === 'svera') {
      const rd = S.d / 2 + 0.15, hs = Math.max(ot.rMax, ot.r) + rd + 1.2;
      const Ll = Math.max(S.m + 2.6, 4);
      out.svera = { rd, hs, Ll, top: hs + rd + 2.2, sterbina: 1.0, matS: S.s + 0.3, matM: S.m + 0.3, delka: delkaSroubu(2 * Ll - 0.5) };
    }
    return out;
  }
  function odvozene(p) {
    const v = p.vidlice, k = p.kriz, Ry = v.prumer / 2, tu = v.ucho, xi = Ry - tu, ga = k.vuleOsova, g = v.mezera;
    const we = Math.min(xi - g, Math.sqrt(Math.max(Ry * Ry - (xi + 0.6 * tu) ** 2, 0))), hc = xi - ga, H = v.hloubka, tb = v.most;
    const o = { Ry, tu, xi, we, hc, ga, g, H, tb, dno: Math.max(0.8, 2 * p.tisk.vrstva), chyba: '' };
    const kov = p.ulozeni === 'kovove';
    if (kov) {
      const S = SROUBY[p.kov.sroub], d = p.kov.typ === 'sroub' ? S.d : p.kov.prumer;
      o.d = d; o.rp = d / 2; o.rh = d / 2 + p.kov.vule / 2;
      if (p.kov.typ === 'sroub') { o.rKx = d / 2 + 0.15; o.rKy = S.predvrt / 2; o.S = S; }
      else { o.rKx = o.rKy = d / 2 - p.kov.presah / 2; }
      o.hz = Math.min(hc, Math.max(o.rKx, o.rKy) + 1.8);
      o.Lp = tu;
    } else {
      o.rp = k.cep / 2; o.rh = o.rp + k.vule / 2;
      o.hz = Math.min(hc, o.rp + 1.5);
      if (p.ulozeni === 'tisk') o.Lp = Math.min(tu - ga - o.dno, tu - ga - o.rh - S2 * o.dno);
      else { o.Lp = Math.min(k.delkaCepu, tu - 0.2); o.srazeni = Math.min(o.Lp * 0.6, o.rp * 0.5); }
    }
    o.dosah = xi + (kov ? tu : o.Lp);     // konec čepu od středu kříže
    o.dB = R2 * Ry;                       // podložka pod osou (tisk vcelku)
    o.zTop = -H - tb;
    o.A = odvozenyNaboj(p, naboj(p, 'A'), o.zTop, Ry);
    o.B = odvozenyNaboj(p, naboj(p, 'B'), o.zTop, Ry);
    // střední díl dvojitého kardanu: tyč mezi mosty, kužel 45°
    o.Rm = Math.max(Math.min(Ry * 0.62, Ry - 1), 3);
    o.Lm = p.stred.delka;
    o.LmMin = 2 * (H + tb + (Ry - o.Rm)) + 2;
    // úhel: odhad z dotyku špičky ucha protější vidlice s mostem (lom kolem osy čepu)
    o.betaOdhad = uhelDotyku(we, Ry, H);
    o.dvojity = p.druh === 'dvojity';
    o.delkaKloubu = 2 * (H + tb) + (o.A.zTop - o.A.zKonec) + (o.B.zTop - o.B.zKonec) + (o.dvojity ? o.Lm : 0);
    if (!(xi > 0.5) || !(we > 0.5)) o.chyba = 'ucho je silnější než poloměr vidlice';
    else if (hc <= o.rp + 0.6) o.chyba = 'kříž je mezi uchy příliš malý pro čep';
    else if (!(o.Lp > 0.2)) o.chyba = 'čep kříže se do ucha nevejde (ucho je příliš tenké)';
    else if (o.A.ot.chyba || o.B.ot.chyba) o.chyba = o.A.ot.chyba || o.B.ot.chyba;
    else if (o.A.Lvalec < 1 || o.B.Lvalec < 1) o.chyba = 'náboj je kratší než přechod z vidlice';
    else if (o.dvojity && o.Lm < o.LmMin - 1e-9) o.chyba = 'střední díl je kratší než dvě vidlice';
    return o;
  }
  /** Úhel, při kterém se nejvzdálenější bod špičky ucha (y = R, z = −we) dotkne mostu protější vidlice v hloubce H. */
  function uhelDotyku(we, R, H) {
    const L = Math.hypot(we, R), a0 = Math.atan2(we, R);   // we cos β + R sin β = L sin(β + a0)
    if (H >= L) return 90;
    return Math.max(0, (Math.asin(H / L) - a0) / RAD);
  }

  /* ---------------- kinematika ---------------- */
  /** Poměr ω2/ω1 jednoduchého kloubu při lomu β a natočení φ (stupně). */
  const pomer = (beta, phi) => Math.cos(beta * RAD) / (1 - (Math.sin(beta * RAD) * Math.sin(phi * RAD)) ** 2);
  /** Natočení výstupu (stupně, spojitě): tan φ2 = cos β tan φ. */
  function natoceni(beta, phi) {
    const f = phi * RAD, r = Math.atan2(Math.cos(beta * RAD) * Math.sin(f), Math.cos(f));
    return phi + (((r - f) / RAD + 540) % 360 - 180);
  }
  /** Největší úhlové zpoždění výstupu (stupně): atan((1 − cos β) / (2 √cos β)). */
  const zpozdeniMax = beta => { const c = Math.cos(beta * RAD); return Math.atan((1 - c) / (2 * Math.sqrt(c))) / RAD; };
  /** Průběh přes jednu otáčku vstupu: φ, ω2/ω1 a zpoždění výstupu (stupně); u dvojitého je výstup rovnoměrný
      (vyrušení ověřuje test numericky z poloh) a nerovnoměrně se točí jen střední díl (stred, zpStred). */
  function prubeh(p, n = 72) {
    const b = p.mech.uhel, dv = p.druh === 'dvojity', bj = dv ? b / 2 : b, out = [];
    for (let i = 0; i <= n; i++) {
      const phi = 360 * i / n, st = pomer(bj, phi), zs = natoceni(bj, phi) - phi;
      out.push({ phi, stred: st, zpStred: zs, pomer: dv ? 1 : st, zp: dv ? 0 : zs });
    }
    return out;
  }

  /* ---------------- polohy dílů (rám K) ---------------- */
  const krizV = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const normV = a => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
  /** Matice 4×4 po sloupcích (jako manifold transform): sloupce = obrazy os x, y, z, posun t. */
  const matice = (x, y, z, t = [0, 0, 0]) => [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, t[0], t[1], t[2], 1];
  /** Polohy dílů pro lom beta (celkový, stupně) a natočení vstupu psi: {A, K1, B[, M, K2]} – matice místní → K. */
  function poloha(p, o, beta, psi) {
    const s = Math.sin(psi * RAD), c = Math.cos(psi * RAD), Z = [0, 0, 1];
    const pA = [-s, c, 0], out = {};
    out.A = matice(pA, krizV(Z, pA), Z);
    if (p.druh === 'dvojity') {
      const b1 = beta / 2 * RAD, m = [Math.sin(b1), 0, Math.cos(b1)], b = [Math.sin(beta * RAD), 0, Math.cos(beta * RAD)];
      const pM = normV(krizV(m, pA)), C2 = [m[0] * o.Lm, 0, m[2] * o.Lm];
      out.K1 = matice(pA, pM, krizV(pA, pM));
      out.M = matice(pM, krizV(m, pM), m, [C2[0] / 2, 0, C2[2] / 2]);
      const pB = normV(krizV(b, pM)), mb = [-b[0], -b[1], -b[2]];
      out.K2 = matice(pM, pB, krizV(pM, pB), C2);
      out.B = matice(pB, krizV(mb, pB), mb, C2);
      out.osaB = b; out.stredB = C2;
    } else {
      const b = [Math.sin(beta * RAD), 0, Math.cos(beta * RAD)], pB = normV(krizV(b, pA)), mb = [-b[0], -b[1], -b[2]];
      out.K1 = matice(pA, pB, krizV(pA, pB));
      out.B = matice(pB, krizV(mb, pB), mb);
      out.osaB = b; out.stredB = [0, 0, 0];
    }
    return out;
  }
  /** Natočení výstupní vidlice (stupně) změřené z poloh – úhel osy čepů B kolem osy b od polohy při psi = 0. */
  function natoceniVystupu(p, o, beta, psi) {
    const P0 = poloha(p, o, beta, 0), P = poloha(p, o, beta, psi), b = P.osaB;
    const e0 = [P0.B[0], P0.B[1], P0.B[2]], e = [P.B[0], P.B[1], P.B[2]];
    const x = krizV(e0, e);
    return Math.atan2(x[0] * b[0] + x[1] * b[1] + x[2] * b[2], e0[0] * e[0] + e0[1] * e[1] + e0[2] * e[2]) / RAD;
  }
  /** Násobení matic 4×4 (po sloupcích) a převod bodu. */
  function nasob(a, b) {
    const r = new Array(16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + i] * b[j * 4 + k]; r[j * 4 + i] = s; }
    return r;
  }
  /** Rám zobrazení: vstupní hřídel podél +X, lom ve vodorovné rovině XY (Z' → X, X' → Y, Y' → Z). */
  const POHLED = matice([0, 1, 0], [0, 0, 1], [1, 0, 0]);
  /** Tisková poloha tisku vcelku: osa vodorovně (Z' → X), čepy šikmo 45° (X' → (0, ½√2, −½√2), Y' → (0, ½√2, ½√2)). */
  const TISK = matice([0, R2, -R2], [0, R2, R2], [1, 0, 0]);

  /* ---------------- mechanika ---------------- */
  /** Napětí v čepech, uchách a náboji při momentu mech.moment a lomu mech.uhel; bezpečnost 2 proti typické pevnosti tisku. */
  function mechanika(p, o) {
    const m = MATERIALY[p.tisk.material], k = 2, T = p.mech.moment * 1000, dv = p.druh === 'dvojity';
    const bj = (dv ? p.mech.uhel / 2 : p.mech.uhel) * RAD, Tk = T / Math.cos(bj);
    const lezi = p.ulozeni === 'tisk', kov = p.ulozeni === 'kovove';
    const sPin = lezi ? (m.sXY + m.sZ) / 2 : m.sXY;         // čep: vcelku 45° k vrstvám, zacvak naplocho
    const sUcho = lezi ? m.sXY : m.sZ;                      // ohyb ucha: vstoje napříč vrstvami
    const prvky = [];
    const pridej = (nazev, popis, napeti, dov, moment) => prvky.push({ nazev, popis, napeti, dov, vyuziti: dov > 0 ? napeti / dov : Infinity, moment: !!moment });
    const Lc = kov ? o.tu : Math.max(o.Lp, 0.1), a = o.xi + Lc / 2, F = Tk / (2 * a);
    if (kov) {
      const A = Math.PI * o.rp ** 2;
      pridej('Kovový čep – střih', `síla na čep ${fmt(F, 0)} N, Ø ${fmt(2 * o.rp, 1)} mm, ocel (dovoleno ≈ 60 MPa)`, F / A, 60);
    } else {
      const A = Math.PI * o.rp ** 2, Mb = F * (Lc / 2 + o.ga), sb = 32 * Mb / (Math.PI * (2 * o.rp) ** 3);
      pridej('Čep kříže – střih', `síla na čep ${fmt(F, 0)} N (rameno ${fmt(a, 1)} mm)`, F / A, 0.5 * sPin / k);
      pridej('Čep kříže – ohyb', `u těla kříže, čep v uchu ${fmt(Lc, 1)} mm`, sb, sPin / k);
    }
    pridej('Ucho – otlačení otvoru', `tlak čepu na stěnu otvoru, styk ${fmt(Lc, 1)} mm`, F / (2 * o.rp * Lc), 0.5 * m.sXY / k);
    const W = o.tu * (2 * o.we) ** 2 / 6;
    pridej('Ucho – ohyb u mostu', `rameno ${fmt(o.H, 1)} mm, průřez ${fmt(o.tu, 1)} × ${fmt(2 * o.we, 1)} mm${lezi ? '' : ', napříč vrstvami'}`, F * o.H / W, sUcho / k);
    pridej('Ucho – vytržení otvoru', `stěna kolem otvoru ${fmt(o.we - o.rh, 1)} mm`, F / (2 * Math.max(o.we - o.rh, 0.05) * o.tu), 0.5 * sUcho / k);
    for (const s of ['A', 'B']) {
      const n = naboj(p, s), h = o[s], ot = h.ot, Ts = s === 'B' && !dv ? Tk : T, jm = s === 'A' ? 'vstup' : 'výstup';
      if (ot.plny) {
        const d = 2 * ot.r, tau = 16 * Ts / (Math.PI * d ** 3);
        pridej(`Plný čep ${s} – krut`, `${jm}, Ø ${fmt(d, 2)} mm, tištěný`, tau, 0.5 * m.sZ / k);
        continue;
      }
      const Do = 2 * h.Rh, di = 2 * Math.max(ot.rMax, ot.r);
      pridej(`Náboj ${s} – krut`, `${jm}, Ø ${fmt(Do, 1)} / ${fmt(di, 1)} mm`, 16 * Ts * Do / (Math.PI * (Do ** 4 - di ** 4)), 0.5 * m.sZ / k);
      const L = Math.max(h.Lvalec, 1), pd = 0.5 * m.sXY / k;
      if (ot.typ === 'sestihran' || ot.typ === 'ctyrhran') {
        const nf = ot.typ === 'sestihran' ? 6 : 4, wf = ot.typ === 'sestihran' ? ot.s / Math.sqrt(3) : ot.s;
        pridej(`Otvor ${s} – otlačení plošek`, `${NAZVY.otvor[ot.typ]} ${fmt(ot.s, 2)}, délka ${fmt(L, 1)} mm`, 6 * Ts / (nf * L * wf * wf), pd);
      } else if (ot.typ === 'pero' && ot.pero) {
        pridej(`Otvor ${s} – otlačení drážky pera`, `pero ${ot.pero.bNom} mm, hloubka v náboji ${fmt(ot.pero.t2, 1)} mm`, 2 * Ts / (n.hridel * ot.pero.t2 * L), pd);
      } else if (ot.typ === 'd') {
        const wf = 2 * Math.sqrt(Math.max(ot.r ** 2 - ot.f ** 2, 0.01));
        pridej(`Otvor ${s} – otlačení plošky D`, `ploška ${fmt(wf, 1)} mm, délka ${fmt(L, 1)} mm`, 6 * Ts / (L * wf * wf), pd);
      }
      let Tcap = 0, jak = '';
      if (h.jisteni === 'stavec') { Tcap = h.S.drzeni * n.hridel / 2; jak = `stavěcí šroub ${n.sroub} (≈ ${h.S.drzeni} N, ověřit)`; }
      if (h.jisteni === 'svera') { Tcap = 2 * 0.25 * h.S.predpeti * n.hridel / 2; jak = `svěrný šroub ${n.sroub}, předpětí ≈ ${h.S.predpeti} N, tření 0,25`; }
      if (ot.typ === 'kruh') {
        if (Tcap > 0) pridej(`Otvor ${s} – prokluz na hřídeli`, jak, Ts, Tcap, true);
        else pridej(`Otvor ${s} – prokluz na hřídeli`, 'kulatý otvor bez jištění – drží jen tření nebo lepidlo', Ts, 0, true);
      }
    }
    const max = prvky.reduce((a2, x) => Math.max(a2, x.vyuziti), 0);
    const beta = p.mech.uhel, phi1 = p.mech.otacky;
    return {
      prvky, max, Tunos: max > 0 && T > 0 ? p.mech.moment / max : null, Tk: Tk / 1000,
      pomerMin: dv ? 1 : Math.cos(beta * RAD), pomerMax: dv ? 1 : 1 / Math.cos(beta * RAD),
      nerovnomernost: dv ? 0 : Math.sin(beta * RAD) * Math.tan(beta * RAD), zpozdeni: dv ? 0 : zpozdeniMax(beta),
      stredMin: dv ? Math.cos(beta / 2 * RAD) : null, stredMax: dv ? 1 / Math.cos(beta / 2 * RAD) : null,
      otackyMin: phi1 * (dv ? 1 : Math.cos(beta * RAD)), otackyMax: phi1 * (dv ? 1 : 1 / Math.cos(beta * RAD)),
      zacvak: p.ulozeni === 'zacvak' ? zacvaknuti(p, o) : null,
    };
  }
  /** Zacvaknutí: ucho se při nasazení kříže roztáhne o délku čepu; přetvoření u mostu ε = 1,5 · t · δ / L². */
  function zacvaknuti(p, o) {
    const L = o.H + o.tb / 2, delta = o.Lp, eps = 1.5 * o.tu * delta / (L * L) * 100;
    return { delta, eps, mez: MATERIALY[p.tisk.material].eps, L };
  }

  /* ---------------- kontroly (bez sítě) ---------------- */
  const POPISKY = {
    'vidlice.prumer': h => `vidlice Ø ${fmt(h, 1)} mm`, 'vidlice.ucho': h => `ucho ${fmt(h, 2)} mm`, 'vidlice.hloubka': h => `hloubka vidlice ${fmt(h, 1)} mm`,
    'vidlice.mezera': h => `boční mezera ${fmt(h, 2)} mm`, 'kriz.vule': h => `vůle čepu ${fmt(h, 2)} mm`, 'kriz.vuleOsova': h => `osová vůle ${fmt(h, 2)} mm`,
    'kriz.delkaCepu': h => `čep v uchu ${fmt(h, 2)} mm`, 'stred.delka': h => `střední díl ${fmt(h, 1)} mm`,
    'nabojA.prumer': h => `náboj A Ø ${fmt(h, 1)} mm`, 'nabojB.prumer': h => `náboj B Ø ${fmt(h, 1)} mm`,
    'nabojA.delka': h => `náboj A ${fmt(h, 1)} mm`, 'nabojB.delka': h => `náboj B ${fmt(h, 1)} mm`, 'kriz.cep': h => `čep Ø ${fmt(h, 1)} mm`,
  };
  const textOpravy = zmeny => Object.entries(zmeny).map(([c, h]) => (POPISKY[c] ? POPISKY[c](h) : `${c} ${h}`)).join(', ');
  const oprava = zmeny => ({ zmeny, text: textOpravy(zmeny) });
  const zaokr = (x, k = 0.5) => Math.ceil(x / k - 1e-9) * k;
  function kontroly(p) {
    const H = [], o = odvozene(p), v = p.vidlice;
    const ch = (pole, text, opr) => H.push({ uroven: 'chyba', pole, text, oprava: opr });
    const va = (pole, text, opr) => H.push({ uroven: 'varovani', pole, text, oprava: opr });
    const inf = (pole, text) => H.push({ uroven: 'info', pole, text });
    if (o.chyba) {
      if (/ucho je silnější/.test(o.chyba)) ch(['vidlice.ucho', 'vidlice.prumer'], `Ucho (${fmt(v.ucho, 1)} mm) je na vidlici Ø ${fmt(v.prumer, 1)} příliš silné – mezi uchy nezbude místo na kříž.`, oprava({ 'vidlice.prumer': zaokr(2 * (v.ucho + o.rp + 3)) }));
      else if (/kříž je/.test(o.chyba)) ch(['vidlice.prumer', 'kriz.cep'], `Mezi uchy (${fmt(2 * o.xi, 1)} mm) se nevejde kříž s čepem Ø ${fmt(2 * o.rp, 1)} – zvětšete vidlici nebo zmenšete čep.`, oprava({ 'vidlice.prumer': zaokr(2 * (v.ucho + o.rp + 1.5 + o.ga)) }));
      else if (/čep kříže se/.test(o.chyba)) ch(['vidlice.ucho'], `Čep kříže se do ucha nevejde – ucho ${fmt(v.ucho, 1)} mm je pro otvor Ø ${fmt(2 * o.rh, 1)} příliš tenké.`, oprava({ 'vidlice.ucho': zaokr(o.ga + o.rh + S2 * o.dno + 1.5), 'vidlice.prumer': zaokr(v.prumer + 2 * (o.ga + o.rh + S2 * o.dno + 1.5 - v.ucho)) }));
      else if (/náboj je kratší/.test(o.chyba)) {
        const s = o.A.Lvalec < 1 ? 'A' : 'B';
        ch([`naboj${s}.delka`], `Náboj ${s} je kratší než kuželový přechod z vidlice (${fmt(o[s].tr, 1)} mm).`, oprava({ [`naboj${s}.delka`]: zaokr(o[s].tr + 6) }));
      } else if (/střední díl/.test(o.chyba)) ch(['stred.delka'], `Střední díl ${fmt(o.Lm, 1)} mm je kratší než dvě vidlice zády k sobě (${fmt(o.LmMin, 1)} mm).`, oprava({ 'stred.delka': zaokr(o.LmMin + 2) }));
      else ch([o.A.ot.chyba ? 'nabojA.ploska' : 'nabojB.ploska'], 'Otvor náboje: ' + o.chyba + '.');
      return H;
    }
    const wmin = 1.2;
    if (o.we - o.rh < wmin) ch(['vidlice.prumer', 'kriz.cep'], `Stěna kolem otvoru ve špičce ucha je jen ${fmt(o.we - o.rh, 2)} mm – ucho se vytrhne.`, oprava({ 'vidlice.prumer': zaokr(v.prumer + 2 * (wmin - (o.we - o.rh)) + 0.5) }));
    const roh = Math.sqrt(Math.max(o.Ry ** 2 - o.we ** 2, 0)) - o.xi;
    if (roh < 0.8) va(['vidlice.ucho'], `Ucho je na bočních hranách tenké (${fmt(roh, 2)} mm) – vidlice je pro tak široká ucha malá.`);
    if (o.H < Math.hypot(o.hc, o.hz) + 0.5) ch(['vidlice.hloubka'], `Hloubka vidlice ${fmt(o.H, 1)} mm – roh kříže by se při otáčení opřel o most (potřeba ≥ ${fmt(Math.hypot(o.hc, o.hz) + 0.5, 1)} mm).`, oprava({ 'vidlice.hloubka': zaokr(Math.hypot(o.hc, o.hz) + 1) }));
    if (o.g < o.ga + 0.2) va(['vidlice.mezera'], `Boční mezera mezi uchy ${fmt(o.g, 2)} mm je menší než osová vůle + 0,2 mm – rohy kříže se mohou otírat o ucha.`, oprava({ 'vidlice.mezera': zaokr(o.ga + 0.4, 0.1) }));
    // úhel
    const bj = o.dvojity ? p.mech.uhel / 2 : p.mech.uhel;
    if (bj > o.betaOdhad - 1) {
      const Hn = zaokr(o.we * Math.cos((bj + 3) * RAD) + o.Ry * Math.sin((bj + 3) * RAD) + 0.5);
      va(['mech.uhel', 'vidlice.hloubka'], `Pracovní úhel ${fmt(p.mech.uhel, 0)}° je na hranici geometrie (odhad dorazu ${fmt(o.betaOdhad * (o.dvojity ? 2 : 1), 0)}°) – prohlubte vidlici.`, oprava({ 'vidlice.hloubka': Hn }));
    }
    if (!o.dvojity && p.mech.uhel > 25) va(['mech.uhel'], `Jednoduchý kardan při ${fmt(p.mech.uhel, 0)}° otáčí výstupem nerovnoměrně (±${fmt((1 / Math.cos(p.mech.uhel * RAD) - 1) * 100, 0)} %) – pro větší úhel použijte dvojitý kardan.`);
    // uložení
    if (p.ulozeni === 'tisk') {
      if (p.kriz.vule < 0.3) (p.kriz.vule < 0.15 ? ch : va)(['kriz.vule'], `Vůle čepu ${fmt(p.kriz.vule, 2)} mm na průměr je na tisk vcelku malá – čep se může přitavit (doporučeno 0,3–0,5, vylaďte kalibračním vzorkem).`, oprava({ 'kriz.vule': 0.4 }));
      if (p.kriz.vuleOsova < 0.25) va(['kriz.vuleOsova'], `Osová vůle ${fmt(p.kriz.vuleOsova, 2)} mm je malá – tělo kříže se může přitavit k uchu.`, oprava({ 'kriz.vuleOsova': 0.3 }));
      if (p.kriz.vule / 2 < p.tisk.vrstva * 0.75) inf(['kriz.vule'], `Mezera kolem čepu (${fmt(p.kriz.vule / 2, 2)} mm) je tenčí než vrstva ${fmt(p.tisk.vrstva, 2)} mm – spodní strana čepu může přilnout.`);
      if (o.Lp < Math.max(1.2, 0.5 * o.rp)) va(['vidlice.ucho'], `Čep zasahuje do ucha jen ${fmt(o.Lp, 2)} mm (slepý otvor musí mít dno nad podložkou) – zesilte ucho.`, oprava({ 'vidlice.ucho': zaokr(v.ucho + Math.max(1.2, 0.5 * o.rp) - o.Lp), 'vidlice.prumer': zaokr(v.prumer + 2 * (Math.max(1.2, 0.5 * o.rp) - o.Lp)) }));
      if (2 * o.hc < o.Ry - 0.01) {
        const vz = (o.Ry - 2 * o.hc) * R2;
        va(['vidlice.prumer', 'vidlice.ucho'], `Kříž se začne tisknout ${fmt(vz, 2)} mm nad podložkou (nedosáhne na ni) – zvětšete vidlici nebo zeslabte ucho, aby mezera mezi uchy byla aspoň ucho + 2 × osová vůle.`,
          oprava({ 'vidlice.prumer': zaokr(2 * (2 * v.ucho + 2 * o.ga) + 0.2) }));
      }
    }
    if (p.ulozeni === 'zacvak') {
      const z = zacvaknuti(p, o);
      if (z.eps > z.mez) ch(['vidlice.ucho', 'vidlice.hloubka', 'kriz.delkaCepu'], `Ucho se při nasazení kříže roztáhne o ${fmt(z.delta, 2)} mm – přetvoření ${fmt(z.eps, 1)} % je nad mezí ${fmt(z.mez, 1)} % (${MATERIALY[p.tisk.material].nazev}), ucho praskne. Zeslabte ucho, prodlužte vidlici nebo zkraťte čep.`,
        oprava({ 'kriz.delkaCepu': Math.max(0.3, Math.floor(z.mez * o.H * o.H / (1.5 * o.tu) / 100 * 10) / 10) }));
      else if (z.eps > 0.8 * z.mez) va(['vidlice.ucho', 'kriz.delkaCepu'], `Zacvaknutí na hranici: přetvoření ucha ${fmt(z.eps, 1)} % (mez ${fmt(z.mez, 1)} %).`);
      if (o.Lp < 0.8) va(['kriz.delkaCepu'], `Čep zasahuje do ucha jen ${fmt(o.Lp, 2)} mm – při zatížení může vyskočit.`);
      if (p.kriz.vule < 0.15) va(['kriz.vule'], `Vůle čepu ${fmt(p.kriz.vule, 2)} mm je malá – kříž se bude těžko otáčet.`);
    }
    if (p.ulozeni === 'kovove') {
      if (p.kov.typ === 'sroub') {
        if (o.tu < o.S.m + 1.2) ch(['vidlice.ucho'], `Do ucha se nevejde kapsa matice ${p.kov.sroub} (${fmt(o.S.m, 1)} mm) – zesilte ucho na ${fmt(zaokr(o.S.m + 1.5), 1)} mm.`, oprava({ 'vidlice.ucho': zaokr(o.S.m + 1.5) }));
        if (o.we < o.S.s / Math.sqrt(3) + 0.8) va(['vidlice.prumer'], `Ucho je pro matici ${p.kov.sroub} úzké – kapsa vyjde z ucha.`);
        if (o.hc - o.rKx < 1.5) va(['vidlice.prumer'], 'Šroub osy B má v kříži málo závitu – zvětšete vidlici.');
      }
      if (o.hz - Math.max(o.rKx, o.rKy) < 1) va(['vidlice.prumer'], 'Stěna kříže kolem otvorů je tenká.');
    }
    // náboje
    for (const s of ['A', 'B']) {
      if (s === 'B' && p.stejne) continue;
      const h = o[s], n = naboj(p, s), pre = `naboj${s}`, jm = `Náboj ${s}${p.stejne ? '' : s === 'A' ? ' (vstup)' : ' (výstup)'}`;
      if (h.ot.plny) {
        if (n.hridel < 4) va([`${pre}.hridel`], `${jm}: plný tištěný čep Ø ${fmt(n.hridel, 1)} mm je velmi slabý.`);
        if (p.ulozeni === 'tisk') inf([`${pre}.otvor`], `${jm}: plný čep leží při tisku vodorovně a dostane kýl 45° až na podložku – po tisku ho zabruste, pokud má být kulatý.`);
        else inf([`${pre}.otvor`], `${jm}: vidlice stojí při tisku na čele čepu – použijte límec (brim).`);
        continue;
      }
      const stena = h.Rh - Math.max(h.ot.rMax, h.ot.r);
      if (stena < 1.2) ch([`${pre}.prumer`], `${jm}: stěna kolem otvoru je jen ${fmt(stena, 2)} mm.`, oprava({ [`${pre}.prumer`]: zaokr(2 * (Math.max(h.ot.rMax, h.ot.r) + 2)) }));
      if (h.stavec && h.Rh < h.stavec.r1 + 1) ch([`${pre}.prumer`, `${pre}.jisteni`], `${jm}: matice stavěcího šroubu ${n.sroub} se do stěny náboje nevejde.`, oprava({ [`${pre}.prumer`]: zaokr(2 * (h.stavec.r1 + 1.2)) }));
      if (h.stavec && h.Lvalec < h.stavec.s + 2) va([`${pre}.delka`], `${jm}: válcová část náboje (${fmt(h.Lvalec, 1)} mm) je na kapsu matice krátká.`, oprava({ [`${pre}.delka`]: zaokr(h.tr + h.stavec.s + 3) }));
      if (h.svera && h.Lvalec < 2 * h.svera.rd + 4) va([`${pre}.delka`], `${jm}: válcová část náboje je na svěrný šroub krátká.`, oprava({ [`${pre}.delka`]: zaokr(h.tr + 2 * h.svera.rd + 5) }));
      if (h.ot.typ === 'kruh' && n.jisteni === 'zadne') va([`${pre}.jisteni`], `${jm}: kulatý otvor bez jištění přenese moment jen třením nebo lepidlem.`, oprava({ [`${pre}.jisteni`]: 'stavec' }));
      if (n.vule < 0) inf([`${pre}.vule`], `${jm}: záporná vůle = nalisování na hřídel.`);
      if (n.otvor === 'kruh' && p.ulozeni === 'tisk' && p.diry === 'kruh') inf([`${pre}.otvor`], `${jm}: vodorovný kulatý otvor bez kapky má strop jako převis.`);
    }
    // mechanika
    if (p.mech.moment > 0) {
      const me = mechanika(p, o);
      if (me.max > 1) va(['mech.moment'], `Při momentu ${fmt(p.mech.moment, 2)} N·m je nejvíce namáhaný prvek využitý na ${fmt(me.max * 100, 0)} % (únosnost ≈ ${fmt(me.Tunos, 2)} N·m) – viz záložka Pevnost.`);
    }
    if (p.tisk.vrstva > 0.3) inf(['tisk.vrstva'], `Vrstva ${fmt(p.tisk.vrstva, 2)} mm je na čepy hrubá – doporučeno 0,1–0,2 mm.`);
    return H;
  }

  /* ---------------- projekt ---------------- */
  function popis(p) {
    const o = odvozene(p), nA = naboj(p, 'A'), nB = naboj(p, 'B');
    const ot = n => (n.otvor === 'cep' || n.otvor === 'cepHex' ? `${NAZVY.otvor[n.otvor]} Ø ${fmt(n.hridel, 2)}` : `${NAZVY.otvor[n.otvor]} ${fmt(n.hridel, 2)}`);
    return `${NAZVY.druh[p.druh]} · vidlice Ø ${fmt(p.vidlice.prumer)} · ${NAZVY.ulozeni[p.ulozeni]} · ${ot(nA)}${p.stejne ? '' : ' / ' + ot(nB)}${o.chyba ? '' : ` · ${fmt(o.delkaKloubu, 0)} mm`}`;
  }
  const TYP = 'kardan';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Kardanový kloub');

  const API = {
    MATERIALY, SROUBY, PERA, PERO, HRIDELE, nastavHridel, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, POHLED, TISK,
    normalizuj, predvolba, naboj, otvorNaboje, odvozene, uhelDotyku, kontroly, mechanika, zacvaknuti,
    pomer, natoceni, zpozdeniMax, prubeh, poloha, natoceniVystupu, matice, nasob, krizV, normV, delkaSroubu, STANDARD_SROUBU,
    popis, ulozProjekt, nactiProjekt, kopie, vezmi: G.vezmi, poloz: G.poloz, fmt, textOpravy,
  };
  if (uzel) module.exports = API; else window.KARDAN = API;
})();
