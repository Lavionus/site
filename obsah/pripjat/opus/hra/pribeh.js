// Poslední zvonění – obsah hry: úkoly, nápovědy, dokumenty a vzpomínky. Texty měň tady, pravidla jsou v jadro.js.
// Postavy i události ve škole jsou smyšlené; skutečná je evakuace Pripjati 27. dubna 1986.

export const PISNICKA=[3,5,5,3,5,5,6,5];          // klávesy 1–8 (c d e f g a h c)
export const KOD=[2,3,1,5];                       // skokani, celé ryby, slunce, minuty do dvanácti na zastavených hodinách

// Úkol je hotový, jakmile platí jeho fakt. Pořadí určuje, co se ukazuje jako aktuální.
export const UKOLY=[
  {fakt:'sesit',    text:'Najdi Mykolovo místo ve třídě 101',rady:['Z haly vyjdi do chodby a dej se doprava. Dveře třídy jsou po levé straně.','Olena psala o poslední lavici u okna.','Je to lavice nejdál od tabule v řadě u oken. Leží na ní zelený sešit.']},
  {fakt:'klic',     text:'Zahraj na klavír písničku ze sešitu',rady:['Klavír stojí na konci chodby.','Čísla v sešitě jsou klávesy zleva doprava.','Zahraj 3 5 5 3 5 5 6 5.']},
  {fakt:'mriz',     text:'Odemkni mříž do třídy 102',rady:['Klíč vypadl z klavíru.','Mříž je v chodbě kousek od klavíru.','Postav se před mříž a použij klíč.']},
  {fakt:'kolo',     text:'Otevři bednu civilní obrany',rady:['Bedna je ve třídě 102, v rohu u tabule a oken. Vyhni se hromadě masek.','Kód je ukrytý v plavecké hale. Přečti si znovu druhou stránku sešitu.','Skokani jsou dva, celé ryby tři, slunce jedno a hodinám chybí do dvanácti pět minut.']},
  {fakt:'vypusteno',text:'Vypusť zbytek vody z bazénu',rady:['Kolo z bedny patří na ventil.','Ventil je v plavecké hale u stěny s mozaikou, blízko oken.','Nasaď kolo a drž akci, dokud se ventil neotevře.']},
  {fakt:'klicek',   text:'Najdi klíček na dně bazénu',rady:['Do bazénu vedou schody na mělkém konci.','Klíček ležel pod vodou v hluboké části.','Hledej modrou stužku u výpusti před skokanskou věží.']},
  {fakt:'srdce',    text:'Otevři krabičku, kterou Mykola schoval',rady:['Mykola ji dal na nejvyšší místo, kam se odvážil.','Vylez na skokanskou věž.','Krabička leží na věži vlevo u zábradlí.']},
  {fakt:'konec',    text:'Vrať zvonu srdce a zazvoň',rady:['Školní zvon visí v chodbě.','Hledej na stěně u vchodu do haly.','Nasaď srdce a třikrát zatáhni za provázek.']},
];

export const VECI={
  sesit:{nazev:'Mykolův sešit',ikona:0,dokument:'sesit'}, klic:{nazev:'Klíč od mříže',ikona:1}, klicek:{nazev:'Klíček na modré stužce',ikona:2},
  kolo:{nazev:'Kolo ventilu',ikona:3}, srdce:{nazev:'Srdce zvonu',ikona:4}, dopis:{nazev:'Olenin dopis',ikona:7,dokument:'dopis'}, vzkaz:{nazev:'Lístek z krabičky',ikona:6,dokument:'vzkaz'},
};

export const DOKUMENTY={
  dopis:{nadpis:'Olenin dopis',styl:'dopis',strany:[
    ['Dobrý den,','jmenuji se Olena a do téhle školy jsem chodila se svým bratrem Mykolou. V neděli 27. dubna 1986 nám rozhlas oznámil, ať si vezmeme doklady a jídlo na tři dny.','Mykola celou cestu autobusem plakal. Prý nechal ve škole něco, co musí ve středu vrátit, jinak bude zle. Nikdy mi neřekl co.'],
    ['Letos v zimě zemřel. V jeho věcech jsem našla lístek: „Začni u mého místa. Třída 101, poslední lavice u okna.“','Já už tam nedojdu. Prosím, najděte, co tam nechal, a udělejte s tím to, co by udělal on.','Zdržte se jen do tmy a poslouchejte dozimetr. Děkuji. Olena']]},
  sesit:{nadpis:'Mykolův sešit',styl:'sesit',strany:[
    ['Písnička od Oleny. Klávesy počítám zleva:','3 5 5 3 5 5 6 5','Když ji zahraju celou bez chyby, klavír mi vydá, co jsem do něj schoval. Klíč od skladu masek! Pan školník ho hledá už týden.'],
    ['Kód na bednu ve skladu, ať ho nezapomenu. Všechno je v bazénu na zdi:','Kolik je skokanů. Kolik je celých ryb. Kolik je sluncí. A nakonec kolik minut chybí hodinám do dvanácti.','Hodiny zase stojí, takže to platí pořád.'],
    ['Sobota 26. dubna. Vzal jsem to. Nikdo nic neviděl.','Je to v krabičce na nejvyšším místě, kam jsem se kdy odvážil. Klíček mi ale spadl do vody u výpusti a do hloubky se bojím.','Ve středu vypustí bazén kvůli čištění. Vezmu si klíček a všechno vrátím.']]},
  vzkaz:{nadpis:'Lístek z krabičky',styl:'sesit',obraz:'sourozenci.webp',popis:'Olena a Mykola, podzim 1985',strany:[
    ['Vzal jsem srdce ze školního zvonu.','V sobotu byl venku takový hezký den a já chtěl, aby hodina nikdy neskončila. Bez srdce zvon nezazvoní a my můžeme zůstat všichni spolu.','Ve středu ho vrátím. Slibuju. Mykola']]},
};

// Vzpomínky jsou nepovinné. Každá je na jiném místě školy.
export const VZPOMINKY={
  bryle:{nazev:'Zapomenuté brýle',ikona:8,text:['Plavecké brýle na lavici u oken. Někdo si je odložil na chvilku, než se osuší.','V hale bývalo při tréninku takové šplouchání, že trenér musel na děti pískat.'],zvuk:'voda'},
  kresba:{nazev:'Ruské kolo',text:['Dětská kresba na nástěnce: ruské kolo ve třech barvách.','V parku ho dostavěli těsně před 1. májem 1986, kdy se mělo slavnostně otevřít. Slavnost už nebyla.'],zvuk:'skrinka'},
  trida:{nazev:'Třídní fotografie',ikona:7,obraz:'trida.webp',text:['Fotka ležela na katedře. Třída 3. B, jaro 1985.','Kluk uprostřed první řady se tváří, jako by právě něco vymýšlel. To bude Mykola.'],zvuk:'skrinka'},
  diplom:{nazev:'Diplom za plavání',obraz:'diplom.webp',text:['Školní závod na padesát metrů. Jméno vybledlo, zůstalo jen první písmeno: O.','Olena se v dopise o plavání nezmínila ani slovem.'],zvuk:'voda'},
  rozhlas:{nazev:'Rozhlas po drátě',ikona:10,text:['Takový přijímač visel skoro v každé místnosti. V neděli 27. dubna po obědě z něj zaznělo oznámení o evakuaci.','Lidé si měli vzít doklady, to nejnutnější a jídlo na první dny. Město se vyprázdnilo během několika hodin. Zpátky už se nikdo nenastěhoval.'],zvuk:'rozhlas'},
  hodiny:{nazev:'Zastavené hodiny',text:['Pět minut do dvanácti. Podle Mykolova sešitu se hodiny zastavovaly i dřív.','Od té doby je v hale pořád těsně před polednem.'],zvuk:'tikot'},
  lodka:{nazev:'Papírová loďka',ikona:9,text:['Loďka složená ze stránky sešitu. Čtyřicet let by na vodě nevydržela, takže ji sem musel poslat někdo nedávno.','Nejsi tu první, kdo si přišel zavzpomínat.'],zvuk:'voda'},
  masky:{nazev:'Dětské masky',text:['Stovky malých plynových masek z cvičení civilní obrany. Při havárii je nikdo nepoužil.','Na podlahu je vysypali až lidé, kteří z filtrů brali kov.'],zvuk:'vitr'},
};

export const ZAVER=['Zvon se ozval poprvé po čtyřiceti letech. Nejdřív chraplavě, potom čistě, a hlas se nesl chodbou až k vodě.','Olena si záznam pustila doma v kuchyni. Dlouho mlčela a pak řekla: „Tak vidíš, Mykolo. Už můžeme všichni domů.“'];

// ================= 2. kapitola: Šest snímků =================
// Město je skutečné (OpenStreetMap), Mykola, Olena i film jsou smyšlení. Údaje ve vzpomínkách jsou skutečné.
export const UKOLY2=[
  {fakt:'ven',   text:'Vyjdi ze školy do města',rady:['Dveře ven jsou na konci chodby.','Stojíš v chodbě. Klavír je po cestě ke dveřím.','Jdi chodbou rovně kolem klavíru a projdi otevřenými dveřmi.']},
  {fakt:'snimky',text:'Vyfoť šest míst z Mykolova filmu',rady:['Vpravo nahoře máš vybraný snímek. Porovnej ho s tím, co vidíš.','Klávesou Q si snímek přiložíš před oči. Klávesou R vybereš další.','V deníku u každého snímku je vlastní nápověda. Třetí ho označí v mapě.']},
  {fakt:'vchod', text:'Otevři zámek na domě se znakem',rady:['Domy se státním znakem na střeše jsou dva. U toho v parku už jsi fotil.','Dům stojí u hlavní třídy, kousek na jihozápad od obchodního domu. Zámek je na vchodu.','Seřaď Mykolova čísla podle hodin: 4 9 1 7 3 6.']},
  {fakt:'konec', text:'Vyfoť ze střechy sedmý snímek',rady:['Mykola chtěl vidět na elektrárnu.','Elektrárna leží na jihovýchod od města.','Hledej na obzoru velký světlý oblouk a namiř na něj.']},
];
// Šest míst: stanoviště [x, z, natočení, sklon], čas a číslo z Mykolova notýsku. Pořadí je schválně jiné než podle hodin.
export const SNIMKY={
  energetik:{nazev:'Palác kultury',cas:'16:05',cislo:3,k:[356,330,.18,.16],misto:'energetik',text:'Do Energetiku jsme chodili na tancovačky a já tam měla kroužek zpěvu. Mykola čekával venku na schodech a předstíral, že mě nezná.',rady:['Nápis na střeše je na paláci kultury Energetik. Stojí na hlavním náměstí.','Mykola stál na náměstí před palácem, zády k obchodnímu domu.','Místo je označené v mapě.']},
  bazen:{nazev:'Bazén Lazurnyj',cas:'13:10',cislo:4,k:[-22,-14,1.15,.12],misto:'lazurnyj',text:'Lazurnyj je hned vedle školy. Po havárii se v něm ještě přes deset let koupali lidé, kteří pracovali v zóně.',rady:['Tahle budova je blíž, než by se zdálo.','Bazén Lazurnyj stojí hned vedle školy.','Místo je označené v mapě.']},
  pristav:{nazev:'Přístav',cas:'17:15',cislo:6,k:[905,420,3.6,.04],misto:'pristav',text:'Odtud jezdila Raketa, rychlá loď na křídlech, až do Kyjeva. Mykola uměl její jízdní řád nazpaměť.',rady:['Na snímku je voda. Ta je na východním okraji města.','Hledej kavárnu u zátoky, na konci ulice od kina.','Místo je označené v mapě.']},
  kolo:{nazev:'Ruské kolo',cas:'14:40',cislo:1,k:[432,132,.32,.16],misto:'kolo',text:'Mělo se otevřít na 1. máje. Mykola si spočítal, kolik lístků si koupí za úspory. Vyšlo mu jedenáct.',rady:['Žluté kabiny jsou vidět zdaleka.','Lunapark je hned za palácem kultury.','Místo je označené v mapě.']},
  znak:{nazev:'Dům se znakem',cas:'13:50',cislo:9,k:[184,227,1.05,.34],misto:'erb2',text:'Takové domy jsou dva. V tom druhém bydlel jeho kamarád Saša a kluci měli klíč od střechy. Teda spíš zámek na čísla.',rady:['Státní znak měly na střeše dva šestnáctipatrové domy.','Tenhle je ten blíž ke škole. Stojí u parku na západ od paláce kultury.','Místo je označené v mapě.']},
  hotel:{nazev:'Hotel Polissja',cas:'15:20',cislo:7,k:[418,322,-1.35,.2],misto:'polissja',text:'V hotelu bydleli hosté elektrárny. Mykola tvrdil, že tam jednou viděl kosmonauta. Nikdo mu nevěřil.',rady:['Nápis na střeše začíná slovem HOTEL.','Hotel Polissja stojí na hlavním náměstí, vedle paláce kultury.','Místo je označené v mapě.']},
};
export const FOTO={vzdalenost:2.6,uhel:.11,sklon:.13,zorne:50};       // jak přesně se musí stát a dívat
export const KOD2=Object.values(SNIMKY).sort((a,b)=>a.cas<b.cas?-1:1).map(q=>q.cislo);
export const VECI2={dopis2:{nazev:'Druhý dopis od Oleny',ikona:7,dokument:'dopis2'},radek:{nazev:'Poslední řádek z notýsku',ikona:6,dokument:'radek'}};
Object.assign(DOKUMENTY,{
  dopis2:{nadpis:'Druhý dopis od Oleny',styl:'dopis',strany:[
    ['Dobrý den,','po čtyřiceti letech jsem slyšela náš zvon. Ani nevím, jak vám poděkovat.','V Mykolových věcech jsem mezitím našla ještě kazetu s filmem. Nechala jsem ji vyvolat a vyšlo z ní šest snímků. Vyfotil je v sobotu 26. dubna 1986 odpoledne, hned po škole. Že v noci vybuchl reaktor, nám tehdy nikdo neřekl.'],
    ['Prosím, projděte město a vyfoťte ta místa znovu. Přesně odtamtud, kde stál on.','Mám i jeho notýsek. Ke každému snímku si zapsal hodinu a jedno číslo, nevím proč. Pošlu vám ten řádek pokaždé, když od vás přijde fotka.','Do vysokých budov nechoďte zbytečně a mechu se vyhněte, ten svítí nejvíc. Olena']]},
  radek:{nadpis:'Poslední řádek z notýsku',styl:'sesit',strany:[
    ['Druhý dům se znakem, ten u hlavní třídy. Zámek otevřou moje čísla, když jdou za sebou jako hodiny.','Sedmý snímek chci udělat až ze střechy. Prý je odtamtud vidět elektrárna.']]},
});
export const VZPOMINKY2={
  bazen:{nazev:'Hodiny na Lazurném',ikona:8,text:['Krytý bazén postavili v sedmdesátých letech. Po evakuaci ho nezavřeli.','Chodili sem pracovníci zóny a provoz skončil až koncem devadesátých let.'],zvuk:'voda'},
  budka:{nazev:'Telefonní budka',ikona:10,text:['V sobotu 26. dubna se odsud lidé nedovolali. Meziměstské linky úřady odpojily.','O havárii se město dozvídalo z drbů. Rozhlas promluvil až v neděli.'],zvuk:'rozhlas'},
  autodrom:{nazev:'Autíčka',ikona:null,text:['Autodrom patřil k lunaparku, který se měl slavnostně otevřít 1. května 1986.','V mechu na podlaze se drží spad. Dozimetr tu praská víc než na ulici.'],zvuk:'skrinka'},
  kino:{nazev:'Prázdný podstavec',ikona:null,text:['Před kinem Prométheus stála bronzová socha titána, který lidem přinesl oheň.','Po havárii ji převezli k elektrárně. Stojí tam dodnes.'],zvuk:'vitr'},
  sodovka:{nazev:'Automaty na sodovku',ikona:null,text:['Čistá sodovka stála kopejku, se sirupem tři. Sklenice byla jen jedna, řetízkem přivázaná, a pili z ní všichni.','Automaty zůstaly stát u kavárny nad zátokou.'],zvuk:'voda'},
  kufr:{nazev:'Kufr u zastávky',ikona:null,text:['V neděli 27. dubna ve 14 hodin začala evakuace. Pro lidi přijelo asi 1 200 autobusů.','Během několika hodin odjelo zhruba 49 tisíc obyvatel. Řekli jim, že jen na tři dny.'],zvuk:'rozhlas'},
  stadion:{nazev:'Tribuna Avangardu',ikona:null,text:['Nový stadion čekal na první zápas. Místní klub se jmenoval Stroitel, tedy Stavitel.','Dnes na hřišti roste les a tribuna kouká do stromů.'],zvuk:'vitr'},
  nemocnice:{nazev:'Vchod do nemocnice',ikona:null,text:['Sem v noci na 26. dubna přivezli první hasiče a pracovníky elektrárny.','Jejich oblečení zůstalo ve sklepě. Patří k nejvíc ozářeným věcem ve městě, dovnitř se nechodí.'],zvuk:'tikot'},
  skolka:{nazev:'Medvídek ze školky',ikona:null,text:['Pripjať byla mladé město. Průměrný věk obyvatel byl asi šestadvacet let.','Školek tu stálo kolem patnácti. Tahle se jmenovala Zlatý klíček.'],zvuk:'skrinka'},
  drapak:{nazev:'Drapák',ikona:null,text:['Tímhle drapákem se uklízely ozářené trosky u reaktoru. Pak ho odložili v lese za městem.','Je to nejspíš nejnebezpečnější věc, ke které se tu dá dojít. Nesahej na něj a běž dál.'],zvuk:'tikot'},
};
export const ZAVER2=['Sedmé políčko zůstalo na filmu prázdné. V sobotu večer musel Mykola domů a v neděli odpoledne přijely autobusy.','Olena si všech sedm snímků vytiskla a pověsila je v kuchyni vedle sebe. Pod poslední napsala: „Splněno. O čtyřicet let později.“'];
// Kde co ve městě je: [x, výška nad zemí, z]
export const MISTA2={vchod:null,bazen:[-24,1.7,-22],budka:[-107.9,1.4,-112],autodrom:[338,.8,135],kino:[766.8,.9,380.1],sodovka:null,kufr:[196,.35,328],stadion:[516,1.5,-172],nemocnice:[894.5,.8,620.5],skolka:[33,.6,308],drapak:[-522.8,1,405]};

// Kde co v budově je: [x, y, z]
export const MISTA_VECI={
  sesit:[18.3,.758,4.42], klavir:[9.28,.80,-11.0], mriz:[12.12,1.15,-6.0], bedna:[18.75,.28,-11.4], ventil:[-5.9,.98,-11.0], klicek:[-1.2,-2.84,-7.6], krabicka:[-.36,3.0,-8.95], zvon:[8.62,2.12,-2.4],
  v_bryle:[-6.93,.458,-1.9], v_kresba:[8.36,1.85,-8.36], v_trida:[15.2,.759,10.74], v_diplom:[8.32,1.55,6.6], v_rozhlas:[16.5,1.62,.19], v_hodiny:[0,5.6,11.85], v_lodka:[1.5,-2.5,-6.4], v_masky:[17.4,.5,-7.3],
  b1:[7.35,.458,-5.4], b2:[-6.75,0,-10.0], b3:[13.2,0,-10.9], b4:[9.0,0,9.9],
};

// ---------- 3. kapitola: Zpáteční cesta ----------
export const UKOLY3=[
  {fakt:'batoh',  text:'Najdi batoh v paneláku u školy',rady:['Dům stojí severozápadně od školy a na mapě je označený.','Batoh je v prvním patře, tedy o jedny schody výš. Vejít můžeš kterýmkoli vchodem.','Hledej v ložnici. Leží na zemi u zdi.']},
  {fakt:'dily',   text:'Sežeň tři díly do vysílačky',rady:['Všechna tři místa jsou označená na mapě. Pořadí je na tobě.','Elektronka je v ústředně na poště v přízemí, anténa v hotelu ve čtvrtém patře, akumulátor v nemocnici ve druhém patře.','Maroděrům se dá vyhnout. V dřepu tě hůř vidí i slyší, vleže skoro vůbec a kámen hozený stranou je odláká. Psa zastaví zavřené dveře.']},
  {fakt:'volani', text:'Zavolej vysílačkou z devátého patra nebo výš',rady:['Potřebuješ vysoký panelák. Níž signál přes domy neprojde.','Dům se znakem u parku má šestnáct pater a dá se do něj vejít.','Vyjdi po schodech aspoň do devátého patra a drž tlačítko akce.']},
  {fakt:'pristav',text:'Dojdi do přístavu',rady:['Přístav je na východním okraji města u zátoky.','Na mapě je označený kotvou.','Jdi po hlavní třídě a za parkem pořád na východ k vodě.']},
  {fakt:'konec',  text:'Vydrž, než připluje loď',rady:['Loď je na cestě. Drž se u vody.','Najdi si místo, kde máš krytá záda.','Až loď přirazí, přijď k ní a nastup.']}];
export const VECI3={vzkaz3:{nazev:'Tarasův vzkaz',ikona:6,dokument:'vzkaz3'},navod:{nazev:'Lístek z batohu',ikona:6,dokument:'navod'}};
Object.assign(DOKUMENTY,{
  vzkaz3:{nadpis:'Tarasův vzkaz',styl:'sesit',strany:[
    ['Musím s lodí pryč, v zátoce je hlídka. Vrátím se, jakmile se mi ozveš.','Ve městě jsou marodéři. Kradou kov a svědky nemají rádi. A pozor na psy.'],
    ['V paneláku u školy mám schovaný batoh. První patro, ložnice.','Je v něm nůž a vysílačka, jen jí pár věcí chybí. Které, to najdeš napsané uvnitř.','Taras']]},
  navod:{nadpis:'Lístek z batohu',styl:'sesit',strany:[
    ['Vysílačce chybí tři díly.','Elektronka: zkus ústřednu na poště.','Anténa: v hotelu Polissja, čtvrté patro.','Akumulátor: v nemocnici, druhé patro.'],
    ['Pak vylez aspoň do devátého patra a zavolej. Níž signál přes domy neprojde.','Přijedu pro tebe do přístavu.']]}});
export const DILY={elektronka:'Elektronka do vysílačky',antena:'Anténa do vysílačky',akumulator:'Akumulátor do vysílačky'};
// Kde leží věci z příběhu: dům, patro (0 = přízemí), druhy místností podle přednosti; kdo tam čeká
export const MISTA3=[
  {vec:'batoh',bi:238,n:1,typ:['loznice','obyvak'],kdo:[],misto:[15,-139]},
  {vec:'elektronka',bi:412,n:0,typ:['ustredna','kancelar'],kdo:['pes'],misto:[207,270]},
  {vec:'antena',bi:131,n:4,typ:['hotelovy'],kdo:['nuz','strelec'],misto:[476,307]},
  {vec:'akumulator',bi:324,n:2,typ:['pokoj','ordinace'],kdo:['nuz','nuz'],misto:[895,632]}];
export const VOLANI_PATRO=8;                                               // deváté podlaží počítané od nuly
export const PRISTAV=[905,420];
export const ZAVER3=['Loď se odlepila od břehu a město se začalo zmenšovat. Nejdřív zmizely stromy, potom domy a úplně nakonec ruské kolo.','Taras celou cestu mlčel. Až u hráze se zeptal, jestli to za to stálo. A někde za zády se nad vodou ozval školní zvon.'];

// ---------- 4. kapitola: Přežití ----------
export const UKOLY4=[
  {fakt:'material', text:'Sežeň dvě prkna a dva hřebíky',rady:['Prkna bývají ve skladech, v bednách a na pracovních stolech. Nebo pokácej strom kamennou sekerkou a prkna si vyrob.','Hřebíky hledej i v zásuvkách. Obchody, dílny a hotel mají skladů víc než paneláky.']},
  {fakt:'utociste', text:'Než padne tma, zatluč vchod do domu',rady:['Vybírej dům, kde je postel nebo pohovka a kde už nikdo nezůstal.','Postav se zevnitř ke vchodu a stiskni Q. Každá další vrstva vydrží o tolik déle, nejvýš jdou tři.','Zatlouct jde i zavřené dveře uvnitř. Na zadních dveřích bytu můžeš přečkat, i když vchod povolí.']},
  {fakt:'noc1',     text:'Přežij první noc',rady:['V noci jich chodí víc, jsou rychlejší a slyší tě na dálku. Výstřel je přivolá k domu.','Na posteli se dá noc prospat. Bez zatlučených vchodů tě ale může něco vzbudit.','Do hlavy padnou po jedné ráně z pistole. Sekera a chladná hlava stačí na jednoho, ne na tři.']},
  {fakt:'shoz',     text:'Vyzvedni zásoby shozené z vrtulníku',rady:['Každé ráno spadne ve městě bedna. Na mapě má červenou značku a stoupá z ní kouř.','U bedny bývá živo. Odlákej je kamenem nebo zápalnou lahví.']},
  {fakt:'vydrz',    text:'Vydrž do osmého dne',rady:['Loď připluje po sedmé noci. Ta bude krvavá: nebe zrudne a půjdou všichni.','Obchodní dům na náměstí má otevřeno od šesti ráno do půl desáté večer. Koupíš tam, co se ti nedaří najít.','Dělej si zásoby vody, ta dochází nejrychleji. A schovej si antibiotika, kousnutí se samo nezahojí.']},
  {fakt:'pristav',  text:'Dojdi do přístavu',rady:['Přístav je na východním okraji města a na mapě je označený kotvou.','Vyraz ráno. Nabij si a vezmi zápalné lahve, na břehu nebudeš mít kam uhnout.']},
  {fakt:'konec',    text:'Vydrž, než připluje loď',rady:['Loď je na cestě. Drž se u vody a hlídej si záda.','Až loď přirazí, přijď k ní a nastup.']}];
export const VECI4={vzkaz4:{nazev:'Tarasův vzkaz',ikona:6,dokument:'vzkaz4'},navod4:{nazev:'Jak přežít noc',ikona:6,dokument:'navod4'}};
Object.assign(DOKUMENTY,{
  vzkaz4:{nadpis:'Tarasův vzkaz',styl:'sesit',strany:[
    ['Něco se v zóně probudilo. Nevím co a nechci to vědět. Chodí to po městě v šatech, co tu lidi nechali.','Ve dne jsou pomalí a skoro nevidí. V noci ne.'],
    ['Zátoka je zavřená, dostanu se k tobě až za sedm nocí. Každé ráno ti z vrtulníku shodí bednu.','Najdi si dům, zatluč dveře a buď potichu. Vysílačku nech zapnutou, budu se ozývat.','Taras']]},
  navod4:{nadpis:'Jak přežít noc',styl:'sesit',strany:[
    ['Ve dne: hledej jídlo, vodu, prkna a hřebíky. Dřep a leh tě schovají, běh je slyšet.','Před setměním: jeden dům, všechny jeho vchody zatlouct. Klávesa Q, zevnitř.','V noci: postel, nebo hlídka. Střílet jen když musíš.'],
    ['Kousnutí může nakazit. Nákaza sama roste a zastaví ji jen antibiotika.','V batohu se dá vyrábět: obvaz z látky, zápalná láhev z lihu, prkno s hřebíky pod dveře.','Co si v batohu dáš do rychlých slotů, použiješ klávesami 5 až 9.'],
    ['Útočiště: truhla na zásoby, lampa, vařič a venku sud na dešťovku. Vyrobíš je v batohu a klepnutím postavíš před sebe.','Prázdné láhve naplníš v řece. Vodu z ní nejdřív převař.','Natažený budík je odláká zvukem, světlice světlem.'],
    ['Neber všechno. S víc než dvaceti kily se jde pomalu a neuběhneš. Přebytky odlož na zem, počkají tam.','Kapsy, krosna a bunda se hodí víc než desátá konzerva.','Zbraně se opotřebují. Sada na údržbu je zase spraví.'],
    ['Počasí: v mlze tě vidí hůř, v dešti a bouřce tě hůř slyší.','Bledý v košili křičí a svolává ostatní. Umlč ho dřív, než dokřičí.','Za všechno, co se ti povede, máš zkušenosti. S každou úrovní si v deníku vybereš, co se naučíš.'],
    ['Těžba: sekerka na stromy a nábytek, krumpáč na auta, kov a kámen, lopata na hlínu. Každá rána něco dá.','Ponk a výheň zvládnou, co v ruce nejde: ocel, cement, lepší nářadí. Dělají samy, i když jsi jinde.','Venku se dá stavět. Dřevěný rám polož z rychlého slotu a kladivem ho zpevni.'],
    ['Bloky musí mít oporu. Co visí moc daleko od pevné země, spadne.','Hroty a ostnatý drát dej před zeď, ne za ni.','Sedmá noc je krvavá. Přesně vědí, kde jsi, a chodí ve vlnách od deseti do čtyř.','Práce, výstřely a oheň zanechají stopu. Když je velká, přijde se podívat křiklavec.']]}});
export const ZAVER4=['Loď se odlepila od břehu a na molu zůstaly stát postavy. Nespěchaly. Jen se dívaly, dokud je nepohltila mlha.','Taras se neptal, kolik jich bylo. Podal ti termosku a řekl, že ráno je ze všeho nejlepší.'];
export const ZAVER4V=['Loď se odlepila od břehu a na molu zůstaly stát postavy. Věra se na ně dívala, dokud je nepohltila mlha.','Pak ti převázala ruku a řekla, že na poště už nikoho nečekala. Taras vám oběma podal termosku.'];
// Co se ozve z vysílačky. den a h = kdy, plati = za kolik hodin už to nemá smysl hlásit, vera = na jaký stav se posune její příběh
export const VYSILANI=[
  {id:'t1',den:1,h:10.5,plati:6,kdo:'Taras',text:'Slyšíš mě? Dobře. Porozhlédni se po prknech a po hřebících, bez nich noc nepřečkáš.'},
  {id:'t11',den:1,h:13,plati:3,kdo:'Taras',text:'Netahej všechno s sebou. Co neuneseš, polož v domě na zem. Nikdo ti to nevezme, oni konzervy nejedí.'},
  {id:'t2',den:1,h:16.5,plati:3,kdo:'Taras',text:'Slunce jde dolů. Najdi si dům s postelí a zatluč všechny jeho vchody.'},
  {id:'t3',den:2,h:8.6,plati:4,kdo:'Taras',text:'Od západu jdou mraky, za chvíli začne pršet. V dešti tě hůř slyší a sud se naplní sám.'},
  {id:'v1',den:2,h:12,plati:1e9,vera:1,kdo:'Neznámá stanice',kdyz:s=>s.pz.vera.stav<2,text:'Volám každého, kdo poslouchá. Jmenuji se Věra, jsem zdravotní sestra a schovávám se na poště v telefonní ústředně. Mám horečku a došla mi antibiotika.'},
  {id:'t4',den:2,h:14,plati:20,kdo:'Taras',kdyz:s=>s.pz.vera.stav===1,text:'Tu ženu na poště slyším taky. Kdybys k ní měl cestu, vezmi antibiotika a obvaz. Ve dvou se noc drží líp.'},
  {id:'t5',den:3,h:6.6,plati:5,kdo:'Taras',text:'Město leží v mlze. Uvidíš je až zblízka, ale oni tebe taky.'},
  {id:'t12',den:3,h:11.5,plati:4,kdo:'Taras',text:'Po bytech zůstaly mapky s křížkem. Lidé si tu schovávali věci, že se pro ně vrátí. Když nějakou najdeš, rozlušti ji.'},
  {id:'t16',den:2,h:10,plati:3,kdo:'Taras',text:'Konzervy jednou dojdou. Za městem se pasou srny a v lese rostou houby. Maso si ale upeč, po syrovém ti bude zle.'},
  {id:'t13',den:2,h:18.5,plati:14,kdo:'Hryhorij',text:'Obchodní dům na náměstí má otevřeno. Beru rubly, prodám náboje, jídlo i nářadí. A kdo hledá práci, tomu ji dám. V noci neotvírám nikomu.'},
  {id:'t17',den:3,h:8.8,plati:2.5,kdo:'Taras',text:'Z prken a hřebíků sbij záhon a zasaď pár brambor. Než přijde sedmá noc, sklidíš je.'},
  {id:'t19',den:3,h:13.6,plati:2.3,kdo:'Taras',text:'V nemocnici, v hotelu a na úřadech zůstaly trezory, bývají až nahoře. Vezmi si páčidlo nebo šperháky. A nechoď tam bez nábojů, je tam plno.'},
  {id:'t6',den:3,h:16,plati:4,kdo:'Taras',text:'Od elektrárny se valí dav a k večeru bude u vás. Přidej další vrstvu prken a zhasni v přízemí.'},
  {id:'v2',den:4,h:10,plati:12,kdo:'Věra',kdyz:s=>s.pz.vera.stav===1,text:'Tady Věra. Ještě jsem tu, ale dlouho už to nevydržím. Kdo to slyšíte, pošta stojí na hlavním náměstí.'},
  {id:'t20',den:4,h:8.4,plati:3.5,kdo:'Taras',text:'Zbraň je jen tak dobrá, jak se o ni staráš. Oprav ji na ponku, dokud drží pohromadě. Co najdeš v lepším stavu, to si nech.'},
  {id:'t7',den:4,h:13,plati:8,kdo:'Taras',text:'Motor běží a nafta je. Ještě čtyři noci. Pokácej pár stromů a začni stavět, prkna ve dveřích ti stačit nebudou.'},
  {id:'t18',den:5,h:9.5,plati:4,kdo:'Taras',text:'Kdo umí zacházet s klíčem, složí si z vraků kolo nebo i centrálu. Benzin zůstal v nádržích. Motor je ale slyšet daleko.'},
  {id:'t8',den:5,h:14,plati:4,kdo:'Taras',text:'Blíží se bouřka a s ní druhý dav. Nabij všechno, co máš.'},
  {id:'v3',den:5,h:20.2,plati:8,kdo:'Šum',kdyz:s=>s.pz.vera.stav===3,text:'Na kmitočtu z pošty už je jen ticho.'},
  {id:'t14',den:6,h:9,plati:10,kdo:'Taras',text:'Zítra v noci má nebe zrudnout. Naposledy to bylo před týdnem a z hlídky u mostu nezbyl nikdo. Hroty před zeď, náboje k ruce.'},
  {id:'t15',den:7,h:15,plati:7,kdo:'Taras',text:'Je to dnes. Od deseti do čtyř půjdou pořád a budou vědět, kde jsi. Vydrž do rána, vyplouvám.'},
  {id:'t9',den:8,h:6.4,plati:30,kdo:'Taras',text:'Jsem na vodě. Přijď do přístavu a drž se u břehu.'},
  {id:'t10',den:9,h:9,plati:40,kdo:'Taras',kdyz:s=>!!s.fakta.konec,text:'Vím, že tam zůstáváš. Bedny budou padat dál. A každou sedmou noc zrudne nebe.'}];
// co řekne Věra; vybírá se podle toho, jak na tom hráč je
export const VERA_RECI={prosba:['Nepřibližuj se moc, nevím, jestli to na mně není. Kousli mě předevčírem.','Potřebuji antibiotika a čistý obvaz. Pak s tebou můžu jít.'],dik:['Děkuji. Už jsem nevěřila, že se ty dveře otevřou.','Umím ošetřit rány a s kladivem to taky zvládnu. Jdu s tebou.'],
  zraneni:'Posaď se a ukaž mi to. Takhle ven nemůžeš.',nakaza:'Máš horečku. Tohle nesmíme nechat být.',horda:'Dnes v noci jich bude hodně. Prohlédla jsem vchody, ještě bych přidala prkna.',noc:'Lehni si, já budu hlídat. Kdyby něco, vzbudím tě.',den:['Ráno jsem zkontrolovala prkna. Co povolilo, to jsem spravila.','Až půjdeš kolem lékárny, vezmi antibiotika. Nikdy jich není dost.','Včera v noci stál jeden pod oknem a jen se díval. Nic nedělal, jen se díval.','V ústředně jsem je slyšela v drátech. Doufám, že to byl jenom vítr.'],zitra:'Dnes už víc neudělám. Zítra se na to podívám znovu.'};
export const SMRTI={zver:['Divočák byl rychlejší.','Obejdi ho obloukem, nebo uhni do strany, až se rozběhne. Zblízka útočí vždycky.'],mrtvi:['Bylo jich moc a byli příliš blízko.','Příště si hlídej záda, nenech se zahnat do kouta a střílej na hlavu.'],zizen:['Voda došla a s ní i síly.','Láhve bývají v kuchyních, na pultech a ve skladech. Každá ranní bedna má dvě.'],hlad:['Nohy tě přestaly poslouchat.','Konzervy bývají v kuchyních a ve skladech. Suchary najdeš i v obchodech a šatních skříňkách.'],nakaza:['Horečka vystoupala tak vysoko, že z tebe zbylo jen tělo.','Kousnutí se samo nezahojí. Antibiotika hledej ve skříních s léky, v nemocnici jich je nejvíc.']};
