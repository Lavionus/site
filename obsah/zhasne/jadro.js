/* Když zhasne – jádro bez DOM (test: _test/zhasne_test.js).
   Domácnost → simulace výpadku proudu po čtvrthodinách na 7 dní: teplota domu, lednice a mrazák, voda, signál,
   telefony, světlo, jídlo, léky, hotovost; z toho události, výdrž jednotlivých zásob a seznam, co chybí.
   Čísla převzatá z pramenů jsou v C s odkazem do ZDROJE, vlastní odhady jsou označené „odhad“. */
(function () {
  'use strict';

  const KROK = 0.25, DELKA = 168, N = DELKA / KROK + 1, STAV_DAT = '12/2026';

  const C = {
    pitiDospely: 2,          // l/den, příručka 72 hodin („nouzově“)
    pitiDite: 1.5,           // l/den, odhad (příručka mluví jen o dospělých)
    pitiMiminko: 1.5,        // l/den, odhad: umělá výživa a vyvařování
    pitiHorko: 1,            // l/den navíc na osobu, je-li venku přes 27 °C (odhad)
    pitiPes: 1, pitiKocka: 0.25,
    uzitkova: 10, uzitkovaSuchy: 4,   // l/osobu a den: hygiena, nádobí a jedno spláchnutí kbelíkem, bez splachování jen to první (Sphere: celkem 7,5–15 l)
    lednice: 4,              // h se zavřenými dveřmi (FDA, USDA)
    mrazakPlny: 48, mrazakPul: 24,   // h (FDA, USDA)
    otvirani: 0.6,           // zkrácení, když se dveře otevírají (odhad)
    signalZacatek: 1.5, signalKonec: 6,   // h: Vodafone udává asi 6 h, v Ústeckém kraji v červenci 2025 sítě slábly mnohem dřív (začátek = odhad)
    vodojem: 48, cerpana: 8, nevim: 12,   // h, než přestane téct (Hutira ~48 h; PVK: čerpané vodojemy „v řádu hodin“, čerpací stanice hned; nevím = opatrně)
    bateriePhone: 17, nabito: 0.6, bezne: 10, setrne: 4,   // Wh v telefonu, stav na začátku, Wh/den (odhad)
    svitilna: 25,            // h na jednu sadu baterií u LED čelovky na střední výkon (odhad)
    kartuse: 2,              // dny vaření z jedné kartuše 230 g (odhad)
    hotovostDospely: 650, hotovostDite: 250,   // Kč/den: evropské úřady radí 70–100 € na osobu a 72 h, DNB 30 € na dítě
    limitZdravy: 16, limitKrehky: 18, vrstvy: 7, vrstvyKrehky: 3,   // °C (RMI: 60 °F zdraví, 64 °F zranitelní)
    nahradaH: 18, nahradaPraha: 12, nahradaPodil: 0.1, nahradaMax: 6000, nahradaDni: 60   // vyhl. 540/2005 Sb. § 5 a § 4
  };

  const TYPY = { dum: 'Rodinný dům', byt: 'Byt v domě', chata: 'Chata, chalupa' };
  /* obal: měrná ztráta H [W/K na m² podlahy] – odhad podle běžných tepelných ztrát domů a bytů (test srovnává časovou
     konstantu s měřením 742 britských domů: medián 44 h) */
  const OBALY = {
    puvodni: { nazev: 'Původní, nezateplený', dum: 2.7, byt: 1.8, chata: 3.6 },
    zateplen: { nazev: 'Zateplený, nová okna', dum: 1.5, byt: 0.95, chata: 2.2 },
    novy: { nazev: 'Novostavba', dum: 1.0, byt: 0.7, chata: 1.3 },
    pasivni: { nazev: 'Pasivní', dum: 0.55, byt: 0.45, chata: 0.7 }
  };
  /* stavba: účinná tepelná kapacita [Wh/K na m² podlahy]; 110 a 370 kJ podle tříd ČSN EN ISO 13790, 250 kJ podle britské SAP */
  const STAVBY = {
    drevo: { nazev: 'Dřevo, sendvič', C: 30.6 },
    zdivo: { nazev: 'Tvárnice, cihla', C: 69.4 },
    tezka: { nazev: 'Panel, plná cihla, kámen', C: 102.8 }
  };
  const TOPENI = { plyn: 'Plynový kotel', elektro: 'Elektřina, tepelné čerpadlo', dalkove: 'Dálkové', tuha: 'Kotel na dřevo nebo uhlí s čerpadlem', bez: 'Jen kamna, bez elektřiny' };
  const VODY = { nevim: 'Vodovod, víc nevím', mesto: 'Vodovod, z vodojemu teče samospádem', cerpana: 'Vodovod, do vodojemu se čerpá', stanice: 'Vodovod přímo z čerpací stanice', studna: 'Vlastní studna s čerpadlem', rucni: 'Studna s pumpou, pramen' };
  const DISTRIBUTORI = {
    cez: { nazev: 'ČEZ Distribuce', tel: '800 850 860', web: 'https://www.cezdistribuce.cz/cs/nejde-mi-elektrina', kde: 'většina Čech, severní Morava' },
    egd: { nazev: 'EG.D', tel: '800 22 55 77', web: 'https://www.egd.cz/odstavky-elektrina', kde: 'jižní Čechy, jižní Morava, Vysočina' },
    pre: { nazev: 'PREdistribuce', tel: '800 823 823', web: 'https://www.predistribuce.cz/', kde: 'Praha a Roztoky' }
  };
  const TEPLOTY = [-1, 0, 4, 9, 14, 17, 19, 19, 14, 9, 4, 0];   // °C, zaokrouhlené dlouhodobé měsíční průměry Česka
  const MESICE = ['leden', 'únor', 'březen', 'duben', 'květen', 'červen', 'červenec', 'srpen', 'září', 'říjen', 'listopad', 'prosinec'];

  const VYCHOZI = {
    typ: 'dum', plocha: 120, patro: 4, posil: 'nevim', obal: 'zateplen', stavba: 'zdivo', ztrata: 0,
    topeni: 'plyn', kamna: false, drevo: 0, voda: 'nevim', cerpadloOdpad: false, suchy: false, bojler: 0, vana: true,
    dospeli: 2, deti: 1, miminka: 0, seniori: 0, psi: 0, kocky: 0, telefony: 2,
    lekyLednice: false, pristroj: false, pristrojH: 4, leky: 7, teple: false,
    mrazak: 60, varic: 0, plyn: false, vrata: false, distributor: 'cez',
    pitna: 9, uzitkova: 0, nadoby: 10, jidlo: 2, jidloVarit: 4,
    svitilny: 1, baterie: 0, powerbanka: 10000, stanice: 0, auto: true, radio: false, hotovost: 1000,
    mesic: 1, tvenku: -1, tdoma: 21, hodina: 17, rozsah: 'velky', cil: 72,
    aVoda: false, aMistnost: false, aZavreno: true, aSetrit: false
  };
  const VYBERY = { typ: TYPY, obal: OBALY, stavba: STAVBY, topeni: TOPENI, voda: VODY, distributor: DISTRIBUTORI, posil: { ano: 1, ne: 1, nevim: 1 }, rozsah: { velky: 1, mistni: 1 } };
  const MEZE = {
    plocha: [10, 600], patro: [0, 40], ztrata: [0, 60], drevo: [0, 60], bojler: [0, 500], dospeli: [0, 12], deti: [0, 12], miminka: [0, 4], seniori: [0, 8],
    psi: [0, 10], kocky: [0, 10], telefony: [0, 12], pristrojH: [0, 168], leky: [0, 90], mrazak: [0, 100], varic: [0, 30], pitna: [0, 2000], uzitkova: [0, 10000], nadoby: [0, 500],
    jidlo: [0, 60], jidloVarit: [0, 60], svitilny: [0, 20], baterie: [0, 50], powerbanka: [0, 200000], stanice: [0, 20000], hotovost: [0, 500000],
    mesic: [1, 12], tvenku: [-30, 40], tdoma: [5, 30], hodina: [0, 23], cil: [24, 168]
  };
  const CELE = new Set(['patro', 'dospeli', 'deti', 'miminka', 'seniori', 'psi', 'kocky', 'telefony', 'svitilny', 'baterie', 'mesic', 'hodina', 'cil', 'varic']);

  /* Cizí nebo poškozený vstup → vždy platná domácnost. */
  function ocisti(x) {
    const d = Object.assign({}, VYCHOZI); if (!x || typeof x !== 'object') return d;
    for (const k of Object.keys(VYCHOZI)) {
      if (!Object.prototype.hasOwnProperty.call(x, k)) continue;
      const v = x[k];
      if (VYBERY[k]) { if (typeof v === 'string' && Object.prototype.hasOwnProperty.call(VYBERY[k], v)) d[k] = v; }
      else if (MEZE[k]) { const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(',', '.')) : NaN; if (isFinite(n)) { d[k] = Math.min(MEZE[k][1], Math.max(MEZE[k][0], n)); if (CELE.has(k)) d[k] = Math.round(d[k]); } }
      else d[k] = v === true;
    }
    if (d.dospeli + d.deti + d.miminka + d.seniori === 0) d.dospeli = 1;
    return d;
  }
  const maKamna = d => d.kamna || d.topeni === 'bez';
  const lidi = d => d.dospeli + d.deti + d.miminka + d.seniori;
  const krehci = d => d.miminka > 0 || d.seniori > 0 || d.pristroj;
  /* se spacákem a vrstvami se dá vydržet i v chladnější místnosti – posun je odhad */
  const limitTepla = d => (krehci(d) ? C.limitKrehky : C.limitZdravy) - (d.teple ? krehci(d) ? C.vrstvyKrehky : C.vrstvy : 0);

  /* Odkaz: jen odchylky od výchozího stavu, base64url. Bez jmen a telefonů – ty v domácnosti vůbec nejsou. */
  function naOdkaz(d) {
    const o = {}; for (const k of Object.keys(VYCHOZI)) if (d[k] !== VYCHOZI[k]) o[k] = d[k];
    return btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function zOdkazu(s) {
    try { if (typeof s !== 'string' || s.length > 4000) return null; const o = JSON.parse(atob(s.replace(/-/g, '+').replace(/_/g, '/'))); return o && typeof o === 'object' && !Array.isArray(o) ? ocisti(o) : null; } catch (e) { return null; }
  }

  /* Slunce pro 50° s. š., 15° v. d.: [východ, západ] v místním čase (letní čas duben–říjen); přesnost na pár minut stačí. */
  function slunce(mesic) {
    const n = Math.round((mesic - 1) * 30.4 + 15), decl = 23.45 * Math.sin(2 * Math.PI * (284 + n) / 365) * Math.PI / 180, fi = 50 * Math.PI / 180;
    const c = (Math.sin(-0.833 * Math.PI / 180) - Math.sin(fi) * Math.sin(decl)) / (Math.cos(fi) * Math.cos(decl)), pul = Math.acos(c) * 12 / Math.PI;
    const b = 2 * Math.PI * (n - 81) / 364, rovnice = (9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b)) / 60, stred = 12 - rovnice + (mesic >= 4 && mesic <= 10 ? 1 : 0);
    return [stred - pul, stred + pul];
  }
  const hodinaDne = (d, t) => ((d.hodina + t) % 24 + 24) % 24;
  /* denní světlo 0–1 s hodinovým soumrakem */
  function svetlo(d, t) { const [v, z] = slunce(d.mesic), h = hodinaDne(d, t); return Math.max(0, Math.min(1, Math.min(h - v, z - h) + 0.5)); }
  function venku(d, t) { const a = d.mesic >= 4 && d.mesic <= 9 ? 5 : 2.5; return d.tvenku + a * Math.cos((hodinaDne(d, t) - 15) * Math.PI / 12); }

  const merna = d => d.ztrata > 0 ? d.ztrata * 1000 / 32 : OBALY[d.obal][d.typ] * d.plocha;   // W/K; výpočtová ztráta na rozdíl 20 a −12 °C
  const casova = d => STAVBY[d.stavba].C * d.plocha / merna(d);   // h

  const posilovana = d => d.typ === 'byt' && (d.posil === 'ano' || d.posil === 'nevim' && d.patro >= 6);
  function casVody(d) {
    if (d.voda === 'rucni') return Infinity;
    if (d.voda === 'studna' || posilovana(d)) return 0;
    if (d.rozsah === 'mistni') return Infinity;
    if (d.voda === 'stanice') return 0;
    return d.voda === 'mesto' ? C.vodojem : d.voda === 'cerpana' ? C.cerpana : C.nevim;
  }
  const pitiDen = d => (d.dospeli + d.seniori) * C.pitiDospely + d.deti * C.pitiDite + d.miminka * C.pitiMiminko + (d.tvenku >= 27 ? lidi(d) * C.pitiHorko : 0) + d.psi * C.pitiPes + d.kocky * C.pitiKocka;
  const uzitDen = d => lidi(d) * (d.suchy ? C.uzitkovaSuchy : C.uzitkova);
  const topiSe = d => maKamna(d) && d.drevo > 0 && d.tvenku < 15;   // v teple se nezatápí a dřevo neubývá
  const hotovostDen = d => (d.dospeli + d.seniori) * C.hotovostDospely + (d.deti + d.miminka) * C.hotovostDite;
  const dnyVareni = d => d.plyn || maKamna(d) && d.drevo > 0 ? Infinity : d.varic * C.kartuse;
  const mrazakVydrz = d => (d.mrazak <= 50 ? C.mrazakPul * Math.max(0.25, d.mrazak / 50) : C.mrazakPul + (d.mrazak - 50) / 50 * (C.mrazakPlny - C.mrazakPul)) * (d.aZavreno ? 1 : C.otvirani);
  const svetelPotreba = d => Math.max(1, Math.ceil(lidi(d) / 2));

  /* Celá simulace. Pole mají krok KROK; vydrz = hodiny (Infinity = za 7 dní nedojde). */
  function simuluj(vstup) {
    const d = ocisti(vstup), pole = () => new Float32Array(N);
    const r = { d, T: pole(), mistnost: pole(), Tven: pole(), lednice: pole(), mrazak: pole(), signal: pole(), pitna: pole(), uzitkova: pole(), svetlo: pole(), telefon: pole(), jidlo: pole(), denni: pole(), topi: new Uint8Array(N), tece: new Uint8Array(N) };
    const H = merna(d), Hms = 25 * d.plocha, Cm = STAVBY[d.stavba].C * d.plocha, n = lidi(d), tVoda = casVody(d);
    const zem = d.typ === 'byt' ? 0 : 0.12, HmistV = 20 * H / d.plocha + 80;   // vytápěná obytná místnost 20 m² a její vnitřní stěny
    const kamnaKonec = topiSe(d) ? d.drevo * 24 : 0;
    // ustálený stav na začátku: vzduch tdoma, hmota o kousek chladnější
    let Tm = d.tdoma, ledn = 0, mraz = 0;
    let pit = d.pitna + (d.aVoda && tVoda > 0 ? d.nadoby : 0), uzit = d.uzitkova + d.bojler + (d.aVoda && tVoda > 0 && d.vana ? 120 : 0);
    const vMrazak = mrazakVydrz(d), vLednice = C.lednice * (d.aZavreno ? 1 : C.otvirani);
    const potrSv = svetelPotreba(d), staniceSv = d.stanice * 0.4 / 3;
    let sv = d.svitilny ? (d.svitilny + d.baterie) * C.svitilna + staniceSv : staniceSv; const sv0 = sv, naHodinu = d.svitilny ? Math.min(potrSv, d.svitilny) : 1;
    const wh0 = d.telefony ? C.bateriePhone * C.nabito + (d.powerbanka * 3.7 / 1000 * 0.65 + d.stanice * 0.4) / d.telefony : 0; let wh = wh0;
    const jidloCelkem = d.jidlo + Math.min(d.jidloVarit, dnyVareni(d));
    const vyd = { pitna: Infinity, uzitkova: Infinity, jidlo: jidloCelkem * 24, teplo: Infinity, svetlo: Infinity, telefon: Infinity, leky: d.leky * 24, hotovost: d.rozsah === 'velky' ? d.hotovost / hotovostDen(d) * 24 : Infinity, lednice: Infinity, mrazak: Infinity };
    if (d.pristroj) vyd.pristroj = d.pristrojH;
    const lim = limitTepla(d), prah = {};
    for (let i = 0; i < N; i++) {
      const t = i * KROK, Tv = venku(d, t), h = hodinaDne(d, t), den = svetlo(d, t), bdi = h >= 6 && h < 22;
      const zisk = n * 70, Tvn = Tv * (1 - zem) + 8 * zem;
      const topi = t < kamnaKonec, kam = topi && bdi ? Math.max(0, Math.min(5000, (21 - Tm) * 1500 + H * Math.max(0, 21 - Tvn))) : 0;
      let Ta = (Hms * Tm + H * Tvn + zisk + kam) / (Hms + H);
      if (i === 0) Ta = d.tdoma;
      const mist = Math.max(topi && bdi ? Math.max(Ta, 20) : topi ? Math.max(Ta, 17) : Ta, Ta + (d.aMistnost ? n * 80 / HmistV : 0));
      r.T[i] = Ta; r.mistnost[i] = mist; r.Tven[i] = Tv; r.denni[i] = den; r.topi[i] = topi ? 1 : 0;
      r.lednice[i] = Math.min(1, ledn); r.mrazak[i] = Math.min(1, mraz);
      const tece = t < tVoda; r.tece[i] = tece ? 1 : 0;
      r.signal[i] = d.rozsah === 'mistni' ? 1 : Math.max(0, Math.min(1, 1 - (t - C.signalZacatek) / (C.signalKonec - C.signalZacatek)));
      r.pitna[i] = Math.max(0, pit); r.uzitkova[i] = Math.max(0, uzit);
      r.svetlo[i] = sv0 ? Math.max(0, sv / sv0) : 0;
      r.telefon[i] = wh0 ? Math.max(0, wh / wh0) : 0;
      r.jidlo[i] = jidloCelkem ? Math.max(0, 1 - t / 24 / jidloCelkem) : 0;
      if (!tece && pit <= 1e-9 && vyd.pitna === Infinity) vyd.pitna = t;
      if (!tece && uzit <= 1e-9 && vyd.uzitkova === Infinity) vyd.uzitkova = t;
      if (den < 0.35 && bdi && sv <= 1e-9 && vyd.svetlo === Infinity) vyd.svetlo = t;
      if (d.telefony && !d.auto && wh <= 1e-9 && vyd.telefon === Infinity) vyd.telefon = t;
      if (mist < lim && vyd.teplo === Infinity) vyd.teplo = t;
      if (ledn >= 1 && vyd.lednice === Infinity) vyd.lednice = t;
      if (mraz >= 1 && vyd.mrazak === Infinity) vyd.mrazak = t;
      for (const p of [18, 15, 10, 5]) if (Ta < p && !(p in prah)) prah[p] = t;
      // posun o krok
      Tm += (Ta - Tm) * Hms / Cm * KROK; ledn += KROK / vLednice * Math.max(0, Ta - 4) / 17; mraz += KROK / vMrazak * Math.max(0, Ta + 18) / 39;
      if (!tece) { pit -= pitiDen(d) / 24 * KROK; uzit -= uzitDen(d) / 24 * KROK; }
      if (den < 0.35 && bdi) sv -= naHodinu * KROK;
      wh -= (d.aSetrit ? C.setrne : C.bezne) / 24 * KROK;
      if (d.auto) wh = Math.max(wh, wh0 * 0.3);
    }
    r.vydrz = vyd; r.prah = prah; r.casVody = tVoda; r.nahrada = d.distributor === 'pre' ? C.nahradaPraha : C.nahradaH;
    r.udalosti = udalosti(r);
    return r;
  }
  const idx = t => Math.max(0, Math.min(N - 1, Math.round(t / KROK)));

  const ZASOBY = {
    pitna: { nazev: 'Pitná voda', ikona: '💧', hlavni: true, dojde: 'pitná voda' },
    jidlo: { nazev: 'Jídlo', ikona: '🥫', hlavni: true, dojde: 'jídlo, které jde sníst bez elektřiny' },
    teplo: { nazev: 'Teplo', ikona: '🌡️', hlavni: true, dojde: 'teplo' },
    svetlo: { nazev: 'Světlo', ikona: '🔦', hlavni: true, dojde: 'světlo' },
    telefon: { nazev: 'Baterie telefonů', ikona: '📱', hlavni: true, dojde: 'baterie v telefonech' },
    leky: { nazev: 'Léky', ikona: '💊', hlavni: true, dojde: 'pravidelné léky' },
    pristroj: { nazev: 'Zdravotní přístroj', ikona: '🫁', hlavni: true, dojde: 'baterie zdravotního přístroje' },
    uzitkova: { nazev: 'Voda na mytí a WC', ikona: '🚽', hlavni: false, dojde: 'voda na mytí a splachování' },
    hotovost: { nazev: 'Hotovost', ikona: '💵', hlavni: false, dojde: 'hotovost' }
  };
  function verdikt(r) {
    let kdo = null, h = Infinity;
    for (const k in ZASOBY) if (ZASOBY[k].hlavni && k in r.vydrz && r.vydrz[k] < h) { h = r.vydrz[k]; kdo = k; }
    const slabe = Object.keys(ZASOBY).filter(k => k in r.vydrz && r.vydrz[k] < r.d.cil);
    return { hodin: Math.min(h, DELKA), kdo: h >= DELKA ? null : kdo, splneno: h >= r.d.cil, slabe };
  }

  /* Co se stane a kdy. kde = místo v obrázku, druh = barva a řazení. */
  function udalosti(r) {
    const d = r.d, e = [], v = r.vydrz, velky = d.rozsah === 'velky';
    const p = (t, id, ikona, kde, druh, nadpis, text) => { if (t <= DELKA) e.push({ t, id, ikona, kde, druh, nadpis, text }); };
    p(0, 'tma', '💡', 'lampa', 'sit', 'Zhaslo', d.radio ? 'S proudem odešla i televize a domácí internet. Zprávy teď máte z rádia na baterie.' : 'S proudem odešla i televize a domácí internet. Rádio na baterie doma nemáte, takže zprávy půjdou jen z telefonu, dokud bude signál.');
    if (d.topeni !== 'bez') p(0, 'topeni', '🌡️', 'radiator', d.topeni === 'tuha' ? 'pozor' : 'dum', 'Přestalo topit',
      { plyn: 'Plyn nejspíš teče dál, ale kotel bez elektřiny nezapálí a čerpadlo netočí vodu.', elektro: 'Přímotop i tepelné čerpadlo stojí na elektřině úplně.', dalkove: 'Čerpadla v domě stojí. Pozor na kohoutek teplé vody: podle příručky z něj během výpadku může téct až vroucí voda.', tuha: 'Čerpadlo stojí, ale oheň v kotli hoří dál a voda nemá kam odvést teplo. Nepřikládejte a postupujte podle návodu ke kotli.' }[d.topeni]);
    if (d.pristroj) p(0, 'pristroj', '🫁', 'postel', 'pozor', 'Zdravotní přístroj běží na baterii', `Podle vás vydrží ${hod(d.pristrojH)}. Když je na něm někdo závislý, nečekejte na konec baterie a volejte 155 včas.`);
    if (d.typ === 'byt' && d.patro >= 2) p(0, 'vytah', '🛗', 'dum', 'dum', 'Výtah stojí', 'Zkontrolujte, jestli v něm někdo neuvízl. Nevypáčujte ho, volejte číslo servisu na štítku, v ohrožení 112.');
    if (d.vrata) p(0, 'vrata', '🚗', 'dum', 'dum', 'Vrata se sama neotevřou', 'Garážová vrata i brána mají ruční odjištění, obvykle táhlo nebo klíč. Bez něj zůstane auto uvnitř.');
    if (d.cerpadloOdpad) p(0, 'odpad', '🕳️', 'wc', 'pozor', 'Odpad se přestal odčerpávat', 'Jímka s čerpadlem má jen malou rezervu. Vodu pouštějte co nejmíň, jinak se vrátí do domu.');
    if (r.casVody === 0) p(0, 'voda', '🚱', 'kohoutek', 'voda', 'Z kohoutku už nepoteče', d.voda === 'studna' ? 'Čerpadlo ve studni stojí. Zbývá jen pár litrů v tlakové nádobě, ty si natočte na pití.' : d.voda === 'stanice' && !posilovana(d) ? 'Vodu k vám tlačí čerpací stanice a ta stojí. V Praze by takhle o vodu hned přišlo 29 % odběratelů.' : `Do ${d.patro}. patra tlačí vodu posilovací čerpadlo a to stojí. V nižších patrech může voda téct dál.`);
    else p(r.casVody, 'voda', '🚱', 'kohoutek', 'voda', 'Přestala téct voda', { mesto: 'Vodojem je prázdný. Velká města mají zásobu zhruba na dva dny, někde ale jen na hodiny.', cerpana: 'Vodu do vodojemu nemá co čerpat. V Praze by takhle během hodin přišlo o vodu 28 % odběratelů.', nevim: 'Počítáme opatrně s půl dnem. Zeptejte se vodárny nebo obce, jestli voda teče samospádem.' }[d.voda] || '');
    if (velky) { p(C.signalZacatek, 'signal1', '📶', 'vysilac', 'sit', 'Signál slábne', 'Vysílače jedou na baterie. Teď je poslední dobrá chvíle napsat rodině SMS, kde jste a kde se sejdete.'); p(C.signalKonec, 'signal0', '📵', 'vysilac', 'sit', 'Mobilní síť je pryč', 'Baterie vysílačů jsou prázdné. Zkoušejte 112, hledá jakoukoli síť, která ještě běží. Jinak pomůže obecní úřad nebo hasičská zbrojnice.'); }
    if (v.lednice < Infinity) p(v.lednice, 'lednice', '🧊', 'lednice', 'jidlo', 'Lednice už nechrání', `Maso, mléko, vejce a hotová jídla teď snězte${muzeVarit(d) ? ' nebo dobře provařte' : ''}, dokud jsou studené.${d.tvenku <= 4 ? ' Venku je zima, v uzavřené krabici ve stínu vydrží dál.' : ''}`);
    if (v.mrazak < Infinity) p(v.mrazak, 'mrazak', '❄️', 'lednice', 'jidlo', 'Mrazák povoluje', 'Co má ještě krystalky ledu, jde znovu zmrazit. Rozmrzlé jídlo spotřebujte hned a vytřete vodu pod dvířky.');
    if (d.lekyLednice && v.lednice < Infinity) p(v.lednice, 'lekyL', '💉', 'lednice', 'pozor', 'Léky z lednice hlídejte zvlášť', 'Inzulin obvykle vydrží několik týdnů i mimo lednici, když není v horku ani nezmrzne. Přesnou dobu má příbalový leták, jinak poradí lékárník.');
    for (const [q, tx] of [[18, 'Oblékněte se dřív, než vám bude zima. Zavřete dveře do pokojů, zatáhněte závěsy.'], [15, 'Přestěhujte se všichni do jedné místnosti, nejlépe na jih a bez vnější stěny. Koberec nebo deky i na zem.'], [10, krehci(d) ? 'Pro miminko, seniora nebo nemocného je to nebezpečné. Přesuňte se k někomu, kdo topí, nebo tam, kam posílá obec.' : 'Tady už nejde o pohodlí. Domluvte se s někým, kdo topí, nebo zjistěte, kde obec otevřela vytápěné místo.'], [5, 'Než přijde nula, zavřete hlavní uzávěr a vypusťte vodu z potrubí, jinak trubky popraskají. U topení se řiďte tím, kdo ho servisuje.']]) if (r.prah[q] > 0) p(r.prah[q], 'chlad' + q, q <= 10 ? '🥶' : '🧥', 'radiator', q <= 10 ? 'pozor' : 'dum', `Doma je pod ${q} °C`, tx);
    if (topiSe(d)) p(d.drevo * 24, 'drevo', '🪵', 'kamna', 'dum', 'Došlo dřevo', 'Od teď dům chladne jako všude jinde.');
    p(v.telefon, 'telefon', '🪫', 'telefon', 'sit', 'Telefony jsou vybité', d.telefony ? 'S nimi zmizela i čísla, která nikdo neumí zpaměti. Proto ten papír s kontakty.' : '');
    p(v.svetlo, 'svetlo', '🔦', 'lampa', 'dum', d.svitilny || d.stanice ? 'Došly baterie do svítilen' : 'Není čím svítit', 'Svíčka je až poslední možnost: jen v pevném stojánku, daleko od závěsů a nikdy bez dozoru.');
    p(v.pitna, 'pitna', '💧', 'kohoutek', 'pozor', 'Došla pitná voda', 'Hledejte cisternu nebo výdejní místo, vezměte si nádoby s víkem. Vodu neznámého původu bez převaření nepijte.');
    if (d.suchy) p(v.uzitkova, 'uzitkova', '🪣', 'wc', 'voda', 'Došla voda na mytí', 'Na ruce použijte dezinfekci nebo vlhčené ubrousky, na nádobí papírové utěrky.');
    else p(v.uzitkova, 'uzitkova', '🚽', 'wc', 'voda', 'Není čím spláchnout', 'Do mísy patří silný pytel na odpadky, do něj kočkolit nebo noviny. Zavázat, dát do dalších dvou pytlů a pryč.');
    p(v.jidlo, 'jidlo', '🥫', 'sporak', 'pozor', 'Došlo jídlo', d.jidloVarit > dnyVareni(d) ? 'Ve spíži ještě něco je, ale nemáte to na čem uvařit. Kuskus a vločky změknou i ve studené vodě.' : 'Zbývá to, co mají sousedé a co rozdává obec.');
    if (v.leky < Infinity) p(v.leky, 'leky', '💊', 'postel', 'pozor', 'Došly pravidelné léky', 'Lékárna bez proudu nemusí vydávat. Zeptejte se v nemocnici nebo na obci, vysazovat léky na vlastní pěst je nebezpečné.');
    if (d.pristroj) p(d.pristrojH, 'pristroj0', '🚑', 'postel', 'pozor', 'Baterie přístroje je prázdná', 'V tuhle chvíli už má být nemocný tam, kde proud je.');
    p(r.nahrada, 'nahrada', '⚖️', 'dum', 'pravo', 'Máte právo žádat o náhradu', `Když distributor neobnoví dodávku do ${r.nahrada} hodin od chvíle, kdy se o poruše dozvěděl, dostanete na žádost 10 % z roční platby za distribuci, nejvýš 6 000 Kč. Požádat jde do 60 dnů. Živelní pohroma může nárok vyloučit.`);
    p(72, 'h72', '🏁', 'dum', 'cil', 'Tři dny', 'Tolik má podle státní příručky zvládnout každá domácnost sama. Pak už se dá čekat, že pomoc a zásobování začnou fungovat.');
    const POR = { sit: 0, dum: 1, voda: 2, jidlo: 3, pozor: 4, pravo: 5, cil: 6 };
    return e.sort((a, b) => a.t - b.t || POR[a.druh] - POR[b.druh]);
  }
  const muzeVarit = d => dnyVareni(d) > 0;
  function sklon(n, a, b, c) { return n === 1 ? a : Number.isInteger(n) && n >= 2 && n <= 4 ? b : Number.isInteger(n) ? c : b; }
  const cz = (n, des = 1) => (Math.round(n * 10 ** des) / 10 ** des).toLocaleString('cs-CZ');
  const hod = (h, prvni) => { const n = h < 6 ? Math.round(h * 2) / 2 : Math.round(h); return `${cz(n)} ${n % 1 ? 'hodiny' : sklon(n, prvni ? 'hodina' : 'hodinu', 'hodiny', 'hodin')}`; };   // prvni = 1. pád (jinak 4.)
  /* délka slovy: do dvou dnů v hodinách, pak ve dnech */
  const dobaCile = d => doba(Math.min(d.cil, DELKA - 1));   // cíl „týden“ je přesně 7 dní, ne „víc než“
  function doba(h) { if (h >= DELKA) return 'víc než 7 dní'; if (h < 1) return h <= 0 ? 'hned' : 'necelou hodinu'; if (h < 48) return hod(h); const n = Math.round(h / 12) / 2; return `${cz(n)} ${n === Math.floor(n) ? sklon(n, 'den', 'dny', 'dní') : 'dne'}`; }

  /* Co chybí do cíle – jen u zásob, které cíl nesplní. Množství se počítá na celý cíl, jako by voda netekla vůbec. */
  function chybi(r) {
    const d = r.d, dny = d.cil / 24, v = r.vydrz, o = [], n = lidi(d), nahoru = (x, k) => Math.ceil(x / k - 1e-9) * k;
    const p = (id, zasoba, ikona, co, proc, zmena) => o.push({ id, zasoba, ikona, co, proc, zmena });
    if (v.pristroj < d.cil) p('pristroj', 'pristroj', '🫁', 'Domluvit náhradu pro zdravotní přístroj', 'Zeptejte se lékaře nebo dodavatele na záložní baterii či kyslík a na to, kam při delším výpadku jet.', null);
    if (v.pitna < d.cil) { const l = nahoru(pitiDen(d) * dny - d.pitna, 1); if (l > 0) p('pitna', 'pitna', '💧', `${cz(l, 0)} l balené vody`, `To je ${cz(Math.ceil(l / 9), 0)}× balík po 6 lahvích 1,5 l. Celkem ${cz(pitiDen(d) * dny, 0)} l pro vás všechny na ${dobaCile(d)}.`, { pitna: Math.ceil(d.pitna + Math.ceil(l / 9) * 9) }); }
    if (v.leky < d.cil || d.leky < 7 && d.leky < dny) p('leky', 'leky', '💊', `Pravidelné léky aspoň na ${Math.max(7, dny)} dní`, 'O včasnější recept požádejte lékaře, příručka radí mít doma zásobu na týden.', { leky: Math.max(7, dny) });
    if (v.teplo < d.cil) {
      if (maKamna(d)) p('drevo', 'teplo', '🪵', `Suché dřevo na ${cz(Math.ceil(dny), 0)} ${sklon(Math.ceil(dny), 'den', 'dny', 'dní')}`, 'Uložené tak, abyste se k němu dostali i potmě a ve sněhu.', { drevo: Math.ceil(dny) });
      else if (!d.teple) p('teplo', 'teplo', '🧥', `Spacák nebo teplou deku pro každého (${n}×)`, 'Dům nezahřejete, lidi ano. K tomu čepice, vlněné ponožky a jedna místnost, kde budete všichni.', { teple: true, aMistnost: true });
      else p('azyl', 'teplo', '🏘️', 'Domluvit se s někým, kdo topí bez elektřiny', 'Ani s dekami to v téhle zimě doma nejde. Pomohou kamna u příbuzných, u sousedů nebo místo, které otevře obec.', null);
    }
    if (v.svetlo < d.cil) {
      const ks = Math.max(0, svetelPotreba(d) - d.svitilny), nov = d.svitilny + ks, tma = tmaveHodiny(d), sad = Math.max(0, Math.ceil(tma * Math.min(svetelPotreba(d), nov) / C.svitilna - nov - 1e-9));
      p('svetlo', 'svetlo', '🔦', ks ? `${ks}× LED čelovku` + (sad ? ` a ${sad}× sadu baterií` : ' s bateriemi') : `${sad}× náhradní sadu baterií`, `Potmě vzhůru budete asi ${hod(tma)}. Čelovka nechá volné ruce a nezapálí závěs.`, { svitilny: nov, baterie: d.baterie + sad });
    }
    if (v.telefon < d.cil) { const potreba = (C.setrne * dny - C.bateriePhone * C.nabito) * d.telefony / 0.65 / 3.7 * 1000 - d.powerbanka; const m = Math.max(10000, nahoru(potreba, 10000)); p('telefon', 'telefon', '🔋', `Powerbanku ${cz(m, 0)} mAh`, 'A držet ji nabitou. Druhá půlka výdrže je úsporný režim hned od začátku.', { powerbanka: d.powerbanka + m, aSetrit: true }); }
    if (v.jidlo < d.cil) {
      const chce = Math.max(0, dny - d.jidlo - Math.min(d.jidloVarit, dnyVareni(d)));
      if (d.jidloVarit > dnyVareni(d)) { const k = Math.ceil(Math.min(chce, d.jidloVarit - dnyVareni(d)) / C.kartuse); p('varic', 'jidlo', '🔥', `Kempingový vařič a ${k}× kartuši`, 'Zásoby k vaření doma máte, chybí na čem. Vařte venku nebo u otevřeného okna, nikdy v uzavřené místnosti.', { varic: d.varic + k }); if (chce - C.kartuse * k > 0.01) p('jidlo', 'jidlo', '🥫', `Trvanlivé jídlo na ${cz(Math.ceil(chce - C.kartuse * k), 0)} ${sklon(Math.ceil(chce - C.kartuse * k), 'den', 'dny', 'dní')}`, JIDLO_TEXT, { jidlo: d.jidlo + Math.ceil(chce - C.kartuse * k) }); }
      else p('jidlo', 'jidlo', '🥫', `Trvanlivé jídlo na ${cz(Math.ceil(chce), 0)} ${sklon(Math.ceil(chce), 'den', 'dny', 'dní')}`, JIDLO_TEXT, { jidlo: d.jidlo + Math.ceil(chce) });
    }
    if (!d.radio) p('radio', null, '📻', 'Rádio na baterie nebo na kliku', 'Když padne mobilní síť, je to jediný způsob, jak se doma něco dozvědět.', { radio: true });
    if (v.uzitkova < d.cil) { const l = nahoru(uzitDen(d) * dny - d.uzitkova - d.bojler, 10); if (l > 0) p('uzitkova', 'uzitkova', '🪣', `Kanystry na ${cz(Math.min(l, 60), 0)} l vody`, d.suchy ? 'Na mytí. Poslouží i při čekání na cisternu.' : 'Na mytí a splachování. Poslouží i při čekání na cisternu. Pytle, kočkolit a dezinfekce na ruce ušetří většinu téhle vody.', { uzitkova: d.uzitkova + Math.min(l, 60) }); }
    if (v.hotovost < d.cil) { const k = nahoru(hotovostDen(d) * dny - d.hotovost, 100); p('hotovost', 'hotovost', '💵', `${cz(k, 0)} Kč v drobných bankovkách`, 'Karty ani bankomaty bez proudu nejdou a z tisícovky nikdo nevrátí.', { hotovost: Math.ceil(d.hotovost + k) }); }
    if (maKamna(d) || d.varic || d.plyn) p('co', null, '🚨', 'Detektor oxidu uhelnatého na baterie', 'Při výpadku se topí a vaří nouzově a oxid uhelnatý není vidět ani cítit.', null);
    return o;
  }
  const JIDLO_TEXT = 'Konzervy, trvanlivé pečivo, sušenky, ořechy, vločky, trvanlivé mléko. Jen to, co běžně jíte, a otvírák.';
  function tmaveHodiny(d, do_ = d.cil) { let s = 0; for (let t = 0; t < do_; t += KROK) { const h = hodinaDne(d, t); if (svetlo(d, t) < 0.35 && h >= 6 && h < 22) s += KROK; } return s; }

  /* Příprava, která nic nestojí. */
  function zadarmo(d) {
    const o = [], p = (id, co, proc) => o.push({ id, co, proc });
    p('papir', 'Vytisknout plán a kartičky do peněženky', 'Čísla blízkých na papíře nepotřebují baterii.');
    p('sraz', 'Domluvit místo, kde se sejdete', 'Když nepůjdou telefony a každý bude jinde.');
    p('uzavery', 'Ukázat všem hlavní vypínač, uzávěr vody a plynu', 'Zkuste, jestli jdou zavřít. Zatuhlý kohout se nejlíp zjišťuje v klidu.');
    if (d.mrazak < 85) p('led', 'Dát do mrazáku lahve s vodou', 'Plný mrazák drží zhruba dvakrát déle než poloprázdný. Naplňte je jen do čtyř pětin, led potřebuje místo.');
    if (d.plyn) p('sirky', 'Zkusit zapálit plynový sporák sirkou', 'Některé modely bez elektřiny plyn vůbec nepustí.');
    if (d.vrata) p('vrata', 'Vyzkoušet ruční odjištění vrat', 'Najít táhlo nebo klíč se vyplatí za světla.');
    if (d.topeni === 'tuha') p('kotel', 'Zeptat se topenáře, co kotel udělá bez čerpadla', 'Správné řešení je záložní zdroj čerpadla nebo dochlazovací smyčka.');
    if (d.lekyLednice) p('letak', 'Přečíst v letáku, jak dlouho lék vydrží mimo lednici', 'A připravit termotašku. Lék nesmí ležet přímo na ledu.');
    if (d.voda !== 'studna' && d.voda !== 'rucni') p('vodarna', 'Zjistit u vodárny, odkud vám teče voda', 'Samospádem z vodojemu, nebo čerpáním? Rozdíl bývá od nuly po dva dny.');
    if (d.auto) p('nadrz', 'Netankovat až na rezervu', 'Čerpací stanice bez proudu nečerpají.');
    p('soused', 'Zeptat se jednoho souseda, co by potřeboval', 'Nejvíc těch, kdo při výpadku potřebují pomoc, si o ni neřekne.');
    return o;
  }

  /* Co dělat, když proud vypadl doopravdy. od/do = hodiny od výpadku. */
  function kroky(d) {
    const o = [], p = (id, od, doo, co, proc) => o.push({ id, od, do: doo, co, proc }), tv = casVody(d), dis = DISTRIBUTORI[d.distributor];
    p('sousedi', 0, 1, 'Podívat se, jestli svítí u sousedů', 'Když ano, zkontrolujte jistič a proudový chránič. Když nesvítí nikdo, je to výpadek.');
    if (d.pristroj) p('pristroj', 0, 1, 'Zkontrolovat zdravotní přístroj', 'Kolik zbývá baterie? Když je na něm někdo závislý, volejte 155 hned.');
    p('sporak', 0, 1, 'Vypnout sporák, troubu, žehličku a topidla', 'Až proud naskočí, nikdo u nich nemusí být. Nechte zapnuté jedno světlo, ať to poznáte.');
    p('zavrit', 0, 4, 'Neotvírat lednici a mrazák', 'Zavřená lednice drží zhruba 4 hodiny.');
    if (tv > 0 && d.rozsah === 'velky' && d.voda !== 'rucni') p('voda', 0, Math.min(tv, 12), 'Napustit vodu do nádob' + (d.vana ? ' a do vany' : ''), 'Nejdřív pitnou do čistých nádob, pak na splachování.');
    if (d.topeni === 'tuha') p('kotel', 0, 2, 'Do kotle nepřikládat', 'Čerpadlo stojí a voda v kotli by se přehřála.');
    p('hlasit', 0, 6, `Nahlásit poruchu: ${dis.nazev} ${dis.tel}`, 'Linka je zdarma a nepřetržitá. Od nahlášení běží i lhůta pro náhradu.');
    p('sms', 0, 6, 'Poslat rodině SMS a zapnout úsporný režim', 'SMS projde i tam, kde hovor ne. Vysílače vydrží jen pár hodin.');
    p('soused', 0.5, 24, 'Zaklepat na sousedy', 'Hlavně na seniory a rodiny s miminkem.');
    if (d.typ === 'byt' && d.patro >= 2) p('vytah', 0, 1, 'Zkontrolovat, jestli někdo neuvízl ve výtahu', 'Číslo servisu je na štítku v kabině.');
    p('lednice', 2, 6, 'Sníst nejdřív to z lednice', 'Pak z mrazáku a nakonec ze spíže.');
    if (d.tvenku < 12) p('mistnost', 3, 72, 'Zavřít se do jedné místnosti', 'Zavřené dveře, závěsy, deky na zem. Netopte grilem ani plynovým vařičem.');
    p('uhelnaty', 0, 168, 'Elektrocentrálu a gril jen venku', 'Daleko od oken a dveří. V Kunovicích se roku 2022 přiotrávilo 20 lidí z centrály ve sklepě.');
    p('spotrebice', 4, 168, 'Vypnout hlavní jistič a pojistit elektroniku', 'Při obnově může napětí kolísat. Jistič nahoďte, až bude proud stabilní.');
    return o.sort((a, b) => a.od - b.od);
  }
  /* roční platba za distribuci → náhrada v Kč */
  const nahrada = rocni => Math.min(C.nahradaMax, Math.max(0, rocni || 0) * C.nahradaPodil);

  /* Lednice po vypršení 4 hodin. */
  const POTRAVINY = [
    ['🥩', 'Syrové i vařené maso, ryby, uzeniny', false], ['🥛', 'Mléko, smetana, jogurt', false], ['🧀', 'Měkké a strouhané sýry', false], ['🥚', 'Vejce a jídla z nich', false],
    ['🍲', 'Zbytky, polévky, vařené těstoviny a rýže', false], ['🍼', 'Otevřená kojenecká výživa', false], ['🥗', 'Nakrájené ovoce, zelenina a saláty', false], ['🎂', 'Krémové zákusky', false],
    ['🧈', 'Máslo', true], ['🧀', 'Tvrdé sýry v kuse', true], ['🍎', 'Celé ovoce a zelenina', true], ['🍓', 'Džem, med, hořčice, kečup', true], ['🥒', 'Nakládaná zelenina a olivy', true], ['🍞', 'Chléb a pečivo', true]
  ];

  const ZDROJE = [
    ['72 hodin – příručka ministerstva vnitra (2025)', 'https://www.72h.gov.cz/public/files/2025-09/72-hodin-Jak-se-pripravit-na-krizove-situace-a-spolecne-je-zvladnout_.pdf', 'voda na pití, seznam zásob, toaleta, horká voda, teplo, evakuace'],
    ['FDA – jídlo a voda při výpadku', 'https://www.fda.gov/food/buy-store-serve-safe-food/food-and-water-safety-during-power-outages-and-floods', 'lednice 4 hodiny, mrazák 48 nebo 24 hodin'],
    ['Vyhláška č. 540/2005 Sb., § 4 a § 5', 'https://www.zakonyprolidi.cz/cs/2005-540', '18 a 12 hodin, náhrada 10 %, nejvýš 6 000 Kč, žádost do 60 dnů'],
    ['RMI – Hours of Safety in Cold Weather', 'https://rmi.org/resources/hours-of-safety-in-cold-weather/', 'jak rychle domy chladnou, hranice 16 a 18 °C'],
    ['Časové konstanty britských domů', 'https://arxiv.org/abs/2405.10450', '742 měřených domů, medián 44 hodin'],
    ['Ústecký deník – výpadek 4. července 2025', 'https://ustecky.denik.cz/zpravy_region/blackout-vypadek-proudu-elektrina-ustecky-kraj-signal.html', 'mobilní sítě fungovaly jen krátce'],
    ['ČTK – mobilní sítě při výpadku', 'https://www.itbiz.cz/mobilni-site-maji-kvuli-prerusenym-dodavkam-proudu-vypadky-na-severu-cech/', 'Vodafone: baterie vysílačů asi na šest hodin'],
    ['Hutira – dodávky vody při blackoutu', 'https://hutira.cz/cs/aktuality/dodavky-vody-pri-blackoutu/', 'vodojemy velkých měst zhruba na dva dny'],
    ['PVK – cvičení na výpadek v Praze', 'http://vseovode.cz/clanek/pvk-cvicily-rozsahly-vypadek-v-dodavkach-elektricke-energie', '43 % odběratelů výpadek nepozná, 28 % přijde o vodu během hodin, 29 % hned'],
    ['Sphere Handbook 2018, příloha 3', 'https://spherestandards.org/wp-content/uploads/Sphere-Handbook-2018-EN.pdf', 'nouzová spotřeba vody 7,5–15 l na osobu a den'],
    ['Euronews – doporučená hotovost', 'https://www.euronews.com/2025/05/21/dutch-citizens-advised-to-keep-emergency-cash-on-hand-amid-growing-cyber-threats', '70 € na dospělého, 30 € na dítě'],
    ['Slovácký deník – Kunovice 2022', 'https://slovacky.denik.cz/nehody/kunovice-novy-dvur-oxis-uhelnaty-otrava.html', 'dvacet přiotrávených z elektrocentrály ve sklepě']
  ];

  const API = { KROK, DELKA, N, C, STAV_DAT, TYPY, OBALY, STAVBY, TOPENI, VODY, DISTRIBUTORI, TEPLOTY, MESICE, VYCHOZI, MEZE, ZASOBY, POTRAVINY, ZDROJE, dobaCile, ocisti, naOdkaz, zOdkazu, slunce, hodinaDne, svetlo, venku, merna, casova, casVody, posilovana, pitiDen, uzitDen, hotovostDen, lidi, krehci, limitTepla, maKamna, topiSe, mrazakVydrz, simuluj, idx, verdikt, udalosti, chybi, zadarmo, kroky, nahrada, tmaveHodiny, doba, hod, cz, sklon };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.ZHASNE = API;
})();
