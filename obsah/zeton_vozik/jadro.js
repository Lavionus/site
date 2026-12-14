/* Žeton do nákupního vozíku – jádro bez DOM (běží i v node): databáze mincí, schéma projektu, předvolby, odvozené rozměry,
   rozvrh nápisu a symbolu, kontroly s opravami (i „Opravit vše“), pevnost, kalibrační řady, kusovník, rozložení na podložku.
   Stavba dílů přes manifold je ve stavba.js (ZETV.postav).
   Druhy: obycejny (plný žeton), ocko (žeton s jazýčkem a okem na kroužek), klic (vyjímatelný klíč s výřezem),
   karabina (žeton s odepínací karabinkou tištěnou naplocho), pouzdro (klíčenka s kapsou na skutečnou minci),
   sada (víc žetonů najednou, každý se jménem).
   Zásada: v části, která jde do zámku, není žeton nikde silnější než T (nápisy jen vyryté nebo vložka v úrovni povrchu).
   Rozměry mincí jsou typické (12/2026) – ověřit měřením posuvkou. */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined';
  const G = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = G.fmt, kopie = G.kopie;
  const AKTUALIZACE = '12/2026';

  /* ---------------- databáze mincí (typické – ověřit měřením) ----------------
     D = průměr (u mnohoúhelníku přes rohy), T = tloušťka, n = počet stran obrysu (0 = kruh) */
  const MINCE = [
    { id: 'eur1', sk: 'Euro', nazev: '1 €', D: 23.25, T: 2.33, n: 0 },
    { id: 'eur2', sk: 'Euro', nazev: '2 €', D: 25.75, T: 2.20, n: 0 },
    { id: 'eur050', sk: 'Euro', nazev: '50 centů', D: 24.25, T: 2.38, n: 0 },
    { id: 'usd025', sk: 'Dolar', nazev: 'US 25 ¢ (quarter)', D: 24.26, T: 1.75, n: 0 },
    { id: 'usd1', sk: 'Dolar', nazev: 'US 1 $ (Sacagawea)', D: 26.49, T: 2.00, n: 0 },
    { id: 'cad1', sk: 'Dolar', nazev: 'CA 1 $ (loonie)', D: 26.50, T: 1.95, n: 11 },
    { id: 'gbp1', sk: 'Libra', nazev: '1 £ (od 2017)', D: 23.43, T: 2.80, n: 12 },
    { id: 'gbp1s', sk: 'Libra', nazev: '1 £ (stará kulatá)', D: 22.50, T: 3.15, n: 0 },
    { id: 'czk10', sk: 'Koruna', nazev: '10 Kč', D: 24.50, T: 2.50, n: 0 },
    { id: 'czk20', sk: 'Koruna', nazev: '20 Kč', D: 26.00, T: 2.55, n: 0 },
    { id: 'chf1', sk: 'Frank', nazev: '1 CHF', D: 23.20, T: 1.55, n: 0 },
    { id: 'chf2', sk: 'Frank', nazev: '2 CHF', D: 27.40, T: 2.15, n: 0 },
    { id: 'pln1', sk: 'Zlotý', nazev: '1 zł', D: 23.00, T: 1.40, n: 0 },
    { id: 'pln5', sk: 'Zlotý', nazev: '5 zł', D: 24.00, T: 1.86, n: 0 },
    { id: 'huf100', sk: 'Forint', nazev: '100 Ft', D: 23.80, T: 2.20, n: 0 },
  ];
  /** Materiály: hustota (g/cm³), pevnost v tahu tištěného dílu podél vrstev (MPa, odhad), mez – pružné přetvoření pro opakované ohnutí (odhad). */
  const MATERIALY = {
    petg: { nazev: 'PETG', hustota: 1.27, pevnost: 45, mez: 0.035 },
    pla: { nazev: 'PLA', hustota: 1.24, pevnost: 50, mez: 0.02 },
    abs: { nazev: 'ABS / ASA', hustota: 1.05, pevnost: 38, mez: 0.03 },
  };
  /** Barvy dílů v náhledu a 3MF – žádná žlutá, oranžová ani červená (ty patří legendě převisů). */
  const BARVY = {
    modra: { nazev: 'modrá', hex: '#4F86D9' },
    zelena: { nazev: 'zelená', hex: '#2EAD5B' },
    fialova: { nazev: 'fialová', hex: '#9C6ADE' },
    tyrkys: { nazev: 'tyrkysová', hex: '#22A6B3' },
    seda: { nazev: 'stříbrná', hex: '#9AA3AE' },
    bila: { nazev: 'bílá', hex: '#E8EBEF' },
    cerna: { nazev: 'černá', hex: '#3B4048' },
  };

  const NAZVY = {
    druh: { obycejny: 'Obyčejný žeton', ocko: 'Žeton s očkem', klic: 'Vyjímatelný klíč', karabina: 'Žeton s karabinkou', pouzdro: 'Pouzdro na minci', sada: 'Sada žetonů' },
    obrys: { mince: 'podle mince', kruh: 'kruh', mnohouhelnik: 'mnohoúhelník' },
    hrana: { ostra: 'ostrá', srazeni: 'sražená', zaobleni: 'zaoblená' },
    poloha: { konec: 'na konci jazýčku', obvod: 'u obvodu' },
    vyrez: { hak: 'hák', kapka: 'pružná kapka', hacek: 'otevřený háček', kost: 'oboustranná kost' },
    hakStrana: { vlevo: 'vlevo', vpravo: 'vpravo' },
    podtyp: { obycejny: 'obyčejné', ocko: 's očkem' },
    symbol: { zadny: 'bez symbolu', vozik: 'vozík', srdce: 'srdce', hvezda: 'hvězda', monogram: 'monogram' },
    styl: { vyryty: 'vyrytý', vlozka: 'vložka jinou barvou' },
  };

  /* ---------------- schéma projektu ---------------- */
  const VYCHOZI = {
    verze: 1, nazev: 'Žeton do vozíku', druh: 'ocko',
    mince: { model: 'eur1', D: 23.25, T: 2.33, n: 0 },
    vule: { D: -0.15, T: -0.1, slon: 0.3 },
    obrys: { tvar: 'mince', n: 16 },
    hrana: { druh: 'zaobleni', r: 0.3, vroubky: false, pocet: 60, hloubka: 0.25 },
    jazycek: { sirka: 11, delka: 15, oko: 5, poloha: 'konec', zaobleni: 2, zesileni: false, zesileniOd: 4, zesileniT: 3.5 },
    klic: { vyrez: 'hak', hakStrana: 'vlevo', hakUhel: 90, posun: 0, prechod: 0, drzadloS: 10.5, drzadloK: 10, drzadloL: 32.75, oko: 6,
      stena: 2.5, mezera: 1.2, druhaMince: 'stejna', krokKal: 0.25, pocetKal: 4 },
    karabina: { delka: 26, sirka: 15, stena: 2.4, zavora: 1.3, mezera: 0.5, presah: 1.8, tl: 3.6 },
    pouzdro: { vule: 0.3, dno: 1.2, stena: 1.3, mezera: 0.8, okraj: 2, vystupek: 0.5, uhel: 100, palec: 16 },
    sada: { podtyp: 'ocko', pocet: 6, rozestup: 5, jmena: '' },
    text: { symbol: 'vozik', obsah: '', vyska: 3.5, monogram: 'AB', styl: 'vyryty', hloubka: 0.4, zadni: '', zadniVyska: 2.8 },
    vzhled: { barva: 'modra', barvaVlozky: 'bila' },
    tisk: { material: 'petg', vypln: 100, steny: 4, uhel: 45, kusu: 1, vrstva: 0.2 },
    pevnost: { sila: 30, kruzek: 1.8 },
  };
  const MEZE = {
    'mince.D': [15, 35], 'mince.T': [1, 4],
    'vule.D': [-1.5, 0.3], 'vule.T': [-1, 0.2], 'vule.slon': [0, 0.6],
    'obrys.n': [6, 16, true],
    'hrana.r': [0.1, 0.6], 'hrana.pocet': [12, 150, true], 'hrana.hloubka': [0.1, 0.5],
    'jazycek.sirka': [6, 30], 'jazycek.delka': [4, 60], 'jazycek.oko': [2.5, 10], 'jazycek.zaobleni': [0, 5], 'jazycek.zesileniOd': [1, 20], 'jazycek.zesileniT': [1, 6],
    'klic.drzadloS': [6, 30], 'klic.drzadloL': [6, 60], 'klic.oko': [2.5, 10], 'klic.prechod': [0, 8], 'klic.stena': [1.2, 5], 'klic.mezera': [0.4, 4],
    'klic.krokKal': [0.1, 2], 'klic.pocetKal': [3, 5, true], 'klic.hakUhel': [60, 120], 'klic.posun': [-5, 5], 'klic.drzadloK': [6, 30],
    'karabina.delka': [16, 50], 'karabina.sirka': [10, 30], 'karabina.stena': [1.2, 5], 'karabina.zavora': [0.8, 3], 'karabina.mezera': [0.2, 1.5],
    'karabina.presah': [0.8, 5], 'karabina.tl': [1.5, 6],
    'pouzdro.vule': [0, 1], 'pouzdro.dno': [0.6, 3], 'pouzdro.stena': [0.8, 3], 'pouzdro.mezera': [0.4, 2], 'pouzdro.okraj': [1.2, 5],
    'pouzdro.vystupek': [0.2, 1.2], 'pouzdro.uhel': [40, 140], 'pouzdro.palec': [0, 30],
    'sada.pocet': [2, 16, true], 'sada.rozestup': [2, 30],
    'text.vyska': [2, 12], 'text.hloubka': [0.2, 1], 'text.zadniVyska': [2, 8],
    'tisk.vypln': [5, 100], 'tisk.steny': [1, 8, true], 'tisk.uhel': [30, 70], 'tisk.kusu': [1, 20, true], 'tisk.vrstva': [0.05, 0.4],
    'pevnost.sila': [1, 300], 'pevnost.kruzek': [0.5, 4],
  };
  const VYCTY = {
    druh: ['obycejny', 'ocko', 'klic', 'karabina', 'pouzdro', 'sada'],
    'mince.n': [0, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16],
    'obrys.tvar': ['mince', 'kruh', 'mnohouhelnik'],
    'hrana.druh': ['ostra', 'srazeni', 'zaobleni'],
    'jazycek.poloha': ['konec', 'obvod'],
    'klic.vyrez': ['hak', 'kapka', 'hacek', 'kost'],
    'klic.druhaMince': ['stejna', ...MINCE.map(m => m.id)],
    'klic.hakStrana': ['vlevo', 'vpravo'],
    'sada.podtyp': ['obycejny', 'ocko'],
    'text.symbol': ['zadny', 'vozik', 'srdce', 'hvezda', 'monogram'],
    'text.styl': ['vyryty', 'vlozka'],
    'vzhled.barva': Object.keys(BARVY), 'vzhled.barvaVlozky': Object.keys(BARVY), 'tisk.material': Object.keys(MATERIALY),
  };
  const normalizuj = q => G.normalizuj(q, { VYCHOZI, MEZE, VYCTY });

  /** Mince z databáze do projektu. */
  function minceZDb(id) {
    const m = MINCE.find(x => x.id === id);
    return m ? { model: m.id, D: m.D, T: m.T, n: m.n } : null;
  }

  /** Křivka háku z předlohy (1Euro.stl, levý bok hlavy): u = napříč od hrotu k boku držadla, v = podél osy od hrotu k obvodu; 0–1. */
  const HAK_KRIVKA = [[0,0],[0.04454,6e-05],[0.08595,0.00023],[0.16062,0.00087],[0.2261,0.00186],[0.28398,0.00316],[0.33552,0.00474],[0.38169,0.00656],[0.42331,0.00861],[0.46099,0.01087],[0.52663,0.01598],[0.58185,0.02184],[0.62894,0.02842],[0.66956,0.03571],[0.70496,0.04374],[0.73608,0.05252],[0.76364,0.06212],[0.78822,0.07258],[0.83012,0.09646],[0.86449,0.125],[0.89312,0.15945],[0.90568,0.17942],[0.91725,0.20161],[0.92791,0.22639],[0.93776,0.2542],[0.94687,0.28564],[0.95528,0.32143],[0.96304,0.36253],[0.9702,0.41019],[0.97355,0.43699],[0.97676,0.46611],[0.97982,0.49786],[0.98273,0.53261],[0.9855,0.5708],[0.98811,0.61297],[0.99056,0.65978],[0.99284,0.71203],[0.99495,0.77071],[0.99593,0.80285],[0.99686,0.83711],[0.99773,0.87369],[0.99855,0.91283],[0.99931,0.95483],[1,1]];

  /** Rozměry klíče s hákem podle předlohy (1Euro.stl): klíč, vůle a hrany. Použije se po přepnutí na hák i v předvolbě. */
  const HAK_PREDLOHA = {
    klic: { vyrez: 'hak', hakUhel: 90, hakStrana: 'vlevo', posun: 0, prechod: 0, drzadloS: 10.5, drzadloK: 10, drzadloL: 32.75, oko: 6, krokKal: 0.25 },
    jazycek: { zaobleni: 0 }, vule: { D: 0, T: -0.1, slon: 0 }, hrana: { druh: 'ostra' },
  };
  /** Výchozí rozměry pružných rámů (na motivy běžných tištěných klíčenek na vozík) – nastaví se při volbě tvaru. */
  const RAM_VYCHOZI = {
    kapka: { drzadloL: 28, drzadloK: 10, oko: 5, stena: 2.5, krokKal: 0.25 },
    hacek: { drzadloL: 28, drzadloK: 10, oko: 5, stena: 2.5, mezera: 1.2, hakStrana: 'vlevo', krokKal: 0.25 },
    kost: { drzadloL: 16, drzadloS: 11, stena: 2.5, krokKal: 0.25 },
  };
  /** Přepne tvar klíče a nastaví k němu rozměry (hák = předloha, rámy = RAM_VYCHOZI). */
  function tvarKlice(q, tvar) {
    if (tvar === 'hak') return hakPodlePredlohy(q);
    Object.assign(q.klic, RAM_VYCHOZI[tvar] || {}, { vyrez: tvar });
    return q;
  }
  /** Nastaví projektu q tvar háku přesně podle předlohy (ostatní volby nechá). */
  function hakPodlePredlohy(q) {
    for (const [sk, h] of Object.entries(HAK_PREDLOHA)) Object.assign(q[sk], h);
    return q;
  }

  /* ---------------- předvolby ---------------- */
  const PREDVOLBY = [
    { id: 'eur1_obyc', skupina: 'Obyčejný žeton', nazev: '1 € obyčejný', popis: 'plný žeton s vozíkem', p: { druh: 'obycejny', mince: 'eur1', text: { symbol: 'vozik' } } },
    { id: 'eur1_ocko', skupina: 'Žeton s očkem', nazev: '1 € s očkem', popis: 'jazýček s okem na kroužek', p: { druh: 'ocko', mince: 'eur1', text: { symbol: 'vozik' } } },
    { id: 'eur2_zes', skupina: 'Žeton s očkem', nazev: '2 € s očkem a zesíleným jazýčkem', popis: 'jazýček 3,6 mm s náběhem 45°', p: { druh: 'ocko', mince: 'eur2', jazycek: { delka: 17, sirka: 12, zesileni: true, zesileniT: 3.6 }, text: { symbol: 'hvezda' } } },
    { id: 'usd025', skupina: 'Žeton s očkem', nazev: 'US quarter s očkem', popis: 'tenký žeton, zesílený jazýček', p: { druh: 'ocko', mince: 'usd025', jazycek: { zesileni: true, zesileniT: 3.2 }, text: { symbol: 'zadny', obsah: 'CART', vyska: 4 } } },
    { id: 'gbp1', skupina: 'Žeton s očkem', nazev: '1 £ dvanáctiúhelník s očkem', popis: 'obrys podle mince', p: { druh: 'ocko', mince: 'gbp1', obrys: { tvar: 'mince' }, text: { symbol: 'srdce' } } },
    { id: 'czk10', skupina: 'Žeton s očkem', nazev: '10 Kč s očkem', popis: 'vozík a vroubkovaný okraj', p: { druh: 'ocko', mince: 'czk10', hrana: { vroubky: true, pocet: 70 }, text: { symbol: 'vozik' } } },
    { id: 'eur1_vlozka', skupina: 'Žeton s očkem', nazev: '1 € se jménem dvoubarevně', popis: 'vložka jinou barvou v rovině povrchu', p: { druh: 'ocko', mince: 'eur1', text: { symbol: 'srdce', obsah: 'EMA', styl: 'vlozka', vyska: 3.2 }, vzhled: { barva: 'fialova', barvaVlozky: 'bila' } } },
    { id: 'eur1_kapka', skupina: 'Vyjímatelný klíč', nazev: '1 € pružná kapka', popis: 'dutý rám se prohne, když západka drží', p: { druh: 'klic', mince: 'eur1', klic: { vyrez: 'kapka', ...RAM_VYCHOZI.kapka }, tisk: { material: 'petg' }, text: { symbol: 'zadny', obsah: '' } } },
    { id: 'eur1_hacek', skupina: 'Vyjímatelný klíč', nazev: '1 € otevřený háček', popis: 'kapka s mezerou u oka – pruží nejvíc', p: { druh: 'klic', mince: 'eur1', klic: { vyrez: 'hacek', ...RAM_VYCHOZI.hacek }, tisk: { material: 'petg' }, text: { symbol: 'zadny', obsah: '' } } },
    { id: 'kost_eur1_eur2', skupina: 'Vyjímatelný klíč', nazev: 'Kost 1 € / 2 €', popis: 'dva duté kroužky, každý konec na jinou minci', p: { druh: 'klic', mince: 'eur1', klic: { vyrez: 'kost', ...RAM_VYCHOZI.kost, druhaMince: 'eur2' }, tisk: { material: 'petg' }, text: { symbol: 'zadny', obsah: '' } } },
    { id: 'czk20_kapka', skupina: 'Vyjímatelný klíč', nazev: '20 Kč pružná kapka', popis: 'dutý rám na dvacetikorunu', p: { druh: 'klic', mince: 'czk20', klic: { vyrez: 'kapka', ...RAM_VYCHOZI.kapka }, tisk: { material: 'petg' }, text: { symbol: 'zadny', obsah: '' } } },
    { id: 'eur1_hak', skupina: 'Vyjímatelný klíč', nazev: '1 € klíč s hákem', popis: 'podle předlohy: celá hlava, hák na boku, držadlo 10,5 → 10 mm', p: { druh: 'klic', mince: 'eur1', ...HAK_PREDLOHA, text: { symbol: 'zadny', obsah: '' } } },
    { id: 'eur1_karab', skupina: 'Odepínací karabinka', nazev: '1 € odepínací karabinka', popis: 'pružná závora, PETG', p: { druh: 'karabina', mince: 'eur1', jazycek: { delka: 5 }, tisk: { material: 'petg' }, text: { symbol: 'vozik' } } },
    { id: 'eur1_pouzdro', skupina: 'Pouzdro na minci', nazev: 'Pouzdro na 1 €', popis: 'zacvaknutí, otvor pro palec', p: { druh: 'pouzdro', mince: 'eur1', jazycek: { delka: 12 } } },
    { id: 'eur1_sada', skupina: 'Sada', nazev: 'Plato 6× 1 € se jmény', popis: 'rodina nebo dárky', p: { druh: 'sada', mince: 'eur1', sada: { podtyp: 'ocko', pocet: 6, jmena: 'MAMA, TATA, EMA, OTA, BABI, DEDA' }, text: { symbol: 'vozik', vyska: 3 } } },
  ];
  function predvolba(id) {
    const v = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[1];
    const q = kopie(VYCHOZI), pp = kopie(v.p);
    if (pp.mince) { q.mince = minceZDb(pp.mince); delete pp.mince; }
    G.slij(q, pp);
    q.nazev = v.nazev;
    return normalizuj(q).p;
  }

  /* ---------------- geometrie (odvozené rozměry) ---------------- */
  /** Nejmenší šířka pravidelného n-úhelníku s opsaným průměrem D (n = 0 → kruh). */
  function minSirka(D, n) {
    if (!n) return D;
    const c = Math.cos(Math.PI / n);
    return n % 2 ? D / 2 * (1 + c) : D * c;
  }
  const tetiva = (R, x) => (Math.abs(x) < R ? 2 * Math.sqrt(R * R - x * x) : 0);
  /** Rozměry všech druhů (bez manifoldu). Délky v mm, osa jazýčku/držadla = +x, střed mince v (0, 0). */
  function odvozene(p) {
    const m = p.mince, v = p.vule, dr = p.druh, j = p.jazycek;
    const nM = m.n >= 3 ? m.n : 0;
    const n = p.obrys.tvar === 'kruh' ? 0 : p.obrys.tvar === 'mnohouhelnik' ? p.obrys.n : nM;
    const m2 = dr === 'klic' && p.klic.vyrez === 'kost' && p.klic.druhaMince !== 'stejna' ? MINCE.find(x => x.id === p.klic.druhaMince) : null;
    const Tmin = m2 ? Math.min(m.T, m2.T) : m.T;   // kost: tloušťka musí projít oběma zámky – vůle se počítá od tenčí mince
    const Dz = m.D + v.D, Tz = Tmin + v.T, R = Dz / 2;
    const ap = n ? R * Math.cos(Math.PI / n) : R;   // vzdálenost plochy obrysu ve směru +x (jazýček)
    const hr = p.hrana.druh === 'ostra' ? 0 : p.hrana.r;
    const podtyp = dr === 'sada' ? p.sada.podtyp : dr;
    const o = { dr, podtyp, n, nM, Dz, Tz, Tmin, m2, R, ap, hr, sirkaMince: minSirka(m.D, nM), sirkaZ: minSirka(Dz, n), zamek: dr !== 'pouzdro' };
    o.vrstev = Tz / p.tisk.vrstva;
    o.xe = ap;   // kde začíná jazýček
    o.vyska = Tz;
    if (dr === 'pouzdro') {
      const pz = p.pouzdro;
      const rp = m.D / 2 + pz.vule / 2, zf = pz.dno, zc = zf + m.T + 0.15, e = pz.vystupek, H = zc + 2 * e;
      const r1 = rp + pz.stena, r2 = r1 + pz.mezera, Ro = r2 + pz.okraj, rh = pz.palec / 2;
      const Lb = (rp + pz.stena / 2) * pz.uhel * Math.PI / 180, delta = Math.max(0, e - pz.vule / 2);
      o.pz = { rp, zf, zc, e, H, r1, r2, Ro, rh, Lb, delta, drzi: e - pz.vule / 2, rimsa: rp - rh, pretvoreni: 12 * pz.stena * delta / (Lb * Lb) };
      o.xe = Ro; o.vyska = H;
    }
    // jazýček s okem (očko, karabina – jen jazýček k rámu, pouzdro)
    o.jaz = null;
    if (podtyp === 'ocko' || dr === 'karabina' || dr === 'pouzdro') {
      const w = j.sirka, L = dr === 'karabina' ? j.delka : j.poloha === 'obvod' ? w : Math.max(j.delka, w);
      const xk = o.xe + L, xc = xk - w / 2;
      o.jaz = { w, L, xk, xc, ro: j.oko / 2, material: (w - j.oko) / 2, odOkraje: xc - j.oko / 2 - o.xe };
      if (dr === 'karabina') o.jaz.ro = 0;
    }
    // vyjímatelný klíč
    if (dr === 'klic') {
      const k = p.klic;
      const hak = k.vyrez === 'hak';
      const xr = R;   // hlava je vždy celá (do zámku jde celou šířkou mince)
      const xk = xr + k.drzadloL, xc = xk - k.drzadloS / 2;
      const kl = { xr, xk, xc, yc: 0, ro: k.oko / 2, material: (k.drzadloS - k.oko) / 2, sirkaRezu: tetiva(R, xr) };
      if (hak) {
        // Hák podle předlohy (klíč na 1 €, 1Euro.stl): hlava celá, na straně háku vykousnutá volnou křivkou HAK_KRIVKA od hrotu
        // na obvodu (úhel hakUhel od čela, čelo = −x) k místu, kde bok držadla protne obvod. Držadlo se zužuje z drzadloS (u hlavy) na drzadloK (konec).
        const s = k.hakStrana === 'vlevo' ? -1 : 1, th = k.hakUhel * Math.PI / 180, wK = k.drzadloK;
        kl.yc = -s * k.posun;
        kl.material = (wK - k.oko) / 2;
        kl.xc = xk - wK / 2;
        const ye = kl.yc + s * k.drzadloS / 2;               // bok držadla u hlavy na straně háku
        const P1 = [-R * Math.cos(th), s * R * Math.sin(th)];
        const h = { s, ye, P1, lze: s * ye > 0 && Math.abs(ye) < R - 0.5 };
        if (h.lze) {
          const P2 = [Math.sqrt(R * R - ye * ye), ye];
          h.P2 = P2;
          h.hloubka = s * (P1[1] - ye);                      // jak hluboko hák zasahuje napříč (od hrotu k boku držadla)
          h.lze = h.hloubka > 0.5 && P2[0] > P1[0] + 0.5;
          h.body = HAK_KRIVKA.map(([u, v]) => [P1[0] + v * (P2[0] - P1[0]), P1[1] + u * (P2[1] - P1[1])]);
        }
        kl.hak = h;
      } else if (k.vyrez === 'kost') {
        // dva duté kroužky (mince a druhá mince) spojené dutým můstkem šířky drzadloS a délky drzadloL (mezera mezi kroužky)
        const D2 = (m2 ? m2.D : m.D) + v.D, R2 = D2 / 2, xE = R + k.drzadloL + R2;
        Object.assign(kl, { xk: xE + R2, xc: xE, ro: 0, material: Infinity, R2, D2, xE, n2: m2 ? (m2.n >= 3 ? m2.n : 0) : n, wB: k.drzadloS, kanal: k.drzadloS - 2 * k.stena, m2: m2 ? m2.nazev : ((MINCE.find(x => x.id === m.model) || {}).nazev || 'stejná jako hlava') });
      } else {
        // pružná kapka / otevřený háček: obal hlavy a konce s okem (tečny), uvnitř otvor = obrys zmenšený o stěnu, kolem oka plno
        const rE = k.drzadloK / 2, xE = xk - rE, t = k.stena;
        const sa = (R - rE) / xE, ca = Math.sqrt(Math.max(1e-9, 1 - sa * sa));
        const yo = x => (x <= R * sa ? Math.sqrt(Math.max(0, R * R - x * x)) : x >= xE + rE * sa ? Math.sqrt(Math.max(0, rE * rE - (x - xE) ** 2)) : (R - sa * x) / ca);  // horní obrys
        const xKonecOtvoru = xE - kl.ro - t;
        Object.assign(kl, { xc: xE, rE, xE, yo, sa, otvor: xKonecOtvoru + R - t, xKonecOtvoru, material: rE - kl.ro });
        if (k.vyrez === 'hacek') {
          kl.s = k.hakStrana === 'vlevo' ? -1 : 1;
          kl.xg = xKonecOtvoru - Math.max(2.5, k.mezera / 2 + 1.5);          // mezera v rameni kousek před koncem otvoru
          kl.otvorG = yo(kl.xg) - t / ca;                                     // poloviční šířka otvoru u mezery
        }
      }
      o.kl = kl;
    }
    // karabina: rám (zaoblený obdélník) za jazýčkem, závora = konzola od levé stěny, špička pod nosem
    if (dr === 'karabina') {
      const k = p.karabina, wb = k.stena + k.zavora + k.mezera;
      const x0 = o.jaz.xk, xf = x0 + k.delka / 2;
      const ua = -k.delka / 2 + wb, ug = k.delka / 2 - wb - 2, un = ug - k.presah;
      const yi = k.sirka / 2 - wb, yn = yi + k.zavora + k.mezera;
      const Lg = ug - ua, delta = Math.max(0.3, p.pevnost.kruzek - k.mezera + 0.2);
      o.kb = { wb, x0, xf, x1: x0 + k.delka, ua, ug, un, yi, yn, Lg, otvor: un - ua, vnitrek: k.sirka - 2 * wb, rc: Math.min(4, k.sirka / 2 - 0.2), delta,
        pretvoreni: 3 * k.zavora * delta / (2 * Lg * Lg) };
    }
    // zesílení jazýčku/držadla mimo zámek (náběh 45°)
    o.zes = null;
    if (dr !== 'pouzdro' && dr !== 'obycejny' && podtyp !== 'obycejny' && !(dr === 'klic' && p.klic.vyrez === 'kost')) {
      const Tk = dr === 'karabina' ? Math.max(Tz, p.karabina.tl) : j.zesileni ? j.zesileniT : Tz;
      const xz = Math.max(dr === 'klic' ? R : o.xe, m.D / 2) + j.zesileniOd;   // od kruhu Ø D (zámek), ne od plochy mnohoúhelníku
      const xmax = dr === 'klic' ? o.kl.xk : dr === 'karabina' ? o.kb.x1 : o.jaz.xk;
      if (Tk > Tz + 0.05 && xz < xmax - 1) o.zes = { xz, T: Tk, xp: xz + (Tk - Tz) };
    }
    if (o.zes) o.vyska = o.zes.T;
    return o;
  }

  /* ---------------- nápis a symbol ---------------- */
  const PISMO = () => (uzel ? require('../pantograf/pismo.js') : window.PANTO_PISMO);
  /** Text pro jednotahové písmo: velká písmena bez diakritiky, jen známé znaky. → {s, nepodporovane} */
  function cisty(s, max = 24) {
    const P2 = PISMO();
    const t = P2.bezDiakritiky(String(s || '')).toUpperCase().trim().slice(0, max);
    const nep = [...new Set([...t].filter(c => !P2.ZNAKY[c] && c !== ' '))].join('');
    return { s: [...t].filter(c => P2.ZNAKY[c] || c === ' ').join('').replace(/\s+/g, ' ').trim(), nepodporovane: nep };
  }
  const tahPisma = h => Math.max(0.42, h * 0.085);   // poloměr tahu písma (polovina šířky čáry)
  /** Jména sady (čárka nebo středník). */
  const jmenaSady = p => String(p.sada.jmena || '').split(/[,;]/).map(x => x.trim()).filter(Boolean);
  /** Plocha pro nápis: kruh na líci žetonu, obdélník na držadle klíče, nic u pouzdra. */
  function plochaLice(p, o) {
    if (o.dr === 'pouzdro') return null;
    if (o.dr === 'klic') {
      const k = p.klic, kl = o.kl;
      if (k.vyrez !== 'hak') return null;   // dutý rám nemá plochu na nápis
      let x0 = kl.xr + 1.2, z = o.Tz;
      if (o.zes) { x0 = Math.max(x0, o.zes.xp + 0.6); z = o.zes.T; }
      const x1 = kl.xc - kl.ro - 1.2;
      return { typ: 'obdelnik', x0, x1, yc: kl.yc || 0, h: Math.min(k.drzadloS, k.drzadloK) - 2 * (1.2 + o.hr), z };   // držadlo se zužuje – nápis podle užšího konce
    }
    return { typ: 'kruh', r: o.ap - 1 - o.hr, z: o.Tz };
  }
  /** Polylinie symbolu výšky h se středem (cx, cy): {tahy: [{body, r}], plochy: [obrys]}. */
  function symbolTvar(sym, h, cx, cy, monogram) {
    const tahy = [], plochy = [], S = (x, y) => [cx + x * h, cy + y * h];
    if (sym === 'vozik') {
      const r = Math.max(0.42, 0.045 * h);
      tahy.push({ body: [[-0.5, 0.4], [-0.36, 0.4], [-0.18, -0.2], [0.34, -0.2]].map(q => S(...q)), r });
      tahy.push({ body: [[-0.3, 0.24], [0.48, 0.24], [0.38, -0.04], [-0.22, -0.04]].map(q => S(...q)), r });
      tahy.push({ body: [[0.09, 0.24], [0.08, -0.04]].map(q => S(...q)), r });
      for (const kx of [-0.12, 0.26]) {
        const kr = 0.075, b = [];
        for (let i = 0; i <= 16; i++) { const a = 2 * Math.PI * i / 16; b.push(S(kx + kr * Math.cos(a), -0.36 + kr * Math.sin(a))); }
        tahy.push({ body: b, r: r * 0.9 });
      }
    } else if (sym === 'srdce') {
      const b = [];
      for (let i = 0; i < 64; i++) {
        const t = 2 * Math.PI * i / 64;
        b.push([16 * Math.sin(t) ** 3, 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)]);
      }
      // výška tvaru ≈ 29 jednotek (y od −17 do 12) → na h, střed doprostřed
      const k = 1 / 29, sy = (12 - 17) / 2;
      plochy.push(b.map(([x, y]) => S(x * k, (y - sy) * k)).reverse());
    } else if (sym === 'hvezda') {
      const b = [];
      for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + Math.PI * i / 5, r = i % 2 ? 0.2 : 0.5; b.push(S(r * Math.cos(a), r * Math.sin(a) - 0.05)); }
      plochy.push(b);
    } else if (sym === 'monogram') {
      const P2 = PISMO(), t = cisty(monogram, 3).s;
      const r = Math.max(0.42, 0.04 * h), kr = [];
      for (let i = 0; i <= 48; i++) { const a = 2 * Math.PI * i / 48; kr.push(S(0.47 * Math.cos(a), 0.47 * Math.sin(a))); }
      tahy.push({ body: kr, r });
      if (t) {
        let hp = 0.42 * h;
        const sirka = x => P2.text(t, x).sirka + 2 * tahPisma(x);
        if (sirka(hp) > 0.72 * h) hp *= 0.72 * h / sirka(hp);
        const tt = P2.text(t, hp), rp = tahPisma(hp);
        for (const l of tt.cary) tahy.push({ body: l.map(([x, y]) => [cx - tt.sirka / 2 + x, cy - hp / 2 + y]), r: rp });
      }
    }
    return { tahy, plochy };
  }
  /** Rozvrh líce (kde = 'lice') nebo rubu ('rub', zrcadlově – čte se při pohledu zespodu).
      obsah = text (u sady jméno žetonu). → {tahy, plochy, z, info} nebo null, když na díle není plocha. */
  function rozvrh(p, o, kde = 'lice', obsah) {
    const pl = plochaLice(p, o);
    if (!pl) return null;
    const P2 = PISMO();
    const zdroj = kde === 'rub' ? p.text.zadni : obsah !== undefined ? obsah : p.text.obsah;
    const c = cisty(zdroj);
    const txt = c.s;
    const sym = kde === 'lice' && pl.typ === 'kruh' ? p.text.symbol : 'zadny';
    const maS = sym !== 'zadny' && !(sym === 'monogram' && !cisty(p.text.monogram, 3).s);
    const vyska = kde === 'rub' ? p.text.zadniVyska : p.text.vyska;
    const info = { obsah: txt, nepodporovane: c.nepodporovane, chtena: vyska, vyska: 0, zmenseno: false, nevejde: false, symbol: maS ? sym : 'zadny', hs: 0 };
    const tahy = [], plochy = [];
    if (pl.typ === 'kruh') {
      const rf = pl.r;
      let hs = 0, ys = 0, h = vyska, yt = 0;
      if (maS && txt) { hs = 0.95 * rf; ys = 0.3 * rf; h = Math.min(vyska, 0.36 * rf); yt = -0.55 * rf; if (h < vyska) info.zmenseno = true; }
      else if (maS) hs = 1.3 * rf;
      if (txt) {
        // písmo se vejde do tětivy kruhu ve výšce svého nejvzdálenějšího okraje
        for (let i = 0; i < 6; i++) {
          const ymax = Math.abs(yt) + h / 2 + tahPisma(h);
          const misto = tetiva(rf, ymax), w = P2.text(txt, h).sirka + 2 * tahPisma(h);
          if (w <= misto + 1e-6) break;
          h = misto > 0 ? h * misto / w * 0.995 : 0; info.zmenseno = true;
        }
        if (h < 2) { info.nevejde = true; h = 0; }
      }
      if (txt && h > 0) {
        const t = P2.text(txt, h), r = tahPisma(h);
        for (const l of t.cary) tahy.push({ body: l.map(([x, y]) => [-t.sirka / 2 + x, yt - h / 2 + y]), r });
        info.vyska = h;
      }
      if (maS) { const s = symbolTvar(sym, hs, 0, ys, p.text.monogram); tahy.push(...s.tahy); plochy.push(...s.plochy); info.hs = hs; }
    } else if (txt) {
      // držadlo klíče: nápis podél osy x
      let h = Math.min(vyska, pl.h - 2 * tahPisma(vyska));
      if (h < vyska) info.zmenseno = true;
      const misto = pl.x1 - pl.x0;
      for (let i = 0; i < 6; i++) {
        const w = P2.text(txt, h).sirka + 2 * tahPisma(h);
        if (w <= misto + 1e-6) break;
        h = misto > 0 ? h * misto / w * 0.995 : 0; info.zmenseno = true;
      }
      if (h < 2) { info.nevejde = true; h = 0; }
      if (h > 0) {
        const t = P2.text(txt, h), r = tahPisma(h), x0 = (pl.x0 + pl.x1) / 2 - t.sirka / 2;
        for (const l of t.cary) tahy.push({ body: l.map(([x, y]) => [x0 + x, (pl.yc || 0) - h / 2 + y]), r });
        info.vyska = h;
      }
    }
    if (kde === 'rub') {
      for (const t of tahy) t.body = t.body.map(([x, y]) => [-x, y]);
      for (let i = 0; i < plochy.length; i++) plochy[i] = plochy[i].map(([x, y]) => [-x, y]).reverse();
    }
    return { tahy, plochy, z: kde === 'rub' ? 0 : pl.z, info, prazdny: !tahy.length && !plochy.length };
  }
  /** Má druh líc a rub s nápisem? */
  const maRub = p => ['obycejny', 'ocko', 'karabina', 'sada'].includes(p.druh);

  /** Konvexní obal bodů [x, y] (monotónní řetězec). */
  function obal2(B) {
    const P = B.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const d = [], h = [];
    for (const q of P) { while (d.length > 1 && x(d[d.length - 2], d[d.length - 1], q) <= 0) d.pop(); d.push(q); }
    for (let i = P.length - 1; i >= 0; i--) { const q = P[i]; while (h.length > 1 && x(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); }
    return d.slice(0, -1).concat(h.slice(0, -1));
  }
  /** Největší |y| držadla háku v pásu x ≤ xm (část v zámku): obal úsečky u hlavy a kruhu konce – jako stavba.specKlice. */
  function hakSirka(p, o, xm) {
    const k = p.klic, kl = o.kl, R = o.R, rK = k.drzadloK / 2;
    const naObvodu = y => [Math.sqrt(Math.max(0, R * R - y * y)), y];
    const yA = kl.yc - k.drzadloS / 2, yB = kl.yc + k.drzadloS / 2;
    const B = [naObvodu(yA), naObvodu(yB), [0, yB], [0, yA]];
    for (let i = 0; i < 64; i++) { const a = 2 * Math.PI * i / 64; B.push([kl.xc + rK * Math.cos(a), kl.yc + rK * Math.sin(a)]); }
    const H = obal2(B);
    let y = 0;
    for (let i = 0; i < H.length; i++) {
      const a = H[i], b = H[(i + 1) % H.length];
      if (a[0] <= xm) y = Math.max(y, Math.abs(a[1]));
      if ((a[0] - xm) * (b[0] - xm) < 0) y = Math.max(y, Math.abs(a[1] + (xm - a[0]) / (b[0] - a[0]) * (b[1] - a[1])));
    }
    return y;
  }

  /* ---------------- kontroly ---------------- */
  /** Nálezy zadání {uroven, text, pole, oprava}; geometrie sítě se kontroluje po stavbě (stavba.js). */
  function kontroly(p) {
    const H = [], o = odvozene(p), f = (x, d = 2) => fmt(x, d), dr = p.druh, m = p.mince, v = p.vule;
    const add = (uroven, text, pole, oprava) => H.push({ uroven, text, pole: pole || [], oprava });
    // rozměry proti minci (vše, co jde do zámku)
    if (o.zamek) {
      if (o.Dz > m.D + 1e-9) add('chyba', `Žeton Ø ${f(o.Dz)} mm je větší než mince (${f(m.D)} mm) – v zámku se zasekne. Dejte vůli průměru zápornou.`, ['vule.D'], { text: 'vůle průměru −0,15 mm', pole: 'vule.D', hodnota: -0.15 });
      else if (o.sirkaZ < o.sirkaMince - 0.6) {
        const poly = o.n && o.n !== o.nM;
        add('varovani', `Nejmenší šířka žetonu ${f(o.sirkaZ)} mm je o ${f(o.sirkaMince - o.sirkaZ)} mm menší než mince – zámek ho nemusí vzít.`, poly ? ['obrys.tvar'] : ['vule.D'],
          poly ? { text: 'obrys kruh', pole: 'obrys.tvar', hodnota: 'kruh' } : { text: 'vůle průměru −0,15 mm', pole: 'vule.D', hodnota: -0.15 });
      }
      if (o.Tz > o.Tmin + 1e-9) add('chyba', `Žeton (${f(o.Tz)} mm) je silnější než mince (${f(o.Tmin)} mm) – v zámku se zasekne.`, ['vule.T'], { text: 'vůle tloušťky −0,1 mm', pole: 'vule.T', hodnota: -0.1 });
      else if (o.Tz < 0.8) add('chyba', `Žeton je silný jen ${f(o.Tz)} mm – rozpadne se nebo nepůjde vytisknout.`, ['vule.T'], { text: 'vůle tloušťky −0,1 mm', pole: 'vule.T', hodnota: -0.1 });
      else if (o.Tz < o.Tmin - 0.6) add('varovani', `Žeton je o ${f(o.Tmin - o.Tz)} mm tenčí než mince – zámek ho nemusí vzít.`, ['vule.T'], { text: 'vůle tloušťky −0,1 mm', pole: 'vule.T', hodnota: -0.1 });
      if (v.D > -0.05 && o.Dz <= m.D) add('info', 'Vůle průměru blízko nuly – první vrstva a nepřesnost tisku žeton zvětší. Vyzkoušejte kalibrační kroužky.', ['vule.D']);
      if (o.n && o.n !== o.nM) add('info', `Obrys ${o.n}-úhelník: přes rohy ${f(o.Dz)} mm, nejmenší šířka ${f(o.sirkaZ)} mm (mince ${f(o.sirkaMince)} mm).`, ['obrys.n']);
      // vrstvy
      const h = p.tisk.vrstva, nv = o.Tz / h, cele = Math.round(nv);
      if (Math.abs(nv - cele) * h > 0.012) {
        const dolu = Math.floor(nv + 1e-9) * h, nove = Math.round((dolu - o.Tmin) * 100) / 100;
        const navrh = [0.08, 0.1, 0.12, 0.15, 0.16, 0.2, 0.24, 0.25, 0.28, 0.3].filter(x => Math.abs(o.Tz / x - Math.round(o.Tz / x)) * x < 0.006);
        add('info', `Tloušťka ${f(o.Tz)} mm = ${f(nv, 2)} vrstev po ${f(h)} mm – slicer ji zaokrouhlí.`
          + (navrh.length ? ` Beze zbytku ji dělí vrstva ${navrh.map(x => f(x)).join(' / ')} mm.` : '') + ` Nebo tloušťka ${f(dolu)} mm = ${Math.floor(nv + 1e-9)} vrstev.`,
          ['vule.T', 'tisk.vrstva'], nove >= MEZE['vule.T'][0] && dolu >= 0.8 ? { text: `tloušťka ${f(dolu)} mm`, pole: 'vule.T', hodnota: nove } : undefined);
      }
    }
    if (v.slon > 0.45) add('info', `Sražení spodní hrany ${f(v.slon)} mm je velké – obvykle stačí 0,2–0,3 mm.`, ['vule.slon']);
    if (p.hrana.druh !== 'ostra' && p.hrana.r > 0.4) add('varovani', `Hrana ${f(p.hrana.r, 1)} mm je na tenký žeton velká – zámek bere obvod; doporučeno nejvýš 0,4 mm.`, ['hrana.r'], { text: 'hrana 0,3 mm', pole: 'hrana.r', hodnota: 0.3 });
    // vroubky u mnohoúhelníku, klíče a pouzdra se tiše vynechají (volba tam není vidět, nedá se vypnout – hlášení by nešlo opravit)
    // jazýček
    if (o.jaz && dr !== 'karabina') {
      const jz = o.jaz, j = p.jazycek;
      if (jz.material < 2.5) add('chyba', `Kolem oka zbývá jen ${f(jz.material)} mm materiálu (potřeba ≥ 2,5 mm) – rozšiřte jazýček nebo zmenšete oko.`, ['jazycek.sirka', 'jazycek.oko'], { text: `jazýček ${f(j.oko + 5, 1)} mm`, pole: 'jazycek.sirka', hodnota: Math.ceil((j.oko + 5) * 2) / 2 });
      if (j.poloha === 'konec' && j.delka < j.sirka) add('info', `Jazýček kratší než jeho šířka – použije se ${f(j.sirka, 1)} mm (jako „u obvodu“).`, ['jazycek.delka']);
      if (j.poloha === 'obvod' && dr !== 'pouzdro') add('info', 'Oko u obvodu: nejkratší žeton, ale kroužek s klíči může v některých zámcích překážet zasunutí.', ['jazycek.poloha']);
    }
    if (o.jaz) {
      const zakl = 2 * o.xe, max = Math.floor(0.7 * zakl);
      if (p.jazycek.sirka > max) add('chyba', `Jazýček ${f(p.jazycek.sirka, 1)} mm je skoro tak široký jako ${dr === 'pouzdro' ? 'pouzdro' : 'žeton'} (${f(zakl, 1)} mm) – vyčníval by do stran.`, ['jazycek.sirka'], { text: `jazýček ${f(max, 0)} mm`, pole: 'jazycek.sirka', hodnota: max });
    }
    if (o.jaz && p.jazycek.sirka < 6) add('varovani', `Krček jazýčku ${f(p.jazycek.sirka, 1)} mm je úzký – může se ulomit.`, ['jazycek.sirka'], { text: 'jazýček 10 mm', pole: 'jazycek.sirka', hodnota: 10 });
    if (o.zamek && dr !== 'obycejny' && o.podtyp !== 'obycejny') {
      const j = p.jazycek;
      const kost = dr === 'klic' && p.klic.vyrez === 'kost';
      if (((j.zesileni && !kost) || dr === 'karabina') && j.zesileniOd < 3) add('varovani', `Zesílení začíná jen ${f(j.zesileniOd, 1)} mm za obvodem – v zámku může narazit. Doporučeno ≥ 4 mm.`, ['jazycek.zesileniOd'], { text: 'zesílení od 4 mm', pole: 'jazycek.zesileniOd', hodnota: 4 });
      if (dr === 'karabina' && p.karabina.tl > o.Tz + 0.05 && !o.zes) add('info', `Karabinka zůstane silná jen ${f(o.Tz)} mm – zesílení by začalo až za jejím koncem. Zmenšete „zesílení od“.`, ['jazycek.zesileniOd'], { text: 'zesílení od 4 mm', pole: 'jazycek.zesileniOd', hodnota: 4 });
      if (j.zesileni && dr !== 'karabina' && !kost && !o.zes) add('info', j.zesileniT <= o.Tz + 0.05 ? `Zesílení ${f(j.zesileniT, 1)} mm není silnější než žeton – nic nepřidá.` : 'Zesílení by začalo až za koncem jazýčku – prodlužte jazýček nebo zmenšete „zesílení od“.', ['jazycek.zesileniT', 'jazycek.zesileniOd']);
      if (o.zes && o.zes.T > 5) add('info', `Zesílení ${f(o.zes.T, 1)} mm – kroužek klíčů může drhnout o čelo zámku.`, ['jazycek.zesileniT']);
    }
    // klíč
    if (dr === 'klic') {
      const k = p.klic, kl = o.kl;
      const ram = k.vyrez !== 'hak';
      add('info', ram
        ? 'Dutý rám se v zámku pruží: když západka drží, klíč se při tahu prohne a vyklouzne. Tiskněte z PETG (PLA je křehké), 100 % výplň. Zámky se liší – kalibrační sada má různé tloušťky stěny.'
        : 'Zámky vozíků se liší – vyjímatelný klíč funguje u většiny běžných zámků s pružinovou západkou, ne u všech. Vytiskněte kalibrační sadu a vyzkoušejte.', ['klic.vyrez']);
      if (k.vyrez !== 'kost' && kl.material < 1.8) add('chyba', `Kolem oka zbývá ${f(kl.material)} mm (potřeba ≥ 1,8 mm).`, ['klic.drzadloK', 'klic.oko'], { text: `oko Ø ${f(k.drzadloK - 4, 1)} mm`, pole: 'klic.oko', hodnota: Math.max(2.5, k.drzadloK - 4) });
      if (k.vyrez === 'hak') {
        if (k.drzadloS > o.Dz - 4) add('varovani', `Držadlo (${f(k.drzadloS, 1)} mm) je skoro tak široké jako hlava – hák nevznikne.`, ['klic.drzadloS'], { text: `držadlo ${f(Math.floor(o.Dz - 6), 0)} mm`, pole: 'klic.drzadloS', hodnota: Math.floor(o.Dz - 6) });
        const h = kl.hak;
        if (!(Math.abs(h.ye) < o.R - 0.5) || h.s * h.ye <= 0) add('chyba', `Držadlo (${f(k.drzadloS, 1)} mm, posun ${f(k.posun, 1)} mm) nenechá místo pro hák – zmenšete posun nebo šířku držadla.`, ['klic.posun', 'klic.drzadloS'], { text: 'posun 1 mm', pole: 'klic.posun', hodnota: 1 });
        else if (!h.lze) add('chyba', 'Hrot háku leží za držadlem – hák nevznikne. Zmenšete úhel hrotu nebo šířku držadla.', ['klic.hakUhel', 'klic.drzadloS'], { text: 'hrot 90°', pole: 'klic.hakUhel', hodnota: 90 });
        else if (h.hloubka < 2) add('varovani', `Hák je mělký (${f(h.hloubka, 1)} mm napříč) – západka ho nemusí minout.`, ['klic.drzadloS', 'klic.posun']);
        // držadlo v pásu zámku (x ≤ D/2) nesmí vyčnívat do stran – obal úsečky u hlavy a kruhu konce, stejně jako stavba
        const mez = m.D / 2 - 0.05, sedi = z => { const q = kopie(p); for (const [c, h] of Object.entries(z)) G.poloz(q, c, h); const oq = odvozene(q); return hakSirka(q, oq, m.D / 2) <= mez && oq.kl.hak.lze; };
        if (hakSirka(p, o, m.D / 2) > mez) {
          const uzsi = Math.min(k.drzadloK, k.drzadloS);
          const oprava = [
            k.posun ? { text: 'posun 0 mm', zmeny: { 'klic.posun': 0 } } : null,
            uzsi < k.drzadloK ? { text: `konec držadla ${f(uzsi, 1)} mm`, zmeny: { 'klic.drzadloK': uzsi } } : null,
            { text: 'posun 0 a konec jako u hlavy', zmeny: { 'klic.posun': 0, 'klic.drzadloK': uzsi } },
            { text: 'držadlo podle předlohy', zmeny: { 'klic.posun': 0, 'klic.drzadloS': HAK_PREDLOHA.klic.drzadloS, 'klic.drzadloK': HAK_PREDLOHA.klic.drzadloK, 'klic.drzadloL': HAK_PREDLOHA.klic.drzadloL } },
          ].find(z => z && sedi(z.zmeny));
          add('chyba', `Držadlo (${f(k.drzadloS, 1)} → ${f(k.drzadloK, 1)} mm, posun ${f(k.posun, 1)} mm) vyčnívá u hlavy do strany – klíč je v zámku širší než mince.`, ['klic.posun', 'klic.drzadloS', 'klic.drzadloK'], oprava);
        }
      } else {
        if (k.stena < 1.6) add('chyba', `Stěna rámu ${f(k.stena, 1)} mm je moc tenká – rám praskne.`, ['klic.stena'], { text: 'stěna 2,5 mm', pole: 'klic.stena', hodnota: 2.5 });
        else if (k.stena > 3.5) add('info', `Stěna ${f(k.stena, 1)} mm – rám je tuhý a v zámku se málo prohne.`, ['klic.stena']);
        if (o.R - k.stena < 4) add('chyba', 'Hlava je na tak silnou stěnu malá – uvnitř nezbude otvor.', ['klic.stena'], { text: 'stěna 2,5 mm', pole: 'klic.stena', hodnota: 2.5 });
        if (k.vyrez === 'kost') {
          if (k.drzadloS > 2 * Math.min(o.R, kl.R2) - 6) add('chyba', `Můstek ${f(k.drzadloS, 1)} mm je moc široký – kroužky splynou.`, ['klic.drzadloS'], { text: `můstek ${f(Math.floor(2 * Math.min(o.R, kl.R2) - 8), 0)} mm`, pole: 'klic.drzadloS', hodnota: Math.floor(2 * Math.min(o.R, kl.R2) - 8) });
          else if (kl.kanal < 1.5) add('info', 'Můstek je tak úzký, že uvnitř nezbude kanálek – kroužky budou mít samostatné otvory a méně pruží.', ['klic.drzadloS', 'klic.stena']);
          if (k.druhaMince !== 'stejna' && Math.abs(kl.D2 - o.Dz) < 0.3) add('info', 'Druhá mince má skoro stejný průměr – oba konce budou stejné.', ['klic.druhaMince']);
        } else {
          if (kl.otvor < 10) add('varovani', `Otvor rámu je jen ${f(kl.otvor, 1)} mm dlouhý – rám se skoro neprohne. Prodlužte rám.`, ['klic.drzadloL'], { text: 'délka 28 mm', pole: 'klic.drzadloL', hodnota: 28 });
          // konec širší než hlava: obal se k oku rozšiřuje a už u hlavy (v zámku) je širší než mince
          if (k.drzadloK > o.Dz - 0.3) add('chyba', `Konec s okem (${f(k.drzadloK, 1)} mm) je širší než hlava – v zámku by klíč byl širší než mince.`, ['klic.drzadloK'], { text: 'konec 10 mm', pole: 'klic.drzadloK', hodnota: 10 });
          else if (k.drzadloK > o.Dz - 4) add('varovani', `Konec s okem (${f(k.drzadloK, 1)} mm) je skoro tak široký jako hlava – nevznikne kapka.`, ['klic.drzadloK'], { text: 'konec 10 mm', pole: 'klic.drzadloK', hodnota: 10 });
          if (k.vyrez === 'hacek') {
            if (kl.xg - k.mezera / 2 < m.D / 2) add('varovani', 'Mezera háčku vychází do hlavy – rozřízne obvod v zámku. Prodlužte rám.', ['klic.drzadloL'], { text: 'délka 28 mm', pole: 'klic.drzadloL', hodnota: 28 });
            if (k.mezera < 0.8) add('varovani', `Mezera ${f(k.mezera, 1)} mm může při tisku srůst.`, ['klic.mezera'], { text: 'mezera 1,2 mm', pole: 'klic.mezera', hodnota: 1.2 });
            if (!(kl.otvorG > 0.5)) add('chyba', 'U mezery už není otvor – háček by se neotevřel. Prodlužte rám nebo zúžte stěnu.', ['klic.drzadloL', 'klic.stena'], { text: 'délka 28 mm', pole: 'klic.drzadloL', hodnota: 28 });
          }
        }
      }
    }
    // karabina
    if (dr === 'karabina') {
      const k = p.karabina, kb = o.kb, mat = MATERIALY[p.tisk.material];
      if (k.mezera < 0.4) add('varovani', `Mezera závory ${f(k.mezera)} mm může při tisku srůst – závora by nešla otevřít.`, ['karabina.mezera'], { text: 'mezera 0,5 mm', pole: 'karabina.mezera', hodnota: 0.5 });
      if (k.mezera > 0.9) add('info', `Mezera závory ${f(k.mezera)} mm – kroužek může samovolně vyklouznout.`, ['karabina.mezera']);
      if (kb.Lg < 8) add('chyba', `Závora je krátká (${f(kb.Lg, 1)} mm) – neohne se. Prodlužte karabinku.`, ['karabina.delka'], { text: `karabinka ${f(Math.ceil(2 * kb.wb + 2 + 12), 0)} mm`, pole: 'karabina.delka', hodnota: Math.ceil(2 * kb.wb + 2 + 12) });
      else if (kb.otvor < p.pevnost.kruzek + 1) add('chyba', `Otvor nad závorou ${f(kb.otvor, 1)} mm je užší než drát kroužku – zkraťte přesah nebo prodlužte karabinku.`, ['karabina.presah', 'karabina.delka'], { text: 'přesah 1,5 mm', pole: 'karabina.presah', hodnota: 1.5 });
      if (kb.vnitrek < p.pevnost.kruzek + 2) add('chyba', `Vnitřek karabinky ${f(kb.vnitrek, 1)} mm je na kroužek malý – rozšiřte ji.`, ['karabina.sirka'], { text: `šířka ${f(Math.ceil(2 * kb.wb + p.pevnost.kruzek + 3), 0)} mm`, pole: 'karabina.sirka', hodnota: Math.ceil(2 * kb.wb + p.pevnost.kruzek + 3) });
      if (kb.Lg > 0 && kb.pretvoreni > mat.mez) {
        const Lpotreba = Math.sqrt(3 * k.zavora * kb.delta / (2 * mat.mez * 0.95));
        const nova = Math.ceil(k.delka + (Lpotreba - kb.Lg));
        add('varovani', `Závora se při otevření prohne o ${f(kb.delta, 1)} mm s přetvořením ${f(kb.pretvoreni * 100, 1)} % – ${mat.nazev} snese asi ${f(mat.mez * 100, 1)} %. Hrozí prasknutí.`, ['karabina.delka', 'karabina.zavora', 'tisk.material'],
          nova <= MEZE['karabina.delka'][1] ? { text: `karabinka ${f(nova, 0)} mm`, pole: 'karabina.delka', hodnota: nova } : { text: 'tenčí závora 1 mm', pole: 'karabina.zavora', hodnota: 1 });
      }
      if (p.jazycek.sirka > k.sirka) add('chyba', `Jazýček (${f(p.jazycek.sirka, 1)} mm) je širší než karabinka (${f(k.sirka, 1)} mm) – zakryl by otvor nad závorou.`, ['jazycek.sirka', 'karabina.sirka'], { text: `jazýček ${f(Math.floor(k.sirka), 0)} mm`, pole: 'jazycek.sirka', hodnota: Math.floor(k.sirka) });
      if (p.tisk.material === 'pla') add('info', 'Pro pružnou závoru je lepší PETG – PLA je křehčí.', ['tisk.material']);
      if (k.stena < 1.6) add('varovani', `Nos karabinky ${f(k.stena, 1)} mm je tenký – může se ulomit.`, ['karabina.stena'], { text: 'nos 2,4 mm', pole: 'karabina.stena', hodnota: 2.4 });
    }
    // pouzdro
    if (dr === 'pouzdro') {
      const pz = o.pz, mat = MATERIALY[p.tisk.material];
      if (pz.drzi < 0.15) add('chyba', `Výstupky přesahují minci jen o ${f(pz.drzi)} mm – mince vypadne. Zvětšete výstupek nebo zmenšete vůli.`, ['pouzdro.vystupek', 'pouzdro.vule'], { text: `výstupek ${f(p.pouzdro.vule / 2 + 0.35, 2)} mm`, pole: 'pouzdro.vystupek', hodnota: Math.round((p.pouzdro.vule / 2 + 0.35) * 100) / 100 });
      if (pz.rimsa < 1.5) add('chyba', `Římsa pod mincí má jen ${f(pz.rimsa, 1)} mm – mince propadne. Zmenšete otvor pro palec.`, ['pouzdro.palec'], { text: `otvor ${f(Math.floor(2 * (pz.rp - 2.5)), 0)} mm`, pole: 'pouzdro.palec', hodnota: Math.max(0, Math.floor(2 * (pz.rp - 2.5))) });
      if (p.pouzdro.palec > 0 && p.pouzdro.palec < 10) add('info', `Otvor ${f(p.pouzdro.palec, 0)} mm – palcem minci nevytlačíte, poslouží tužka.`, ['pouzdro.palec']);
      if (pz.pretvoreni > mat.mez) add('varovani', `Pružné oblouky se ohnou s přetvořením ${f(pz.pretvoreni * 100, 1)} % (${mat.nazev} snese asi ${f(mat.mez * 100, 1)} %) – mohou prasknout.`, ['pouzdro.uhel', 'pouzdro.stena'],
        { text: 'delší oblouky 130°', pole: 'pouzdro.uhel', hodnota: 130 });
      if (p.pouzdro.vule < 0.1) add('varovani', 'Kapsa bez vůle – mince půjde ztuha nebo vůbec.', ['pouzdro.vule'], { text: 'vůle 0,3 mm', pole: 'pouzdro.vule', hodnota: 0.3 });
      if (p.text.obsah || p.text.symbol !== 'zadny') add('info', 'Pouzdro nemá plochu na nápis – nápis a symbol se vynechají.');
    }
    // sada
    if (dr === 'sada') {
      const jm = jmenaSady(p);
      if (jm.length > p.sada.pocet) add('info', `Jmen je ${jm.length}, žetonů ${p.sada.pocet} – nadbytečná jména se vynechají.`, ['sada.jmena', 'sada.pocet']);
      for (const jmeno of jm.slice(0, p.sada.pocet)) {
        const i = (rozvrh(p, o, 'lice', jmeno) || {}).info;
        if (!i) continue;
        if (i.nevejde) add('varovani', `Jméno „${i.obsah}“ se na žeton nevejde ani písmem 2 mm – vynechá se. Zkraťte ho.`, ['sada.jmena']);
        else if (i.zmenseno && i.vyska > 0 && i.vyska < i.chtena - 0.05) add('info', `Jméno „${i.obsah}“ se zmenší na ${f(i.vyska, 1)} mm, aby se vešlo.`, ['sada.jmena']);
      }
    }
    // nápis
    const hl = p.text.hloubka;
    if (o.zamek) {
      const lic = rozvrh(p, o, 'lice'), rub = maRub(p) ? rozvrh(p, o, 'rub') : null;
      const jeL = lic && !lic.prazdny, jeR = rub && !rub.prazdny;
      if ((jeL || jeR || dr === 'sada') && hl > o.Tz / 3 + 1e-9) add('chyba', `Hloubka písma ${f(hl)} mm je víc než třetina tloušťky (${f(o.Tz / 3)} mm) – žeton by zeslábl.`, ['text.hloubka'], { text: `hloubka ${f(Math.floor(o.Tz / 3 * 20) / 20)} mm`, pole: 'text.hloubka', hodnota: Math.floor(o.Tz / 3 * 20) / 20 });
      else if ((jeL || dr === 'sada') && jeR && o.Tz - 2 * hl < 0.8) add('chyba', `Písmo z obou stran nechá jen ${f(o.Tz - 2 * hl)} mm materiálu.`, ['text.hloubka'], { text: 'hloubka 0,3 mm', pole: 'text.hloubka', hodnota: 0.3 });
      if ((jeL || dr === 'sada') && hl > 0.4 + 1e-9) add('info', `Hloubka ${f(hl)} mm – doporučeno 0,3–0,4 mm (dvě vrstvy).`, ['text.hloubka']);
      for (const [r, nazev, pole] of [[lic, 'Nápis', 'text.obsah'], [rub, 'Nápis na rubu', 'text.zadni']]) {
        if (!r) continue;
        const i = r.info;
        if (i.nevejde) add('varovani', `${nazev} „${i.obsah}“ se nevejde ani písmem 2 mm – vynechá se. Zkraťte ho.`, [pole], { text: 'bez nápisu', pole, hodnota: '' });
        else if (i.zmenseno && i.vyska > 0 && i.vyska < i.chtena - 0.05) add('info', `${nazev} „${i.obsah}“ se zmenší na ${f(i.vyska, 1)} mm, aby se vešel.`, [pole]);
        if (i.nepodporovane) add('info', `Znaky ${i.nepodporovane} písmo nemá – vynechají se (velká písmena bez diakritiky, číslice, , . : -).`, [pole]);
      }
      if (dr === 'klic' && p.klic.vyrez !== 'hak' && (p.text.obsah || p.text.zadni)) add('info', 'Dutý rám nemá plochu na nápis – nápis se vynechá.', ['text.obsah']);

      if (p.text.styl === 'vlozka' && (jeL || dr === 'sada')) add('info', 'Vložka je samostatný díl v 3MF ve stejné poloze – ve sliceru ji dejte jako díl jiným filamentem (multimateriál nebo výměna barvy ve výšce ' + f(o.Tz - hl) + ' mm).', ['text.styl']);
      if (jeR) add('info', 'Nápis na rubu je vyrytý do spodní plochy – tiskne se přes krátké mosty, zrcadlově, aby se dal přečíst.', ['text.zadni']);
    }
    if (p.tisk.vypln < 60) add('info', `Výplň ${f(p.tisk.vypln, 0)} % – žeton je tenký, doporučeno 100 % (nebo 4 perimetry).`, ['tisk.vypln']);
    if (p.tisk.uhel > 50) add('info', `Povolený převis ${f(p.tisk.uhel, 0)}° – díly jsou navržené na 45°.`, ['tisk.uhel']);
    return H;
  }
  /** Použije opravu hlášení na kopii projektu. */
  function pouzijOpravu(p, op) {
    const q = kopie(p);
    if (op.zmeny) for (const [c, h] of Object.entries(op.zmeny)) G.poloz(q, c, h);
    else G.poloz(q, op.pole, op.hodnota);
    return normalizuj(q).p;
  }
  const PORADI = { chyba: 0, varovani: 1, info: 2 };
  /** Opraví vše, co jde: nejzávažnější nález s opravou, dokud nejsou chyby a varování nebo se nic nemění.
      Oprava nesmí přidat chybu. → {p, kroky: [{nalez, uroven, oprava}], zbyva} */
  function opravVse(p, maxKol = 12) {
    let q = kopie(p);
    const kroky = [], videno = new Set([JSON.stringify(q)]);
    const chyb = H => H.filter(h => h.uroven === 'chyba').length;
    for (let kolo = 0; kolo < maxKol; kolo++) {
      const H0 = kontroly(q), H = H0.filter(h => h.uroven !== 'info' && h.oprava).sort((a, b) => PORADI[a.uroven] - PORADI[b.uroven]);
      let hotovo = false;
      for (const h of H) {
        const q2 = pouzijOpravu(q, h.oprava), s = JSON.stringify(q2);
        if (videno.has(s) || chyb(kontroly(q2)) > chyb(H0)) continue;
        q = q2; videno.add(s); kroky.push({ nalez: h.text, uroven: h.uroven, oprava: h.oprava }); hotovo = true; break;
      }
      if (!hotovo) break;
    }
    return { p: q, kroky, zbyva: kontroly(q).filter(h => h.uroven !== 'info') };
  }

  /* ---------------- kalibrace ---------------- */
  const zaokr = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
  /** Kalibrační řady: tloušťky (pásek), průměry (kroužky), výřezy klíče, kapsa pouzdra. */
  function kalibrace(p) {
    const R = [], m = p.mince, T0 = odvozene(p).Tmin;   // u kosti tenčí z obou mincí
    if (p.druh !== 'pouzdro') {
      R.push({ id: 'tloustka', nazev: 'Pásek tlouštěk', hodnoty: [-0.2, -0.15, -0.1, -0.05, 0, 0.05, 0.1].map(d => zaokr(T0 + d)), jednotka: 'mm tloušťka', pole: 'vule.T',
        prevod: t => zaokr(t - T0), navod: 'Změřte schody posuvkou a vyberte ten, který má po tisku stejnou tloušťku jako mince (nebo o chlup menší).' });
      R.push({ id: 'prumer', nazev: 'Kroužky průměrů', hodnoty: [-0.4, -0.3, -0.2, -0.1, 0, 0.1].map(d => zaokr(m.D + d)), jednotka: 'mm průměr', pole: 'vule.D',
        prevod: d => zaokr(d - m.D), navod: 'Největší kroužek, který v zámku vozíku ještě nedrhne a zámek ho vezme (nebo který posuvkou měří o 0,1–0,2 mm méně než mince).' });
    }
    if (p.druh === 'klic') {
      const k = p.klic, n = k.pocetKal, zac = -Math.floor((n - 1) / 2);
      const hak = k.vyrez === 'hak', zakl = hak ? k.drzadloS : k.stena;
      const meze = MEZE[hak ? 'klic.drzadloS' : 'klic.stena'];
      const h = Array.from({ length: n }, (_, i) => zaokr(Math.min(meze[1], Math.max(hak ? 6 : 1.6, zakl + (zac + i) * k.krokKal)), 2));
      R.push({ id: 'vyrez', nazev: hak ? 'Sada háků klíče' : 'Sada rámů – tloušťka stěny', hodnoty: [...new Set(h)], jednotka: hak ? 'mm šířka krčku u hlavy' : 'mm stěna', pole: hak ? 'klic.drzadloS' : 'klic.stena', prevod: x => x,
        navod: hak ? 'Vyzkoušejte v zámku vozíku: který klíč odemkne a po vrácení řetízku jde zase vytáhnout.'
          : 'Vyzkoušejte v zámku vozíku: nejsilnější rám, který odemkne a po vrácení řetízku jde ještě vytáhnout (tenčí pruží víc, silnější vydrží déle).' });
    }
    if (p.druh === 'pouzdro') {
      R.push({ id: 'kapsa', nazev: 'Lišta děr pro minci', hodnoty: [0.1, 0.2, 0.3, 0.4, 0.5].map(v => zaokr(m.D + v)), jednotka: 'mm otvor', pole: 'pouzdro.vule',
        prevod: d => zaokr(d - m.D), navod: 'Nejmenší otvor, kterým mince propadne bez tlačení – ten dá kapse správnou vůli.' });
    }
    return R;
  }

  /* ---------------- pevnost ---------------- */
  /** Hrubý odhad namáhání při tahu za klíče silou F (N): tah a ohyb krčku, vytržení oka, závora karabinky, oblouky pouzdra. */
  function fyzika(p) {
    const o = odvozene(p), mat = MATERIALY[p.tisk.material], F = p.pevnost.sila, sig = mat.pevnost * 0.8;   // tištěné podél vrstev
    const r = { F, dovolene: sig, polozky: [] };
    const pol = (nazev, sigma, pozn) => r.polozky.push({ nazev, sigma, k: sigma > 0 ? sig / sigma : Infinity, pozn });
    if (o.jaz) {
      const t = o.dr === 'pouzdro' ? o.pz.H : o.Tz, w = o.jaz.w, a = Math.max(1, (o.dr === 'karabina' ? o.kb.xf : o.jaz.xc) - o.xe);
      pol('Krček – tah', F / (w * t), `průřez ${fmt(w, 1)} × ${fmt(t, 2)} mm`);
      pol('Krček – ohyb (tah kolmo)', 6 * F * a / (w * t * t), `rameno ${fmt(a, 1)} mm – nejhorší případ, klíče zaseknuté`);
      if (o.dr !== 'karabina') {
        const th = o.zes && o.jaz.xc - o.jaz.ro >= o.zes.xp ? o.zes.T : t;
        pol('Vytržení oka', F / (2 * Math.max(0.1, o.jaz.material) * th), `materiál kolem oka ${fmt(o.jaz.material, 1)} mm, tloušťka ${fmt(th, 2)} mm`);
      }
    }
    if (o.dr === 'klic') {
      const k = p.klic, t = o.Tz, a = Math.max(1, o.kl.xc - o.kl.xr);
      if (k.vyrez === 'hak') {
        const wd = Math.min(k.drzadloS, k.drzadloK);
        pol('Držadlo – tah', F / (wd * t), `průřez ${fmt(wd, 1)} × ${fmt(t, 2)} mm`);
        pol('Držadlo – ohyb', 6 * F * a / (wd * t * t), `rameno ${fmt(a, 1)} mm`);
      } else {
        const ramen = k.vyrez === 'hacek' ? 1 : 2;
        pol(ramen === 1 ? 'Rameno háčku – tah' : 'Ramena rámu – tah', F / (ramen * k.stena * t), `${ramen} × ${fmt(k.stena, 1)} × ${fmt(t, 2)} mm`);
        if (k.vyrez === 'kost') {
          // kroužek tažený kroužkem klíčů za vnitřní hranu: ohyb ≈ 0,318·F·r (tenký prstenec s bodovými silami)
          const rm = Math.min(o.R, o.kl.R2) - k.stena / 2;
          pol('Kroužek – ohyb', 6 * 0.318 * F * rm / (k.stena * t * t), `prstenec ${fmt(k.stena, 1)} × ${fmt(t, 2)} mm, poloměr ${fmt(rm, 1)} mm – kroužek se prohne (to je žádoucí), ale nemá prasknout`);
        }
      }
      if (k.vyrez !== 'kost') {
        const th = o.zes && o.kl.xc - o.kl.ro >= o.zes.xp ? o.zes.T : t;
        pol('Vytržení oka', F / (2 * Math.max(0.1, o.kl.material) * th), `materiál kolem oka ${fmt(o.kl.material, 1)} mm`);
      }
    }
    if (o.dr === 'karabina') {
      const k = p.karabina, kb = o.kb, Tk = o.zes ? o.zes.T : o.Tz, span = k.sirka - kb.wb;
      pol('Rám karabinky – ohyb', 6 * (F * span / 8) / (Tk * kb.wb * kb.wb), `stěna ${fmt(kb.wb, 1)} × ${fmt(Tk, 1)} mm, rozpětí ${fmt(span, 1)} mm`);
      r.zavora = { pretvoreni: kb.pretvoreni, mez: mat.mez, delta: kb.delta, Lg: kb.Lg };
    }
    if (o.dr === 'pouzdro') r.oblouky = { pretvoreni: o.pz.pretvoreni, mez: mat.mez, delta: o.pz.delta, Lb: o.pz.Lb };
    r.nejslabsi = r.polozky.reduce((a, b) => (!a || b.k < a.k ? b : a), null);
    return r;
  }

  /* ---------------- kusovník, rozložení, odhady ---------------- */
  function kusovnik(p, model) {
    const r = [], ks = p.tisk.kusu;
    if (model) for (const d of model.dily) r.push({ druh: 'tisk', nazev: d.nazev, ks, d, pozn: d.pozn || '' });
    const kruzky = p.druh === 'sada' ? (p.sada.podtyp === 'ocko' ? p.sada.pocet : 0) : p.druh === 'obycejny' ? 0 : 1;
    if (kruzky) r.push({ druh: 'nakup', nazev: 'Kroužek na klíče Ø 20–25 mm', ks: kruzky * ks, pozn: p.druh === 'karabina' ? `drát do ${fmt(p.pevnost.kruzek, 1)} mm – zacvakne se do karabinky` : 'nebo řetízek klíčenky' });
    return r;
  }
  /** Díly na podložku v řadách (díly se stejnou d.skupina zůstávají spolu – vložka v těle). kusu = počet sad. */
  function rozlozeni(dily, kusu = 1, mezera = 6, sirka = 200) {
    const skup = [];
    for (let i = 0; i < kusu; i++) {
      const mapa = new Map();
      for (const d of dily) {
        const k = d.skupina || d.jmeno;
        if (!mapa.has(k)) { mapa.set(k, []); skup.push(mapa.get(k)); }
        mapa.get(k).push(Object.assign({}, d, { nazev: d.nazev + (kusu > 1 ? ` (${i + 1})` : '') }));
      }
    }
    let x = 0, y = 0, radek = 0;
    const out = [];
    for (const g of skup) {
      const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const d of g) { const q = G.obal(d.poz); for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], q[k]); b[k + 3] = Math.max(b[k + 3], q[k + 3]); } }
      const sx = b[3] - b[0], sy = b[4] - b[1];
      if (x > 0 && x + sx > sirka) { x = 0; y += radek + mezera; radek = 0; }
      for (const d of g) {
        const P = new Float32Array(d.poz.length);
        for (let i = 0; i < P.length; i += 3) { P[i] = d.poz[i] + x - b[0]; P[i + 1] = d.poz[i + 1] + y - b[1]; P[i + 2] = d.poz[i + 2] - b[2]; }
        out.push(Object.assign({}, d, { poz: P }));
      }
      x += sx + mezera; radek = Math.max(radek, sy);
    }
    const B = [Infinity, Infinity, -Infinity, -Infinity];
    for (const d of out) { const q = G.obal(d.poz); B[0] = Math.min(B[0], q[0]); B[1] = Math.min(B[1], q[1]); B[2] = Math.max(B[2], q[3]); B[3] = Math.max(B[3], q[4]); }
    const cx = (B[0] + B[2]) / 2, cy = (B[1] + B[3]) / 2;
    for (const d of out) for (let i = 0; i < d.poz.length; i += 3) { d.poz[i] -= cx; d.poz[i + 1] -= cy; }
    return out;
  }
  function odhadSlicer(dily, p) {
    const mat = MATERIALY[p.tisk.material], ks = p.tisk.kusu, vypln = p.tisk.vypln / 100, steny = p.tisk.steny, stopa = 0.45;
    let V = 0, Vp = 0;
    for (const d of dily) {
      const sk = Math.min(d.objem, (d.plocha || 0) * steny * stopa);
      V += sk + (d.objem - sk) * vypln; Vp += d.objem;
    }
    V *= ks; Vp *= ks;
    const od = G.odhadTisku(V, mat.hustota, { dilu: dily.length * ks }), plny = G.odhadTisku(Vp, mat.hustota, { dilu: dily.length * ks });
    return Object.assign(od, { V, gPlny: plny.g, plny });
  }
  /** Název mince v projektu (z databáze, jinak vlastní rozměr). */
  function nazevMince(p) {
    const m = MINCE.find(x => x.id === p.mince.model);
    return m && Math.abs(m.D - p.mince.D) < 0.005 && Math.abs(m.T - p.mince.T) < 0.005 ? m.nazev : `Ø ${fmt(p.mince.D, 2)} × ${fmt(p.mince.T, 2)} mm`;
  }
  function popis(p) {
    const o = odvozene(p);
    return `${NAZVY.druh[p.druh]} · ${nazevMince(p)} · Ø ${fmt(o.Dz, 2)} × ${fmt(o.Tz, 2)} mm`;
  }

  const TYP = 'zeton_vozik';
  const ulozProjekt = p => G.projektJson(TYP, p, 1);
  const nactiProjekt = text => G.nactiProjektJson(text, TYP, normalizuj, 'Žeton do vozíku');

  const API = {
    AKTUALIZACE, MINCE, MATERIALY, BARVY, NAZVY, VYCHOZI, MEZE, VYCTY, PREDVOLBY, HAK_PREDLOHA, hakPodlePredlohy, RAM_VYCHOZI, tvarKlice,
    normalizuj, predvolba, minceZDb, minSirka, tetiva, odvozene, plochaLice, rozvrh, symbolTvar, cisty, tahPisma, jmenaSady, maRub,
    kontroly, hakSirka, pouzijOpravu, opravVse, kalibrace, fyzika, kusovnik, rozlozeni, odhadSlicer, nazevMince, popis,
    ulozProjekt, nactiProjekt, kopie, vezmi: G.vezmi, poloz: G.poloz, fmt,
  };
  API.postav = (w, p, volby) => (uzel ? require('./stavba.js') : window.ZETV_STAVBA).postav(w, p, volby, API);
  if (uzel) module.exports = API; else window.ZETV = API;
})();
