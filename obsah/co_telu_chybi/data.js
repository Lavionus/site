/* Co telu chybí? – oblasti těla, živiny, rizika, krevní testy, kombinace, mýty a zdroje.
   Prosté věty bez HTML, každá je klíčem překladu. Denní dávky EFSA (DRV), horní meze EFSA verze 11 (8/2025); ověřeno 1. 1. 2027. */
(function (g) {
  'use strict';
  const OVERENO = '1. 1. 2027';

  // x, y = bod na postavě v %; strana a v = kde leží popisek
  const OBLASTI = [
    { id: 'vlasy', ikona: '💇', nazev: 'Vlasy', x: 44, y: 6, strana: 'l', v: 4 },
    { id: 'usta', ikona: '👄', nazev: 'Ústa', x: 49, y: 13.9, strana: 'l', v: 14 },
    { id: 'kuze', ikona: '🧴', nazev: 'Kůže', x: 31, y: 38, strana: 'l', v: 30 },
    { id: 'ruce', ikona: '✋', nazev: 'Ruce a nehty', x: 21, y: 50, strana: 'l', v: 60 },
    { id: 'svaly', ikona: '🦴', nazev: 'Svaly a kosti', x: 41, y: 69, strana: 'l', v: 74 },
    { id: 'mysl', ikona: '🧠', nazev: 'Hlava a energie', x: 54, y: 7.5, strana: 'p', v: 4.5 },
    { id: 'oci', ikona: '👁️', nazev: 'Oči', x: 52.3, y: 10.3, strana: 'p', v: 13 },
    { id: 'hrud', ikona: '❤️', nazev: 'Srdce a dech', x: 54, y: 27, strana: 'p', v: 22 },
    { id: 'bricho', ikona: '🍽️', nazev: 'Břicho a chutě', x: 50, y: 41, strana: 'p', v: 33 },
    { id: 'celek', ikona: '🛡️', nazev: 'Celé tělo', x: 57, y: 57, strana: 'p', v: 62 },
    { id: 'nohy', ikona: '🦶', nazev: 'Nohy a chodidla', x: 60, y: 93, strana: 'p', v: 84 }
  ];

  const SILA = [
    { nazev: 'Mýtus', popis: 'Traduje se, ale doložené to není.' },
    { nazev: 'Spíš výjimečně', popis: 'Jen při těžkém nedostatku, nebo jsou důkazy slabé.' },
    { nazev: 'Může přispívat', popis: 'Souvislost je známá, častěji ale bývá jiná příčina.' },
    { nazev: 'Typický příznak', popis: 'Nedostatek tuto potíž prokazatelně působí.' }
  ];
  const CASTOST = { 3: 'V Česku častý nedostatek', 2: 'Nedostatek u ohrožených skupin', 1: 'V Česku vzácný nedostatek' };

  /* dop: [muži, ženy] v jednotce j; cast 3–1 = jak běžný je nedostatek; mez = horní bezpečná dávka (text) */
  const ZIVINY = [
    { id: 'fe', zn: 'Fe', nazev: 'Železo', druh: 'mineral', j: 'mg', dop: [11, 16], dopPozn: 'Ženy po menopauze 11 mg.', cast: 3, mez: 'bezpečně do 40 mg denně; léčebné dávky jen podle odběru',
      kratce: 'Nese kyslík v krvi a pomáhá vyrábět energii.', kdo: ['menstruující a těhotné ženy', 'dárci krve', 'vegetariáni a vegani', 'lidé s celiakií nebo zánětem střev', 'vytrvalostní sportovci'],
      tipy: ['K luštěninám a obilovinám přidejte papriku, kiwi nebo citron. Vitamin C vstřebávání zvyšuje.', 'Kávu a čaj pijte až hodinu po jídle.', 'Z masa se vstřebá lépe než z rostlin.'],
      pozor: 'Neberte ho naslepo. Nadbytek se v těle ukládá a u lidí s hemochromatózou škodí játrům i srdci. Tablety uchovávejte mimo dosah dětí, otrava je životu nebezpečná.', test: 'feritin' },
    { id: 'd', zn: 'D', nazev: 'Vitamin D', druh: 'vitamin', j: 'µg', dop: [15, 15], cast: 3, mez: '100 µg (4000 IU) denně',
      kratce: 'Pomáhá vstřebat vápník, drží kosti a svaly.', kdo: ['v zimě téměř každý v našich zeměpisných šířkách', 'lidé, kteří málo chodí ven nebo se zahalují', 'senioři', 'lidé s tmavou pletí', 'lidé s obezitou nebo nemocí střev'],
      tipy: ['Od dubna do září stačí 10–20 minut denně s odkrytýma rukama a obličejem, nespálit se.', 'Z jídla ho mají dost jen tučné ryby.', '15 µg je 600 IU. Berte ho s jídlem, které obsahuje tuk.'],
      pozor: 'Velké dávky zvyšují vápník v krvi a poškozují ledviny. Nekombinujte několik přípravků s vitaminem D najednou.', test: 'dvit' },
    { id: 'b12', zn: 'B12', nazev: 'Vitamin B12', druh: 'vitamin', j: 'µg', dop: [4, 4], cast: 2, mez: 'není stanovena',
      kratce: 'Chrání nervy a je nutný k tvorbě krve.', kdo: ['vegani bez doplňku', 'lidé nad 65 let', 'kdo dlouho bere metformin nebo léky na snížení žaludeční kyseliny', 'lidé po operaci žaludku', 'lidé s autoimunitním zánětem žaludku'],
      tipy: ['Je jen v živočišných a obohacených potravinách.', 'Chlorella, spirulina ani kvašená zelenina spolehlivým zdrojem nejsou.', 'Vegani ho potřebují doplňovat vždy, zásoby vydrží i několik let a nedostatek přijde nenápadně.'],
      pozor: 'Před odběrem ho nezačínejte brát. Kyselina listová může zakrýt chudokrevnost z nedostatku B12, zatímco nervy se poškozují dál.', test: 'b12' },
    { id: 'b9', zn: 'B9', nazev: 'Folát (kyselina listová)', druh: 'vitamin', j: 'µg', dop: [330, 330], cast: 2, mez: '1000 µg kyseliny listové z doplňků denně',
      kratce: 'Potřebují ho dělící se buňky, krev a vyvíjející se plod.', kdo: ['ženy plánující těhotenství', 'lidé, kteří jedí málo zeleniny a luštěnin', 'lidé s celiakií', 'lidé závislí na alkoholu', 'kdo bere metotrexát nebo některé léky na epilepsii'],
      tipy: ['Zeleninu jezte často syrovou nebo krátce dušenou, vařením ve vodě se folát ztrácí.', 'Při plánování těhotenství se doporučuje 400 µg kyseliny listové denně, aspoň měsíc předem a první tři měsíce.'],
      pozor: 'Berete-li metotrexát nebo léky na epilepsii, doplňujte jen podle lékaře.', test: 'folat' },
    { id: 'mg', zn: 'Mg', nazev: 'Hořčík', druh: 'mineral', j: 'mg', dop: [350, 300], cast: 2, mez: '250 mg z doplňků denně (z jídla bez omezení)',
      kratce: 'Uklidňuje dráždivost nervů a svalů, slouží stovkám enzymů.', kdo: ['kdo bere léky na odvodnění nebo dlouho léky na žaludeční kyselinu', 'lidé závislí na alkoholu', 'lidé s cukrovkou', 'při dlouhém průjmu'],
      tipy: ['Nejvíc ho je v semínkách, ořeších, luštěninách a celozrnných obilovinách.', 'Citrát se vstřebá lépe než oxid, obojí ale ve větší dávce projímá.'],
      pozor: 'Při nemoci ledvin se hromadí. Oddělte ho od antibiotik a léků na štítnou žlázu aspoň o 4 hodiny.', test: 'mineraly' },
    { id: 'zn', zn: 'Zn', nazev: 'Zinek', druh: 'mineral', j: 'mg', dop: [11.7, 9.3], dopPozn: 'Kdo jí převážně celozrnné a luštěniny, potřebuje až 16 mg (muži) a 13 mg (ženy).', cast: 2, mez: '25 mg denně',
      kratce: 'Hojení, imunita, chuť a obnova kůže.', kdo: ['vegani a vegetariáni', 'lidé se zánětem střev', 'lidé závislí na alkoholu', 'senioři', 'po operaci žaludku'],
      tipy: ['Z masa se vstřebá lépe než z obilovin.', 'Kvašení, klíčení a máčení luštěnin vstřebávání zlepší.'],
      pozor: 'Dlouhodobé vysoké dávky způsobují nedostatek mědi, a tím chudokrevnost a poškození nervů.', test: 'zinek' },
    { id: 'ca', zn: 'Ca', nazev: 'Vápník', druh: 'mineral', j: 'mg', dop: [950, 950], dopPozn: 'Do 25 let 1000 mg.', cast: 2, mez: '2500 mg denně celkem',
      kratce: 'Stavba kostí, stah svalů a srážení krve.', kdo: ['kdo nejí mléčné výrobky ani obohacené náhražky', 'ženy po menopauze', 'senioři', 'lidé s celiakií'],
      tipy: ['Rozdělte ho do celého dne, tělo najednou využije asi 500 mg.', 'Rostlinný nápoj kupujte obohacený vápníkem a před nalitím protřepejte.', 'Ze špenátu se vstřebá málo, z kapusty a brokolice dobře.'],
      pozor: 'Vysoké dávky z tablet zvyšují riziko ledvinových kamenů. Oddělte je od železa, antibiotik a léků na štítnou žlázu.', test: 'mineraly' },
    { id: 'i', zn: 'I', nazev: 'Jod', druh: 'mineral', j: 'µg', dop: [150, 150], dopPozn: 'Těhotné a kojící 200 µg.', cast: 2, mez: '600 µg denně',
      kratce: 'Bez něj štítná žláza nevyrobí hormony.', kdo: ['těhotné a kojící ženy', 'vegani', 'kdo nepoužívá jodovanou sůl a nejí ryby ani mléko'],
      tipy: ['Česká jodovaná sůl má 20–34 mg jodu na kilogram, tedy asi 27 µg v jednom gramu.', 'Himálajská a běžná mořská sůl jod téměř nemají.', 'Mléko a vejce patří v Česku k důležitým zdrojům.'],
      pozor: 'Chaluhy mohou obsahovat i mnohonásobek denní dávky. Nadbytek rozhodí štítnou žlázu stejně jako nedostatek.', test: 'tsh' },
    { id: 'omega', zn: 'Ω3', nazev: 'Omega-3 (EPA a DHA)', druh: 'ostatni', j: 'mg', dop: [250, 250], cast: 2, mez: 'z doplňků bezpečně do 5 g denně, srdce ale vysoké dávky nemusí snášet',
      kratce: 'Stavba buněčných blan, mozek, sítnice a cévy.', kdo: ['kdo nejí ryby', 'vegani', 'těhotné a kojící ženy, které potřebují více DHA'],
      tipy: ['Stačí dvě porce ryb týdně, z toho jedna tučná.', 'Lněná semínka, vlašské ořechy a řepkový olej mají rostlinnou formu. Tělo z ní EPA a DHA vyrobí jen málo.', 'Veganskou variantou je olej z mikrořas.'],
      pozor: 'Dávky nad 1 g denně mírně zvyšují riziko fibrilace síní. S léky na ředění krve se poraďte.', test: null },
    { id: 'bilk', zn: '🍗', nazev: 'Bílkoviny', druh: 'ostatni', j: 'g', dop: [66, 54], dopPozn: 'Počítáno pro 80 kg (muž) a 65 kg (žena), základ je 0,83 g na kilogram. Od 65 let se doporučuje kolem 1 g na kilogram.', cast: 2, mez: 'není stanovena; při nemoci ledvin podle lékaře',
      kratce: 'Stavební materiál svalů, kůže, vlasů i protilátek.', kdo: ['senioři', 'lidé po operaci a v rekonvalescenci', 'kdo přísně hubne nebo bere injekce na hubnutí', 'vegani s jednotvárnou stravou'],
      tipy: ['Rozdělte je do všech hlavních jídel po 20–30 g.', 'Luštěniny s obilovinou, třeba čočka s chlebem, se dobře doplňují.'],
      pozor: 'Náhlé otoky a málo bílkoviny v krvi nejsou z jídla, ale nejspíš z ledvin nebo jater.', test: 'bilkrev' },
    { id: 'k', zn: 'K', nazev: 'Draslík', druh: 'mineral', j: 'mg', dop: [3500, 3500], cast: 2, mez: 'není stanovena; tablety jen na předpis',
      kratce: 'Řídí srdeční rytmus, svaly a pomáhá snižovat tlak.', kdo: ['kdo bere léky na odvodnění', 'při zvracení a průjmu', 'kdo jí málo zeleniny, ovoce a brambor'],
      tipy: ['Brambory, luštěniny, rajčata a sušené meruňky ho mají víc než banán.', 'Při vaření ve velkém množství vody se ho velká část ztratí.'],
      pozor: 'Při nemoci ledvin a některých lécích na tlak je nebezpečný nadbytek. Náhradní sůl s draslíkem si předem nechte schválit.', test: 'mineraly' },
    { id: 'voda', zn: 'H₂O', nazev: 'Voda', druh: 'ostatni', j: 'l', dop: [2.5, 2], dopPozn: 'Celkem včetně jídla, které dodá asi pětinu.', cast: 2, mez: 'nepijte litry vody naráz, ředí sodík v krvi',
      kratce: 'Objem krve, chlazení, trávení i bdělost.', kdo: ['senioři, kteří necítí žízeň', 'lidé pracující v horku a sportovci', 'při horečce, zvracení a průjmu'],
      tipy: ['Moč má být světle žlutá. Některé vitaminy B ji barví, pak se tím neřiďte.', 'Počítá se i čaj, káva, polévka a ovoce.'],
      pozor: 'Při srdečním selhání a nemoci ledvin platí příjem tekutin určený lékařem.', test: 'mineraly' },
    { id: 'c', zn: 'C', nazev: 'Vitamin C', druh: 'vitamin', j: 'mg', dop: [110, 95], cast: 1, mez: 'není stanovena; nad 1 g denně průjem a vyšší riziko ledvinových kamenů',
      kratce: 'Kolagen, cévy, hojení a vstřebávání železa.', kdo: ['kdo nejí skoro žádné ovoce a zeleninu', 'kuřáci', 'lidé závislí na alkoholu', 'osamělí senioři'],
      tipy: ['Jedna červená paprika pokryje celý den.', 'Ničí ho dlouhé vaření a stání na vzduchu.'],
      pozor: 'Kdo měl ledvinové kameny nebo má hemochromatózu, neměl by brát velké dávky.', test: null },
    { id: 'a', zn: 'A', nazev: 'Vitamin A', druh: 'vitamin', j: 'µg', dop: [750, 650], cast: 1, mez: '3000 µg hotového vitaminu A (retinolu) denně',
      kratce: 'Vidění za šera, kůže, sliznice a imunita.', kdo: ['lidé s nemocí slinivky, jater nebo střev', 'po operaci zmenšující žaludek'],
      tipy: ['Mrkev, batát a dýni jezte s trochou tuku.', 'Beta-karoten z rostlin předávkování nezpůsobí, jen může zbarvit kůži dooranžova.'],
      pozor: 'V těhotenství nejezte játra a neberte doplňky s retinolem, mohou poškodit plod. Kuřáci nemají brát doplňky s beta-karotenem.', test: 'vita' },
    { id: 'b1', zn: 'B1', nazev: 'Vitamin B1 (thiamin)', druh: 'vitamin', j: 'mg', dop: [1, 0.8], dopPozn: 'Přibližně, potřeba roste s energií v jídle.', cast: 1, mez: 'není stanovena',
      kratce: 'Mění cukry na energii, hlavně pro mozek a srdce.', kdo: ['lidé závislí na alkoholu', 'při dlouhém zvracení, i v těhotenství', 'po operaci žaludku'],
      tipy: ['Dobrým zdrojem je vepřové, luštěniny a celozrnné obiloviny.'],
      pozor: 'Zmatenost, nejistá chůze a poruchy pohybu očí u člověka závislého na alkoholu jsou důvod volat 155.', test: null },
    { id: 'b2', zn: 'B2', nazev: 'Vitamin B2 (riboflavin)', druh: 'vitamin', j: 'mg', dop: [1.6, 1.6], cast: 1, mez: 'není stanovena',
      kratce: 'Energie, sliznice, kůže a oči.', kdo: ['vegani bez obohacených potravin', 'lidé závislí na alkoholu', 'senioři s chudou stravou'],
      tipy: ['Světlo ho ničí, mléko v průhledné láhvi nenechávejte na slunci.'],
      pozor: 'Vysoké dávky barví moč dožluta, je to neškodné.', test: null },
    { id: 'b3', zn: 'B3', nazev: 'Vitamin B3 (niacin)', druh: 'vitamin', j: 'mg', dop: [17, 13], dopPozn: 'Přibližně, včetně toho, co si tělo vyrobí z bílkovin.', cast: 1, mez: '10 mg kyseliny nikotinové, 900 mg nikotinamidu denně',
      kratce: 'Energie buněk, kůže a nervy.', kdo: ['lidé závislí na alkoholu', 'lidé s těžkou podvýživou'],
      tipy: ['Kdo jí dost bílkovin, má ho prakticky vždy dost.'],
      pozor: 'Kyselina nikotinová způsobuje zrudnutí a návaly, ve vysokých dávkách poškozuje játra.', test: null },
    { id: 'b6', zn: 'B6', nazev: 'Vitamin B6', druh: 'vitamin', j: 'mg', dop: [1.7, 1.6], cast: 1, mez: '12 mg denně',
      kratce: 'Zpracování bílkovin, nervy a tvorba krve.', kdo: ['lidé závislí na alkoholu', 'kdo bere isoniazid na tuberkulózu', 'lidé s nemocí ledvin'],
      tipy: ['Brambory, banán, cizrna, ryby a drůbež ho běžně pokryjí.'],
      pozor: 'Dlouhodobé užívání vysokých dávek poškozuje nervy a způsobuje brnění. Sečtěte B6 ze všech doplňků i energetických nápojů.', test: null },
    { id: 'b7', zn: 'B7', nazev: 'Biotin', druh: 'vitamin', j: 'µg', dop: [40, 40], cast: 1, mez: 'není stanovena',
      kratce: 'Zpracování tuků a cukrů, kůže a vlasy.', kdo: ['lidé s vzácnou vrozenou poruchou', 'kdo dlouho jí syrové bílky', 'při léčbě některými léky na epilepsii'],
      tipy: ['Dobrým zdrojem je vejce, játra, ořechy a ovesné vločky.', 'Vejce vařte, syrový bílek biotin váže.'],
      pozor: 'Zkresluje krevní testy štítné žlázy i srdečního troponinu. Před odběrem ho vysaďte podle pokynu lékaře a vždy ho nahlaste.', test: null },
    { id: 'e', zn: 'E', nazev: 'Vitamin E', druh: 'vitamin', j: 'mg', dop: [13, 11], cast: 1, mez: '300 mg denně',
      kratce: 'Chrání tuky v buňkách před poškozením.', kdo: ['lidé s poruchou vstřebávání tuků'],
      tipy: ['Lžíce slunečnicového oleje nebo hrst mandlí dodá velkou část denní dávky.'],
      pozor: 'Vysoké dávky zvyšují riziko krvácení, hlavně s léky na ředění krve.', test: null },
    { id: 'k1', zn: 'K₁', nazev: 'Vitamin K', druh: 'vitamin', j: 'µg', dop: [70, 70], cast: 1, mez: 'není stanovena',
      kratce: 'Srážení krve a bílkoviny kostí.', kdo: ['lidé s poruchou vstřebávání tuků', 'při dlouhé léčbě antibiotiky', 'novorozenci, kteří ho dostávají po porodu'],
      tipy: ['Porce listové zeleniny pokryje několik dní.'],
      pozor: 'Berete-li warfarin, neměňte náhle množství listové zeleniny a doplňky s vitaminem K neberte bez lékaře.', test: 'srazeni' },
    { id: 'se', zn: 'Se', nazev: 'Selen', druh: 'mineral', j: 'µg', dop: [70, 70], cast: 1, mez: '255 µg denně',
      kratce: 'Štítná žláza a ochrana buněk.', kdo: ['lidé s těžkou poruchou vstřebávání', 'při dlouhé umělé výživě'],
      tipy: ['Ryby, vejce a maso stačí.', 'Obsah v para ořeších kolísá až stonásobně, jezte nejvýš jeden až dva denně.'],
      pozor: 'Nadbytek způsobuje padání vlasů, lámání nehtů a česnekový dech.', test: null },
    { id: 'cu', zn: 'Cu', nazev: 'Měď', druh: 'mineral', j: 'mg', dop: [1.6, 1.3], cast: 1, mez: '5 mg denně',
      kratce: 'Tvorba krve, nervy, barva vlasů a kůže.', kdo: ['po operaci zmenšující žaludek', 'kdo dlouho bere vysoké dávky zinku'],
      tipy: ['Ořechy, kakao, luštěniny a houby ji běžně pokryjí.'],
      pozor: 'Při Wilsonově nemoci se měď v těle hromadí a doplňky jsou zakázané.', test: null },
    { id: 'na', zn: 'Na', nazev: 'Sodík (sůl)', druh: 'mineral', j: 'g', dop: [2, 2], dopPozn: 'Bezpečný příjem, odpovídá 5 g soli. Většina lidí v Česku ho výrazně překračuje.', cast: 1, mez: 'čím míň nad 2 g, tím lépe',
      kratce: 'Drží vodu v cévách a přenáší nervové vzruchy.', kdo: ['kdo se hodiny potí a pije jen čistou vodu', 'senioři s léky na odvodnění', 'při silném průjmu a zvracení'],
      tipy: ['Při dlouhém sportu v horku si dejte iontový nápoj nebo slané jídlo.', 'Běžný den sůl přidávat netřeba.'],
      pozor: 'Zmatenost, křeče a bolest hlavy po vypití velkého množství vody jsou důvod volat 155.', test: 'mineraly' }
  ];

  const RIZIKA = [
    { id: 'menstruace', ikona: '🩸', nazev: 'Silná menstruace nebo darování krve', z: { fe: 3 } },
    { id: 'tehotenstvi', ikona: '🤰', nazev: 'Těhotenství, plánování nebo kojení', z: { b9: 3, fe: 2, i: 2, d: 1, omega: 1 }, pozn: 'V těhotenství nic nedoplňujte naslepo a dávky proberte s gynekologem. Kyselinu listovou začněte brát už před otěhotněním.' },
    { id: 'vegan', ikona: '🌱', nazev: 'Veganská strava', z: { b12: 3, i: 2, omega: 2, ca: 1, zn: 1, fe: 1, d: 1, b2: 1 }, pozn: 'Vitamin B12 doplňujte vždy, i když se cítíte dobře.' },
    { id: 'vegetarian', ikona: '🥚', nazev: 'Vegetariánská strava', z: { b12: 2, fe: 1, zn: 1, omega: 1 } },
    { id: 'bezryb', ikona: '🐟', nazev: 'Nejím ryby', z: { omega: 2, d: 1, i: 1 } },
    { id: 'bezmleka', ikona: '🥛', nazev: 'Nejím mléčné výrobky', z: { ca: 2, i: 1, b2: 1 } },
    { id: 'malozeleniny', ikona: '🥦', nazev: 'Jím málo ovoce a zeleniny', z: { c: 2, b9: 2, k: 2, mg: 1, k1: 1 } },
    { id: 'dieta', ikona: '⚖️', nazev: 'Hubnu nebo jím velmi málo', z: { bilk: 2, fe: 1, zn: 1, b1: 1, mg: 1, c: 1 } },
    { id: 'slunce', ikona: '🌥️', nazev: 'Málo slunce (zima, práce uvnitř)', z: { d: 3 } },
    { id: 'vek', ikona: '👵', nazev: 'Je mi 65 nebo víc', z: { d: 2, b12: 2, bilk: 2, voda: 2, ca: 1 } },
    { id: 'pot', ikona: '🏃', nazev: 'Hodně se potím (sport, horko)', z: { voda: 2, na: 2, mg: 1, fe: 1 } },
    { id: 'alkohol', ikona: '🍷', nazev: 'Piju hodně alkoholu', z: { b1: 3, mg: 2, b9: 2, b6: 1, zn: 1, k: 1 } },
    { id: 'koureni', ikona: '🚬', nazev: 'Kouřím', z: { c: 2 } },
    { id: 'streva', ikona: '🌀', nazev: 'Celiakie, Crohnova nemoc nebo jiná nemoc střev', z: { fe: 3, b9: 2, d: 2, b12: 2, ca: 1, zn: 1, mg: 1 } },
    { id: 'bariatrie', ikona: '🏥', nazev: 'Operace žaludku', z: { b12: 3, fe: 3, d: 2, ca: 2, b1: 2, cu: 1, zn: 1, b9: 1, bilk: 2 }, pozn: 'Po operaci žaludku jsou doplňky a pravidelné odběry nutné celý život.' },
    { id: 'metformin', ikona: '💊', nazev: 'Beru metformin na cukrovku', z: { b12: 3 } },
    { id: 'ppi', ikona: '💊', nazev: 'Dlouhodobě beru léky na pálení žáhy (omeprazol a podobné)', z: { mg: 2, b12: 2, fe: 1, ca: 1 } },
    { id: 'diuretika', ikona: '💊', nazev: 'Beru léky na odvodnění', z: { k: 3, mg: 2, na: 2, voda: 1 }, pozn: 'Léky na odvodnění mohou draslík snížit i zvýšit, záleží na druhu. Rozhoduje odběr.' }
  ];

  const TESTY = [
    { id: 'ko', nazev: 'Krevní obraz', co: 'Ukáže chudokrevnost a podle velikosti červených krvinek napoví, zda chybí železo, nebo B12 a folát.', pozor: 'Normální krevní obraz nedostatek železa ani B12 nevylučuje.' },
    { id: 'feritin', nazev: 'Feritin', co: 'Ukazuje zásoby železa. Pod 30 µg/l většinou znamená nedostatek, i když chudokrevnost ještě není.', pozor: 'Při zánětu, infekci a nemoci jater je falešně vyšší. Proto se k němu hodí CRP a saturace transferinu.' },
    { id: 'b12', nazev: 'Vitamin B12', co: 'Pod 133 pmol/l (180 ng/l) je nedostatek pravděpodobný, nad 258 pmol/l (350 ng/l) málo pravděpodobný.', pozor: 'V pásmu mezi tím pomůže kyselina methylmalonová nebo homocystein. Před odběrem B12 neberte.' },
    { id: 'folat', nazev: 'Folát', co: 'Vyšetřuje se spolu s B12 při chudokrevnosti s velkými krvinkami.', pozor: 'Hodnota v séru rychle kolísá podle posledních jídel.' },
    { id: 'tsh', nazev: 'TSH (štítná žláza)', co: 'Základní test štítné žlázy. Vysoké TSH znamená její sníženou funkci.', pozor: 'Biotin z doplňků výsledek zkresluje. Množství jodu v těle se z TSH nepozná.' },
    { id: 'dvit', nazev: 'Vitamin D (25-OH)', co: 'Má smysl při bolestech kostí, osteoporóze, nemoci střev nebo ledvin.', pozor: 'Zdravým dospělým se plošné testování nedoporučuje, stačí běžná dávka v zimě.' },
    { id: 'mineraly', nazev: 'Sodík, draslík, vápník, hořčík', co: 'Důležité při křečích, slabosti a bušení srdce nebo při lécích na odvodnění.', pozor: 'V krvi je jen asi 1 % hořčíku. Normální výsledek nízké zásoby nevyloučí.' },
    { id: 'gly', nazev: 'Glykemie a HbA1c', co: 'Odhalí cukrovku, která stojí za brněním, špatným hojením i častými infekcemi.', pozor: 'HbA1c zkresluje chudokrevnost i nedostatek železa.' },
    { id: 'kreat', nazev: 'Kreatinin a eGFR (ledviny)', co: 'Ukáže, jak ledviny filtrují. Důležité dřív, než začnete brát draslík nebo hořčík.', pozor: 'Ovlivní ho množství svalů, námaha a kreatin z doplňků.' },
    { id: 'jatra', nazev: 'Jaterní testy', co: 'Pomáhají najít příčinu svědění, modřin, otoků a únavy.', pozor: 'Mírně je zvýší i těžký trénink, alkohol a léky.' },
    { id: 'bilkrev', nazev: 'Albumin a celková bílkovina', co: 'Nízká hodnota ukazuje na nemoc ledvin, jater, střev nebo na zánět.', pozor: 'Není to spolehlivý test toho, zda jíte dost bílkovin.' },
    { id: 'crp', nazev: 'CRP (zánět)', co: 'Ukáže zánět a pomůže správně číst feritin.', pozor: 'Po běžné viróze může být ještě týden zvýšené.' },
    { id: 'srazeni', nazev: 'Srážení krve (INR, APTT)', co: 'Patří ke snadným modřinám a krvácení. Nedostatek vitaminu K prodlouží INR.', pozor: 'Nahlaste léky na ředění krve i doplňky.' },
    { id: 'celiakie', nazev: 'Protilátky na celiakii', co: 'Celiakie je častá skrytá příčina nedostatku železa a folátu.', pozor: 'Před odběrem nesmíte držet bezlepkovou dietu, výsledek by byl falešně negativní.' },
    { id: 'zinek', nazev: 'Zinek v séru', co: 'Má smysl jen při podezření, třeba po operaci žaludku nebo při nemoci střev.', pozor: 'Snižuje ho zánět i jídlo před odběrem.' },
    { id: 'vita', nazev: 'Vitamin A v séru', co: 'Jen při nemoci slinivky, jater nebo střev a při šerosleposti.', pozor: 'Klesá až při velmi vyčerpaných zásobách.' },
    { id: 'kyselmoc', nazev: 'Kyselina močová', co: 'Pomáhá rozpoznat dnu u bolavého oteklého kloubu.', pozor: 'Během záchvatu může být hodnota normální.' }
  ];

  // typ: dobre = spolu, zle = oddělit, lek = pozor na léky; z = dotčené živiny
  const KOMBINACE = [
    { typ: 'dobre', co: ['Železo z rostlin', 'vitamin C'], z: ['fe', 'c'], text: 'Paprika k čočce nebo pomeranč k ovesné kaši zvýší vstřebávání i několikrát.' },
    { typ: 'dobre', co: ['Vitaminy A, D, E, K', 'tuk v jídle'], z: ['a', 'd', 'e', 'k1'], text: 'Stačí lžička oleje v salátu nebo brát kapsli k hlavnímu jídlu.' },
    { typ: 'dobre', co: ['Vápník', 'vitamin D'], z: ['ca', 'd'], text: 'Bez vitaminu D se z jídla vstřebá jen malá část vápníku.' },
    { typ: 'dobre', co: ['Luštěniny', 'obiloviny'], z: ['bilk'], text: 'Jejich bílkoviny se navzájem doplňují. Nemusí být na stejném talíři, stačí v jednom dni.' },
    { typ: 'zle', co: ['Železo', 'káva a čaj'], z: ['fe'], text: 'Třísloviny vstřebávání výrazně sníží. Nechte mezi nimi aspoň hodinu.' },
    { typ: 'zle', co: ['Železo', 'vápník a mléko'], z: ['fe', 'ca'], text: 'Tablety železa nezapíjejte mlékem a neberte je spolu s vápníkem.' },
    { typ: 'zle', co: ['Zinek', 'měď'], z: ['zn', 'cu'], text: 'Vysoké dávky zinku měsíce po sobě vyčerpají měď. Bez lékaře nepřekračujte 25 mg denně.' },
    { typ: 'zle', co: ['Kyselina listová', 'skrytý nedostatek B12'], z: ['b9', 'b12'], text: 'Krevní obraz se zlepší, nervy se ale poškozují dál. Nejdřív si nechte změřit B12.' },
    { typ: 'lek', co: ['Léky na štítnou žlázu', 'železo, vápník, hořčík, káva'], z: ['fe', 'ca', 'mg'], text: 'Levothyroxin berte nalačno a minerály nejdřív za čtyři hodiny.' },
    { typ: 'lek', co: ['Některá antibiotika', 'železo, vápník, hořčík, zinek'], z: ['fe', 'ca', 'mg', 'zn'], text: 'Minerály na sebe navážou tetracykliny a fluorochinolony a lék pak neúčinkuje. Odstup určí lékárník.' },
    { typ: 'lek', co: ['Warfarin', 'vitamin K'], z: ['k1'], text: 'Listovou zeleninu jíst můžete, ale pravidelně a v podobném množství.' },
    { typ: 'lek', co: ['Léky na tlak a srdce', 'draslík'], z: ['k'], text: 'Sartany, inhibitory ACE a spironolakton draslík zadržují. Doplňky a náhradní sůl mohou být nebezpečné.' },
    { typ: 'lek', co: ['Metformin', 'vitamin B12'], z: ['b12'], text: 'Po letech užívání B12 klesá. Řekněte si o kontrolu, hlavně při brnění nohou.' },
    { typ: 'lek', co: ['Omeprazol a podobné', 'B12, hořčík, železo'], z: ['b12', 'mg', 'fe'], text: 'Méně žaludeční kyseliny zhorší vstřebávání. Zeptejte se, zda lék ještě potřebujete.' },
    { typ: 'lek', co: ['Biotin', 'krevní testy'], z: ['b7'], text: 'Dokáže předstírat nemoc štítné žlázy a zkreslit test na infarkt. Před odběrem ho vždy nahlaste.' }
  ];

  const MYTY = [
    { v: 'Bílé skvrny na nehtech znamenají, že vám chybí vápník.', p: false, proc: 'Jsou to stopy po drobných nárazech do nehtu. Odrostou samy.', kam: 'skvrny' },
    { v: 'Chuť žvýkat led může prozradit nedostatek železa.', p: true, proc: 'Říká se tomu pagofagie a po doplnění železa obvykle rychle zmizí.', kam: 'led' },
    { v: 'Hořčík spolehlivě zastaví noční křeče v lýtkách.', p: false, proc: 'Souhrn studií Cochrane (2020) u starších lidí významný účinek nenašel. Víc pomáhá protahování.', kam: 'krece' },
    { v: 'Špenát je nejlepší zdroj železa.', p: false, proc: 'Železo obsahuje, ale vstřebá se z něj málo. Lepší je maso, a z rostlin čočka nebo tofu s něčím kyselým.', kam: 'z-fe' },
    { v: 'Brnění prstů může způsobit i příliš mnoho vitaminu B6.', p: true, proc: 'Dlouhodobé vysoké dávky poškozují nervy. Horní mez pro dospělé je 12 mg denně.', kam: 'z-b6' },
    { v: 'Himálajská sůl je zdravější, protože má víc minerálů.', p: false, proc: 'Minerálů je v ní zanedbatelně málo a chybí jí jod, který se do české soli přidává.', kam: 'z-i' },
    { v: 'Kdo bere každý den vitamin C, nenachladí se.', p: false, proc: 'Počet nachlazení se u běžných lidí nezmění, jen trvají asi o 8 % kratší dobu.', kam: 'infekce' },
    { v: 'Železo může chybět, i když je krevní obraz v pořádku.', p: true, proc: 'Nejdřív se vyprázdní zásoby, tedy feritin. Chudokrevnost přijde až potom.', kam: 'z-fe' },
    { v: 'Biotin zahustí vlasy každému.', p: false, proc: 'Doložený přínos má jen u vzácného nedostatku a některých nemocí. Navíc zkresluje krevní testy.', kam: 'vlasy' },
    { v: 'Vitamin D si v zimě v Česku vyrobíte, když svítí slunce.', p: false, proc: 'Od října do března je slunce příliš nízko a potřebné UVB záření téměř nedopadá.', kam: 'z-d' },
    { v: 'Spirulina nahradí veganům vitamin B12.', p: false, proc: 'Obsahuje převážně látku, která se B12 jen podobá a v těle nefunguje.', kam: 'z-b12' },
    { v: 'Neklidné nohy se mohou zlepšit po doplnění železa.', p: true, proc: 'Zvažuje se už při feritinu do 75 µg/l. Rozhodnout má lékař podle odběru.', kam: 'neklidne' },
    { v: 'Popraskané paty zmizí, když budete víc pít.', p: false, proc: 'Kůži na patách pomůže promazávání krémem s ureou a uzavřená bota.', kam: 'paty' },
    { v: 'Vitaminy jsou přírodní, takže se jimi nejde předávkovat.', p: false, proc: 'Nebezpečné mohou být hlavně vitaminy A a D, železo, selen, jod i B6.', kam: 'kombinace' },
    { v: 'Káva hned po obědě zhorší vstřebávání železa.', p: true, proc: 'Snižuje hlavně železo z rostlin. Stačí počkat hodinu.', kam: 'kombinace' },
    { v: 'Chuť na čokoládu prozrazuje nedostatek hořčíku.', p: false, proc: 'Víc hořčíku mají dýňová semínka a na ta chuť nemíváte.', kam: 'sladke' }
  ];

  const ZDROJE = [
    ['EFSA – doporučené denní dávky (DRV)', 'https://www.efsa.europa.eu/en/topics/topic/dietary-reference-values'],
    ['EFSA – přehled horních bezpečných mezí, verze 11 (2025)', 'https://www.efsa.europa.eu/sites/default/files/2024-05/ul-summary-report.pdf'],
    ['JAMA 2025 – nedostatek železa u dospělých', 'https://pubmed.ncbi.nlm.nih.gov/40159291/'],
    ['IRLSSG 2018 – železo u syndromu neklidných nohou', 'https://www.sciencedirect.com/science/article/pii/S1389945717315599'],
    ['NICE NG239 (2024) – nedostatek vitaminu B12', 'https://www.nice.org.uk/guidance/ng239'],
    ['Endocrine Society 2024 – vitamin D v prevenci', 'https://www.endocrine.org/news-and-advocacy/news-room/2024/endocrine-society-recommends-healthy-adults-take-the-recommended-daily-allowance-of-vitamin-d'],
    ['Cochrane 2020 – hořčík a svalové křeče', 'https://pubmed.ncbi.nlm.nih.gov/32956536/'],
    ['Cochrane 2013 – vitamin C a nachlazení', 'https://pubmed.ncbi.nlm.nih.gov/23440782/'],
    ['Cochrane 2024 – zinek a nachlazení', 'https://pubmed.ncbi.nlm.nih.gov/38719213/'],
    ['Přehled 2017 – biotin a vlasy', 'https://pubmed.ncbi.nlm.nih.gov/28879195/'],
    ['Přehled 2021 – hořčík a nespavost u starších lidí', 'https://pubmed.ncbi.nlm.nih.gov/33865376/'],
    ['Studie 2009 – vitamin B12 a afty', 'https://pubmed.ncbi.nlm.nih.gov/19124628/'],
    ['Přehled 2009 – doplňky u premenstruačních potíží', 'https://pubmed.ncbi.nlm.nih.gov/19923637/'],
    ['Přehled – bílé skvrny na nehtech', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8809498/'],
    ['Studie DREAM 2018 – omega-3 a suché oči', 'https://escholarship.org/content/qt50v0c7z3/qt50v0c7z3.pdf'],
    ['NCCIH – bolesti hlavy a doplňky', 'https://www.nccih.nih.gov/health/providers/digest/headaches-and-complementary-health-approaches-science'],
    ['NZIP – jod a jodovaná sůl v Česku', 'https://www.nzip.cz/clanek/1150-jod'],
    ['USDA FoodData Central – obsah živin v potravinách', 'https://fdc.nal.usda.gov/'],
    ['CIQUAL 2025 (ANSES) – jod a selen v potravinách', 'https://ciqual.anses.fr/']
  ];

  const api = { OVERENO, OBLASTI, SILA, CASTOST, ZIVINY, RIZIKA, TESTY, KOMBINACE, MYTY, ZDROJE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.ChybiData = api;
})(typeof window !== 'undefined' ? window : globalThis);
