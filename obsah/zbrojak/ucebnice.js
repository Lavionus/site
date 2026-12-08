// Učebnice ke zbrojnímu oprávnění – výukové texty ke stránce obsah/zbrojak.html.
// Zdroj textů: zákon č. 90/2024 Sb., o zbraních a střelivu, ve znění k 8. 12. 2026
// (§ 4 kategorie, § 7 a § 8 oprávněné osoby, § 9 regulované součásti, příloha č. 1 definice, příloha č. 2 kategorie).
// Formulace jsou převzaté ze zákona (místy zkrácené); `bod` = bod přílohy, `otazky` = čísla otázek souboru MV,
// jejichž správné odpovědi stránka ukáže jako oficiální výklad. Obrázky v galerii jsou ilustrace (AI) – jen k orientaci.
window.ZBROJAK_UCEBNICE = {
  zdroj: 'zákon č. 90/2024 Sb., o zbraních a střelivu (§ 4, § 7, § 8, § 9, přílohy č. 1 a 2)',

  // ---------- kategorie zbraní (příloha č. 2 bod 1, § 4 odst. 1, § 7) ----------
  kategorieZbrani: [
    {
      id: 'R1', barva: '#b3261e', rezim: 'registrace · zakázaná zbraň',
      shrnuti: 'Zbraně zvláště účinné, zákeřné a samočinné. Běžný držitel zbrojního oprávnění je mít nesmí.',
      kdo: 'Jen držitel zbrojní licence ZL1, držitel ZL2 s výjimkou R1 pro každou zbraň, osoba oprávněná k přeshraničnímu přemístění nebo nevyňatá veřejnoprávní instituce se souhlasem Policejního prezidia (§ 7 písm. a).',
      polozky: [
        ['zbraně určené pro střelbu munice', '1.1.1.1'],
        ['zařízení mající povahu zápalné zbraně vymezené v mezinárodní smlouvě (nejde-li o munici)', '1.1.1.2'],
        ['laserové a obdobné zbraňové systémy určené pro ničení nebo zneschopnění cíle, včetně oslepujících laserových zbraní', '1.1.1.3'],
        ['palné zbraně maskované jako jiné předměty (zákeřné zbraně)', '1.1.2.1'],
        ['palné zbraně z materiálů, které nejdou odhalit detekčními přístroji', '1.1.2.2'],
        ['nástrahová zařízení na principu palné zbraně umožňující ostrou střelbu', '1.1.2.3'],
        ['samočinné palné zbraně', '1.1.3'],
      ],
    },
    {
      id: 'R2', barva: '#d4511e', rezim: 'registrace · zakázaná zbraň',
      shrnuti: 'Zakázané zbraně, které lze mít jen na výjimku – např. samonabíjecí zbraň s nadlimitním zásobníkem.',
      kdo: 'Držitel zbrojního oprávnění (nebo ZL2) s výjimkou kategorie R2 vydanou pro každou takovou zbraň; dále ZL1, přeshraniční přemístění, nevyňatá instituce se souhlasem (§ 7 písm. b).',
      polozky: [
        ['samonabíjecí palná zbraň, která vznikla nevratnou úpravou ze samočinné palné zbraně', '1.2.1'],
        ['samonabíjecí palná zbraň pro střelivo se středovým zápalem vybavená nadlimitním zásobníkem', '1.2.2'],
        ['dlouhá samonabíjecí zbraň se sklopnou nebo zasouvací ramenní opěrou, kterou lze zkrátit pod 600 mm', '1.2.3'],
        ['akustická a salutní zbraň, která vznikla nevratnou úpravou ze zbraně kategorie R1', '1.2.4'],
      ],
    },
    {
      id: 'R3', barva: '#c98a00', rezim: 'registrace · povolení',
      shrnuti: 'Většina krátkých zbraní (pistole, revolvery) a samonabíjecí dlouhé zbraně s větší kapacitou. Na každou zbraň je potřeba povolení.',
      kdo: 'Držitel zbrojního oprávnění (nebo ZL2), kterému bylo pro každou takovou zbraň vydáno povolení kategorie R3; dále ZL1, přeshraniční přemístění, nevyňatá instituce se souhlasem (§ 7 písm. c).',
      polozky: [
        ['krátké samonabíjecí nebo opakovací palné zbraně (středový i okrajový zápal) – pistole, revolvery', '1.3.1'],
        ['dlouhé samonabíjecí palné zbraně, jejichž zásobník (schránka) a komora pojmou dohromady víc než 3 náboje', '1.3.2'],
        ['dlouhé samonabíjecí palné zbraně do 3 nábojů, pokud je zásobník odnímatelný nebo zbraň jde běžnými nástroji upravit na větší kapacitu', '1.3.3'],
        ['dlouhé samonabíjecí nebo opakovací zbraně s hladkým vývrtem a hlavní nejvýše 600 mm', '1.3.4'],
        ['samonabíjecí palné zbraně, které mají vzhled samočinných zbraní', '1.3.5'],
        ['krátké jednotlivě nabíjené zbraně se středovým zápalem, nebo s okrajovým zápalem a celkovou délkou pod 280 mm', '1.3.6'],
        ['signální zbraně pro signální náboje ráže větší než 16 mm', '1.3.7'],
      ],
    },
    {
      id: 'R4', barva: '#2e7d32', rezim: 'registrace',
      shrnuti: 'Ostatní palné zbraně, typicky lovecké a sportovní dlouhé zbraně – opakovací kulovnice, brokovnice, kozlice. Stačí zbrojní oprávnění a registrace.',
      kdo: 'Držitel zbrojního oprávnění nebo zbrojní licence; dále přeshraniční přemístění a nevyňatá instituce se souhlasem (§ 7 písm. d). Tlumič hluku výstřelu se posuzuje jako zbraň R4 (§ 9 odst. 4).',
      polozky: [
        ['samonabíjecí, opakovací a jednotlivě nabíjené palné zbraně neuvedené v jiných kategoriích', '1.4'],
      ],
    },
    {
      id: 'PO', barva: '#1565c0', rezim: 'ohlášení (nepodléhá registraci)',
      shrnuti: 'Zbraně, jejichž nabytí se jen ohlašuje: zbraně na dělené střelivo, poplašné, signální do 16 mm, znehodnocené, silné vzduchovky…',
      kdo: 'Držitel zapsané autorizace, zbrojní licence nebo zbrojního oprávnění; dále přeshraniční přemístění a nevyňatá instituce (§ 7 písm. e).',
      polozky: [
        ['jednoranové nebo dvouranové palné zbraně nabíjené jednotlivě pro dělené střelivo', '1.5.1'],
        ['poplašné a signalizační zbraně', '1.5.2'],
        ['signální zbraně pro signální náboje nejvýše ráže 16 mm', '1.5.3'],
        ['zbraně znehodnocené podle prováděcího nařízení EU o znehodnocování', '1.5.4'],
        ['plynové zbraně ráže vyšší než 6,35 mm (kromě paintballových, airsoftových a obdobných)', '1.5.5'],
        ['neletální zneschopňující prostředek na principu palné nebo plynové zbraně', '1.5.6'],
        ['laserové značkovače a ruční laserová zařízení, která mohou oslepit (laser třídy 3B nebo 4)', '1.5.7'],
      ],
    },
    {
      id: 'NO', barva: '#5f6b77', rezim: 'bez ohlášení',
      shrnuti: 'Zbraně, které se neohlašují: expanzní přístroje, historické zbraně, slabé vzduchovky, airsoft a paintball.',
      kdo: 'Plně svéprávná zletilá fyzická osoba s pobytem v ČR, právnická osoba se sídlem v ČR, držitel zbrojní licence nebo zbrojního oprávnění (§ 7 písm. f).',
      polozky: [
        ['expanzní přístroje (pracovní a jateční přístroje na principu palné zbraně)', '1.6.1'],
        ['neaktivní zbraně nezahrnuté do kategorie PO (např. řez zbraně, neaktivní torzo)', '1.6.2'],
        ['historické zbraně', '1.6.3'],
        ['plynové zbraně nejvýše ráže 6,35 mm', '1.6.4'],
        ['paintballové, airsoftové a obdobné zbraně', '1.6.5'],
      ],
    },
  ],

  // ---------- kategorie střeliva (příloha č. 2 bod 2, § 4 odst. 2, § 8) ----------
  kategorieStreliva: [
    {
      id: 'S1', barva: '#b3261e', rezim: 'zakázané střelivo',
      shrnuti: 'Náboje s výbušnou, zápalnou nebo průbojnou střelou a náboje, které nejde odhalit detektorem.',
      kdo: 'Jen ZL1, ZL2 s výjimkou S1 na určitý počet kusů, přeshraniční přemístění, nevyňatá instituce se souhlasem (§ 8 písm. a).',
      polozky: [
        ['náboje obsahující střelu výbušnou, zápalnou nebo průbojnou', '2.1.1'],
        ['náboje nezjistitelné detekčními a rentgenovými přístroji', '2.1.2'],
        ['výbušné nebo zápalné střely jako aktivní komponenty střeliva', '2.1.3'],
      ],
    },
    {
      id: 'S2', barva: '#d4511e', rezim: 'zakázané střelivo',
      shrnuti: 'Expanzní a fragmentační náboje do krátkých zbraní a náboje se svítící střelou. Nadlimitní zásobník se posuzuje obdobně jako S2.',
      kdo: 'Držitel zbrojního oprávnění (nebo ZL2) s výjimkou kategorie S2; dále ZL1, přeshraniční přemístění, nevyňatá instituce se souhlasem (§ 8 písm. b). Na nadlimitní zásobník se přiměřeně použijí ustanovení o S2 (§ 9 odst. 5).',
      polozky: [
        ['náboje pro krátké palné zbraně se střelou s řízenou deformací nebo fragmentací pro zvýšený ranivý účinek', '2.2.1'],
        ['náboje se svítící střelou', '2.2.2'],
        ['svítící střely jako aktivní komponenty střeliva', '2.2.3'],
      ],
    },
    {
      id: 'S3', barva: '#2e7d32', rezim: 'ostatní střelivo',
      shrnuti: 'Běžné ostré náboje (celoplášťové, poloplášťové, brokové, Flobert), cvičné náboje a velké signální náboje.',
      kdo: 'Osoby oprávněné nakládat se zbraněmi R1–R4, a pro zbraň PO nebo NO určenou pro takové střelivo i jejich oprávnění držitelé; dále přeshraniční přemístění a nevyňatá instituce (§ 8 písm. c).',
      polozky: [
        ['náboje s hromadnou nebo jednotnou střelou neuvedené v jiných kategoriích', '2.3.1'],
        ['cvičné náboje', '2.3.2'],
        ['signální náboje pro signální zbraně ráže větší než 16 mm', '2.3.3'],
        ['náboje s pyrotechnickým prostředkem s akustickým, světelným nebo dýmovým efektem', '2.3.4'],
      ],
    },
    {
      id: 'S4', barva: '#5f6b77', rezim: 'ostatní střelivo',
      shrnuti: 'Nábojky, malé signální náboje a aktivní komponenty (zápalky, střelivina) – volněji dostupné.',
      kdo: 'Plně svéprávná zletilá fyzická osoba s pobytem v ČR, právnická osoba se sídlem v ČR, držitel zbrojní licence nebo zbrojního oprávnění (§ 8 písm. d).',
      polozky: [
        ['signální náboje pro signální zbraně nejvýše ráže 16 mm', '2.4.1'],
        ['nábojky', '2.4.2'],
        ['aktivní komponenty střeliva, kromě výbušných, zápalných nebo svítících střel', '2.4.3'],
      ],
    },
  ],

  zasady: [
    'Zbraně R1–R4 podléhají registraci, zbraně PO ohlášení, zbraně NO se neohlašují; R1 a R2 jsou zakázané zbraně (§ 4 odst. 1).',
    'Střelivo S1 a S2 je zakázané, S3 a S4 je „ostatní“ střelivo (§ 4 odst. 2).',
    'Lze-li zbrani nebo střelivu přiřadit víc kategorií, platí ta nejpřísnější – neplatí pro historické a neaktivní zbraně (§ 5 odst. 1).',
    'Palná zbraň, která v příloze č. 2 není, patří do kategorie zbraně, které je konstrukcí, funkcí nebo účelem nejbližší (§ 5 odst. 2).',
    'Zbraň, která by jinak byla PO nebo NO, ale vznikla nevratnou úpravou zbraně podléhající registraci, zůstává v kategorii původní zbraně – kromě znehodnocené zbraně a řezu (§ 6 odst. 1).',
    'Tlumič hluku výstřelu = jako zbraň R4; nadlimitní zásobník = přiměřeně jako střelivo S2 (§ 9 odst. 4 a 5).',
  ],

  // ---------- druhy zbraní (příloha č. 1 bod 1) ----------
  definiceZbrani: [
    ['Palná zbraň', 'zbraň, jejíž funkce je odvozena od okamžitého uvolnění chemické energie; za palnou zbraň se považují i předměty, které na ni lze upravit (poplašné a signalizační, akustické a salutní zbraně, polotovary hlavních částí)', '1.1'],
    ['Plynová zbraň', 'zbraň, jejíž funkce je odvozena od okamžitého uvolnění energie stlačeného vzduchu nebo jiného plynu', '1.2'],
    ['Krátká palná zbraň', 'palná zbraň, jejíž délka v nejkratším funkčním stavu nepřesahuje 600 mm nebo jejíž hlaveň nepřesahuje 300 mm', '1.3'],
    ['Dlouhá palná zbraň', 'palná zbraň, která není krátkou zbraní', '1.4'],
    ['Samočinná (automatická)', 'opětovné nabití se děje energií předchozího výstřelu a konstrukce umožňuje více výstřelů na jedno stisknutí spouště (nebo externím pohonem)', '1.5'],
    ['Samonabíjecí (poloautomatická)', 'opětovné nabití se děje v důsledku předchozího výstřelu, ale na jedno stisknutí spouště vyjde jen jeden výstřel', '1.6'],
    ['Opakovací', 'používá zásobník nebo jiné podávací ústrojí, opětovné nabití se provádí ruční manipulací se závěrem', '1.7'],
    ['Nabíjená jednotlivě', 'jedno-, dvou- nebo víceranová zbraň bez zásobníku, revolverového válce či jiného podávacího ústrojí; nabíjí se ručním vložením náboje do komory, hlavně nebo nábojiště', '1.8'],
    ['Akustická a salutní', 'palná zbraň upravená jen pro nábojky nebo cvičné náboje – divadlo, film, rekonstrukce bitev, přehlídky', '1.9'],
    ['Poplašná a signalizační', 'palná zbraň pro nábojky, cvičné náboje, dráždivé látky nebo pyrotechnické signalizační náboje, kterou nelze přeměnit na zbraň pro ostrou střelbu', '1.10'],
    ['Expanzní přístroj', 'pracovní zařízení nebo rázový stroj na principu palné zbraně pro průmyslové či technické účely nebo jateční porážku', '1.11'],
    ['Signální zbraň', 'jednoúčelová palná zbraň pro signální náboje', '1.12'],
    ['Neaktivní zbraň', 'původně palná zbraň trvale a nevratně nefunkční – znehodnocená zbraň, řez zbraně, neaktivní torzo', '1.13'],
    ['Paintballová a airsoftová', 'plynová zbraň pro vystřelování neletální střely k výcviku, sportu nebo rekreaci', '1.14'],
    ['Historická zbraň', 'palná zbraň vyrobená do 31. 12. 1890 (včetně všech hlavních částí), nebo jedno-/dvouranová zbraň zkonstruovaná do 31. 12. 1890 s doutnákovým, kolečkovým, křesadlovým či perkusním zámkem nebo jehlovka; plynová zbraň zkonstruovaná do 31. 12. 1890', '1.15'],
  ],

  // ---------- druhy střeliva (příloha č. 1 bod 2) ----------
  definiceStreliva: [
    ['Aktivní komponenty střeliva', 'zápalky a střeliviny pro výrobu, přebíjení nebo použití ve zbrani a střely s aktivní náplní (výbušné, zápalné, svítící)', '2.1'],
    ['Náboj', 'celek určený k nabití do palné zbraně, který obsahuje aktivní komponent střeliva a není nábojkou ani děleným střelivem', '2.2'],
    ['Náboj se střelou jednotnou nebo hromadnou', 'náboj určený pro ostrou střelbu', '2.2.1'],
    ['Cvičný náboj', 'výrobní provedení náboje pro simulaci ostré střelby (akustický, popř. vizuální efekt)', '2.2.2'],
    ['Signální náboj', 'náboj pro signální zbraň', '2.2.3'],
    ['Nábojka', 'celek považovaný za nábojku podle Úmluvy o vzájemném uznávání zkušebních značek (např. pro poplašné a signalizační zbraně)', '2.3'],
    ['Dělené střelivo', 'sestava, u níž se střela a aktivní komponenty nabíjejí do zbraně samostatně (např. předovky)', '2.4'],
    ['Střela', 'pevné těleso nebo více těles určené k zasažení cíle nebo vyvolání jiného účinku', '2.5'],
    ['Jednotná střela', 'střela, která se po opuštění hlavně nerozdělí', '2.5.1'],
    ['Hromadná střela', 'střela ze 2 nebo více těles, která se po opuštění hlavně rozdělí (broky)', '2.5.2'],
    ['Střela výbušná / zápalná / průbojná', 'střely pro vojenské nebo speciální účely – exploduje / vyvolá zápalný účinek / je z materiálu tvrdšího než 250 HB', '2.5.3–2.5.5'],
    ['Svítící střela', 'střela se stopovkou, aby šlo sledovat její dráhu', '2.5.6'],
  ],

  // ---------- regulované součásti (příloha č. 1 bod 3) ----------
  casti: [
    ['Hlavní části zbraně', 'hlaveň (i vložná hlaveň a vložná nábojová komora), tělo zbraně (i rám revolveru a pouzdro závěru), válec revolveru a závěr (u samonabíjecích a samočinných zbraní i závorník a nosič závorníku)', '3.1'],
    ['Součásti umožňující samočinnou střelbu', 'součásti nebo doplňková zařízení nutná k úpravě zbraně na samočinnou nebo pro střelbu obdobnou samočinné – např. samočinné spouště, vyřazovače přerušovačů, dynamické pažby (bump-fire stock)', '3.2'],
    ['Polotovar hlavní části', 'polotovar hlavně (hlavňovina) s dokončeným drážkovaným vývrtem', '3.3'],
    ['Tlumič hluku výstřelu', 'zařízení pro palnou zbraň, které při běžném střelivu snižuje hluk výstřelu alespoň o 10 dB', '3.4'],
    ['Nadlimitní zásobník', 'zásobník (sestava nábojové schránky) pro střelivo se středovým zápalem s kapacitou nad 20 nábojů u krátké nebo nad 10 nábojů u dlouhé palné zbraně', '3.5'],
  ],
  castiOtazky: [720, 721, 722, 723, 724, 725, 726, 741, 718, 719, 727, 728, 729, 730, 731, 732, 733, 734, 735, 736],

  // ---------- galerie: obr = soubor v zbrojak/ucebnice/ (u položek s `kresba` místo něj SVG z ZBROJAK_SCHEMATA.kresba), kat = typická kategorie s odkazem na přílohu 2 ----------
  galerieZbrani: [
    { obr: 'z01.webp', nazev: 'Samonabíjecí pistole', kat: 'R3', proc: 'krátká samonabíjecí palná zbraň (příl. 2 bod 1.3.1)', otazky: [753, 736] },
    { obr: 'z02.webp', nazev: 'Revolver', kat: 'R3', proc: 'krátká opakovací palná zbraň (bod 1.3.1)', otazky: [754, 733] },
    { obr: 'z03.webp', nazev: 'Opakovací kulovnice', kat: 'R4', proc: 'dlouhá opakovací zbraň s drážkovaným vývrtem – není v jiné kategorii (bod 1.4)', otazky: [749, 734] },
    { obr: 'z04.webp', nazev: 'Samonabíjecí kulovnice', kat: 'R3', proc: 'dlouhá samonabíjecí: víc než 3 náboje nebo odnímatelný zásobník → R3 (body 1.3.2 a 1.3.3); s pevnou schránkou nejvýše na 3 náboje, kterou nejde běžně upravit → R4', otazky: [749] },
    { obr: 'z05.webp', foto: { autor: 'Cjp24', licence: 'CC BY-SA 4.0', url: 'https://commons.wikimedia.org/wiki/File:Chapuis_Progress,_12ga.jpg' }, nazev: 'Dvojka (brokovnice)', kat: 'R4', proc: 'dlouhá zbraň nabíjená jednotlivě (bod 1.4)', otazky: [743, 744, 745] },
    { obr: 'z06.webp', foto: { autor: 'Fantagu (německá Wikipedie)', licence: 'CC BY-SA 3.0', url: 'https://commons.wikimedia.org/wiki/File:Bockdoppelflinte_JB.jpg' }, nazev: 'Broková kozlice', kat: 'R4', proc: 'dlouhá zbraň nabíjená jednotlivě (bod 1.4)', otazky: [746, 748, 751] },
    { obr: 'z07.webp', kresba: 'jednuska', nazev: 'Jednuška', kat: 'R4', proc: 'dlouhá jednoranová zbraň nabíjená jednotlivě (bod 1.4)', otazky: [742] },
    { obr: 'z08.webp', nazev: 'Opakovací malorážka', kat: 'R4', proc: 'dlouhá opakovací zbraň (bod 1.4); malorážkový náboj .22 LR má okrajový zápal', otazky: [766, 760] },
    { obr: 'z09.webp', nazev: 'Samočinná zbraň', kat: 'R1', proc: 'samočinná palná zbraň – zakázaná zbraň (bod 1.1.3)', otazky: [460] },
    { obr: 'z10.webp', nazev: 'Signální pistole', kat: 'PO', proc: 'pro signální náboje do ráže 16 mm → PO (bod 1.5.3); nad 16 mm (běžná ráže 26,5 mm) → R3 (bod 1.3.7)', otazky: [484] },
    { obr: 'z11.webp', nazev: 'Vzduchovka', kat: 'NO', proc: 'plynová zbraň do ráže 6,35 mm → NO (bod 1.6.4); nad 6,35 mm → PO (bod 1.5.5)', otazky: [] },
    { obr: 'z12.webp', nazev: 'Historická křesadlová puška', kat: 'NO', proc: 'historická zbraň (příl. 1 bod 1.15, příl. 2 bod 1.6.3); jinak by jedno- či dvouranová zbraň na dělené střelivo byla PO (bod 1.5.1)', otazky: [475, 761] },
  ],
  galerieStreliva: [
    { obr: 's01.webp', kresba: 'naboj9', nazev: 'Pistolový náboj 9 mm Luger', kat: 'S3', proc: 'běžný náboj s celoplášťovou střelou (příl. 2 bod 2.3.1)', otazky: [550, 764] },
    { obr: 's02.webp', kresba: 'naboj38', nazev: 'Revolverový náboj s okrajem', kat: 'S3', proc: 'náboj s jednotnou střelou (bod 2.3.1)', otazky: [] },
    { obr: 's03.webp', nazev: 'Puškový kulový náboj', kat: 'S3', proc: 'náboj s jednotnou střelou (bod 2.3.1)', otazky: [765, 755] },
    { obr: 's04.webp', kresba: 'naboj22', nazev: 'Malorážkový náboj .22 LR', kat: 'S3', proc: 'náboj s okrajovým zápalem a jednotnou střelou (bod 2.3.1)', otazky: [552, 766] },
    { obr: 's05.webp', foto: { autor: 'Wikidudeman', licence: 'volné dílo', url: 'https://commons.wikimedia.org/wiki/File:12gaugeshotgunshell.jpg' }, nazev: 'Brokový náboj', kat: 'S3', proc: 'náboj s hromadnou střelou – broky (bod 2.3.1)', otazky: [489, 757, 767] },
    { obr: 's08.webp', foto: { autor: 'Lax1', licence: 'volné dílo', url: 'https://commons.wikimedia.org/wiki/File:Brenneke.jpg' }, nazev: 'Brokový náboj se střelou Brenneke', kat: 'S3', proc: 'brokový náboj s jednotnou střelou (bod 2.3.1) – na snímku průhledná nábojnice: střela Brenneke se žebry, pod ní plstěná zátka', otazky: [650, 488] },
    { obr: 's13.webp', kresba: 'nabojka', nazev: 'Nábojka', kat: 'S4', proc: 'nábojky (bod 2.4.2) – např. do poplašných zbraní', otazky: [485, 554] },
    { obr: 's14.webp', kresba: 'signalni', nazev: 'Signální náboj', kat: 'S3', proc: 'pro signální zbraň nad 16 mm → S3 (bod 2.3.3); do 16 mm → S4 (bod 2.4.1)', otazky: [484, 554] },
    { obr: 's15.webp', nazev: 'Školní náboj (atrapa)', kat: '', proc: 'nemá zápalku ani výmetnou náplň, takže nesplňuje definici náboje (příl. 1 bod 2.2); pozor – nezaměňovat s cvičným nábojem, který je S3', otazky: [759, 483] },
    { obr: 's16.webp', kresba: 'diabolka', nazev: 'Diabolky', kat: '', proc: 'střely do vzduchovky – nejsou nábojem, nábojkou ani aktivním komponentem, tedy ani střelivem podle zákona', otazky: [5] },
  ],

  // fotografie rozebraného brokového náboje (Wikimedia Commons) – popisky ve snímku jsou německé
  stavbaBrokoveho: {
    obr: 'stavba.webp', foto: { autor: 'Fantagu (německá Wikipedie)', licence: 'CC BY-SA 3.0', url: 'https://commons.wikimedia.org/wiki/File:Aufbau_Schrotpatrone_L.jpg' },
    preklad: [
      ['Schrotladung 2,5 mm, 35 g, ca. 390 Stück', 'hromadná střela – broky 2,5 mm, 35 g, asi 390 kusů'],
      ['Filzpfropfen', 'plstěné zátky (oddělují broky od výmetné náplně)'],
      ['Pulverplättchen aus Nitrocellulose', 'výmetná náplň – plátkový nitrocelulózový (bezdýmný) prach'],
      ['Hülse', 'nábojnice (trubka)'],
      ['Bodenkappe aus Messing', 'kování – mosazná hlavička'],
      ['Zündung', 'zápalka'],
      ['Sternverschluss', 'hvězdicový uzávěr'],
    ],
  },

  // schémata (ZBROJAK_SCHEMATA) s oficiálními otázkami, které vysvětlují
  schemata: [
    { id: 'kulovy', nazev: 'Řez kulovým nábojem', otazky: [481, 673, 774] },
    { id: 'brokovy', nazev: 'Řez brokovým nábojem', otazky: [489, 652, 757] },
    { id: 'zapaly', nazev: 'Středový a okrajový zápal', otazky: [758, 760, 552] },
    { id: 'strely', nazev: 'Typy střel', otazky: [550, 551, 544] },
  ],

  // kapitoly souboru MV (indexy ZBROJAK.KAPITOLY) k procvičení jednotlivých částí učebnice
  kapitolyKProcviceni: { kategorie: [1, 18], druhy: [17, 28], strelivo: [26, 29], casti: [27, 28] },
};
