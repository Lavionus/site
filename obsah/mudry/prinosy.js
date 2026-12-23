// Mudry – zdravotní přínosy. seznam = co se mudře připisuje TRADIČNĚ (není to doložený účinek), studie = co je skutečně zkoumané.
// Zdroje ověřené v PubMedu 23. 12. 2026: PMID 39008954 (střídavý dech), PMID 24395196 (meditace).
MUDRY.temata = [
  { id: 'klid', nazev: '😌 Klid a stres' }, { id: 'spanek', nazev: '🌙 Usínání' }, { id: 'soustredeni', nazev: '🎯 Soustředění a paměť' },
  { id: 'energie', nazev: '⚡ Energie a únava' }, { id: 'traveni', nazev: '🍽️ Trávení' }, { id: 'dech', nazev: '🫁 Dech' },
  { id: 'nalada', nazev: '💛 Nálada a sebedůvěra' }, { id: 'ruce', nazev: '🖐️ Prsty a ruce' }
];
MUDRY.studie = {
  dech: { text: 'Střídavé dýchání nosními dírkami snížilo v šesti studiích s 525 lidmi horní tlak průměrně asi o 7 mmHg a dolní asi o 5 mmHg. Výsledky studií se ale hodně lišily. Přínos patří dechu, ne poloze prstů.', odkaz: 'https://pubmed.ncbi.nlm.nih.gov/39008954/' },
  meditace: { text: 'Kurzy meditace všímavosti mírně zmírnily úzkost, depresi a bolest (přehled 47 studií s 3 515 lidmi). Lepší než léky nebo cvičení nebyly. Přínos patří meditaci, ne poloze rukou.', odkaz: 'https://pubmed.ncbi.nlm.nih.gov/24395196/' },
  zadne: { text: 'Spolehlivou studii přímo k této mudře jsme nenašli. K uvolnění může přispět klidné sezení a pomalý dech, které k ní patří.' },
  pohyb: { text: 'Studii k tomuto gestu jsme nenašli. Jde o cvičení obratnosti, ne o léčbu.' }
};
MUDRY.prinosy = {
  gjana: { pro: 'klid soustredeni spanek', studie: 'meditace', seznam: ['Zklidnění mysli a menší napětí', 'Lepší soustředění a paměť', 'Snazší usínání'] },
  akasa: { pro: 'klid nalada', studie: 'zadne', seznam: ['Pocit lehkosti a prostoru', 'Větší trpělivost', 'Úleva při pocitu zahlcení'] },
  prithivi: { pro: 'energie nalada', studie: 'zadne', seznam: ['Návrat sil při únavě a po nemoci', 'Pocit stability a jistoty', 'Pevnost vlasů, nehtů a kostí'] },
  varuna: { pro: 'nalada', studie: 'zadne', seznam: ['Rovnováha tekutin v těle', 'Vláčnost suché pokožky', 'Úleva při suchu v ústech a očích'] },
  prana: { pro: 'energie', studie: 'zadne', seznam: ['Více energie a menší únava', 'Podpora obranyschopnosti', 'Svěží oči a zrak'] },
  apana: { pro: 'traveni klid', studie: 'zadne', seznam: ['Pravidelné trávení a vyprazdňování', 'Očista těla', 'Uvolnění břicha a pánve'] },
  vaju: { pro: 'traveni klid', studie: 'zadne', seznam: ['Úleva při nadýmání', 'Zmírnění neklidu', 'Úleva při ztuhlých kloubech'] },
  sunja: { pro: 'klid', studie: 'zadne', seznam: ['Úleva při zalehlých uších', 'Podpora sluchu a rovnováhy', 'Zklidnění smyslů'] },
  surja: { pro: 'energie traveni', studie: 'zadne', seznam: ['Podpora trávení a látkové výměny', 'Pocit tepla', 'Menší ospalost a tíha'] },
  visnu: { pro: 'dech klid soustredeni', studie: 'dech', seznam: ['Klidnější a rovnoměrnější dech', 'Zmírnění stresu', 'Příprava na soustředění a meditaci'] },
  adi: { pro: 'dech klid spanek', studie: 'zadne', seznam: ['Uvolnění nervového napětí', 'Hlubší dech do horní části hrudníku', 'Zklidnění před spaním'] },
  linga: { pro: 'dech energie', studie: 'zadne', seznam: ['Zahřátí těla', 'Úleva při rýmě a zahlenění', 'Povzbuzení v chladných dnech'] },
  andzali: { pro: 'klid nalada', studie: 'zadne', seznam: ['Zklidnění a návrat k sobě', 'Pocit vděčnosti a propojení', 'Jemné protažení zápěstí a prstů'] },
  hakini: { pro: 'soustredeni dech', studie: 'zadne', seznam: ['Lepší soustředění a vybavování', 'Souhra levé a pravé strany', 'Hlubší dech'] },
  kali: { pro: 'nalada energie', studie: 'zadne', seznam: ['Odhodlání a vnitřní síla', 'Uvolnění potlačeného napětí', 'Povzbuzení při cvičení'] },
  padma: { pro: 'nalada klid', studie: 'zadne', seznam: ['Zmírnění pocitu osamění', 'Laskavější naladění', 'Uvolnění hrudníku a protažení prstů'] },
  garuda: { pro: 'dech energie', studie: 'zadne', seznam: ['Povzbuzení při únavě', 'Volnější dech', 'Podpora prokrvení'] },
  joni: { pro: 'klid spanek', studie: 'zadne', seznam: ['Hluboké zklidnění', 'Úleva při menstruačním napětí', 'Uvolnění podbřišku'] },
  ganesa: { pro: 'nalada ruce', studie: 'zadne', seznam: ['Uvolnění ramen a hrudníku', 'Posílení prstů a paží', 'Odvaha a sebedůvěra'] },
  uttarabodhi: { pro: 'energie nalada', studie: 'zadne', seznam: ['Povzbuzení a svěžest', 'Zmírnění nervozity před výkonem', 'Hlubší nádech'] },
  ksepana: { pro: 'klid spanek dech', studie: 'zadne', seznam: ['Rychlé uvolnění napětí', 'Delší a klidnější výdech', 'Odložení starostí před spaním'] },
  vadzrapradama: { pro: 'nalada', studie: 'zadne', seznam: ['Větší sebedůvěra', 'Zmírnění pochybností a skleslosti', 'Otevření hrudníku'] },
  dhjana: { pro: 'klid soustredeni spanek', studie: 'meditace', seznam: ['Hluboké zklidnění', 'Zmírnění stresu a úzkosti', 'Trpělivost a soustředění'] },
  abhaja: { pro: 'nalada klid', studie: 'zadne', seznam: ['Zmírnění strachu', 'Pocit bezpečí', 'Sebedůvěra'] },
  varada: { pro: 'nalada', studie: 'zadne', seznam: ['Laskavost k sobě i druhým', 'Uvolnění ramene a paže', 'Lepší nálada'] },
  bhumisparsa: { pro: 'klid nalada', studie: 'meditace', seznam: ['Uzemnění při rozrušení', 'Pocit stability', 'Vytrvalost'] },
  dharmacakra: { pro: 'soustredeni klid', studie: 'meditace', seznam: ['Lepší soustředění', 'Vyrovnanost', 'Obratnost obou rukou'] },
  vitarka: { pro: 'soustredeni', studie: 'zadne', seznam: ['Jasnější myšlení', 'Klid při mluvení před lidmi', 'Soustředění při učení'] },
  karana: { pro: 'nalada', studie: 'zadne', seznam: ['Odklon od tíživých myšlenek', 'Zmírnění skleslosti', 'Odhodlání'] },
  bodhjangi: { pro: 'soustredeni klid', studie: 'zadne', seznam: ['Sebrání rozptýlené mysli', 'Pocit celistvosti', 'Klid při meditaci'] },
  pataka: { pro: 'ruce', studie: 'pohyb', seznam: ['Protažení dlaně a prstů', 'Pevné zápěstí'] },
  tripataka: { pro: 'ruce', studie: 'pohyb', seznam: ['Nezávislý pohyb prsteníku', 'Obratnost prstů'] },
  ardhacandra: { pro: 'ruce', studie: 'pohyb', seznam: ['Protažení palce a dlaně', 'Větší rozsah pohybu palce'] },
  sikhara: { pro: 'ruce', studie: 'pohyb', seznam: ['Posílení stisku', 'Pohyblivost palce'] },
  mrigasirsa: { pro: 'ruce', studie: 'pohyb', seznam: ['Souhra prstů', 'Protažení malíku a palce'] },
  alapadma: { pro: 'ruce', studie: 'pohyb', seznam: ['Rozevření a protažení celé ruky', 'Obratnost prstů'] }
};
if (typeof module !== 'undefined') module.exports = MUDRY;
