/* nocni_vlak/pribeh.js – scénář jízdy (VLAK_PRIBEH). Řádky: 'N …' vypravěč, 'P …' cestující; { v: [[otázka, řádky…], …] } volba;
   { akce } prvek, na kterém se zastaví (cil, zapsano, ladicka, zhasnout, hvezda, dopis, tikani, kocka); { dar } věc do kapsy; { svetlo } lampička 0/1.
   Skutečné poznatky v řeči cestujících mají prameny v PRAMENY. */
(function () {
'use strict';
const OSOBY = {
  pruvodci: { jm: 'Průvodčí', i: '🎫' }, ladicka: { jm: 'Ladička klavírů', i: '🎹' }, holubar: { jm: 'Holubář', i: '🕊️' }, hvezdarka: { jm: 'Hvězdářka', i: '🔭' }, postacka: { jm: 'Pošťačka', i: '✉️' }, pekar: { jm: 'Pekař', i: '🥖' }, strazkyne: { jm: 'Strážkyně majáku', i: '🗼' }, hodinar: { jm: 'Hodinář', i: '🕰️' }, kartografka: { jm: 'Kartografka', i: '🗺️' }, vcelarka: { jm: 'Včelařka', i: '🍯' }, kocka: { jm: 'Kočka', i: '🐈' },
};
const VECI = {   // n = buňka archů: 0–7 veci.webp, 8–15 veci2.webp
  klestky: { n: 0, jm: 'Kleštičky na jízdenky', t: 'Dělají dírku ve tvaru měsíce.' }, vidlice: { n: 1, jm: 'Ladička', t: 'Když se zdá všechno falešné, je podle čeho začít.' }, pero: { n: 2, jm: 'Holubí pero', t: 'Od Amálky. Umí jen zpátky, ale to umí dokonale.' }, mapa: { n: 3, jm: 'Mapa hvězd', t: 'Světlo z ní letí roky, než vás najde.' }, obalka: { n: 4, jm: 'Zapečetěná obálka', t: 'Pošta z vagonu, který ve dne nejezdí.' }, rohlik: { n: 5, jm: 'Teplý rohlík', t: 'První je zadarmo. Pro druhý si musíte přijít.' }, hranol: { n: 6, jm: 'Hranol z majáku', t: 'Sám nesvítí. Jen posílá světlo správným směrem.' }, kovar: { n: 7, jm: 'Někdo s lucernou', t: 'Stál na nástupišti v Zimním Sedle a mával. Jmenoval se Kovář.' },
  rolnicka: { n: 8, jm: 'Rolnička', t: 'Zůstala v důlku na dece. Zvoní, jen když se nikam nespěchá.' }, hodinky: { n: 9, jm: 'Kapesní hodinky', t: 'Nejdou přesně. Zato nikam nespěchají.' }, mapka: { n: 10, jm: 'Mapa s bílým místem', t: 'Uprostřed zůstalo volno. Je pro vás.' }, med: { n: 11, jm: 'Sklenička medu', t: 'Říká se, že v jedné lžičce je celoživotní práce dvanácti včel.' },
};
/** Scény jízdy; stálé mají čas, ostatní (vyber: 1) si berou místo v noci podle toho, kolik jich zrovna jede (VLAK.plan). cas = [od, do] v minutách po půlnoci (večer záporně), krajina, pocasi, zastavka, dirka = tvar na lístku, veta = co zůstane na jízdence. */
const SCENY = [
  { id: 'pruvodci', cas: [-106, -58], krajina: 'venkov', pocasi: 'jasno', dirka: 'mesic', veta: 'Nemusíte se s nimi bavit. Ale většinou to stojí za to.', radky: [
    'N Vlak se rozjel tak tiše, že se nejdřív pohnulo nádraží.',
    'P Dobrý večer. Jízdenku, prosím.',
    'P Nemáte? To nevadí. Tímhle vlakem se dá jet i bez ní, jen ji pak spolu musíme vypsat.',
    { akce: 'cil' }, { akce: 'zapsano' },
    'N Cvakly kleštičky. V lístku zůstala dírka ve tvaru měsíce.',
    { v: [['Proč zrovna měsíc?', 'P Aby se poznalo, že jsem to byl já. Byly dráhy, kde měl každý průvodčí jiný tvar. Když se pak cestující přel, stačilo podívat se na dírku.', 'P Jeden kolega měl ducha. Ten se nikdy s nikým nepřel.'], ['Proč to pod námi tak klape?', 'P Spáry mezi kolejnicemi. Pětadvacet metrů oceli se na slunci natáhne asi o centimetr a musí mít kam.', 'P Jinde už kolejnice svařují a neklape skoro nic. Tady jsme to nechali. Lidi by neusnuli.']] },
    'P V noci přistupují různí lidé. Nemusíte se s nimi bavit.',
    'P Ale většinou to stojí za to.',
  ], cestou: ['Ve vsi za tratí se někdo ještě nevyspal. Svítí tam jediné okno.', 'Dráty za oknem se zvedají a klesají, jako když někdo pomalu dýchá.'] },

  { id: 'ladicka', vyber: 1, krajina: 'lesy', pocasi: 'mlha', zastavka: 'Podlesí', nadr: 3, dirka: 'vidlice', veta: 'Ticho se taky ladí. Trvá to nejdéle.', radky: [
    'N V Podlesí přistoupila žena s koženou brašnou. Posadila se, zavřela oči a chvíli poslouchala vagon.',
    'P Fis. Skoro. Promiňte, to dělám všude.',
    'P Ladím klavíry. Jedu do školy, kde na jeden hrají čtyřicet let a nikdo mu neřekl pravdu.',
    { v: [['A co mu řeknete?', 'P Že za to nemůže. Dřevo v něm bere vlhkost ze vzduchu a zase ji pouští. V zimě se topí, deska vyschne a celý klavír klesne.', 'P On se nerozladil. On dýchá.'], ['Dá se klavír naladit dokonale?', 'P Ne. A to je na tom hezké. Struna je tuhá, takže její vyšší tóny nesedí přesně. Kdybych ladila podle výpočtu, zněl by falešně.', 'P Tak nechávám basy o chloupek níž a výšky o chloupek výš. Je to chyba, ale musíte ji udělat přesně.']] },
    'P Chcete si zkusit, podle čeho se začíná?', { akce: 'ladicka' },
    'P To je á. Čtyři sta čtyřicet kmitů za vteřinu. Poslouchejte ho až do konce. Většina lidí přestane dřív, než přestane znít.',
    { v: [['A co děláte, když už nic neslyšíte?', 'P Počkám. Ticho se taky ladí. Trvá to nejdéle.'], ['Hrajete taky?', 'P Špatně. Ale na dobře naladěný klavír, takže se to ztratí.', 'P Ticho mezi tím mi jde lépe. Taky se ladí. Trvá to nejdéle.']] },
    'N Vlak přibrzdil. Vstala a položila ladičku na stolek.',
    'P Nechte si ji. Kdyby se vám někdy zdálo všechno falešné, klepněte. Ať je podle čeho začít.', { dar: 'vidlice' },
  ], cestou: ['Mlha leží v údolí tak nízko, že z ní koukají jen špičky smrků.', 'Rybník. Na okamžik jsou měsíce dva.'] },

  { id: 'holubar', vyber: 1, krajina: 'mesto', pocasi: 'dest', zastavka: 'Starý Brod', dirka: 'pero', veta: 'Kdo chtěl dostat zprávu, musel dát svého holuba někomu, kdo odjížděl.', radky: [
    'N Ve Starém Brodě pršelo. Muž, který přistoupil, měl kabát přehozený přes košík, ne přes sebe.',
    'P To je Amálka. Vezu ji sto dvacet kilometrů, abych ji tam pustil. Ona poletí domů a já za ní pojedu vlakem. Vždycky vyhraje.',
    { v: [['Jak trefí domů?', 'P Slunce, magnetické pole, pachy, od každého něco. Úplně to neví nikdo. Ale jak to kolem domova jednou zná, letí podle silnice.', 'P V Oxfordu dali holubům na záda přístroje a zjistili, že si drží dálnici a odbočí s ní i na kruhovém objezdu. Člověk čeká zázrak, a ona si prostě pamatuje, kde se zahýbá.'], ['Nebojíte se, že se nevrátí?', 'P Pokaždé.', 'N Díval se chvíli do deště.', 'P Jenže holub, kterého nepustíte, není poštovní. To je jenom holub v košíku.']] },
    'P Víte, co si lidi pletou? Že nosí zprávy tam. Nenosí. Umí jen zpátky.',
    'P Kdo chtěl dostat zprávu, musel dát svého holuba někomu, kdo odjížděl. Celá ta pošta začínala tím, že jste někomu svěřili něco svého.',
    { v: [['Dal jste někdy holuba někomu vy?', 'P Dceři, když se stěhovala. Dva. Dlouho nic. A pak jsem jednou ráno vylezl na střechu a seděl tam ten šedivý. Na noze neměl nic. Jen přiletěl.', 'P To byla nejdelší zpráva, jakou jsem od ní kdy dostal.'], ['Můžu si ji pohladit?', 'P Po krku. Koukejte, proti lampě je zelená, a když ji natočíte, fialová. To není barva. To dělá tenká vrstvička v peří, stejně jako benzín na louži.', 'N Amálka zavřela oči. Byla teplá a skoro nic nevážila.']] },
    'N Než vystoupil, vytáhl z košíku jedno pírko.',
    'P Tohle už nepotřebuje. Narostlo jí nové.', { dar: 'pero' },
  ], cestou: ['Kapky na skle se spojují a pak najednou vyrazí dolů, jako by si vzpomněly.', 'Město spí. Jen lampy na nábřeží drží službu.'] },

  { id: 'hvezdarka', vyber: 1, krajina: 'skaly', pocasi: 'jasno', zastavka: 'Pod Skalami', dirka: 'hvezda', veta: 'Ten kousek světla letěl celé roky a trefil se do vás.', radky: [
    'P Dobrý večer. Nevadilo by vám, kdybych zhasla?', { akce: 'zhasnout' }, { svetlo: 0 },
    'N Nejdřív nebylo vidět nic. Pak jedna hvězda. A pak už se nedaly spočítat.',
    'P Jedu do hor, tady dole je moc světla. Že se u hvězd díváte do minulosti, to vám řekne každý. Zkusíme to jinak.',
    { akce: 'hvezda' },
    { v: [['Necítíte se pod tím malá?', 'P Naopak. Ta hvězda svítí na všechny strany a skoro nic z toho nikam nedoletí.', 'P A tenhle kousek světla letěl celé roky a trefil se do vás. To je docela pozornost.'], ['Hledáte tam něco?', 'P Hvězdy, které na chvilku o maličko pohasnou. To před nimi přešla planeta.', 'P Celé noci koukám na světlo a čekám, až ho kousek zmizí. Doma tomu říkají trpělivost. Já tomu říkám jízdní řád.']] },
    'N Chvíli jste se dívali oba. Pak rozsvítila, aby našla rukavice.', { svetlo: 1 },
    'P Mapu vám nechám. Já ji mám v hlavě, a kdyby ne, je pořád nahoře.', { dar: 'mapa' },
  ], cestou: ['Skály vypadají v noci jako lidé, kteří čekají na jiný vlak.', 'U převozu svítí lucerna. Někdo v ní nechal světlo pro toho, kdo přijde pozdě.'] },

  { id: 'hodinar', vyber: 1, krajina: 'podzim', pocasi: 'jasno', zastavka: 'Javoří', dirka: 'hodinky', veta: 'Kdo visí na stejném trámu, ten se časem sladí.', radky: [
    'N V Javoří přistoupil drobný muž s dvojími hodinami na klíně. Oboje šly, ale každé jinak.',
    'P Promiňte to tikání. Za půl hodiny se srovnají.',
    { v: [['Jak to myslíte, srovnají?', 'P Když visí na stejném trámu, začnou kývat společně. Všiml si toho Huygens roku 1665. Stonal a neměl co dělat než koukat na zeď.', 'P Napsal o tom otci. Stačila jim asi půlhodina a šly spolu, jen každé kyvadlo na opačnou stranu.'], ['Které jdou správně?', 'P Žádné. Správný čas má rádio. Hodiny mají jen svůj.', 'P Ale na společném trámu se po chvíli srovnají. Přišel na to Huygens roku 1665, když musel ležet a koukal na zeď.']] },
    'P Dlouho nevěděl proč. Nejdřív podezříval vzduch. Pak zjistil, že je to tím trámem. Nepatrně se hýbe a ony si přes něj povídají.',
    'N Postavil oboje hodiny vedle sebe na stolek.', { akce: 'tikani' },
    { v: [['Platí to i pro lidi?', 'P Vždycky říkám, že ano, a žena se mi směje. Chodíme stejně rychle, i když jde každý po jiné straně ulice.', 'P Kdo visí na stejném trámu, ten se časem sladí. Nemusí o tom ani vědět.'], ['Co opravujete nejradši?', 'P Hodiny po dědečkovi, které nejdou a nikdo je nechce vyhodit. Většinou jsou jen zaprášené.', 'P Pak je pověsím k ostatním. Kdo visí na stejném trámu, ten se časem sladí.']] },
    'P Tyhle kapesní vám nechám. Nejdou přesně. Zato nikam nespěchají.', { dar: 'hodinky' },
  ], cestou: ['Na zahradách svítí jablka, jako by je tam někdo zapomněl zhasnout.', 'Listí u trati se zvedne, když jedeme kolem, a zase si lehne.'] },

  { id: 'kartografka', vyber: 1, krajina: 'sever', pocasi: 'zare', zastavka: 'Konec Mapy', nadr: 3, dirka: 'kompas', veta: 'Mapa je slib, že tam něco bude.', radky: [
    'N Na stanici Konec Mapy přistoupila žena s mapou větší než stolek. Rozložila ji všude, kam dosáhla.',
    'P Nevadí vám kousek pobřeží na koleni? Děkuju.',
    { v: [['Co na té mapě opravujete?', 'P Jednu vesnici, která tam být nemá. Někdo ji nakreslil schválně.', 'P Kreslíři si do map dávali vymyšlená místa jako past. Když se objevila u konkurence, věděli, že je opsala.'], ['Není už všechno zmapované?', 'P Místa ano. Jen ne každé z nich existuje.', 'P Kreslíři dávali do map vymyšlené vesnice jako past. Když se objevily u konkurence, bylo jasné, kdo opisoval.']] },
    'P Nejslavnější se jmenovala Agloe, ve státě New York. Dva kartografové ji složili ze svých iniciál a položili na křižovatku polních cest.',
    'P Po letech ji měl na mapě i jiný nakladatel. A hájil se, že tam opravdu stojí obchod, který se tak jmenuje. Majitel prý to jméno našel na mapě.',
    { v: [['To je krásné.', 'P To je. Jenže místní historici ten obchod v archivu nenašli. Jen pohlednici jedné chaty.', 'P Takže vymyšlené město možná zachránil vymyšlený obchod. Mapa je slib, že tam něco bude.'], ['A je to pravda?', 'P To se právě neví. Místní historici hledali a obchod nenašli, jen pohlednici jedné chaty.', 'P Mně to nevadí. Mapa je slib, že tam něco bude. Občas ho někdo musí dodržet.']] },
    'N Nad kopci se pohnulo zelené světlo. Chvíli nikdo nic neřekl.',
    'P Tohle do mapy nejde. Než to nakreslíte, je to jinde.',
    'P Vezměte si tuhle. Uprostřed je bílé místo. Nechala jsem ho tam pro vás.', { dar: 'mapka' },
  ], cestou: ['Obloha se vlní, jako když někdo věší prádlo ze světla.', 'Domky u vody jsou červené i ve tmě. Dá jim to práci.'] },

  { id: 'vcelarka', vyber: 1, krajina: 'pole', pocasi: 'jasno', zastavka: 'U Lípy', dirka: 'plastev', veta: 'Každá udělá svoje skoro nic a ráno je toho plný úl.', radky: [
    'N Zastávka U Lípy voněla i přes zavřené okno. Žena s šedým copem si na klín postavila bedničku a položila na ni dlaň.',
    'P Nebojte, je tam jen med. Včely jsem nechala doma spát.',
    { v: [['Včely spí?', 'P Spí. Popsal to pan Kaiser v roce 1983, když je v noci pozoroval. Klesnou jim tykadla a povolí svaly.', 'P Stačilo sednout si na celou noc k úlu a dívat se.'], ['Kolik medu udělá jedna včela?', 'P Za celý život? Říká se, že dvanáctinu čajové lžičky. Skoro nic.', 'P Žádná z nich nikdy neviděla plnou sklenici a žádné to nevadí.']] },
    'P Chodím k nim večer poslouchat. Celý úl hučí jako malý vlak.',
    { v: [['O čem hučí?', 'P Větrají. Nosí domů řídkou sladkou vodu a křídly z ní odhánějí vlhkost. Med je hlavně vítr a trpělivost.', 'P Každá udělá svoje skoro nic a ráno je toho plný úl.'], ['Nebodají vás?', 'P Jen když spěchám. Poznají to dřív než já.', 'P Tak se zastavím a dívám se. Každá udělá svoje skoro nic a ráno je toho plný úl.']] },
    'P Tady máte skleničku. Až nebudete moct usnout, dejte si lžičku. A nikam s ní nespěchejte.', { dar: 'med' },
  ], cestou: ['Nad polem se rozsvěcejí světlušky. Nemají jízdní řád a všechno stíhají.', 'Kupky sena stojí v řadě, jako by taky čekaly na vlak.'] },

  { id: 'kocka', vyber: 1, krajina: 'jezera', pocasi: 'dest', zastavka: 'Tiché Blato', nadr: 3, dirka: 'tlapka', veta: 'Stačí dýchat a ono to přede samo.', radky: [
    'N Na Tichém Blatu nikdo nepřistoupil. Teprve když se vlak rozjel, ležela na sedadle kočka.',
    'N Deka pod ní byla pečlivě složená. Nikdo neví, kdo ji tam dal.',
    { v: [['Kam jedeš?', 'N Otevřela jedno oko. Byla to poctivá odpověď.', 'N Pak ho zase zavřela, protože ta otázka nebyla důležitá.'], ['Máš jízdenku?', 'N Otevřela jedno oko. Na krku měla rolničku a na rolničce vyražený malý měsíc.', 'N Průvodčí už tu tedy byl.']] },
    { akce: 'kocka' },
    'N Kočičí předení má kolem pětadvaceti kmitů za vteřinu. Na tak malé zvíře je to nezvykle hluboko.',
    'N Dlouho se myslelo, že hrdlo musí pořád pobízet svaly. Pak vědci zjistili, že hlasivky to dokážou i samy, stačí, aby kolem nich proudil vzduch.',
    { v: [['Nechat ji spát.', 'N Kapky běžely po skle a kočka dýchala.', 'N Nic dalšího nebylo potřeba. Stačí dýchat a ono to přede samo.'], ['Zeptat se jí na radu.', 'N Natáhla jednu tlapku přes okraj sedadla. Víc k tomu neměla co dodat.', 'N Znamenalo to asi tohle: stačí dýchat a ono to přede samo.']] },
    'N Pak se vlak zakymácel a byla pryč. Zůstal po ní důlek v dece a rolnička.', { dar: 'rolnicka' },
  ], cestou: ['Déšť kreslí na jezero kolečka a hned je zase maže.', 'Na druhém břehu svítí okno. A pod ním ještě jedno, ve vodě.'] },

  { id: 'postacka', cas: [146, 198], krajina: 'hory', pocasi: 'snih', zastavka: 'Zimní Sedlo', nadr: 2, dirka: 'obalka', veta: 'Nečteme je. Jen je vozíme.', radky: [
    'N Zimní Sedlo, půl třetí. V tuhle hodinu se v hlavě rozsvěcejí věci, které měly spát.',
    'P Vidím, že nespíte. Já jsem z poštovního vozu, hned vedle. Vlaková pošta.',
    'P Ve dne vám řeknou, že už nejezdí. Třídit dopisy za jízdy se u nás přestalo v květnu 1999. Skoro sto padesát let se to dělalo: večer pytle, ráno všechno srovnané podle míst.',
    'P V noci jezdíme pořád.',
    { v: [['Co děláte s dopisy bez adresy?', 'P Ty mám nejradši. Lidi je napíšou v noci a ráno si je rozmyslí. Mám jich celý regál.', 'P Nečteme je. Jen je vozíme. Dopisu prospívá, když je na cestě.'], ['Není vám tam vzadu smutno?', 'P Mezi dopisy? Ani trochu. Každý je od někoho, kdo na někoho myslel.', 'P Nečteme je. Jen je vozíme. Ale vagon je díky nim teplejší.']] },
    'P Jestli chcete, jeden vám vezmu. Napište ho sobě. Nebo komukoli. Doručím ho tehdy, kdy řeknete.', { akce: 'dopis' },
    'P Tak. Musím dotřídit Olomouc.', { dar: 'obalka' },
  ], cestou: ['Sníh padá šikmo jen kvůli nám. Kdybychom zastavili, padal by rovně.', 'Koleje jsou bílé. Vypadá to, že tudy ještě nikdo nejel.'] },

  { id: 'pekar', cas: [234, 282], krajina: 'venkov', pocasi: 'mlha', zastavka: 'Dlouhá Mez', dirka: 'rohlik', veta: 'Nechte to přes noc. Ráno je to větší.', radky: [
    'P Dobré ráno!', 'N Byly čtyři a tma.',
    'P Pro vás je ještě noc, já vím. Pro mě už je ráno. Někde mezi námi vede hranice a jede tímhle vlakem.',
    'N Rozvázal uzlík a kupé zavonělo. Přiložil bochník k uchu a pak ho podal dál.',
    'P Slyšíte? Praská. Venku je chladno, kůrka se stahuje a puká. Pekaři říkají, že chleba zpívá.',
    { v: [['Proč se teplý chleba nemá krájet?', 'P Protože ještě není hotový. Uvnitř je jako kaše a ztuhne teprve tím, jak chladne.', 'P Vytáhnout z pece není konec. To vám ale nikdo, kdo má hlad, neuvěří.'], ['Nechtěl byste někdy v noci spát?', 'P Zkoušel jsem to. Dva týdny na denní.', 'P Chybělo mi, jak jdu městem, nikde nikdo, a já vím, že za dvě hodiny bude za každým oknem někdo snídat. A já u toho byl první.']] },
    { v: [['Mám pocit, že nic nestíhám.', 'P Těsto taky nic nestíhá. Nechte ho přes noc a ráno je větší. Nikdo s ním nic nedělal. Jen dostalo pokoj.', 'P S lidmi to bývá podobné, jen se to o nich míň ví.'], ['Ten je opravdu dobrý.', 'P To dělá čas. Mouku má každý stejnou.', 'P Nechte těsto přes noc a ráno je větší. Celé tajemství. Nikomu ho neříkejte, nikdo mu nevěří.']] },
    'P Tady je rohlík na cestu. První je zadarmo. Pro druhý si musíte přijít.', { dar: 'rohlik' },
  ], cestou: ['V jednom okně se rozsvítilo. Pak ve druhém.', 'Na východě je tma o odstín tenčí. Možná.'] },

  { id: 'strazkyne', cas: [296, 342], krajina: 'more', pocasi: 'jasno', zastavka: 'Na Písku', nadr: 4, dirka: 'majak', veta: 'I ta tma něco znamená.', radky: [
    'N Žena ve žlutém plášti otevřela okénko na prst a nadechla se.',
    'P Cítíte? Sůl. Ještě ho nevidíte, ale už tam je.',
    'P Čtyřicet let jsem hlídala světlo. Lidi si myslí, že maják ukazuje cestu. Neukazuje. Jenom říká, kde je. Zbytek si musíte spočítat sami.',
    { v: [['Jak se pozná, který maják to je?', 'P Podle rytmu. Každý v okolí bliká jinak a v knize je to napsané. Náš měl dva krátké záblesky a dlouhou tmu.', 'P Takže i ta tma něco znamená. Bez ní by to nebyl náš maják.'], ['Nebyla jste tam sama?', 'P Čočka vážila skoro tři tuny a plavala ve rtuti. Dala se roztočit jedním prstem. Když máte na starosti něco takového, nejste sami.', 'P A pak ta tma mezi záblesky. Na tu si zvyknete. I ta něco znamená, bez ní by to nebyl náš maják.']] },
    'N Obloha za oknem přestala být černá. Nikdo by neuměl říct, ve které chvíli.',
    { v: [['Proč se tam vracíte?', 'P Světlo už rozsvěcí počítač. Ale ráno ho někdo má zhasnout a říct mu dobrou noc. To počítač neumí.'], ['Co mám dělat, až vystoupím?', 'P Nejdřív nic. Rozhlédnout se. Pak spočítat, kde jste. A teprve potom kam.', 'P Většina lidí to dělá obráceně, a proto pořád spěchají.']] },
    'P Tohle je kousek staré čočky. Sám nesvítí. Ale když ho natočíte, pošle světlo tam, kam chcete.', { dar: 'hranol' },
  ], cestou: ['Mezi dunami prosvítá voda. Ještě nemá barvu, jen klid.'] },
];
/** Titulky podle kraje, přidávají se k těm ze scény. */
const KRAJEM = {
  venkov: ['Mlýn na kopci stojí. Vítr dnes v noci dostal volno.', 'Polní cesta se kousek veze s námi a pak si to rozmyslí.', 'Zvonička odbíjí, ale přes sklo je vidět jen to, že by mohla.', 'Někde štěkl pes. Jednou, pro pořádek.'],
  lesy: ['Laně zvedly hlavy, podívaly se na vlak a pokračovaly v tom, co měly rozdělané.', 'Mezi stromy svítí lucerna. Někdo se vrací, nebo vyhlíží.', 'Les je tak hustý, že si v něm noc nechává zásoby.'],
  mesto: ['Parník u břehu spí i se světýlky.', 'V jednom okně někdo čte. Otočil stránku zrovna, když jsme jeli kolem.', 'Lampy se v řece natahují, jako by si chtěly sáhnout na dno.'],
  hory: ['Srny u krmelce si nás nevšimly. Nebo to jen neřekly.', 'Hvězdárna na kopci má otevřenou kopuli. Někdo je tam vzhůru taky.', 'Sníh svítí sám od sebe, jen potichu.'],
  skaly: ['Vodopád je vidět dřív, než by ho bylo slyšet.', 'Lávka nad roklí se houpe. Někdo po ní nedávno přešel, nebo vítr.', 'Řeka tu do kamene kreslila tak dlouho, až z toho byla krajina.'],
  jezera: ['Na ostrově svítí kaple. Dá se tam jen po vodě nebo v myšlenkách.', 'Loďky jsou uvázané na jednu smyčku. Stačila by jim i žádná.'],
  sever: ['Sobi stojí v trávě a dýchají. Obláčky jim stoupají od nosů.', 'Hory jsou tu blíž k obloze než k zemi.'],
  pole: ['Obilí se vlní, i když vítr není vidět.', 'Na konci pole někdo nechal rozsvíceno. Asi pro nás.'],
  podzim: ['Žebřík stojí opřený o strom. Ráno se bude pokračovat.', 'Ve sklípku svítí lucerna a kolem je cítit víno, nebo by aspoň mělo být.'],
  more: ['Vlny přicházejí po jedné. Mají na to celou noc.', 'Loď na obzoru stojí tak klidně, že možná spí i kapitán.'],
};
const KONEC = ['N Vlak zpomaloval tak dlouho, až to vypadalo, že se jen moře zastavilo.', 'P Konečná. Prosíme cestující, aby nikam nespěchali.', { akce: 'listek' }, 'P Tyhle kleštičky si vezměte. Já mám druhé. Kdyby vám někdo tvrdil, že jste tu nebyli, stačí cvaknout.', { dar: 'klestky' }];
const PRAMENY = [['Tvary průvodčích kleští', 'https://www.si.edu/object/nmah_1061199', 'Smithsonian'], ['Kleště s duchem', 'https://www.theepochtimes.com/why-is-metro-north-still-using-hole-punchers-to-check-tickets_1300866.html', 'Epoch Times'], ['Železnice ve výuce fyziky', 'https://dspace.cuni.cz/bitstream/handle/20.500.11956/183871/130369937.pdf?sequence=1&isAllowed=y', 'Univerzita Karlova'], ['Roztažené ladění', 'https://en.wikipedia.org/wiki/Piano_acoustics', 'Wikipedie'], ['Holubi podle silnic', 'https://www.aljazeera.com/news/2004/2/7/secret-of-homing-pigeons-revealed', 'Al Jazeera'], ['Vzdálenosti hvězd', 'https://en.wikipedia.org/wiki/List_of_brightest_stars', 'Wikipedie'], ['Konec vlakové pošty', 'https://ct24.ceskatelevize.cz/clanek/ekonomika/vlakova-posta-tridici-zasilky-pri-jizde-skoncila-pred-dvaceti-lety-prednost-dostala-velka-centra-64518', 'ČT24'], ['Proč nechat chleba vychladnout', 'https://www.americastestkitchen.com/articles/8064-why-you-should-cool-baked-goods', "America's Test Kitchen"], ['Otáčení majákových čoček', 'https://uslhs.org/node/1614', 'U.S. Lighthouse Society'], ['Huygensovy hodiny', 'https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5627120/', 'Royal Society Open Science'], ['Vymyšlené městečko Agloe', 'https://colchesterhsny.org/our-town/agloe/', 'Colchester Historical Society'], ['Spánek včel', 'https://apiaryproject.com/blog/honey-bee-sleep-circadian-rhythms-night-behavior', 'Apiary Project'], ['Jak kočky předou', 'https://www.cell.com/current-biology/fulltext/S0960-9822(23)01230-7', 'Current Biology']];
const API = { OSOBY, VECI, SCENY, KRAJEM, KONEC, PRAMENY }; if (typeof module !== 'undefined' && module.exports) module.exports = API; else window.VLAK_PRIBEH = API;
})();
