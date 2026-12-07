/* Oko – texty: části oka, nemoci a vady, témata, slovníček. Bez DOM (jde načíst i v node).
 *
 * Část:  { nazev, latinsky, skupina, kratce, text: [odstavce], cisla: [[co, kolik]], zajimavost, nemoci: [id],
 *          schema?: kde je vidět, když není ve 3D modelu, souvisi?: [id částí] }
 * Nemoc: { nazev, jinak, skupina, nalehavost, kratce, vyskyt, text: [odstavce], priznaky: [], rizika: [], lecba: [],
 *          lekar: kdy k lékaři, prevence?, casti: [id], ukazky: [{ scena, nazev, popis, … přednastavení }] }
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.OKO_DATA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

const SKUPINY_CASTI = [
  { id: 'obal', nazev: 'Obal oka', iko: '🛡️' },
  { id: 'zivnatka', nazev: 'Živnatka (střední vrstva)', iko: '🎨' },
  { id: 'sitnice', nazev: 'Sítnice a zrakový nerv', iko: '🎞️' },
  { id: 'obsah', nazev: 'Čočka a náplň oka', iko: '💧' },
  { id: 'svaly', nazev: 'Okohybné svaly', iko: '💪' },
  { id: 'okoli', nazev: 'Víčka a slzy', iko: '😢' },
  { id: 'mozek', nazev: 'Cesta do mozku', iko: '🧠' }
];

const CASTI = {
  /* ---------- obal ---------- */
  rohovka: {
    nazev: 'Rohovka', latinsky: 'cornea', skupina: 'obal',
    kratce: 'Průhledné klenuté „okno“ vpředu oka, které láme nejvíc světla',
    text: [
      'Rohovka je čirá vypouklá vrstva, která kryje duhovku a zornici jako sklíčko hodinek. Je první věcí, kterou světlo na cestě do oka potká, a zároveň nejsilnější „čočkou“ oka: obstará asi dvě třetiny veškerého lomu světla.',
      'Nemá žádné cévy – ty by překážely ve výhledu. Kyslík si bere přímo ze vzduchu, živiny ze slz a z komorové vody za ní. Zato je protkaná nervovými zakončeními hustěji než téměř kterákoli jiná tkáň v těle, proto smítko v oku tolik bolí a hned mrkáme a slzíme.',
      'Skládá se z vrstev. Povrchový epitel se rychle obnovuje, drobné škrábnutí se zahojí během jednoho až tří dnů. Většinu tloušťky tvoří stroma z přesně uspořádaných kolagenových vláken – právě díky tomu pořádku je průhledné. Vnitřní vrstva buněk (endotel) neustále odčerpává z rohovky vodu; kdyby přestala, rohovka by nabobtnala a zešedla. Buňky endotelu se už neobnovují.'
    ],
    cisla: [['Průměr', 'asi 11,5–12 mm'], ['Tloušťka', '0,55 mm uprostřed, 0,7 mm na okraji'], ['Lomivost', 'asi 43 dioptrií (2/3 celého oka)'], ['Poloměr zakřivení', 'asi 7,8 mm']],
    zajimavost: 'Protože rohovka nemá cévy, patří její transplantace k nejúspěšnějším – imunitní systém se k ní tak snadno nedostane. Laserové operace dioptrií fungují tak, že nepatrně změní její tvar.',
    nemoci: ['astigmatismus', 'keratokonus', 'keratitida', 'suche_oko', 'kratkozrakost']
  },
  belima: {
    nazev: 'Bělima', latinsky: 'sclera', skupina: 'obal',
    kratce: 'Pevný bílý obal, který drží tvar oka – „bělmo“',
    text: [
      'Bělima je tuhá bílá vazivová blána, která tvoří asi pět šestin povrchu oční koule. Vpředu plynule přechází v průhlednou rohovku; místu přechodu se říká limbus. Drží tvar oka proti tlaku zevnitř, chrání jemné vnitřní části a upínají se na ni okohybné svaly.',
      'Bílá je proto, že její kolagenová vlákna jsou na rozdíl od rohovky uspořádána neuspořádaně a světlo rozptylují. Vzadu je v ní „sítko“ (lamina cribrosa), kterým z oka vystupují vlákna zrakového nervu.'
    ],
    cisla: [['Tloušťka', 'asi 1 mm vzadu, 0,5 mm na rovníku, 0,3 mm za úpony svalů'], ['Podíl povrchu oka', 'asi 5/6']],
    zajimavost: 'U malých dětí bývá bělmo namodralé, protože je tenké a prosvítá jím tmavá cévnatka. Zežloutnutí bělma je typickým příznakem žloutenky.',
    nemoci: ['krvaceni_pod_spojivku', 'kratkozrakost'], souvisi: ['spojivka', 'rohovka']
  },
  spojivka: {
    nazev: 'Spojivka', latinsky: 'tunica conjunctiva', skupina: 'obal',
    kratce: 'Tenká průhledná sliznice na bělmu a vnitřní straně víček',
    text: [
      'Spojivka je jemná, vlhká a průhledná blána. Pokrývá bělimu až k okraji rohovky, nahoře a dole se přehýbá a pokračuje po vnitřní straně víček. Díky tomuto záhybu se kontaktní čočka ani smítko nemůže dostat „za oko“.',
      'Obsahuje drobné cévky a buňky, které tvoří hlenovou složku slz – ta pomáhá slzám držet na povrchu oka. Když je spojivka podrážděná (kouř, alergie, infekce, únava), cévky se rozšíří a oko zčervená.'
    ],
    zajimavost: 'Krev pod spojivkou po prasknutí cévky vypadá hrozivě, ale je to vlastně jen modřina na oku – nebolí a sama se vstřebá.',
    nemoci: ['zanet_spojivek', 'krvaceni_pod_spojivku', 'suche_oko'], souvisi: ['belima', 'slzny_film']
  },

  /* ---------- živnatka ---------- */
  duhovka: {
    nazev: 'Duhovka', latinsky: 'iris', skupina: 'zivnatka',
    kratce: 'Barevný prstenec, který jako clona řídí množství světla',
    text: [
      'Duhovka je barevná část oka s otvorem uprostřed – zornicí. Pracuje jako clona fotoaparátu. Má dva svaly: kruhový svěrač zornici zužuje (na světle a při pohledu do blízka), paprsčitě uspořádaný rozvěrač ji roztahuje (ve tmě, při leknutí).',
      'Barvu určuje množství pigmentu melaninu. Hnědé oči ho mají hodně, modré málo. Modrý pigment v oku neexistuje – modrá barva vzniká rozptylem světla v duhovce, podobně jako modrá barva oblohy.',
      'Zadní strana duhovky je vždy tmavě pigmentovaná, aby světlo procházelo jen zornicí.'
    ],
    cisla: [['Průměr', 'asi 12 mm'], ['Tloušťka', '0,3–0,6 mm']],
    zajimavost: 'Kresba duhovky je u každého člověka jiná, liší se i mezi pravým a levým okem a mezi jednovaječnými dvojčaty. Proto se používá k rozpoznávání osob.',
    nemoci: ['uveitida', 'glaukom'], souvisi: ['zornice', 'rasnate']
  },
  zornice: {
    nazev: 'Zornice', latinsky: 'pupilla', skupina: 'zivnatka',
    kratce: 'Otvor uprostřed duhovky, kterým světlo vstupuje do oka',
    text: [
      'Zornice (lidově panenka) není těleso, ale otvor. Je černá, protože světlo, které jí projde, se uvnitř oka pohltí a ven se téměř nevrací.',
      'Na světle se zúží, ve tmě rozšíří – to je zornicový reflex. Posvítíte-li do jednoho oka, zúží se zornice obou očí současně. Zornice se zužuje také při pohledu na blízký předmět, tím se zvětšuje hloubka ostrosti.',
      'Lékař podle reakce zornic pozná, zda fungují sítnice, zrakový nerv i příslušné části mozku. Proto se do očí svítí při úrazech hlavy.'
    ],
    cisla: [['Průměr', 'asi 2 mm na ostrém světle až 8 mm ve tmě'], ['Změna množství světla', 'až šestnáctinásobná']],
    zajimavost: 'Takzvané „červené oči“ na fotografiích s bleskem jsou odraz světla od prokrvené sítnice – zornice se nestihne zúžit.',
    nemoci: ['uveitida', 'glaukom'], souvisi: ['duhovka']
  },
  rasnate: {
    nazev: 'Řasnaté těleso', latinsky: 'corpus ciliare', skupina: 'zivnatka',
    kratce: 'Prstenec za duhovkou: zaostřuje čočku a tvoří komorovou vodu',
    text: [
      'Řasnaté těleso je prstenec tkáně schovaný za kořenem duhovky. Má dvě úlohy. Za prvé obsahuje řasnatý (ciliární) sval, kterým oko zaostřuje. Když se sval stáhne, prstenec se zúží, vlákna závěsného aparátu povolí a čočka se vyklene – oko zaostří na blízko.',
      'Za druhé nese asi 70 jemných výběžků, které nepřetržitě vyrábějí komorovou vodu – čirou tekutinu, jež vyživuje čočku a rohovku a udržuje v oku správný tlak.'
    ],
    cisla: [['Počet výběžků', 'asi 70'], ['Tvorba komorové vody', '2–3 mikrolitry za minutu']],
    zajimavost: 'Při čtení nebo práci na telefonu je řasnatý sval stažený celou dobu. Pohled do dálky ho uvolní – proto se doporučuje pravidlo 20-20-20.',
    nemoci: ['presbyopie', 'glaukom', 'uveitida'], souvisi: ['zaves', 'cocka', 'zadni_komora']
  },
  zaves: {
    nazev: 'Závěsný aparát čočky', latinsky: 'zonula ciliaris', skupina: 'zivnatka',
    kratce: 'Jemná vlákna, na kterých je čočka zavěšená',
    text: [
      'Čočka v oku nevisí volně. Drží ji tisíce jemných průhledných vláken napnutých mezi řasnatým tělesem a okrajem čočky, podobně jako pružiny drží plachtu trampolíny.',
      'Při pohledu do dálky jsou vlákna napjatá a čočku zplošťují. Když se řasnatý sval stáhne, vlákna povolí a pružná čočka se sama vyklene.'
    ],
    zajimavost: 'Funguje to obráceně, než by člověk čekal: sval pracuje při pohledu na blízko, při pohledu do dálky odpočívá.',
    nemoci: ['presbyopie'], souvisi: ['cocka', 'rasnate']
  },
  cevnatka: {
    nazev: 'Cévnatka', latinsky: 'choroidea', skupina: 'zivnatka',
    kratce: 'Hustá síť cév mezi bělimou a sítnicí, která sítnici živí',
    text: [
      'Cévnatka je tenká, tmavá vrstva plná krevních cév. Leží mezi bělimou a sítnicí a zásobuje kyslíkem a živinami vnější vrstvy sítnice – hlavně světločivné buňky, které mají obrovskou spotřebu energie.',
      'Tmavý pigment v cévnatce pohlcuje světlo, které sítnicí prošlo, aby se uvnitř oka neodráželo a nekazilo obraz – podobně jako černý vnitřek fotoaparátu.'
    ],
    cisla: [['Tloušťka', 'asi 0,25 mm (v modelu mírně zesílená)']],
    zajimavost: 'V přepočtu na gram tkáně protéká cévnatkou víc krve než kteroukoli jinou částí těla.',
    nemoci: ['vpmd', 'uveitida'], souvisi: ['sitnice']
  },

  /* ---------- sítnice a nerv ---------- */
  sitnice: {
    nazev: 'Sítnice', latinsky: 'retina', skupina: 'sitnice',
    kratce: 'Světločivná vrstva na dně oka – „film“ nebo „snímač“ oka',
    text: [
      'Sítnice vystýlá vnitřek oka jako tapeta. Dopadá na ni obraz vytvořený rohovkou a čočkou – zmenšený a převrácený vzhůru nohama. Obsahuje přes sto milionů světločivných buněk dvou druhů: tyčinky pro vidění za šera a čípky pro barvy a ostré vidění.',
      'Světločivné buňky mění světlo na elektrické signály. Ty se už v sítnici zpracují v dalších vrstvách nervových buněk a zrakovým nervem putují do mozku. Sítnice je vývojově vysunutá část mozku – proto se poškozená neumí zahojit.',
      'K podkladu není přirostlá, jen k němu přiléhá. Pevně drží pouze u terče zrakového nervu a vpředu u zoubkovaného okraje (ora serrata). To je důvod, proč se může odchlípit.'
    ],
    cisla: [['Tloušťka', '0,1–0,5 mm (v modelu mírně zesílená)'], ['Tyčinky', 'asi 120 milionů'], ['Čípky', 'asi 6 milionů'], ['Plocha', 'asi 11 cm²']],
    zajimavost: 'Světlo musí nejdřív projít všemi vrstvami sítnice, než dopadne na světločivné buňky – ty jsou až úplně vzadu. Podrobně to ukazuje schéma Sítnice pod mikroskopem.',
    nemoci: ['odchlipeni_sitnice', 'diabeticka_retinopatie', 'vpmd', 'okluze_cev', 'retinitis_pigmentosa'], souvisi: ['zluta_skvrna', 'terc', 'cevy_sitnice', 'tycinky_cipky']
  },
  zluta_skvrna: {
    nazev: 'Žlutá skvrna', latinsky: 'macula lutea, fovea centralis', skupina: 'sitnice',
    kratce: 'Střed sítnice – místo nejostřejšího vidění',
    text: [
      'Žlutá skvrna (makula) je malá oblast uprostřed sítnice, přesně v ose pohledu. V jejím středu je mělká jamka zvaná fovea, kde jsou čípky natěsnané nejhustěji a kde nejsou žádné cévy ani jiné buňky, které by světlu stály v cestě.',
      'Jen fovea vidí opravdu ostře. Když čtete, navlékáte nit nebo poznáváte tvář, oko se stáčí tak, aby obraz dopadl právě sem. Zbytek sítnice vidí neostře, ale hlídá okolí a pohyb.',
      'Žlutá je díky pigmentům luteinu a zeaxantinu, které filtrují modré světlo a chrání čípky.'
    ],
    cisla: [['Žlutá skvrna', 'asi 5,5 mm v průměru'], ['Fovea', 'asi 1,5 mm'], ['Úhel ostrého vidění', 'jen 1–2° – jako nehet palce na natažené ruce']],
    zajimavost: 'Slabou hvězdu na noční obloze uvidíte lépe, když se podíváte kousek vedle ní. Ve fovee totiž nejsou tyčinky, které vidí za šera.',
    nemoci: ['vpmd', 'diabeticka_retinopatie'], souvisi: ['sitnice', 'tycinky_cipky']
  },
  terc: {
    nazev: 'Terč zrakového nervu (slepá skvrna)', latinsky: 'discus nervi optici', skupina: 'sitnice',
    kratce: 'Místo, kde nerv a cévy opouštějí oko – zde oko nevidí',
    text: [
      'Asi 4 mm od žluté skvrny směrem k nosu se všechna nervová vlákna sítnice sbíhají a opouštějí oko jako zrakový nerv. Tudy také do oka vstupují cévy sítnice. Při vyšetření očního pozadí je toto místo vidět jako světlý kotouč.',
      'V tomto místě nejsou žádné světločivné buňky, takže oko zde nic nevidí – říká se mu slepá skvrna. Nevšimneme si jí, protože ji druhé oko pokryje a mozek si chybějící kousek obrazu domyslí.',
      'Uprostřed terče je malá prohlubeň. U zeleného zákalu, když ubývá nervových vláken, se prohlubeň zvětšuje – podle toho lékař nemoc pozná a sleduje.'
    ],
    cisla: [['Průměr', 'asi 1,5 mm (svisle 1,8 mm)'], ['Poloha v zorném poli', 'asi 15° směrem ke spánku']],
    zajimavost: 'Slepou skvrnu si můžete sami najít v pokusu v nabídce Vyzkoušej si.',
    nemoci: ['glaukom', 'zanet_zrakoveho_nervu'], souvisi: ['nerv', 'cevy_sitnice', 'sitnice']
  },
  cevy_sitnice: {
    nazev: 'Cévy sítnice', latinsky: 'arteria et vena centralis retinae', skupina: 'sitnice',
    kratce: 'Tepna a žíla, které vstupují terčem a větví se po sítnici',
    text: [
      'Středem zrakového nervu vstupuje do oka sítnicová tepna a stejnou cestou odchází žíla. Na terči se obě dělí na čtyři hlavní větve, které se v obloucích rozbíhají po sítnici a žlutou skvrnu obcházejí. Vyživují vnitřní vrstvy sítnice.',
      'Tepny jsou světlejší a užší, žíly tmavší a širší. Sítnicová tepna nemá záložní propojení – když se ucpe, postižená část sítnice během desítek minut odumírá.'
    ],
    zajimavost: 'Oční pozadí je jediné místo v těle, kde lékař vidí cévy přímo, bez řezu. Proto se podle něj dá odhalit a sledovat cukrovka, vysoký krevní tlak i ateroskleróza.',
    nemoci: ['diabeticka_retinopatie', 'okluze_cev'], souvisi: ['terc', 'sitnice']
  },
  nerv: {
    nazev: 'Zrakový nerv', latinsky: 'nervus opticus', skupina: 'sitnice',
    kratce: 'Kabel s více než milionem vláken, který vede obraz do mozku',
    text: [
      'Zrakový nerv je svazek asi 1,2 milionu nervových vláken. Každé vlákno je výběžek jedné gangliové buňky sítnice. Nerv vychází ze zadní stěny oka, prochází očnicí a kostěným kanálkem do lebky, kde se nervy obou očí částečně kříží.',
      'V očnici je nerv delší, než by musel být, a esovitě prohnutý – má rezervu, aby se oko mohlo volně otáčet. Je obalený stejnými obaly jako mozek a je vlastně jeho součástí.',
      'Vlákna zrakového nervu se neumějí obnovit. Co se jednou ztratí – třeba při zeleném zákalu – už se nevrátí. Proto je tak důležité poškození předcházet.'
    ],
    cisla: [['Počet vláken', 'asi 1,2 milionu'], ['Délka', 'asi 5 cm, z toho 2,5–3 cm v očnici'], ['Průměr', '1,5 mm v oku, 3–4 mm za okem']],
    zajimavost: 'Zrakovým nervem proudí do mozku víc informací než ze všech ostatních smyslů dohromady.',
    nemoci: ['glaukom', 'zanet_zrakoveho_nervu'], souvisi: ['terc', 'zrakova_draha', 'prstenec']
  },

  /* ---------- čočka a náplň ---------- */
  cocka: {
    nazev: 'Čočka', latinsky: 'lens crystallina', skupina: 'obsah',
    kratce: 'Pružná průhledná čočka, která doostřuje na různé vzdálenosti',
    text: [
      'Čočka leží hned za duhovkou. Je průhledná, pružná a z obou stran vypouklá. Rohovka láme světlo víc, ale její síla je pevná – čočka umí svůj tvar měnit, a tím oko přeostřuje z dálky na blízko. Tomu se říká akomodace.',
      'Nemá cévy ani nervy, živí ji komorová voda. Je uzavřená v tenkém pružném pouzdře a roste celý život: na povrchu přibývají nová vlákna, stará se stlačují do tvrdého jádra uprostřed.',
      'S věkem čočka tuhne a hůř se vyklenuje – po čtyřicítce proto přestáváme dobře vidět na blízko. Později se může zakalit; zakalená čočka se nazývá šedý zákal. Při operaci se obsah čočky odstraní a do jejího pouzdra se vloží čočka umělá.'
    ],
    cisla: [['Průměr', 'asi 9–10 mm'], ['Tloušťka', 'asi 3,7 mm (s věkem roste)'], ['Lomivost', 'asi 20 dioptrií, při zaostření na blízko až o 10 víc']],
    zajimavost: 'Bílkoviny v jádru čočky jsou stejně staré jako vy – vznikly ještě před narozením a nikdy se nevyměnily.',
    nemoci: ['sedy_zakal', 'presbyopie', 'kratkozrakost'], souvisi: ['zaves', 'rasnate']
  },
  sklivec: {
    nazev: 'Sklivec', latinsky: 'corpus vitreum', skupina: 'obsah',
    kratce: 'Čirý rosol, který vyplňuje většinu oka',
    text: [
      'Sklivec je průhledná rosolovitá hmota mezi čočkou a sítnicí. Vyplňuje asi čtyři pětiny oka. Z 99 % je to voda, zbytek tvoří jemná síť kolagenových vláken a kyselina hyaluronová. Pomáhá oku držet tvar a přidržuje sítnici u stěny.',
      'Na rozdíl od komorové vody se neobnovuje. S věkem řídne, vlákna se shlukují a vrhají na sítnici stíny – vidíme je jako plovoucí „mušky“. U většiny lidí se sklivec po šedesátce od sítnice odloučí. Většinou to nevadí, ale může při tom sítnici natrhnout.'
    ],
    cisla: [['Objem', 'asi 4 ml'], ['Podíl vody', 'asi 99 %']],
    zajimavost: 'Mušky, které vidíte proti modré obloze, nejsou na povrchu oka, ale uvnitř – jsou to stíny vláken sklivce.',
    nemoci: ['sklivcove_zakalky', 'odchlipeni_sitnice', 'diabeticka_retinopatie'], souvisi: ['sitnice']
  },
  predni_komora: {
    nazev: 'Přední komora', latinsky: 'camera anterior bulbi', skupina: 'obsah',
    kratce: 'Prostor mezi rohovkou a duhovkou vyplněný komorovou vodou',
    text: [
      'Přední komora je prostor za rohovkou a před duhovkou a zornicí. Je plná čiré komorové vody. Voda sem přitéká zornicí ze zadní komory a odtéká v komorovém úhlu – v koutě, kde se duhovka stýká s rohovkou.',
      'Když je komora mělká a úhel úzký, může ho duhovka ucpat. Odtok se zastaví a tlak v oku prudce stoupne – vznikne akutní záchvat zeleného zákalu.'
    ],
    cisla: [['Hloubka', 'asi 3 mm'], ['Objem', 'asi 0,25 ml']],
    zajimavost: 'Dalekozraké oko je kratší a mívá mělčí přední komoru – proto mají dalekozrací lidé vyšší riziko uzávěru komorového úhlu.',
    nemoci: ['glaukom', 'uveitida'], souvisi: ['komorova_voda', 'trabekula', 'zadni_komora']
  },
  zadni_komora: {
    nazev: 'Zadní komora', latinsky: 'camera posterior bulbi', skupina: 'obsah',
    kratce: 'Úzká štěrbina mezi duhovkou a čočkou, kam se vylučuje komorová voda',
    text: [
      'Zadní komora je malý prstencový prostor za duhovkou. Ohraničuje ji duhovka, řasnaté těleso a čočka se svým závěsem. Řasnaté výběžky sem vylučují komorovou vodu, která pak štěrbinou mezi duhovkou a čočkou protéká zornicí do přední komory.',
      'Nezaměňujte ji se sklivcem – ten je až za čočkou.'
    ],
    cisla: [['Objem', 'asi 0,06 ml']],
    nemoci: ['glaukom'], souvisi: ['komorova_voda', 'rasnate', 'predni_komora']
  },
  komorova_voda: {
    nazev: 'Komorová voda', latinsky: 'humor aquosus', skupina: 'obsah', schema: 'voda',
    kratce: 'Čirá tekutina, která vyživuje přední část oka a udržuje nitrooční tlak',
    text: [
      'Komorová voda je čirá tekutina podobná krevní plazmě bez bílkovin. Vyrábí ji řasnaté těleso, protéká zadní komorou a zornicí do přední komory a v komorovém úhlu odtéká přes trámčinu do Schlemmova kanálu a dál do žil.',
      'Přináší živiny čočce a rohovce, které nemají vlastní cévy, a odnáší jejich odpad. Poměr mezi tvorbou a odtokem určuje nitrooční tlak. Když odtok vázne, tlak stoupá a může poškodit zrakový nerv.'
    ],
    cisla: [['Tvorba', '2–3 mikrolitry za minutu'], ['Výměna celého objemu', 'asi za 1,5–2 hodiny'], ['Normální nitrooční tlak', '10–21 mmHg']],
    zajimavost: 'Nitrooční tlak během dne kolísá o několik mmHg – nejvyšší bývá ráno.',
    nemoci: ['glaukom'], souvisi: ['rasnate', 'trabekula', 'schlemm']
  },
  trabekula: {
    nazev: 'Trámčina komorového úhlu', latinsky: 'trabeculum corneosclerale', skupina: 'obsah',
    kratce: 'Jemné sítko v komorovém úhlu, kterým odtéká komorová voda',
    text: [
      'V koutě mezi rohovkou a duhovkou je pruh houbovité tkáně – trámčina. Funguje jako sítko odpadu: komorová voda se jím protlačí do Schlemmova kanálu. Touto cestou odtéká většina komorové vody.',
      'U nejčastějšího typu zeleného zákalu je úhel otevřený, ale trámčina klade odtoku větší odpor – jako zanesený filtr. Tlak v oku pak pomalu stoupá.'
    ],
    zajimavost: 'Při šetrném laserovém zákroku (SLT) se trámčina ošetří krátkými záblesky, které zlepší její průchodnost.',
    nemoci: ['glaukom'], souvisi: ['schlemm', 'komorova_voda', 'predni_komora']
  },
  schlemm: {
    nazev: 'Schlemmův kanál', latinsky: 'sinus venosus sclerae', skupina: 'obsah',
    kratce: 'Kruhový kanálek v bělimě, který sbírá komorovou vodu a odvádí ji do žil',
    text: [
      'Schlemmův kanál je tenká trubička, která obíhá dokola uvnitř bělimy těsně u okraje rohovky. Sbírá komorovou vodu prošlou trámčinou a odvádí ji drobnými kanálky do žil na povrchu oka.',
      'V modelu je vidět na řezu jako malý tmavomodrý ovál v komorovém úhlu.'
    ],
    cisla: [['Obvod', 'asi 36 mm'], ['Šířka průsvitu', 'asi 0,3 mm']],
    nemoci: ['glaukom'], souvisi: ['trabekula', 'komorova_voda']
  },

  /* ---------- svaly ---------- */
  vnitrni_primy: {
    nazev: 'Vnitřní přímý sval', latinsky: 'musculus rectus medialis', skupina: 'svaly',
    kratce: 'Otáčí oko k nosu',
    text: ['Upíná se na vnitřní (nosní) stranu oka a táhne ho směrem k nosu. Je ze všech okohybných svalů nejsilnější, protože pracuje při každém pohledu na blízko, kdy se obě oči sbíhají k sobě (konvergence).'],
    cisla: [['Úpon od okraje rohovky', '5,5 mm'], ['Nerv', 'okohybný nerv (III. hlavový)']],
    nemoci: ['silhani'], souvisi: ['zevni_primy', 'prstenec']
  },
  zevni_primy: {
    nazev: 'Zevní přímý sval', latinsky: 'musculus rectus lateralis', skupina: 'svaly',
    kratce: 'Otáčí oko ke spánku',
    text: ['Upíná se na zevní stranu oka a táhne ho směrem ke spánku. Má vlastní nerv, který neřídí žádný jiný sval. Když tento nerv ochrne, oko se stočí k nosu a člověk vidí dvojitě.'],
    cisla: [['Úpon od okraje rohovky', '6,9 mm'], ['Nerv', 'odtahovací nerv (VI. hlavový)']],
    nemoci: ['silhani'], souvisi: ['vnitrni_primy', 'prstenec']
  },
  horni_primy: {
    nazev: 'Horní přímý sval', latinsky: 'musculus rectus superior', skupina: 'svaly',
    kratce: 'Zvedá oko nahoru',
    text: ['Upíná se nahoře na oko a zvedá pohled vzhůru. Protože neběží přesně v ose oka, ale šikmo od hrotu očnice, oko při tom zároveň trochu stáčí k nosu.'],
    cisla: [['Úpon od okraje rohovky', '7,7 mm'], ['Nerv', 'okohybný nerv (III. hlavový)']],
    nemoci: ['silhani'], souvisi: ['dolni_primy', 'horni_sikmy']
  },
  dolni_primy: {
    nazev: 'Dolní přímý sval', latinsky: 'musculus rectus inferior', skupina: 'svaly',
    kratce: 'Stáčí oko dolů',
    text: ['Upíná se dole na oko a sklápí pohled dolů, například při čtení nebo chůzi ze schodů. Při onemocnění štítné žlázy (endokrinní orbitopatii) bývá postižen jako první – zbytní a omezí pohyb oka.'],
    cisla: [['Úpon od okraje rohovky', '6,5 mm'], ['Nerv', 'okohybný nerv (III. hlavový)']],
    nemoci: ['silhani'], souvisi: ['horni_primy', 'dolni_sikmy']
  },
  horni_sikmy: {
    nazev: 'Horní šikmý sval', latinsky: 'musculus obliquus superior', skupina: 'svaly',
    kratce: 'Vede přes kladku; stáčí oko dolů a otáčí ho kolem osy pohledu',
    text: [
      'Nejdelší a nejtenčí okohybný sval. Začíná vzadu v hrotu očnice, běží dopředu k hornímu vnitřnímu okraji očnice a tam jeho šlacha prochází kladkou. Za kladkou se ostře obrací dozadu a upíná se na horní zadní část oka.',
      'Díky kladce táhne oko jinak, než odkud vychází: stáčí pohled dolů (nejvíc, když se díváme k nosu) a otáčí oko kolem osy pohledu horním okrajem k nosu. To pomáhá udržet obraz vodorovně, když nakloníte hlavu.'
    ],
    cisla: [['Nerv', 'kladkový nerv (IV. hlavový) – řídí jen tento sval']],
    zajimavost: 'Při obrně tohoto svalu lidé nevědomky naklánějí hlavu k rameni, aby se zbavili dvojitého vidění.',
    nemoci: ['silhani'], souvisi: ['kladka', 'dolni_sikmy']
  },
  dolni_sikmy: {
    nazev: 'Dolní šikmý sval', latinsky: 'musculus obliquus inferior', skupina: 'svaly',
    kratce: 'Zvedá oko a otáčí ho kolem osy pohledu opačně než horní šikmý',
    text: ['Jako jediný okohybný sval nezačíná v hrotu očnice, ale vpředu na jejím dně u nosu. Podbíhá pod okem šikmo dozadu a ke spánku. Zvedá pohled nahoru (hlavně když se díváme k nosu) a otáčí oko kolem osy pohledu horním okrajem ke spánku.'],
    cisla: [['Nerv', 'okohybný nerv (III. hlavový)']],
    nemoci: ['silhani'], souvisi: ['horni_sikmy', 'dolni_primy']
  },
  kladka: {
    nazev: 'Kladka', latinsky: 'trochlea', skupina: 'svaly',
    kratce: 'Chrupavčité očko, kterým prochází šlacha horního šikmého svalu',
    text: ['Malá smyčka z chrupavky a vaziva připevněná k čelní kosti u horního vnitřního okraje očnice. Šlacha horního šikmého svalu jí proklouzává jako lano kladkou a mění směr tahu.'],
    zajimavost: 'Kladku si můžete nahmatat: zatlačte prstem pod vnitřní konec obočí směrem nahoru.',
    souvisi: ['horni_sikmy']
  },
  prstenec: {
    nazev: 'Šlachový prstenec', latinsky: 'anulus tendineus communis', skupina: 'svaly',
    kratce: 'Vazivový kroužek v hrotu očnice, kde začínají přímé svaly',
    text: ['V nejhlubším místě očnice je vazivový prstenec, ze kterého vycházejí všechny čtyři přímé svaly. Jeho otvorem prochází zrakový nerv. Svaly se od něj rozbíhají dopředu jako kužel a oko objímají.'],
    zajimavost: 'Protože prstenec těsně obepíná zrakový nerv, bolí zánět zrakového nervu při pohybu očima.',
    souvisi: ['nerv', 'vnitrni_primy', 'zevni_primy', 'horni_primy', 'dolni_primy']
  },

  /* ---------- víčka a slzy (schéma Oko zepředu) ---------- */
  vicka: {
    nazev: 'Víčka', latinsky: 'palpebrae', skupina: 'okoli', schema: 'zepredu',
    kratce: 'Pohyblivé záclony, které oko chrání a roztírají po něm slzy',
    text: [
      'Víčka chrání oko před úrazem, světlem a vyschnutím. Každým mrknutím rozetřou po rohovce čerstvou vrstvu slz a odplaví nečistoty směrem k vnitřnímu koutku. Tvar jim dává tuhá vazivová ploténka (tarzus).',
      'Oko zavírá kruhový sval kolem víček, horní víčko zvedá zvláštní sval – zvedač. Když zvedač ochabne nebo ochrne jeho nerv, víčko poklesne (ptóza).'
    ],
    cisla: [['Mrkání', 'asi 15–20× za minutu, u obrazovky i třikrát méně'], ['Trvání mrknutí', 'asi 0,1–0,3 s']],
    zajimavost: 'Mrknutí patří k nejrychlejším obranným reflexům – víčko se začne zavírat už za několik setin sekundy po doteku rohovky.',
    nemoci: ['jecne_zrno', 'suche_oko'], souvisi: ['rasy', 'meibom']
  },
  rasy: {
    nazev: 'Řasy', latinsky: 'cilia', skupina: 'okoli', schema: 'zepredu',
    kratce: 'Chloupky na okraji víček, které zachytávají prach',
    text: ['Řasy lapají prach a kapičky potu. Jsou velmi citlivé: dotyk řasy spustí mrknutí dřív, než se cizí těleso dostane k oku. U kořene řas ústí drobné mazové a potní žlázky – jejich zánět je ječné zrno.'],
    cisla: [['Počet', 'asi 100–150 na horním a 50–75 na dolním víčku'], ['Životnost řasy', 'asi 3–5 měsíců']],
    nemoci: ['jecne_zrno'], souvisi: ['vicka']
  },
  meibom: {
    nazev: 'Meibomovy žlázy', latinsky: 'glandulae tarsales', skupina: 'okoli', schema: 'zepredu',
    kratce: 'Mazové žlázy ve víčkách, které tvoří olejovou vrstvu slz',
    text: ['V každém víčku je řada podlouhlých žlázek, které ústí na okraji víčka těsně za řasami. Při mrknutí vytlačí kapičku oleje, který se rozprostře po hladině slz a brání jejich odpařování. Když se žlázky ucpou, slzy se odpařují příliš rychle (suché oko) a může vzniknout nebolestivá bulka – vlčí zrno.'],
    cisla: [['Počet', 'asi 30 v horním a 25 v dolním víčku']],
    nemoci: ['suche_oko', 'jecne_zrno'], souvisi: ['slzny_film', 'vicka']
  },
  slzna_zlaza: {
    nazev: 'Slzná žláza', latinsky: 'glandula lacrimalis', skupina: 'okoli', schema: 'zepredu',
    kratce: 'Žláza nad zevním koutkem, která tvoří vodnatou část slz',
    text: ['Slzná žláza velikosti mandle je uložena pod horním zevním okrajem očnice. Vyrábí vodnatou složku slz – trochu neustále, hodně při podráždění oka nebo při pláči. Slzy obsahují soli, bílkoviny a látky ničící bakterie (lysozym).'],
    cisla: [['Běžná tvorba slz', 'asi 1 mikrolitr za minutu – zhruba 1 ml denně']],
    zajimavost: 'Slzy z cibule, slzy z dojetí a slzy, které oko jen zvlhčují, mají pokaždé trochu jiné složení.',
    nemoci: ['suche_oko'], souvisi: ['slzne_cesty', 'slzny_film']
  },
  slzne_cesty: {
    nazev: 'Slzné cesty', latinsky: 'puncta, canaliculi, saccus et ductus nasolacrimalis', skupina: 'okoli', schema: 'zepredu',
    kratce: 'Odtok slz z vnitřního koutku do nosu',
    text: ['Slzy stékají po oku k vnitřnímu koutku. Tam jsou na okraji horního i dolního víčka malé otvůrky – slzné body. Jimi se slzy při mrkání nasávají do kanálků, slzného vaku a slzovodem odtékají do nosní dutiny.'],
    zajimavost: 'Proto při pláči teče z nosu a proto po očních kapkách někdy cítíte jejich chuť v krku.',
    souvisi: ['slzna_zlaza', 'slzny_film']
  },
  slzny_film: {
    nazev: 'Slzný film', latinsky: 'pellicula lacrimalis', skupina: 'okoli', schema: 'zepredu',
    kratce: 'Tenounká třívrstvá vrstva slz na povrchu oka',
    text: [
      'Povrch oka kryje vrstvička slz tenčí než vlas. Má tři složky: u rohovky hlen ze spojivky, který slzy přidržuje na oku, uprostřed vodnatou vrstvu ze slzné žlázy a navrchu tenký olejový film z Meibomových žláz, který brání odpařování.',
      'Slzný film vyhlazuje povrch rohovky, takže je to vlastně první optická plocha oka. Když se mezi mrknutími protrhá, vidění se na chvíli rozmaže – typický příznak suchého oka.'
    ],
    nemoci: ['suche_oko'], souvisi: ['meibom', 'slzna_zlaza', 'spojivka', 'rohovka']
  },

  /* ---------- sítnice pod mikroskopem, cesta do mozku ---------- */
  tycinky_cipky: {
    nazev: 'Tyčinky a čípky', latinsky: 'photoreceptores', skupina: 'mozek', schema: 'sitnice',
    kratce: 'Světločivné buňky: tyčinky pro šero, čípky pro barvy a detaily',
    text: [
      'Tyčinky jsou nesmírně citlivé – stačí jim několik fotonů. Nerozlišují však barvy a vidí neostře. Je jich asi 120 milionů a jsou hlavně mimo střed sítnice. Díky nim vidíme za šera, ale jen v odstínech šedi.',
      'Čípků je asi 6 milionů a nejhustěji jsou natěsnané ve žluté skvrně. Potřebují víc světla, zato vidí ostře a barevně. Jsou tří druhů – citlivé na červenou, zelenou a modrou část spektra. Všechny barvy, které vnímáme, mozek skládá z poměru jejich signálů.',
      'Když jeden druh čípků chybí nebo pracuje jinak, vzniká porucha barvocitu.'
    ],
    cisla: [['Tyčinky', 'asi 120 milionů'], ['Čípky', 'asi 6 milionů'], ['Přivyknutí tmě', 'čípky asi 10 minut, tyčinky až 30–40 minut']],
    zajimavost: 'Po příchodu do tmy vidíte čím dál lépe ještě půl hodiny – tak dlouho se v tyčinkách obnovuje zrakový pigment.',
    nemoci: ['barvoslepost', 'retinitis_pigmentosa', 'vpmd'], souvisi: ['sitnice', 'zluta_skvrna']
  },
  zrakova_draha: {
    nazev: 'Zraková dráha', latinsky: 'chiasma opticum, tractus opticus, cortex visualis', skupina: 'mozek', schema: 'draha',
    kratce: 'Cesta signálu z oka do zrakové kůry v týlu',
    text: [
      'Zrakové nervy obou očí se za očnicemi setkají v křížení (chiasma). Tam vlákna z nosních polovin obou sítnic přejdou na opačnou stranu. Výsledek: vše, co vidíme vpravo, zpracovává levá polovina mozku, a naopak.',
      'Za křížením pokračují dráhy přes přepojovací stanici v mezimozku až do zrakové kůry v týlním laloku – úplně vzadu v hlavě. Teprve tam vzniká to, čemu říkáme vidění. Mozek spojí pohledy obou očí do jednoho prostorového vjemu a doplní, co chybí. Že je obraz na sítnici vzhůru nohama, mu nevadí.'
    ],
    zajimavost: 'Podle toho, jaká část zorného pole vypadne, pozná neurolog, kde přesně je dráha poškozená. Výpadek stejné poloviny zorného pole obou očí bývá následkem mozkové mrtvice.',
    nemoci: ['zanet_zrakoveho_nervu'], souvisi: ['nerv']
  }
};

/* ============================ NEMOCI A VADY ============================ */

const SKUPINY_NEMOCI = [
  { id: 'vady', nazev: 'Dioptrické vady', iko: '👓' },
  { id: 'cocka', nazev: 'Čočka', iko: '🌫️' },
  { id: 'tlak', nazev: 'Nitrooční tlak a zrakový nerv', iko: '🟢' },
  { id: 'sitnice', nazev: 'Sítnice a sklivec', iko: '🎞️' },
  { id: 'povrch', nazev: 'Přední část oka a víčka', iko: '💧' },
  { id: 'souhra', nazev: 'Souhra očí a vnímání barev', iko: '👀' }
];

/* nalehavost: 'ihned' = pohotovost, 'brzy' = oční lékař v řádu dnů, 'planovane' = běžná kontrola */
const NEMOCI = {
  kratkozrakost: {
    nazev: 'Krátkozrakost', jinak: 'myopie', skupina: 'vady', nalehavost: 'planovane',
    kratce: 'Do dálky rozmazaně, na blízko ostře',
    vyskyt: 'Má ji asi třetina Evropanů a přibývá jí, hlavně u dětí a mladých lidí.',
    text: [
      'Krátkozraké oko je nejčastěji příliš dlouhé. Rohovka a čočka pak zaostří obraz vzdálených předmětů už před sítnicí a na sítnici dopadne rozmazaný. Blízké předměty vidí oko ostře, protože jejich obraz vzniká dál a na sítnici se trefí.',
      'Stačí málo: prodloužení oka o jediný milimetr znamená asi −2,5 až −3 dioptrie. Vada obvykle začíná ve školním věku a zhoršuje se, dokud oko roste – většinou do 20 až 25 let.',
      'Vysoká krátkozrakost (zhruba nad −6 dioptrií) není jen otázka silnějších brýlí. Protažené oko má tenčí sítnici, a tím vyšší riziko jejího odchlípení, zeleného zákalu a poškození žluté skvrny. Proto mají silně krátkozrací lidé chodit na pravidelné kontroly očního pozadí.'
    ],
    priznaky: ['rozmazané vidění do dálky – tabule, značky, titulky, tváře', 'mhouření očí', 'u dětí sezení blízko televize, držení knihy u obličeje', 'horší vidění za šera a při řízení v noci'],
    rizika: ['krátkozrací rodiče', 'málo času venku na denním světle', 'dlouhá práce na blízko – čtení, telefon, tablet'],
    lecba: ['brýle s rozptylkami („minusové“ dioptrie)', 'kontaktní čočky', 'laserová operace rohovky nebo nitrooční čočka – až po ukončení růstu a stabilizaci vady', 'u dětí lze zhoršování zpomalit: pobyt venku, speciální brýlové a kontaktní čočky, kapky s nízkou koncentrací atropinu, noční tvrdé čočky (ortokeratologie)'],
    lekar: 'Objednejte se, když dítě nebo vy hůř vidíte do dálky. Ihned jděte, pokud se objeví záblesky, sprška mušek nebo stín v zorném poli – u krátkozrakých je vyšší riziko odchlípení sítnice.',
    prevence: 'U dětí pomáhají alespoň dvě hodiny denně venku a přestávky při práci na blízko.',
    casti: ['rohovka', 'cocka', 'sitnice', 'belima'],
    ukazky: [
      { scena: 'optika', iko: '📐', nazev: 'Kam dopadá obraz', popis: 'Paprsky se sbíhají před sítnicí; přidejte rozptylku', optika: { vada: -4, bryle: 0, vzdalenost: 0 } },
      { scena: 'videni', iko: '👓', nazev: 'Jak vidí krátkozraký', popis: 'Dálka mizí v mlze, blízko zůstává ostré', videni: { vada: 'kratkozrakost', sila: 0.5 } },
      { scena: 'model', iko: '🧊', nazev: 'Delší oko v modelu', popis: 'Posuvníkem oko prodloužíte', model: { stav: { osa: 2.4 }, rez: ['osovy', 0, 0], pohled: 'rez', posuvnik: 'osa' } },
      { scena: 'pozadi', iko: '🔴', nazev: 'Oční pozadí při vysoké krátkozrakosti', popis: 'Ztenčená sítnice, srpek u terče', pozadi: { nalez: 'myopie', stupen: 0.8 } }
    ]
  },
  dalekozrakost: {
    nazev: 'Dalekozrakost', jinak: 'hypermetropie', skupina: 'vady', nalehavost: 'planovane',
    kratce: 'Na blízko namáhavě a rozmazaně, při větší vadě i do dálky',
    vyskyt: 'Mírnou dalekozrakost má většina malých dětí a část dospělých o ní neví.',
    text: [
      'Dalekozraké oko je příliš krátké nebo láme světlo málo. Obraz by vznikl až za sítnicí. Mladé oko to umí napravit: vyklene čočku víc, než by muselo (akomoduje), a obraz si na sítnici přitáhne. Dělá to ale neustále, i při pohledu do dálky.',
      'Proto dalekozrací často vidí dobře, ale oči se jim unavují, bolí je hlava a při čtení se jim písmena slévají. S věkem čočka tuhne, schopnost doostřit klesá a vada se „objeví“ – nejdřív na blízko, později i do dálky.',
      'Děti se rodí mírně dalekozraké a oko jim postupně doroste. Větší neléčená dalekozrakost u dítěte ale může způsobit šilhání a tupozrakost.'
    ],
    priznaky: ['únava a pálení očí při čtení', 'bolest hlavy po práci na blízko', 'rozmazané vidění na blízko, při větší vadě i do dálky', 'u dětí šilhání k nosu, nechuť ke kreslení a prohlížení knížek'],
    rizika: ['dědičnost', 'krátké oko'],
    lecba: ['brýle se spojkami („plusové“ dioptrie)', 'kontaktní čočky', 'v dospělosti laserová operace nebo nitrooční čočka'],
    lekar: 'Objednejte se při únavě očí a bolestech hlavy při čtení. U dětí při podezření na šilhání co nejdřív – tupozrakost se dá léčit jen v dětství.',
    casti: ['rohovka', 'cocka', 'rasnate', 'predni_komora'],
    ukazky: [
      { scena: 'optika', iko: '📐', nazev: 'Kam dopadá obraz', popis: 'Ohnisko je za sítnicí; zkuste doostřit čočkou a přidat spojku', optika: { vada: 4, bryle: 0, vzdalenost: 0, vek: 45, sama: false } },
      { scena: 'videni', iko: '👓', nazev: 'Jak vidí dalekozraký', popis: 'Nejvíc se rozmaže blízko', videni: { vada: 'dalekozrakost', sila: 0.6 } },
      { scena: 'model', iko: '🧊', nazev: 'Kratší oko v modelu', popis: 'Posuvníkem oko zkrátíte', model: { stav: { osa: -1.6 }, rez: ['osovy', 0, 0], pohled: 'rez', posuvnik: 'osa' } }
    ]
  },
  astigmatismus: {
    nazev: 'Astigmatismus', jinak: 'cylindrická vada', skupina: 'vady', nalehavost: 'planovane',
    kratce: 'Rohovka není stejně zakřivená ve všech směrech – obraz je roztažený',
    vyskyt: 'Malý astigmatismus má většina lidí; korekci potřebuje asi třetina.',
    text: [
      'Ideální rohovka je zakřivená jako kulový vrchlík – ve všech směrech stejně. Astigmatická rohovka připomíná spíš lžíci nebo ragbyový míč: v jednom směru je strmější než v druhém. Světlo se pak nesejde do jednoho bodu, ale do dvou krátkých čárek v různé hloubce.',
      'Obraz je rozmazaný a roztažený jedním směrem, a to na blízko i na dálku. Svislé čáry mohou být ostré a vodorovné rozmazané, nebo naopak. Světla v noci mají paprsky. Astigmatismus se často kombinuje s krátkozrakostí nebo dalekozrakostí.'
    ],
    priznaky: ['neostré vidění na všechny vzdálenosti', 'zaměňování podobných písmen a číslic (8 a 3, H a N)', 'únava očí, bolest hlavy, mhouření', 'paprsky a šmouhy kolem světel v noci'],
    rizika: ['dědičnost', 'jizvy a onemocnění rohovky', 'náhle rostoucí astigmatismus u mladého člověka může být keratokonus'],
    lecba: ['brýle s cylindrickými (torickými) skly – mají různou sílu v různých směrech', 'torické kontaktní čočky', 'laserová operace rohovky', 'při operaci šedého zákalu torická nitrooční čočka'],
    lekar: 'Objednejte se při neostrém vidění a únavě očí. Rychle se měnící astigmatismus nechte vyšetřit dřív.',
    casti: ['rohovka', 'cocka'],
    ukazky: [
      { scena: 'optika', iko: '📐', nazev: 'Dvě ohniska místo jednoho', popis: 'Svislý a vodorovný řez okem zaostří jinam', optika: { vada: 0, astigmatismus: 2.5, vzdalenost: 0 } },
      { scena: 'videni', iko: '👓', nazev: 'Jak vidí astigmatik', popis: 'Obraz roztažený jedním směrem; otočte osu', videni: { vada: 'astigmatismus', sila: 0.6 } }
    ]
  },
  presbyopie: {
    nazev: 'Vetchozrakost', jinak: 'presbyopie, „krátké ruce“', skupina: 'vady', nalehavost: 'planovane',
    kratce: 'Po čtyřicítce čočka tuhne a oko hůř zaostří na blízko',
    vyskyt: 'Týká se každého – není to nemoc, ale přirozené stárnutí čočky.',
    text: [
      'Aby oko zaostřilo na blízko, musí se čočka vyklenout. V dětství je měkká a zvládne přidat přes deset dioptrií. Celý život ale roste a tuhne. Kolem 45 let zbývá asi čtyři až pět dioptrií, v šedesáti sotva jedna.',
      'Nejbližší bod, na který oko ještě zaostří, se proto vzdaluje: desetileté dítě přečte text 7 cm před očima, čtyřicátník potřebuje asi 15–20 cm, v pětačtyřiceti 20–25 cm a po padesátce už ruce přestávají stačit. Krátkozrací mají výhodu – stačí jim sundat brýle.',
      'Oční cviky ani kapky tuhnutí čočky nezastaví. Brýle na čtení oči „nekazí“ – jen nahrazují to, co čočka už nezvládne.'
    ],
    priznaky: ['oddalování čteného textu', 'potřeba silnějšího světla ke čtení', 'únava a bolest hlavy při práci na blízko', 'pomalé přeostřování mezi dálkou a blízkem'],
    rizika: ['věk – začíná mezi 40. a 45. rokem', 'dalekozrací ji pocítí dřív'],
    lecba: ['brýle na čtení', 'bifokální nebo multifokální (progresivní) brýle', 'multifokální kontaktní čočky', 'při operaci šedého zákalu lze zvolit multifokální nitrooční čočku'],
    lekar: 'První brýle na čtení si nechte předepsat u očního lékaře nebo optometristy – při té příležitosti vám změří nitrooční tlak a prohlédne oční pozadí.',
    casti: ['cocka', 'rasnate', 'zaves'],
    ukazky: [
      { scena: 'optika', iko: '📐', nazev: 'Čočka podle věku', popis: 'Posuňte věk a předmět přibližte – kdy oko přestane stačit?', optika: { vada: 0, vek: 55, vzdalenost: 3, sama: true } },
      { scena: 'videni', iko: '👓', nazev: 'Jak vidí vetchozraký', popis: 'Dálka ostrá, telefon v ruce rozmazaný', videni: { vada: 'presbyopie', sila: 0.6 } },
      { scena: 'model', iko: '🧊', nazev: 'Zaostřování v modelu', popis: 'Sledujte čočku, závěs a řasnaté těleso', model: { stav: {}, rez: ['osovy', 0, 0], pohled: 'predni', posuvnik: 'akomodace' } }
    ]
  },
  sedy_zakal: {
    nazev: 'Šedý zákal', jinak: 'katarakta', skupina: 'cocka', nalehavost: 'planovane',
    kratce: 'Čočka se zakalí a vidění se zamlží jako přes špinavé sklo',
    vyskyt: 'Po 65. roce má počínající zákal většina lidí. Operace šedého zákalu je nejčastější operací vůbec.',
    text: [
      'Čočka je průhledná díky přesně uspořádaným bílkovinám. S věkem se bílkoviny shlukují a čočka se kalí a žloutne – nejčastěji v jádře, někdy v kůře nebo pod zadním pouzdrem. Světlo se v ní rozptyluje a na sítnici dopadá méně kontrastní, zamlžený obraz.',
      'Zákal postupuje pomalu, roky. Zpočátku stačí jiné brýle a lepší světlo. Kapky, léky ani cviky zakalenou čočku nevyčistí – jediná léčba je operace. Nemusí se čekat, až zákal „dozraje“: operuje se, když začne vadit při běžných činnostech.',
      'Při operaci chirurg drobným řezem (asi 2 mm) otevře pouzdro čočky, ultrazvukem její obsah rozmělní a odsaje a do pouzdra vloží složenou umělou čočku, která se sama rozvine. Zákrok trvá 15–20 minut, dělá se ambulantně a znecitliví se jen kapkami. Umělá čočka vydrží celý život a zároveň může odstranit dioptrie.'
    ],
    priznaky: ['zamlžené, matné vidění', 'oslnění protisvětlem a světly aut', 'kruhy (halo) kolem světel', 'vybledlé barvy se žlutohnědým nádechem', 'horší vidění za šera', 'častá změna dioptrií; někdy přechodně lepší čtení bez brýlí'],
    rizika: ['věk', 'cukrovka', 'kouření', 'sluneční (UV) záření', 'dlouhodobé užívání kortikoidů', 'úraz nebo zánět oka', 'vzácně vrozený'],
    lecba: ['v počátku silnější brýle a dobré osvětlení', 'operace s vložením umělé nitrooční čočky', 'pokud se po letech zakalí pouzdro za umělou čočkou („druhotný zákal“), odstraní se bezbolestně laserem'],
    lekar: 'Objednejte se, když vás zamlžené vidění nebo oslnění začne omezovat – při čtení, řízení, poznávání tváří.',
    prevence: 'Sluneční brýle s UV filtrem, nekouřit, dobře léčit cukrovku.',
    casti: ['cocka'],
    ukazky: [
      { scena: 'videni', iko: '👓', nazev: 'Jak vidí člověk se zákalem', popis: 'Mlha, žlutý nádech, oslnění – zkuste noční scénu', videni: { vada: 'sedy_zakal', sila: 0.6, obraz: 'noc' } },
      { scena: 'model', iko: '🧊', nazev: 'Zakalená čočka v modelu', popis: 'Posuvníkem zákal zesílíte', model: { stav: { zakal: 0.75 }, rez: ['zadny'], pohled: 'zepredu', posuvnik: 'zakal' } },
      { scena: 'optika', iko: '📐', nazev: 'Po operaci: umělá čočka', popis: 'Tenká umělá čočka nahradí vlastní; nezaostřuje, proto brýle na čtení', optika: { vada: 0, cocka: 'umela', vzdalenost: 0 } }
    ]
  },
  glaukom: {
    nazev: 'Zelený zákal', jinak: 'glaukom', skupina: 'tlak', nalehavost: 'brzy',
    kratce: 'Postupné odumírání zrakového nervu, obvykle při zvýšeném nitroočním tlaku',
    vyskyt: 'Asi 2–3 % lidí nad 40 let; zhruba polovina z nich o nemoci neví.',
    text: [
      'Oko je naplněné tekutinou pod mírným tlakem – jen díky němu drží tvar. Komorová voda se neustále tvoří a v komorovém úhlu odtéká. Když odtok vázne, tlak stoupá a utlačuje nejcitlivější místo: vlákna zrakového nervu tam, kde opouštějí oko. Vlákna postupně odumírají a už se neobnoví.',
      'Nejčastější forma (s otevřeným úhlem) nebolí a dlouho nemá žádné příznaky. První výpadky vznikají nenápadně mimo střed – obloukem kolem místa, kam se díváme, a na straně u nosu. Postupně se spojují a zorné pole se zužuje; mozek výpadky doplňuje a ostré vidění uprostřed vydrží nejdéle. Člověk si potíží všimne, až když je velká část nervu nenávratně ztracená. Proto se glaukomu říká tichý zloděj zraku.',
      'Vzácnější je akutní uzávěr komorového úhlu: duhovka náhle ucpe odtok a tlak během hodin vystřelí na několikanásobek. To je naléhavý stav – projevuje se krutou bolestí oka a hlavy, zarudnutím, zamlženým viděním s duhovými kruhy kolem světel a často zvracením. Bez rychlé léčby hrozí slepota během dnů.',
      'Zelený zákal nelze vyléčit, ale dá se zastavit nebo výrazně zpomalit snížením tlaku. S šedým zákalem má společné jen jméno.'
    ],
    priznaky: ['otevřený úhel: dlouho nic, později výpadky mimo střed zorného pole (zprvu u nosu a v oblouku kolem středu), zakopávání, přehlížení věcí po stranách', 'akutní uzávěr úhlu: silná bolest oka a půlky hlavy, červené oko, zamlžené vidění, duhové kruhy kolem světel, nevolnost a zvracení, oko tvrdé na pohmat'],
    rizika: ['věk nad 40 let', 'glaukom u rodičů nebo sourozenců (několikanásobné riziko)', 'vyšší nitrooční tlak', 'vyšší krátkozrakost (otevřený úhel) nebo dalekozrakost (uzávěr úhlu)', 'dlouhodobé užívání kortikoidů', 'cukrovka, nízký krevní tlak, migréna'],
    lecba: ['oční kapky – jedny zlepšují odtok komorové vody, jiné tlumí její tvorbu; kapou se doživotně a pravidelně', 'laser: ošetření trámčiny (SLT) nebo otvor v duhovce (iridotomie) při úzkém úhlu', 'operace, která vytvoří nový odtok, nebo drobné implantáty', 'akutní záchvat: okamžitě léky na snížení tlaku a laser'],
    lekar: 'Akutní záchvat – krutá bolest oka, zamlžené vidění, duhové kruhy kolem světel – znamená jet ihned na oční pohotovost. Jinak si po čtyřicítce nechte jednou za dva až čtyři roky změřit nitrooční tlak a prohlédnout zrakový nerv, při glaukomu v rodině častěji.',
    prevence: 'Jediná účinná prevence slepoty je včasné odhalení při preventivní prohlídce.',
    casti: ['trabekula', 'schlemm', 'komorova_voda', 'predni_komora', 'terc', 'nerv', 'rasnate'],
    ukazky: [
      { scena: 'voda', iko: '💧', nazev: 'Komorová voda a tlak', popis: 'Zanesený odtok zvyšuje tlak – vyzkoušejte', voda: { odtok: 0.35, typ: 'otevreny' } },
      { scena: 'videni', iko: '👓', nazev: 'Jak vidí člověk s glaukomem', popis: 'Výpadky v obloucích kolem středu a od okrajů', videni: { vada: 'glaukom', sila: 0.6 } },
      { scena: 'pozadi', iko: '🔴', nazev: 'Terč zrakového nervu', popis: 'Prohlubeň terče se s úbytkem vláken zvětšuje', pozadi: { nalez: 'glaukom', stupen: 0.7 } },
      { scena: 'model', iko: '🧊', nazev: 'Uzávěr komorového úhlu', popis: 'Duhovka se vyklene a ucpe odtok', model: { stav: { bombe: 1, zornice: 5 }, rez: ['osovy', 0, 0], pohled: 'uhel', posuvnik: 'bombe' } }
    ]
  },
  vpmd: {
    nazev: 'Makulární degenerace', jinak: 'věkem podmíněná makulární degenerace, VPMD', skupina: 'sitnice', nalehavost: 'brzy',
    kratce: 'Poškození žluté skvrny – vypadává střed zorného pole',
    vyskyt: 'Nejčastější příčina těžké ztráty zraku u lidí nad 60 let ve vyspělých zemích.',
    text: [
      'Žlutá skvrna je malé místo uprostřed sítnice, kterým čteme a poznáváme tváře. S věkem se pod ní mohou hromadit odpadní látky v podobě žlutých ložisek (drúz) a světločivné buňky i jejich podpůrná vrstva postupně odumírají.',
      'Suchá forma je častější (asi 85–90 % případů) a postupuje pomalu, roky. Vlhká forma je vzácnější, ale nebezpečnější: pod žlutou skvrnu vrůstají z cévnatky nové křehké cévky, které prosakují a krvácejí. Vidění se může výrazně zhoršit během týdnů.',
      'Nemoc postihuje jen střed. Okrajové vidění zůstává, takže člověk úplně neoslepne a v prostoru se orientuje – nemůže ale číst, řídit ani rozeznat obličej.',
      'Na vlhkou formu existuje účinná léčba: opakované injekce léku přímo do oka, které růst cévek zastaví. Účinkuje ale jen tehdy, když se začne včas.'
    ],
    priznaky: ['rovné čáry se vlní nebo lámou (zárubně, řádky, dlaždičky)', 'rozmazané nebo vybledlé místo uprostřed', 'tmavá skvrna ve středu zorného pole', 'potíže se čtením a poznáváním obličejů', 'potřeba silnějšího světla'],
    rizika: ['věk nad 60 let', 'kouření – riziko je dvoj- až čtyřnásobné', 'výskyt v rodině', 'vysoký krevní tlak, obezita, nezdravá strava'],
    lecba: ['suchá forma: sledování, zdravý životní styl, u středně pokročilé formy doplňky stravy podle doporučení lékaře (vitaminy C a E, zinek, lutein, zeaxantin)', 'vlhká forma: opakované injekce do oka (léky proti růstu cév)', 'pomůcky pro slabozraké – lupy, zvětšování textu, předčítání'],
    lekar: 'Když se rovné čáry začnou vlnit nebo se uprostřed objeví skvrna, navštivte očního lékaře během několika dnů – u vlhké formy rozhoduje čas.',
    prevence: 'Nekouřit, jíst listovou zeleninu a ryby, chránit oči před sluncem. Po šedesátce si jednou týdně zkontrolovat každé oko zvlášť Amslerovou mřížkou.',
    casti: ['zluta_skvrna', 'sitnice', 'cevnatka', 'tycinky_cipky'],
    ukazky: [
      { scena: 'videni', iko: '👓', nazev: 'Jak vidí člověk s VPMD', popis: 'Skvrna je vždy tam, kam se díváte – pohybujte ukazatelem', videni: { vada: 'vpmd', sila: 0.6 } },
      { scena: 'pozadi', iko: '🔴', nazev: 'Žlutá skvrna na očním pozadí', popis: 'Drúzy, úbytek tkáně, u vlhké formy krvácení', pozadi: { nalez: 'vpmd_sucha', stupen: 0.6 } },
      { scena: 'test:amsler', iko: '#️⃣', nazev: 'Amslerova mřížka', popis: 'Jednoduchý domácí test žluté skvrny' }
    ]
  },
  diabeticka_retinopatie: {
    nazev: 'Diabetická retinopatie', jinak: 'poškození sítnice cukrovkou', skupina: 'sitnice', nalehavost: 'brzy',
    kratce: 'Cukrovka poškozuje drobné cévy sítnice – dlouho bez příznaků',
    vyskyt: 'Po dvaceti letech cukrovky má změny na sítnici většina diabetiků. Jedna z hlavních příčin slepoty v produktivním věku.',
    text: [
      'Dlouhodobě vysoká hladina cukru v krvi ničí stěny nejjemnějších cév. V sítnici se cévky nejdřív vydouvají (mikroaneuryzmata), prosakují a drobně krvácejí. Kolem prosakujících míst se usazují tukové látky. Pokud otok postihne žlutou skvrnu, zhorší se ostré vidění.',
      'Když se cévky ucpávají a sítnice trpí nedostatkem kyslíku, začne si „volat o pomoc“ – tvoří se nové cévy. Jsou ale křehké, rostou po povrchu sítnice a do sklivce a snadno prasknou. Krev ve sklivci náhle zatemní vidění a vazivo, které cévy provází, může sítnici odtrhnout. Tomuto stadiu se říká proliferativní.',
      'Zrádné je, že člověk dlouho nic nepozná – vidí dobře, i když je sítnice už vážně poškozená. Včasná léčba přitom dokáže většině případů slepoty zabránit.'
    ],
    priznaky: ['dlouho žádné', 'rozmazané nebo kolísavé vidění', 'tmavé skvrny a plovoucí „saze“', 'náhlé zatemnění zraku při krvácení do sklivce'],
    rizika: ['délka trvání cukrovky', 'špatně vyrovnaná hladina cukru', 'vysoký krevní tlak a tuky v krvi', 'kouření', 'těhotenství, onemocnění ledvin'],
    lecba: ['dobrá kompenzace cukrovky, krevního tlaku a tuků – základ', 'injekce do oka při otoku žluté skvrny a novotvořených cévách', 'laserové ošetření sítnice', 'operace sklivce (vitrektomie) při krvácení nebo tahu za sítnici'],
    lekar: 'Každý diabetik má chodit na vyšetření očního pozadí jednou ročně, i když vidí dobře. Při náhlém zhoršení zraku ihned.',
    prevence: 'Dobře vyrovnaná cukrovka a tlak snižují riziko poškození zraku o desítky procent.',
    casti: ['cevy_sitnice', 'sitnice', 'zluta_skvrna', 'sklivec'],
    ukazky: [
      { scena: 'pozadi', iko: '🔴', nazev: 'Oční pozadí diabetika', popis: 'Od prvních teček po novotvořené cévy', pozadi: { nalez: 'diabeticka', stupen: 0.5 } },
      { scena: 'videni', iko: '👓', nazev: 'Jak vidí člověk s retinopatií', popis: 'Skvrny a mlhavá místa v obraze', videni: { vada: 'diabeticka', sila: 0.6 } }
    ]
  },
  odchlipeni_sitnice: {
    nazev: 'Odchlípení sítnice', jinak: 'amoce sítnice', skupina: 'sitnice', nalehavost: 'ihned',
    kratce: 'Sítnice se oddělí od podkladu a přestává vidět – naléhavý stav',
    vyskyt: 'Asi 1 případ na 10 000 lidí ročně; u silně krátkozrakých mnohem častěji.',
    text: [
      'Sítnice ke stěně oka jen přiléhá. Když se smršťující sklivec od ní odlučuje, může ji v některém místě natrhnout. Trhlinou pak pod sítnici zatéká tekutina a odlupuje ji od podkladu jako tapetu od vlhké zdi.',
      'Odchlípená sítnice je odříznutá od výživy z cévnatky a přestává pracovat. V zorném poli se objeví stín, který roste. Dokud je žlutá skvrna přiložená, dá se ostré vidění zachránit – proto záleží na hodinách a dnech.',
      'Odchlípení nebolí. Varovné příznaky – záblesky a náhlá sprška mušek – přicházejí už při vzniku trhliny, kdy ještě stačí ošetření laserem.'
    ],
    priznaky: ['záblesky světla na okraji zorného pole, i při zavřených očích', 'náhlá sprška tmavých teček, „sazí“ nebo pavučin', 'tmavý stín nebo clona, která se nasouvá ze strany, shora nebo zdola', 'náhlé zhoršení vidění – bez bolesti'],
    rizika: ['vyšší krátkozrakost', 'věk nad 50 let', 'stav po operaci šedého zákalu', 'úraz oka nebo hlavy', 'odchlípení na druhém oku nebo v rodině'],
    lecba: ['samotná trhlina: laser nebo zmrazení jejího okolí, aby sítnice „přirostla“', 'odchlípení: operace – plynová bublina v oku, plomba přišitá na oko zvenčí nebo odstranění sklivce (vitrektomie)', 'po operaci s plynem je nutná určitá poloha hlavy a nesmí se létat'],
    lekar: 'Záblesky, náhlá sprška mušek nebo stín v zorném poli = ještě týž den na oční pohotovost. Nečekejte, jestli to přejde.',
    casti: ['sitnice', 'sklivec', 'zluta_skvrna', 'cevnatka'],
    ukazky: [
      { scena: 'model', iko: '🧊', nazev: 'Odchlípená sítnice v modelu', popis: 'Posuvníkem necháte odchlípení postupovat', model: { stav: { odchlipeni: 0.55, pvd: 0.6 }, rez: ['osovy', 0, 125], pohled: { misto: [-44, -40, 52], cil: [0, 1, -2] }, posuvnik: 'odchlipeni' } },
      { scena: 'videni', iko: '👓', nazev: 'Jak to vidí pacient', popis: 'Záblesky, sprška mušek a clona z okraje', videni: { vada: 'odchlipeni', sila: 0.5 } },
      { scena: 'pozadi', iko: '🔴', nazev: 'Odchlípení na očním pozadí', popis: 'Zvlněná šedavá sítnice s trhlinou', pozadi: { nalez: 'odchlipeni', stupen: 0.6, siroke: true } }
    ]
  },
  sklivcove_zakalky: {
    nazev: 'Mušky před očima', jinak: 'sklivcové zákalky, zadní odloučení sklivce', skupina: 'sitnice', nalehavost: 'planovane',
    kratce: 'Plovoucí tečky, vlákna a pavučinky – stíny ve sklivci',
    vyskyt: 'Vidí je skoro každý; přibývají s věkem a u krátkozrakých.',
    text: [
      'Sklivec je v mládí čirý gel. Postupně řídne a jeho jemná vlákna se shlukují. Shluky vrhají na sítnici stíny, které vidíme jako průsvitné tečky, červíky nebo pavučinky. Nejlépe jsou vidět proti světlé ploše – obloze, sněhu, bílé zdi. Když pohnete okem, plují se zpožděním a „uhýbají“ pohledu.',
      'Po šedesátce se sklivec u většiny lidí smrští a odloučí od sítnice. Bývá to provázeno novou velkou muškou (často ve tvaru kroužku) a někdy záblesky. Ve většině případů je to neškodné a mozek se mušky časem naučí přehlížet.',
      'Asi u každého desátého člověka však sklivec při odlučování sítnici natrhne. Proto má být nová náhlá sprška mušek nebo záblesky vždy vyšetřena.'
    ],
    priznaky: ['průsvitné tečky, vlákna, kroužky plovoucí v zorném poli', 'pohybují se s okem a po zastavení doplouvají', 'výraznější proti světlému pozadí'],
    rizika: ['věk', 'krátkozrakost', 'stav po operaci šedého zákalu', 'úraz nebo zánět oka'],
    lecba: ['většinou žádná – mušky časem klesnou mimo osu pohledu a přestanou vadit', 'pomůže pohnout okem nahoru a dolů, mušky odplují', 'jen výjimečně, když výrazně ruší, se zvažuje operace sklivce'],
    lekar: 'Dlouholeté mušky, které se nemění, stačí zmínit při běžné kontrole. Náhlý nárůst počtu, záblesky nebo stín = vyšetření do 24 hodin.',
    casti: ['sklivec', 'sitnice'],
    ukazky: [
      { scena: 'videni', iko: '👓', nazev: 'Jak vypadají mušky', popis: 'Pohybujte ukazatelem – mušky plují se zpožděním', videni: { vada: 'zakalky', sila: 0.5 } },
      { scena: 'model', iko: '🧊', nazev: 'Odloučení sklivce v modelu', popis: 'Sklivec se smrští a odstoupí od sítnice', model: { stav: { pvd: 0.8 }, rez: ['osovy', 0, 0], pohled: 'rez', posuvnik: 'pvd' } }
    ]
  },
  okluze_cev: {
    nazev: 'Uzávěr cévy sítnice', jinak: 'okluze sítnicové tepny nebo žíly, „oční mrtvice“', skupina: 'sitnice', nalehavost: 'ihned',
    kratce: 'Náhlá bezbolestná ztráta nebo zamlžení zraku jednoho oka',
    vyskyt: 'Hlavně u starších lidí s vysokým tlakem, cukrovkou a aterosklerózou.',
    text: [
      'Sítnice má jedinou přívodní tepnu a jedinou odvodnou žílu. Když se ucpe tepna – nejčastěji vmetkem z krkavice nebo ze srdce – sítnice zůstane bez kyslíku a zrak zmizí během vteřin. Je to obdoba mozkové mrtvice a stejně naléhavá: sítnice vydrží bez krve jen desítky minut.',
      'Při uzávěru žíly krev nemůže odtékat, žíly se přeplní a sítnice prosákne krví a otokem. Vidění se zamlží během hodin, často po probuzení.',
      'Obojí je zároveň varováním, že podobná příhoda hrozí i v mozku nebo srdci – je třeba vyšetřit cévy a srdce.'
    ],
    priznaky: ['tepna: náhlá, úplná nebo částečná ztráta zraku jednoho oka bez bolesti', 'žíla: náhlé zamlžení, skvrny, výpadek části pole', 'někdy předchází krátké přechodné zatmění zraku – i když samo odezní, je to důvod k vyšetření ještě týž den (hrozí mrtvice)'],
    rizika: ['vysoký krevní tlak', 'cukrovka, vysoký cholesterol, kouření', 'poruchy srdečního rytmu, zúžení krkavic', 'zelený zákal', 'zvýšená srážlivost krve'],
    lecba: ['tepna: okamžitý převoz do nemocnice; někdy lze cévu zprůchodnit jako u mrtvice', 'žíla: injekce do oka proti otoku, laser', 'vždy léčba základní příčiny – tlak, srdce, cévy'],
    lekar: 'Náhlá ztráta zraku jednoho oka = volejte 155 nebo jeďte ihned do nemocnice, i když to nebolí.',
    casti: ['cevy_sitnice', 'sitnice', 'terc'],
    ukazky: [
      { scena: 'pozadi', iko: '🔴', nazev: 'Uzávěr žíly na očním pozadí', popis: 'Sítnice plná krvácení, přeplněné žíly', pozadi: { nalez: 'okluze_zily', stupen: 0.7 } },
      { scena: 'pozadi', iko: '⚪', nazev: 'Uzávěr tepny', popis: 'Bledá sítnice a třešňově červená skvrna', pozadi: { nalez: 'okluze_tepny', stupen: 0.8 } }
    ]
  },
  retinitis_pigmentosa: {
    nazev: 'Pigmentová degenerace sítnice', jinak: 'retinitis pigmentosa', skupina: 'sitnice', nalehavost: 'planovane',
    kratce: 'Dědičné onemocnění: šeroslepost a postupné zužování zorného pole',
    vyskyt: 'Vzácné – asi 1 člověk ze 4 000.',
    text: [
      'Skupina dědičných nemocí, při kterých postupně odumírají světločivné buňky sítnice – nejdřív tyčinky na okrajích. Prvním příznakem bývá už v dětství nebo mládí špatné vidění za šera. Později se zorné pole zužuje k „tunelovému“ vidění; ostré vidění uprostřed může vydržet desítky let.',
      'Na očním pozadí jsou typické tmavé shluky pigmentu připomínající kostní buňky, zúžené cévy a bledý terč.'
    ],
    priznaky: ['šeroslepost – potíže za soumraku a v kině', 'narážení do předmětů po stranách', 'pomalé přivykání tmě', 'postupné zužování zorného pole'],
    rizika: ['dědičnost – nemoc v rodině'],
    lecba: ['nemoc zatím nelze vyléčit', 'pro jednu vzácnou genetickou formu existuje genová léčba', 'tmavé brýle, pomůcky pro slabozraké, nácvik orientace', 'léčba přidružených potíží (šedý zákal, otok žluté skvrny)'],
    lekar: 'Při šerosleposti nebo zužování zorného pole se objednejte k očnímu lékaři; doporučí genetické vyšetření.',
    casti: ['tycinky_cipky', 'sitnice'],
    ukazky: [
      { scena: 'videni', iko: '👓', nazev: 'Tunelové vidění', popis: 'Vidět je jen úzký střed; v noční scéně téměř nic', videni: { vada: 'rp', sila: 0.6 } },
      { scena: 'pozadi', iko: '🔴', nazev: 'Oční pozadí', popis: 'Shluky pigmentu, úzké cévy, bledý terč', pozadi: { nalez: 'rp', stupen: 0.7, siroke: true } }
    ]
  },
  zanet_zrakoveho_nervu: {
    nazev: 'Zánět zrakového nervu', jinak: 'optická neuritida', skupina: 'tlak', nalehavost: 'ihned',
    kratce: 'Pokles zraku jednoho oka během dní, bolest při pohybu oka, vybledlé barvy',
    vyskyt: 'Hlavně mladí dospělí, častěji ženy.',
    text: [
      'Zánět poškodí obal nervových vláken zrakového nervu a signál z oka do mozku se zpomalí a zeslábne. Zrak jednoho oka se zhorší během hodin až dnů, barvy vyblednou (červená vypadá jako vybledlá růžová) a pohyb očí bolí.',
      'Zrak se většinou během týdnů až měsíců z velké části vrátí i bez léčby. Zánět zrakového nervu však může být prvním projevem roztroušené sklerózy, proto následuje neurologické vyšetření.'
    ],
    priznaky: ['zhoršení zraku jednoho oka během hodin až dní', 'bolest za okem, hlavně při pohybu očí', 'vybledlé barvy, snížený kontrast', 'skvrna uprostřed zorného pole'],
    rizika: ['věk 20–40 let', 'ženy', 'roztroušená skleróza a jiná autoimunitní onemocnění'],
    lecba: ['kortikoidy v infuzích urychlí návrat zraku', 'neurologické vyšetření a magnetická rezonance', 'léčba základního onemocnění'],
    lekar: 'Při poklesu zraku s bolestí při pohybu oka navštivte očního lékaře do 24 hodin.',
    casti: ['nerv', 'terc', 'zrakova_draha'],
    ukazky: [
      { scena: 'videni', iko: '👓', nazev: 'Jak to vidí pacient', popis: 'Šedavý střed a vybledlé barvy', videni: { vada: 'neuritida', sila: 0.6 } },
      { scena: 'pozadi', iko: '🔴', nazev: 'Oteklý terč', popis: 'Jen asi u třetiny nemocných; jinak je pozadí zprvu normální', pozadi: { nalez: 'otok_terce', stupen: 0.7 } }
    ]
  },
  zanet_spojivek: {
    nazev: 'Zánět spojivek', jinak: 'konjunktivitida, „růžové oko“', skupina: 'povrch', nalehavost: 'planovane',
    kratce: 'Červené, pálící, slzící oko s výtokem – nejčastější oční nemoc',
    vyskyt: 'Velmi častý, hlavně u dětí; virový zánět je nakažlivý.',
    text: [
      'Spojivka reaguje na podráždění rozšířením cév a zvýšenou tvorbou hlenu. Příčinou bývají viry (nejčastěji, často spolu s rýmou), bakterie nebo alergie.',
      'Virový zánět začíná obvykle na jednom oku, za pár dnů přejde na druhé, výtok je vodnatý a odezní sám za jeden až dva týdny. Při bakteriálním je výtok hustý, žlutozelený a ráno slepuje víčka. Alergický postihuje obě oči najednou a hlavně svědí.',
      'Vidění zůstává dobré a oko nebolí – jen pálí a řeže. Bolest, světloplachost nebo zhoršené vidění k obyčejnému zánětu spojivek nepatří a ukazují na vážnější onemocnění.'
    ],
    priznaky: ['zarudnutí bělma', 'pálení, řezání, pocit písku v oku', 'slzení a výtok, ráno slepená víčka', 'svědění (hlavně při alergii)', 'otok víček'],
    rizika: ['kontakt s nemocným, společné ručníky', 'nachlazení', 'alergie na pyl, roztoče, zvířata', 'kontaktní čočky', 'chlorovaná voda, kouř, prach'],
    lecba: ['virový: umělé slzy, studené obklady, hygiena – antibiotika nepomáhají', 'bakteriální: antibiotické kapky nebo mast', 'alergický: kapky proti alergii, vyhnout se alergenu', 'nemnout oči, mýt si ruce, vlastní ručník; kontaktní čočky po dobu zánětu nenosit'],
    lekar: 'K lékaři jděte, když oko bolí, vadí mu světlo, zhorší se vidění, nosíte kontaktní čočky, jde o novorozence nebo se stav do několika dnů nelepší.',
    casti: ['spojivka', 'slzny_film', 'vicka'],
    ukazky: [
      { scena: 'model', iko: '🧊', nazev: 'Zarudlá spojivka v modelu', popis: 'Rozšířené cévky na bělmu', model: { stav: { zarudnuti: 0.85 }, rez: ['zadny'], pohled: { misto: [-30, 10, 52], cil: [0, 0, 6] }, posuvnik: 'zarudnuti' } },
      { scena: 'schema:zepredu', iko: '👁️', nazev: 'Oko zepředu', popis: 'Kde je spojivka, víčka a slzné cesty' }
    ]
  },
  krvaceni_pod_spojivku: {
    nazev: 'Krvácení pod spojivku', jinak: 'sufuze, hyposfagma', skupina: 'povrch', nalehavost: 'planovane',
    kratce: 'Jasně červená skvrna na bělmu – vypadá hrozivě, ale je neškodná',
    vyskyt: 'Časté, hlavně u starších lidí.',
    text: [
      'Pod průhlednou spojivkou praskne drobná cévka a krev se rozlije po bělmu. Vznikne ostře ohraničená, sytě červená skvrna. Nebolí, nesvědí, vidění je normální – člověk si jí často všimne až v zrcadle nebo ho na ni upozorní okolí.',
      'Je to obdoba modřiny. Během jednoho až dvou týdnů se sama vstřebá, při tom může měnit barvu do žluta. Kapky vstřebávání neurychlí.'
    ],
    priznaky: ['sytě červená plocha na bělmu', 'bez bolesti a bez zhoršení zraku', 'někdy lehký pocit tlaku'],
    rizika: ['silný kašel, kýchnutí, zvracení, zvedání břemen', 'mnutí oka, drobný úraz', 'vysoký krevní tlak', 'léky na ředění krve'],
    lecba: ['není potřeba – vstřebá se sama', 'při pocitu škrábání umělé slzy'],
    lekar: 'K lékaři, pokud krvácení vzniklo po úrazu, oko bolí, zhoršilo se vidění, opakuje se, nebo užíváte léky na ředění krve. Nechte si změřit krevní tlak.',
    casti: ['spojivka', 'belima'],
    ukazky: [
      { scena: 'model', iko: '🧊', nazev: 'Krev pod spojivkou v modelu', popis: 'Ostře ohraničená červená skvrna na bělmu', model: { stav: { krvaceni: 0.7 }, rez: ['zadny'], pohled: { misto: [-34, 8, 50], cil: [0, 0, 6] }, posuvnik: 'krvaceni' } }
    ]
  },
  suche_oko: {
    nazev: 'Suché oko', jinak: 'syndrom suchého oka', skupina: 'povrch', nalehavost: 'planovane',
    kratce: 'Slz je málo nebo se příliš rychle odpařují – oči pálí a řežou',
    vyskyt: 'Trápí asi každého pátého dospělého, častěji ženy a lidi u obrazovek.',
    text: [
      'Povrch oka musí být stále vlhký. Suché oko vzniká, když slzná žláza tvoří málo slz, nebo – častěji – když se slzy příliš rychle odpařují, protože ucpané Meibomovy žlázy ve víčkách nedodávají dost ochranného oleje.',
      'Slzný film se pak mezi mrknutími trhá. Oko pálí, řeže a vidění kolísá – po mrknutí se na chvíli vyjasní. Paradoxně může suché oko i nadměrně slzet: podrážděný povrch spustí záplavu vodnatých slz, které ale na oku nedrží.',
      'U obrazovky mrkáme až třikrát méně než jindy, proto se potíže zhoršují při práci na počítači.'
    ],
    priznaky: ['pálení, řezání, pocit písku v očích', 'zarudnutí a únava očí', 'kolísavé vidění, které se zlepší mrknutím', 'slzení ve větru a chladu', 'nesnášenlivost kontaktních čoček'],
    rizika: ['věk, ženy po přechodu', 'dlouhá práce s obrazovkou', 'klimatizace, topení, vítr, kouř', 'kontaktní čočky', 'některé léky (na alergii, deprese, tlak, hormonální)', 'zánět okrajů víček, autoimunitní nemoci'],
    lecba: ['umělé slzy – při častém kapání bez konzervačních látek', 'teplé obklady a masáž víček uvolní ucpané žlázky', 'přestávky od obrazovky, vědomé mrkání, zvlhčování vzduchu', 'u těžších forem protizánětlivé kapky nebo uzávěr slzných bodů'],
    lekar: 'Objednejte se, když potíže trvají týdny a umělé slzy nepomáhají. Ihned při bolesti, světloplachosti nebo zhoršení zraku.',
    prevence: 'Pravidlo 20-20-20: každých 20 minut se na 20 sekund podívejte do dálky (aspoň 6 metrů) a několikrát mrkněte.',
    casti: ['slzny_film', 'meibom', 'slzna_zlaza', 'rohovka', 'spojivka'],
    ukazky: [
      { scena: 'schema:zepredu', iko: '👁️', nazev: 'Kde se tvoří slzy', popis: 'Slzná žláza, Meibomovy žlázy a odtok slz', zvyrazni: 'meibom' },
      { scena: 'videni', iko: '👓', nazev: 'Kolísavé vidění', popis: 'Obraz se rozmazává a mrknutím se vyjasní', videni: { vada: 'suche_oko', sila: 0.6 } }
    ]
  },
  keratokonus: {
    nazev: 'Keratokonus', jinak: 'kuželovité vyklenutí rohovky', skupina: 'povrch', nalehavost: 'brzy',
    kratce: 'Rohovka se ztenčuje a vyklenuje do kužele – zkreslený obraz',
    vyskyt: 'Asi 1 člověk z 500 až 2 000; začíná v dospívání.',
    text: [
      'U keratokonu rohovka slábne, ztenčuje se a tlak uvnitř oka ji vyboulí do nepravidelného kužele, nejčastěji pod středem. Vzniká nepravidelný astigmatismus a krátkozrakost, které se rychle mění a které brýle nedokážou dobře vyrovnat.',
      'Onemocnění obvykle začíná mezi 10. a 25. rokem, postihuje obě oči (každé jinak) a zhoršuje se zhruba do čtyřicítky. Podstatné je zachytit ho včas: zákrok zvaný cross-linking dokáže rohovku zpevnit a postup zastavit.'
    ],
    priznaky: ['rychle se měnící dioptrie, hlavně cylindry', 'zdvojené a rozmazané obrazy, „duchové“ kolem písmen', 'paprsky a šmouhy kolem světel', 'oslnění, světloplachost'],
    rizika: ['časté silné mnutí očí', 'alergie, atopický ekzém, astma', 'výskyt v rodině', 'Downův syndrom'],
    lecba: ['v počátku brýle nebo měkké čočky', 'tvrdé nebo sklerální kontaktní čočky vytvoří před rohovkou nový pravidelný povrch', 'cross-linking: zpevnění rohovky vitaminem B2 a UV světlem', 'pokročilé stadium: transplantace rohovky'],
    lekar: 'Objednejte se, když se dospívajícímu rychle mění dioptrie nebo roste astigmatismus.',
    prevence: 'Nemnout si oči.',
    casti: ['rohovka'],
    ukazky: [
      { scena: 'model', iko: '🧊', nazev: 'Kuželovitá rohovka v modelu', popis: 'Posuvníkem vyklenutí zvětšíte', model: { stav: { kuzel: 0.9 }, rez: ['osovy', 0, 90], pohled: { misto: [-52, 4, 22], cil: [0, -1, 9] }, posuvnik: 'kuzel' } },
      { scena: 'videni', iko: '👓', nazev: 'Jak vidí člověk s keratokonem', popis: 'Zdvojené obrysy a paprsky kolem světel', videni: { vada: 'keratokonus', sila: 0.6, obraz: 'noc' } }
    ]
  },
  keratitida: {
    nazev: 'Zánět rohovky', jinak: 'keratitida, rohovkový vřed', skupina: 'povrch', nalehavost: 'ihned',
    kratce: 'Bolestivé červené oko se světloplachostí – hrozí jizva a ztráta zraku',
    vyskyt: 'Nejčastěji u nositelů kontaktních čoček.',
    text: [
      'Rohovka se brání infekci hůř než jiné tkáně, protože nemá cévy. Když se do ní přes drobné poškození dostanou bakterie, viry, plísně nebo prvoci, vzniká zánět a může se vytvořit vřed. Po zhojení zůstane jizva, která – je-li uprostřed – trvale kalí vidění.',
      'Nejvíc ohrožení jsou lidé s kontaktními čočkami: spaní v čočkách, jejich oplachování vodou z kohoutku, koupání a sprchování v nich a přenošené čočky riziko mnohonásobně zvyšují. Častou příčinou je i virus oparu.'
    ],
    priznaky: ['silná bolest nebo řezání oka', 'zarudnutí, hlavně kolem rohovky', 'světloplachost, křečovité svírání víček', 'slzení, výtok', 'zhoršené vidění', 'někdy viditelná šedobílá skvrna na rohovce'],
    rizika: ['kontaktní čočky – spaní, voda, nedostatečná hygiena', 'poranění rohovky (větvička, nehet, brus)', 'opar, pásový opar', 'suché oko, nedovírání víček'],
    lecba: ['intenzivní kapání antibiotik, protivirových nebo protiplísňových léků podle původce', 'kontaktní čočky okamžitě vyndat a nenosit', 'při hluboké jizvě transplantace rohovky'],
    lekar: 'Bolestivé červené oko u nositele kontaktních čoček = ihned vyndat čočky a týž den k očnímu lékaři. Čočky i pouzdro vezměte s sebou.',
    prevence: 'V čočkách nespat, neplavat a nesprchovat se; nikdy je neoplachovat vodou; dodržovat dobu nošení.',
    casti: ['rohovka', 'spojivka'],
    ukazky: [
      { scena: 'model', iko: '🧊', nazev: 'Rohovka v modelu', popis: 'Kde rohovka je a proč je bez cév', model: { stav: { zarudnuti: 0.6 }, rez: ['osovy', 0, 0], pohled: 'predni', vyber: 'rohovka' } }
    ]
  },
  jecne_zrno: {
    nazev: 'Ječné a vlčí zrno', jinak: 'hordeolum, chalazion, zánět víček', skupina: 'povrch', nalehavost: 'planovane',
    kratce: 'Bolestivý pupínek nebo nebolestivá bulka na víčku',
    vyskyt: 'Velmi časté v každém věku.',
    text: [
      'Ječné zrno je hnisavý zánět žlázky na okraji víčka, obvykle u kořene řasy. Víčko zčervená, oteče a bolí, za pár dnů se objeví žlutý vrcholek, který praskne a zánět se zhojí.',
      'Vlčí zrno je něco jiného: ucpe se Meibomova žláza uvnitř víčka, olej se v ní hromadí a vytvoří se tuhá bulka velikosti hrášku. Nebolí, roste pomalu a může vydržet měsíce.',
      'Obojí se častěji tvoří lidem s chronickým zánětem okrajů víček (blefaritidou), při kterém jsou víčka zarudlá a u řas se tvoří šupinky.'
    ],
    priznaky: ['ječné zrno: bolestivé červené zduření na okraji víčka, později žlutá hlavička', 'vlčí zrno: nebolestivá tuhá bulka ve víčku', 'zánět víček: zarudlé okraje, šupinky u řas, pálení'],
    rizika: ['zánět okrajů víček, mastná pleť, růžovka', 'mnutí očí neumytýma rukama', 'stará kosmetika, neodlíčené oči', 'cukrovka'],
    lecba: ['teplé obklady 4× denně na 10 minut, pak jemná masáž víčka', 'nemačkat a nepropichovat', 'hygiena okrajů víček', 'při šíření zánětu antibiotická mast', 'vlčí zrno, které nezmizí, se odstraní drobným zákrokem z vnitřní strany víčka'],
    lekar: 'K lékaři, když se otok šíří na celé víčko nebo tvář, máte horečku, zhoršuje se vidění, nebo bulka nezmizí do několika týdnů či se opakuje na stejném místě.',
    casti: ['vicka', 'rasy', 'meibom'],
    ukazky: [
      { scena: 'schema:zepredu', iko: '👁️', nazev: 'Žlázky ve víčku', popis: 'Kde vzniká ječné a kde vlčí zrno', zvyrazni: 'meibom' }
    ]
  },
  uveitida: {
    nazev: 'Zánět duhovky', jinak: 'iritida, přední uveitida', skupina: 'povrch', nalehavost: 'ihned',
    kratce: 'Bolestivé červené oko se světloplachostí a zúženou zornicí',
    vyskyt: 'Méně častý; postihuje hlavně lidi mezi 20 a 50 lety.',
    text: [
      'Uveitida je zánět živnatky – duhovky, řasnatého tělesa nebo cévnatky. Nejčastější je zánět duhovky (iritida). Do komorové vody se vyplavují zánětlivé buňky a bílkoviny, duhovka otéká a může se přilepit k čočce.',
      'Příčinou bývá chyba imunity, často spojená s onemocněním kloubů a páteře (Bechtěrevova nemoc), střev nebo s lupénkou; někdy infekce. V mnoha případech se příčina nenajde. Neléčený zánět může vést k zelenému i šedému zákalu.',
      'Na rozdíl od zánětu spojivek oko bolí, vadí mu světlo, zarudnutí je nejsilnější těsně kolem rohovky a bez výtoku.'
    ],
    priznaky: ['tupá bolest oka, horší při pohledu do světla', 'zarudnutí hlavně kolem rohovky', 'světloplachost, slzení', 'zamlžené vidění', 'zúžená nebo nepravidelná zornice'],
    rizika: ['Bechtěrevova nemoc a příbuzná onemocnění kloubů', 'nespecifické střevní záněty, lupénka', 'dětská revmatoidní artritida', 'infekce (opar, toxoplazmóza, borelióza)', 'úraz oka'],
    lecba: ['kortikoidové kapky tlumí zánět', 'kapky rozšiřující zornici uleví od bolesti a zabrání srůstům', 'vyšetření celkových příčin', 'při opakování dlouhodobá léčba tlumící imunitu'],
    lekar: 'Bolestivé červené oko se světloplachostí = k očnímu lékaři do 24 hodin.',
    casti: ['duhovka', 'rasnate', 'cevnatka', 'predni_komora', 'zornice'],
    ukazky: [
      { scena: 'model', iko: '🧊', nazev: 'Duhovka a přední komora', popis: 'Zarudlé oko se zúženou zornicí', model: { stav: { zarudnuti: 0.7, zornice: 2 }, rez: ['osovy', 0, 0], pohled: 'predni', vyber: 'duhovka' } }
    ]
  },
  silhani: {
    nazev: 'Šilhání', jinak: 'strabismus', skupina: 'souhra', nalehavost: 'brzy',
    kratce: 'Oči se nedívají stejným směrem',
    vyskyt: 'Asi 2–4 % dětí.',
    text: [
      'Aby mozek spojil obrazy z obou očí do jednoho prostorového vjemu, musejí obě oči mířit přesně na stejné místo. Při šilhání se jedno oko stáčí – nejčastěji k nosu, méně často ven, nahoru nebo dolů. Může to být stále, nebo jen při únavě.',
      'Dětský mozek si s dvojím obrazem poradí po svém: obraz z uchýleného oka potlačí. Dítě tedy nevidí dvojitě, ale oko, které mozek nepoužívá, se nenaučí vidět – vznikne tupozrakost. Šilhání u dítěte proto nikdy „nevyroste“ a je třeba ho léčit co nejdřív.',
      'Když začne šilhat dospělý, vidí dvojitě. Příčinou bývá obrna některého okohybného nervu – při cukrovce, vysokém tlaku, po úrazu, ale i při mrtvici nebo nádoru. Náhlé dvojité vidění je proto důvod k okamžitému vyšetření.'
    ],
    priznaky: ['jedno oko se stáčí jinam', 'u dětí přivírání jednoho oka, naklánění hlavy, nemotornost', 'u dospělých dvojité vidění', 'únava očí, bolest hlavy'],
    rizika: ['šilhání v rodině', 'větší dalekozrakost nebo rozdílné dioptrie očí', 'předčasný porod', 'onemocnění mozku a nervů'],
    lecba: ['brýle – často samy šilhání srovnají', 'zakrývání lepšího oka (okluze) k léčbě tupozrakosti', 'cvičení spolupráce očí, prizmatická skla', 'operace okohybných svalů – posunutí úponu nebo zkrácení svalu'],
    lekar: 'Šilhání u dítěte staršího čtyř měsíců nechte vyšetřit brzy. Náhlé dvojité vidění u dospělého = ihned k lékaři.',
    casti: ['vnitrni_primy', 'zevni_primy', 'horni_primy', 'dolni_primy', 'horni_sikmy', 'dolni_sikmy'],
    ukazky: [
      { scena: 'model', iko: '🧊', nazev: 'Okohybné svaly v akci', popis: 'Táhněte kolečkem pohledu – který sval pracuje?', model: { stav: {}, rez: ['zadny'], pohled: 'svaly', pad: true } },
      { scena: 'videni', iko: '👓', nazev: 'Dvojité vidění', popis: 'Co vidí dospělý, kterému se oko náhle uchýlí', videni: { vada: 'dvojite', sila: 0.5 } }
    ]
  },
  tupozrakost: {
    nazev: 'Tupozrakost', jinak: 'amblyopie, „líné oko“', skupina: 'souhra', nalehavost: 'brzy',
    kratce: 'Oko je zdravé, ale mozek se ho nenaučil používat',
    vyskyt: 'Asi 2–3 % dětí; nejčastější příčina slabého zraku jednoho oka u mladých lidí.',
    text: [
      'Vidět se dítě učí. V prvních letech života se v mozku tvoří spoje, které zpracovávají obraz z každého oka. Když jedno oko posílá obraz horší – protože šilhá, má výrazně jiné dioptrie než druhé nebo mu něco stíní (vrozený zákal, pokleslé víčko) – mozek dá přednost lepšímu oku a spoje pro horší oko se nevyvinou.',
      'Takové oko pak nevidí ostře ani s těmi nejlepšími brýlemi, přestože je samo o sobě zdravé. Dítě si nestěžuje, protože druhým okem vidí dobře a neví, že by to mělo být jinak.',
      'Tupozrakost se dá léčit, ale jen dokud se zrakové dráhy vyvíjejí – nejlépe do šesti až osmi let. Proto jsou důležité preventivní prohlídky zraku u předškoláků.'
    ],
    priznaky: ['často žádné – odhalí ji až vyšetření každého oka zvlášť', 'šilhání, přivírání jednoho oka', 'špatný odhad vzdálenosti, nemotornost', 'dítě protestuje, když mu zakryjete lepší oko'],
    rizika: ['šilhání', 'rozdílné dioptrie pravého a levého oka', 'vrozený šedý zákal, pokleslé víčko', 'tupozrakost v rodině, předčasný porod'],
    lecba: ['brýle s plnou korekcí', 'zakrývání lepšího oka náplastí několik hodin denně', 'kapky, které lepší oko dočasně rozostří', 'odstranění překážky (operace zákalu, víčka)'],
    lekar: 'Preventivní vyšetření zraku ve 3 letech a před nástupem do školy. Při jakémkoli podezření dřív.',
    casti: ['zrakova_draha', 'zluta_skvrna'],
    ukazky: [
      { scena: 'schema:draha', iko: '🧠', nazev: 'Zraková dráha', popis: 'Vidíme mozkem – oko je jen začátek cesty' },
      { scena: 'videni', iko: '👓', nazev: 'Jak vidí tupozraké oko', popis: 'Neostře a s malým kontrastem, brýle nepomohou', videni: { vada: 'tupozrakost', sila: 0.6 } }
    ]
  },
  barvoslepost: {
    nazev: 'Poruchy barvocitu', jinak: 'barvoslepost, daltonismus', skupina: 'souhra', nalehavost: 'planovane',
    kratce: 'Některé barvy splývají – nejčastěji červená se zelenou',
    vyskyt: 'Asi 8 % mužů a 0,5 % žen.',
    text: [
      'Barvy vnímáme třemi druhy čípků. Vrozená porucha barvocitu vzniká, když jeden druh chybí nebo je jeho citlivost posunutá. Nejčastěji jde o čípky pro zelenou nebo červenou – člověk pak hůř rozlišuje červenou, zelenou, hnědou a oranžovou. Úplná barvoslepost, kdy člověk vidí jen v odstínech šedi, je velmi vzácná.',
      'Geny pro červené a zelené čípky jsou na chromozomu X. Muži mají jen jeden, proto jsou postiženi mnohem častěji; ženy bývají přenašečky.',
      'Vrozená porucha se nemění a nedá se léčit, ale ani nezhoršuje zrak jinak. Naopak získaná porucha barvocitu – když barvy začnou blednout během života – je příznakem nemoci zrakového nervu nebo sítnice.'
    ],
    priznaky: ['zaměňování červené, zelené, hnědé, oranžové', 'potíže s barevnými grafy, mapami, kontrolkami', 'často odhalena náhodně při testu'],
    rizika: ['dědičnost (po dědečkovi z matčiny strany)', 'získaná: nemoci zrakového nervu a žluté skvrny, některé léky'],
    lecba: ['vrozenou poruchu léčit nelze', 'pomáhají aplikace rozpoznávající barvy a výběr dobře odlišitelných barev', 'speciální barevné filtry mohou zvýšit kontrast některých barev, barvocit ale nevrátí'],
    lekar: 'Vrozenou poruchu stačí znát kvůli volbě povolání. Pokud barvy blednou nově, nechte se vyšetřit.',
    casti: ['tycinky_cipky', 'zluta_skvrna'],
    ukazky: [
      { scena: 'videni', iko: '👓', nazev: 'Jak vidí barvoslepý', popis: 'Přepínejte mezi typy poruchy', videni: { vada: 'barvy_deuter', sila: 1, obraz: 'trh' } },
      { scena: 'schema:sitnice', iko: '🔬', nazev: 'Tyčinky a čípky', popis: 'Tři druhy čípků a jejich citlivost na barvy' }
    ]
  },
  ocni_migrena: {
    nazev: 'Zraková aura při migréně', jinak: 'oční migréna, mžitkový skotom', skupina: 'souhra', nalehavost: 'planovane',
    kratce: 'Mihotavý klikatý obrazec, který se 20 minut rozrůstá a pak zmizí',
    vyskyt: 'Auru má asi čtvrtina lidí s migrénou; může přijít i bez bolesti hlavy.',
    text: [
      'Zraková aura nevzniká v oku, ale ve zrakové kůře mozku, kterou pomalu přejde vlna změněné činnosti nervových buněk. Člověk vidí malé mihotavé místo, které se během 10 až 30 minut rozrůstá do klikatého, třpytivého oblouku připomínajícího hradby. Uvnitř oblouku není vidět. Pak vše zmizí a často následuje bolest hlavy.',
      'Protože jde o mozek, je obrazec vidět oběma očima stejně a nezmizí ani po zavření očí.',
      'Je to děsivý, ale neškodný jev. Důležité je odlišit ho od jiných příčin: aura se pomalu vyvíjí a mihotá, kdežto výpadek při mrtvici přijde naráz a clona při odchlípení sítnice je tmavá, nemihotá se a sama nezmizí.'
    ],
    priznaky: ['mihotavý klikatý oblouk nebo skvrna, která se pomalu zvětšuje', 'trvá 10–30 minut, nejvýš hodinu', 'vidět oběma očima i se zavřenýma očima', 'často následuje bolest hlavy, nevolnost'],
    rizika: ['migréna v rodině', 'stres, nevyspání, vynechání jídla', 'ostré nebo blikající světlo', 'hormonální výkyvy, některé potraviny a alkohol'],
    lecba: ['klid v tichu a šeru, aura sama odezní', 'léčba migrény podle neurologa', 'zapisovat si spouštěče a vyhýbat se jim'],
    lekar: 'K lékaři při první auře v životě, když trvá déle než hodinu, je jiná než obvykle, objeví se poprvé po padesátce nebo ji provází slabost, brnění či porucha řeči (pak volejte 155).',
    casti: ['zrakova_draha'],
    ukazky: [
      { scena: 'videni', iko: '👓', nazev: 'Jak vypadá aura', popis: 'Mihotavý oblouk se pomalu rozrůstá', videni: { vada: 'aura', sila: 0.5 } },
      { scena: 'schema:draha', iko: '🧠', nazev: 'Kde aura vzniká', popis: 'Ve zrakové kůře v týlu, ne v oku' }
    ]
  }
};

/* ============================ VAROVNÉ PŘÍZNAKY, PÉČE, VYŠETŘENÍ ============================ */

const VAROVNE = [
  { kdy: 'ihned', nazev: 'Ihned na pohotovost (nebo volejte 155)', iko: '🚨', body: [
    ['Náhlá ztráta nebo výrazné zhoršení zraku', 'i když nic nebolí – může jít o uzávěr cévy sítnice nebo mrtvici', ['okluze_cev']],
    ['Záblesky, sprška mušek, stín nebo clona v zorném poli', 'hrozí odchlípení sítnice', ['odchlipeni_sitnice']],
    ['Silná bolest oka s červeným okem, zamlžením a duhovými kruhy kolem světel, případně se zvracením', 'akutní záchvat zeleného zákalu', ['glaukom']],
    ['Náhlé dvojité vidění, pokleslé víčko nebo koutek, porucha řeči, slabost', 'podezření na mrtvici', ['silhani']],
    ['Poleptání oka (vápno, čisticí prostředky, kyseliny)', 'okamžitě vyplachujte proudem vody 15–20 minut a teprve pak jeďte', []],
    ['Úraz oka, cizí těleso zaseknuté v oku, rána po nárazu', 'nic nevytahujte, na oko netlačte, přikryjte ho', []],
    ['Bolestivé červené oko u nositele kontaktních čoček', 'může jít o vřed rohovky', ['keratitida']],
    ['Červené oko, které bolí, vadí mu světlo nebo hůř vidí', 'ještě týž den k očnímu lékaři nebo na oční pohotovost – zánět duhovky či rohovky', ['uveitida', 'keratitida']],
    ['Pokles zraku jednoho oka s bolestí při pohybu oka, vybledlé barvy', 'do 24 hodin k očnímu lékaři – zánět zrakového nervu', ['zanet_zrakoveho_nervu']]
  ] },
  { kdy: 'brzy', nazev: 'K očnímu lékaři během dnů', iko: '📅', body: [
    ['Rovné čáry se vlní, skvrna uprostřed', 'makulární degenerace', ['vpmd']],
    ['Šilhání nebo bílý odlesk v zornici u dítěte', 'vyšetřit co nejdřív', ['silhani', 'tupozrakost']],
    ['Rychle se měnící dioptrie', 'u mladých keratokonus, u starších zákal nebo cukrovka', ['keratokonus', 'sedy_zakal']]
  ] },
  { kdy: 'planovane', nazev: 'Při běžné kontrole', iko: '🗓️', body: [
    ['Pomalu se horšící vidění do dálky nebo na blízko', 'nové brýle', ['kratkozrakost', 'presbyopie']],
    ['Zamlžení a oslnění, které pomalu přibývá', 'šedý zákal', ['sedy_zakal']],
    ['Pálení, řezání, únava očí', 'suché oko', ['suche_oko']],
    ['Dlouholeté mušky beze změny', 'sklivcové zákalky', ['sklivcove_zakalky']]
  ] }
];

const PRVNI_POMOC = [
  ['Poleptání', 'Hned vyplachujte: proud vlažné vody z kohoutku, sprchy nebo láhve, víčka držte prsty otevřená, 15–20 minut. Hlavu nakloňte tak, aby voda nestékala do zdravého oka. Kontaktní čočku při výplachu vyjměte. U vápna a malty nejdřív setřete pevné částečky a vyplachujte déle, aspoň 30 minut. Teprve potom jeďte na pohotovost (nebo mezitím volejte 155) a vezměte obal od chemikálie. Neneutralizujte.'],
  ['Smítko pod víčkem', 'Nemněte oko. Zamrkejte, vypláchněte čistou vodou nebo umělými slzami. Horní víčko můžete přetáhnout přes dolní. Pokud pocit cizího tělesa trvá, jděte k lékaři – na rohovce může být oděrka.'],
  ['Zaseknutý předmět, řezná rána oka', 'Nic nevytahujte, nevyplachujte, na oko netlačte. Přikryjte ho volně (například kelímkem) a jeďte ihned do nemocnice. Nejezte a nepijte – může být nutná operace.'],
  ['Úder do oka', 'Přiložte studený obklad, netlačte. Při zhoršeném nebo dvojitém vidění, krvi v oku nebo silné bolesti k lékaři.'],
  ['Zářivé světlo (svařování, horské slunce, sníh)', 'Bolest a slzení přijdou až za několik hodin. Pomůže tma, studené obklady a umělé slzy; při silné bolesti k lékaři.']
];

const PECE = [
  ['Preventivní prohlídky', 'Děti ve 3 letech a před školou. Dospělí bez potíží po čtyřicítce jednou za 2–4 roky, po 65 letech každý rok až dva. Diabetici jednou ročně. Při glaukomu v rodině častěji.'],
  ['Slunce', 'Sluneční brýle s UV filtrem (značka UV 400) chrání čočku i sítnici. Tmavá skla bez filtru škodí – zornice se rozšíří a UV záření projde.'],
  ['Obrazovky', 'Pravidlo 20-20-20: každých 20 minut se na 20 sekund podívejte na něco vzdáleného aspoň 6 metrů a několikrát mrkněte. Obrazovku mějte mírně pod úrovní očí.'],
  ['Kouření', 'Zdvoj- až zčtyřnásobuje riziko makulární degenerace a urychluje šedý zákal.'],
  ['Strava a pohyb', 'Listová zelenina, barevné ovoce, ryby. Zdravý tlak, cukr a cholesterol chrání cévy sítnice.'],
  ['Kontaktní čočky', 'Mýt ruce, nespát v čočkách, neplavat a nesprchovat se v nich, nikdy je neoplachovat vodou, dodržovat dobu nošení.'],
  ['Ochrana při práci', 'Ochranné brýle při broušení, sekání, práci s křovinořezem a chemikáliemi. Většině úrazů oka se tak dá zabránit.'],
  ['Děti venku', 'Aspoň dvě hodiny denně na denním světle snižují riziko krátkozrakosti.']
];

const VYSETRENI = [
  ['Zraková ostrost', 'Čtení písmen nebo znaků na tabuli (optotypu) každým okem zvlášť, bez brýlí a s nimi. Zápis 6/6 nebo 1,0 znamená normální ostrost.'],
  ['Měření dioptrií', 'Přístroj (autorefraktometr) dioptrie odhadne, lékař nebo optometrista je doladí zkusmo předkládanými skly.'],
  ['Nitrooční tlak', 'Bezkontaktně fouknutím vzduchu na rohovku, nebo přesněji tlakovým čidlem po znecitlivění kapkou. Normální je 10–21 mmHg.'],
  ['Štěrbinová lampa', 'Mikroskop s úzkým paprskem světla. Lékař jím prohlédne víčka, spojivku, rohovku, přední komoru, duhovku a čočku.'],
  ['Vyšetření očního pozadí', 'Po rozkapání zornic si lékař prohlédne sítnici, cévy a terč zrakového nervu. Rozkapané oči několik hodin špatně zaostřují na blízko a vadí jim světlo – neřiďte.'],
  ['OCT', 'Optická koherenční tomografie je bezbolestné „ultrazvukové“ vyšetření světlem. Zobrazí vrstvy sítnice v řezu s přesností na tisíciny milimetru – zásadní u makulární degenerace, cukrovky a glaukomu.'],
  ['Zorné pole (perimetr)', 'Díváte se do polokoule na jeden bod a mačkáte tlačítko, kdykoli po stranách zahlédnete světélko. Odhalí výpadky při glaukomu a nemocech zrakové dráhy.']
];

/* ============================ SLOVNÍČEK ============================ */

const SLOVNICEK = [
  ['akomodace', 'Zaostřování oka na blízko vyklenutím čočky.'],
  ['amblyopie', 'Tupozrakost – slabý zrak oka, které se mozek v dětství nenaučil používat.'],
  ['astigmatismus', 'Vada, při které je rohovka v různých směrech různě zakřivená.'],
  ['cylindr', 'Údaj na předpisu brýlí, který vyrovnává astigmatismus; patří k němu osa ve stupních.'],
  ['dioptrie (D)', 'Jednotka síly čočky: převrácená hodnota ohniskové vzdálenosti v metrech. Čočka +2 D zaostří rovnoběžné paprsky půl metru za sebou.'],
  ['drúzy', 'Žlutavá ložiska odpadních látek pod sítnicí; známka stárnutí žluté skvrny.'],
  ['emetropie', 'Stav oka bez dioptrické vady – obraz vzdálených předmětů dopadá přesně na sítnici.'],
  ['fovea', 'Jamka uprostřed žluté skvrny, místo nejostřejšího vidění.'],
  ['glaukom', 'Zelený zákal – poškození zrakového nervu, obvykle při vyšším nitroočním tlaku.'],
  ['hypermetropie', 'Dalekozrakost.'],
  ['katarakta', 'Šedý zákal – zakalení čočky.'],
  ['komorový úhel', 'Kout mezi rohovkou a duhovkou, kudy z oka odtéká komorová voda.'],
  ['limbus', 'Přechod mezi rohovkou a bělimou.'],
  ['makula', 'Žlutá skvrna – střed sítnice.'],
  ['mmHg', 'Milimetr rtuťového sloupce, jednotka tlaku. Nitrooční tlak je běžně 10–21 mmHg.'],
  ['myopie', 'Krátkozrakost.'],
  ['nitrooční čočka', 'Umělá čočka vložená do oka při operaci šedého zákalu nebo k odstranění dioptrií.'],
  ['oftalmolog', 'Oční lékař.'],
  ['optometrista', 'Odborník na měření zraku a předepisování brýlí a kontaktních čoček; není lékař.'],
  ['perimetr', 'Přístroj na vyšetření zorného pole.'],
  ['presbyopie', 'Vetchozrakost – horší zaostřování na blízko po čtyřicítce.'],
  ['refrakce', 'Lom světla; také dioptrický stav oka.'],
  ['skotom', 'Výpadek v zorném poli – místo, kde oko nevidí.'],
  ['uvea', 'Živnatka – duhovka, řasnaté těleso a cévnatka dohromady.'],
  ['vitrektomie', 'Operace, při které se z oka odstraní sklivec.'],
  ['zorné pole', 'Vše, co vidíme, aniž bychom pohnuli okem. Jedno oko obsáhne asi 150° vodorovně.'],
  ['zraková ostrost (vizus)', 'Schopnost rozlišit drobné detaily. Zapisuje se zlomkem (6/6) nebo desetinným číslem (1,0).']
];

return { SKUPINY_CASTI, CASTI, SKUPINY_NEMOCI, NEMOCI, VAROVNE, PRVNI_POMOC, PECE, VYSETRENI, SLOVNICEK };
});
