/* Kamenný pán – všechny herní konstanty na jednom místě.
   Jednotky: délka 1 = 1 buňka = 2 m, čas v sekundách hry (den = 60 s), práce v „člověkosekundách“. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const D = H.DATA = {};

  D.VERZE = 1;                 // verze uložené hry (převody viz hra.js → prevod)
  D.N = 112;                   // buněk na stranu mapy
  D.DT = 0.1;                  // krok simulace
  D.DEN = 60; D.OBDOBI = 5; D.ROK = 20;
  D.OBDOBI_NAZVY = ['jaro', 'léto', 'podzim', 'zima'];
  D.NOC_OD = 0.82; D.NOC_DO = 0.08;   // část dne, kdy lidé spí

  /* ---------- suroviny ---------- */
  D.SUROVINY = {
    drevo:  { nazev: 'Dřevo',  ikona: '🪵', cena: 0.8,  druh: 'mat' },
    kamen:  { nazev: 'Kámen',  ikona: '🪨', cena: 1.2,  druh: 'mat' },
    vapno:  { nazev: 'Vápno',  ikona: '🧱', cena: 2.2,  druh: 'mat' },
    zelezo: { nazev: 'Železo', ikona: '⛓️', cena: 4,    druh: 'mat' },
    jidlo:  { nazev: 'Jídlo',  ikona: '🍞', cena: 1,    druh: 'jidlo' },
    zbrane: { nazev: 'Zbraně', ikona: '⚔️', cena: 10,   druh: 'zbroj' },
    sipy:   { nazev: 'Šípy',   ikona: '🏹', cena: 0.35, druh: 'zbroj' }
  };
  D.NOSNOST = { drevo: 6, kamen: 5, vapno: 6, zelezo: 4, jidlo: 10, zbrane: 5, sipy: 40 };

  /* ---------- hradby ----------
     vyska a tloustka v buňkách; ceny na jednotku objemu (délka × výška × tloušťka) */
  D.MATERIALY = {
    drevo: { nazev: 'Palisáda',     pevnost: 1.7, cena: { drevo: 1.5 },             prace: 3.2, hori: 1,  opotrebeni: 1.5,  malta: false, role: 'tesar' },
    lomovy: { nazev: 'Lomový kámen', pevnost: 1.6,  cena: { kamen: 1.7, vapno: 0.45 }, prace: 9,   hori: 0,  opotrebeni: 0.7,  malta: true, role: 'zednik' },
    kvadry: { nazev: 'Kvádry',       pevnost: 2.6,  cena: { kamen: 2.4, vapno: 0.55 }, prace: 15,  hori: 0,  opotrebeni: 0.35, malta: true, role: 'zednik', mistr: 'kamenik' }
  };
  D.ZED = {
    vysky: { drevo: [1.5, 2, 2.5], lomovy: [2, 3, 4], kvadry: [3, 4, 5] },
    tloustky: { drevo: [0.5], lomovy: [0.8, 1.1, 1.5], kvadry: [1, 1.4, 1.8] },
    dilek: 4,                       // nejdelší díl
    pevnost: 100, expV: 0.6, expT: 1.2,
    ochozOd: 1.5                    // od této výšky má zeď ochoz
  };
  // doplňky dílu hradeb (kusem na díl nebo věž)
  D.DOPLNKY = {
    schody:    { nazev: 'Schody na ochoz', ikona: '🪜', cena: { drevo: 6 }, prace: 18, na: ['zed'], popis: 'Obránci se přes ně dostanou na ochoz. Bez přístupu je hradba prázdná.' },
    cimburi:   { nazev: 'Cimbuří', ikona: '🏰', cena: { kamen: 5, vapno: 1 }, cenaDrevo: { drevo: 5 }, prace: 30, na: ['zed', 'brana', 'vez'], popis: 'Kryje obránce před střelami: zásahy o polovinu méně často.' },
    podsebiti: { nazev: 'Podsebití', ikona: '🫗', cena: { drevo: 6, kamen: 5, vapno: 1 }, prace: 55, na: ['zed', 'brana', 'vez'], mistr: 'kamenik', jenKamen: true, popis: 'Obránci zasáhnou i nepřítele přímo u paty zdi.' },
    most:      { nazev: 'Padací most', ikona: '🌉', cena: { drevo: 14, zelezo: 3 }, prace: 60, na: ['brana'], popis: 'Přes příkop se jde jen při spuštěném mostě. Beranidlo bez zasypání příkopu k bráně nedojede.' },
    mriz:      { nazev: 'Padací mříž', ikona: '▦', cena: { zelezo: 8 }, prace: 45, na: ['brana'], popis: 'Brána vydrží o 60 % víc.' },
    balista:   { nazev: 'Balista', ikona: '🎯', cena: { drevo: 14, zelezo: 6 }, prace: 90, na: ['vez'], budova: 'dilna', popis: 'Ničí obléhací stroje na dálku. Potřebuje tesařskou dílnu a posádku ve věži.' }
  };
  D.PRIKOP = { cena: {}, prace: 7, nazev: 'Příkop' };           // na buňku
  D.CESTA = { cena: {}, prace: 1.6, nazev: 'Cesta' };

  D.VEZE = {
    drevena:  { nazev: 'Dřevěná věž',    ikona: '🗼', mat: 'drevo',  r: 1.3, vyska: 4,   cena: { drevo: 34 }, prace: 110, pevnost: 95, mist: 4 },
    hranata:  { nazev: 'Hranatá věž',    ikona: '🏯', mat: 'lomovy', r: 1.5, vyska: 5.5, cena: { kamen: 60, vapno: 15, drevo: 10 }, prace: 420, pevnost: 420, mist: 6 },
    okrouhla: { nazev: 'Okrouhlá věž',   ikona: '🛡️', mat: 'kvadry', r: 1.6, vyska: 6.5, cena: { kamen: 95, vapno: 24, drevo: 12 }, prace: 720, pevnost: 760, mist: 7, mistr: 'kamenik', protiStrojum: 0.7 }
  };
  D.BRANA = {
    drevo:  { cena: { drevo: 14 }, prace: 50, pevnost: 70, vyskaPlus: 0.8 },
    lomovy: { cena: { kamen: 26, vapno: 7, drevo: 10, zelezo: 2 }, prace: 210, pevnost: 230, vyskaPlus: 1.4 },
    kvadry: { cena: { kamen: 40, vapno: 10, drevo: 12, zelezo: 4 }, prace: 330, pevnost: 360, vyskaPlus: 1.6 }
  };

  /* ---------- budovy ---------- w × h buněk; luzka = kolik lidí tu spí; sklad = kapacita podle druhu */
  D.BUDOVY = {
    tvrz:     { nazev: 'Dřevěná tvrz', ikona: '🏠', w: 4, h: 4, mat: 'drevo', cena: { drevo: 60 }, prace: 260, pevnost: 700, luzka: 12, sklad: { mat: 160, jidlo: 200, zbroj: 260 }, skupina: 'zadna', opotrebeni: 0.6,
      popis: 'Srdce hradu. Když ji nepřítel udrží, hrad padl.' },
    palac:    { nazev: 'Palác', ikona: '🏛️', w: 5, h: 4, mat: 'lomovy', cena: { kamen: 80, vapno: 20, drevo: 40 }, prace: 620, pevnost: 380, luzka: 12, sklad: { jidlo: 80 }, skupina: 'zivot',
      popis: 'Kamenné sídlo pána. Zvedá spokojenost, umožní hostit panovníka a přilákat mistry.', spokojenost: 5, jediny: true },
    domek:    { nazev: 'Domek', ikona: '🛖', w: 3, h: 2, mat: 'drevo', cena: { drevo: 16 }, prace: 60, pevnost: 45, luzka: 4, skupina: 'zivot', popis: 'Bydlení pro čtyři lidi. V zimě se v něm topí dřevem.' },
    kasarna:  { nazev: 'Kasárna', ikona: '🛏️', w: 4, h: 3, mat: 'drevo', cena: { drevo: 30, kamen: 10 }, prace: 160, pevnost: 90, luzka: 10, skupina: 'obrana', popis: 'Deset lůžek. Vojáci tu cvičí a rychleji se učí.', vycvik: 1 },
    studna:   { nazev: 'Studna', ikona: '🪣', w: 2, h: 2, mat: 'lomovy', cena: { kamen: 12, drevo: 4 }, prace: 120, pevnost: 60, voda: 34, skupina: 'zivot', opotrebeni: 1.2, popis: 'Voda i při obléhání. Na vysoké skále se kope dlouho. Zanedbaná studna šíří nemoci.' },
    cisterna: { nazev: 'Cisterna', ikona: '💧', w: 2, h: 2, mat: 'lomovy', cena: { kamen: 16, vapno: 5 }, prace: 90, pevnost: 60, cisterna: 140, skupina: 'zivot', popis: 'Sbírá dešťovou vodu. Zásoba 140 dávek pro obležení.' },
    sypka:    { nazev: 'Sýpka', ikona: '🌾', w: 3, h: 3, mat: 'drevo', cena: { drevo: 26 }, prace: 110, pevnost: 60, sklad: { jidlo: 420 }, skupina: 'zasoby', kazi: 0.35, popis: 'Sucho pro obilí: jídlo se kazí třikrát pomaleji. S děravou střechou se kazí rychle.' },
    sklep:    { nazev: 'Sklep', ikona: '🕳️', w: 2, h: 2, mat: 'lomovy', cena: { kamen: 20, vapno: 4, drevo: 4 }, prace: 150, pevnost: 200, sklad: { jidlo: 160 }, skupina: 'zasoby', kazi: 0.25, nehori: true, popis: 'Chladný a ohnivzdorný sklad jídla. Lupiči ho nevykradou.', skryty: true },
    sklad:    { nazev: 'Sklad', ikona: '📦', w: 3, h: 3, mat: 'drevo', cena: { drevo: 14 }, prace: 55, pevnost: 45, sklad: { mat: 320 }, skupina: 'zasoby', popis: 'Stavební materiál. Stavte ho blízko stavby, ušetří chůzi.' },
    zbrojnice:{ nazev: 'Zbrojnice', ikona: '⚔️', w: 3, h: 2, mat: 'drevo', cena: { drevo: 20, kamen: 8, zelezo: 2 }, prace: 120, pevnost: 80, sklad: { zbroj: 900 }, skupina: 'obrana', popis: 'Zásoba šípů a zbraní. Vojáci mají o čtvrtinu lepší výzbroj.' },
    kuchyne:  { nazev: 'Kuchyně', ikona: '🍲', w: 2, h: 2, mat: 'drevo', cena: { drevo: 14, kamen: 10 }, prace: 80, pevnost: 50, mist: { kuchar: 1 }, skupina: 'zivot', popis: 'S kuchařem se spotřebuje o 15 % méně jídla a lidé jsou spokojenější.' , jediny: true },
    kaple:    { nazev: 'Kaple', ikona: '⛪', w: 3, h: 4, mat: 'lomovy', cena: { kamen: 40, vapno: 10, drevo: 14 }, prace: 340, pevnost: 200, skupina: 'zivot', spokojenost: 8, jediny: true, popis: 'Útěcha po neštěstí. Láká mistry a poutníky.' },
    lazebna:  { nazev: 'Lazebna', ikona: '🛁', w: 3, h: 2, mat: 'drevo', cena: { drevo: 18, kamen: 8 }, prace: 90, pevnost: 50, mist: { lazebnik: 1 }, skupina: 'zivot', jediny: true, popis: 'Lazebník léčí raněné i nemocné třikrát rychleji.' },
    drevorubna:{ nazev: 'Dřevorubecký tábor', ikona: '🪓', w: 2, h: 2, mat: 'drevo', cena: { drevo: 8 }, prace: 30, pevnost: 30, mist: { drevorubec: 5 }, sklad: { drevo: 90 }, skupina: 'suroviny', potrebuje: 'les', popis: 'Pět dřevorubců kácí okolní les. Stavte u lesa.' },
    lom:      { nazev: 'Kamenolom', ikona: '⛏️', w: 3, h: 3, mat: 'drevo', cena: { drevo: 14 }, prace: 60, pevnost: 40, mist: { lamac: 6 }, sklad: { kamen: 90 }, skupina: 'suroviny', potrebuje: 'skala', popis: 'Šest lamačů láme kámen. Musí stát u skály.' },
    vapenka:  { nazev: 'Vápenka', ikona: '🔥', w: 2, h: 2, mat: 'lomovy', cena: { kamen: 16, drevo: 6 }, prace: 90, pevnost: 60, mist: { vapenik: 2 }, sklad: { vapno: 60 }, vstup: { kamen: 24, drevo: 18 }, skupina: 'suroviny', nehori: true, popis: 'Pálí vápno na maltu z kamene a dřeva. Bez malty se kamenné zdi nestaví.' },
    dul:      { nazev: 'Železný důl', ikona: '⛓️', w: 2, h: 2, mat: 'drevo', cena: { drevo: 24 }, prace: 140, pevnost: 40, mist: { hornik: 4 }, sklad: { zelezo: 50 }, skupina: 'suroviny', potrebuje: 'ruda', popis: 'Železo pro kovárnu. Musí stát na rezavé skále s rudou.' },
    kovarna:  { nazev: 'Kovárna', ikona: '🔨', w: 3, h: 2, mat: 'lomovy', cena: { kamen: 20, drevo: 14, vapno: 3 }, prace: 140, pevnost: 80, mist: { kovar: 2 }, vstup: { zelezo: 12, drevo: 18 }, skupina: 'obrana', popis: 'Kuje zbraně a šípy. Bez nich nenajmete vojáky ani neubráníte hradby.' },
    dilna:    { nazev: 'Tesařská dílna', ikona: '🪚', w: 3, h: 2, mat: 'drevo', cena: { drevo: 24 }, prace: 90, pevnost: 45, skupina: 'zasoby', jediny: true, popis: 'Dřevěné stavby a opravy jdou o třetinu rychleji. Umožní balisty na věžích.' },
    staje:    { nazev: 'Stáje', ikona: '🐎', w: 4, h: 2, mat: 'drevo', cena: { drevo: 28 }, prace: 110, pevnost: 50, skupina: 'obrana', jediny: true, popis: 'Povozy: nosiči uvezou o polovinu víc. Výpad z brány je rychlejší a silnější.' },
    trziste:  { nazev: 'Tržiště', ikona: '⚖️', w: 4, h: 3, mat: 'drevo', cena: { drevo: 20, kamen: 6 }, prace: 90, pevnost: 40, skupina: 'zivot', jediny: true, popis: 'Lepší ceny při obchodu a mýtné od kupců.' },
    pole:     { nazev: 'Pole', ikona: '🌱', w: 5, h: 5, mat: 'zadny', cena: {}, prace: 45, pevnost: 0, mist: { rolnik: 1 }, skupina: 'jidlo', plocha: true, popis: 'Na jaře se osévá, na podzim sklízí. Jeden rolník zvládne dvě pole.' },
    lovci:    { nazev: 'Lovecká chata', ikona: '🏹', w: 2, h: 2, mat: 'drevo', cena: { drevo: 10 }, prace: 35, pevnost: 30, mist: { lovec: 3 }, sklad: { jidlo: 50 }, skupina: 'jidlo', potrebuje: 'les', popis: 'Zvěřina celý rok, v zimě méně. Stavte u lesa, víc chat vedle sebe zvěř vyplaší.' },
    rybari:   { nazev: 'Rybářská chata', ikona: '🐟', w: 2, h: 2, mat: 'drevo', cena: { drevo: 10 }, prace: 35, pevnost: 30, mist: { rybar: 3 }, sklad: { jidlo: 50 }, skupina: 'jidlo', potrebuje: 'voda', popis: 'Ryby z řeky, v zimě jen zpod ledu. Stavte u vody.' }
  };
  D.SKUPINY = { suroviny: 'Suroviny', jidlo: 'Jídlo', zivot: 'Život', zasoby: 'Zásoby', obrana: 'Vojsko' };

  /* ---------- práce ---------- */
  D.ROLE = {
    stavitel:   { nazev: 'Stavitelé',   jeden: 'stavitel',   ikona: '👷', popis: 'Staví a opravují, a když chybí materiál, sami ho donesou.' },
    drevorubec: { nazev: 'Dřevorubci',  jeden: 'dřevorubec', ikona: '🪓', kde: 'drevorubna' },
    lamac:      { nazev: 'Lamači',      jeden: 'lamač',      ikona: '⛏️', kde: 'lom' },
    vapenik:    { nazev: 'Vápeníci',    jeden: 'vápeník',    ikona: '🔥', kde: 'vapenka' },
    hornik:     { nazev: 'Horníci',     jeden: 'horník',     ikona: '⛓️', kde: 'dul' },
    rolnik:     { nazev: 'Rolníci',     jeden: 'rolník',     ikona: '🌾', kde: 'pole' },
    lovec:      { nazev: 'Lovci',       jeden: 'lovec',      ikona: '🦌', kde: 'lovci' },
    rybar:      { nazev: 'Rybáři',      jeden: 'rybář',      ikona: '🐟', kde: 'rybari' },
    kovar:      { nazev: 'Kováři',      jeden: 'kovář',      ikona: '🔨', kde: 'kovarna' },
    kuchar:     { nazev: 'Kuchař',      jeden: 'kuchař',     ikona: '🍲', kde: 'kuchyne' },
    lazebnik:   { nazev: 'Lazebník',    jeden: 'lazebník',   ikona: '🛁', kde: 'lazebna' },
    nosic:      { nazev: 'Nosiči',      jeden: 'nosič',      ikona: '🎒', popis: 'Všichni ostatní. Vozí materiál na stavby a do skladů.' }
  };
  D.VOJACI = {
    strelec:  { nazev: 'Střelci',   jeden: 'střelec',  ikona: '🏹', cena: { zbrane: 1 }, penize: 12, zivot: 60, utok: 7,  obrana: 0.10, dosah: 13, strela: 15, nabiti: 3.0 },
    kopinik:  { nazev: 'Kopiníci',  jeden: 'kopiník',  ikona: '🛡️', cena: { zbrane: 2 }, penize: 14, zivot: 85, utok: 14, obrana: 0.30 }
  };
  D.PRACE = {
    strom: { cas: 9, vynos: 6, doroste: 32 },            // dny do dorostení
    kamen: { cas: 12, vynos: 3 },
    zelezo: { cas: 17, vynos: 2 },
    vapno: { cas: 8, z: { kamen: 1, drevo: 1 }, vynos: 2 },
    zbrane: { cas: 26, z: { zelezo: 2, drevo: 1 }, vynos: 1 },
    sipy: { cas: 18, z: { zelezo: 1, drevo: 3 }, vynos: 40 },
    lov: { cas: 13, vynos: 4 }, ryby: { cas: 13, vynos: 3 },
    pole: { seti: 26, pece: 22, sklizen: 40, vynos: 145 },
    zkusenost: 0.0009                                    // růst dovednosti za sekundu práce
  };
  D.STAVBA = { naJednoho: 60, nejvicLidi: 7, terenPlus: 0.35, stromPlus: 6, kvalitaMin: 0.55 };

  /* ---------- lidé ---------- */
  D.LIDE = {
    rychlost: 2.3, jidlo: 1, voda: 1, dan: [0, 0.3, 0.6, 1.0], danNazvy: ['žádné', 'nízké', 'střední', 'vysoké'], danSpok: [8, 2, -5, -16],
    zold: 0.7, topeni: 0.22, nejvic: 170,
    jmena: ['Jan', 'Petr', 'Václav', 'Ondřej', 'Matěj', 'Vít', 'Jakub', 'Prokop', 'Hynek', 'Bořek', 'Zdeněk', 'Oldřich', 'Mikuláš', 'Řehoř', 'Vavřinec', 'Kryštof', 'Beneš', 'Ctibor', 'Diviš', 'Havel', 'Markéta', 'Anna', 'Kateřina', 'Dorota', 'Ludmila', 'Alžběta', 'Kunhuta', 'Johana', 'Barbora', 'Voršila', 'Zuzana', 'Eliška', 'Anežka', 'Markvart', 'Racek', 'Svatoslav', 'Tomáš', 'Šimon', 'Vojtěch', 'Žofie'],
    privlastky: ['Rychlý', 'Tichý', 'z Podlesí', 'od Brodu', 'Kulhavý', 'Smola', 'Pecka', 'Holub', 'Vrána', 'Kudrna', 'Kopřiva', 'Bílek', 'Sekerka', 'Zoubek', 'Pařez', 'Hrách', 'Kalina', 'Trnka', 'Jedlička', 'Sova', 'Mráz', 'Žito', 'Kvítek', 'Polní', 'Krátký', 'Dlouhý', 'z Mokřin', 'Malina', 'Skála', 'Popel']
  };

  /* ---------- opotřebení a zásoby ---------- */
  D.UDRZBA = {
    zaDen: 0.0052,                                       // základ ztráty stavu za den
    dest: 1.6, mraz: 2.1, strop: 1.0,
    prah: { nizka: 0.45, bezna: 0.7, vysoka: 0.88 },     // kdy se začne opravovat
    cenaOpravy: 0.45,                                    // díl ceny nové stavby za opravu 0 → 1
    praceOpravy: 0.5,
    kazeni: 0.013, kazeniDira: 0.1                       // jídlo za den; u děravé sýpky navíc
  };

  /* ---------- nepřátelé ---------- */
  D.NEPRATELE = {
    lupic:   { nazev: 'lupič',     zivot: 42, utok: 6.5,  obrana: 0.05, rychlost: 2.3 },
    pesak:   { nazev: 'pěšák',     zivot: 72, utok: 12, obrana: 0.22, rychlost: 1.9 },
    zoldner: { nazev: 'žoldnéř',   zivot: 95, utok: 16, obrana: 0.36, rychlost: 1.9 },
    lucistnik:{ nazev: 'lučištník', zivot: 52, utok: 6,  obrana: 0.08, rychlost: 2.0, dosah: 12, strela: 9, nabiti: 3.8 },
    podkopnik:{ nazev: 'podkopník', zivot: 60, utok: 8,  obrana: 0.12, rychlost: 1.8 }
  };
  D.STROJE = {
    zebrik:    { nazev: 'žebřík',        cas: 6 },
    beranidlo: { nazev: 'beranidlo',     zivot: 300, rychlost: 1.0, lidi: 5, sila: 16, cas: 35 },
    vez:       { nazev: 'obléhací věž',  zivot: 480, rychlost: 0.75, lidi: 8, cas: 75 },
    katapult:  { nazev: 'katapult',      zivot: 170, rychlost: 0.8, lidi: 3, sila: 34, dosah: 21, nabiti: 9, cas: 50 }
  };
  // trpelivost = dny obléhání; ustup = při jakých ztrátách se otočí; vystraha = kolik dní předem se o nich ví
  D.VOJSKA = {
    lupici:  { nazev: 'Lupiči', mn: true, koho: 'lupičů', slozeni: { lupic: 1 }, lidi: [6, 26], stroje: {}, trpelivost: 0.8, ustup: 0.42, vystraha: 1.5, vykupne: 3,
      popis: 'Jdou po zásobách, které neleží za hradbou. Na pevnou hradbu si netroufnou, slabou přelezou.' },
    soused:  { nazev: 'Vojsko souseda', koho: 'mužů ze sousedství', slozeni: { pesak: 0.68, lucistnik: 0.32 }, lidi: [16, 62], stroje: { beranidlo: 22, vez: 46 }, trpelivost: 3, ustup: 0.45, vystraha: 3, vykupne: 6,
      popis: 'Žebříky a beranidlo. Hledá nejslabší úsek a odejde, když ho útok stojí polovinu mužů.' },
    zoldneri:{ nazev: 'Žoldnéři', mn: true, koho: 'žoldnéřů', slozeni: { zoldner: 0.66, lucistnik: 0.28, podkopnik: 0.06 }, lidi: [20, 66], stroje: { beranidlo: 22, katapult: 26, vez: 40 }, trpelivost: 3.5, ustup: 0.38, vystraha: 3, vykupne: 5, zaplatitelni: true,
      popis: 'Zkušení, s katapultem a podkopem. Bojují za peníze, takže se dají vyplatit.' },
    kral:    { nazev: 'Královské vojsko', koho: 'mužů královského vojska', slozeni: { zoldner: 0.3, pesak: 0.38, lucistnik: 0.26, podkopnik: 0.06 }, lidi: [40, 96], stroje: { beranidlo: 30, katapult: 30, vez: 40 }, trpelivost: 6, ustup: 0.5, vystraha: 4, vykupne: 9,
      popis: 'Obklíčí hrad a má čas. Nejdřív rozbije zdi, pak zaútočí. Umí i vyhladovět.' }
  };
  D.OBTIZNOST = {
    klid:     { nazev: 'Klidná',  popis: 'Bez útoků, jen stavba a hospodaření.', sila: 0, prvni: 1e9, mezera: 1e9, start: 1.4 },
    lehka:    { nazev: 'Lehká',   popis: 'Slabší nepřátelé a delší mír.', sila: 0.7, prvni: 11, mezera: 1.3, start: 1.25 },
    stredni:  { nazev: 'Střední', popis: 'Hrad bez údržby dlouho nevydrží.', sila: 1, prvni: 9, mezera: 1, start: 1 },
    tezka:    { nazev: 'Těžká',   popis: 'Silní sousedé a málo času.', sila: 1.35, prvni: 7.5, mezera: 0.85, start: 0.85 }
  };
  D.CETNOST = { malo: { nazev: 'zřídka', k: 1.5 }, bezne: { nazev: 'běžně', k: 1 }, casto: { nazev: 'často', k: 0.7 } };

  D.BOJ = {
    tabor: 29,                 // vzdálenost tábora od hradeb
    poplach: 34,               // vzdálenost, při které se zvoní na poplach
    uder: 1.2, zebrikCas: 3.2, // s mezi údery; s na metr výšky (× výška)
    kryti: 0.5, krytiBez: 0.22,
    domobranaZaklad: 4, domobranaNaVojaka: 1,   // bez vojáků, kteří by je vedli, se sedláci na hradbu neodváží
    podkopCas: 85, ohenRust: 0.022, ohenSkoda: 0.016
  };

  /* ---------- mistři: přijdou, když je hrad zajímavý ---------- */
  D.MISTRI = {
    kamenik: { nazev: 'Mistr kameník', ikona: '🧑‍🎨', penize: 80, odemyka: 'kvádrové hradby, okrouhlé věže, podsebití',
      podminky: [['budova', 'kaple', 'stojí kaple'], ['budova', 'palac', 'stojí palác'], ['zdi', 12, 'aspoň 12 kamenných dílů hradeb']] },
    zbrojir: { nazev: 'Mistr zbrojíř', ikona: '🧔', penize: 60, odemyka: 'lepší zbroj: vojáci o 20 % odolnější',
      podminky: [['budova', 'kovarna', 'stojí kovárna'], ['budova', 'zbrojnice', 'stojí zbrojnice'], ['vojaci', 12, 'aspoň 12 vojáků']] },
    lekar:   { nazev: 'Ranhojič', ikona: '⚕️', penize: 45, odemyka: 'ranění umírají o polovinu méně často',
      podminky: [['budova', 'lazebna', 'stojí lazebna'], ['lidi', 35, 'aspoň 35 obyvatel']] }
  };

  D.SOUSEDE = [
    { id: 'vlkov',  nazev: 'pan z Vlkova', vojsko: 'Vojsko pana z Vlkova',  povaha: 'výbojný', vztah: -5,  strana: 0 },
    { id: 'jasena', nazev: 'paní z Jasené', vojsko: 'Vojsko paní z Jasené',  povaha: 'obchodnice', vztah: 15, strana: 1 },
    { id: 'kral',   nazev: 'panovník', vojsko: 'Královské vojsko',     povaha: 'hrdý', vztah: 5, strana: 2 }
  ];

  D.STRANY = ['severní', 'východní', 'jižní', 'západní'];
  D.STRANY1 = ['Severní hradba', 'Východní hradba', 'Jižní hradba', 'Západní hradba', 'Vnitřní hrad'];
  D.ROZKAZY = {
    drzet: { nazev: 'Držet', ikona: '🛡️', popis: 'Střílet a bít se na hradbě.' },
    setrit: { nazev: 'Šetřit šípy', ikona: '🏹', popis: 'Střílet jen zblízka.' },
    ustoupit: { nazev: 'Ustoupit', ikona: '↩️', popis: 'Stáhnout se do nejvnitřnějšího opevnění.' }
  };
})(typeof window !== 'undefined' ? window : globalThis);
