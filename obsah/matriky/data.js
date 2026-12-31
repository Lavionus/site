/* Archivy, odkazy, lhůty, historie a zdroje k Průvodci matrikami.
   stav odkazu (kontrola 30. 12. 2026 v prohlížeči): ok = otevřeno a obsah přečten; cast = otevře se, ale obsah je za ověřením „jste člověk“
   nebo se nám nevykreslil; ne = z naší sítě se neotevřel, adresu uvádějí jiné archivy. */
(function (koren) {
'use strict';
const OVERENO_DNE = '30. 12. 2026';
const ARCHIVY = {
  praha: { nazev: 'Státní oblastní archiv v Praze', kratce: 'SOA Praha', uzemi: 'Středočeský kraj bez hlavního města', odstin: 212, na: [283, 205], sbirka: 'Sbírka matrik',
    web: ['https://soapraha.gov.cz/', 'ok'], digi: ['https://ebadatelna.soapraha.cz/', 'eBadatelna', 'ok'],
    tip: 'V eBadatelně zvolte Matriky a hledejte podle lokality. Stránka dovoluje zhruba jeden snímek za sekundu. V části Dokumenty je soupis matrik, které archiv ještě nepřevzal.' },
  ahmp: { nazev: 'Archiv hlavního města Prahy', kratce: 'AHMP', uzemi: 'hlavní město Praha', odstin: 330, na: [], sbirka: 'Sbírka matrik',
    web: ['https://www.ahmp.cz/', 'ok'], digi: ['https://digi.ahmp.cz/pragapublica/', 'Praga publica', 'cast'],
    tip: 'Matriky obcí, které se k Praze připojily později, mohou ležet v SOA Praha. Knihy z tehdejší Prahy zhruba do roku 1949, které archiv ještě nepřevzal, jsou dočasně na Úřadu městské části Praha 1.' },
  trebon: { nazev: 'Státní oblastní archiv v Třeboni', kratce: 'SOA Třeboň', uzemi: 'Jihočeský kraj a okres Pelhřimov', odstin: 145, na: [235, 300], sbirka: 'Sbírka matrik Jihočeského kraje',
    web: ['https://www.ceskearchivy.cz/', 'ok'], digi: ['https://digi.ceskearchivy.cz/Matriky', 'DigiArchiv', 'cast'],
    tip: 'Ve stromu zvolte Matriky a farnost. Archiv od 24. 11. 2026 kvůli následkům kybernetického útoku nedělá písemné rešerše.' },
  plzen: { nazev: 'Státní oblastní archiv v Plzni', kratce: 'SOA Plzeň', uzemi: 'Plzeňský a Karlovarský kraj', odstin: 35, na: [95, 205], sbirka: 'Sbírka matrik západních Čech',
    web: ['https://soaplzen.gov.cz/', 'ok'], digi: ['https://www.portafontium.eu/', 'Porta fontium', 'ne'],
    tip: 'Portálu Porta fontium 30. 12. 2026 vypršel bezpečnostní certifikát, prohlížeč proto varuje. Počkejte na obnovení, varování neobcházejte. Seznam všech matrik má archiv i na svém webu.',
    dalsi: [['https://soaplzen.gov.cz/pro-verejnost/odkazy/seznam-matrik/', 'Seznam matrik', 'ok']] },
  litomerice: { nazev: 'Státní oblastní archiv v Litoměřicích', kratce: 'SOA Litoměřice', uzemi: 'Ústecký a Liberecký kraj bez okresu Semily', odstin: 275, na: [180, 95], sbirka: 'Sbírka matrik Severočeského kraje',
    web: ['https://www.soalitomerice.cz/', 'ok'], digi: ['https://digi.soalitomerice.cz/digitalnibadatelna/', 'Digitální badatelna', 'ok'],
    tip: 'Archiv upozorňuje, že nedávno převzaté matriky jsou zatím jen v badatelně. Farnost obce zjistíte v jeho Lexikonu obcí.',
    dalsi: [['https://lexicon.soalitomerice.cz/', 'Lexikon obcí (farní úřad roku 1949)', 'ok']] },
  hradec: { nazev: 'Státní oblastní archiv v Hradci Králové', kratce: 'SOA Hradec Králové', uzemi: 'Královéhradecký a Pardubický kraj, okresy Havlíčkův Brod a Semily', odstin: 185, na: [375, 150], sbirka: 'Sbírka matrik Východočeského kraje',
    web: ['https://soahradec.gov.cz/', 'ok'], digi: ['https://aron.vychodoceskearchivy.cz/', 'ARON', 'ok'],
    tip: 'Dřív Státní oblastní archiv v Zámrsku; od léta 2026 má nové jméno i web. Další knihy oddaných a zemřelých (do roku 1949) přebírá zhruba do poloviny roku 2027, na webu budou až potom.',
    dalsi: [['https://soahradec.gov.cz/zivotni-situace/badani/matriky/', 'Informace o matrikách', 'ok']] },
  brno: { nazev: 'Moravský zemský archiv v Brně', kratce: 'MZA Brno', uzemi: 'jižní Morava, Zlínsko, Třebíčsko, Jihlavsko, Žďársko a okres Prostějov', odstin: 0, na: [430, 295], sbirka: 'E 67 Sbírka matrik',
    web: ['https://www.mza.cz/', 'cast'], digi: ['https://www.mza.cz/actapublica/matrika/hledani', 'Acta Publica', 'cast'],
    tip: 'Hledat jde podle českého, německého i historického názvu obce a podle původce (farnosti). Hledání se nám jednou otevřelo, další stránky web automatickému prohlížeči odmítl.' },
  opava: { nazev: 'Zemský archiv v Opavě', kratce: 'ZA Opava', uzemi: 'Moravskoslezský a Olomoucký kraj bez okresu Prostějov, okres Vsetín', odstin: 55, na: [545, 185], sbirka: 'Sbírka matrik Severomoravského kraje',
    web: ['https://www.archives.cz/web/', 'ok'], digi: ['https://digi.archives.cz/', 'Digitální archiv', 'ne'],
    tip: 'Digitální archiv chrání ověření proti robotům, dovnitř jsme se nedostali. Oddané a zemřelé do roku 1949 archiv převzal v roce 2025, digitalizuje je postupně.',
    dalsi: [['https://www.archives.cz/web/digitalni_badatelna/', 'Rozcestník digitální badatelny', 'ok'],
      ['https://www.archives.cz/web/DA_resources/DA_info/matriky_info/Mistopisny_rejstrik_obci_ceskeho_Slezska_a_severni_Moravy.pdf', 'Místopisný rejstřík obcí (farnost a od kdy jsou matriky, PDF)', 'ok'],
      ['https://www.archives.cz/web/DA_resources/DA_info/matriky_info/priloha_mapa/mapa.html', 'Mapa farností 1949', 'ok']] },
  na: { nazev: 'Národní archiv', kratce: 'Národní archiv', uzemi: 'židovské matriky z celých českých zemí', odstin: 100, na: [], sbirka: 'Matriky židovských náboženských obcí v českých krajích',
    web: ['https://na.gov.cz/', 'ok'], digi: ['https://vademecum.nacr.cz/vademecum/permalink?xid=f86bf41ed11ae5f01740720eed9e0dbb', 'Vademecum: židovské matriky 1784–1949', 'ok'],
    tip: 'Hledejte podle židovské náboženské obce, ne podle okresu. Část knih zničili nacisté v dubnu 1945. Pomohou kontrolní matriky, které vedli katoličtí faráři.',
    dalsi: [['https://vademecum.nacr.cz/vademecum/permalink?xid=684c60f76f60d8ca616606e5360e5da5', 'Kontrolní matriky (od 80. let 18. století do 1911)', 'ok'],
      ['https://na.gov.cz/verejnost/studium-v-narodnim-archivu/archivni-soubory-on-line/zidovske-matriky', 'Návod Národního archivu', 'ok']] },
  vha: { nazev: 'Vojenský historický archiv', kratce: 'VHA', uzemi: 'vojenské matriky', odstin: 85, na: [], sbirka: 'Vojenské matriky',
    web: ['https://www.vuapraha.cz/vojenske-matriky/', 'ne'], digi: ['https://www.vuapraha.cz/vojenske-matriky/', 'Vojenské matriky', 'ne'],
    tip: 'Hledá se podle útvaru nebo nemocnice, ne podle bydliště – nejdřív tedy zjistěte pluk. Stránku nám zablokovala ochrana webu, odkaz uvádějí i státní oblastní archivy.' },
};
/* pomůcky k určení farnosti: [url, název, co umí, stav, archivy (prázdné = všude)] */
const FARNOST = [
  ['https://pfarren-cz.oefr.at/karte/?type=cz', 'Mapa farností před rokem 1918', 'přes tři tisíce katolických farností na mapě, zvlášť i evangelické; názvy česky i německy', 'ok', []],
  ['https://lexicon.soalitomerice.cz/', 'Lexikon obcí SOA Litoměřice', 'u obce uvádí farní úřad k roku 1949 a německý název', 'ok', ['litomerice']],
  ['https://www.archives.cz/web/DA_resources/DA_info/matriky_info/Mistopisny_rejstrik_obci_ceskeho_Slezska_a_severni_Moravy.pdf', 'Místopisný rejstřík ZA Opava', 'u každé obce farnost a rok, od kterého jsou matriky (PDF)', 'ok', ['opava']],
  ['https://www.archives.cz/web/DA_resources/DA_info/matriky_info/priloha_mapa/mapa.html', 'Mapa farností 1949 (Opava)', 'severní Morava a Slezsko', 'ok', ['opava']],
  ['https://www.ahmp.cz/index.html?mid=75', 'Farní příslušnost v Praze', 'farnost podle čísla popisného a seznam pro vnější pražské obce', 'ok', ['ahmp']],
  ['https://csu.gov.cz/produkty/historicky-lexikon-obci-1869-az-2015', 'Historický lexikon obcí ČSÚ', 'kam obec nebo osada patřila od roku 1869, užitečné u zaniklých a sloučených obcí; farnost neuvádí', 'ok', []],
];
const DALSI_ODKAZY = [
  ['https://archiv.gov.cz/cro/pro-badatele/#matriky', 'Rozcestník matrik Národního archivního portálu', 'odkazy na matriky všech státních archivů', 'ok'],
  ['https://data.matricula-online.eu/cs/', 'Matricula', 'církevní matriky z Rakouska, Německa, Polska, Slovinska a dalších zemí', 'ok'],
  ['https://www.statnisprava.cz/rstsp/ciselniky.nsf/i/d0054', 'Seznam matričních úřadů', 'kde jsou mladší knihy, které ještě nejsou v archivu', 'ok'],
  ['https://www.genealogie.cz/', 'Česká genealogická a heraldická společnost v Praze', 'poradna, přednášky, literatura', 'ok'],
  ['https://www.familysearch.org/', 'FamilySearch', 'rejstříky a snímky matrik; k prohlížení se zdarma přihlašuje, snímky jsme neověřovali', 'cast'],
];
const TYPY = { N: ['narození', 'narozených', 'Narození'], O: ['oddání', 'oddaných', 'Oddání'], Z: ['úmrtí', 'zemřelých', 'Úmrtí'] };
/* zákon č. 301/2000 Sb.: uschova = § 23 (od posledního zápisu v knize), pristup = § 25b (od provedení zápisu) */
const LHUTY = { N: { uschova: 100, pristup: 100 }, O: { uschova: 75, pristup: 75 }, Z: { uschova: 75, pristup: 30 } };
const RODINA = ['osoba sama', 'manžel, manželka nebo partner', 'rodič', 'dítě', 'sourozenec', 'prarodič', 'vnuk nebo vnučka', 'pravnuk nebo pravnučka'];
const JINI = ['vzdálenější potomek nebo příbuzný (prapravnuk, synovec, bratranec…)', 'někdo jiný'];
const POPLATKY = [
  ['nahlédnutí na konkrétní zápis', '50 Kč'], ['vyhledávání v matričních knihách', '200 Kč za každou i započatou hodinu'],
  ['výpis nebo opis', '50 Kč za každou i započatou stránku'], ['nový rodný, oddací nebo úmrtní list', '300 Kč'],
];
/* co bylo v daném období zvykem: [od, do, text] */
const OBDOBI = [
  [0, 1604, 'Matriky z té doby se dochovaly jen výjimečně. Nejstarší u nás pochází z Jáchymova z roku 1531.'],
  [1605, 1660, 'Vedení matrik nařídila v Čechách pražská synoda roku 1605, válka je ale přerušila. Souvislé řady obvykle začínají až po polovině 17. století.'],
  [1661, 1759, 'Zápisy jsou souvislý text bez rubrik, česky, německy nebo latinsky podle faráře. Všechny vsi farnosti bývají pohromadě.'],
  [1760, 1770, 'Pražská konzistoř zavedla roku 1760 jednotnou latinskou formuli.'],
  [1771, 1783, 'Začínají formuláře s rubrikami a čísla domů. Úředním jazykem zápisů byla latina.'],
  [1784, 1799, 'Od patentu z 20. února 1784 mají zápisy pevné rubriky a každá ves svůj oddíl nebo knihu. Píše se německy nebo česky, místy ještě latinsky.'],
  [1800, 1849, 'Rubriky z roku 1784; postupně přibývají prarodiče, porodní bába a pořadové číslo zápisu. Z každé knihy se dělal opis (druhopis) – pomůže, když se originál ztratil.'],
  [1850, 1938, 'Podrobné formuláře s rodiči i prarodiči. Od konce 60. let 19. století existují i civilní matriky pro lidi bez vyznání.'],
  [1939, 1945, 'V obsazeném pohraničí vedly matriky vedle církví i německé stavovské úřady (Standesamt). Hledejte v obou.'],
  [1946, 1949, 'Poslední roky církevních matrik. Od 1. ledna 1950 vedl matriky stát (zákon č. 268/1949 Sb.).'],
  [1950, 9999, 'Matriky vede stát: obecní úřad pověřený vedením matrik, v Praze a velkých městech úřady městských částí.'],
];
const HISTORIE = [
  ['1531', 'Nejstarší dochovaná matrika v českých zemích (Jáchymov).'],
  ['1563', 'Tridentský koncil ukládá farářům vést knihy křtů a sňatků.'],
  ['1605', 'Pražská synoda nařizuje matriky v Čechách; soustavně se vedou až po třicetileté válce.'],
  ['1760', 'Pražská konzistoř zavádí jednotnou latinskou formuli.'],
  ['1770–1771', 'První předepsané formuláře, domy dostávají čísla.'],
  ['1781', 'Toleranční patent: evangelíci smějí vést vlastní záznamy, úředně platí katolická matrika.'],
  ['1784', 'Patent Josefa II.: pevné rubriky, tři oddělené knihy, oddíl pro každou obec, matriky i pro židovské obce.'],
  ['1790', 'Nařízeny jmenné rejstříky (nedodržovalo se to všude).'],
  ['kolem 1800', 'Začínají se pořizovat druhopisy matrik.'],
  ['1849', 'Evangelické matriky získávají platnost veřejných listin.'],
  ['1868–1870', 'Úřední platnost židovských matrik, vznikají civilní matriky.'],
  ['1950', 'Matriky přebírá stát.'],
];
const PRECHOD = {
  cechy: { nazev: 'Čechy', posledniJul: [1584, 1, 6], prvniGreg: [1584, 1, 17] },
  morava: { nazev: 'Morava', posledniJul: [1584, 10, 3], prvniGreg: [1584, 10, 14] },
  slezsko: { nazev: 'Slezsko', posledniJul: [1584, 1, 12], prvniGreg: [1584, 1, 23] },
  // jiné země: ve stránce jsou pod výběrem „jiná země“
  uhry: { nazev: 'Uhry a Slovensko', jina: true, posledniJul: [1587, 10, 21], prvniGreg: [1587, 11, 1] },
  polsko: { nazev: 'Polsko', jina: true, posledniJul: [1582, 10, 4], prvniGreg: [1582, 10, 15] },
  rakousy: { nazev: 'Horní a Dolní Rakousy', jina: true, posledniJul: [1583, 10, 20], prvniGreg: [1583, 10, 31] },
  bavorsko: { nazev: 'Bavorsko', jina: true, posledniJul: [1583, 10, 5], prvniGreg: [1583, 10, 16] },
  // evangelické Velikonoce se počítaly hvězdářsky a dvakrát vyšly o týden dřív než katolické
  nemecko: { nazev: 'evangelické Německo', jina: true, posledniJul: [1700, 2, 18], prvniGreg: [1700, 3, 1], drivVelikonoce: [1724, 1744] },
};
const PRECHOD_POZN = 'Data přechodu v Čechách, na Moravě a ve Slezsku uvádějí české příručky takto. Novější zahraniční práce mají pro Moravu 15. → 26. 10. a pro Slezsko 6. → 17. 1. 1584; u zápisu z těch dnů si ověřte kalendář podle okolních zápisů a dnů v týdnu.';
/* [název, adresa, k čemu] – vše čteno 30. 12. 2026 */
const ZDROJE = [
  ['Zákon č. 301/2000 Sb., o matrikách, znění od 20. 11. 2026', 'https://www.zakonyprolidi.cz/cs/2000-301', '§ 8a, § 23, § 25, § 25b: předávání knih archivům, nahlížení, okruh rodiny'],
  ['Zákon č. 634/2004 Sb., o správních poplatcích, znění od 3. 12. 2026', 'https://www.zakonyprolidi.cz/cs/2004-634', 'položky 2 a 3 sazebníku'],
  ['Zákon č. 499/2004 Sb., o archivnictví, znění od 20. 11. 2026', 'https://www.zakonyprolidi.cz/cs/2004-499', '§ 34 až 38: badatelský list, průkaz totožnosti, předkládání kopií, archiválie mladší 30 let; tato ustanovení se od 1. 1. 2027 nemění'],
  ['Vyhláška č. 564/2002 Sb. a zákon č. 36/1960 Sb.', 'https://www.zakonyprolidi.cz/cs/2002-564', 'území okresů a krajů, podle nichž jsou uspořádané sbírky matrik'],
  ['Weby státních oblastních archivů, AHMP, MZA, ZA Opava a Národního archivu', 'https://archiv.gov.cz/cro/pro-badatele/#matriky', 'působnost, digitální matriky, provozní omezení'],
  ['RÚIAN © ČÚZK, CC BY 4.0', 'https://ags.cuzk.gov.cz/', 'obce, jejich části a hranice okresů'],
  ['Prameny k dějinám (skripta Univerzity Pardubice, 2013)', '', 'vývoj matrik, rubriky 1784 a 1850, obvody archivů'],
  ['Kukánová, Z. – Matušíková, L.: Matriky židovských náboženských obcí v Čechách a na Moravě z let 1784–1949', '', 'židovské matriky'],
  ['Občanský zákoník z roku 1811 (zletilost 24 let) a zákon č. 447/1919 (21 let)', 'https://www.psp.cz/eknih/1918ns/ps/tisky/t0590_00.htm', 'souhlas otce u sňatku nezletilých'],
  ['Národní archiv: citační úzus Sborníku archivních prací', 'https://www.nacr.cz/vyzkum-publikace-akce/publikacni-cinnost/sap/pokyny-pro-autory/citacni-uzus', 'tvar citace zápisu'],
  ['Tridentský koncil, zasedání XXIV., hlava X. (1563)', 'https://la.wikisource.org/', 'od kdy do kdy se nesměly slavit svatby'],
  ['Přechod na gregoriánský kalendář: Grotefend; Univerzita Palackého; Wikipedie podle Steinmetze (2011)', 'https://pvh.historie.upol.cz/', 'data přechodu v českých zemích a u sousedů'],
  ['Wikislovník (anglický a německý)', 'https://en.wiktionary.org/', 'kontrola latinských a německých slov'],
];
/* tabulky bez prototypu: klíč „constructor“ ze souboru nebo z úložiště v nich není */
for (const o of [ARCHIVY, TYPY, LHUTY, PRECHOD]) Object.setPrototypeOf(o, null);
const api = { OVERENO_DNE, ARCHIVY, FARNOST, DALSI_ODKAZY, TYPY, LHUTY, RODINA, JINI, POPLATKY, OBDOBI, HISTORIE, PRECHOD, PRECHOD_POZN, ZDROJE };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else koren.MATRIKY_DATA = api;
})(typeof window !== 'undefined' ? window : globalThis);
