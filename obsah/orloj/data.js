/* orloj/data.js – texty výkladu, okamžiky a jmenný kalendář (ORLOJ_DATA).
   Jmenný kalendář: výběr z „Jmeniny v Česku“, přispěvatelé české Wikipedie, CC BY-SA 4.0, upraveno (stejný jako v aplikace_dnes.js). */
window.ORLOJ_DATA = {
  KALENDAR: [
  'Nový rok|Karina|Radmila|Diana|Dalimil|Tři králové|Vilma|Čestmír|Vladan|Břetislav|Bohdana|Pravoslav|Edita|Radovan|Alice|Ctirad|Drahoslav|Vladislav|Doubravka|Ilona|Běla|Slavomír|Zdeněk|Milena|Miloš|Zora|Ingrid|Otýlie|Zdislava|Robin|Marika',
  'Hynek|Nela|Blažej|Jarmila|Dobromila|Vanda|Veronika|Milada|Apolena|Mojmír|Božena|Slavěna|Věnceslav|Valentýn|Jiřina|Ljuba|Miloslava|Gizela|Patrik|Oldřich|Lenka|Petr|Svatopluk|Matěj|Liliana|Dorota|Alexandr|Lumír|Horymír',
  'Bedřich|Anežka|Kamil|Stella|Kazimír|Miroslav|Tomáš|Gabriela|Františka|Viktorie|Anděla|Řehoř|Růžena|Rut a Matylda|Ida|Elena a Herbert|Vlastimil|Eduard|Josef|Světlana|Radek|Leona|Ivona|Gabriel|Marian|Emanuel|Dita|Soňa|Taťána|Arnošt|Kvido',
  'Hugo|Erika|Richard|Ivana|Miroslava|Vendula|Heřman a Hermína|Ema|Dušan|Darja|Izabela|Julius|Aleš|Vincent|Anastázie|Irena|Rudolf|Valérie|Rostislav|Marcela|Alexandra|Evženie|Vojtěch|Jiří|Marek|Oto|Jaroslav|Vlastislav|Robert|Blahoslav',
  'Svátek práce|Zikmund|Alexej|Květoslav|Klaudie|Radoslav|Stanislav|Den vítězství|Ctibor|Blažena|Svatava|Pankrác|Servác|Bonifác|Žofie|Přemysl|Aneta|Nataša|Ivo|Zbyšek|Monika|Emil|Vladimír|Jana a Vanesa|Viola|Filip|Valdemar|Vilém|Maxmilián|Ferdinand|Kamila',
  'Laura|Jarmil|Tamara|Dalibor|Dobroslav|Norbert|Iveta a Slavoj|Medard|Stanislava|Gita|Bruno|Antonie|Antonín|Roland|Vít|Zbyněk|Adolf|Milan|Leoš|Květa|Alois|Pavla|Zdeňka|Jan|Ivan|Adriana|Ladislav|Lubomír|Petr a Pavel|Šárka',
  'Jaroslava|Patricie|Radomír|Prokop|Cyril a Metoděj|Mistr Jan Hus|Bohuslava|Nora|Drahoslava|Libuše a Amálie|Olga|Bořek|Markéta|Karolína|Jindřich|Luboš|Martina|Drahomíra|Čeněk|Ilja|Vítězslav|Magdalena|Libor|Kristýna|Jakub|Anna|Věroslav|Viktor|Marta|Bořivoj|Ignác',
  'Oskar|Gustav|Miluše|Dominik|Kristián|Oldřiška|Lada|Soběslav|Roman|Vavřinec|Zuzana|Klára|Alena|Alan|Hana|Jáchym|Petra|Helena|Ludvík|Bernard|Johana|Bohuslav|Sandra|Bartoloměj|Radim|Luděk|Otakar|Augustýn|Evelína|Vladěna|Pavlína',
  'Linda a Samuel|Adéla|Bronislav|Jindřiška|Boris|Boleslav|Regína|Mariana|Daniela|Irma|Denisa|Marie|Lubor|Radka|Jolana|Ludmila|Naděžda|Kryštof|Zita|Oleg|Matouš|Darina|Berta|Jaromír|Zlata|Andrea|Jonáš|Václav|Michal|Jeroným',
  'Igor|Olivie a Oliver|Bohumil|František|Eliška|Hanuš|Justýna|Věra|Štefan a Sára|Marina|Andrej|Marcel|Renáta|Agáta|Tereza|Havel|Hedvika|Lukáš|Michaela|Vendelín|Brigita|Sabina|Teodor|Nina|Beáta|Erik|Šarlota|Vznik ČSR|Silvie|Tadeáš|Štěpánka',
  'Felix|Tobiáš|Hubert|Karel|Miriam|Liběna|Saskie|Bohumír|Bohdan|Evžen|Martin|Benedikt|Tibor|Sáva|Leopold|Otmar|Mahulena|Romana|Alžběta|Nikola|Albert|Cecílie|Klement|Emílie|Kateřina|Artur|Xenie|René|Zina|Ondřej',
  'Iva|Blanka|Svatoslav|Barbora|Jitka|Mikuláš|Benjamín|Květoslava|Vratislav|Julie|Dana|Simona|Lucie|Lýdie|Radana|Albína|Daniel|Miloslav|Ester|Dagmar|Natálie|Šimon|Vlasta|Adam a Eva|Boží hod vánoční|Štěpán|Žaneta|Bohumila|Judita|David|Silvestr'
  ].map(m => m.split('|')),
  /* řádky odečtu: vrstva, kterou zvýraznit, název a jak se to čte */
  RADKY: [
    { id: 'rimsky', vrstva: 'slunce', ikona: '🖐️', nazev: 'Zlatá ruka', text: 'Zlatá ruka na dlouhé ručce ukazuje na římské číslice. Je jich dvakrát dvanáct: horní XII je poledne, dolní XII půlnoc. Orloj ukazuje středoevropský čas, letní čas nezná. V létě proto k odečtu přidejte hodinu.' },
    { id: 'cesky', vrstva: 'cesky', ikona: '🌇', nazev: 'Staročeské hodiny', text: 'Černý prstenec s gotickými číslicemi počítá hodiny od západu Slunce. Když dojde zlatá ruka na 24, Slunce zapadá a začíná nový den. Protože se západ během roku posouvá, prstenec se pomalu natáčí tam a zpět.' },
    { id: 'planetni', vrstva: 'deska', ikona: '☀️', nazev: 'Planetní hodina', text: 'Zlaté oblouky na modré obloze dělí den od východu do západu na 12 stejných dílů. Hodina je proto v létě dlouhá a v zimě krátká. Kde stojí sluníčko, ta hodina běží. Každé vládla jedna planeta a ta z první hodiny dala jméno celému dni.' },
    { id: 'pas', vrstva: 'deska', ikona: '🌗', nazev: 'Obloha', text: 'Sluníčko na modré ploše je nad obzorem. Oranžová a hnědá je svítání nebo soumrak, černý kruh je úplná noc se Sluncem víc než 18° pod obzorem. Kolem letního slunovratu se do něj v Praze sluníčko vůbec nedostane.' },
    { id: 'znameni', vrstva: 'zverokruh', ikona: '♑', nazev: 'Slunce ve znamení', text: 'Posunutý prstenec je zvěrokruh. Sluníčko se po něm posouvá zhruba o stupeň za den a za rok ho celý obejde. Znamení čtěte v místě, kde ručka Slunce protíná vnější okraj prstence.' },
    { id: 'mesic', vrstva: 'mesic', ikona: '🌙', nazev: 'Měsíc', text: 'Koule na stříbrné ručce je napůl stříbrná a napůl černá a otáčí se kolem ručky, takže ukazuje fázi. Když stojí u Slunce, je nov. Když stojí naproti, je úplněk. Stejně jako u Slunce poznáte, zda je nad obzorem a ve kterém znamení.' },
    { id: 'hvezdny', vrstva: 'zverokruh', ikona: '⭐', nazev: 'Hvězdný čas', text: 'Malá hvězdička na zvěrokruhu označuje jarní bod. Na římských číslicích ukazuje hvězdný čas, tedy natočení oblohy. Prstenec se otočí rychleji než zlatá ruka, asi o čtyři minuty za den, a za rok ji předběhne o celou otáčku.' }
  ],
  VRSTVY: { deska: 'Pevná deska s oblohou', cesky: 'Staročeské hodiny', zverokruh: 'Zvěrokruh s hvězdičkou', mesic: 'Ručka Měsíce', slunce: 'Ručka Slunce', kola: 'Tři kola stroje' },
  OKAMZIKY: [
    { nazev: 'První zmínka o orloji (9. října starého kalendáře)', cas: '1410-10-18T12:00' },
    { nazev: 'Vznik Československa', cas: '1918-10-28T11:00' },
    { nazev: 'První krok na Měsíci', cas: '1969-07-21T03:56' },
    { nazev: 'Úplné zatmění Slunce nad Evropou', cas: '1999-08-11T12:40' },
    { nazev: 'Letní slunovrat 2027', cas: '2027-06-21T12:00' }
  ],
  SIRKY: [['Praha', 50.087], ['Stockholm', 59.33], ['Londýn', 51.51], ['Řím', 41.9], ['Káhira', 30.04]]
};
