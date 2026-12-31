/* Mýdla a svíčky – data: tuky, vonné látky, vosky, knoty, zdroje. Bez DOM, jde načíst i v node.
   Čísla zmýdelnění jsou v mg KOH na 1 g tuku (tak je udávají normy). lo–hi = zveřejněný rozsah, s = hodnota, se kterou počítá
   běžná kalkulačka SoapCalc, f = katalog dodavatele From Nature With Love (kontrola druhým zdrojem).
   Pravidlo rozsahu: má-li tuk normu Codex Alimentarius, platí ona; jinak katalog dodavatele nebo odborný zdroj. Když se hodnota
   SoapCalc do rozsahu nevejde, rozsah se o ni rozšíří (hroznová jádra). Dvě položky katalogu FNWL se s normou rozcházejí
   a nepoužívají se: palmojádrový olej (186–220 proti 230–254) a řepkový (173 = hodnota vysokoerukové řepky).
   mk = mastné kyseliny v % [laurová, myristová, palmitová, stearová, ricinolejová, olejová, linolová, linolenová]. */
(function () {
  'use strict';
  const TUKY = [
    {id: 'oliva', n: 'Olivový olej', lo: 184, hi: 196, z: 'C33', s: 190, f: [184, 196], inci: 'Olea Europaea Fruit Oil', sk: 'k', jod: 85, ins: 105, mk: [0, 0, 14, 3, 0, 69, 12, 1], p: ''},
    {id: 'pokrutiny', n: 'Olivový olej z pokrutin', lo: 182, hi: 193, z: 'C33', s: 188, f: null, inci: 'Olea Europaea Fruit Oil', sk: 'k', jod: 84, ins: 104, mk: [0, 0, 14, 3, 0, 69, 12, 2], p: 'rychleji houstne'},
    {id: 'kokos', n: 'Kokosový olej', lo: 248, hi: 265, z: 'C210', s: 257, f: [250, 264], inci: 'Cocos Nucifera Oil', sk: 't', jod: 10, ins: 258, mk: [48, 19, 9, 3, 0, 8, 2, 0], p: 'nad 30 % vysušuje'},
    {id: 'palmojadro', n: 'Palmojádrový olej', lo: 230, hi: 254, z: 'C210', s: 247, f: [186, 220], inci: 'Elaeis Guineensis Kernel Oil', sk: 't', jod: 20, ins: 227, mk: [49, 16, 8, 2, 0, 15, 3, 0], p: ''},
    {id: 'babassu', n: 'Babassuový olej', lo: 245, hi: 256, z: 'C210', s: 245, f: [245, 256], inci: 'Orbignya Oleifera Seed Oil', sk: 't', jod: 15, ins: 230, mk: [50, 20, 11, 4, 0, 10, 0, 0], p: 'náhrada kokosu'},
    {id: 'palma', n: 'Palmový olej', lo: 190, hi: 209, z: 'C210', s: 199, f: [190, 205], inci: 'Elaeis Guineensis Oil', sk: 't', jod: 53, ins: 145, mk: [0, 1, 44, 5, 0, 39, 10, 0], p: 'před odvážením celý roztavit a promíchat'},
    {id: 'sadlo', n: 'Vepřové sádlo', lo: 192, hi: 203, z: 'C211', s: 198, f: 193, inci: 'Adeps Suillus', sk: 't', jod: 57, ins: 139, mk: [0, 1, 28, 13, 0, 46, 6, 0], p: ''},
    {id: 'luj', n: 'Hovězí lůj', lo: 190, hi: 202, z: 'C211', s: 200, f: 196, inci: 'Adeps Bovis', sk: 't', jod: 45, ins: 147, mk: [2, 6, 28, 22, 0, 36, 3, 1], p: ''},
    {id: 'slunecnice', n: 'Slunečnicový olej', lo: 187, hi: 194, z: 'C210', s: 189, f: [188, 194], inci: 'Helianthus Annuus Seed Oil', sk: 'k', jod: 133, ins: 63, mk: [0, 0, 7, 4, 0, 16, 70, 1], p: 'rychle žlukne, nejvýš asi 15 %'},
    {id: 'slunecniceHO', n: 'Slunečnicový olej vysokoolejový', lo: 182, hi: 194, z: 'C210', s: 189, f: null, inci: 'Helianthus Annuus Seed Oil', sk: 'k', jod: 83, ins: 106, mk: [0, 0, 3, 4, 0, 83, 4, 1], p: ''},
    {id: 'repka', n: 'Řepkový olej', lo: 182, hi: 193, z: 'C210', s: 186, f: 173, inci: 'Brassica Campestris Seed Oil', sk: 'k', jod: 110, ins: 56, mk: [0, 0, 4, 2, 0, 61, 21, 9], p: 'běžný potravinářský (nízkoerukový)'},
    {id: 'ricin', n: 'Ricinový olej', lo: 176, hi: 186, z: 'J+F', s: 180, f: [176, 186], inci: 'Ricinus Communis Seed Oil', sk: 'k', jod: 86, ins: 95, mk: [0, 0, 0, 0, 90, 4, 4, 0], p: 'na pěnu stačí 5–8 %'},
    {id: 'bambucke', n: 'Bambucké máslo', lo: 170, hi: 190, z: 'F', s: 179, f: [170, 190], inci: 'Butyrospermum Parkii Butter', sk: 't', jod: 59, ins: 116, mk: [0, 0, 5, 40, 0, 48, 6, 0], p: ''},
    {id: 'kakao', n: 'Kakaové máslo', lo: 188, hi: 200, z: 'CK+W', s: 194, f: null, inci: 'Theobroma Cacao Seed Butter', sk: 't', jod: 37, ins: 157, mk: [0, 0, 28, 33, 0, 35, 3, 0], p: ''},
    {id: 'mango', n: 'Mangové máslo', lo: 185, hi: 200, z: 'F', s: 191, f: [185, 200], inci: 'Mangifera Indica Seed Butter', sk: 't', jod: 45, ins: 146, mk: [0, 0, 7, 42, 0, 45, 3, 0], p: ''},
    {id: 'mandle', n: 'Mandlový olej', lo: 183, hi: 207, z: 'C210', s: 195, f: [190, 200], inci: 'Prunus Amygdalus Dulcis Oil', sk: 'k', jod: 99, ins: 97, mk: [0, 0, 7, 0, 0, 71, 18, 0], p: ''},
    {id: 'merunka', n: 'Meruňkový olej', lo: 185, hi: 195, z: 'F', s: 195, f: [185, 195], inci: 'Prunus Armeniaca Kernel Oil', sk: 'k', jod: 100, ins: 91, mk: [0, 0, 6, 0, 0, 66, 27, 0], p: ''},
    {id: 'avokado', n: 'Avokádový olej', lo: 170, hi: 202, z: 'C210', s: 186, f: [170, 200], inci: 'Persea Gratissima Oil', sk: 'k', jod: 86, ins: 99, mk: [0, 0, 20, 2, 0, 58, 12, 0], p: 'velký rozptyl, nejlépe zadat hodnotu od dodavatele'},
    {id: 'hrozno', n: 'Olej z hroznových jader', lo: 181, hi: 194, z: 'C210+S', s: 181, f: [180, 200], inci: 'Vitis Vinifera Seed Oil', sk: 'k', jod: 131, ins: 66, mk: [0, 0, 8, 4, 0, 20, 68, 0], p: 'rychle žlukne'},
    {id: 'soja', n: 'Sójový olej', lo: 189, hi: 195, z: 'C210', s: 191, f: [180, 200], inci: 'Glycine Soja Oil', sk: 'k', jod: 131, ins: 61, mk: [0, 0, 11, 5, 0, 24, 50, 8], p: 'rychle žlukne'},
    {id: 'kukurice', n: 'Kukuřičný olej', lo: 187, hi: 195, z: 'C210', s: 192, f: 190, inci: 'Zea Mays Oil', sk: 'k', jod: 117, ins: 69, mk: [0, 0, 12, 2, 0, 32, 51, 1], p: 'rychle žlukne'},
    {id: 'sezam', n: 'Sezamový olej', lo: 186, hi: 195, z: 'C210', s: 188, f: [188, 198], inci: 'Sesamum Indicum Seed Oil', sk: 'k', jod: 110, ins: 81, mk: [0, 0, 10, 5, 0, 40, 43, 0], p: ''},
    {id: 'arasid', n: 'Arašídový olej', lo: 187, hi: 196, z: 'C210', s: 192, f: 190, inci: 'Arachis Hypogaea Oil', sk: 'k', jod: 92, ins: 99, mk: [0, 0, 8, 3, 0, 56, 26, 0], p: 'možný alergen'},
    {id: 'ryze', n: 'Olej z rýžových otrub', lo: 180, hi: 199, z: 'C210', s: 187, f: [185, 195], inci: 'Oryza Sativa Bran Oil', sk: 'k', jod: 100, ins: 87, mk: [0, 1, 22, 3, 0, 38, 34, 2], p: ''},
    {id: 'len', n: 'Lněný olej', lo: 185, hi: 197, z: 'C210', s: 190, f: [186, 196], inci: 'Linum Usitatissimum Seed Oil', sk: 'k', jod: 180, ins: -6, mk: [0, 0, 6, 3, 0, 27, 13, 50], p: 'velmi rychle žlukne; hadry s ním se mohou samy vznítit'},
    {id: 'konopi', n: 'Konopný olej', lo: 188, hi: 195, z: 'F', s: 193, f: [188, 194], inci: 'Cannabis Sativa Seed Oil', sk: 'k', jod: 165, ins: 39, mk: [0, 0, 6, 2, 0, 12, 57, 21], p: 'rychle žlukne'},
    {id: 'svetlice', n: 'Světlicový olej', lo: 186, hi: 198, z: 'C210', s: 192, f: [180, 195], inci: 'Carthamus Tinctorius Seed Oil', sk: 'k', jod: 145, ins: 47, mk: [0, 0, 7, 0, 0, 15, 75, 0], p: 'rychle žlukne'},
    {id: 'lisky', n: 'Lískový olej', lo: 188, hi: 198, z: 'C210', s: 195, f: [187, 195], inci: 'Corylus Avellana Seed Oil', sk: 'k', jod: 97, ins: 94, mk: [0, 0, 5, 3, 0, 75, 10, 0], p: 'možný alergen'},
    {id: 'vlasak', n: 'Olej z vlašských ořechů', lo: 189, hi: 198, z: 'C210', s: 189, f: [189, 197], inci: 'Juglans Regia Seed Oil', sk: 'k', jod: 145, ins: 45, mk: [0, 0, 7, 2, 0, 18, 60, 0], p: 'možný alergen'},
    {id: 'makadamie', n: 'Makadamový olej', lo: 190, hi: 200, z: 'F', s: 195, f: [190, 200], inci: 'Macadamia Ternifolia Seed Oil', sk: 'k', jod: 76, ins: 119, mk: [0, 0, 9, 5, 0, 59, 2, 0], p: ''},
    {id: 'dyne', n: 'Dýňový olej', lo: 186, hi: 198, z: 'F+M', s: 195, f: [188, 198], inci: 'Cucurbita Pepo Seed Oil', sk: 'k', jod: 128, ins: 67, mk: [0, 0, 11, 8, 0, 33, 50, 0], p: 'barví dozelena'},
    {id: 'sipek', n: 'Šípkový olej', lo: 175, hi: 195, z: 'F', s: 187, f: [175, 195], inci: 'Rosa Canina Seed Oil', sk: 'k', jod: 188, ins: 10, mk: [0, 0, 4, 2, 0, 12, 46, 31], p: 'rychle žlukne'},
    {id: 'argan', n: 'Arganový olej', lo: 180, hi: 200, z: 'F', s: 191, f: [180, 200], inci: 'Argania Spinosa Kernel Oil', sk: 'k', jod: 95, ins: 95, mk: [0, 1, 14, 0, 0, 46, 34, 1], p: ''},
    {id: 'kmin', n: 'Olej z černého kmínu', lo: 185, hi: 205, z: 'F', s: 195, f: [185, 205], inci: 'Nigella Sativa Seed Oil', sk: 'k', jod: 133, ins: 62, mk: [0, 0, 13, 3, 0, 22, 60, 1], p: ''},
    {id: 'vavrin', n: 'Vavřínový olej', lo: 198, hi: 206, z: 'F', s: 198, f: [198, 206], inci: 'Laurus Nobilis Fruit Oil', sk: 'k', jod: 74, ins: 124, mk: [25, 1, 15, 1, 0, 31, 26, 1], p: 'aleppské mýdlo'},
    {id: 'stearin', n: 'Kyselina stearová (stearin)', lo: 196, hi: 213, z: 'D+F', s: 198, f: [208, 213], inci: 'Stearic Acid', sk: 't', jod: 2, ins: 196, mk: [0, 0, 0, 99, 0, 0, 0, 0], p: 'okamžitě houstne, používat do 5 %'},
    {id: 'jojoba', n: 'Jojobový olej', lo: 85, hi: 98, z: 'F', s: 92, f: [85, 98], inci: 'Simmondsia Chinensis Seed Oil', sk: 'v', jod: 83, ins: 11, mk: [0, 0, 0, 0, 0, 12, 0, 0], p: 'kapalný vosk, většina zůstane nezmýdelněná'},
    {id: 'vcelivosk', n: 'Včelí vosk', lo: 85, hi: 100, z: 'D', s: 94, f: null, inci: 'Cera Alba', sk: 'v', jod: 10, ins: 84, mk: [0, 0, 0, 0, 0, 0, 0, 0], p: 'tvrdí a rychle houstne, do 3 %'}
  ];

  /* ---------- meze IFRA pro kategorii 9 (mýdla a další oplachované výrobky), % látky v hotovém výrobku ---------- */
  const LATKY = [
    { id: 'cinnamal', n: 'Cinnamal (skořicový aldehyd)', cas: '104-55-2', max: 0.49, kde: 'skořice, kasie' },
    { id: 'eugenol', n: 'Eugenol', cas: '97-53-0', max: 4.9, kde: 'hřebíček, bobkový list' },
    { id: 'isoeugenol', n: 'Isoeugenol', cas: '97-54-1', max: 0.21, kde: 'ylang-ylang, muškátový květ' },
    { id: 'citral', n: 'Citral', cas: '5392-40-5', max: 1.2, kde: 'citronová tráva, litsea' },
    { id: 'geraniol', n: 'Geraniol', cas: '106-24-1', max: 2.8, kde: 'palmarosa, růže, pelargonie' },
    { id: 'citronellol', n: 'Citronellol', cas: '106-22-9', max: 24, kde: 'pelargonie, růže, citronela' },
    { id: 'kumarin', n: 'Kumarin', cas: '91-64-5', max: 0.52, kde: 'tonka, vůně sena' },
    { id: 'hydroxycitronellal', n: 'Hydroxycitronellal', cas: '107-75-5', max: 4.1, kde: 'konvalinkové kompozice' },
    { id: 'cinnamylalkohol', n: 'Cinnamylalkohol', cas: '104-54-1', max: 0.76, kde: 'hyacint, skořice' },
    { id: 'estragol', n: 'Estragol', cas: '140-67-0', max: 0.0041, kde: 'bazalka, estragon, fenykl' },
    { id: 'methyleugenol', n: 'Methyleugenol', cas: '93-15-2', max: 0.0017, kde: 'bazalka, růže, muškát' },
  ];

  /* ---------- vosky: hustota tuhého a roztaveného vosku (g/cm³), teploty °C, nejvyšší podíl vůně v % vosku ---------- */
  const VOSKY = [
    { id: 'parafin', n: 'Parafín na svíčky (60/62)', ro: 0.9, roT: 0.77, tani: 62, vzpl: 200, vuneMax: null, tVune: 80, tLiti: 80, knot: 'parafin', smrst: 'hodně, u knotu se dolévá' },
    { id: 'soja', n: 'Sójový vosk do nádob (typ 464)', ro: 0.9, roT: 0.83, tani: 45, vzpl: 225, vuneMax: 10, tVune: 85, tLiti: 57, knot: 'soja', smrst: 'málo' },
    { id: 'vcela', n: 'Včelí vosk', ro: 0.96, roT: 0.835, tani: 65, vzpl: 180, vuneMax: null, tVune: 75, tLiti: 75, knot: 'vcela', smrst: 'středně, při rychlém chladnutí praská' },
    { id: 'vlastni', n: 'Jiný vosk (hodnoty z listu)', ro: 0.9, roT: 0.8, tani: 60, vzpl: 200, vuneMax: null, tVune: 80, tLiti: 75, knot: 'soja', smrst: 'podle druhu' },
  ];

  /* ---------- knoty podle vnitřního průměru (mm) ---------- */
  const KNOTY = {
    soja: { zdroj: 'CS', popis: 'sójový vosk v nádobě', rady: [[44, 56, 'CD 4 nebo ECO 4'], [56, 68.5, 'CD 8 nebo ECO 8'], [68.5, 75, 'CD 12 nebo ECO 10'], [75, 84, 'CD 18 nebo ECO 14'], [84, 96.5, 'CD 22 nebo ECO 16'], [96.5, 107, 'CD 26, případně dva knoty ECO 10']] },
    parafin: { zdroj: 'CS', popis: 'parafínová směs v nádobě', rady: [[44, 56, 'LX 12'], [56, 68.5, 'LX 14'], [68.5, 75, 'LX 18'], [75, 84, 'LX 22'], [84, 96.5, 'LX 24'], [96.5, 107, 'LX 26']] },
    parafinLita: { zdroj: 'CR', popis: 'litá parafínová svíčka bez nádoby', rady: [[60, 80, 'plochý bavlněný 3×12']] },
    vcela: { zdroj: 'VP', popis: 'svíčka ze včelího vosku', rady: [[10, 20, '3×8 nití (2 mm)'], [20, 30, '3×11 nebo 3×12 nití (2,2 mm)'], [30, 50, '24 nití (2,5 mm)'], [50, 70, '40 nití (2,8 mm)']] },
  };

  /* ---------- zdroje, ověřeno 30. 12. 2026 ---------- */
  const ZDROJE = [
    { id: 'P', t: 'Bezpečnostní list Hydroxid sodný, PENTA s.r.o.', d: 'revize 8. 4. 2026', u: 'https://www.pentachemicals.eu/data/Bezpecnostni_listy/cz/Hydroxid%20sodn%C3%BD_0582_6.0.pdf', k: 'první pomoc, ochranné prostředky' },
    { id: 'T', t: 'Toxikologické informační středisko, obchodní přípravky a kontakty', d: 'čteno 30. 12. 2026', u: 'https://www.tis-cz.cz/index.php/informace-pro-verejnost/obchodni-pripravky-1', k: 'požití louhu, telefon' },
    { id: 'PL', t: 'Bezpečnostní list Hydroxid sodný ≥ 99 %, P-LAB', d: '2. 3. 2024', u: 'https://onlinefolders.abra.eu/PLAB/BL_9356_20240302_Hydroxid_sodny_99_forma_koralek_~000000T0R.pdf', k: 'rozpustnost, neslučitelné kovy' },
    { id: 'U', t: 'Bezpečnostní list Hydroxid sodný, FŽP UJEP', d: 'revize 1. 8. 2017', u: 'https://www.fzp.ujep.cz/wp-content/uploads/2020/01/Hydroxid_sodny.pdf', k: 'ředění: louh vždy do vody' },
    { id: 'E', t: 'Bezpečnostní list Hydroxid sodný, ELCHEMCo', d: 'revize 14. 6. 2017', u: 'http://www.elchemco.cz/userfiles/BL/ELCHEMCo/BL%20Hydroxid%20sodn%C3%BD.pdf', k: 'zahřívání roztoku, vývoj vodíku s lehkými kovy' },
    { id: 'DW', t: 'Dow, Caustic Soda Solution Handbook', d: 'čteno 30. 12. 2026', u: 'https://hvhindustrial.com/pdfs/Dow-caustic-soda-solution.pdf', k: 'ředění louhu, nikdy horká ani studená voda, mrznutí 50% roztoku kolem 15 °C' },
    { id: 'OL', t: 'Olin, Sodium Hydroxide Product Stewardship Manual', d: '2025', u: 'https://olinchloralkali.com/wp-content/uploads/sites/5/2025/11/102-00539-1122-Olin-Sodium-Hydroxide-Product-Stewardship-Manual-2025.pdf', k: 'mrznutí 50% roztoku při 12–13 °C, změna síly nad krystaly' },
    { id: 'CB', t: 'Classic Bells, Masterbatching lye solution', d: 'čteno 30. 12. 2026', u: 'https://classicbells.com/soap/masterbatch.asp', k: 'zásobní roztok louhu: postup, plnění nádoby na 80 %, skladování od 18 °C' },
    { id: 'NZ', t: 'Národní zdravotnický informační portál, Prevence popálenin', d: 'čteno 30. 12. 2026', u: 'https://www.nzip.cz/clanek/324-prevence-popalenin', k: 'popáleniny' },
    { id: 'C210', t: 'Codex Alimentarius CXS 210-1999, rostlinné oleje, tabulka A2', d: 'znění 2026', u: 'https://tecnologiaalimentaria.com/normativa/codex/CXS_210s.pdf', k: 'čísla zmýdelnění' },
    { id: 'C211', t: 'Codex Alimentarius CXS 211-1999, živočišné tuky', d: 'znění 2015', u: 'https://www.fao.org/input/download/standards/337/CXS_211e_2015.pdf', k: 'sádlo, lůj' },
    { id: 'C33', t: 'Codex Alimentarius CXS 33-1981, olivové oleje', d: 'znění 2015', u: 'https://www.fao.org/input/download/standards/88/CXS_033e_2015.pdf', k: 'olivové oleje' },
    { id: 'J', t: 'JECFA, monografie Castor oil', d: 'čteno 30. 12. 2026', u: 'https://www.fao.org/fileadmin/user_upload/jecfa_additives/docs/Monograph1/Additive-120.pdf', k: 'ricinový olej 176–185' },
    { id: 'CK', t: 'Codex, výbor pro kakaové výrobky, ALINORM 76/10', d: '1976', u: 'https://www.fao.org/input/download/report/262/al76_10e.pdf', k: 'kakaové máslo 188–198' },
    { id: 'W', t: 'Wikipedia, Saponification value', d: 'verze 24. 8. 2026', u: 'https://en.wikipedia.org/wiki/Saponification_value', k: 'kakaové máslo 192–200' },
    { id: 'F', t: 'From Nature With Love, Saponification Chart', d: 'čteno 30. 12. 2026', u: 'https://www.fromnaturewithlove.com/resources/sapon.asp', k: 'druhý zdroj čísel zmýdelnění' },
    { id: 'S', t: 'SoapCalc, seznam olejů a vlastnosti mýdla', d: 'čteno 30. 12. 2026', u: 'https://soapcalc.net/oil-list', k: 'běžné hodnoty, mastné kyseliny, doporučené meze' },
    { id: 'M', t: 'soapformulator.com, tabulka olejů s citacemi', d: 'čteno 30. 12. 2026', u: 'https://soapformulator.com/oils', k: 'třetí kontrola, dýňový olej od 186' },
    { id: 'D', t: 'Výzkumný ústav včelařský Dol, Vosk nad zlato', d: '9. 4. 2018', u: 'https://www.beedol.cz/wp-content/uploads/2019/05/Vosk-nad-zlato-2018_04_09.pdf', k: 'včelí vosk a stearin: číslo zmýdelnění, hustota' },
    { id: 'H', t: 'CHEMLIN, hustota roztoků NaOH; Steffen’s Chemistry Pages, hustota roztoků KOH', d: 'čteno 30. 12. 2026', u: 'https://www.chemlin.org/chemical-compound/Sodium%20Hydroxide.php', k: 'objem roztoku' },
    { id: 'I', t: 'IFRA Standards, 51st Amendment', d: '30. 6. 2023', u: 'https://d3t14p1xronwr0.cloudfront.net/docs/Standards-Documentation/ifra-standards-51st-amendment.pdf', k: 'meze vonných látek, kategorie 9 a 12' },
    { id: 'K', t: 'Státní zdravotní ústav, MUDr. D. Jírová: Kosmetické přípravky, nařízení (ES) č. 1223/2009', d: '2025', u: 'https://www.konferenceseminare.cz/kosmeticke-pripravky0/244434792/1_j%C3%ADrov%C3%A1.pdf', k: 'mýdlo na prodej' },
    { id: 'G', t: 'Nařízení (EU) 2023/988 o obecné bezpečnosti výrobků, články 9 a 52', d: '10. 5. 2023', u: 'https://eur-lex.europa.eu/legal-content/CS/TXT/?uri=CELEX:32023R0988', k: 'svíčky na prodej' },
    { id: 'A', t: 'Ekotox, označování vonných alergenů podle nařízení (EU) 2023/1545', d: 'čteno 30. 12. 2026', u: 'https://ekotox.cz/oznacovani-vonnych-alergenu-v-kosmetickych-produktech/', k: 'alergeny na etiketě (data a 0,01 % souhlasí s úředním zněním)' },
    { id: 'CS', t: 'CandleScience, Wick Guide a list vosku 464', d: 'čteno 30. 12. 2026', u: 'https://www.candlescience.com/learning/wick-guide/', k: 'knoty do nádob, teploty a vůně sójového vosku' },
    { id: 'CSB', t: 'CandleScience, How To Conduct a Basic Burn Test', d: 'čteno 30. 12. 2026', u: 'https://www.candlescience.com/learning/how-to-conduct-a-burn-test/', k: 'zkouška hoření: cykly po 4 hodinách, taveninová hladina, plamen, saze' },
    { id: 'CSL', t: 'CandleScience, Layered Pillar Candles with Soy Wax', d: 'čteno 30. 12. 2026', u: 'https://www.candlescience.com/learning/layered-pillar-candles-with-soy-wax/', k: 'vrstvené svíčky: další vrstva po 45–60 minutách do pevné, ale teplé' },
    { id: 'LS', t: 'Lone Star Candle Supply, Candle Wick Guide', d: 'čteno 30. 12. 2026', u: 'https://lonestarcandlesupply.com/candle-wick-info/', k: 'silnější a slabší knot podle příznaků, vždy o jednu velikost' },
    { id: 'EN', t: 'Eco Candle Project, přehled norem pro svíčky (EN 15493)', d: '2026', u: 'https://www.ecocandleproject.com/en-es/blogs/our-blog-posts/cen-standards-for-indoor-candles', k: 'plamen nejvýš 75 mm, druhý plamen nejvýš 10 s (text normy jsme nečetli)' },
    { id: 'EW', t: 'Edgewater Soaps, Curing soap and water discounting', d: '31. 3. 2010', u: 'http://edgewatersoaps.blogspot.com/2010/03/scientific-soap-making-part-ii-curing.html', k: 'vážení tří mýdel: ustálení po 3 týdnech (40 % louhu) až 4 týdnech (33 %)' },
    { id: 'CR', t: 'CraftyShop, knoty', d: 'čteno 30. 12. 2026', u: 'https://www.craftyshop.cz/c/kreativni-techniky/vyroba-svicek/knoty', k: 'plochý knot 3×12' },
    { id: 'VP', t: 'Včelařské produkty, knoty do včelího vosku', d: 'čteno 30. 12. 2026', u: 'https://www.vcelarskeprodukty.cz/knoty-do-svicek-ze-vceliho-vosku/', k: 'knoty do včelího vosku (údaje na stránce se zčásti liší)' },
    { id: 'MS', t: 'Mydlový svet, svíčkový parafín 60/62', d: 'čteno 30. 12. 2026', u: 'https://www.mydlovysvet.cz/cs/pozastaveny-predaj/1067-svickovy-vosk-parafin-6062-1kg.html', k: 'hustota, tání a bod vzplanutí parafínu' },
    { id: 'HZ', t: 'Hasiči Pardubického kraje, Advent, Vánoce i Silvestr bez požárů', d: 'čteno 30. 12. 2026', u: 'https://press.news/cs/article/247741-advent-vanoce-i-silvestr-bez-pozaru-hasici-radi-jak-predejit-nebezpecnym-situacim', k: 'svíčky doma' },
    { id: 'HB', t: 'Český rozhlas Brno, rozhovor s hasičem o hořícím oleji', d: '23. 12. 2026', u: 'https://brno.rozhlas.cz/hasici-varuji-pozar-oleje-na-panvi-nikdy-nehaste-vodou-9666438', k: 'hořící tuk nehasit vodou' },
    { id: 'N', t: 'National Candle Association, Candle Safety Tips', d: 'čteno 30. 12. 2026', u: 'https://candles.org/candle-safety-tips/', k: 'knot 6 mm, odstup 30 cm, zbytek vosku' },
  ];

  const API = { TUKY, LATKY, VOSKY, KNOTY, ZDROJE };
  if (typeof module !== 'undefined') module.exports = API; else window.MydlaData = API;
})();
