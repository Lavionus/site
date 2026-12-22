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

// Kde co v budově je: [x, y, z]
export const MISTA_VECI={
  sesit:[18.3,.758,4.42], klavir:[9.28,.80,-11.0], mriz:[12.12,1.15,-6.0], bedna:[18.75,.28,-11.4], ventil:[-5.9,.98,-11.0], klicek:[-1.2,-2.84,-7.6], krabicka:[-.36,3.0,-8.95], zvon:[8.62,2.12,-2.4],
  v_bryle:[-6.93,.458,-1.9], v_kresba:[8.36,1.85,-8.36], v_trida:[15.2,.759,10.74], v_diplom:[8.32,1.55,6.6], v_rozhlas:[16.5,1.62,.19], v_hodiny:[0,5.6,11.85], v_lodka:[1.5,-2.5,-6.4], v_masky:[17.4,.5,-7.3],
  b1:[7.35,.458,-5.4], b2:[-6.75,0,-10.0], b3:[13.2,0,-10.9], b4:[9.0,0,9.9],
};
