/* ============================================================
   organicke_lampy/jadro.js – Organické lampy: jádro bez DOM (běží i v node).
   Databáze zdrojů světla, parametry, předvolby, trasy organických tvarů (spirála, DNA, liána, strom, vlna,
   torusový uzel, Lissajous, plamen, kapka), rámce podél trasy (orientace drážky), průřez s drážkou / tunelem /
   žebry a tažená síť (sweep) s kopulí na konci. Stavba těles přes manifold je v stavba.js, elektrika v elektrika.js.

   Souřadnice: z nahoru, stůl z = 0, podstava z ∈ [0, Hb], tělo lampy začíná na horní ploše podstavy (z = Hb).
   Průřez v rovině (x = V, y = U), U = směr drážky (odkud svítí), T = tečna trasy, V = U × T (průřez proti směru hodinových ručiček).
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const G3D = uzel ? require('../gen3d/zaklad.js') : window.G3D;
  const fmt = (x, des = 1) => G3D.fmt(x, des);
  const kopie = G3D.kopie;

  /* ---------------- databáze ---------------- */
  /** Rozměry a parametry zdrojů světla – typické hodnoty z katalogových listů a nabídek prodejců, rozptyl je velký:
      typické, ověřit měřením a podle listu konkrétního výrobku. Stav 2. 12. 2026.
      Pásky: sirka × vyska (s LED), krok = délka dělení (střih jen na značkách), wm = W/m, napeti V, lmw = lm/W,
      rmin = nejmenší poloměr ohybu naplocho (přes LED), rminJiny = ohyb do boku (v rovině pásku – jen mírně, pásek se přitom zkroutí;
      odhad podle šířky, ověřit na kousku pásku).
      Filamenty (ohebné COB vlákno 3 V): prumer, delka kusu, proud mA, napeti V, nesvitici konce (pájecí plošky) mm.
      Neon Flex (silikon): sirka × vyska, ohyb 'bok' = v rovině svítící plochy (side bend) / 'nahoru' = naplocho (top bend);
      rmin pro hlavní směr ohybu, rminJiny pro druhý směr. Shodné hodnoty jako v neon_napisy/jadro.js (test hlídá).
      Řetězy (mikro LED na drátku): drat = průměr drátku, kulicka = rozměr LED v zalití, roztec LED, w = W na LED, napeti. */
  const DATUM_DB = '2. 12. 2026';
  const SVETLA = {
    pasek: {
      c5_5: { nazev: 'COB 5 mm, 5 V (USB)', sirka: 5, vyska: 1.6, krok: 10, wm: 7, napeti: 5, lmw: 95, rmin: 5, rminJiny: 100 },
      c8_12: { nazev: 'COB 8 mm, 12 V', sirka: 8, vyska: 1.8, krok: 25, wm: 10, napeti: 12, lmw: 100, rmin: 5, rminJiny: 160 },
      c8_24: { nazev: 'COB 8 mm, 24 V', sirka: 8, vyska: 1.8, krok: 50, wm: 10, napeti: 24, lmw: 105, rmin: 5, rminJiny: 160 },
      s8_5: { nazev: 'SMD 2835, 8 mm, 60 LED/m, 5 V', sirka: 8, vyska: 1.6, krok: 50, wm: 4.8, napeti: 5, lmw: 100, rmin: 10, rminJiny: 160 },
      s10_12: { nazev: 'SMD 5050, 10 mm, 60 LED/m, 12 V', sirka: 10, vyska: 2.4, krok: 50, wm: 14.4, napeti: 12, lmw: 70, rmin: 15, rminJiny: 250 },
      s12_24: { nazev: 'SMD 5050, 12 mm, 60 LED/m, 24 V', sirka: 12, vyska: 2.4, krok: 100, wm: 14.4, napeti: 24, lmw: 75, rmin: 15, rminJiny: 300 },
      // adresovatelné RGB (každá LED má čip, data vodič DIN → DOUT); wm = plný bílý jas (0,3 W na LED), lmw pro bílou z RGB – typické, ověřit
      ws2812_60: { nazev: 'WS2812B RGB adresovatelný, 10 mm, 60 LED/m, 5 V', sirka: 10, vyska: 3, krok: 16.7, wm: 18, napeti: 5, lmw: 40, rmin: 15, rminJiny: 250, adresovatelny: true, ledM: 60, mA: 60 },
      sk6812_60: { nazev: 'SK6812 RGBW adresovatelný, 12 mm, 60 LED/m, 5 V', sirka: 12, vyska: 3, krok: 16.7, wm: 18, napeti: 5, lmw: 60, rmin: 15, rminJiny: 300, adresovatelny: true, ledM: 60, mA: 60, rgbw: true },
      ws2815_60: { nazev: 'WS2815 RGB adresovatelný, 12 mm, 60 LED/m, 12 V', sirka: 12, vyska: 3, krok: 16.7, wm: 14.4, napeti: 12, lmw: 40, rmin: 15, rminJiny: 300, adresovatelny: true, ledM: 60, mA: 20, zalozniData: true },
      vlastni: { nazev: 'Vlastní rozměr', sirka: 8, vyska: 1.8, krok: 25, wm: 10, napeti: 12, lmw: 90, rmin: 10, rminJiny: 200 },
    },
    filament: {
      f130: { nazev: 'Ohebné vlákno 130 mm, 3 V', prumer: 2.2, delka: 130, proud: 50, napeti: 3, konce: 4, lmw: 90, rmin: 6 },
      f185: { nazev: 'Ohebné vlákno 185 mm, 3 V', prumer: 2.2, delka: 185, proud: 70, napeti: 3, konce: 4, lmw: 90, rmin: 6 },
      f300: { nazev: 'Ohebné vlákno 300 mm, 3 V', prumer: 2.4, delka: 300, proud: 100, napeti: 3, konce: 4, lmw: 90, rmin: 8 },
      f600: { nazev: 'Ohebné vlákno 600 mm, 3 V', prumer: 2.4, delka: 600, proud: 200, napeti: 3, konce: 5, lmw: 85, rmin: 8 },
      vlastni: { nazev: 'Vlastní rozměr', prumer: 2.2, delka: 300, proud: 100, napeti: 3, konce: 4, lmw: 90, rmin: 6 },
    },
    neon: {
      n0410_12: { nazev: 'Mini 4 × 10 – boční ohyb, 12 V', sirka: 4, vyska: 10, rmin: 12, rminJiny: 150, krok: 25, wm: 6, napeti: 12, ohyb: 'bok', lmw: 60 },
      n0612_12: { nazev: '6 × 12 – boční ohyb, 12 V', sirka: 6, vyska: 12, rmin: 15, rminJiny: 150, krok: 25, wm: 9, napeti: 12, ohyb: 'bok', lmw: 60 },
      n0612_24: { nazev: '6 × 12 – boční ohyb, 24 V', sirka: 6, vyska: 12, rmin: 15, rminJiny: 150, krok: 50, wm: 9, napeti: 24, ohyb: 'bok', lmw: 60 },
      n0816_24: { nazev: '8 × 16 – boční ohyb, 24 V', sirka: 8, vyska: 16, rmin: 40, rminJiny: 200, krok: 50, wm: 10, napeti: 24, ohyb: 'bok', lmw: 60 },
      n1010_24: { nazev: '10 × 10 – horní ohyb, 24 V', sirka: 10, vyska: 10, rmin: 150, rminJiny: 300, krok: 50, wm: 10, napeti: 24, ohyb: 'nahoru', lmw: 60 },
      vlastni: { nazev: 'Vlastní rozměr', sirka: 6, vyska: 12, rmin: 15, rminJiny: 150, krok: 25, wm: 9, napeti: 12, ohyb: 'bok', lmw: 60 },
    },
    retez: {
      cu5_100: { nazev: 'Měděný drátek, LED po 100 mm, USB 5 V', drat: 0.7, kulicka: 3, roztec: 100, w: 0.02, napeti: 5, lm: 1.5, delky: [1000, 2000, 3000, 5000, 10000] },
      cu5_50: { nazev: 'Měděný drátek, LED po 50 mm, USB 5 V', drat: 0.7, kulicka: 3, roztec: 50, w: 0.02, napeti: 5, lm: 1.5, delky: [1000, 2000, 3000, 5000] },
      cu3_100: { nazev: 'Stříbrný drátek, LED po 100 mm, 2 × AA (3 V)', drat: 0.5, kulicka: 2.5, roztec: 100, w: 0.012, napeti: 3, lm: 1, delky: [1000, 2000, 3000] },
      vlastni: { nazev: 'Vlastní rozměr', drat: 0.7, kulicka: 3, roztec: 100, w: 0.02, napeti: 5, lm: 1.5, delky: [1000, 2000, 3000, 5000, 10000] },
    },
  };
  const DRUHY_SVETLA = ['pasek', 'filament', 'neon', 'retez'];
  const MATERIALY = {
    PLA: { nazev: 'PLA', hustota: 1.24, tmax: 50, pozn: 'měkne od ~55 °C' },
    PETG: { nazev: 'PETG', hustota: 1.27, tmax: 65, pozn: 'měkne od ~75 °C' },
    ASA: { nazev: 'ASA', hustota: 1.07, tmax: 85, pozn: 'měkne od ~95 °C' },
    ABS: { nazev: 'ABS', hustota: 1.04, tmax: 80, pozn: 'měkne od ~95 °C' },
  };
  /** Barvy filamentu pro náhled – úmyslně bez žluté a červené (ty má legenda převisů). */
  const BARVY = {
    bila: { nazev: 'bílá', hex: '#E9E8E3' }, perlet: { nazev: 'perleťová', hex: '#D8D2C8' }, seda: { nazev: 'šedá', hex: '#8E949B' },
    antracit: { nazev: 'antracit', hex: '#3C4148' }, cerna: { nazev: 'černá', hex: '#27282B' }, modra: { nazev: 'modrá', hex: '#3F6FB2' },
    zelena: { nazev: 'šalvějová', hex: '#6F957D' }, drevo: { nazev: 'dřevo (wood-fill)', hex: '#8A6A50' }, mramor: { nazev: 'mramor', hex: '#C9C5BE' },
  };
  /** Sypná hustota plniva závaží g/cm³ (typické – ověřit zvážením). */
  const PLNIVA = {
    matice: { nazev: 'ocelové matice / podložky', hustota: 3.4 },
    kulicky: { nazev: 'ocelové kuličky', hustota: 4.6 },
    broky: { nazev: 'olověné broky', hustota: 6.5 },
    kaminky: { nazev: 'kamínky / štěrk', hustota: 1.5 },
    pisek: { nazev: 'suchý písek', hustota: 1.55 },
    // lité výplně (podstava = ztracené bednění): hustota po vytvrzení, suchá směs kg na litr, voda l na kg suché směsi, zrání – typické, ověřit
    beton: { nazev: 'beton (litý)', hustota: 2.3, lite: true, sucha: 2.05, voda: 0.13, zrani: 'manipulace po 24 h, pevnost po 7 dnech', hydratace: 'mírně hřeje' },
    malta: { nazev: 'jemná malta / potěr', hustota: 2.0, lite: true, sucha: 1.75, voda: 0.17, zrani: 'manipulace po 24 h, pevnost po 7 dnech', hydratace: 'mírně hřeje' },
    // teploKg = od jaké hmotnosti výplně hrozí v PLA změknutí stěny teplem při tuhnutí (hrubý odhad – sádra ~40 °C, pryskyřice ve velkém objemu i > 80 °C)
    sadra: { nazev: 'modelářská sádra', hustota: 1.3, lite: true, sucha: 1.15, voda: 0.62, zrani: 'ztuhne za 30–60 min, suchá po 1–2 dnech', hydratace: 'hřeje (až ~40 °C)', teploKg: 0.5 },
    pryskyrice: { nazev: 'licí pryskyřice', hustota: 1.15, lite: true, sucha: 1.15, voda: 0, zrani: 'podle výrobce, obvykle 24 h', hydratace: 'hřeje – lijte po vrstvách', teploKg: 0.15 },
    epoxid_pisek: { nazev: 'epoxid s pískem (1 : 3)', hustota: 1.9, lite: true, sucha: 1.9, voda: 0, zrani: '24 h', hydratace: 'hřeje', teploKg: 0.4 },
  };
  /** Hydrostatický tlak čerstvé výplně na stěnu podstavy a ohybové napětí stěny (h = výška sloupce mm).
      Hustota čerstvé směsi = suchá směs + voda (kg/l). Lití do otevřené podstavy / jako dno: stěna je konzola
      vetknutá u stropu, volný okraj nahoře – σ = p·h²/t²; lití přes víčko: stěna podepřená stropem i víčkem – σ ≈ p·h²/(2·t²). */
  function tlakVyplne(p, h) {
    const pl = PLNIVA[p.zavazi.plnivo];
    if (!pl || !pl.lite) return null;
    const rho = pl.sucha * (1 + pl.voda) * 1000, hm = h / 1000, t = p.podstava.stena / 1000;
    const tlak = rho * 9.81 * hm, konzola = p.zavazi.lit !== 'vicko';
    return { rho, tlak, napeti: tlak * hm * hm / ((konzola ? 1 : 2) * t * t) / 1e6, konzola };
  }
  /** Vypínače – otvor do panelu (typické – ověřit měřením). Kolébkové do boku podstavy, tlačítka do vrchu. */
  const VYPINACE = {
    zadny: { nazev: 'bez vypínače' },
    tl12: { nazev: 'tlačítko Ø 12 mm (samodržné)', d: 12, misto: 'vrch' },
    tl16: { nazev: 'tlačítko Ø 16 mm (kovové)', d: 16, misto: 'vrch' },
    kol_mini: { nazev: 'kolébkový mini (KCD11)', w: 13, h: 8.5, misto: 'bok', panel: 2.5 },
    kol: { nazev: 'kolébkový (KCD1)', w: 19.2, h: 13, misto: 'bok', panel: 3 },
    vlastni_vrch: { nazev: 'vlastní – kulatý do vrchu', d: 12, misto: 'vrch' },
    vlastni_bok: { nazev: 'vlastní – obdélník do boku', w: 13, h: 8.5, misto: 'bok', panel: 3 },
  };
  const STMIVACE = {
    zadny: { nazev: 'bez stmívače' },
    pot: { nazev: 'potenciometr Ø 16 (hřídel M7)', d: 7.4, kolik: 3.2, kolikOd: 7.8 },
    modul: { nazev: 'modul PWM / ovladač (kapsa)' },
    // moduly do kapsy pod stropem – rozměry typické (12/2026), ověřit měřením
    esp32: { nazev: 'ESP32-C3 s WLED (Wi-Fi, adresovatelné LED)', modul: true, w: 26, d: 21, h: 8 },
    dotyk: { nazev: 'dotykový spínač TTP223 (ploška pod stropem)', modul: true, w: 15, d: 11, h: 4, dotyk: true },
    stepdown: { nazev: 'step-down měnič (např. 12 → 5 V)', modul: true, w: 22, d: 17, h: 6 },
  };
  const NAZVY = {
    zdroj: { pasek: 'LED pásek', filament: 'LED filament', neon: 'Neon Flex', retez: 'Světelný řetěz' },
    tvar: { spirala: 'Spirála', dna: 'DNA', liana: 'Úponek', strom: 'Strom', vlna: 'Vlna', uzel: 'Uzel', lissajous: 'Lissajous', plamen: 'Plamen', kapka: 'Kapka', vlastni: 'Vlastní trasa' },
    prurez: { kruh: 'kruh', elipsa: 'elipsa', hranaty: 'zaoblený čtverec', kapka: 'kapka', list: 'list (špičatý ovál)', zebrovany: 'žebrovaný', duty: 'dutý s difuzorem' },
    prurez2: { '': 'stejný po celé délce', kruh: 'kruh', elipsa: 'elipsa', hranaty: 'zaoblený čtverec', kapka: 'kapka', list: 'list (špičatý ovál)', zebrovany: 'žebrovaný' },
    orientace: { ven: 'ven od osy', dovnitr: 'dovnitř k ose', nahoru: 'nahoru', normala: 'podle ohybu (pásek naplocho)', bok: 'do boku (binormála, Neon Flex)' },
    podstava: { kruh: 'kruh', elipsa: 'elipsa', oblazek: 'oblázek', koreny: 'laloky (kořenové)', korenovy: 'kořeny stromu (díl navíc)', kamen: 'plát kamene', polstar: 'mech / polštář', parez: 'pařez s letokruhy', list: 'list se žilkami', lastura: 'lastura', hexagon: 'šestiúhelník se zkosením', terasy: 'terasy / vrstevnice', oblazky: 'shluk oblázků' },
    deleni: { auto: 'automaticky', cely: 'vcelku (nastojato)', rovina: 'půlky v rovině tvaru', useky: 'úseky podél trasy' },
    stabilizace: { auto: 'automaticky podle štíhlosti', zadna: 'žádná', podlozka: 'jen společná podložka', provazani: 'provázané jazyky (vzpěry z jazyka na jazyk)', svazek: 'svazek (podložka + stožáry s rameny)', zebro: 'opěrné žebro' },
    spoj: { kolik: 'tištěné kolíky', filament: 'díry pro kolíky z filamentu 1,75', lepidlo: 'jen lepidlo' },
    upevneni: { srouby: 'šrouby do sloupků', zaklap: 'zaklapnutí' },
    nozicky: { kapsy: 'kapsy pro samolepicí nožky', diry: 'díry pro nasouvací nožky', zadne: 'bez nožiček' },
    oznaceni: { razene: 'ražené (0,4 mm)', vystouple: 'vystouplé u hrdel (čep ražený)', vypnute: 'bez označení' },
    vetraniRozlozeni: { plocha: 'horní plocha + víčko', bok: 'bok – dole přívod, nahoře odvod', vlastni: 'vlastní (přívod a odvod zvlášť)' },
    vetraniTvar: { sterbiny: 'svislé štěrbiny', kapky: 'kosočtverce (kapky)', mrizka: 'šestiúhelníková mřížka', listy: 'listy (organické)' },
    vetraniPrivod: { viko: 'víčkem (podstava na nožičkách)', bok: 'spodkem boku', zadny: 'bez přívodu' },
    vetraniOdvod: { vrch: 'horní plochou kolem pat', bok: 'horní částí boku' },
    napajeni: { usb: 'modul USB-C ve stěně', zarez: 'zářez na kabel', zadne: 'bez přívodu ve stěně' },
    zarezTah: { zadne: 'bez odlehčení tahu', zub: 'zúžení – kabel se zacvakne', sloupek: 'sloupek na obtočení kabelu' },
    pruchod: { drat: 'drát – kulatý otvor', pasek: 'zdroj světla v jednom kuse – štěrbina, volně dutinou' },
    tvarOtvoru: { kruh: 'kruh', obd: 'obdélník', obdz: 'obdélník se zaoblením', d: 'D-profil', oval: 'ovál' },
    mistoOtvoru: { bok: 'bok podstavy', vrch: 'horní plocha' },
    lit: { otevrena: 'do otevřené podstavy, víčko potom', vicko: 'plnicím otvorem ve víčku', dno: 'bez víčka – výplň je dno' },
    vedeni: { jedna: 'jedna drážka (nahoru)', tamzpet: 'tam a zpět – obě strany, otočka na špičce' },
    barvaSvetla: { k2200: '2200 K – svíčka', k2700: '2700 K – teplá', k3000: '3000 K – teple bílá', k4000: '4000 K – neutrální', k6500: '6500 K – studená', rgb: 'vlastní barva' },
  };
  const TEPLOTY = { k2200: 2200, k2700: 2700, k3000: 3000, k4000: 4000, k6500: 6500 };

  /** Orientace drážky, ve které se zdroj ohýbá svým snadným směrem: pásek a Neon Flex s horním ohybem naplocho (normála),
      Neon Flex s bočním ohybem a ostatní do boku (binormála). */
  const nejlepsiOrientace = z => (z.druh === 'pasek' || (z.druh === 'neon' && z.ohyb !== 'bok') ? 'normala' : 'bok');

  /* ---------------- parametry ---------------- */
  const VYCHOZI = {
    verze: 1, nazev: 'Spirála',
    zdroj: {
      druh: 'pasek', typ: 'c5_5',
      sirka: 5, vyska: 1.6, krok: 10, wm: 7, napeti: 5, lmw: 95, rmin: 5, rminJiny: 100,
      prumer: 2.2, delka: 300, proud: 100, konce: 4,
      ohyb: 'bok', drat: 0.7, kulicka: 3, roztec: 100, w: 0.02, lm: 1.5,
      vule: 0.3, zapusteni: 0.3, zamek: true, presah: 0.35, tunel: false, pruzor: 1.2, rezerva: 0, uchytky: 45,
      vedeni: 'jedna', hlava: 0,
      // zdroj v jednom kuse: rezerva na prohnutí v dutině (% napjaté trasy), na každý průchod u paty (mm) a na každý konec u napájení (pájení, mm)
      rezervaDutina: 8, rezervaPruchod: 6, rezervaKonce: 15, vyskaSterbiny: 0,
      barva: 'k2700', rgb: '#ffb46b', jas: 100,
    },
    tvar: { druh: 'spirala', vyska: 235, sirka: 58, otacky: 1.25, vetve: 3, patra: 2, rozevreni: 0.75, variace: 0.15, seed: 7, p: 2, q: 3, zkrouceni: 0,
      // vlastní trasa: body [x, y, h] – x, y v násobcích poloviny šířky, h 0…1 výšky; první bod u podstavy
      body: [[0, 0, 0], [0.35, 0, 0.3], [-0.25, 0.3, 0.6], [0.2, -0.2, 0.85], [0, 0, 1]] },
    prurez: { tvar: 'kruh', tvar2: '', prumer: 16, zuzeni: 0.7, plochost: 1.8, orientace: 'normala', natoceni: 0 },
    podstava: { tvar: 'kruh', prumer: 115, pomer: 0.8, vyska: 30, hrana: 7, laloku: 5, stena: 2.4, strop: 3, zakotveni: 9, seed: 1, rytina: true, korPocet: 6, korVetveni: 2, korRozpeti: 250, korTloustka: 18, korZvlneni: 0.5, korPonor: true },
    zavazi: { pouzit: true, plnivo: 'matice', podil: 0.6, lit: 'otevrena', ozuby: true },
    elektro: {
      // napájení: modul USB-C ve stěně / zářez na kabel od spodní hrany / nic (usb = odvozené napajeni === 'usb', kvůli starým projektům)
      napajeni: 'usb', zarezD: 3.5, zarezV: 0, zarezTah: 'zub', zarezHrana: true,
      usb: true, uhel: 0, usbW: 12.5, usbH: 7, pcbW: 12, pcbD: 14, pcbT: 1.6,
      vypinac: 'tl12', vypD: 12, vypW: 13, vypH: 8.5,
      stmivac: 'zadny', modW: 25, modD: 20, modH: 10,
      kabelD: 4, kabel: 0.3, prurez: 0.5, zdroj: 'auto',
      pruchod: 'drat', otvory: [],
    },
    viko: { upevneni: 'srouby', sroubu: 3, pilot: 2.5, dira: 3.2, tloustka: 2.4, nozicky: 'kapsy', nozickyD: 10, nozicku: 4, vule: 0.3 },
    tisk: {
      material: 'PETG', barva: 'bila', vrstva: 0.2, uhel: 45, deleni: 'auto', maxUhelDilu: 40, maxDilu: 12,
      spoj: 'kolik', kolikD: 4, vuleSpoje: 0.2, podlozkaX: 256, podlozkaY: 256, podlozkaZ: 256,
      vypln: 15, kusu: 1, krokKalibrace: 0.1, cenaKg: 450, prutok: 10,
      // stabilizace tisku štíhlých jazyků (vysoký díl na malé patě se při tisku rozkmitá): podlozka = jen společná deska pod patami
      // se šikmými vzpěrami, svazek / zebro = navíc stožáry s nohami a rameny k jazykům; žádná výztuha není vodorovná (minSklon);
      // auto = podle štíhlosti (výška / nejmenší rozměr čepu). mustek = Ø výztuh, maxMost = nejdelší výztuha (názvy klíčů z první verze)
      stabilizace: 'auto', rozestupMustku: 45, krcek: 1, krcekDole: 1.6, mustek: 3, maxMost: 70, minSklon: 50, podlozkaTl: 0.6, podlozkaPresah: 6, pojizdna: true,
      // náběh paty: jazyk se nad čepem rozšiřuje pod 45° (místo vodorovného osazení, které se nastojato tisklo do vzduchu), hrdlo má stejné zahloubení
      nabehPaty: true,
    },
    difuzor: { pouzit: false, tloustka: 0.8, vule: 0.15, propustnost: 0.8 },
    // větrání podstavy (komín): přívod dole (víčko / spodek boku), odvod nahoře (horní plocha kolem pat / horní část boku)
    // rozlozeni: plocha = odvod horní plochou + přívod víčkem, bok = obě řady v boku (dole přívod, nahoře odvod), vlastni = odvod/přívod zvlášť
    vetrani: { pouzit: false, rozlozeni: 'plocha', presazeni: true, tvar: 'sterbiny', privod: 'viko', odvod: 'vrch', pocet: 10, sirka: 2.4, vyska: 10, od: 0, do: 360, mustek: 2, lamely: true, sitka: false, mezera: 4 },
    // čísla pat (jazyků) a hrdel: ražená do čepu a do stropu vedle hrdla (vidět zespodu při skládání), volitelně i nahoře
    oznaceni: { styl: 'razene', nahore: false },
    // kalibrační sada: které vzorky tisknout a které číslo z každé řady nejlépe sedí (0 = nevyzkoušeno)
    kalibrace: { vzorky: { drazka: true, presah: true, ohyb: true, pata: true, otocka: true, kolik: true, difuzor: true, zarez: true, otvory: true }, nejlepsi: {} },
    ceny: {},
    // úpravy jednotlivých jazyků (hlavních tras) v pořadí: výška ×, natočení kolem paty °, zkroucení drážky navíc (ot.), svítí
    jazyky: [],
    diry: 'kapka',
  };
  const MEZE = {
    'zdroj.sirka': [1, 30], 'zdroj.vyska': [0.5, 25], 'zdroj.krok': [1, 500], 'zdroj.wm': [0.1, 60], 'zdroj.napeti': [1.5, 48], 'zdroj.lmw': [5, 250],
    'zdroj.rmin': [1, 500], 'zdroj.rminJiny': [1, 2000], 'zdroj.prumer': [0.8, 8], 'zdroj.delka': [20, 2000], 'zdroj.proud': [1, 2000], 'zdroj.konce': [0, 20],
    'zdroj.drat': [0.2, 3], 'zdroj.kulicka': [0.5, 8], 'zdroj.roztec': [10, 500], 'zdroj.w': [0.001, 1], 'zdroj.lm': [0.05, 50],
    'zdroj.vule': [-0.3, 2], 'zdroj.zapusteni': [-3, 5], 'zdroj.presah': [0.1, 1.5], 'zdroj.pruzor': [0.4, 6], 'zdroj.rezerva': [0, 6], 'zdroj.uchytky': [15, 200], 'zdroj.jas': [5, 100], 'zdroj.hlava': [0, 40], 'zdroj.rezervaDutina': [0, 50], 'zdroj.vyskaSterbiny': [0, 20], 'zdroj.rezervaPruchod': [0, 40], 'zdroj.rezervaKonce': [0, 60],
    'tvar.vyska': [80, 600], 'tvar.sirka': [20, 400], 'tvar.otacky': [0.1, 6], 'tvar.vetve': [1, 8, 1], 'tvar.patra': [1, 3, 1], 'tvar.rozevreni': [0.2, 2],
    'tvar.variace': [0, 1], 'tvar.seed': [1, 99999, 1], 'tvar.p': [2, 7, 1], 'tvar.q': [1, 9, 1], 'tvar.zkrouceni': [-6, 6],
    'prurez.prumer': [4, 50], 'prurez.zuzeni': [0.3, 1.5], 'prurez.plochost': [1, 4], 'prurez.natoceni': [-180, 180],
    'podstava.prumer': [40, 400], 'podstava.pomer': [0.4, 1], 'podstava.vyska': [12, 120], 'podstava.hrana': [0, 40], 'podstava.laloku': [3, 9, 1],
    'podstava.seed': [1, 99999, 1], 'podstava.korPocet': [3, 12, 1], 'podstava.korVetveni': [0, 3, 1], 'podstava.korRozpeti': [80, 500], 'podstava.korTloustka': [4, 40], 'podstava.korZvlneni': [0, 1],
    'podstava.stena': [1.2, 8], 'podstava.strop': [1.6, 10], 'podstava.zakotveni': [4, 30],
    'zavazi.podil': [0.3, 0.9],
    'vetrani.pocet': [2, 40, 1], 'vetrani.sirka': [1.2, 12], 'vetrani.vyska': [2, 40], 'vetrani.od': [-360, 360], 'vetrani.do': [-360, 720], 'vetrani.mustek': [0.8, 10], 'vetrani.mezera': [2, 20],
    'elektro.uhel': [-180, 180], 'elektro.usbW': [5, 30], 'elektro.usbH': [2, 15], 'elektro.pcbW': [5, 40], 'elektro.pcbD': [5, 40], 'elektro.pcbT': [0.6, 3],
    'elektro.vypD': [4, 30], 'elektro.vypW': [4, 40], 'elektro.vypH': [3, 30], 'elektro.modW': [5, 80], 'elektro.modD': [5, 80], 'elektro.modH': [3, 40],
    'elektro.kabelD': [1.5, 8], 'elektro.zarezD': [1.5, 12], 'elektro.zarezV': [0, 60], 'elektro.kabel': [0, 10], 'elektro.prurez': [0.05, 2.5],
    'viko.sroubu': [2, 8, 1], 'viko.pilot': [1.5, 5], 'viko.dira': [1.5, 6], 'viko.tloustka': [1.2, 6], 'viko.nozickyD': [4, 25], 'viko.nozicku': [3, 8, 1], 'viko.vule': [0, 1],
    'tisk.vrstva': [0.05, 0.4], 'tisk.uhel': [30, 70], 'tisk.maxUhelDilu': [20, 60], 'tisk.maxDilu': [2, 40, 1], 'tisk.kolikD': [1.5, 10], 'tisk.vuleSpoje': [-0.2, 1],
    'tisk.podlozkaX': [80, 1000], 'tisk.podlozkaY': [80, 1000], 'tisk.podlozkaZ': [60, 1000], 'tisk.vypln': [5, 100], 'tisk.kusu': [1, 10, 1], 'tisk.krokKalibrace': [0.02, 0.5], 'tisk.cenaKg': [0, 10000], 'difuzor.tloustka': [0.4, 2], 'difuzor.vule': [-0.2, 0.6], 'difuzor.propustnost': [0.3, 1], 'tisk.prutok': [1, 60],
    'tisk.rozestupMustku': [15, 120], 'tisk.krcek': [0.6, 2], 'tisk.krcekDole': [0.8, 3], 'tisk.mustek': [1.6, 5], 'tisk.maxMost': [20, 110], 'tisk.minSklon': [45, 70], 'tisk.podlozkaTl': [0.3, 1.2], 'tisk.podlozkaPresah': [2, 20],
  };
  const VYCTY = {
    'zdroj.druh': DRUHY_SVETLA, 'zdroj.typ': [...new Set(DRUHY_SVETLA.flatMap(d => Object.keys(SVETLA[d])))],
    'zdroj.ohyb': ['bok', 'nahoru'], 'zdroj.barva': Object.keys(NAZVY.barvaSvetla), 'zdroj.vedeni': Object.keys(NAZVY.vedeni),
    'tvar.druh': Object.keys(NAZVY.tvar), 'prurez.tvar': Object.keys(NAZVY.prurez), 'prurez.tvar2': Object.keys(NAZVY.prurez2), 'prurez.orientace': Object.keys(NAZVY.orientace),
    'podstava.tvar': Object.keys(NAZVY.podstava), 'zavazi.plnivo': Object.keys(PLNIVA), 'zavazi.lit': Object.keys(NAZVY.lit),
    'elektro.vypinac': Object.keys(VYPINACE), 'elektro.stmivac': Object.keys(STMIVACE), 'elektro.pruchod': ['drat', 'pasek'], diry: ['kapka', 'kruh'], 'elektro.zdroj': ['auto', 'usb5', 'usbpd9', 'usbpd12', 'adapter5', 'adapter12', 'adapter24'],
    'elektro.napajeni': Object.keys(NAZVY.napajeni), 'vetrani.tvar': Object.keys(NAZVY.vetraniTvar), 'oznaceni.styl': Object.keys(NAZVY.oznaceni), 'vetrani.rozlozeni': Object.keys(NAZVY.vetraniRozlozeni), 'vetrani.privod': Object.keys(NAZVY.vetraniPrivod), 'vetrani.odvod': Object.keys(NAZVY.vetraniOdvod), 'elektro.zarezTah': Object.keys(NAZVY.zarezTah),
    'viko.upevneni': Object.keys(NAZVY.upevneni), 'viko.nozicky': Object.keys(NAZVY.nozicky),
    'tisk.material': Object.keys(MATERIALY), 'tisk.barva': Object.keys(BARVY), 'tisk.deleni': Object.keys(NAZVY.deleni), 'tisk.stabilizace': Object.keys(NAZVY.stabilizace), 'tisk.spoj': Object.keys(NAZVY.spoj),
  };

  /** Předvolby: jen odchylky od výchozího projektu (přes G3D.slij). */
  const zdrojZ = (druh, typ, navic) => Object.assign({ druh, typ }, SVETLA[druh][typ], navic || {});
  const PREDVOLBY = [
    { id: 'plamen', skupina: 'Lampy', nazev: 'Plamen ze čtyř jazyků', popis: 'jazyky se stáčejí k vrcholu, COB 5 mm / 5 V', p: {
      nazev: 'Plamen', zdroj: { barva: 'k2200' },
      tvar: { druh: 'plamen', vyska: 230, sirka: 84, otacky: 0.35, vetve: 4, variace: 0.3, seed: 5 },
      prurez: { prumer: 14, zuzeni: 0.6, orientace: 'ven' }, podstava: { tvar: 'oblazek', prumer: 132, pomer: 0.9 } } },
    { id: 'spirala', skupina: 'Lampy', nazev: 'Spirála s LED páskem', popis: 'COB 5 mm / 5 V z USB-C, 1¼ otáčky, tisk vcelku bez podpor', p: {} },
    { id: 'dna', skupina: 'Lampy', nazev: 'DNA s filamenty', popis: 'dvojitá šroubovice, 4 vlákna 130 mm, šikmé příčky', p: {
      nazev: 'DNA', zdroj: zdrojZ('filament', 'f130', { vule: 0.3, zapusteni: 0.2 }),
      tvar: { druh: 'dna', vyska: 235, sirka: 60, otacky: 1, vetve: 4, rozevreni: 1, variace: 0.05 },
      prurez: { prumer: 11, zuzeni: 0.8, orientace: 'ven' }, podstava: { prumer: 125, tvar: 'oblazek', pomer: 0.85 } } },
    { id: 'strom', skupina: 'Lampy', nazev: 'Strom se světelným řetězem', popis: 'kmen a 3 větve ve dvou patrech, úchytky drátku po 45 mm', p: {
      nazev: 'Strom', zdroj: zdrojZ('retez', 'cu5_50', { uchytky: 45 }),
      tvar: { druh: 'strom', vyska: 235, sirka: 190, vetve: 3, patra: 2, variace: 0.35, seed: 11 },
      prurez: { prumer: 22, zuzeni: 0.75, tvar: 'kruh', orientace: 'ven' }, podstava: { tvar: 'koreny', prumer: 150, vyska: 26, laloku: 5, hrana: 6 } } },
    { id: 'uzel', skupina: 'Lampy', nazev: 'Torusový uzel s Neon Flex', popis: 'trojlístek (2, 3) na dvou nožkách, neon 4 × 10 v drážce do boku, tisk s podporami', p: {
      nazev: 'Uzel', zdroj: zdrojZ('neon', 'n0410_12', { vule: 0.4, zapusteni: 0.2, zamek: true, barva: 'rgb', rgb: '#4fd3ff' }),
      tvar: { druh: 'uzel', vyska: 240, sirka: 210, p: 2, q: 3, variace: 0 },
      prurez: { prumer: 20, zuzeni: 1, orientace: 'bok' }, podstava: { prumer: 170, vyska: 32 },
      tisk: { deleni: 'auto', maxDilu: 12 } } },
    { id: 'vlna', skupina: 'Lampy', nazev: 'Vlnitá stuha s filamenty', popis: 'dvě stuhy s plochým průřezem, vlákna v drážce do boku se zkroucením', p: {
      nazev: 'Vlna', zdroj: zdrojZ('filament', 'f185', { zapusteni: 0.2 }),
      tvar: { druh: 'vlna', vyska: 235, sirka: 50, otacky: 2, vetve: 2, variace: 0.1, zkrouceni: 0.5 },
      prurez: { prumer: 9, zuzeni: 0.8, tvar: 'elipsa', plochost: 1.9, orientace: 'bok' }, podstava: { tvar: 'elipsa', prumer: 130, pomer: 0.75 } } },
    { id: 'lissajous', skupina: 'Lampy', nazev: 'Lissajousova smyčka', popis: 'prostorová křivka 3 : 2, COB 5 mm napájený z obou pat, tisk s podporami', p: {
      nazev: 'Lissajous', zdroj: { barva: 'k4000' },
      tvar: { druh: 'lissajous', vyska: 235, sirka: 170, p: 3, q: 2, variace: 0 },
      prurez: { prumer: 12, zuzeni: 1, orientace: 'normala' }, podstava: { prumer: 165, vyska: 32 }, tisk: { maxDilu: 12 } } },
    { id: 'liana', skupina: 'Lampy', nazev: 'Úponek s LED páskem', popis: 'zvlněný stonek s COB páskem, 3 stočené úponky', p: {
      nazev: 'Úponek', zdroj: { barva: 'k2700' },
      tvar: { druh: 'liana', vyska: 235, sirka: 90, vetve: 3, variace: 0.6, seed: 3 },
      prurez: { prumer: 15, zuzeni: 0.65, orientace: 'normala' }, podstava: { tvar: 'koreny', prumer: 115, laloku: 4 } } },
    { id: 'plamen_tz', skupina: 'Tam a zpět', nazev: 'Plamen tam a zpět', popis: 'COB pásek po obou stranách tří jazyků, otočka přes hlavu špičky', p: {
      nazev: 'Plamen tam a zpět', zdroj: { barva: 'k2200', vedeni: 'tamzpet' },
      tvar: { druh: 'plamen', vyska: 230, sirka: 96, otacky: 0.3, vetve: 3, variace: 0.25, seed: 5 },
      prurez: { prumer: 15, zuzeni: 0.8, orientace: 'ven' }, podstava: { tvar: 'oblazek', prumer: 140, pomer: 0.9 } } },
    { id: 'spirala_tz', skupina: 'Tam a zpět', nazev: 'Spirála tam a zpět', popis: 'COB pásek nahoru jednou stranou, přes špičku a druhou stranou dolů', p: {
      nazev: 'Spirála tam a zpět', zdroj: { barva: 'k3000', vedeni: 'tamzpet' }, tvar: { vyska: 225, sirka: 52 },
      prurez: { prumer: 17, zuzeni: 0.8, orientace: 'normala' }, podstava: { prumer: 120 } } },
    { id: 'kapka', skupina: 'Lampy', nazev: 'Kapka – svítí dovnitř', popis: 'dvě vnořené smyčky, COB 5 mm dovnitř, půlky naplocho', p: {
      nazev: 'Kapka', zdroj: { barva: 'k3000' },
      tvar: { druh: 'kapka', vyska: 220, sirka: 130, vetve: 2, rozevreni: 0.75, variace: 0 },
      prurez: { prumer: 14, zuzeni: 0.85, orientace: 'dovnitr' }, podstava: { tvar: 'elipsa', prumer: 160, pomer: 0.7 } } },
    { id: 'vlastni', skupina: 'Lampy', nazev: 'Vlastní trasa', popis: 'trasa z editoru bodů (zepředu a z boku) nebo z SVG', p: {
      nazev: 'Vlastní trasa', zdroj: { barva: 'k2700' },
      tvar: { druh: 'vlastni', vyska: 230, sirka: 110, vetve: 1, variace: 0 },
      prurez: { prumer: 16, zuzeni: 0.7, orientace: 'normala' }, podstava: { tvar: 'oblazek', prumer: 130, pomer: 0.9 } } },
    { id: 'listy_difuzor', skupina: 'Podstavy', nazev: 'Listy s difuzorem', popis: 'pět listů různé výšky a náklonu, průřez list → kruh, krytka drážky z průsvitného PETG', p: {
      nazev: 'Listy', zdroj: { barva: 'k3000' },
      tvar: { druh: 'plamen', vyska: 220, sirka: 110, otacky: 0.25, vetve: 5, variace: 0.3, seed: 9 },
      prurez: { tvar: 'list', tvar2: 'kruh', prumer: 15, plochost: 1.5, zuzeni: 0.75, orientace: 'normala' },
      podstava: { tvar: 'polstar', prumer: 150, pomer: 0.85, vyska: 32, hrana: 10 },
      difuzor: { pouzit: true },
      jazyky: [{ vyska: 1 }, { vyska: 0.92, natoceni: 12 }, { vyska: 1.06 }, { vyska: 0.9, natoceni: -12 }, { vyska: 0.96 }] } },
    { id: 'koreny_beton', skupina: 'Podstavy', nazev: 'Strom s kořeny a betonem', popis: 'kořeny po stole (díl navíc), betonová výplň litá do otevřené podstavy, světelný řetěz', p: {
      nazev: 'Strom s kořeny', zdroj: zdrojZ('retez', 'cu5_50', { uchytky: 45 }),
      tvar: { druh: 'strom', vyska: 235, sirka: 180, vetve: 3, patra: 2, variace: 0.35, seed: 11 },
      prurez: { prumer: 22, zuzeni: 0.75, tvar: 'kruh', orientace: 'ven' },
      podstava: { tvar: 'korenovy', prumer: 115, vyska: 30, hrana: 6, seed: 4, korPocet: 6, korRozpeti: 240 },
      zavazi: { plnivo: 'beton', lit: 'otevrena' } } },
    { id: 'rgb_wled', skupina: 'Podstavy', nazev: 'RGB kapka s WLED', popis: 'adresovatelný WS2812B svítí dovnitř smyček, ESP32 s WLED v kapse, šestiúhelník se zkosením', p: {
      nazev: 'RGB kapka', zdroj: zdrojZ('pasek', 'ws2812_60', { barva: 'rgb', rgb: '#7a5cff', jas: 30 }),
      tvar: { druh: 'kapka', vyska: 220, sirka: 140, vetve: 2, rozevreni: 0.75, variace: 0 },
      prurez: { prumer: 18, zuzeni: 0.85, orientace: 'dovnitr' },
      podstava: { tvar: 'hexagon', prumer: 165, vyska: 32, hrana: 6 },
      elektro: { stmivac: 'esp32', vypinac: 'zadny', prurez: 0.5 }, tisk: { material: 'PETG' } } },
    { id: 'parez_uponek', skupina: 'Podstavy', nazev: 'Úponek na pařezu', popis: 'stonek s COB páskem na pařezu s letokruhy, dotykový spínač ve stropě', p: {
      nazev: 'Úponek na pařezu', zdroj: { barva: 'k2700' },
      tvar: { druh: 'liana', vyska: 235, sirka: 90, vetve: 3, variace: 0.6, seed: 3 },
      prurez: { prumer: 15, zuzeni: 0.65, orientace: 'normala' },
      podstava: { tvar: 'parez', prumer: 125, vyska: 32, seed: 2 },
      elektro: { stmivac: 'dotyk', vypinac: 'zadny' } } },
    { id: 'kamen_malta', skupina: 'Podstavy', nazev: 'Kapka na kameni', popis: 'plát kamene s puklinou, malta litá jako dno (bez víčka nad komorou)', p: {
      nazev: 'Kapka na kameni', zdroj: { barva: 'k3000' },
      tvar: { druh: 'kapka', vyska: 220, sirka: 130, vetve: 2, rozevreni: 0.75, variace: 0 },
      prurez: { prumer: 14, zuzeni: 0.85, orientace: 'dovnitr' },
      podstava: { tvar: 'kamen', prumer: 170, pomer: 0.75, vyska: 30, hrana: 5, seed: 3 },
      zavazi: { plnivo: 'malta', lit: 'dno' } } },
  ];

  /** Skutečný odvod a přívod větrání podle rozložení. */
  const vetraniEf = v => (v.rozlozeni === 'plocha' ? { odvod: 'vrch', privod: 'viko' } : v.rozlozeni === 'bok' ? { odvod: 'bok', privod: 'bok' } : { odvod: v.odvod, privod: v.privod });
  /** Zářez na napájecí kabel: šířka = průměr kabelu + vůle, výška od spodní hrany (0 = automaticky: přes víčko + kabel). */
  function zarezRozmery(p) {
    const e = p.elektro, w = e.zarezD + 0.6, h = e.zarezV > 0 ? e.zarezV : p.viko.tloustka + e.zarezD + 2;
    return { w, h, d: e.zarezD, uzky: e.zarezTah === 'zub' ? Math.max(1, e.zarezD * 0.8) : null };
  }
  /** Hloubka hrdla paty pod horní plochou podstavy: zakotvení čepu, ale aspoň strop + 1,5 mm (silný strop by jinak dal
      hrdlo záporné výšky a podstava by se rozpadla na nic – revize 2). */
  const hloubkaHrdla = p => Math.max(p.podstava.zakotveni, p.podstava.strop + 1.5);
  /* ---------------- kalibrace ---------------- */
  const RADY_KALIBRACE = ['vule', 'presah', 'kolik', 'difuzor', 'zarez'];
  /** Řady kalibračních vzorků s čísly (stejná čísla jsou ražená na vzorcích, v UI i na výkresu): č. i → hodnota pole.
      Prostřední číslo = dnešní hodnota; po „Použít“ se řada přepočítá kolem nové hodnoty. */
  function radyKalibrace(p) {
    const kr = p.tisk.krokKalibrace, dr = drazka(p), vz = p.kalibrace.vzorky, out = [];
    const rada = (id, nazev, pole, vzorek, hodnoty, jedn = 'mm') => out.push({ id, nazev, pole, vzorek, hodnoty: hodnoty.map(x => Math.round(x * 1000) / 1000), jedn });
    if (vz.drazka) rada('vule', 'Vůle drážky', 'zdroj.vule', 'Lišta vůle', [-2, -1, 0, 1, 2].map(i => mezi(p.zdroj.vule + i * kr, MEZE['zdroj.vule'][0], MEZE['zdroj.vule'][1])));
    if (vz.presah && dr.zamek) rada('presah', 'Přesah okrajů (zacvaknutí)', 'zdroj.presah', 'Lišta přesahu (písmeno P)', [-2, -1, 0, 1, 2].map(i => mezi(p.zdroj.presah + i * 0.05, MEZE['zdroj.presah'][0], MEZE['zdroj.presah'][1])));
    if (vz.kolik && p.tisk.spoj !== 'lepidlo') rada('kolik', 'Vůle kolíku a čepu', 'tisk.vuleSpoje', 'Destička s dírami pro kolík', [-2, -1, 0, 1, 2].map(i => mezi(p.tisk.vuleSpoje + i * kr, MEZE['tisk.vuleSpoje'][0], MEZE['tisk.vuleSpoje'][1])));
    if (vz.difuzor && dr.difuzor && dr.typ === 'U') rada('difuzor', 'Vůle difuzoru', 'difuzor.vule', 'Krytky difuzoru (zářezy 1–3)', [-1, 0, 1].map(i => mezi(p.difuzor.vule + i * kr, MEZE['difuzor.vule'][0], MEZE['difuzor.vule'][1])));
    if (vz.zarez && p.elektro.napajeni === 'zarez') rada('zarez', 'Průměr kabelu (zářez)', 'elektro.zarezD', 'Destička se zářezy (zářezy 1–3)', [-1, 0, 1].map(i => mezi(p.elektro.zarezD + i * 0.3, MEZE['elektro.zarezD'][0], MEZE['elektro.zarezD'][1])));
    return out;
  }
  /** Návod ke vzorkům: co zkusit, jak poznat správný stav, co podle výsledku změnit (stejný text v záložce Kalibrace a v PDF). */
  function navodKalibrace(p) {
    const z = p.zdroj, nz = NAZVY.zdroj[z.druh], dr = drazka(p), vz = p.kalibrace.vzorky, out = [];
    const nzm = /^[A-Z]{2}/.test(nz) || z.druh === 'neon' ? nz : nz[0].toLowerCase() + nz.slice(1);   // uprostřed věty: „světelný řetěz“, ale „LED pásek“, „Neon Flex“
    const pol = (id, nazev, zkuste, spravne, upravy, coto = '') => out.push({ id, nazev, zkuste, spravne, upravy, coto });
    if (vz.drazka) pol('vule', 'Lišta vůle drážky (čísla 1–5)', `${nz} vtlačte palcem do každého profilu a profil otočte drážkou dolů.`,
      dr.zamek ? 'Zdroj jde vtlačit bez poškození LED a drží sám, i dnem vzhůru, bez lepidla.' : 'Zdroj jde zasunout bez síly a v drážce se neviklá.',
      ['Nejde vtlačit nebo drhne po stranách → číslo vyšší (větší vůle), nebo Vůle drážky + krok kalibrace.', 'Vypadává nebo se viklá → číslo nižší, nebo Vůle drážky − krok.', 'Leží moc hluboko nebo vyčnívá nad okraj → Zapuštění (hloubka) ± 0,1 mm.'],
      `Vůle drážky = o kolik je drážka na každé straně širší než ${nzm} (u dna, pod okraji). Pět profilů na liště se liší jen touto šířkou: č. 1 nejužší, č. 5 nejširší, č. 3 = dnešní nastavení. Hodnoty u čísel jsou v řadě výše. Vůli vyberte jako první – přesah se ladí až potom.`);
    if (vz.presah && dr.zamek) pol('presah', 'Lišta přesahu okrajů (písmeno P, čísla 1–5)', `${nz} vtlačte do každého profilu, otočte dnem vzhůru a lehce poklepejte.`, 'Zacvakne s cvaknutím, LED se nepoškodí, dnem vzhůru nevypadne.',
      ['Nejde vtlačit nebo se poškodí LED → vzorek s menším číslem přesahu, nebo Přesah okrajů − 0,05 mm.', 'Vypadává → větší číslo, nebo Přesah okrajů + 0,05 mm.'],
      `Přesah okrajů = o kolik horní okraje drážky přečnívají přes ${nzm} na každé straně – otvor drážky je o dvojnásobek přesahu užší než zdroj, a proto ${nzm} po vtlačení za okraji zacvakne a drží bez lepidla. Pět profilů s písmenem P má stejnou šířku drážky (vybranou vůli) a liší se jen přesahem po 0,05 mm: P1 nejmenší (vtlačí se snadno, drží slabě), P5 největší (drží pevně, ale jde ztuha a může tlačit na LED), P3 = dnešní nastavení. Hodnoty u čísel jsou v řadě výše. Vybírejte až po vůli drážky – lištu P tiskněte znovu, když vůli změníte.`);
    if (vz.ohyb && z.druh !== 'retez') pol('ohyb', 'Oblouk drážky', `${nz} vtlačte do oblouku (ohyb na nejmenší poloměr zdroje) a nechte 10 minut ležet.`, 'Na ohybu nevyskakuje, nekroutí se a LED nepraskají.',
      ['Na ohybu vyskakuje → větší přesah okrajů (lišta P), nebo zdroj přilepte kapkou lepidla.', `Pásek se kroutí nebo praská → tvar má ohyb ostřejší, než ${nz} snese: zjemněte tvar (větší šířka / výška) nebo zvolte ohebnější zdroj.`]);
    if (vz.pata) pol('pata', p.elektro.pruchod === 'pasek' ? 'Pata a hrdlo se štěrbinou' : 'Pata a hrdlo', p.elektro.pruchod === 'pasek' ? `Čep paty zasuňte do hrdla, pak ${nzm} protáhněte drážkou dolů štěrbinou a pod hrdlem ohněte naplocho.` : 'Čep paty zasuňte do hrdla.',
      p.elektro.pruchod === 'pasek' ? 'Čep jde zasunout rukou a neviklá se; zdroj projde štěrbinou bez kroucení a bez síly.' : 'Čep jde zasunout rukou a neviklá se.',
      ['Čep nejde zasunout → větší Vůle spoje (číslo z destičky kolíku), čep se viklá → menší.', ...(p.elektro.pruchod === 'pasek' ? ['Zdroj ve štěrbině drhne → Vůle drážky + 0,05 (štěrbina se rozšíří s ní).', 'Zdroj se pod hrdlem neohne → vyšší podstava nebo menší Zakotvení paty.'] : [])]);
    if (vz.otocka && z.vedeni === 'tamzpet') pol('otocka', 'Hlava otočky (tam a zpět)', `${nz} veďte jednou drážkou nahoru, přes hlavu a druhou drážkou zpět.`, 'Na hlavě drží, neláme se a nekroutí.',
      ['Praská nebo se na hlavě láme → větší Hlava otočky (R) nebo menší zúžení jazyka.', 'Na hlavě vyskakuje → větší přesah okrajů.']);
    if (vz.kolik && p.tisk.spoj !== 'lepidlo') pol('kolik', 'Destička s dírami pro kolík (čísla 1–5)', p.tisk.spoj === 'filament' ? 'Do děr zasuňte kousek filamentu 1,75.' : 'Do děr zasuňte zkušební kolík.', 'Kolík jde zasunout rukou a drží bez vůle.',
      ['Nejde zasunout → vyšší číslo (Vůle spoje +), volný → nižší číslo.']);
    if (vz.difuzor && dr.difuzor && dr.typ === 'U') pol('difuzor', 'Krytky difuzoru (zářezy 1–3)', 'Krytky vtlačte do profilu lišty vůle s číslem, které jste zvolili.', 'Krytka zaklapne pod okraj a nevypadne, zdroj pod ní netlačí.',
      ['Nejde zaklapnout → krytka s více zářezy (větší vůle difuzoru), vypadává → s méně zářezy.']);
    if (vz.zarez && p.elektro.napajeni === 'zarez') pol('zarez', 'Destička se zářezy na kabel (zářezy 1–3)', 'Kabel zatlačte do každého zářezu zespodu.', `Kabel jde zatlačit rukou a drží${p.elektro.zarezTah === 'zub' ? ' – zúžení ho zacvakne' : ''}.`,
      ['Nejde zatlačit → zářez s více zářezy na hraně (větší průměr kabelu), volný → s méně.']);
    if (vz.otvory && p.elektro.otvory.length) pol('otvory', 'Destičky vlastních otvorů', 'Do otvoru zasuňte tlačítko / konektor a utáhněte matici.', 'Prvek jde zasunout a matice dosedne.',
      ['Nejde zasunout → zvětšete rozměr otvoru o 0,2 mm; matice nedosedne → hlubší osazení nebo tenčí stěna u otvoru.']);
    return out;
  }
  /** Uložená kalibrace (webapp_organicke_lampy_kalibrace) do projektu: vůle a přesah podle druhu zdroje, vůle spoje a difuzoru. */
  function pouzijKalibraci(p, ul) {
    if (!ul || typeof ul !== 'object') return p;
    const zd = ul.zdroje && ul.zdroje[p.zdroj.druh];
    if (zd) { if (Number.isFinite(zd.vule)) p.zdroj.vule = zd.vule; if (Number.isFinite(zd.presah)) p.zdroj.presah = zd.presah; }
    if (Number.isFinite(ul.vuleSpoje)) p.tisk.vuleSpoje = ul.vuleSpoje;
    if (Number.isFinite(ul.difuzorVule)) p.difuzor.vule = ul.difuzorVule;
    return normalizuj(p).p;
  }
  /** Vlastní otvor na ovládání (tlačítko, potenciometr, konektor…): výchozí hodnoty, meze a výčty položky seznamu elektro.otvory. */
  const OTVOR = { tvar: 'kruh', misto: 'bok', sirka: 12, vyska: 12, zaobleni: 2, uhel: 180, z: 0, vzdalenost: 0, stena: 0, maticeD: 0, maticeT: 0 };
  const MEZE_OTVORU = { sirka: [2, 60], vyska: [2, 60], zaobleni: [0, 30], uhel: [-180, 360], z: [0, 120], vzdalenost: [0, 200], stena: [0, 8], maticeD: [0, 40], maticeT: [0, 6] };
  const MAX_OTVORU = 8;
  const JAZYK = { vyska: 1, natoceni: 0, zkrouceni: 0, svetlo: true };
  const MEZE_JAZYKU = { vyska: [0.5, 1.5], natoceni: [-90, 90], zkrouceni: [-3, 3] };
  /** Úpravy jednotlivých jazyků: nejvýš 12 položek, čísla v mezích; položka bez změny = výchozí. */
  function normJazyky(sez) {
    if (!Array.isArray(sez)) return [];
    return sez.slice(0, 12).map(o => {
      const q = Object.assign({}, JAZYK);
      if (o && typeof o === 'object') {
        for (const [k, m] of Object.entries(MEZE_JAZYKU)) { const x = Number(o[k]); if (Number.isFinite(x)) q[k] = mezi(x, m[0], m[1]); }
        if (o.svetlo === false) q.svetlo = false;
      }
      return q;
    });
  }
  /** Body vlastní trasy: 3–24 bodů [x, y, h], x, y ∈ ⟨−1,5; 1,5⟩, h ∈ ⟨0; 1,2⟩; první bod [0, 0, 0] (pata uprostřed podstavy). */
  function normBody(sez, hlaseni) {
    const ok = Array.isArray(sez) ? sez.filter(b => Array.isArray(b) && b.length >= 3 && b.slice(0, 3).every(x => Number.isFinite(Number(x)))).slice(0, 24) : [];
    if (ok.length < 3) { if (Array.isArray(sez) && sez.length) hlaseni.push('tvar.body: málo platných bodů → výchozí trasa'); return kopie(VYCHOZI.tvar.body); }
    const B = ok.map(b => [mezi(Number(b[0]), -1.5, 1.5), mezi(Number(b[1]), -1.5, 1.5), mezi(Number(b[2]), 0, 1.2)].map(x => Math.round(x * 1000) / 1000));
    B[0] = [0, 0, 0];
    return B;
  }
  /** Hladká křivka bodů (centripetální Catmull–Rom), na začátku svisle nahoru (pata). */
  function krivkaBodu(B) {
    const P = [[B[0][0], B[0][1], B[0][2] - 0.25 * Math.max(1e-3, B[1][2] - B[0][2] || 0.1)]].concat(B, [add(B[B.length - 1], sub(B[B.length - 1], B[B.length - 2]))]);
    const out = [];
    for (let i = 1; i < P.length - 2; i++) {
      const p0 = P[i - 1], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2];
      const t01 = Math.pow(len(sub(p1, p0)) || 1e-6, 0.5), t12 = Math.pow(len(sub(p2, p1)) || 1e-6, 0.5), t23 = Math.pow(len(sub(p3, p2)) || 1e-6, 0.5);
      const m1 = mul(add(sub(p2, p1), mul(sub(mul(sub(p1, p0), 1 / t01), mul(sub(p2, p0), 1 / (t01 + t12))), t12)), 1);
      const m2 = mul(add(sub(p2, p1), mul(sub(mul(sub(p3, p2), 1 / t23), mul(sub(p3, p1), 1 / (t12 + t23))), t12)), 1);
      const n = 40;
      for (let j = (i === 1 ? 0 : 1); j <= n; j++) {
        const u = j / n, u2 = u * u, u3 = u2 * u;
        const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
        out.push(add(add(mul(p1, h00), mul(m1, h10)), add(mul(p2, h01), mul(m2, h11))));
      }
    }
    return out;
  }
  function normOtvory(sez, hlaseni) {
    if (!Array.isArray(sez)) return [];
    return sez.slice(0, MAX_OTVORU).filter(o => o && typeof o === 'object').map((o, i) => {
      const q = Object.assign({}, OTVOR);
      if (NAZVY.tvarOtvoru[o.tvar]) q.tvar = o.tvar; else if (o.tvar !== undefined) hlaseni.push(`elektro.otvory.${i}.tvar: neznámý tvar → kruh`);
      if (NAZVY.mistoOtvoru[o.misto]) q.misto = o.misto;
      for (const [k, m] of Object.entries(MEZE_OTVORU)) {
        if (o[k] === undefined) continue;
        const x = G3D.ctiCislo(o[k]);
        if (!Number.isFinite(x)) { hlaseni.push(`elektro.otvory.${i}.${k}: neplatné číslo`); continue; }
        q[k] = Math.min(m[1], Math.max(m[0], x));
      }
      return q;
    });
  }

  /* ---------------- normalizace ---------------- */
  function normalizuj(vstup) {
    const r = G3D.normalizuj(vstup, { VYCHOZI, MEZE, VYCTY, fmt });
    const p = r.p, z = p.zdroj;
    if (!SVETLA[z.druh][z.typ]) {   // typ z jiného druhu → první typ druhu
      const t = Object.keys(SVETLA[z.druh])[0];
      if (vstup && vstup.zdroj && vstup.zdroj.typ !== undefined) r.hlaseni.push(`zdroj.typ: „${z.typ}“ nepatří k druhu ${NAZVY.zdroj[z.druh]} → ${t}`);
      Object.assign(z, SVETLA[z.druh][t], { typ: t });
    }
    if (!/^#[0-9a-fA-F]{6}$/.test(z.rgb)) { r.hlaseni.push('zdroj.rgb: neplatná barva → ' + VYCHOZI.zdroj.rgb); z.rgb = VYCHOZI.zdroj.rgb; }
    if (p.tvar.q === p.tvar.p) p.tvar.q = p.tvar.p + 1;
    p.elektro.otvory = normOtvory(p.elektro.otvory, r.hlaseni);
    // napájení: starý projekt (bez „napajeni“) podle zaškrtnutého USB-C; usb je vždy odvozené
    const e0 = vstup && vstup.elektro;
    if (!(e0 && NAZVY.napajeni[e0.napajeni])) p.elektro.napajeni = e0 && e0.usb === false ? 'zadne' : 'usb';
    p.elektro.usb = p.elektro.napajeni === 'usb';
    p.tvar.body = normBody(p.tvar.body, r.hlaseni);
    p.jazyky = normJazyky(vstup && vstup.jazyky);
    // větrání z doby před volbou rozložení: přívod a odvod zůstanou, jak byly zadané (vlastní)
    if (vstup && vstup.vetrani && typeof vstup.vetrani === 'object' && !NAZVY.vetraniRozlozeni[vstup.vetrani.rozlozeni]) p.vetrani.rozlozeni = 'vlastni';
    // kalibrace: vzorky = booleany podle výchozích, nejlepší čísla jen u známých řad (celé 1–5)
    { const k0 = vstup && vstup.kalibrace && typeof vstup.kalibrace === 'object' ? vstup.kalibrace : {}, vz = {};
      for (const [kl, v] of Object.entries(VYCHOZI.kalibrace.vzorky)) vz[kl] = k0.vzorky && typeof k0.vzorky[kl] === 'boolean' ? k0.vzorky[kl] : v;
      const nej = {};
      for (const kl of RADY_KALIBRACE) { const x = k0.nejlepsi && Number(k0.nejlepsi[kl]); if (Number.isInteger(x) && x >= 1 && x <= 5) nej[kl] = x; }
      p.kalibrace = { vzorky: vz, nejlepsi: nej }; }
    // ceny nakupovaných položek zadané uživatelem (název položky → Kč za kus / balení)
    const c0 = vstup && vstup.ceny && typeof vstup.ceny === 'object' && !Array.isArray(vstup.ceny) ? vstup.ceny : {};
    p.ceny = {};
    for (const [k, v] of Object.entries(c0).slice(0, 80)) { const x = Number(v); if (String(k).length <= 120 && Number.isFinite(x) && x >= 0 && x <= 1e6) p.ceny[String(k)] = x; }
    return r;
  }
  /** Přepne zdroj na typ z databáze (rozměry převezme, vůle a zapuštění zůstanou). */
  function nastavTyp(p, druh, typ) {
    const db = SVETLA[druh];
    if (!db[typ]) typ = Object.keys(db)[0];
    Object.assign(p.zdroj, kopie(db[typ]), { druh, typ });
    delete p.zdroj.nazev; delete p.zdroj.delky;
    return p;
  }
  function predvolba(id) {
    const pv = PREDVOLBY.find(x => x.id === id) || PREDVOLBY[0];
    const q = G3D.slij(kopie(VYCHOZI), pv.p);
    delete q.zdroj.nazev; delete q.zdroj.delky;
    return normalizuj(q).p;
  }
  const ulozProjekt = p => G3D.projektJson('organicke_lampy', p, 1);
  const nactiProjekt = text => G3D.nactiProjektJson(text, 'organicke_lampy', normalizuj, 'Organické lampy');
  function popis(p) {
    return `${NAZVY.tvar[p.tvar.druh]} · ${NAZVY.zdroj[p.zdroj.druh]} · výška ${fmt(p.tvar.vyska + p.podstava.vyska, 0)} mm`;
  }
  /** Seznam typů pro výběr (bez „vlastní“ na konci zůstává pořadí databáze). */
  const typyDruhu = druh => Object.entries(SVETLA[druh]).map(([k, v]) => [k, v.nazev]);

  /* ---------------- vektory ---------------- */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const kolmo = (d, t) => sub(d, mul(t, dot(d, t)));
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const mezi = (x, a, b) => Math.min(b, Math.max(a, x));
  const deg = Math.PI / 180;
  /** Otočení vektoru v kolem jednotkové osy k o úhel a (Rodrigues). */
  function otoc(v, k, a) {
    const c = Math.cos(a), s = Math.sin(a), kv = cross(k, v), kd = dot(k, v) * (1 - c);
    return [v[0] * c + kv[0] * s + k[0] * kd, v[1] * c + kv[1] * s + k[1] * kd, v[2] * c + kv[2] * s + k[2] * kd];
  }

  /* ---------------- náhoda se semínkem a hladký šum ---------------- */
  function rng(seed) {
    let a = (seed * 2654435761) >>> 0 || 1;
    return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  /** Hladký 1D šum (Catmull–Rom přes náhodné hodnoty v celých číslech), hodnoty zhruba −1…1, spojitá derivace. */
  function sum(seed, n = 24) {
    const r = rng(seed), v = Array.from({ length: n + 4 }, () => r() * 2 - 1);
    return x => {
      const xx = mezi(x, 0, n), i = Math.min(n - 1, Math.floor(xx)), f = xx - i;
      const p0 = v[i], p1 = v[i + 1], p2 = v[i + 2], p3 = v[i + 3];
      return 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f);
    };
  }

  /* ---------------- trasy ---------------- */
  /** Hustě navzorkovaná křivka f(t), t ∈ [0, 1] → body. */
  const krivka = (f, n = 1600) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  /** Převzorkuje lomenou čáru na stejné kroky délky ds (konce zachová). */
  function prevzorkuj(B, ds) {
    const s = [0];
    for (let i = 1; i < B.length; i++) s.push(s[i - 1] + len(sub(B[i], B[i - 1])));
    const L = s[s.length - 1], n = Math.max(4, Math.ceil(L / ds)), P = [], S = [];
    let j = 0;
    for (let k = 0; k <= n; k++) {
      const t = L * k / n;
      while (j < B.length - 2 && s[j + 1] < t) j++;
      const f = s[j + 1] > s[j] ? (t - s[j]) / (s[j + 1] - s[j]) : 0;
      P.push(lerp3(B[j], B[j + 1], mezi(f, 0, 1))); S.push(t);
    }
    return { P, S, L };
  }
  /** Kubický Hermite mezi body a, b s tečnami ta, tb. */
  const hermite = (a, ta, b, tb, n = 80) => Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, t2 = t * t, t3 = t2 * t;
    const h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
    return [0, 1, 2].map(k => h00 * a[k] + h10 * ta[k] + h01 * b[k] + h11 * tb[k]);
  });

  /** Odvozené rozměry drážky a průřezu (bez trasy). */
  /** Difuzor (krytka drážky z průsvitného PETG) – zapnutý, nebo vynucený dutým průřezem. */
  const maDifuzor = p => !!(p.difuzor && (p.difuzor.pouzit || p.prurez.tvar === 'duty')) && p.zdroj.druh !== 'retez' && !(p.zdroj.druh === 'filament' && p.zdroj.tunel);
  function drazka(p) {
    const z = p.zdroj, d = z.druh, r0 = p.prurez.prumer / 2, r1 = r0 * p.prurez.zuzeni;
    const o = { druh: d, r0, r1, cr: 0.35 };
    if (d === 'retez') {
      o.typ = 'zebra';
      o.sterbina = Math.max(0.3, z.drat + z.vule * 0.5);        // štěrbina mezi žebry (drátek se zatlačí)
      o.zebro = 1.2; o.hMin = 0.6; o.hUchytky = Math.max(1.6, z.drat + 1.2); o.delkaUchytky = 7;
      o.svetloY = 0.3 + z.drat / 2;                             // osa drátku nad povrchem (vůči okraji žeber dole)
      o.sirkaNa = o.sterbina + 2 * o.zebro;                      // celková šířka žeber
      o.hloubka = 0; o.rezerva = 0;
      return o;
    }
    const sir = d === 'filament' ? z.prumer : z.sirka, vys = d === 'filament' ? z.prumer : z.vyska;
    o.sirkaZdroje = sir; o.vyskaZdroje = vys;
    if (d === 'filament' && z.tunel) {
      o.typ = 'tunel';
      o.rt = sir / 2 + z.vule;
      o.pruzor = Math.min(z.pruzor, 2 * o.rt - 0.4);
      o.zap = Math.max(0.6, z.zapusteni);                        // tloušťka „víčka“ nad tunelem k povrchu
      o.hloubka = o.zap + 2 * o.rt; o.rezerva = 0;
      o.sirka = 2 * o.rt;
      return o;
    }
    o.typ = 'U';
    o.sirka = sir + 2 * z.vule;
    o.lipT = 0.6; o.lipE = z.zamek ? Math.min(z.presah, o.sirka / 2 - 0.5) : 0;
    o.zamek = z.zamek && o.lipE > 0.05;
    o.zap = o.zamek ? Math.max(z.zapusteni, o.lipT + o.lipE) : z.zapusteni;
    o.rezerva = z.rezerva;
    // difuzor (krytka drážky): nad zdrojem místo na desku a nožky se zobáčky pod zámkem – světlo leží hlouběji
    if (maDifuzor(p)) { o.difuzor = true; o.zap = Math.max(o.zap, o.zamek ? o.lipT + o.lipE + 0.85 : 0, p.difuzor.tloustka + (o.zamek ? 1.15 : 1.75)); }
    o.hloubka = vys + z.vule + o.zap + o.rezerva;                // od okraje (horní hrana stěny drážky) ke dnu
    o.otvor = o.sirka - 2 * o.lipE;
    return o;
  }

  /* ---------- průřez ---------- */
  /** Bod obrysu průřezu pro úhel a (rx napříč, ry ve směru drážky). */
  function obrysBod(tvar, rx, ry, a) {
    if (tvar && typeof tvar === 'object') {   // plynulý přechod dvou tvarů po délce: {a, b, w}
      const A = obrysBod(tvar.a, rx, ry, a), B = obrysBod(tvar.b, rx, ry, a);
      return [A[0] + (B[0] - A[0]) * tvar.w, A[1] + (B[1] - A[1]) * tvar.w];
    }
    const c = Math.cos(a), s = Math.sin(a);
    if (tvar === 'list') return [rx * c, ry * s * Math.abs(s) ** 0.85];   // dva oblouky, špičky napříč
    if (tvar === 'zebrovany') { const m = 1 + 0.075 * Math.cos(12 * a) * (1 - smooth(0.25, 0.8, s)); return [rx * c * m, ry * s * m]; }   // žebra, kolem drážky hladce
    if (tvar === 'hranaty') { const e = 0.55; return [rx * Math.sign(c) * Math.abs(c) ** e, ry * Math.sign(s) * Math.abs(s) ** e]; }
    if (tvar === 'kapka') { const ss = Math.max(0, -s); return [rx * c * (1 - 0.3 * ss * ss), ry * s * (1 + 0.6 * ss)]; }
    return [rx * c, ry * s];
  }
  /** Úhel na horní půlce obrysu, kde x = w (bisekce, x klesá od a = 0 k a = π/2). */
  function uhelOkraje(tvar, rx, ry, w) {
    let a = 0, b = Math.PI / 2;
    for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (obrysBod(tvar, rx, ry, m)[0] > w) a = m; else b = m; }
    return (a + b) / 2;
  }
  /** Rozměry obrysu pro poloměr r (ve směru drážky). */
  const sirkaTvaru = (tv, pl) => (tv === 'elipsa' || tv === 'kapka' || tv === 'list' ? pl : 1) * (tv === 'kapka' ? 0.85 : 1);
  const osyPrurezu = (p, r) => { const tv = p.prurez.tvar, f = tv && typeof tv === 'object' ? sirkaTvaru(tv.a, p.prurez.plochost) * (1 - tv.w) + sirkaTvaru(tv.b, p.prurez.plochost) * tv.w : sirkaTvaru(tv, p.prurez.plochost); return { rx: f * r, ry: r }; };
  /** Projekt s průřezem pro délku s cesty: při plynulé změně tvaru (prurez.tvar2) směs obou tvarů (náběh 15–85 % délky). */
  function prurezVDelce(p, c, s) {
    const t2 = p.prurez.tvar2, t1 = p.prurez.tvar === 'duty' ? 'kruh' : p.prurez.tvar;
    if (!t2 || t2 === t1 || !c || !(c.L > 0)) return p;
    const w = smooth(0.15, 0.85, s / c.L);
    return Object.assign({}, p, { prurez: Object.assign({}, p.prurez, { tvar: w <= 0 ? t1 : w >= 1 ? t2 : { a: t1, b: t2, w } }) });
  }
  /** Počet bodů obrysu (stálý podél celé cesty – síť se sešívá po stejných indexech). */
  const bodyObrysu = r => Math.round(mezi(2 * Math.PI * r / 1.3, 24, 52));

  /** Polygon průřezu [[x, y]…] proti směru hodinových ručiček, drážka nahoře (+y).
      g = hloubka drážky 0…1 (náběh na konci), h = výška žeber řetězu, bez drážky (dr = null) celý obrys. */
  function prurez(p, dr, r, nObr, g = 1, h = 0) {
    const { rx, ry } = osyPrurezu(p, r), tv = p.prurez.tvar, B = [];
    if (!dr) {
      for (let i = 0; i < nObr; i++) B.push(obrysBod(tv, rx, ry, -Math.PI / 2 + 2 * Math.PI * i / nObr));
      return B;
    }
    const w0 = dr.typ === 'zebra' ? dr.sirkaNa / 2 : dr.typ === 'tunel' ? dr.pruzor / 2 + dr.cr : dr.otvor / 2 + dr.cr;
    const aR = uhelOkraje(tv, rx, ry, Math.min(w0, rx * 0.92)), aL = Math.PI - aR;
    for (let i = 0; i <= nObr; i++) B.push(obrysBod(tv, rx, ry, aL + (aR + 2 * Math.PI - aL) * i / nObr));
    const yR = B[B.length - 1][1];
    const yNa = x => obrysBod(tv, rx, ry, uhelOkraje(tv, rx, ry, Math.min(x, rx * 0.95)))[1];
    if (dr.typ === 'zebra') {
      const s2 = dr.sterbina / 2, ht = yR + Math.max(0.3, h), ys = yNa(s2) - 0.2;
      B.push([w0, ht], [s2, ht], [s2, ys], [-s2, ys], [-s2, ht], [-w0, ht]);
      return B;
    }
    const yTop = yR - dr.cr;
    if (dr.typ === 'tunel') {
      const ws = dr.pruzor / 2, rt = dr.rt, yc = yTop - dr.zap - rt;
      const b0 = Math.atan2(Math.sqrt(Math.max(0, rt * rt - ws * ws)), ws), nc = 14;
      B.push([ws, yTop]);
      for (let i = 0; i <= nc; i++) { const a = b0 - (Math.PI + 2 * b0) * i / nc; B.push([rt * Math.cos(a), yc + rt * Math.sin(a)]); }
      B.push([-ws, yTop]);
      return B;
    }
    const k = Math.max(0.06, g), D = dr.hloubka * k, wo = dr.otvor / 2, e = dr.lipE * k, cb = Math.min(0.3, D / 5);
    const wi = wo + e, yb = yTop - D;
    let y1, y2;
    if (dr.zamek) { y1 = yTop - dr.lipT * k; y2 = y1 - e; } else { y1 = yTop - D / 3; y2 = yTop - 2 * D / 3; }
    B.push([wo, yTop], [wo, y1], [wi, y2], [wi, yb + cb], [wi - cb, yb], [-wi + cb, yb], [-wi, yb + cb], [-wi, y2], [-wo, y1], [-wo, yTop]);
    return B;
  }
  /** Průřez se dvěma drážkami na protilehlých stranách (+y a −y) – vedení „tam a zpět“. Souměrný podle osy x:
      horní půlka H vede od (rx, 0) přes drážku nahoře k (−rx, 0), dolní je její zrcadlo. pul = true vrátí jen H (pro otočku). */
  function prurezObe(p, dr, r, nObr, g = 1, h = 0, pul = false) {
    const bezKapky = t => (t && typeof t === 'object' ? { a: bezKapky(t.a), b: bezKapky(t.b), w: t.w } : t === 'kapka' ? 'kruh' : t);
    const { rx, ry } = osyPrurezu(p, r), tv = bezKapky(p.prurez.tvar);
    const q = tv === p.prurez.tvar ? p : Object.assign({}, p, { prurez: Object.assign({}, p.prurez, { tvar: tv }) });
    const B = prurez(q, dr, r, nObr, g, h), nV = B.length - (nObr + 1);
    const w0 = dr.typ === 'zebra' ? dr.sirkaNa / 2 : dr.typ === 'tunel' ? dr.pruzor / 2 + dr.cr : dr.otvor / 2 + dr.cr;
    const aR = uhelOkraje(tv, rx, ry, Math.min(w0, rx * 0.92)), aL = Math.PI - aR, n1 = Math.max(3, Math.round(nObr / 4));
    const H = [];
    for (let i = 0; i < n1; i++) H.push(obrysBod(tv, rx, ry, aR * i / n1));
    H.push(B[nObr], ...B.slice(nObr + 1, nObr + 1 + nV), B[0]);
    for (let i = 1; i <= n1; i++) H.push(obrysBod(tv, rx, ry, aL + (Math.PI - aL) * i / n1));
    H[0] = [H[0][0], 0]; H[H.length - 1] = [H[H.length - 1][0], 0];
    if (pul) return H;
    return H.concat(H.slice(1, -1).reverse().map(b => [b[0], -b[1]]));
  }
  /** Rozbor průřezu: nejtenčí stěna kolem drážky, poloha dna a světla (pro kontroly a náhled světla). */
  function rozborPrurezu(p, dr, r, obe) {
    if (obe && dr) {   // dvě drážky: dno = materiál mezi dny obou drážek
      const q = p.prurez.tvar === 'kapka' ? Object.assign({}, p, { prurez: Object.assign({}, p.prurez, { tvar: 'kruh' }) }) : p;
      const a = rozborPrurezu(q, dr, r);
      return Object.assign({}, a, { dno: 2 * a.yb, ok: a.ok && a.yb > 0.3 });
    }
    const { rx, ry } = osyPrurezu(p, r), tv = p.prurez.tvar;
    if (!dr) return { stena: r, dno: 0, yb: ry, ySvetla: ry, ok: true };
    const B = prurez(p, dr, r, 64, 1, 0), nO = 65;
    const yR = B[nO - 1][1];
    if (dr.typ === 'zebra') return { stena: r, dno: ry + yR, yb: yR, ySvetla: yR + dr.svetloY, yOkraj: yR, ok: dr.sirkaNa < 1.8 * rx };
    const vnitrni = B.slice(nO);
    const yb = Math.min(...vnitrni.map(q => q[1]));
    let stena = Infinity;
    const vyn = dr.typ === 'U' && dr.zamek ? 3 : 1;   // horní body okraje a zámek (tenký přesah je úmyslný) se nepočítají
    for (const q of vnitrni.slice(vyn, -vyn)) {
      // vzdálenost vnitřního bodu drážky k obrysu (vzorkováno; horní body okraje se nepočítají – tam je sražení)
      for (let i = 0; i < 240; i++) { const o = obrysBod(tv, rx, ry, 2 * Math.PI * i / 240); stena = Math.min(stena, Math.hypot(o[0] - q[0], o[1] - q[1])); }
    }
    const dno = yb + (tv === 'kapka' ? ry * 1.6 : ry);
    const ySvetla = dr.typ === 'tunel' ? yR - dr.cr - dr.zap - dr.rt : yb + dr.rezerva + dr.vyskaZdroje / 2 + 0.1;
    return { stena, dno, yb, ySvetla, yOkraj: yR - dr.cr, ok: yb > -ry * 0.85 && stena > 0.4 };
  }

  /* ---------- rámce podél trasy ---------- */
  /** Tečny, paralelně přenášený rámec (double reflection) a orientace drážky U. */
  function ramce(c, p, osa, volby = {}) {
    const P = c.P, n = P.length, T = [];
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
      T.push(norm(sub(b, a)));
    }
    if (c.nohaZ) T[0] = [0, 0, 1];
    if (c.nohaK) T[n - 1] = [0, 0, -1];
    // paralelní přenos (rotation minimizing frame)
    let R0 = c.U0 ? kolmo(c.U0, T[0]) : kolmo([1, 0, 0], T[0]);
    if (len(R0) < 1e-3) R0 = kolmo([0, 1, 0], T[0]);
    const R = [norm(R0)];
    for (let i = 0; i < n - 1; i++) {
      const v1 = sub(P[i + 1], P[i]), c1 = dot(v1, v1) || 1e-12;
      const rL = sub(R[i], mul(v1, 2 * dot(v1, R[i]) / c1)), tL = sub(T[i], mul(v1, 2 * dot(v1, T[i]) / c1));
      const v2 = sub(T[i + 1], tL), c2 = dot(v2, v2) || 1e-12;
      R.push(norm(sub(rL, mul(v2, 2 * dot(v2, rL) / c2))));
    }
    const S = R.map((r, i) => cross(T[i], r));
    // požadovaný směr drážky a jeho váha
    const or = volby.orientace || p.prurez.orientace, ds = c.L / (n - 1);
    const uhly = new Float64Array(n), vahy = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let D, w;
      if (or === 'nahoru') { D = kolmo([0, 0, 1], T[i]); w = smooth(0.12, 0.45, len(D)); }
      else if (or === 'bok' || or === 'normala') {
        // binormála (ohyb jen do boku drážky) nebo hlavní normála (ohyb jen naplocho – LED pásek); znaménko volí spojitost
        const a = T[Math.max(0, i - 2)], b = T[Math.min(n - 1, i + 2)], dT = mul(sub(b, a), 1 / (ds * (Math.min(n - 1, i + 2) - Math.max(0, i - 2)) || 1));
        const kap = len(dT); D = kap > 1e-9 ? (or === 'bok' ? cross(T[i], norm(dT)) : mul(norm(dT), -1)) : [0, 0, 0]; w = smooth(0.0015, 0.008, kap);
      } else {
        const q = sub(P[i], osa.C), ax = sub(q, mul(osa.A, dot(q, osa.A)));
        D = kolmo(or === 'dovnitr' ? mul(ax, -1) : ax, T[i]);
        w = smooth(0.15 * c.r0, 1.2 * c.r0, len(D));
      }
      const l = len(D) || 1;
      uhly[i] = Math.atan2(dot(D, S[i]) / l, dot(D, R[i]) / l); vahy[i] = w;
    }
    // začátek navazuje na rodiče (U0) – silná váha v prvních ~25 mm
    if (c.U0) {
      const a0 = Math.atan2(dot(c.U0, S[0]), dot(c.U0, R[0]));
      for (let i = 0; i < n; i++) { const d = i * ds; if (d > 30) break; const k = 1 - smooth(10, 30, d); uhly[i] = k > 0.5 ? a0 : uhly[i]; vahy[i] = Math.max(vahy[i], k * 3); }
    }
    // vážené vyhlazení úhlů (u „bok“ přes dvojnásobné úhly – znaménko binormály je libovolné)
    const osova = or === 'bok' || or === 'normala';
    const dvoj = osova ? 2 : 1, okno = Math.max(3, Math.round((osova ? 8 : 16) / ds)), sigma = okno / 2, rychlost = (osova ? 6 : 2.5) * deg;
    // výchozí směr: Udef, jinak u os ohybu „ven od osy tvaru“ (znaménko binormály / normály)
    let Uv = c.Udef;
    if (!Uv && osova) { const q = sub(P[Math.min(n - 1, 5)], osa.C), ax = sub(q, mul(osa.A, dot(q, osa.A))); if (len(ax) > 1e-6) Uv = ax; }
    const vychozi = Uv ? Math.atan2(dot(Uv, S[0]), dot(Uv, R[0])) : 0;
    const fin = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let sx = 0, sy = 0;
      for (let j = Math.max(0, i - 3 * okno); j <= Math.min(n - 1, i + 3 * okno); j++) {
        const g = vahy[j] * Math.exp(-((j - i) ** 2) / (2 * sigma * sigma));
        sx += g * Math.cos(dvoj * uhly[j]); sy += g * Math.sin(dvoj * uhly[j]);
      }
      const pred = i ? fin[i - 1] : vychozi, wz = 0.02;
      sx += wz * Math.cos(dvoj * pred); sy += wz * Math.sin(dvoj * pred);
      let a = Math.atan2(sy, sx) / dvoj;
      if (dvoj === 2) { if (Math.cos(a - pred) < 0) a += Math.PI; }   // osa ohybu: znaménko podle předchozího vzorku
      // spojitost (rozbalení) a omezená rychlost natáčení (≤ 2,5° na mm – drážka bez zlomů)
      while (a - pred > Math.PI) a -= 2 * Math.PI;
      while (a - pred < -Math.PI) a += 2 * Math.PI;
      if (i) { const lim = rychlost * ds; a = pred + Math.max(-lim, Math.min(lim, a - pred)); }
      fin[i] = a;
    }
    const tw = (volby.zkrouceni ?? p.tvar.zkrouceni) * 2 * Math.PI, nat = (volby.natoceni ?? p.prurez.natoceni) * deg;
    const U = [], V = [];
    for (let i = 0; i < n; i++) {
      const a = fin[i] + nat + tw * (c.S[i] / c.L) * (c.svetlo ? 1 : 0);
      const u = norm(add(mul(R[i], Math.cos(a)), mul(S[i], Math.sin(a))));
      U.push(u); V.push(cross(u, T[i]));
    }
    return { T, U, V };
  }

  /** Bod, tečna a rámec v libovolné délce s (lineární interpolace mezi vzorky). */
  function vDelce(c, s) {
    const n = c.P.length, ds = c.L / (n - 1);
    const x = mezi(s / ds, 0, n - 1), i = Math.min(n - 2, Math.floor(x)), f = x - i;
    const P = lerp3(c.P[i], c.P[i + 1], f), T = norm(lerp3(c.T[i], c.T[i + 1], f));
    const U = norm(kolmo(lerp3(c.U[i], c.U[i + 1], f), T));
    return { P, T, U, V: cross(U, T) };
  }

  /** Poloměr průřezu v délce s (lineární zúžení od r0 k r1). */
  const polomer = (c, s) => c.r0 + (c.r1 - c.r0) * mezi(s / c.L, 0, 1);

  /* ---------- tvary (trasy lampy) ---------- */
  /** Připraví cestu: převzorkuje, spočítá rámce. c = {body, r0, r1, svetlo, konec, rampa, nohaZ, nohaK, rodic, U0, Udef, druh, jmeno} */
  function pripravCestu(c, p, osa) {
    const ds = mezi(c.delkaOdhad ? c.delkaOdhad / 500 : 2, 1.4, 3);
    const rv = prevzorkuj(c.body, ds);
    Object.assign(c, rv);
    const r = ramce(c, p, osa, c.volbyRamce || {});
    Object.assign(c, r);
    delete c.body;
    return c;
  }
  const delkaBodu = B => { let L = 0; for (let i = 1; i < B.length; i++) L += len(sub(B[i], B[i - 1])); return L; };

  /** Nejmenší vzdálenost nesousedních částí cesty (pro kontrolu průniku sama se sebou). */
  function blizkostCesty(P, S, oddeleni, uzavrena) {
    const n = P.length, L = S[n - 1]; let min = Infinity, kde = null;
    const krok = Math.max(1, Math.floor(n / 400));
    for (let i = 0; i < n; i += krok) for (let j = i + 1; j < n; j += krok) {
      const ds = S[j] - S[i];
      if (ds < oddeleni || (uzavrena && L - ds < oddeleni)) continue;
      const d = len(sub(P[i], P[j]));
      if (d < min) { min = d; kde = [i, j]; }
    }
    return { min, kde };
  }
  /** Nastaví hloubku (y) uzlu / Lissajous tak, aby se pramen nepotkal sám se sebou. */
  function roztahniHloubku(f, rr, nVz = 900) {
    let hl = 1;
    for (let it = 0; it < 14; it++) {
      const B = krivka(t => f(t, hl), nVz), S = [0];
      for (let i = 1; i < B.length; i++) S.push(S[i - 1] + len(sub(B[i], B[i - 1])));
      const b = blizkostCesty(B, S, Math.PI * rr * 1.6, true);
      if (b.min >= 2 * rr + 3) return hl;
      hl *= 1.18;
    }
    return hl;
  }
  /** Uzavřenou křivku f (t ∈ [0, 1)) rozpojí v nejnižším bodě a doplní dvě nohy svisle dolů na podstavu. */
  function sNohama(f, Zb, r0, strmost = 0.57) {
    const n = 2400, B = krivka(t => f(t % 1), n);
    let i0 = 0; for (let i = 0; i < n; i++) if (B[i][2] < B[i0][2]) i0 = i;
    const S = [0]; for (let i = 1; i <= n; i++) S.push(S[i - 1] + len(sub(B[i], B[i - 1])));
    const Lc = S[n];
    const bod = k => B[((k % n) + n) % n];
    const tecna = k => norm(sub(bod(k + 1), bod(k - 1)));
    /** Sestaví cestu pro odstup d (v indexech) od nejnižšího bodu: paty svisle pod napojením. */
    const sestav = d => {
      const J1 = bod(i0 + d), J2 = bod(i0 - d), t1 = tecna(i0 + d), t2 = tecna(i0 - d);
      const h1 = Math.max(J1[2] - Zb, 10), h2 = Math.max(J2[2] - Zb, 10);
      // pata posunutá proti vodorovné složce tečny – noha je pak přirozený oblouk (ne esíčko); paty od sebe ≥ 2 r + 5
      const t1h = [t1[0], t1[1]], t2h = [t2[0], t2[1]];
      let k = 0.55;
      const paty = kk => [[J1[0] - t1h[0] * h1 * kk, J1[1] - t1h[1] * h1 * kk, Zb], [J2[0] + t2h[0] * h2 * kk, J2[1] + t2h[1] * h2 * kk, Zb]];
      while (k > 0 && Math.hypot(paty(k)[0][0] - paty(k)[1][0], paty(k)[0][1] - paty(k)[1][1]) < 2 * r0 + 5) k -= 0.05;
      const [F1, F2] = paty(Math.max(0, k));
      const d1 = len(sub(J1, F1)), d2 = len(sub(J2, F2));
      const noha1 = hermite(F1, [0, 0, d1 * 0.9], J1, mul(t1, d1 * 0.9), 90);
      const noha2 = hermite(J2, mul(t2, d2 * 0.9), F2, [0, 0, -d2 * 0.9], 90);
      const stred = [];
      for (let k = i0 + d + 1; k < i0 + n - d; k++) stred.push(bod(k));
      return noha1.concat(stred, noha2.slice(1));
    };
    // odstup zvětšuje, dokud se nohy nepřiblíží k ostatním pramenům na méně než 2 r + 3
    let d = 3;
    // napojení tam, kde je křivka už dost strmá (≥ 35° od vodorovné) a obě napojení jsou od sebe ≥ 2,5 r + 5
    while (d < n / 5 && (Math.hypot(bod(i0 + d)[0] - bod(i0 - d)[0], bod(i0 + d)[1] - bod(i0 - d)[1]) < 2.5 * r0 + 5 || tecna(i0 + d)[2] < strmost || tecna(i0 - d)[2] > -strmost)) d++;
    let body = sestav(d);
    for (let it = 0; it < 40 && d < n / 4; it++) {
      const Sb = [0]; for (let i = 1; i < body.length; i++) Sb.push(Sb[i - 1] + len(sub(body[i], body[i - 1])));
      if (blizkostCesty(body, Sb, Math.PI * r0 * 1.6).min >= 2 * r0 + 3) break;
      d += Math.max(2, Math.round(n / 300)); body = sestav(d);
    }
    return { body, delkaKrivky: Lc };
  }

  /** Všechny cesty lampy. Vrací {cesty, osa, paty, rovinne, hlavni}. */
  function cesty(p) {
    const t = p.tvar, H = t.vyska, R = t.sirka / 2, Zb = p.podstava.vyska;
    const r0 = p.prurez.prumer / 2, r1 = r0 * p.prurez.zuzeni, va = t.variace;
    const svitivy = true;
    const C = [];
    let osa = { C: [0, 0, 0], A: [0, 0, 1] };
    const vedlejsi = { svetlo: false, rampa: false };
    const N1 = sum(t.seed * 7 + 1), N2 = sum(t.seed * 7 + 2), N3 = sum(t.seed * 7 + 3);
    const ramp = (x, a) => smooth(0, a, x);

    if (t.druh === 'spirala' || t.druh === 'dna') {
      const nW = 600, w = Array.from({ length: nW + 1 }, (_, i) => ramp(i / nW, 0.1)), G = [0];
      for (let i = 1; i <= nW; i++) G.push(G[i - 1] + (w[i] + w[i - 1]) / 2);
      const g = x => { const k = mezi(x, 0, 1) * nW, i = Math.min(nW - 1, Math.floor(k)); return (G[i] + (G[i + 1] - G[i]) * (k - i)) / G[nW]; };
      const pramenu = t.druh === 'dna' ? 2 : 1;
      // spirála vyrůstá ze středu podstavy (stabilita, místo pro závaží), DNA z páru pat vedle sebe
      const rho0 = pramenu > 1 ? r0 + 1.2 : 0;
      const rho = x => (rho0 + (R - rho0) * smooth(0, 0.2, x)) * (1 + (t.rozevreni - 1) * x) * (1 + 0.2 * va * N1(x * 5) * ramp(x, 0.15));
      const spir = faze => x => { const f = 2 * Math.PI * t.otacky * g(x) + faze; return [rho(x) * Math.cos(f), rho(x) * Math.sin(f), Zb + H * x + 4 * va * N2(x * 6) * ramp(x, 0.1)]; };
      for (let k = 0; k < pramenu; k++) {
        C.push({ body: krivka(spir(Math.PI * k)), r0, r1, svetlo: svitivy, konec: 'kopule', rampa: true, nohaZ: true, druh: 'hlavni', jmeno: pramenu > 1 ? `pramen ${k + 1}` : 'spirála' });
      }
      if (t.druh === 'dna') {
        // šikmé příčky (≥ 48° od vodorovné), aby se daly tisknout bez podpor
        const A = spir(0), B = spir(Math.PI), m = Math.max(1, Math.round(t.otacky * t.vetve));
        for (let j = 0; j < m; j++) {
          const x = 0.1 + 0.72 * (j + 0.5) / m;
          let dx = 0.002;
          while (dx < 0.4) { const a = A(x), b = B(x + dx), dz = b[2] - a[2], h = Math.hypot(b[0] - a[0], b[1] - a[1]); if (dz > 0 && h / dz <= Math.tan(40 * deg)) break; dx += 0.002; }
          if (x + dx > 0.93) continue;
          const a0 = A(x), b0 = B(x + dx), rr = Math.max(2.2, 0.5 * (r0 + (r1 - r0) * x));
          // konce příčky kousek před osou pramene (na vnitřní straně) – plocha konce nezasáhne do drážky na vnější straně
          const sm = norm(sub(b0, a0)), ra = r0 + (r1 - r0) * x, rb = r0 + (r1 - r0) * (x + dx);
          const a = add(a0, mul(sm, 0.45 * ra)), b = sub(b0, mul(sm, 0.45 * rb));
          C.push(Object.assign({ body: krivka(u => lerp3(a, b, u), 60), r0: rr, r1: rr, konec: 'plocha', druh: 'pricka', jmeno: `příčka ${j + 1}`, rodic: { cesta: 0 } }, vedlejsi));
        }
      }
    } else if (t.druh === 'vlastni') {
      // vlastní trasa z editoru (nebo z SVG): body v násobcích poloviny šířky a výšky; víc větví = kopie pootočené kolem osy
      const K0 = krivkaBodu(t.body), k = Math.max(1, t.vetve), rr0 = k > 1 ? (r0 * 1.15 + 1.2) / Math.sin(Math.PI / k) : 0;
      for (let i = 0; i < k; i++) {
        const a = 2 * Math.PI * i / k, c = Math.cos(a), s2 = Math.sin(a);
        // u více kopií paty od sebe (kruh o poloměru rr0), výš se trasy sejdou do zadaného tvaru
        const body = K0.map(q => { const x = q[0] * R, y = q[1] * R, od = rr0 * (1 - ramp(Math.max(0, q[2]), 0.12)); return [x * c - y * s2 + od * c, x * s2 + y * c + od * s2, Zb + H * q[2]]; });
        C.push({ body, r0, r1, svetlo: svitivy, konec: 'kopule', rampa: true, nohaZ: true, druh: 'hlavni', jmeno: k > 1 ? `trasa ${i + 1}` : 'trasa' });
      }
    } else if (t.druh === 'liana') {
      // stonek se pomalu stáčí (jako popínavá rostlina) a přírodně vlní; sklon do ~40° od svislice
      const A = R * (0.45 + 0.35 * va), fr = 0.75, ph = 2 * Math.PI * rng(t.seed * 5 + 1)();
      const f = x => {
        const e = ramp(x, 0.18), u = 2 * Math.PI * fr * x + ph;
        return [A * (0.8 * (Math.sin(u) - Math.sin(ph)) + 0.25 * va * N1(x * 3)) * e, A * (0.55 * (Math.cos(u) - Math.cos(ph)) + 0.25 * va * N2(x * 3)) * e, Zb + H * x];
      };
      C.push({ body: krivka(f), r0, r1, svetlo: svitivy, konec: 'kopule', rampa: true, nohaZ: true, druh: 'hlavni', jmeno: 'stonek', Udef: [1, 0, 0] });
    } else if (t.druh === 'strom') {
      C.push({ body: [], r0, r1: r0 * 0.86, svetlo: svitivy, konec: 'kopule', rampa: false, nohaZ: true, druh: 'hlavni', jmeno: 'kmen' });
    } else if (t.druh === 'vlna') {
      const k = t.vetve, m = t.otacky;
      for (let i = 0; i < k; i++) {
        const y0 = (i - (k - 1) / 2) * (2 * R * 0.0 + 2.6 * r0 * p.prurez.plochost * 0.6 + 2 * r0);
        const fz = Math.PI * (i % 2);   // sousední stuhy zrcadlově (start svisle bez prudkého náběhu)
        const f = x => { const e = ramp(x, 0.16) * (1 - 0.25 * x); return [R * Math.sin(Math.PI * m * x + fz) * e, y0 + 3 * va * N3(x * 4 + i * 5) * ramp(x, 0.2), Zb + H * (1 - 0.06 * i) * x]; };
        C.push({ body: krivka(f), r0, r1, svetlo: svitivy, konec: 'kopule', rampa: true, nohaZ: true, druh: 'hlavni', jmeno: k > 1 ? `stuha ${i + 1}` : 'stuha', Udef: [0, 1, 0] });
      }
      osa = { C: [0, 0, 0], A: [0, 0, 1] };
    } else if (t.druh === 'uzel' || t.druh === 'lissajous') {
      const Rk = R, noha = t.druh === 'uzel' ? Math.max(r0 * 3, H - 2 * Rk) : Math.max(r0 * 4, H * 0.18), Zc = Zb + noha + Rk;
      let f;
      if (t.druh === 'uzel') {
        const P = t.p, Q = t.q, Rm = Rk * 0.6, a = Rk * 0.4 - r0 * 0.3;
        f = (x, hl) => { const fi = 2 * Math.PI * x, rr = Rm + a * Math.cos(Q * fi); return [rr * Math.cos(P * fi), a * 0.75 * hl * Math.sin(Q * fi), Zc + rr * Math.sin(P * fi)]; };
      } else {
        const P = t.p, Q = t.q, Hk = Math.max(Rk * 0.6, (H - noha) / 2), Zl = Zb + noha + Hk;
        // Lissajousův obrazec p : q v rovině xz, do hloubky (y) rozestoupený tak, aby se prameny v křížení minuly
        f = (x, hl) => { const fi = 2 * Math.PI * x; return [Rk * Math.sin(P * fi + Math.PI / (2 * Q)), Rk * 0.22 * hl * Math.sin(fi + 0.7), Zl - Hk * Math.cos(Q * fi)]; };
      }
      const hl = roztahniHloubku(f, Math.max(r0, r1) + 0.6);
      const s = sNohama(x => f(x, hl), Zb, r0, t.druh === 'uzel' ? 0.8 : 0.3);
      // paty doprostřed podstavy
      const F1 = s.body[0], F2 = s.body[s.body.length - 1], dx = (F1[0] + F2[0]) / 2, dy = (F1[1] + F2[1]) / 2;
      s.body = s.body.map(q => [q[0] - dx, q[1] - dy, q[2]]);
      C.push({ body: s.body, r0, r1, svetlo: svitivy, konec: 'plocha', rampa: false, nohaZ: true, nohaK: true, druh: 'hlavni', jmeno: t.druh === 'uzel' ? 'uzel' : 'smyčka', hloubka: hl, delkaOdhad: s.delkaKrivky });
      osa = { C: [0, 0, Zc], A: [0, 1, 0] };
    } else if (t.druh === 'plamen') {
      // tam a zpět: jazyky u paty od sebe, aby vnitřní drážka nebyla zakrytá sousedem
      const tz = p.zdroj.vedeni === 'tamzpet', k = t.vetve, rr0 = tz && k > 1 ? Math.max(r0 * 1.05, (r0 + 1.5) / Math.sin(Math.PI / k)) : r0 * 1.05, hr = rng(t.seed * 13 + 5);
      for (let i = 0; i < k; i++) {
        const fi0 = 2 * Math.PI * i / k + 0.25 * va * (hr() - 0.5), hv = 1 - 0.22 * va * hr() - (k > 1 ? 0.06 * (i % 2) : 0), ex = (tz ? 0.5 : 0.3) + 0.08 * hr();
        const bump = x => (x < 0.36 ? Math.sin(Math.PI / 2 * x / 0.36) ** 2 : 1 - (1 - ex) * smooth(0.36, 1, x));
        const f = x => {
          const rho = rr0 + (R - rr0) * bump(x) * (1 + 0.12 * va * N1(x * 3 + i * 4));
          const fi = fi0 + 2 * Math.PI * t.otacky * Math.pow(x, 1.3);
          return [rho * Math.cos(fi), rho * Math.sin(fi), Zb + H * hv * x];
        };
        C.push({ body: krivka(f), r0, r1, svetlo: svitivy, konec: 'kopule', rampa: true, nohaZ: true, druh: 'hlavni', jmeno: k > 1 ? `jazyk ${i + 1}` : 'jazyk' });
      }
    } else if (t.druh === 'kapka') {
      const ex = p.zdroj.druh === 'retez' ? Math.max(1.6, p.zdroj.drat + 1.2) : 0;   // žebra řetězu vyčnívají
      const k = t.vetve, mezera = 2 * (r0 + ex) + 3;
      const ostr = mezi(t.rozevreni, 0.2, 2);   // „špičatost“ vrcholu (menší = špičatější)
      /** Levá půlka smyčky: pata → nejširší místo (svisle) → oblouk vrcholu o poloměru rv (tečna ve vrcholu vodorovná). */
      const smycka = (Rj, Hj, g) => {
        const rv = Math.max(2.4 * r0 * p.prurez.zuzeni, Rj * 0.32 * ostr), f0 = 50 * deg;
        const F = [-g, 0, Zb], M = [-Rj, 0, Zb + 0.45 * Hj], T = [0, 0, Zb + Hj], Cv = [0, 0, T[2] - rv];
        const A = [-rv * Math.sin(f0), 0, Cv[2] + rv * Math.cos(f0)], tA = [Math.cos(f0), 0, Math.sin(f0)];
        const hM = Hj * 0.55, dMA = len(sub(A, M));
        const L1 = hermite(F, [0, 0, hM], M, [0, 0, hM], 140), L2 = hermite(M, [0, 0, dMA * 0.9], A, mul(tA, dMA * 0.7), 140);
        const oblouk = Array.from({ length: 30 }, (_, i) => { const fi = f0 * (1 - (i + 1) / 30); return [-rv * Math.sin(fi), 0, Cv[2] + rv * Math.cos(fi)]; });
        return L1.concat(L2.slice(1), oblouk);
      };
      // vnořená smyčka se nesmí dotknout vnější (zakryla by jí drážku) – když by se přiblížila, zúží se
      const rMx = r0 * Math.max(1, p.prurez.zuzeni) + ex, odstupMin = 2 * rMx + 1.5;
      const odstup = (A, B) => { let m = Infinity; for (let i = 0; i < A.length; i += 2) for (let j2 = 0; j2 < B.length; j2 += 2) m = Math.min(m, Math.hypot(A[i][0] - B[j2][0], A[i][2] - B[j2][2])); return m; };
      let predchozi = null;
      for (let j = 0; j < k; j++) {
        let sc = 1 - 0.3 * j / Math.max(1, k - 1) * (k > 1 ? 1 : 0);
        const Hj = H * (1 - 0.22 * j / Math.max(1, k - 1) * (k > 1 ? 1 : 0));
        const g = r0 + ex + 1.5 + (k - 1 - j) * mezera;
        let leva = smycka(R * sc, Hj, g);
        while (predchozi && sc > 0.15 && odstup(leva, predchozi) < odstupMin) { sc -= 0.02; leva = smycka(R * sc, Hj, g); }
        predchozi = leva;
        const prava = leva.slice(0, -1).reverse().map(q => [-q[0], q[1], q[2]]);
        C.push({ body: leva.concat(prava), r0, r1: r0 * p.prurez.zuzeni, svetlo: svitivy, konec: 'plocha', rampa: false, nohaZ: true, nohaK: true, druh: 'hlavni', jmeno: k > 1 ? `smyčka ${j + 1}` : 'smyčka', zuzeniStred: true });
      }
      osa = { C: [0, 0, Zb + 0.5 * H], A: [0, 1, 0] };
    }

    // příprava hlavních cest (rámce), pak odvozené větve
    const vysl = [];
    const pridej = c => { pripravCestu(c, p, osa); vysl.push(c); return c; };
    if (t.druh === 'strom') {
      const hr = rng(t.seed * 31 + 7), pater = t.patra, k = t.vetve;
      const L0 = H * 0.34, zbytek = H * 0.66, sumF = Array.from({ length: pater }, (_, i) => 0.78 ** i).reduce((a, b) => a + b, 0);
      const lean = [va * 0.12 * (hr() - 0.5), va * 0.12 * (hr() - 0.5)];
      const kmen = C[0];
      kmen.body = krivka(x => [L0 * 0.1 * va * N1(x * 1.5) * ramp(x, 0.3) + lean[0] * L0 * x * x, L0 * 0.1 * va * N2(x * 1.5) * ramp(x, 0.3) + lean[1] * L0 * x * x, Zb + L0 * x], 200);
      kmen.delkaOdhad = L0;
      // kmen: drážka natočená k první větvi (Udef), větve navazují drážkou (U0)
      const az0 = 2 * Math.PI * hr();
      kmen.Udef = [Math.cos(az0), Math.sin(az0), 0];
      // úprava jazyka 1 = kmen: jen zkroucení drážky (výška a natočení by rozbily navázání větví; drážkou kmene vedou
      // vodiče z větví, proto svítí vždy)
      const j0 = (p.jazyky || [])[0];
      if (j0 && j0.zkrouceni) kmen.volbyRamce = { zkrouceni: t.zkrouceni + j0.zkrouceni };
      pridej(kmen);
      // rozvětvení: max. úhel od svislice tak, aby koruna nepřesáhla šířku
      const uzly = [{ c: kmen, az: az0, uroven: 0, cislo: '' }];
      let cesta = 0;
      while (uzly.length) {
        const u = uzly.shift();
        if (u.uroven >= pater) continue;
        const rod = u.c, konecR = rod.r1, n = rod.P.length;
        const Pk = rod.P[n - 1], Tk = rod.T[n - 1], Uk = rod.U[n - 1];
        const Ld = zbytek / sumF * 0.78 ** u.uroven / Math.cos(28 * deg);
        for (let j = 0; j < k; j++) {
          const az = u.az + 2 * Math.PI * j / k + (u.uroven ? Math.PI / k : 0) + 0.5 * va * (hr() - 0.5);
          const dosah = Math.hypot(Pk[0], Pk[1]) + Ld * Math.sin(34 * deg);
          const sk = Math.min(1, R / Math.max(1, dosah));
          const th = (22 + 10 * hr()) * deg * mezi(sk, 0.45, 1);
          const d0 = norm([Math.sin(th) * Math.cos(az), Math.sin(th) * Math.sin(az), Math.cos(th)]);
          const Lv = Ld * (0.85 + 0.3 * hr()) * mezi(0.6 + 0.4 * sk, 0.6, 1);
          const start = sub(Pk, mul(Tk, konecR * 0.7));
          const bodyV = []; let q = start, smer = norm(lerp3(Tk, d0, 0.6));
          const NS = sum(t.seed * 97 + cesta * 5 + 3), kroku = 120;
          for (let i = 0; i <= kroku; i++) {
            bodyV.push(q);
            const x = i / kroku;
            const cil = norm(lerp3(d0, [0, 0, 1], 0.5 * x));
            smer = norm(add(lerp3(smer, cil, 0.12), [0.02 * va * NS(x * 3), 0.02 * va * NS(x * 3 + 7), 0]));
            q = add(q, mul(smer, (Lv + konecR * 0.7) / kroku));
          }
          const posledni = u.uroven + 1 >= pater, rv0 = Math.max(2.4, konecR * 0.84);
          cesta++;
          const c = { body: bodyV, r0: rv0, r1: posledni ? Math.max(1.8, rv0 * p.prurez.zuzeni * 1.05) : rv0 * 0.86, svetlo: svitivy, konec: 'kopule', rampa: posledni, druh: 'vetev',
            jmeno: `větev ${u.cislo + (j + 1)}`,   // jeden parametr – vzor i18n „větev {a}{b}“ by na „větev 1“ nesedl
            rodic: { cesta: vysl.indexOf(rod), s: rod.L }, U0: Uk, delkaOdhad: Lv };
          pridej(c);
          uzly.push({ c, az, uroven: u.uroven + 1, cislo: `${u.cislo}${j + 1}.` });   // jména podle cesty od kmene (1, 1.2, 1.2.3) – jednoznačná
        }
      }
      // strom na zadanou výšku: celou korunu zmenšit / zvětšit kolem paty kmene (úhly a rámce zůstanou)
      let zMax = Zb;
      for (const c of vysl) for (const q of c.P) zMax = Math.max(zMax, q[2] + (c.konec === 'kopule' ? c.r1 : 0));
      const f = H / Math.max(1, zMax - Zb), P0 = vysl[0].P[0];
      if (Math.abs(f - 1) > 0.01) for (const c of vysl) {
        c.P = c.P.map(q => [P0[0] + (q[0] - P0[0]) * f, P0[1] + (q[1] - P0[1]) * f, Zb + (q[2] - Zb) * f]);
        c.S = c.S.map(x => x * f); c.L *= f;
        if (c.rodic) c.rodic.s *= f;
      }
    } else {
      // úpravy jednotlivých jazyků (hlavní trasy v pořadí); DNA má příčky napevno mezi prameny – tam jen zkroucení a světlo
      const hlavni = C.filter(c => c.druh === 'hlavni'), geom = t.druh !== 'dna';
      hlavni.forEach((c, i) => {
        const j = (p.jazyky || [])[i];
        if (!j) return;
        if (geom && (j.vyska !== 1 || j.natoceni !== 0)) {
          const P0 = c.body[0], a = j.natoceni * deg, ca = Math.cos(a), sa = Math.sin(a);
          c.body = c.body.map(q => { const x = q[0] - P0[0], y = q[1] - P0[1]; return [P0[0] + x * ca - y * sa, P0[1] + x * sa + y * ca, Zb + (q[2] - Zb) * j.vyska]; });
        }
        if (j.zkrouceni) c.volbyRamce = Object.assign({}, c.volbyRamce, { zkrouceni: t.zkrouceni + j.zkrouceni });
        if (!j.svetlo) c.svetlo = false;
      });
      for (const c of C) if (!c.rodic) pridej(c);
      for (const c of C) if (c.rodic) pridej(c);
    }
    if (t.druh === 'liana' && t.vetve > 0) {
      const st = vysl[0], hr = rng(t.seed * 17 + 9), k = t.vetve;
      for (let j = 0; j < k; j++) {
        const x = 0.3 + 0.55 * (j + 0.5) / k + 0.06 * (hr() - 0.5), s = st.L * x;
        const f = vDelce(st, s), rs = polomer(st, s), strana = j % 2 ? 1 : -1;
        // úponek odbočuje proti drážce; při drážkách na obou stranách čistě do boku
        const vod = p.zdroj.vedeni === 'tamzpet' ? mul(f.V, strana) : norm(add(mul(f.U, -Math.cos(55 * deg)), mul(f.V, strana * Math.sin(55 * deg))));
        const d0 = norm(add(mul(vod, Math.cos(48 * deg)), [0, 0, Math.sin(48 * deg)]));
        const Lt = H * (0.24 + 0.05 * hr()), rc = mezi(0.1 * R + 3, 5, 9), otac = 1.2 + 0.3 * hr();
        const e1 = norm(kolmo(vod, [0, 0, 1])), body = [];
        let stred = f.P, smer = d0;
        const kroku = 200;
        for (let i = 0; i <= kroku; i++) {
          const u = i / kroku, rr = rc * smooth(0.12, 0.4, u) * (1 - 0.5 * u), psi = 2 * Math.PI * otac * u;
          const e1p = norm(kolmo(e1, smer)), e2p = cross(smer, e1p);
          body.push(add(stred, add(mul(e1p, rr * (Math.cos(psi) - 1) * strana), mul(e2p, rr * Math.sin(psi)))));
          smer = norm(lerp3(smer, [0, 0, 1], 0.004));
          stred = add(stred, mul(smer, Lt / kroku));
        }
        const rt = Math.max(2, 0.48 * rs);
        pridej(Object.assign({ body, r0: rt, r1: Math.max(1.2, rt * 0.55), konec: 'kopule', druh: 'ucko', jmeno: `úponek ${j + 1}`, rodic: { cesta: 0, s }, Udef: f.U }, vedlejsi));
      }
    }
    // tam a zpět: drážka na obou stranách; špička (kopule s náběhem) se změní na otočku
    if (p.zdroj.vedeni === 'tamzpet') for (const c of vysl) if (c.svetlo) { c.obe = true; c.otocka = c.konec === 'kopule' && !!c.rampa; }
    // kapka: zúžení ke středu smyčky (vrchol nejtenčí) – r se počítá podle polohy na smyčce
    for (const c of vysl) if (c.zuzeniStred) c.rFn = s => c.r0 + (c.r1 - c.r0) * Math.sin(Math.PI * mezi(s / c.L, 0, 1));
    const paty = [];
    for (const c of vysl) {
      if (c.nohaZ) paty.push({ cesta: vysl.indexOf(c), konec: false, P: c.P[0], U: c.U[0], r: polomerCesty(c, 0) });
      if (c.nohaK) paty.push({ cesta: vysl.indexOf(c), konec: true, P: c.P[c.P.length - 1], U: c.U[c.U.length - 1], r: polomerCesty(c, c.L) });
    }
    return { cesty: vysl, osa, paty, Zb };
  }
  const polomerCesty = (c, s) => (c.rFn ? c.rFn(s) : polomer(c, s));

  /* ---------- tažená síť ---------- */
  /** Ořez polygonu uchem (ear clipping) – trojúhelníky indexů pro polygon proti směru hodinových ručiček. */
  function trianguluj(B) {
    const n = B.length, idx = [...Array(n).keys()], T = [];
    const plocha = (a, b, c) => (B[b][0] - B[a][0]) * (B[c][1] - B[a][1]) - (B[b][1] - B[a][1]) * (B[c][0] - B[a][0]);
    const uvnitr = (p, a, b, c) => {
      const d1 = plocha(a, b, p), d2 = plocha(b, c, p), d3 = plocha(c, a, p);
      return d1 > 1e-12 && d2 > 1e-12 && d3 > 1e-12;
    };
    let pojistka = 0;
    while (idx.length > 3 && pojistka++ < 10000) {
      let nasel = false;
      for (let i = 0; i < idx.length; i++) {
        const a = idx[(i + idx.length - 1) % idx.length], b = idx[i], c = idx[(i + 1) % idx.length];
        if (plocha(a, b, c) <= 1e-12) continue;
        let ucho = true;
        for (const q of idx) if (q !== a && q !== b && q !== c && uvnitr(q, a, b, c)) { ucho = false; break; }
        if (!ucho) continue;
        T.push([a, b, c]); idx.splice(i, 1); nasel = true; break;
      }
      if (!nasel) { // degenerovaný zbytek – vějíř
        for (let i = 1; i + 1 < idx.length; i++) T.push([idx[0], idx[i], idx[i + 1]]);
        return T;
      }
    }
    if (idx.length === 3) T.push([idx[0], idx[1], idx[2]]);
    return T;
  }

  /** Prstence cesty od délky sA do sB (indexy vzorků i0…i1), profily podle polohy (náběh drážky, žebra, kopule).
      Vrací {kruhy: [[x,y,z]…][], prof0, profN, hrot} – hrot = vrchol kopule (nebo null, konec plochý). */
  function prstence(c, p, dr, i0, i1, kopule) {
    const n = c.P.length, nO = c.nObr, kruhy = [];
    const sDom = c.L - c.Ld, sRamp0 = sDom - c.Lr;
    const gF = s => (c.rampa && dr && dr.typ === 'U' ? 1 - (1 - 0.06) * smooth(sRamp0, sDom, s) : 1);
    const hF = s => (dr && dr.typ === 'zebra' ? zebroVyska(c, dr, s) : 0);
    const profil = s => prurez(prurezVDelce(p, c, s), c.svetlo ? dr : null, polomerCesty(c, s), nO, gF(s), hF(s));
    const kruh = (f, B, sc = 1) => B.map(q => add(f.P, add(mul(f.V, q[0] * sc), mul(f.U, q[1] * sc))));
    let prof0 = null, profN = null;
    const konecVz = kopule ? Math.min(i1, Math.floor(sDom / (c.L / (n - 1)) - 1e-9)) : i1;
    for (let i = i0; i <= konecVz; i++) {
      const s = c.S[i], B = profil(s);
      if (!prof0) prof0 = B;
      profN = B;
      kruhy.push(kruh({ P: c.P[i], U: c.U[i], V: c.V[i] }, B));
    }
    let hrot = null;
    if (kopule) {
      const m = 7, Bd = profil(sDom);
      const s0 = c.S[konecVz];
      for (let k = 0; k <= m - 1; k++) {
        const psi = k * (Math.PI / 2) / m, s = sDom + c.Ld * Math.sin(psi);
        if (s <= s0 + 0.05) continue;
        kruhy.push(kruh(vDelce(c, s), Bd, Math.cos(psi)));
      }
      hrot = vDelce(c, c.L).P;
      profN = null;
    }
    return { kruhy, prof0, profN, hrot };
  }
  /** Výška žeber řetězu v délce s: nízká lišta, u úchytek vyšší (náběh 45°). */
  function zebroVyska(c, dr, s) {
    const rozt = c.uchytky || 45, s0 = c.sSvetla0 || 0, s1 = c.sSvetla1 || c.L;
    if (s < s0 || s > s1) return dr.hMin;
    const x = ((s - s0) % rozt + rozt) % rozt, d = Math.abs(x - rozt / 2), pul = dr.delkaUchytky / 2, nab = dr.hUchytky - dr.hMin;
    if (d <= pul) return dr.hUchytky;
    if (d <= pul + nab) return dr.hUchytky - (d - pul);
    return dr.hMin;
  }
  /** Síť z prstenců: boky ze čtyřúhelníků, začátek plochý (ear clipping), konec plochý nebo vrchol. */
  function sitZPrstencu(pr) {
    const K = pr.kruhy, m = K.length, nb = K[0].length, poz = [], idx = [];
    for (const kr of K) for (const q of kr) poz.push(q[0], q[1], q[2]);
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < nb; j++) {
      const a = i * nb + j, b = i * nb + (j + 1) % nb, c = (i + 1) * nb + (j + 1) % nb, d = (i + 1) * nb + j;
      idx.push(a, b, c, a, c, d);
    }
    for (const t of trianguluj(pr.prof0)) idx.push(t[0], t[2], t[1]);   // začátek proti −T
    if (pr.hrot) {
      const h = poz.length / 3; poz.push(pr.hrot[0], pr.hrot[1], pr.hrot[2]);
      const o = (m - 1) * nb;
      for (let j = 0; j < nb; j++) idx.push(o + j, o + (j + 1) % nb, h);
    } else {
      const o = (m - 1) * nb;
      for (const t of trianguluj(pr.profN)) idx.push(o + t[0], o + t[1], o + t[2]);
    }
    return { poz: new Float64Array(poz), idx: new Uint32Array(idx) };
  }

  /** Doplní cestám odvozené údaje pro stavbu: počet bodů obrysu, délku kopule a náběhu drážky, úsek světla. */
  function dokonciCesty(sit, p) {
    const dr = drazka(p);
    for (const c of sit.cesty) {
      if (c.rodic && c.rodic.s == null) {
        const rod = sit.cesty[c.rodic.cesta]; let m = Infinity;
        for (let i = 0; i < rod.P.length; i++) { const d = len(sub(rod.P[i], c.P[0])); if (d < m) { m = d; c.rodic.s = rod.S[i]; } }
      }
      if (c.otocka && !c.hlavaHotova) zalozHlavu(c, p, dr);
      const rMax = Math.max(c.r0, c.r1, polomerCesty(c, c.L / 2), c.obe ? polomerCesty(c, c.L) : 0);
      c.nObr = bodyObrysu(rMax);
      const rk = polomerCesty(c, c.L);
      c.Ld = c.konec === 'kopule' && !c.otocka ? Math.min(rk, c.L / 4) : 0;
      c.Lr = c.rampa && !c.obe && dr.typ === 'U' ? Math.min(Math.max(3 * dr.hloubka, 8), c.L / 4) : 0;
      c.uchytky = p.zdroj.uchytky;
      // světelný úsek: od výstupu z rodiče (nebo od paty) po začátek náběhu drážky / kopule
      let s0 = 0;
      if (c.rodic && c.svetlo) {
        const rod = sit.cesty[c.rodic.cesta];
        for (let i = 0; i < c.P.length; i++) {
          const f = vDelce(c, c.S[i]), q = add(f.P, mul(f.U, polomerCesty(c, c.S[i])));
          if (vzdalOdCesty(rod, q) > polomerCesty(rod, rod.L) + 0.5) { s0 = c.S[i]; break; }
        }
      }
      c.sSvetla0 = s0;
      c.sSvetla1 = c.svetlo ? c.L - c.Ld - c.Lr - (c.konec === 'plocha' || c.otocka ? 0 : 0.5) : 0;
      if (!c.nohaK && c.konec === 'plocha' && c.svetlo) c.sSvetla1 = c.L;
    }
    return dr;
  }
  /** Nejmenší poloměr otočky zdroje přes špičku (ohyb kolem osy V = naplocho přes svítící plochu). */
  function minOtocka(z) {
    if (z.druh === 'retez') return 0;
    if (z.druh === 'neon') return z.ohyb === 'bok' ? z.rminJiny : z.rmin;
    return z.rmin;
  }
  /** Poloměr otočky (vnitřní plocha zdroje na dně drážky) pro poloměr hlavy r. */
  const otockaPri = (p, dr, r) => { const a = rozborPrurezu(p, dr, r, true); return a.yb + (dr.rezerva || 0); };
  /** Hlava jazyka pro otočku: zadaná (zdroj.hlava), nebo nejmenší, na které se zdroj ohne na svůj min. poloměr; špička se plynule rozšíří. */
  function zalozHlavu(c, p, dr) {
    c.hlavaHotova = true;
    const base = c.rFn || (s => polomer(c, s)), rTip = base(c.L), potreba = minOtocka(p.zdroj);
    let r = rTip;
    while (r < 6 * Math.max(rTip, 2) && otockaPri(p, dr, r) < potreba + 0.2) r += 0.25;
    c.rHeadPotreba = r;
    c.rTip = rTip;
    c.rHead = p.zdroj.hlava > 0 ? Math.max(p.zdroj.hlava, rTip) : r;
    c.rOtocky = otockaPri(p, dr, c.rHead); c.rOtockyMin = potreba;
    if (c.rHead > rTip + 0.05) {
      const Lb = Math.min(c.L / 2, Math.max(4 * c.rHead, 20)), dR = c.rHead - rTip;
      c.rFn = s => base(s) + dR * smooth(c.L - Lb, c.L, s);
    }
  }
  function vzdalOdCesty(c, q) {
    let m = Infinity;
    for (let i = 0; i < c.P.length; i += 2) m = Math.min(m, len(sub(c.P[i], q)));
    return m;
  }

  /** Síť jedné cesty (celé nebo úseku i0…i1) – pro manifold. */
  function sitCesty(c, p, dr, i0 = 0, i1 = c.P.length - 1) {
    if (c.obe) return sitObe(c, p, dr, i0, i1);
    const kopule = c.konec === 'kopule' && i1 === c.P.length - 1;
    return sitZPrstencu(prstence(c, p, dr, i0, i1, kopule));
  }

  /** Síť cesty se dvěma drážkami; na špičce (c.otocka) otočka = horní půlka průřezu otočená o 180° kolem osy V
      přes konec cesty (obě drážky se spojí obloukem o poloměru dna drážky). */
  function sitObe(c, p, dr, i0, i1) {
    const n = c.P.length, nO = c.nObr;
    const hF = s => (dr.typ === 'zebra' ? zebroVyska(c, dr, s) : 0);
    const prof = (s, pul) => prurezObe(prurezVDelce(p, c, s), dr, polomerCesty(c, s), nO, 1, hF(s), pul);
    const poz = [], idx = [];
    let nb = 0;
    for (let i = i0; i <= i1; i++) {
      const B = prof(c.S[i]); nb = B.length;
      for (const q of B) { const x = add(c.P[i], add(mul(c.V[i], q[0]), mul(c.U[i], q[1]))); poz.push(x[0], x[1], x[2]); }
    }
    const m = i1 - i0 + 1;
    for (let i = 0; i < m - 1; i++) for (let j = 0; j < nb; j++) {
      const a = i * nb + j, b = i * nb + (j + 1) % nb, cc = (i + 1) * nb + (j + 1) % nb, d = (i + 1) * nb + j;
      idx.push(a, b, cc, a, cc, d);
    }
    for (const t of trianguluj(prof(c.S[i0]))) idx.push(t[0], t[2], t[1]);
    const o = (m - 1) * nb;
    if (c.otocka && i1 === n - 1) {
      const H = prof(c.L, true), nH = H.length, mC = 16, E = c.P[n - 1], T = c.T[n - 1], U = c.U[n - 1], V = c.V[n - 1];
      const zaklad = poz.length / 3;
      for (let k = 1; k < mC; k++) {
        const fi = Math.PI * k / mC, cs = Math.cos(fi), sn = Math.sin(fi);
        for (let j = 1; j < nH - 1; j++) { const q = H[j], x = add(E, add(mul(V, q[0]), add(mul(U, q[1] * cs), mul(T, q[1] * sn)))); poz.push(x[0], x[1], x[2]); }
      }
      const id = (k, j) => {
        if (j === 0) return o;
        if (j === nH - 1) return o + nH - 1;
        if (k === 0) return o + j;
        if (k === mC) return o + nH + (nH - 2 - j);
        return zaklad + (k - 1) * (nH - 2) + (j - 1);
      };
      for (let k = 0; k < mC; k++) for (let j = 0; j < nH - 1; j++) {
        const a = id(k, j), b = id(k, j + 1), cc = id(k + 1, j + 1), d = id(k + 1, j);
        if (a !== b && b !== cc && a !== cc) idx.push(a, b, cc);
        if (a !== cc && cc !== d && a !== d) idx.push(a, cc, d);
      }
    } else for (const t of trianguluj(prof(c.S[i1]))) idx.push(o + t[0], o + t[1], o + t[2]);
    return { poz: new Float64Array(poz), idx: new Uint32Array(idx) };
  }

  /** Všechny úseky světla cesty: jedna drážka = jeden úsek; tam a zpět se špičkou = nahoru drážkou +U, otočka, dolů drážkou −U
      (oba konce u paty); tam a zpět bez špičky = dva souběžné úseky. Body {s, P, T (směr postupu), U (normála zdroje), V}. */
  function caryCesty(c, p, dr, krok = 2) {
    if (!c.svetlo) return [];
    if (!c.obe) { const x = caraSvetla(c, p, dr, krok); return x ? [Object.assign(x, { strana: '' })] : []; }
    const s0 = c.sSvetla0, s1 = Math.max(s0, c.sSvetla1), n = Math.max(2, Math.ceil((s1 - s0) / krok));
    const strana = sg => {
      const out = [];
      for (let i = 0; i <= n; i++) {
        const s = s0 + (s1 - s0) * i / n, f = vDelce(c, s), yS = rozborPrurezu(p, dr, polomerCesty(c, s), true).ySvetla;
        out.push({ s, P: add(f.P, mul(f.U, sg * yS)), T: f.T, U: mul(f.U, sg), V: f.V });
      }
      return out;
    };
    const delka = B => { let L = 0; for (let i = 1; i < B.length; i++) L += len(sub(B[i].P, B[i - 1].P)); return L; };
    const A = strana(1), Bz = strana(-1);
    if (!c.otocka) return [{ body: A, L: delka(A), strana: 'A' }, { body: Bz, L: delka(Bz), strana: 'B' }];
    const n1 = c.P.length - 1, E = c.P[n1], T = c.T[n1], U = c.U[n1], V = c.V[n1], yS = rozborPrurezu(p, dr, polomerCesty(c, c.L), true).ySvetla;
    const mO = Math.max(8, Math.ceil(Math.PI * yS / krok)), oblouk = [];
    for (let k = 1; k < mO; k++) {
      const fi = Math.PI * k / mO, u = add(mul(U, Math.cos(fi)), mul(T, Math.sin(fi)));
      oblouk.push({ s: c.L, P: add(E, mul(u, yS)), T: add(mul(U, -Math.sin(fi)), mul(T, Math.cos(fi))), U: u, V });
    }
    const zpet = Bz.slice().reverse().map(q => Object.assign({}, q, { T: mul(q.T, -1) }));
    const LA = delka(A), body = A.concat(oblouk, zpet), L = delka(body);
    return [{ body, L, strana: '', otocka: [LA, LA + Math.PI * yS], rOtocky: yS }];
  }

  /** Středová čára světla (pásek / vlákno / drátek) podél cesty v úseku světla – body a rámce. */
  function caraSvetla(c, p, dr, krok = 2) {
    if (!c.svetlo) return null;
    const out = [];
    const s0 = c.sSvetla0, s1 = Math.max(s0, c.sSvetla1);
    const n = Math.max(2, Math.ceil((s1 - s0) / krok));
    for (let i = 0; i <= n; i++) {
      const s = s0 + (s1 - s0) * i / n, f = vDelce(c, s), r = polomerCesty(c, s);
      const rp = rozborPrurezu(p, dr, r);
      out.push({ s, P: add(f.P, mul(f.U, rp.ySvetla)), T: f.T, U: f.U, V: f.V, r });
    }
    let L = 0; for (let i = 1; i < out.length; i++) L += len(sub(out[i].P, out[i - 1].P));
    return { body: out, L };
  }

  /** Křivost v každém vzorku rozložená do směru drážky (naplocho) a do boku. */
  function krivosti(c) {
    const n = c.P.length, ds = c.L / (n - 1), out = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2);
      const dT = mul(sub(c.T[b], c.T[a]), 1 / (ds * (b - a) || 1));
      out.push({ k: len(dT), kU: Math.abs(dot(dT, c.U[i])), kV: Math.abs(dot(dT, c.V[i])) });
    }
    return out;
  }

  /* ---------- kontroly bez geometrie (parametry, trasa) ---------- */
  function kontroly(p, sit) {
    const H = [], hl = (uroven, text, pole, oprava) => H.push({ uroven, text, pole, oprava });
    const z = p.zdroj, t = p.tvar, ps = p.podstava;
    sit = sit || cesty(p);
    const dr = dokonciCesty(sit, p);
    const rMin = Math.min(...sit.cesty.filter(c => c.svetlo).map(c => Math.min(c.r0, c.r1, polomerCesty(c, c.L / 2)))) || p.prurez.prumer / 2;
    if (dr.typ !== 'zebra') {
      const rp = rozborPrurezu(p, dr, rMin), rp0 = rozborPrurezu(p, dr, p.prurez.prumer / 2);
      // nejmenší průměr (dole), se kterým se drážka vejde i na tenký konec (zúžení)
      const kz = Math.min(1, rMin / (p.prurez.prumer / 2));
      let potreba = Math.ceil(p.prurez.prumer);
      for (; potreba < 80; potreba++) { const r2 = rozborPrurezu(p, dr, potreba / 2 * kz); if (r2.ok && r2.stena >= 1.2 && r2.dno >= 1.2) break; }
      if (!rp0.ok || rp0.stena < 0.8) hl('chyba', `Drážka ${fmt(dr.sirka, 1)} × ${fmt(dr.hloubka, 1)} mm se do průřezu Ø ${fmt(p.prurez.prumer)} nevejde – zvětšete průměr.`, 'prurez.prumer',
        { text: `Průměr ${fmt(potreba, 0)} mm`, pole: 'prurez.prumer', hodnota: potreba });
      else if (!rp.ok || rp.stena < 0.8) hl('chyba', `Na tenkém konci (Ø ${fmt(2 * rMin, 1)}) se drážka nevejde – zmenšete zúžení.`, 'prurez.zuzeni',
        { text: 'Zúžení 0,9', pole: 'prurez.zuzeni', hodnota: 0.9 });
      else if (rp.stena < 1.2) hl('varovani', `Stěna kolem drážky má jen ${fmt(rp.stena, 2)} mm – aspoň 3 dráhy trysky (1,2 mm) jsou bezpečnější.`, 'prurez.prumer');
      if (rp0.dno < 1.2 && rp0.ok) hl('varovani', `Dno pod drážkou má jen ${fmt(rp0.dno, 2)} mm.`, 'prurez.prumer');
    } else if (dr.sirkaNa > p.prurez.prumer * 0.8) hl('chyba', 'Žebra pro drátek jsou širší než průřez.', 'prurez.prumer');
    if (z.druh === 'filament' && z.tunel && dr.pruzor < 0.6) hl('varovani', 'Průzor tunelu je velmi úzký – světla projde málo.', 'zdroj.pruzor');
    // tam a zpět: materiál mezi dny obou drážek a otočka přes špičku
    if (z.vedeni === 'tamzpet') {
      if (dr.typ !== 'zebra') {
        const ro = rozborPrurezu(p, dr, rMin, true);
        if (ro.dno < 1.2) {
          const kz = Math.min(1, rMin / (p.prurez.prumer / 2));
          let d = Math.ceil(p.prurez.prumer);
          for (; d < 80; d++) if (rozborPrurezu(p, dr, d / 2 * kz, true).dno >= 1.6) break;
          hl('chyba', `Mezi dny obou drážek zbývá jen ${fmt(Math.max(0, ro.dno), 2)} mm (jazyk Ø ${fmt(2 * rMin, 1)}) – na dvě drážky je tenký. Zvětšete průměr.`, 'prurez.prumer',
            { text: `Průměr ${fmt(d, 0)} mm`, pole: 'prurez.prumer', hodnota: d });
        }
      }
      const spicky = sit.cesty.filter(c => c.otocka);
      for (const c of spicky) {
        if (c.rOtockyMin > 0 && c.rHeadPotreba >= 6 * Math.max(c.rTip, 2) - 0.3) {
          hl('chyba', `Otočka přes špičku (${c.jmeno}) nevyjde: ${NAZVY.zdroj[z.druh]} se musí ohnout naplocho přes svítící plochu na R ≥ ${fmt(c.rOtockyMin, 0)} mm. Použijte jednu drážku nebo ohebnější zdroj.`, 'zdroj.vedeni',
            { text: 'Jedna drážka', pole: 'zdroj.vedeni', hodnota: 'jedna' });
          break;
        }
        if (z.hlava > 0 && c.rOtocky < c.rOtockyMin - 1e-6) {
          hl('chyba', `Hlava R ${fmt(c.rHead, 1)} mm je na otočku malá – zdroj by se ohnul na R ${fmt(c.rOtocky, 1)} mm (min. ${fmt(c.rOtockyMin, 1)} mm).`, 'zdroj.hlava',
            { text: `Hlava R ${fmt(Math.ceil(c.rHeadPotreba * 2) / 2, 1)} mm`, pole: 'zdroj.hlava', hodnota: Math.ceil(c.rHeadPotreba * 2) / 2 });
          break;
        }
        if (c.rHead > 2.2 * c.rTip) {
          const zu = Math.min(MEZE['prurez.zuzeni'][1], Math.ceil(p.prurez.zuzeni * c.rHead / (1.8 * c.rTip) * 20) / 20);
          hl('chyba', `${cap(c.jmeno)}: špička je na otočku tenká – hlava by musela mít Ø ${fmt(2 * c.rHead, 1)} mm, špička má jen Ø ${fmt(2 * c.rTip, 1)} mm.`, 'prurez.zuzeni',
            { text: `Zúžení ${fmt(zu, 2)}`, pole: 'prurez.zuzeni', hodnota: zu });
          break;
        }
      }
      const s0 = spicky[0];
      if (s0 && s0.rHead > s0.rTip + 0.3) hl('info', `Špičky jsou rozšířené na hlavu Ø ${fmt(2 * s0.rHead, 1)} mm – otočka zdroje R ${fmt(s0.rOtocky, 1)} mm (min. ${fmt(s0.rOtockyMin, 1)} mm).`, 'zdroj.hlava');
      for (let i = 0; i < spicky.length; i++) for (let j = i + 1; j < spicky.length; j++) {
        const a = spicky[i], b = spicky[j], d = len(sub(a.P[a.P.length - 1], b.P[b.P.length - 1]));
        if (d < a.rHead + b.rHead + 1.5) { hl('varovani', `Hlavy otoček (${a.jmeno}, ${b.jmeno}) se dotýkají – drážky by se zakryly. Uberte jazyk nebo rozevřete tvar.`, 'tvar.vetve'); i = spicky.length; break; }
      }
      if (sit.cesty.some(c => c.obe && !c.otocka && c.konec === 'kopule')) hl('info', 'Na rozvětvení pásky z obou stran nepřejdou – každá strana větve je samostatný úsek s vodiči drážkou.');
    }
    if (z.druh === 'filament' && z.tunel) hl('info', 'Vlákno do tunelu se protahuje od paty – tunel tiskněte hladký (bez švů) a vlákno navlékejte s mastkem.', 'zdroj.tunel');
    if (dr.typ === 'U' && z.zapusteni < 0 && dr.zamek) hl('info', 'Se zacvaknutím je zdroj vždy zapuštěný pod přesahem okrajů.', 'zdroj.zamek');
    // trasa: průnik sama se sebou a ostré ohyby
    for (const c of sit.cesty) {
      const ros = osyPrurezu(p, 1), plo = Math.max(ros.rx, ros.ry * (p.prurez.tvar === 'kapka' ? 1.6 : 1));   // průřez může být širší než r (elipsa, kapka)
      const rv = Math.max(c.r0, c.r1, polomerCesty(c, c.L / 2), c.rHead || 0) * plo + (c.svetlo && dr.typ === 'zebra' ? dr.hUchytky : 0);
      const b = blizkostCesty(c.P, c.S, Math.PI * rv * 1.5);
      // oprava: průměr, při kterém by se trasa minula / ohyb nezvrásnil (poměr k zadanému průměru dole)
      const rmax = Math.max(c.r0, c.r1, polomerCesty(c, c.L / 2)), mer = p.prurez.prumer / 2 / rmax;
      const navrhD = x => { const d = Math.floor(2 * x * mer * 2) / 2; return d >= MEZE['prurez.prumer'][0] && d < p.prurez.prumer ? { text: `Průměr ${fmt(d, 1)} mm`, pole: 'prurez.prumer', hodnota: d } : undefined; };
      if (b.min < 2 * rv + 0.4) hl('chyba', `${cap(c.jmeno)}: trasa se sama protíná (odstup ${fmt(b.min, 1)} mm, potřeba ${fmt(2 * rv + 0.4, 1)}) – změňte tvar nebo zmenšete průměr.`, 'tvar.sirka',
        navrhD((b.min - 0.8) / 2 / plo - (c.svetlo && dr.typ === 'zebra' ? dr.hUchytky : 0)));
      const kr = krivosti(c);
      let horsi = 0;
      for (let i = 0; i < kr.length; i++) horsi = Math.max(horsi, kr[i].k * (polomerCesty(c, c.S[i]) * plo + (c.svetlo && dr.typ === 'zebra' ? dr.hUchytky : 0)));
      const kmax = Math.max(...kr.map(x => x.k));
      if (horsi > 0.85) hl('chyba', `${cap(c.jmeno)}: ohyb skoro tak ostrý jako poloměr průřezu – síť by se zvrásnila. Zvětšete šířku / výšku nebo zmenšete průměr.`, 'prurez.prumer',
        navrhD(0.6 / kmax / plo - (c.svetlo && dr.typ === 'zebra' ? dr.hUchytky : 0)));
      else if (horsi > 0.62) hl('varovani', `${cap(c.jmeno)}: ostrý ohyb (poloměr jen ${fmt(1 / Math.max(...krivosti(c).map(x => x.k)), 0)} mm) – vnitřní strana bude zmačkaná. Zmenšete průměr průřezu nebo zjemněte tvar.`, 'prurez.prumer');
      if (c.L < 3 * c.r0) hl('varovani', `${cap(c.jmeno)} je velmi krátká.`, 'tvar.vyska');
    }
    // strom s příliš mnoha větvemi: stavba by trvala desítky sekund (zamrzlá stránka) a větve by se překrývaly
    const MAX_CEST = 121;
    if (sit.cesty.length > MAX_CEST) {
      const op = t.patra > 1 ? { text: `Pater ${t.patra - 1}`, pole: 'tvar.patra', hodnota: t.patra - 1 } : undefined;
      hl('chyba', `Lampa by měla ${sit.cesty.length - 1} větví (nejvýš ${MAX_CEST - 1}) – model by se stavěl desítky sekund a větve by se překrývaly. Uberte patro nebo větve.`, 'tvar.patra', op);
    }
    // drážka zakrytá jinou cestou (vnořené smyčky kapky, husté větve stromu): zdroj světla by tam nešlo položit
    if (sit.cesty.length <= MAX_CEST) {
      const zak = zakryteDrazky(sit, p, dr);
      const kde = zak.a, kdo = zak.b, delka = fmt(zak.L, 0);
      if (zak.L > 4) hl(zak.podil > 0.3 ? 'chyba' : 'varovani', `Drážka (${kde}) je v délce ${delka} mm zakrytá: ${kdo} se jí dotýká nebo ji prostupuje a zdroj světla tam nepůjde položit. Rozevřete tvar (větší šířka) nebo uberte větve / smyčky.`, t.druh === 'strom' ? 'tvar.vetve' : 'tvar.sirka');
    }
    // ohyb zdroje světla vůči drážce
    const sv = sit.cesty.filter(c => c.svetlo);
    if (sv.length && z.druh !== 'retez') {
      let horsiU = 0, horsiV = 0;
      for (const c of sv) {
        const kr = krivosti(c);
        for (let i = 0; i < kr.length; i++) {
          if (c.S[i] < c.sSvetla0 || c.S[i] > c.sSvetla1) continue;
          horsiU = Math.max(horsiU, kr[i].kU); horsiV = Math.max(horsiV, kr[i].kV);
        }
      }
      // pásek: naplocho = křivost ve směru drážky (U), do boku = V; neon „bok“: v rovině svítící plochy = V; filament: oba
      let rHlavni, rJiny, kHl, kJi, nazHl, nazJi;
      if (z.druh === 'pasek') { rHlavni = z.rmin; rJiny = z.rminJiny; kHl = horsiU; kJi = horsiV; nazHl = 'naplocho'; nazJi = 'do boku (v rovině pásku)'; }
      else if (z.druh === 'neon') {
        if (z.ohyb === 'bok') { rHlavni = z.rmin; rJiny = z.rminJiny; kHl = horsiV; kJi = horsiU; nazHl = 'do boku'; nazJi = 'naplocho (přes svítící plochu)'; }
        else { rHlavni = z.rmin; rJiny = z.rminJiny; kHl = horsiU; kJi = horsiV; nazHl = 'naplocho'; nazJi = 'do boku'; }
      } else { rHlavni = z.rmin; rJiny = z.rmin; kHl = Math.hypot(horsiU, horsiV); kJi = 0; nazHl = 'ohyb'; nazJi = ''; }
      const nejOr = nejlepsiOrientace(z);
      if (kHl > 1e-9 && 1 / kHl < rHlavni) hl('chyba', `${NAZVY.zdroj[z.druh]} by se musel ohnout ${nazHl} na poloměr ${fmt(1 / kHl, 0)} mm, dovoleno je ${fmt(rHlavni, 0)} mm.`, 'tvar.sirka');
      if (kJi > 1e-9 && 1 / kJi < rJiny) {
        const zk = z.druh === 'pasek' && p.tvar.zkrouceni !== 0;
        const smer = NAZVY.orientace[nejOr];   // text opravy bez dvou parametrů za sebou – i18n vzor „Drážka {a}{b}“ by pohltil každý text začínající „Drážka “
        const op = p.prurez.orientace !== nejOr || zk ? { text: zk ? `Natočit drážku: ${smer}, bez zkroucení` : `Natočit drážku: ${smer}`, zmeny: Object.assign({ 'prurez.orientace': nejOr }, zk ? { 'tvar.zkrouceni': 0 } : {}) } : undefined;
        hl(1 / kJi < rJiny / 3 ? 'chyba' : 'varovani', `${NAZVY.zdroj[z.druh]} by se musel ohnout ${nazJi} na poloměr ${fmt(1 / kJi, 0)} mm (dovoleno ${fmt(rJiny, 0)} mm) – natočte drážku jinak nebo zvolte ohebnější zdroj.`, 'prurez.orientace', op);
      }
    }
    // větve, které vycházejí do drážky rodiče
    for (const c of sit.cesty) {
      if (!c.rodic || c.druh === 'vetev') continue;
      const rod = sit.cesty[c.rodic.cesta];
      if (!rod || !rod.svetlo) continue;
      const f = c.rodic.s !== undefined ? vDelce(rod, c.rodic.s) : vDelce(rod, 0);
      const smer = norm(kolmo(sub(c.P[Math.min(c.P.length - 1, 8)], c.P[0]), f.T));
      if (dot(smer, f.U) > 0.45 || (rod.obe && dot(smer, f.U) < -0.45)) hl('varovani', `${cap(c.jmeno)} vychází přímo do drážky (${rod.jmeno}) – zdroj světla tam nepůjde položit. Natočte drážku.`, 'prurez.natoceni');
    }
    if (t.druh === 'strom' && sv.length > 1 && dr.typ !== 'zebra' && z.rezerva < 0.6) hl('info', `Vodiče z větví vedou drážkou kmene pod zdrojem – nastavte rezervu pro vodiče (např. 1 mm).`, 'zdroj.rezerva',
      { text: 'Rezerva 1 mm', pole: 'zdroj.rezerva', hodnota: 1 });
    if (p.elektro.pruchod === 'pasek' && (z.druh === 'pasek' || z.druh === 'neon') && z.vyskaSterbiny > 0) {
      const auto = z.vyska + z.vule + 0.3;
      if (z.vyskaSterbiny < z.vyska + 0.1) hl('varovani', `Štěrbina v patě (${fmt(z.vyskaSterbiny, 1)} mm) je nižší než zdroj (${fmt(z.vyska, 1)} mm) – zdroj jí neprojde.`, 'zdroj.vyskaSterbiny',
        { text: 'Výška štěrbiny automaticky', pole: 'zdroj.vyskaSterbiny', hodnota: 0 });
      else if (z.vyskaSterbiny > auto + 0.05) hl('info', `Štěrbina v patě má vlastní výšku ${fmt(z.vyskaSterbiny, 1)} mm (podle výšky zdroje by měla ${fmt(auto, 1)} mm) – ověřte vzorkem Pata a hrdlo.`, 'zdroj.vyskaSterbiny');
    }
    const tenke = sit.cesty.filter(c => c.druh === 'vetev' && !c.svetlo);
    if (tenke.length) hl('info', `${tenke.length} tenkých větví je bez drážky.`);
    // podstava vs. paty
    const paty = sit.paty, Rb = ps.prumer / 2;
    for (const pa of paty) {
      const rr = Math.hypot(pa.P[0], pa.P[1]) + pa.r;
      const lim = ps.tvar === 'elipsa' || ps.tvar === 'oblazek' ? Rb * Math.min(1, ps.pomer) : Rb * (ps.tvar === 'koreny' ? 0.85 : 1);
      if (rr > lim - ps.stena - 6) { hl('chyba', `Pata lampy (${fmt(rr, 0)} mm od středu) přesahuje podstavu – zvětšete podstavu.`, 'podstava.prumer', { text: `Podstava Ø ${fmt(Math.ceil((rr + ps.stena + 14) * 2 / Math.min(1, ps.tvar === 'elipsa' || ps.tvar === 'oblazek' ? ps.pomer : 1) / 5) * 5, 0)}`, pole: 'podstava.prumer', hodnota: Math.ceil((rr + ps.stena + 14) * 2 / Math.min(1, ps.tvar === 'elipsa' || ps.tvar === 'oblazek' ? ps.pomer : 1) / 5) * 5 }); break; }
    }
    if (ps.strop + ps.zakotveni > ps.vyska - p.viko.tloustka - 3) hl('chyba', 'Podstava je na zakotvení paty příliš nízká.', 'podstava.vyska', { text: `Výška ${fmt(ps.strop + ps.zakotveni + p.viko.tloustka + 6, 0)} mm`, pole: 'podstava.vyska', hodnota: ps.strop + ps.zakotveni + p.viko.tloustka + 6 });
    if (ps.hrana > ps.vyska - p.viko.tloustka - 2) hl('varovani', 'Zaoblení horní hrany je vyšší než podstava.', 'podstava.hrana');
    const vys = t.vyska + ps.vyska, sir = ps.prumer * (ps.tvar === 'elipsa' || ps.tvar === 'oblazek' ? Math.sqrt(ps.pomer) : 1);
    if (vys / sir > 3.2) hl('info', `Štíhlá lampa (výška ${fmt(vys / sir, 1)} × průměr podstavy) – sledujte stabilitu.`, 'podstava.prumer');
    if (z.druh === 'pasek' && z.krok > 0) {
      const krat = sv.filter(c => c.sSvetla1 - c.sSvetla0 < z.krok);
      if (krat.length) hl('varovani', `${krat.length} úsek(y) světla jsou kratší než krok střihu pásku (${fmt(z.krok, 0)} mm).`, 'zdroj.krok');
    }
    if (p.elektro.vypinac !== 'zadny' && VYPINACE[p.elektro.vypinac].misto === 'bok' && ps.stena > (VYPINACE[p.elektro.vypinac].panel || 3)) hl('varovani', `Kolébkový vypínač drží v panelu do ~${fmt(VYPINACE[p.elektro.vypinac].panel || 3, 1)} mm, stěna má ${fmt(ps.stena, 1)} mm.`, 'podstava.stena');
    if (t.druh === 'uzel' && gcd(t.p, t.q) !== 1) hl('chyba', `Torusový uzel potřebuje nesoudělná čísla p, q (teď ${t.p}, ${t.q}) – jinak vzniknou oddělené smyčky.`, 'tvar.q', { text: `q = ${t.q + 1}`, pole: 'tvar.q', hodnota: t.q + 1 });
    return H;
  }
  /** Nejdelší úsek čáry světla, který leží uvnitř jiné cesty (kromě rodiče, vlastních odboček a příček DNA, které se
      do pramenů napojují záměrně); u odboček se nepočítá prvních 2,5 r rodiče (rozvětvení). Vrací {L, podil, a, b}. */
  function zakryteDrazky(sit, p, dr) {
    const C = sit.cesty;
    const boxy = C.map(c => {
      const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (const q of c.P) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], q[k]); b[k + 3] = Math.max(b[k + 3], q[k]); }
      return { b, r: Math.max(c.r0, c.r1, polomerCesty(c, c.L / 2), c.rHead || 0) * 1.6 };
    });
    let nej = { L: 0, podil: 0 };
    C.forEach((a, ia) => {
      if (!a.svetlo) return;
      const rod = a.rodic ? C[a.rodic.cesta] : null, od = rod ? 2.5 * polomerCesty(rod, rod.L) : 0;
      for (const car of caryCesty(a, p, dr, 1.5)) {
        let L = 0, kdo = '';
        for (let i = 1; i < car.body.length; i++) {
          const q = car.body[i];
          if (q.s < a.sSvetla0 + od) continue;
          for (let ib = 0; ib < C.length; ib++) {
            const b = C[ib];
            if (ib === ia || b === rod || b.druh === 'pricka' || (b.rodic && b.rodic.cesta === ia)) continue;
            const bx = boxy[ib];
            if (q.P.some((x, k) => x < bx.b[k] - bx.r || x > bx.b[k + 3] + bx.r)) continue;
            let m = Infinity, sb = 0;
            for (let j = 0; j < b.P.length; j++) { const d = len(sub(b.P[j], q.P)); if (d < m) { m = d; sb = b.S[j]; } }
            if (m < polomerCesty(b, sb) - 0.2) { L += len(sub(q.P, car.body[i - 1].P)); kdo = b.jmeno; break; }
          }
        }
        if (L > nej.L) nej = { L, podil: L / Math.max(1, car.L), a: a.jmeno + (car.strana ? ` ${car.strana}` : ''), b: kdo };
      }
    });
    return nej;
  }
  const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));
  const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);

  /** Barva světla (Kelvin → RGB 0–1, přibližně podle T. Hellanda) nebo vlastní RGB. */
  function barvaSvetla(p) {
    const z = p.zdroj;
    if (z.barva === 'rgb') return [1, 3, 5].map(i => parseInt(z.rgb.slice(i, i + 2), 16) / 255);
    const k = TEPLOTY[z.barva] / 100;
    const r = k <= 66 ? 255 : 329.698727446 * Math.pow(k - 60, -0.1332047592);
    const g = k <= 66 ? 99.4708025861 * Math.log(k) - 161.1195681661 : 288.1221695283 * Math.pow(k - 60, -0.0755148492);
    const b = k >= 66 ? 255 : k <= 19 ? 0 : 138.5177312231 * Math.log(k - 10) - 305.0447927307;
    return [r, g, b].map(x => mezi(x, 0, 255) / 255);
  }

  const API = {
    maDifuzor, vetraniEf, hloubkaHrdla, tlakVyplne, zarezRozmery, RADY_KALIBRACE, radyKalibrace, navodKalibrace, pouzijKalibraci, prurezVDelce, OTVOR, MEZE_OTVORU, MAX_OTVORU, normOtvory, normBody, krivkaBodu, JAZYK, MEZE_JAZYKU, normJazyky,
    DATUM_DB, SVETLA, DRUHY_SVETLA, MATERIALY, BARVY, PLNIVA, VYPINACE, STMIVACE, NAZVY, TEPLOTY, VYCHOZI, MEZE, VYCTY, PREDVOLBY,
    normalizuj, nastavTyp, nejlepsiOrientace, predvolba, ulozProjekt, nactiProjekt, popis, typyDruhu,
    drazka, prurez, prurezObe, rozborPrurezu, caryCesty, minOtocka, otockaPri, sitObe, obrysBod, osyPrurezu, cesty, dokonciCesty, ramce, vDelce, polomer: polomerCesty, prevzorkuj, hermite,
    sitCesty, sitZPrstencu, prstence, trianguluj, caraSvetla, krivosti, blizkostCesty, zakryteDrazky, kontroly, barvaSvetla, rng, sum, gcd,
    vec: { sub, add, mul, dot, cross, len, norm, lerp3, kolmo, otoc, smooth, mezi },
    fmt, kopie, vezmi: G3D.vezmi, poloz: G3D.poloz,
  };
  if (uzel) module.exports = API; else window.ORL = API;
})();
