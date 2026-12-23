/* Zdravotní rádce – obsah (témata, návyky, varovné příznaky, zdroje).
   Texty jsou schválně prosté věty bez HTML: každá je zároveň klíčem překladu.
   Čísla ověřena 23. 12. 2026 (zdroje viz ZDROJE dole). */
(function (g) {
  'use strict';

  const TEMATA = [
    {
      id: 'tlak', ikona: '🩸', nazev: 'Vysoký krevní tlak', podnazev: 'hypertenze',
      kratce: 'Většinou nebolí a neohlásí se. Pozná se jen měřením.',
      uvod: 'Srdce při každém stahu tlačí krev do tepen. Horní číslo (systolický tlak) je tlak při stahu, dolní (diastolický) mezi stahy. Je-li tlak dlouhodobě vysoký, poškozuje stěny tepen, srdce, mozek, ledviny i oči.',
      hrozi: ['mrtvice', 'infarkt a srdeční selhání', 'fibrilace síní', 'poškození ledvin', 'poškození sítnice', 'demence'],
      cisla: {
        nadpis: 'Tlak u dospělých (mmHg)', hlavicka: ['Pásmo', 'V ordinaci', 'Doma (průměr)'],
        radky: [
          ['ok', 'Nezvýšený', 'pod 120/70', 'pod 120/70'],
          ['pozor', 'Zvýšený', '120–139 / 70–89', '120–134 / 70–84'],
          ['vysoke', 'Hypertenze', 'od 140/90', 'od 135/85']
        ],
        pozn: 'Pásma podle Evropské kardiologické společnosti (ESC 2024). Stačí, když je v daném pásmu jedno z obou čísel. U léčených se obvykle míří na 120–129 / 70–79, pokud to člověk dobře snáší; u velmi starých a křehkých lidí bývá cíl mírnější.'
      },
      pomaha: [
        'Méně soli: nejvýš asi 5 g denně, tedy jedna čajová lžička včetně soli v hotových jídlech, pečivu a uzeninách.',
        'Zhubnout: úbytek 5 kg sníží tlak v průměru o 4,4/3,6 mmHg.',
        'Hýbat se: aspoň 150 minut svižné chůze týdně a k tomu 2–3× týdně posilování.',
        'Jíst hodně zeleniny, ovoce, luštěnin a ořechů (středomořská strava nebo DASH). Dodají draslík, který tlak snižuje.',
        'Omezit alkohol: čím méně, tím lépe.',
        'Nekouřit. Riziko infarktu a mrtvice tím klesne víc než jakýmkoli jiným jednotlivým krokem.'
      ],
      pozor: [
        'Léky proti bolesti typu ibuprofen a diklofenak, některé kapky na rýmu, hormonální antikoncepce nebo lékořice mohou tlak zvyšovat.',
        'Sůl s přídavkem draslíku a doplňky s draslíkem nejsou vhodné při nemoci ledvin a s některými léky na tlak. Nejdřív se zeptejte lékaře.',
        'Léky nevysazujte sami, když se tlak srovná. Srovnaný je právě díky nim.'
      ],
      sledovani: {
        nadpis: 'Jak správně měřit doma',
        body: [
          'Použijte ověřený přístroj s manžetou na paži ve správné velikosti.',
          'Půl hodiny předem nekuřte, necvičte a nepijte kávu. Dojděte si na záchod.',
          'Pět minut klidně seďte, záda opřená, nohy na zemi a nepřekřížené, paže podepřená ve výši srdce.',
          'Nemluvte. Změřte dvakrát s odstupem 1–2 minut a zapište průměr.',
          'Před kontrolou u lékaře měřte ráno i večer aspoň 3 dny, nejlépe týden.'
        ]
      },
      lecba: 'Léků na tlak je několik skupin a často se kombinují dva v jedné tabletě, protože malé dávky dvou látek účinkují lépe a mají méně nežádoucích účinků. Vadí-li vám některý lék, řekněte to. Téměř vždy existuje jiný.',
      omyly: [
        ['Cítím se dobře, takže tlak mám v pořádku.', 'Vysoký tlak obvykle nemá žádné příznaky, ani když je hodně vysoký.'],
        ['Ve stáří je vyšší tlak normální.', 'Je častý, ale neškodný není. Léčba pomáhá předcházet mrtvici i ve vyšším věku.'],
        ['Jednou naměřím 150 a mám hypertenzi.', 'Jedno měření nestačí. Tlak kolísá, rozhodují opakovaná měření a průměr.']
      ],
      odkazy: [['blood_pressure.html', '🩸 Deník krevního tlaku'], ['score2.html', '❤️ Riziko infarktu a mrtvice']]
    },
    {
      id: 'cholesterol', ikona: '🧈', nazev: 'Vysoký cholesterol', podnazev: 'dyslipidemie',
      kratce: 'LDL se léta ukládá do tepen. Důležitá je jeho výše i doba, po kterou působí.',
      uvod: 'Cholesterol tělo potřebuje a většinu si ho vyrobí v játrech. Problém je nadbytek LDL částic, které pronikají do stěny tepen a tvoří tam pláty. Když plát praskne, vznikne sraženina a s ní infarkt nebo mrtvice.',
      hrozi: ['ateroskleróza', 'infarkt', 'mrtvice', 'nedokrvení nohou'],
      cisla: {
        nadpis: 'Kam by se měl dostat LDL (mmol/l)', hlavicka: ['Celkové riziko', 'Cíl LDL', 'Koho se to typicky týká'],
        radky: [
          ['ok', 'Nízké', 'pod 3,0', 'zdraví mladší lidé bez rizikových faktorů'],
          ['pozor', 'Střední', 'pod 2,6', 'několik mírných rizikových faktorů'],
          ['vysoke', 'Vysoké', 'pod 1,8', 'výrazně vysoký tlak nebo LDL, delší cukrovka'],
          ['akutni', 'Velmi vysoké', 'pod 1,4', 'po infarktu či mrtvici, cukrovka s poškozením orgánů']
        ],
        pozn: 'Cíle podle ESC/EAS (2019, aktualizace 2025). Jedna „norma“ pro všechny neexistuje: LDL 2,9 je pro zdravého třicátníka v pořádku, po infarktu je to dvojnásobek cíle. Riziko určí lékař, orientačně ho spočítá kalkulačka SCORE2.'
      },
      cisla2: {
        nadpis: 'Ostatní položky lipidogramu', hlavicka: ['Položka', 'Příznivá hodnota', 'Co znamená'],
        radky: [
          ['info', 'HDL', 'muži nad 1,0; ženy nad 1,2', 'nízký ukazuje na vyšší riziko, ale cíleně se nezvyšuje'],
          ['info', 'Triglyceridy', 'pod 1,7', 'rostou po alkoholu, sladkém a při nadváze; nad 10 hrozí zánět slinivky'],
          ['info', 'Lipoprotein(a)', 'pod 105 nmol/l (50 mg/dl)', 'dědičný, stačí změřit jednou za život; ženám se opakuje po menopauze']
        ]
      },
      pomaha: [
        'Nahradit nasycené tuky nenasycenými: místo másla, tučných uzenin a kokosového tuku řepkový či olivový olej, ořechy a ryby.',
        'Vyhnout se částečně ztuženým tukům (transmastným kyselinám).',
        'Přidat rozpustnou vlákninu: ovesné vločky, ječmen, luštěniny, jablka.',
        'Zhubnout a hýbat se. Nejvíc to pomůže triglyceridům, LDL klesne spíš mírně.',
        'Nekouřit. Kouření zrychluje ukládání cholesterolu do tepen.'
      ],
      pozor: [
        'LDL nad 4,9 mmol/l nebo infarkty v rodině v mladém věku (muži do 55, ženy do 60 let) mohou znamenat dědičnou poruchu. Vyšetřit by se měli i příbuzní včetně dětí.',
        'Doplňky stravy a vitaminy se k prevenci infarktu nedoporučují. Fermentovaná červená rýže obsahuje látku shodnou se statinem, ale v nejisté dávce a bez dohledu.',
        'Grapefruit zvyšuje hladinu některých statinů v krvi. Zeptejte se lékárníka, zda se to týká i vašeho.'
      ],
      sledovani: {
        nadpis: 'Odběr a jeho čtení',
        body: [
          'Na běžný lipidogram většinou není nutné být nalačno. Lačnění má smysl hlavně při vysokých triglyceridech.',
          'Čerstvá infekce, operace nebo těhotenství hodnoty zkreslí.',
          'Dívejte se především na LDL a non-HDL (celkový minus HDL), ne na celkový cholesterol.',
          'Po nasazení nebo změně léku se kontrola dělá obvykle za 4–12 týdnů.'
        ]
      },
      lecba: 'Základem jsou statiny. Pokles LDL o 1 mmol/l sníží počet infarktů a mrtvic zhruba o pětinu. Když statin nestačí nebo ho člověk nesnáší, přidává se ezetimib a další léky. Bolesti svalů neznamenají automaticky konec léčby: často pomůže jiný přípravek nebo dávka.',
      omyly: [
        ['Za cholesterol můžou vejce.', 'Cholesterol v jídle má u většiny lidí menší vliv než nasycené tuky. Vejce v rozumném množství ke zdravé stravě patří.'],
        ['Jsem hubený, cholesterol mě netrápí.', 'Velkou roli hraje dědičnost. Vysoký LDL mají i štíhlí sportovci.'],
        ['Statiny ničí játra.', 'Vážné poškození jater je velmi vzácné. Nejlepší pojistkou je domluvená kontrola u lékaře.']
      ],
      odkazy: [['score2.html', '❤️ Riziko infarktu a mrtvice'], ['potraviny.html', '🥗 Deník jídla']]
    },
    {
      id: 'cukrovka', ikona: '🍬', nazev: 'Cukrovka 2. typu a prediabetes', podnazev: 'diabetes mellitus',
      kratce: 'Předchází jí roky prediabetu, kdy se dá vývoj často ještě zvrátit.',
      uvod: 'Tělo přestává dobře reagovat na inzulin a slinivka ho časem nestíhá vyrábět. Cukr zůstává v krvi a poškozuje velké i drobné cévy a nervy. Začátek bývá nenápadný a mnoho lidí o nemoci neví.',
      hrozi: ['infarkt a mrtvice', 'selhání ledvin', 'ztráta zraku', 'poškození nervů', 'špatně se hojící rány na nohou'],
      cisla: {
        nadpis: 'Hodnoty cukru v krvi', hlavicka: ['Pásmo', 'Glykemie nalačno (mmol/l)', 'HbA1c (mmol/mol)'],
        radky: [
          ['ok', 'V normě', 'pod 5,6', 'pod 39'],
          ['pozor', 'Prediabetes', '5,6 až 6,9', '39 až 47'],
          ['vysoke', 'Podezření na cukrovku', '7,0 a více', '48 a více']
        ],
        pozn: 'Platí pro krev ze žíly vyšetřenou v laboratoři. Glukometr slouží ke sledování, ne ke stanovení diagnózy. Bez příznaků se musí nález potvrdit opakovaně, případně zátěžovým testem (oGTT). Část českých doporučení začíná prediabetes u HbA1c 38 a diagnózu opírá hlavně o glykemii.'
      },
      pomaha: [
        'Zhubnout aspoň 5–7 % hmotnosti. Ve velké americké studii snížil úbytek váhy s pohybem vznik cukrovky u ohrožených lidí o 58 %.',
        '150 minut pohybu týdně. Pomůže i desetiminutová procházka po jídle.',
        'Omezit slazené nápoje a džusy; pít vodu.',
        'Volit celozrnné pečivo, luštěniny a zeleninu místo bílého pečiva a sladkostí.',
        'Pravidelně spát 7–9 hodin.',
        'Nekouřit.'
      ],
      pozor: [
        'Velká žízeň, časté močení, hubnutí bez snahy a únava patří k lékaři v nejbližších dnech. Přidá-li se zvracení, zrychlené dýchání nebo zmatenost, volejte 155.',
        'Kdo si píchá inzulin nebo bere deriváty sulfonylurey, může mít nízký cukr (třes, pocení, zmatenost). Pomůže rychlý cukr, například sladký nápoj. Člověku v bezvědomí nic do úst nedávejte a volejte 155.',
        'Před přísnou dietou nebo půstem je nutné upravit dávky léků s lékařem.'
      ],
      sledovani: {
        nadpis: 'Co hlídat, když už cukrovku máte',
        body: [
          'HbA1c ukazuje průměr za 2–3 měsíce. Častý cíl je pod 53 mmol/mol, ale váš určí lékař.',
          'Jednou ročně nechte zkontrolovat oči, ledviny (krev i moč) a nohy.',
          'Stejně důležitý jako cukr je krevní tlak a LDL cholesterol.',
          'Nohy si prohlížejte denně, hlavně máte-li v nich sníženou citlivost.'
        ]
      },
      lecba: 'Vedle změny režimu se obvykle začíná metforminem. Novější léky (glifloziny a látky působící přes GLP-1) navíc chrání srdce a ledviny a některé výrazně snižují hmotnost. U části lidí se po velkém zhubnutí hodnoty vrátí do normy i bez léků, je ale nutné dál chodit na kontroly.',
      omyly: [
        ['Cukrovka je jen z cukru.', 'Hlavní příčinou 2. typu je kombinace dědičnosti, nadváhy a malého pohybu. Slazené nápoje riziko zvyšují.'],
        ['Med a třtinový cukr jsou v pořádku.', 'Pro hladinu cukru v krvi jsou prakticky totéž co bílý cukr.'],
        ['Inzulin znamená konec.', 'Je to jen jeden z léků. Včasné nasazení může komplikacím předejít.']
      ],
      odkazy: [['potraviny.html', '🥗 Deník jídla'], ['score2.html', '❤️ Riziko infarktu a mrtvice']]
    },
    {
      id: 'obezita', ikona: '⚖️', nazev: 'Nadváha a obezita', podnazev: 'zejména tuk v břiše',
      kratce: 'Zhoršuje většinu ostatních nemocí na této stránce. I malý úbytek váhy se počítá.',
      uvod: 'Obezita je chronická nemoc, ne nedostatek vůle. Rozhoduje dědičnost, prostředí, spánek, stres i některé léky. Nejrizikovější je tuk uložený v břiše kolem orgánů, proto má smysl měřit i pas.',
      hrozi: ['cukrovka', 'vysoký tlak', 'ztučnění jater', 'spánková apnoe', 'opotřebení kloubů', 'některé druhy rakoviny'],
      cisla: {
        nadpis: 'BMI a obvod pasu', hlavicka: ['Pásmo', 'BMI (kg/m²)', 'Pas muži / ženy'],
        radky: [
          ['ok', 'Zdravé rozmezí', '18,5 až 24,9', 'pod 94 / pod 80 cm'],
          ['pozor', 'Nadváha', '25 až 29,9', '94–101 / 80–87 cm'],
          ['vysoke', 'Obezita', '30 a více', 'od 102 / od 88 cm']
        ],
        pozn: 'BMI nerozliší svaly a tuk a u seniorů bývá méně přesné. Jednoduchá pomůcka: pas by měl měřit méně než polovinu výšky.'
      },
      pomaha: [
        'Stanovit si malý cíl: 5–10 % hmotnosti během půl roku. I tolik zlepší tlak, cukr a tuky v krvi.',
        'Zaplnit půl talíře zeleninou, čtvrtinu bílkovinou a čtvrtinu přílohou.',
        'Nepít kalorie: slazené nápoje, džusy a alkohol nezasytí.',
        'Pohyb kombinovat s posilováním, aby při hubnutí neubývaly svaly.',
        'Dbát na spánek. Nevyspalý člověk má větší hlad.',
        'Zapisovat si jídlo nebo váhu, aspoň první týdny.'
      ],
      pozor: [
        'Drastické diety končívají návratem váhy. Vhodnější je tempo kolem půl kila týdně.',
        'Nechtěné hubnutí bez zjevné příčiny je důvod k návštěvě lékaře.',
        'Přípravky na hubnutí z internetu mohou být padělané nebo obsahovat nepřiznané léky.'
      ],
      sledovani: {
        nadpis: 'Jak měřit',
        body: [
          'Važte se ráno po toaletě, stačí jednou týdně. Denní výkyvy o kilo až dvě způsobuje voda.',
          'Pas měřte ve stoje po výdechu, v polovině mezi posledním žebrem a hranou kyčelní kosti.',
          'Sledujte i jiné úspěchy: tlak, kondici, spánek a velikost oblečení.'
        ]
      },
      lecba: 'Od BMI 30, nebo od 27 s dalšími nemocemi, může lékař nabídnout léky. Při těžké obezitě přichází v úvahu operace žaludku. Obojí má největší účinek spolu se změnou režimu a po vysazení léků se váha často vrací.',
      omyly: [
        ['Stačí víc cvičit.', 'Samotný pohyb hubne pomalu, rozhoduje hlavně jídlo. Pro udržení váhy a zdraví srdce je ale pohyb zásadní.'],
        ['Po šesté večer se nesmí jíst.', 'Důležitější než hodina je celkové množství a složení jídla.'],
        ['Detoxikační kúra tělo pročistí.', 'Odpadní látky odstraňují játra a ledviny. Účinek detoxikačních kúr není prokázaný.']
      ],
      odkazy: [['bmi_calc.html', '🩺 BMI a kalorie'], ['ideal_weight.html', '⚖️ Ideální hmotnost'], ['potraviny.html', '🥗 Deník jídla'], ['workout_log.html', '🏋️ Tréninkový deník']]
    },
    {
      id: 'jatra', ikona: '🟤', nazev: 'Ztučnění jater', podnazev: 'steatóza, MASLD',
      kratce: 'Časté u lidí s nadváhou a cukrovkou. V počátku se dá zcela napravit.',
      uvod: 'V jaterních buňkách se hromadí tuk, nejčastěji kvůli nadváze, cukrovce a alkoholu. U části lidí se přidá zánět a postupné jizvení (fibróza), které může skončit cirhózou. Většinou to nebolí a najde se náhodou na ultrazvuku.',
      hrozi: ['zánět a jizvení jater', 'cirhóza', 'rakovina jater', 'infarkt a mrtvice'],
      cisla: {
        nadpis: 'Kolik zhubnout, aby to játra poznala', hlavicka: ['Úbytek hmotnosti', 'Co se zlepší'],
        radky: [
          ['pozor', 'aspoň 5 %', 'ubude tuku v játrech'],
          ['ok', '7–10 %', 'zmírní se zánět'],
          ['ok', '10 % a více', 'může ustoupit jizvení']
        ],
        pozn: 'Evropská doporučení EASL–EASD–EASO 2024. Štíhlým lidem se ztučněním jater pomáhá už úbytek 3–5 %.'
      },
      pomaha: [
        'Zhubnout pozvolna, nejlépe na středomořské stravě.',
        'Alkohol vynechat, při pokročilém jizvení úplně a natrvalo.',
        'Vyřadit slazené nápoje a sladkosti s fruktózovým sirupem.',
        'Hýbat se. Tuku v játrech ubývá i bez poklesu váhy.',
        'Káva nevadí. Její pití je v pozorovacích studiích spojené s menším poškozením jater.'
      ],
      pozor: [
        'Normální jaterní testy ztučnění ani jizvení nevylučují. Lékař může z krve spočítat skóre FIB-4 nebo poslat na elastografii.',
        'Bylinné „očistné“ přípravky mohou játra samy poškodit.',
        'Zežloutnutí kůže nebo očí, zvětšující se břicho nebo černá stolice vyžadují rychlé vyšetření.'
      ],
      sledovani: {
        nadpis: 'Kdo by se měl nechat vyšetřit',
        body: [
          'Lidé s cukrovkou 2. typu.',
          'Lidé s obezitou a dalším rizikem, například vysokým tlakem nebo triglyceridy.',
          'Každý, kdo má opakovaně zvýšené jaterní testy.'
        ]
      },
      lecba: 'Hlavní léčbou zůstává zhubnutí a léčba cukrovky, tlaku a cholesterolu. Statiny se při ztučnění jater běžně brát smějí. Pro pokročilejší stadia se objevují první cílené léky, rozhoduje o nich specialista.',
      omyly: [
        ['Nepiju, játra mám v pořádku.', 'Nejčastější příčinou je dnes nadváha a porucha látkové výměny, ne alkohol.'],
        ['Játra pročistí ostropestřec.', 'Přesvědčivý důkaz, že by ztučnění léčil, chybí. Zhubnutí účinek prokázaný má.']
      ],
      odkazy: [['bmi_calc.html', '🩺 BMI a kalorie'], ['potraviny.html', '🥗 Deník jídla']]
    },
    {
      id: 'ledviny', ikona: '🫘', nazev: 'Chronická nemoc ledvin', podnazev: 'snížená funkce ledvin',
      kratce: 'Tichý důsledek vysokého tlaku a cukrovky. Zachytí ji rozbor krve a moči.',
      uvod: 'Ledviny čistí krev a pomáhají řídit krevní tlak. Vysoký tlak a cukrovka poškozují jejich jemné filtry a poškozené ledviny zase tlak zvyšují. Potíže se objeví až pozdě, proto je důležité včasné vyšetření.',
      hrozi: ['infarkt a mrtvice', 'chudokrevnost', 'křehké kosti', 'selhání ledvin a dialýza'],
      cisla: {
        nadpis: 'Dvě čísla, která stačí znát', hlavicka: ['Vyšetření', 'V pořádku', 'Důvod k řešení'],
        radky: [
          ['info', 'eGFR z krve (ml/min/1,73 m²)', '60 a více', 'pod 60 déle než 3 měsíce'],
          ['info', 'ACR z moči (mg/mmol)', 'pod 3', '3 a více déle než 3 měsíce']
        ],
        pozn: 'Podle KDIGO 2024 stačí k diagnóze jeden z obou nálezů, trvá-li aspoň 3 měsíce. Normální eGFR samo nestačí, nemoc může prozradit jen bílkovina v moči.'
      },
      pomaha: [
        'Udržet v cíli krevní tlak a cukr. Pro ledviny je to nejdůležitější.',
        'Solit nejvýš 5 g denně.',
        'Nekouřit.',
        'Pít podle žízně. Při pokročilé nemoci množství tekutin určí lékař.',
        'Každému lékaři a lékárníkovi říct, že máte nemocné ledviny. Dávky řady léků se upravují.'
      ],
      pozor: [
        'Ibuprofen, diklofenak a podobné léky mohou funkci ledvin zhoršit. S nemocnými ledvinami je neberte bez porady.',
        'Při průjmu, zvracení nebo horečce s dehydratací se některé léky dočasně vysazují. Zeptejte se předem, zda se to týká i vás.',
        'Náhražky soli s draslíkem mohou být při nemoci ledvin nebezpečné.'
      ],
      sledovani: {
        nadpis: 'Kdo má chodit na kontrolu',
        body: [
          'Lidé s cukrovkou, vysokým tlakem nebo nemocí srdce a cév.',
          'Každý od 50 let, v rámci preventivní prohlídky jednou za 2 roky.',
          'Lidé, kteří mají v rodině nemoc ledvin.'
        ]
      },
      lecba: 'Některé léky na tlak (sartany a inhibitory ACE) a glifloziny zpomalují zhoršování funkce ledvin. Čím dřív se začne, tím víc se zachrání. Přísná omezení bílkovin nebo draslíku mají smysl jen na doporučení lékaře.',
      omyly: [
        ['Ledviny nebolí, takže jsou zdravé.', 'Bolest zad nemoc ledvin obvykle neprovází. Tichý průběh je naopak typický.'],
        ['Čím víc piju, tím líp.', 'Nadměrné pití ledviny neléčí a při srdečním selhání může uškodit.']
      ],
      odkazy: [['blood_pressure.html', '🩸 Deník krevního tlaku']]
    },
    {
      id: 'dna', ikona: '🦶', nazev: 'Dna a kyselina močová', podnazev: 'hyperurikemie',
      kratce: 'Prudce bolavý palec u nohy je jen špička. Dna často doprovází tlak a nemoc ledvin.',
      uvod: 'Kyselina močová vzniká rozpadem purinů z buněk i z jídla. Je-li jí v krvi moc, tvoří v kloubech krystalky a vyvolá náhlý, velmi bolestivý zánět, nejčastěji u palce nohy. Velký podíl má dědičnost a to, jak ledviny kyselinu vylučují.',
      hrozi: ['opakované záchvaty', 'trvalé poškození kloubů', 'ledvinové kameny'],
      cisla: {
        nadpis: 'Kyselina močová v krvi (µmol/l)', hlavicka: ['Hodnota', 'Co znamená'],
        radky: [
          ['ok', 'pod 360', 'obvyklý cíl při léčbě dny; krystalky se postupně rozpouštějí'],
          ['pozor', 'pod 300', 'přísnější dočasný cíl u těžké dny s uzly (tofy)']
        ],
        pozn: 'Samotná vyšší hodnota bez záchvatů se obvykle neléčí léky. Během záchvatu může být výsledek falešně normální.'
      },
      pomaha: [
        'Omezit alkohol, hlavně pivo (i nealkoholické obsahuje puriny) a tvrdý alkohol.',
        'Vynechat nápoje slazené fruktózou.',
        'Méně vnitřností, červeného masa a mořských plodů.',
        'Zhubnout pozvolna. Hladovka může záchvat vyvolat.',
        'Dostatečně pít.'
      ],
      pozor: [
        'Horký oteklý kloub s horečkou může být infekce. Patří k lékaři týž den.',
        'Některé léky na odvodnění kyselinu močovou zvyšují. Sami je nevysazujte, proberte to s lékařem.',
        'Kyselinu acetylsalicylovou v dávce proti bolesti při záchvatu neberte. Malou dávku předepsanou na srdce nevysazujte.'
      ],
      sledovani: {
        nadpis: 'Při záchvatu',
        body: [
          'Kloub odlehčit, zvednout a chladit.',
          'Protizánětlivý lék nebo kolchicin nasadit co nejdřív podle dohody s lékařem.',
          'Trvalý lék na snížení kyseliny močové během záchvatu nevysazovat.'
        ]
      },
      lecba: 'Při opakovaných záchvatech se dlouhodobě bere alopurinol nebo febuxostat. Dávka se zvyšuje postupně, dokud hodnota neklesne pod cíl. První měsíce mohou být záchvaty častější, proto se přidává ochranný lék.',
      omyly: [
        ['Dna je z přejídání masem.', 'Jídlo má menší vliv než dědičnost a ledviny. Samotná dieta většině lidí s dnou nestačí.'],
        ['Luštěniny jsou zakázané.', 'Puriny z rostlin riziko dny podle studií nezvyšují.']
      ],
      odkazy: [['potraviny.html', '🥗 Deník jídla']]
    },
    {
      id: 'apnoe', ikona: '😴', nazev: 'Spánková apnoe a špatný spánek', podnazev: 'zástavy dechu ve spánku',
      kratce: 'Hlasité chrápání a denní únava mohou stát za tlakem, který nejde srovnat.',
      uvod: 'Ve spánku se opakovaně uzavírají horní dýchací cesty. Klesá kyslík, tělo se na okamžik probouzí a vyplavuje stresové hormony. Člověk o tom často neví a všimne si toho partner.',
      hrozi: ['vysoký tlak odolávající léčbě', 'fibrilace síní', 'mrtvice', 'mikrospánek za volantem', 'cukrovka'],
      cisla: {
        nadpis: 'Kolik zástav dechu za hodinu (index AHI)', hlavicka: ['Stupeň', 'Počet za hodinu'],
        radky: [
          ['ok', 'V normě', 'méně než 5'],
          ['pozor', 'Lehká', '5–14'],
          ['vysoke', 'Středně těžká', '15–29'],
          ['akutni', 'Těžká', '30 a více']
        ],
        pozn: 'Zjistí se jednoduchým přístrojem, který si půjčíte domů na jednu noc, nebo ve spánkové laboratoři.'
      },
      pomaha: [
        'Zhubnout. Často je to nejúčinnější vlastní krok.',
        'Nepít večer alkohol a neužívat bez porady léky na spaní.',
        'Spát na boku.',
        'Chodit spát a vstávat ve stejnou dobu, také o víkendu. Dospělý potřebuje 7–9 hodin.',
        'Poslední kávu vypít nejpozději po obědě.'
      ],
      pozor: [
        'Usínáte-li za volantem, neřiďte, dokud nebudete vyšetřeni a léčeni.',
        'Tlak vysoký i při třech lécích je důvod myslet na apnoe.'
      ],
      sledovani: {
        nadpis: 'Kdy na apnoe myslet',
        body: [
          'Hlasité chrápání s pauzami, po nichž následuje zalapání po dechu.',
          'Únava a usínání přes den, i když jste spali dost dlouho.',
          'Ranní bolest hlavy a sucho v ústech.',
          'Časté noční močení.',
          'Obvod krku nad 43 cm u mužů a 41 cm u žen.'
        ]
      },
      lecba: 'U středně těžké a těžké apnoe se používá přístroj CPAP, který vzduchem udržuje dýchací cesty otevřené. Únava často ustoupí během několika dnů. U lehčích forem může pomoci zubní protruzor.',
      omyly: [
        ['Chrápání je jen směšné.', 'Pravidelné hlasité chrápání s pauzami je příznak, který stojí za vyšetření.'],
        ['Skleničkou se líp usíná.', 'Usnete rychleji, ale spánek je mělčí a apnoe horší.']
      ],
      odkazy: [['sleep_cycle_alarm.html', '😴 Budík podle spánkových cyklů'], ['relaxsounds.html', '🌧️ Relaxační zvuky']]
    },
    {
      id: 'srdce', ikona: '❤️', nazev: 'Infarkt a mrtvice', podnazev: 'kam to všechno směřuje',
      kratce: 'Společný následek tlaku, cholesterolu, cukru a kouření. Velké části případů se dá předejít.',
      uvod: 'Při infarktu se ucpe tepna v srdci, při mrtvici tepna v mozku nebo v něm céva praskne. Nemoci srdce a cév jsou v Česku nejčastější příčinou smrti, v roce 2021 způsobily asi třetinu všech úmrtí. Rizika se navíc násobí: několik mírně zvýšených hodnot může být horší než jedna vysoká.',
      hrozi: ['náhlá smrt', 'srdeční selhání', 'ochrnutí', 'ztráta řeči'],
      cisla: {
        nadpis: 'Pět čísel, která má znát každý po čtyřicítce', hlavicka: ['Údaj', 'Příznivá hodnota'],
        radky: [
          ['info', 'Krevní tlak', 'pod 120/70; od 140/90 jde o hypertenzi'],
          ['info', 'LDL cholesterol', 'podle rizika pod 3,0 až pod 1,4 mmol/l'],
          ['info', 'Glykemie nalačno', 'pod 5,6 mmol/l'],
          ['info', 'Obvod pasu', 'méně než polovina výšky'],
          ['info', 'Počet cigaret', '0']
        ],
        pozn: 'Celkové desetileté riziko z nich spočítá kalkulačka SCORE2 (pro věk 40–89 let).'
      },
      pomaha: [
        'Přestat kouřit. Rok po poslední cigaretě je riziko ischemické choroby srdeční asi poloviční oproti kuřákům.',
        'Držet tlak, LDL a cukr v cíli současně, ne jen jedno z nich.',
        'Hýbat se každý den, i po troškách.',
        'Jíst středomořsky: zelenina, luštěniny, ryby, ořechy, olivový nebo řepkový olej.',
        'Nechat se naočkovat proti chřipce, pokud máte nemocné srdce. Infekce může infarkt spustit.'
      ],
      pozor: [
        'Kyselinu acetylsalicylovou (Anopyrin, Aspirin) si sami „na ředění krve“ nenasazujte. Zdravým lidem může krvácením víc uškodit než pomoci.',
        'Nepravidelný tep zjištěný tlakoměrem nebo hodinkami ukažte lékaři. Fibrilace síní několikanásobně zvyšuje riziko mrtvice a dá se léčit.'
      ],
      sledovani: {
        nadpis: 'Kdo má vyšší riziko',
        body: [
          'Infarkt nebo mrtvice u rodiče či sourozence: u mužů do 55, u žen do 65 let.',
          'Kuřáci.',
          'Lidé s cukrovkou nebo nemocí ledvin.',
          'Ženy, které měly v těhotenství vysoký tlak nebo cukrovku.',
          'Lidé s chronickým zánětem, například s revmatoidní artritidou.'
        ]
      },
      lecba: 'Po infarktu nebo mrtvici se obvykle trvale berou léky proti srážení krve, statin a léky na tlak. Velký přínos má řízená rehabilitace. Vysazení léků bez porady patří k nejčastějším příčinám další příhody.',
      omyly: [
        ['Infarkt je mužská nemoc.', 'Na nemoci srdce a cév umírá mnoho žen. Příznaky u nich bývají méně typické: dušnost, nevolnost, bolest zad.'],
        ['Počkám, jestli to přejde.', 'Při infarktu i mrtvici rozhodují minuty. Volejte 155 hned.']
      ],
      odkazy: [['score2.html', '❤️ Riziko infarktu a mrtvice'], ['heart_zones.html', '❤️ Tepové zóny'], ['first_aid_ref.html', '🩹 První pomoc']]
    }
  ];

  /* Návyky: vliv 0–3 na témata (orientační souhrn doporučení, ne měření). */
  const NAVYKY = [
    { id: 'kourit', ikona: '🚭', nazev: 'Nekouřit', vliv: { tlak: 1, cholesterol: 1, cukrovka: 2, ledviny: 2, apnoe: 1, srdce: 3 },
      proc: 'Největší jednotlivý přínos pro srdce a cévy. Oxid uhelnatý z krve zmizí během dne.',
      krok: 'Určete si den, kdy přestanete, a zavolejte na bezplatnou linku 800 350 000. Náhradní nikotin nebo lék na předpis zvyšují šanci na úspěch.' },
    { id: 'pohyb', ikona: '🚶', nazev: 'Pravidelně se hýbat', vliv: { tlak: 2, cholesterol: 1, cukrovka: 3, obezita: 2, jatra: 2, ledviny: 1, apnoe: 1, srdce: 3 },
      proc: 'Aspoň 150 minut týdně tak, abyste se zadýchali, ale mohli mluvit. Pomáhá i bez zhubnutí.',
      krok: 'Pět dní v týdnu si naplánujte 30 minut svižné chůze. Klidně 3× deset minut po jídle.' },
    { id: 'sila', ikona: '🏋️', nazev: 'Posilovat 2–3× týdně', vliv: { tlak: 2, cukrovka: 2, obezita: 2, jatra: 1, srdce: 1 },
      proc: 'Svaly spotřebují cukr z krve a chrání před pády ve stáří. Tlak snižují i výdrže, například dřep u zdi.',
      krok: 'Dvakrát týdně 15 minut: dřepy ze židle, kliky o stůl, výdrž u zdi. Při cvičení nezadržujte dech.' },
    { id: 'sul', ikona: '🧂', nazev: 'Méně solit', vliv: { tlak: 3, ledviny: 2, srdce: 2 },
      proc: 'Většina soli se skrývá v pečivu, uzeninách, sýrech a hotových jídlech, ne ve slánce.',
      krok: 'Týden čtěte etikety: nad 1,5 g soli na 100 g je hodně, do 0,3 g málo. Slánku dejte ze stolu, chuť za pár týdnů přivykne.' },
    { id: 'tuky', ikona: '🫒', nazev: 'Lepší tuky a vláknina', vliv: { cholesterol: 3, cukrovka: 2, jatra: 2, tlak: 2, obezita: 1, srdce: 3 },
      proc: 'Středomořský způsob stravování snižuje riziko infarktu a mrtvice.',
      krok: 'Vařte na řepkovém nebo olivovém oleji, dvakrát týdně zařaďte ryby a dvakrát luštěniny. Denně hrst nesolených ořechů.' },
    { id: 'cukr', ikona: '🥤', nazev: 'Bez slazených nápojů', vliv: { cukrovka: 3, obezita: 3, jatra: 3, dna: 2, cholesterol: 1, tlak: 1, srdce: 1 },
      proc: 'Půllitr slazené limonády obsahuje kolem 50 g cukru, asi třináct kostek.',
      krok: 'Nahraďte je vodou nebo neslazeným čajem. Nejde-li to naráz, týden je řeďte napůl.' },
    { id: 'vaha', ikona: '⚖️', nazev: 'Zhubnout 5–10 %', vliv: { tlak: 3, cholesterol: 2, cukrovka: 3, obezita: 3, jatra: 3, ledviny: 2, dna: 2, apnoe: 3, srdce: 2 },
      proc: 'Máte-li nadváhu, zlepší tenhle krok nejvíc hodnot najednou.',
      krok: 'Spočítejte si 5 % své hmotnosti. To je první cíl na tři až šest měsíců.' },
    { id: 'alkohol', ikona: '🍺', nazev: 'Omezit alkohol', vliv: { tlak: 2, cholesterol: 1, obezita: 2, jatra: 3, dna: 3, apnoe: 2, srdce: 1 },
      proc: 'Zcela bezpečné množství není známé. Evropská horní mez je 100 g čistého alkoholu týdně, asi pět velkých dvanáctek.',
      krok: 'Zaveďte aspoň čtyři dny v týdnu úplně bez alkoholu. Pijete-li denně hodně, nepřestávejte naráz bez lékaře: abstinenční stav může být nebezpečný.' },
    { id: 'spanek', ikona: '😴', nazev: 'Spát 7–9 hodin', vliv: { tlak: 1, cukrovka: 1, obezita: 2, apnoe: 1, srdce: 1 },
      proc: 'Krátký spánek zvyšuje tlak, hlad i hladinu cukru.',
      krok: 'Určete si stálou dobu vstávání a hodinu před spaním odložte telefon.' },
    { id: 'stres', ikona: '🧘', nazev: 'Zvládat stres', vliv: { tlak: 1, cukrovka: 1, obezita: 1, apnoe: 0, srdce: 1 },
      proc: 'Dlouhý stres zvyšuje tlak a vede k přejídání, kouření a špatnému spánku.',
      krok: 'Dvakrát denně pět minut pomalého dýchání, asi šest dechů za minutu. Trvá-li úzkost nebo smutek přes dva týdny, řekněte si o pomoc.' },
    { id: 'leky', ikona: '💊', nazev: 'Brát léky, jak jsou předepsané', vliv: { tlak: 3, cholesterol: 3, cukrovka: 3, ledviny: 3, dna: 3, srdce: 3 },
      proc: 'Vynechávání léků je častým důvodem, proč hodnoty neklesají.',
      krok: 'Pořiďte si dávkovač na týden a spojte léky s něčím, co děláte denně, třeba s čištěním zubů.' }
  ];

  /* O kolik zhruba klesne horní tlak (mmHg) u lidí se zvýšeným tlakem – [od, do]. */
  const POKLES_TLAKU = [
    ['Strava DASH (zelenina, ovoce, málo nasycených tuků)', 5, 11],
    ['Výdrže (izometrické cvičení, například dřep u zdi)', 5, 8],
    ['Méně soli', 4, 5],
    ['Svižná chůze a jiný vytrvalostní pohyb', 3, 5],
    ['Úbytek hmotnosti o 5 kg', 4, 5],
    ['Dynamické posilování', 4, 5],
    ['Omezení alkoholu u pravidelných pijáků', 4, 6]
  ];

  const VAROVANI = [
    { uroven: 'akutni', nadpis: '🚑 Volejte 155 hned', skupiny: [
      { nazev: 'Podezření na infarkt', body: [
        'Tlak, svírání nebo pálení na hrudi déle než několik minut, i v klidu.',
        'Bolest vystřelující do ruky, čelisti, krku nebo zad.',
        'Náhlá dušnost, studený pot, nevolnost, úzkost. U žen, seniorů a diabetiků může bolest chybět.'] },
      { nazev: 'Podezření na mrtvici', body: [
        'Obličej: pokleslý koutek úst.',
        'Ruce: jedna slábne nebo při předpažení klesá.',
        'Řeč: nesrozumitelná, nebo člověk nerozumí.',
        'Čas: zapamatujte si, kdy potíže začaly. Volejte, i když příznaky samy odezní.'] },
      { nazev: 'Tlak od 180/110 s potížemi', body: [
        'Bolest na hrudi, dušnost, silná bolest hlavy, porucha vidění, zmatenost, slabost poloviny těla.'] },
      { nazev: 'Vykolejená cukrovka', body: [
        'Vysoký cukr se zvracením, hlubokým zrychleným dýcháním nebo ospalostí.',
        'Nízký cukr s poruchou vědomí. Do úst nic nedávejte.'] }] },
    { uroven: 'vysoke', nadpis: '📞 Lékaři zavolejte ještě dnes', skupiny: [
      { nazev: 'Bez dalších potíží, ale s výraznou hodnotou', body: [
        'Tlak od 180/110, který trvá i po 15–30 minutách klidu.',
        'Cukr nad 15 mmol/l opakovaně, nebo s velkou žízní a častým močením.'] },
      { nazev: 'Nové příznaky', body: [
        'Otok a bolest jedné nohy.',
        'Horký oteklý kloub s horečkou.',
        'Nepravidelné bušení srdce, které neustupuje. S mdlobou, dušností nebo bolestí na hrudi volejte 155.'] }] },
    { uroven: 'pozor', nadpis: '📅 Objednejte se v nejbližších týdnech', skupiny: [
      { nazev: 'Stojí za vyšetření', body: [
        'Domácí tlak je v průměru 135/85 nebo vyšší.',
        'Při chůzi se zadýcháváte víc než dřív, otékají vám kotníky, nebo vás v chůzi zastavuje bolest lýtek.',
        'Hubnete, aniž byste chtěli.',
        'Partner si všiml, že ve spánku přestáváte dýchat.',
        'Na preventivní prohlídce jste byli před víc než dvěma lety.'] }] }
  ];

  const OTAZKY = [
    'Jaké je moje celkové riziko infarktu a mrtvice?',
    'Jaký mám mít cílový tlak, LDL a cukr?',
    'Kdy mám přijít na další kontrolu a na jaké odběry?',
    'Mohu brát volně prodejné léky a doplňky, které užívám?',
    'Co mám dělat, když zapomenu lék nebo mi nesedne?'
  ];

  const ZDROJE = [
    ['Krevní tlak: doporučení ESC 2024', 'https://doi.org/10.1093/eurheartj/ehae178'],
    ['Cholesterol: ESC/EAS, aktualizace 2025', 'https://www.escardio.org/news/news-room/congress-news/2025-focused-update-dyslipidaemias/'],
    ['Prediabetes: Společnost všeobecného lékařství 2022', 'https://svl.cz/svl-docs/doporucene-postupy/47/prediabetes-2022.pdf'],
    ['Prediabetes: Česká diabetologická společnost', 'https://www.diab.cz/wp-content/uploads/dokumenty/prediabetes_doporuceny_postup.pdf'],
    ['Prevence cukrovky: Diabetes Prevention Program', 'https://diabetesjournals.org/care/article/25/12/2165/22085/The-Diabetes-Prevention-Program-DPP-Description-of'],
    ['Ztučnění jater: EASL–EASD–EASO 2024', 'https://www.journal-of-hepatology.eu/article/S0168-8278(24)00329-5/fulltext'],
    ['Ledviny: KDIGO 2024', 'https://kdigo.org/wp-content/uploads/2024/03/KDIGO-2024-CKD-Guideline.pdf'],
    ['Dna: srovnání britských doporučení', 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC10809909/'],
    ['Vliv životního stylu na tlak: přehled 2026', 'https://link.springer.com/article/10.1007/s11906-026-01401-7'],
    ['Přínosy odvykání kouření: WHO', 'https://www.who.int/news-room/questions-and-answers/item/tobacco-health-benefits-of-smoking-cessation'],
    ['Preventivní prohlídky: vyhláška č. 70/2012 Sb.', 'https://www.zakonyprolidi.cz/cs/2012-70'],
    ['Screening rakoviny tlustého střeva', 'https://www.kolorektum.cz/cs/lekari/screeningovy-proces/'],
    ['Úmrtnost: Národní kardiovaskulární plán 2025–2035', 'https://mzd.gov.cz/wp-content/uploads/2025/01/Narodni-kardiovaskularni-plan-CR-na-obdobi-2025-2035.pdf'],
    ['Národní linka pro odvykání', 'https://www.chciodvykat.cz/']
  ];

  const api = { OVERENO: '2026-12-23', TEMATA, NAVYKY, POKLES_TLAKU, VAROVANI, OTAZKY, ZDROJE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  g.ZdraviData = api;
})(typeof window !== 'undefined' ? window : globalThis);
