/* ============================================================
   mramorovani/recepty.js – tradiční vzory krok za krokem a barvy starých archů
   Prohlížeč i worker: self.MRAMOR_RECEPTY, node: module.exports.

   Názvy a postupy: University of Washington Libraries, Decorated and Decorative Paper
   Collection – Paper Patterns (odkazuje na knihy R. J. Wolfa a E. Miury); turecké ebru
   a suminagaši podle zdrojů uvedených u receptu. Barvy jsou změřené ze skenů archů této
   sbírky (střed shluku barev v Lab, číslo archu dp v poznámce palety); skeny samy
   ve stránce nejsou.
   ============================================================ */
(function (koren, tvorba) {
  if (typeof module === 'object' && module.exports) module.exports = tvorba();
  else koren.MRAMOR_RECEPTY = tvorba();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const UW = 'https://content.lib.washington.edu/dpweb/patterns.html';

  /* ---------- palety: [1] hlavní barva, [2]–[5] další, [6] světlá; 0 je vždy čirá voda se žlučí ---------- */
  const pal = (nazev, zdroj, papir, ...b) => ({ nazev, zdroj, papir, barvy: b.map(([n, h]) => ({ nazev: n, barva: h })) });
  const PALETY = {
    nonpareil: pal('Knihařský nonpareil', 'sken archu dp 82, 19. století', '#e8dcc0', ['karmín', '#8b1411'], ['modř', '#164a7c'], ['čerň', '#1b1d17'], ['okr', '#cc8946'], ['krémová', '#d8c88e'], ['cihlová', '#9c4a30']),
    kytice: pal('Vínová s fialovou', 'sken archu dp 172, 19. století', '#ecd9c4', ['vínová', '#680406'], ['fialová', '#4e1b63'], ['šedá', '#5a4039'], ['okr', '#b96f3b'], ['růžová', '#d9a596'], ['švestka', '#69294f']),
    kytice2: pal('Červená se zelenou', 'sken archu dp 174, 19. století', '#e6d2ae', ['červená', '#731213'], ['ultramarín', '#291b80'], ['lahvová zeleň', '#3e3b2d'], ['okr', '#b06934'], ['krémová', '#ccb088'], ['fialová', '#4d254d']),
    pavi: pal('Pomněnková', 'sken archu dp 144, 19. století', '#e8dfc8', ['pomněnková', '#737aa7'], ['karmín', '#911925'], ['okr', '#c59133'], ['zeleň', '#6f7a50'], ['krémová', '#d2c8b0'], ['růžová', '#8c5564']),
    vir: pal('Tělová s vínem', 'sken archu dp 20, 19. století', '#efdcc8', ['tělová', '#f0d6c4'], ['vínová', '#8e233a'], ['námořní modř', '#163575'], ['zeleň', '#8c9067'], ['temná modř', '#35465c'], ['růžová', '#c87e86']),
    fontana: pal('Karmín s ocelovou', 'sken archu dp 156, 19. století', '#eed7cc', ['karmín', '#770a0f'], ['ocelová', '#667d98'], ['petrolej', '#264c5c'], ['okr', '#d8a557'], ['bílá', '#eed7cc'], ['čerň', '#393436']),
    kamen: pal('Olivový kámen', 'sken archu dp 80, 19. století', '#dcc798', ['oliva', '#565c3c'], ['čerň', '#26261e'], ['cihlová', '#84312f'], ['písková', '#a3946d'], ['světlá oliva', '#6e7450'], ['krémová', '#d6bf8f']),
    kamen2: pal('Tmavomodrý kámen', 'sken archu dp 123, 19. století', '#d6c79a', ['modř', '#071d35'], ['čerň', '#231e16'], ['karmín', '#750e1a'], ['šedozelená', '#7e8068'], ['okr', '#79601a'], ['písková', '#bdad85']),
    zilky: pal('Modré žilky', 'sken archu dp 81, 19. století', '#e6dcb8', ['modř', '#2e5164'], ['tmavá modř', '#23404f'], ['šedomodrá', '#6a817e'], ['zelenavá', '#8f9e8f'], ['krémová', '#e1d7b3'], ['okr', '#b99a5a']),
    pera: pal('Písková pera', 'sken archu dp 29, 20. století', '#efe5b4', ['písková', '#e8dea1'], ['okr', '#a57f3f'], ['temná zeleň', '#2f2f1b'], ['oliva', '#565130'], ['suříková', '#c94f2e'], ['sláma', '#dbc87e']),
    starozitny: pal('Starožitná', 'sken archu dp 131, 19. století', '#e4cdb8', ['červená', '#952224'], ['okr', '#c07f32'], ['ultramarín', '#0f2263'], ['petrolej', '#16293b'], ['bílá', '#dec5af'], ['cihlová', '#6b2b34']),
    zebra: pal('Zebra', 'sken archu dp 15, 19. století', '#efdcc0', ['čerň', '#373127'], ['karmín', '#a43135'], ['šedá', '#6a6c5d'], ['žlutá', '#d4ae65'], ['krémová', '#edd7ba'], ['hnědá', '#b2876a']),
    gloster: pal('Koroptví oko', 'sken archu dp 65, 19. století', '#cdd2c6', ['vínová', '#5d0915'], ['modř', '#2c416f'], ['fialová', '#4d1527'], ['okr', '#c48d64'], ['tmavá modř', '#112161'], ['bílá', '#d8cdb8']),
    lastura: pal('Modrá lastura', 'sken archu dp 85, 19. století', '#a9c0c4', ['modř', '#1f4682'], ['čerň', '#2d3533'], ['vínová', '#7b3e49'], ['žlutá', '#b9b45c'], ['blankytná', '#325c8c'], ['šedomodrá', '#547e9d']),
    vlna: pal('Čokoládová vlna', 'sken archu dp 165, 19. století', '#d2baa2', ['hnědá', '#5f3b2d'], ['čerň', '#292c27'], ['petrolej', '#40544b'], ['okr', '#aa7f3a'], ['růžová', '#b8585a'], ['béžová', '#b9a088']),
    moare: pal('Modrošedé moaré', 'sken archu dp 128, 19. století', '#ddd5bb', ['modř', '#69819f'], ['šedá', '#a09c84'], ['okr', '#907320'], ['zeleň', '#778167'], ['krémová', '#ddd5bb'], ['šedomodrá', '#81909c']),
    had: pal('Červená hadovitá', 'sken archu dp 69, 19. století', '#f6e0c7', ['červená', '#81060a'], ['tmavá modř', '#0e1732'], ['modř', '#112f73'], ['okr', '#b27d1d'], ['krémová', '#f6e0c7'], ['hnědá', '#5c3b2c']),
    placard: pal('Papír placard', 'sken archu dp 97, 18. století', '#e2ccb0', ['červená', '#b83b3f'], ['břidlicová', '#606b73'], ['šedozelená', '#687266'], ['žlutá', '#d9aa5d'], ['krémová', '#d9c2a7'], ['růžová', '#c05751']),
    holandsky: pal('Holandský', 'sken archu dp 498, 20. století', '#d6bd8e', ['cihlová', '#a32e1c'], ['zeleň', '#47642e'], ['modř', '#413a50'], ['písková', '#c09e6c'], ['okr', '#b98a3c'], ['hnědá', '#564b45']),
    siroky: pal('Krémová s růžovou', 'sken archu dp 191, 20. století', '#fdebca', ['krémová', '#ffedcb'], ['růžová', '#fc6376'], ['čerň', '#1d1723'], ['cihlová', '#bf5747'], ['meruňková', '#f0a878'], ['šedá', '#8f7a68']),
    tygr: pal('Zelené tygří oko', 'sken archu dp 257, 19. století', '#8aa066', ['zeleň', '#5b7044'], ['temná zeleň', '#252a23'], ['cihlová', '#713a35'], ['lahvová', '#36432e'], ['žlutozelená', '#93a35c'], ['hnědá', '#674739']),
    battal: pal('Ebru battal', 'fotografie Battal Ebru, Wikimedia Commons', '#f0efe8', ['cihlová', '#a55246'], ['čerň', '#181716'], ['tyrkysová', '#0b8fcd'], ['žlutá', '#dfd924'], ['šedá', '#815c5a'], ['bílá', '#eaecea']),
    gelgit: pal('Ebru gel-git', 'fotografie Taraklı Gel Git Ebru, Wikimedia Commons', '#fde4cd', ['fialová', '#2a1030'], ['cihlová', '#a04a26'], ['hnědá', '#3f2114'], ['žlutá', '#f2d45c'], ['krémová', '#ffe9a8'], ['okr', '#b88f58']),
    sal: pal('Ebru šál', 'fotografie Taraklı Şal Ebru, Wikimedia Commons', '#e6dcc6', ['růžová', '#c66c8f'], ['zeleň', '#4d5c52'], ['korálová', '#c17467'], ['hnědá', '#7d5e57'], ['světlá', '#d6cf9f'], ['šalvěj', '#868e80']),
    hatip: pal('Ebru hatip', 'fotografie Hatip Yürek Ebru, Wikimedia Commons', '#d8d3a6', ['šalvěj', '#afad81'], ['čerň', '#171716'], ['suříková', '#c0522f'], ['světlá šalvěj', '#c2be8f'], ['tmavá šalvěj', '#9e9c71'], ['okr', '#c79372']),
    lale: pal('Ebru tulipán', 'fotografie Lale Ebru, Wikimedia Commons', '#e2e2c4', ['limetková', '#b6b73c'], ['zeleň', '#282e15'], ['červená', '#913b2e'], ['tmavší limetka', '#a3a436'], ['světlá', '#cdd0a4'], ['listová', '#4a5a24']),
    sumi: pal('Tuš na vodě', 'tradiční černá tuš sumi, odstíny zředěním', '#f4f0e2', ['tuš', '#3a3a3c'], ['ředěná tuš', '#85868a'], ['indigo', '#3f5a80'], ['rumělka', '#b4543e'], ['světlá tuš', '#b9b8b4'], ['bledá modř', '#a8c4cc']),
  };

  /* ---------- stavebnice kroků ---------- */
  const podklad = (b, popis) => ({ t: 'podklad', b, popis: popis || 'Základní barva se rozprostře po celé hladině.' });
  const hod = (b, r, pokryti, popis, dal) => Object.assign({ t: 'hod', b, r, pokryti, popis, rozptyl: 0.45, rovnomernost: 0.6, protazeni: 0.3, smer: 25 }, dal);
  const hreben = (uhel, roztec, tah, popis, dal) => Object.assign({ t: 'hreben', uhel, roztec, tah, popis, profil: 'jazyky', ostrost: 0.3, ruka: 0.3, faze: 0.5 }, dal);
  const tamZpet = (uhel, roztec, tah, popis, dal) => hreben(uhel, roztec, tah, popis, Object.assign({ profil: 'brazda', ostrost: 0.55, zpet: true }, dal));

  /* základ „turecký“: pět barev za sebou, první se stáhnou do žilek */
  const turecky = (r, hl) => [
    podklad(2),
    hod(2, r, 0.45, 'Štětcem se nastříká první barva. Další ji stlačí do žilek.'),
    hod(3, r * 0.95, 0.4, 'Druhá barva se rozestoupí mezi kapky první.'),
    hod(4, r * 0.8, 0.28, 'Třetí barva. Každá další potřebuje víc volské žluči, aby se na plné hladině rozprostřela.'),
    hod(5, r * 0.7, 0.22, 'Světlá barva rozzáří vzor.'),
    hod(1, r * 1.35, hl || 0.95, 'Hlavní barva s největším podílem žluči odtlačí všechny předchozí.', { rovnomernost: 0.75 }),
  ];
  /* základ pro hřebeny: pestřejší a rovnoměrnější, hlavní barva nepřevládá */
  const podHreben = (r) => [
    podklad(3),
    hod(3, r, 0.5, 'První barva se nastříká po celé vaně.'),
    hod(1, r * 1.1, 0.55, 'Druhá barva, trochu víc žluči.'),
    hod(5, r * 0.9, 0.4, 'Světlá barva odděluje tmavé pruhy.'),
    hod(2, r, 0.42, 'Třetí tmavá barva.'),
    hod(4, r * 0.8, 0.25, 'Teplá barva v menším množství.'),
    hod(1, r * 0.9, 0.3, 'Hlavní barva ještě jednou, lehce.'),
  ];
  const nonpareilZaklad = (smer, roztec) => podHreben(10).concat([
    tamZpet(smer, 24, 130, 'Hřeben s roztečí 15–30 mm tam a zpět, druhý průchod půlí první. Skvrny se protáhnou do pruhů.'),
    hreben(smer + 90, roztec || 3.4, (roztec || 3.4) * 2.7, 'Jemný hřeben jednou napříč nařeže pruhy na drobné jazýčky.', { ostrost: 0.35, ruka: 0.35 }),
  ]);

  const RECEPTY = [
    { id: 'turecky', nazev: 'Turecký kámen', jinak: 'žilkovaný papír; Turkish, Stone, Achat, Caillouté', obdobi: 'nejstarší západní vzor', obtiznost: 1, paleta: 'kamen2',
      popis: 'Barvy se jen stříkají štětcem jedna po druhé. První se stáhnou do žilek, poslední zůstanou jako oblázky.', zdroj: UW,
      kroky: () => [podklad(2, 'Černá se rozprostře po celé hladině, zůstanou z ní žilky.'), hod(1, 8, 1.15, 'Modrá odtlačí černou do žilek.', { rovnomernost: 0.8 }), hod(5, 4.2, 0.18, 'Několik kapek okru.'), hod(3, 5.4, 0.42, 'Karmín.', { rovnomernost: 0.3 }), hod(0, 1.8, 0.05, 'Trochu čiré vody se žlučí otevře tenké bílé cestičky.', { rovnomernost: 0.4 }), hod(4, 4.8, 0.5, 'Světlá barva navrch zůstane v oblázcích.', { rovnomernost: 0.45 }), hod(6, 1.3, 0.05, 'Drobný postřik pískovou.', { rovnomernost: 0.2 })] },

    { id: 'antik', nazev: 'Kámen s bílým postřikem', jinak: 'Turkish antiqued', obdobi: '19. století', obtiznost: 1, paleta: 'kamen',
      popis: 'Velké olivové kameny s černými a červenými žilkami, navrch sprška světlých teček.', zdroj: UW,
      kroky: () => [podklad(2, 'Černá po celé hladině, zůstanou z ní žilky.'), hod(3, 6, 0.6, 'Cihlová.'), hod(4, 4, 0.22, 'Trochu pískové.'), hod(1, 7.5, 1.0, 'Olivová s velkým podílem žluči vytvoří kameny.', { rovnomernost: 0.7, rozptyl: 0.6 }), hod(1, 9, 1.25, 'Další olivová žilky ještě stáhne.', { rovnomernost: 0.95, rozptyl: 0.45 }), hod(6, 1.05, 0.055, 'Sprška světlých teček přes celou vanu.', { rozptyl: 0.6, rovnomernost: 0.25 })] },

    { id: 'italsky', nazev: 'Italské žilky', jinak: 'Italian, Hair vein, Veiné', obdobi: 'Itálie, konec 18. století', obtiznost: 1, paleta: 'zilky',
      popis: 'Přes barvu se nastříká jemná mlha rozháněče (mýdlo, líh, žluč). Barva se stáhne do vlasových žilek jako v mramoru.', zdroj: UW,
      kroky: () => [hod(3, 6, 0.5, 'Šedomodrá.'), hod(1, 8, 1.2, 'Hlavní modrá pokryje vanu.', { rovnomernost: 0.8 }), hod(2, 5, 0.3, 'Tmavší modrá.'), hod(0, 2.6, 1.35, 'Rozháněč nastříkaný přes jemné síto stáhne barvu do žilek.', { rovnomernost: 0.55, rozptyl: 0.55 }), hod(0, 1.3, 0.35, 'Druhá, jemnější mlha rozháněče.', { rovnomernost: 0.3 })] },

    { id: 'lastura', nazev: 'Lasturový', jinak: 'Shell, French Shell, Vogelaugen', obdobi: 'Francie, konec 18. století', obtiznost: 2, paleta: 'lastura', prisady: { 1: 'olej', 5: 'olej' },
      popis: 'Do poslední barvy se přidá olej. Kapky dostanou světlý lem a směrem ke středu ztmavnou.', zdroj: UW,
      kroky: () => [podklad(2), hod(3, 5, 0.35, 'Vínová do žilek.'), hod(4, 4, 0.3, 'Žlutá do žilek.'), hod(2, 6, 0.6, 'Černá.'), hod(5, 4.6, 0.5, 'Blankytná s olejem.', { rovnomernost: 0.5, protazeni: 0.15 }), hod(1, 4.2, 0.85, 'Modrá s olejem vytvoří lastury.', { rovnomernost: 0.35, protazeni: 0.15 }), hod(1, 1.9, 0.42, 'Drobné lastury do větších.', { rovnomernost: 0.15, protazeni: 0.1 })] },

    { id: 'stormont', nazev: 'Stormont', jinak: 'Stormont, French, Empire', obdobi: 'Dublin 1750, nebo Francie počátkem 19. století', obtiznost: 2, paleta: 'gloster', prisady: { 5: 'terpentyn' },
      popis: 'Barva s terpentýnem se na hladině potrhá do jemné krajky. Musí se rychle snímat, dírky se zavírají.', zdroj: UW,
      kroky: () => [podklad(1), hod(1, 6, 0.55, 'Vínová do žilek.'), hod(4, 4, 0.22, 'Trochu okru.'), hod(6, 3.4, 0.12, 'Trochu bílé.'), hod(5, 8.5, 1.5, 'Tmavá modř s terpentýnem pokryje téměř celou vanu.', { rovnomernost: 0.8, rozptyl: 0.5 })] },

    { id: 'gloster', nazev: 'Gloster – koroptví oko', jinak: 'Gloster, Partridge’s eye, Œil de perdrix', obdobi: 'Anglie, 19. století', obtiznost: 2, paleta: 'gloster', prisady: { 5: 'terpentyn' },
      popis: 'Učesaný podklad a na něm velké kapky barvy s terpentýnem, plné drobných bílých ok.', zdroj: UW,
      kroky: () => turecky(6, 0.9).concat([tamZpet(90, 42, 210, 'Řídký hřeben tam a zpět podél archu.', { ostrost: 0.35, ruka: 0.7 }), { t: 'vlneni', sila: 7, velikost: 95, zmeny: 2, popis: 'Než se nastříká poslední barva, hladina se ještě pohne.' }, hod(5, 6.6, 0.42, 'Tmavá modř s terpentýnem ve velkých kapkách.', { rovnomernost: 0.45, protazeni: 0.4, rozptyl: 0.42 })]) },

    { id: 'tygr', nazev: 'Tygří oko', jinak: 'Tiger, Sun, Œil de tigre', obdobi: 'kolem roku 1855', obtiznost: 2, paleta: 'tygr', prisady: { 1: 'louh' },
      popis: 'Poslední barva s kreolinem, vápennou vodou a potaší vytvoří oči s tmavým středem a paprsky.', zdroj: UW,
      kroky: () => [podklad(2), hod(2, 7, 0.7, 'Tmavý podklad.'), hod(5, 3.4, 0.16, 'Žlutozelená do žilek.'), hod(3, 7, 0.42, 'Cihlová.', { rovnomernost: 0.4 }), hod(1, 5.6, 0.85, 'Zelená s chemickou přísadou se rozpustí do očí.', { rovnomernost: 0.3, protazeni: 0.15, rozptyl: 0.55 }), hod(1, 1.8, 0.10, 'Malé oči do mezer.', { rovnomernost: 0.2, protazeni: 0.1 })] },

    { id: 'spanelsky', nazev: 'Španělská vlna', jinak: 'Spanish, Griechisch, Ombre droit', obdobi: 'od počátku 17. století', obtiznost: 3, paleta: 'vlna', papir: { prenos: 'spanelska', sila: 0.62, uhel: 38, krok: 12 },
      popis: 'Kamenný vzor, při jehož snímání se papír pravidelně pohupuje sem a tam. Vzniknou šikmé stíny.', zdroj: UW,
      kroky: () => [podklad(2, 'Černá po celé hladině.'), hod(3, 7, 0.75, 'Petrolejová.'), hod(4, 4.4, 0.34, 'Okr.'), hod(5, 4, 0.26, 'Růžová.'), hod(1, 9, 1.15, 'Hnědá vytvoří velké kameny.', { rovnomernost: 0.8 }), hod(1, 6, 0.5, 'Hnědá ještě do mezer.', { rovnomernost: 0.8 }), hod(6, 5.6, 0.36, 'Béžová doprostřed kamenů.', { rovnomernost: 0.35, rozptyl: 0.55 })] },

    { id: 'moare', nazev: 'Španělské moaré', jinak: 'Spanish moiré', obdobi: 'od počátku 17. století', obtiznost: 3, paleta: 'moare', papir: { prenos: 'moare', sila: 0.5, uhel: 20, krok: 9 },
      popis: 'Předem složený a znovu rozevřený papír se při pokládání lehce posouvá. Stíny se prohnou jako na hedvábí.', zdroj: UW,
      kroky: () => [podklad(5, 'Světlá barva po celé hladině, zůstane v žilkách.'), hod(1, 11, 1.9, 'Modrá.', { rovnomernost: 0.85 }), hod(4, 8, 0.45, 'Zelenavá.', { rovnomernost: 0.4 }), hod(2, 7.5, 0.4, 'Šedá.', { rovnomernost: 0.4 }), hod(3, 4.8, 0.17, 'Okr.', { rovnomernost: 0.3 })] },

    { id: 'pera', nazev: 'Pérový (tažený)', jinak: 'Feather, Getgel', obdobi: 'základ starožitného vzoru', obtiznost: 2, paleta: 'pera',
      popis: 'Řídký hřeben protažený celou vanou tam a zpět vytáhne barvy do dlouhých per.', zdroj: UW,
      kroky: () => [podklad(1), hod(3, 7, 0.4, 'Temná zeleň.'), hod(2, 7, 0.42, 'Okr.'), hod(4, 6, 0.35, 'Oliva.'), hod(6, 6, 0.4, 'Slámová.'), hod(5, 2.6, 0.05, 'Pár kapek suříku.'), hod(1, 8, 0.8, 'Písková navrch.'), tamZpet(0, 20, 110, 'Hřeben tam a zpět napříč archem srovná barvy do pruhů.', { ostrost: 0.35 }), tamZpet(90, 50, 62, 'Řídký hřeben tam a zpět po celé délce vany, druhý průchod půlí první.', { ostrost: 0.12, ruka: 0.35 })] },

    { id: 'starozitny', nazev: 'Starožitný rovný', jinak: 'Antique straight', obdobi: 'nejméně od 17. století', obtiznost: 2, paleta: 'starozitny',
      popis: 'Pérový vzor a na něm sprška jemných světlých kapek.', zdroj: UW,
      kroky: () => podHreben(7.5).concat([tamZpet(90, 38, 300, 'Hřeben tam a zpět podél archu vytáhne pera.', { ostrost: 0.12, ruka: 0.6 }), hod(6, 1.2, 0.05, 'Sprška jemných kapek přes celou vanu.', { rozptyl: 0.55, rovnomernost: 0.3, protazeni: 0.12 })].map(k => (k.b === 6 ? Object.assign(k, { b: 5 }) : k))) },

    { id: 'zebra', nazev: 'Zebra', jinak: 'Zebra, Gezogener Achat', obdobi: 'konec 19. století', obtiznost: 2, paleta: 'zebra',
      popis: 'Učesané pruhy a na nich velké kulaté kapky, které zůstanou celé.', zdroj: UW,
      kroky: () => [podklad(5), hod(5, 6, 0.4, 'Krémová.'), hod(2, 7, 0.5, 'Karmín.'), hod(4, 6, 0.3, 'Žlutá.'), hod(3, 6, 0.35, 'Šedá.'), hod(1, 7.5, 0.6, 'Černá.'), tamZpet(0, 48, 190, 'Řídký hřeben tam a zpět napříč archem.', { ostrost: 0.22, ruka: 0.7 }), hod(6, 5, 0.24, 'Hnědá se vystříkne nakonec ve velkých kapkách.', { rozptyl: 0.55, rovnomernost: 0.3, protazeni: 0.08 })] },

    { id: 'nonpareil', nazev: 'Nonpareil', jinak: 'hřebenový papír; Nonpareil, Peigné droit, Kamm', obdobi: '19. století', obtiznost: 2, paleta: 'nonpareil',
      popis: 'Nejznámější knihařský vzor. Barvy se učešou tam a zpět a jednou napříč hřebenem s hroty po 2–3 mm.', zdroj: UW,
      kroky: () => nonpareilZaklad(90) },

    { id: 'holandsky', nazev: 'Starý holandský', jinak: 'Old Dutch', obdobi: 'do konce 18. století', obtiznost: 3, paleta: 'holandsky',
      popis: 'Blízký příbuzný nonpareilu a širokého hřebenu. Liší se hlavně rozestupem hrotů posledního hřebenu.', zdroj: UW,
      kroky: () => [podklad(4, 'Písková po celé hladině.'), hod(3, 11, 0.5, 'Modrá.', { rovnomernost: 1 }), hod(2, 11, 0.5, 'Zelená.', { rovnomernost: 1 }), hod(4, 9, 0.4, 'Písková ještě jednou.', { rovnomernost: 1 }), hod(1, 10, 0.4, 'Cihlová.', { rovnomernost: 1 }), tamZpet(0, 34, 150, 'Hřeben tam a zpět srovná barvy do pruhů.', { ostrost: 0.3 }), hreben(90, 4.8, 11.5, 'Hřeben jednou napříč.', { ostrost: 0.35, ruka: 0.3 })] },

    { id: 'siroky', nazev: 'Široký hřeben – oblouky', jinak: 'Wide comb, Arch, Peigne d’arc', obdobi: '18.–19. století', obtiznost: 2, paleta: 'siroky',
      popis: 'Po učesání tam a zpět projede vanou jednou řídký hřeben a prohne pruhy do oblouků.', zdroj: UW,
      kroky: () => [podklad(1), hod(3, 6, 0.16, 'Černá.'), hod(2, 6, 0.3, 'Růžová.'), hod(4, 5, 0.22, 'Cihlová.'), hod(5, 4.5, 0.15, 'Meruňková.'), hod(1, 9, 1.0, 'Krémová navrch.'), tamZpet(0, 26, 190, 'Hřeben tam a zpět napříč archem.', { ostrost: 0.45 }), hreben(90, 24, 46, 'Hřeben s mnohem řidšími hroty jednou podél archu.', { profil: 'jazyky', ostrost: 0.12, ruka: 0.3 })] },

    { id: 'dvojity', nazev: 'Dvojitý hřeben', jinak: 'Double comb, Double nonpareil', obdobi: '19. století', obtiznost: 3, paleta: 'nonpareil',
      popis: 'Hotový nonpareil se přejede ještě jednou řidším hřebenem. Jazýčky se seřadí do velkých oblouků.', zdroj: UW,
      kroky: () => nonpareilZaklad(0, 3.2).concat([hreben(90, 19, 26, 'Řidší hřeben ve stejném směru složí jazýčky do sloupců oblouků.', { ostrost: 0.35, ruka: 0.3 })]) },

    { id: 'kytice', nazev: 'Kytice', jinak: 'Bouquet, Peacock', obdobi: 'od konce 18. století', obtiznost: 3, paleta: 'kytice',
      popis: 'Nonpareil, kterým se protáhne hřeben se dvěma řadami zubů ve volných vlnách. Jazýčky se rozevřou do vějířků.', zdroj: UW,
      kroky: () => nonpareilZaklad(0, 3.4).concat([hreben(-90, 56, 34, 'Hřeben se dvěma řadami zubů ve vlnovce podél archu. Řady jdou proti sobě a uzavřou jednotlivé kytice.', { profil: 'brazda', ostrost: 0.8, rady: 2, ruka: 0.15, vlna: { a: 13.5, l: 68, f: 0 } })]) },

    { id: 'pavi', nazev: 'Paví oka', jinak: 'paví pera; Peacock, Pfauen, Queue de paon', obdobi: '19. století', obtiznost: 3, paleta: 'pavi',
      popis: 'Kamenný základ a na něm vlnovka dvouřadým hřebenem. Kapky se seřadí jako oka v pavím chvostu. Mnohé dílny základ nejdřív pročesávaly podél i napříč, oka jsou pak složená z tenkých proužků.', zdroj: UW,
      kroky: () => [podklad(1), hod(2, 5, 0.34, 'Karmín.'), hod(3, 4.4, 0.24, 'Okr.'), hod(4, 4.4, 0.2, 'Zelená.'), hod(5, 4.2, 0.22, 'Krémová.'), hod(1, 9, 1.0, 'Pomněnková navrch.', { rovnomernost: 0.8 }), hod(5, 1.8, 0.05, 'Drobný postřik krémovou.', { rovnomernost: 0.3 }), hod(3, 2, 0.035, 'Drobný postřik okrem.', { rovnomernost: 0.3 }), hreben(-90, 48, 44, 'Hřeben se dvěma řadami zubů ve volných vlnách podél archu.', { profil: 'brazda', ostrost: 0.5, rady: 2, ruka: 0.3, vlna: { a: 10.5, l: 50, f: 0 } })] },

    { id: 'hadovity', nazev: 'Hadovitý', jinak: 'Serpentine, Peigné serpentin, Waved', obdobi: 'polovina 19. století', obtiznost: 3, paleta: 'had',
      popis: 'Dvakrát učesaný základ se nakonec projede hřebenem v plynulé vlnovce, jako když leze had.', zdroj: UW,
      kroky: () => podHreben(8).concat([tamZpet(90, 22, 60, 'Hřeben tam a zpět podél archu.'), tamZpet(0, 22, 60, 'Totéž napříč archem.'), hreben(90, 15, 30, 'Hřeben jednou ve vlnovce.', { ostrost: 0.3, vlna: { a: 13, l: 78, f: 0 }, ruka: 0.3 })]) },

    { id: 'fontana', nazev: 'Fontána s víry', jinak: 'French curl on Fountain, Peigne fontaine', obdobi: '19. století', obtiznost: 3, paleta: 'fontana',
      popis: 'Hřeben tam a zpět promění kapky v trysky vody. Stylus pak do nich zatočí velké šneky.', zdroj: UW,
      kroky: (W, H) => [podklad(3, 'Petrolejová po celé hladině.'), hod(5, 5, 0.14, 'Bílá.'), hod(6, 5, 0.14, 'Černá.'), hod(1, 9, 0.85, 'Karmín.'), hod(2, 8, 0.55, 'Ocelová.'), hod(4, 4, 0.13, 'Okr.'), hreben(0, 11, 24, 'Hřeben tam a zpět napříč archem.', { zpet: true, ostrost: 0.3, ruka: 0.5 })].concat(mrizViru(W, H, 100, 24, -0.95, 'spirala', 'Stylus zatočí šneka. Bývá jich na archu jedna řada nebo dvě.')) },

    { id: 'viry', nazev: 'Francouzské víry', jinak: 'šnečí ulity; French curl, Snail, Escargot, Schnecken', obdobi: '18.–19. století', obtiznost: 2, paleta: 'vir',
      popis: 'Do kamenného vzoru se stylusem nebo řídkým hřebenem zatočí pravidelná řada šneků.', zdroj: UW,
      kroky: (W, H) => [podklad(2, 'Vínová po celé hladině.'), hod(3, 3.6, 0.34, 'Námořní modř.'), hod(4, 3.2, 0.2, 'Zelená.'), hod(1, 3.1, 0.8, 'Tělová vytvoří oblázky.', { rovnomernost: 0.85, rozptyl: 0.5 }), hod(3, 2.2, 0.07, 'Ještě trochu modré.', { rovnomernost: 0.3 }), hod(2, 1.6, 0.08, 'A trochu vínové.', { rovnomernost: 0.3 }), hod(1, 2.0, 0.28, 'Drobné kapky tělové.', { rovnomernost: 0.7 })].concat(mrizViru(W, H, 78, 23, 0.36, 'kotouc', 'Stylus opíše kruh a vtáhne barvy do šneka.')) },

    { id: 'virnonpareil', nazev: 'Víry na nonpareilu', jinak: 'French curl on Nonpareil', obdobi: '19. století', obtiznost: 3, paleta: 'nonpareil',
      popis: 'Nonpareil se šneky. Jemné jazýčky se kolem každého středu stočí do ulity.', zdroj: UW,
      kroky: (W, H) => nonpareilZaklad(90, 3.6).concat(mrizViru(W, H, 72, 14.5, -0.85, 'spirala', 'Stylus nebo hřeben s řídkými hroty zatočí šneky.')) },

    { id: 'placard', nazev: 'Placard', jinak: 'Placard, Drawn stone', obdobi: 'Francie, 1680–1740', obtiznost: 3, paleta: 'placard',
      popis: 'Velké skvrny na červeném podkladu, pár tahů stylusem a volný hák. Uhlazený nepořádek barokních předsádek.', zdroj: UW,
      kroky: (W, H, n) => { const z = [podklad(1), hod(1, 14, 1.5, 'Červený podklad po celé vaně.', { rovnomernost: 0.9 }), hod(0, 4.5, 0.18, 'Čirá voda se žlučí otevře ostrovy papíru.', { rovnomernost: 0.3 }), hod(2, 21, 0.5, 'Několik velkých břidlicových skvrn.', { rovnomernost: 0.9, rozptyl: 0.3 }), hod(3, 20, 0.36, 'Velké šedozelené skvrny.', { rovnomernost: 0.9, rozptyl: 0.3 }), hod(4, 11, 0.13, 'Žlutá do středu skvrn.', { rovnomernost: 0.8, rozptyl: 0.3 }), hod(0, 2.1, 0.07, 'Jemný postřik čirou vodou.', { rovnomernost: 0.2, rozptyl: 0.6 })];
        for (let i = 0; i < Math.max(2, Math.round(W * H / 9000)); i++) { const x = W * (0.12 + 0.76 * n()), y = H * (0.12 + 0.76 * n()), u = n() * 6.28, R = 13 + 9 * n(), zn = n() < 0.5 ? -1 : 1, b = []; for (let j = 0; j <= 22; j++) { const q = j / 22; if (q < 0.45) b.push([x + Math.cos(u) * (q / 0.45 - 1) * 55, y + Math.sin(u) * (q / 0.45 - 1) * 55]); else { const v = (q - 0.45) / 0.55 * 4.2 * zn, ux = Math.cos(u), uy = Math.sin(u); b.push([x + ux * R * Math.sin(Math.abs(v)) - uy * zn * R * (1 - Math.cos(v)), y + uy * R * Math.sin(Math.abs(v)) + ux * zn * R * (1 - Math.cos(v))]); } } z.push({ t: 'stylus', r: 5.5, body: b.map(c => c.map(v => Math.round(v * 10) / 10)), popis: 'Tah stylusem zakončený hákem protáhne skvrny do slz.' }); }
        return z; } },

    { id: 'suminagasi', nazev: 'Suminagaši', jinak: '墨流し – plovoucí tuš', obdobi: 'Japonsko, doložené od 12. století', obtiznost: 1, paleta: 'sumi', papir: { barva: '#f5f1e4', zrno: 0.55 },
      popis: 'Na čistou vodu se střídavě dotýká štětec s tuší a štětec s čirým rozháněčem. Soustředné kruhy pak rozfouká dech.', zdroj: 'https://en.wikipedia.org/wiki/Paper_marbling',
      kroky: (W, H, n) => { const z = [], m = Math.max(3, Math.round(W * H / 5200)); for (let i = 0; i < m; i++) z.push({ t: 'prstence', x: Math.round(W * (0.15 + 0.7 * ((i * 0.618 + n() * 0.15) % 1))), y: Math.round(H * (0.1 + 0.8 * (i + 0.5) / m)), r: 4, pocet: 18, b: [1, 2, 1, 3, 1, 5][i % 6], b2: 0, pomer: 2.4, popis: 'Střídavě kapka tuše a kapka čirého rozháněče do téhož místa. Kruhy rostou.' }); z.push({ t: 'vlneni', sila: 17, velikost: 160, zmeny: 5, popis: 'Dech, vějíř nebo vlas kruhy zvlní.' }); return z; } },

    { id: 'battal', nazev: 'Battal ebru', jinak: 'Battal', obdobi: 'Turecko, základní a nejstarší druh', obtiznost: 1, paleta: 'battal',
      popis: 'Základní turecké ebru: barvy s volskou žlučí nastříkané štětcem, žádné další nástroje.', zdroj: 'https://tr.wikipedia.org/wiki/Ebru',
      kroky: () => [hod(2, 6.5, 0.55, 'Černá.'), hod(0, 5, 0.35, 'Čirá voda se žlučí otevře bílé cesty.'), hod(1, 9, 0.95, 'Cihlová.', { rovnomernost: 0.6 }), hod(3, 4.6, 0.32, 'Tyrkysová.', { rovnomernost: 0.35, protazeni: 0.15 }), hod(4, 3.8, 0.27, 'Žlutá navrch.', { rovnomernost: 0.35, protazeni: 0.12 })] },

    { id: 'gelgit', nazev: 'Gel-git s jemným hřebenem', jinak: 'Gelgit, Taraklı ebru', obdobi: 'Turecko', obtiznost: 2, paleta: 'gelgit',
      popis: 'Gel-git je doslova „přijď, odejdi“: jehlou se táhne tam a zase zpátky. Přes to jde jemný hřeben (tarak).', zdroj: 'https://tr.wikipedia.org/wiki/Ebru',
      kroky: () => podHreben(8).concat([tamZpet(0, 22, 120, 'Gel-git napříč archem.', { ostrost: 0.4 }), tamZpet(90, 27, 17, 'Gel-git podél archu, mělčeji – pruhy se zalomí do cikcaku.', { profil: 'jaffer', ostrost: 0.1 }), hreben(90, 4.2, 9.5, 'Jemný hřeben podél archu.', { ostrost: 0.35 })]) },

    { id: 'sal', nazev: 'Šál', jinak: 'Şal, Taraklı şal ebru', obdobi: 'Turecko', obtiznost: 3, paleta: 'sal',
      popis: 'Učesaný vzor se překreslí velkými táhlými esíčky, jako když se vlní látka šálu.', zdroj: 'https://tr.wikipedia.org/wiki/Ebru',
      kroky: () => podHreben(10).map(k => (k.b === 1 && k.t === 'hod' ? Object.assign({}, k, { b: 6 }) : k)).concat([hod(1, 6, 0.16, 'Trochu růžové.'), tamZpet(0, 24, 90, 'Gel-git napříč archem.', { ostrost: 0.4 }), hreben(90, 5, 13, 'Jemný hřeben podél archu.', { ostrost: 0.35 }), hreben(90, 46, 30, 'Jehlou se táhnou velká esíčka, vždy stejným směrem.', { profil: 'brazda', ostrost: 0.25, ruka: 0.6, vlna: { a: 15, l: 150, f: 20 } })]) },

    { id: 'hatip', nazev: 'Hatip – srdce', jinak: 'Hatip ebru, Yürek', obdobi: 'Turecko, 18. století (Hatip Mehmed Efendi, † 1773)', obtiznost: 2, paleta: 'hatip',
      popis: 'Na světlý battal se v pravidelné mřížce kápnou soustředné kapky a jehla z nich jedním tahem vytáhne srdce.', zdroj: 'https://tr.wikipedia.org/wiki/Ebru',
      kroky: (W, H, n) => { const z = [podklad(4), hod(5, 6, 0.35, 'Tmavší šalvěj.'), hod(4, 8, 0.6, 'Světlá šalvěj.'), hod(1, 10, 0.75, 'Šalvějový podklad zůstane tlumený, aby motiv vynikl.', { rovnomernost: 0.7 })], rid = Math.max(1, Math.sqrt(W * H / 230000)), sl = Math.max(2, Math.round(W / 36 / rid)), ra = Math.max(2, Math.round(H / 32 / rid)), kr = v => Math.round(v * 10) / 10;
        for (let j = 0; j < ra; j++) for (let i = 0; i < sl; i++) { const x = (i + (j % 2 ? 0.7 : 0.3)) * W / sl, y = (j + 0.45) * H / ra; for (const [b, r] of [[3, 6.2], [2, 5.2], [3, 1.9]]) z.push({ t: 'kapka', x: kr(x), y: kr(y), r, b, popis: 'Soustředné kapky jehlou.' }); }
        const kapky = z.filter(k => k.t === 'kapka');       // pozdější kapky odsunou dřívější – jehla musí mířit na jejich dnešní místo
        for (let j = 0; j < ra; j++) for (let i = 0; i < sl; i++) { let x = (i + (j % 2 ? 0.7 : 0.3)) * W / sl, y = (j + 0.45) * H / ra; for (const q of kapky.slice(3 * (j * sl + i) + 3)) { const dx = x - q.x, dy = y - q.y, m = Math.sqrt(1 + q.r * q.r / (dx * dx + dy * dy)); x = q.x + dx * m; y = q.y + dy * m; } const u = -0.75 + 0.12 * (n() - 0.5), c = Math.cos(u), s = -Math.sin(u) * -1; z.push({ t: 'stylus', r: 2.2, popis: 'Jeden tah jehlou středem udělá srdce.', body: [[kr(x + c * 15), kr(y + s * 15)], [kr(x - c * 17), kr(y - s * 17)]] }); }
        return z; } },

    { id: 'lale', nazev: 'Tulipán', jinak: 'Lale ebru, Çiçekli ebru', obdobi: 'Turecko, 20. století (Necmeddin Okyay)', obtiznost: 3, paleta: 'lale',
      popis: 'Květinové ebru: na klidném podkladu se z několika kapek jehlou vytáhne stonek, listy a květ.', zdroj: 'https://en.wikipedia.org/wiki/Paper_marbling',
      kroky: (W, H) => tulipan(W, H) },
  ];

  /* druhá vrstva na hotový papír: čirá voda se žlučí nechá velké kusy hladiny holé, první vzor jimi prosvítá */
  const DRUHE = [
    { id: 'zilky', nazev: 'Síť žilek', kroky: () => [hod(1, 7, 0.75, 'Barva druhé vrstvy.'), hod(2, 5, 0.3, 'Druhá barva.'), hod(0, 5.5, 1.5, 'Hodně čiré vody se žlučí stáhne barvy do sítě žilek.', { rovnomernost: 0.7, rozptyl: 0.5 }), hod(0, 2.4, 0.35, 'Jemnější čirá sprška.', { rovnomernost: 0.4 })] },
    { id: 'ostrovy', nazev: 'Velké ostrovy', kroky: () => [hod(1, 13, 0.3, 'Několik velkých skvrn.', { rovnomernost: 0.8, rozptyl: 0.5 }), hod(3, 5, 0.06, 'Menší skvrny jiné barvy.', { rovnomernost: 0.3 }), hod(0, 3, 0.06, 'Čirá voda v nich otevře oka.', { rovnomernost: 0.2 })] },
    { id: 'spruska', nazev: 'Jemná sprška', kroky: () => [hod(1, 1.6, 0.09, 'Sprška drobných kapek.', { rovnomernost: 0.4, rozptyl: 0.6 }), hod(3, 1.1, 0.03, 'Druhá, ještě jemnější.', { rovnomernost: 0.3, rozptyl: 0.6 })] },
    { id: 'pruhy', nazev: 'Učesané pruhy', kroky: () => [hod(1, 8, 0.45, 'Barva druhé vrstvy.'), hod(0, 9, 0.9, 'Čirá voda ji roztlačí.', { rovnomernost: 0.8 }), hod(3, 6, 0.1, 'Trochu druhé barvy.'), tamZpet(90, 26, 120, 'Hřeben tam a zpět podél archu.', { ostrost: 0.35 }), hreben(0, 14, 22, 'Hřeben jednou napříč.', { ostrost: 0.3 })] },
    { id: 'kruhy', nazev: 'Kruhy suminagaši', kroky: (W, H, n) => { const m = Math.max(2, Math.round(W * H / 14000)), z = []; for (let i = 0; i < m; i++) z.push({ t: 'prstence', x: Math.round(W * (0.12 + 0.76 * ((i * 0.618 + 0.3 + n() * 0.12) % 1))), y: Math.round(H * (0.1 + 0.8 * (i + 0.5) / m)), r: 3.2, pocet: 13, b: 1 + i % 2, b2: 0, pomer: 3.2, popis: 'Střídavě kapka barvy a kapka čiré vody.' }); z.push({ t: 'vlneni', sila: 10, velikost: 130, zmeny: 3, popis: 'Dech kruhy zvlní.' }); return z; } },
  ];

  function mrizViru(W, H, roztec, r, otacky, profil, popis) {
    const sl = Math.max(1, Math.round(W / roztec)), ra = Math.max(1, Math.round(H / roztec)), v = [];
    for (let j = 0; j < ra; j++) for (let i = 0; i < sl; i++) v.push({ t: 'vir', x: Math.round((i + 0.5) * W / sl * 10) / 10, y: Math.round((j + 0.5) * H / ra * 10) / 10, r, otacky, profil, popis });
    return v;
  }

  function tulipan(W, H) {
    const S = Math.min(W / 130, H / 175), cx = W / 2, cy = H * 0.5, X = x => Math.round((cx + x * S) * 10) / 10, Y = y => Math.round((cy + y * S) * 10) / 10, z = [];
    z.push(podklad(5, 'Světlá po celé hladině, zůstanou z ní žilky.'), hod(1, 12, 1.5, 'Klidný podklad z jedné barvy.', { rovnomernost: 0.95, rozptyl: 0.35 }), hod(1, 9, 1.6, 'Ještě jednou táž barva, žilky se ztenčí.', { rovnomernost: 0.9 }));
    const kap = (x, y, r, b, popis) => z.push({ t: 'kapka', x: X(x), y: Y(y), r: Math.round(r * S * 10) / 10, b, popis }), tah = (r, popis, ...b) => z.push({ t: 'stylus', r: Math.round(r * S * 10) / 10, popis, body: b.map(([x, y]) => [X(x), Y(y)]) });
    kap(-9.5, 44, 7, 2, 'Zelená kapka na levý list.'); kap(9.5, 40, 7, 2, 'Zelená kapka na pravý list.');
    tah(3.6, 'List se jehlou vytáhne vzhůru.', [-6, 53], [-10, 42], [-17, 26], [-19, 4]); tah(3.6, 'Pravý list.', [6, 50], [10, 38], [17, 22], [19, -2]);
    tah(2.6, 'Pata listu se zatáhne ke stonku.', [-11, 44], [-5, 55], [0, 66]); tah(2.6, 'Totéž vpravo.', [11, 40], [5, 52], [0, 66]);
    z.push({ t: 'linka', b: 2, r: Math.round(1.1 * S * 100) / 100, body: Array.from({ length: 20 }, (_, i) => [X(0.9 * Math.sin((60 - i * 5) / 14)), Y(61 - i * 5)]), popis: 'Hustá řada drobných zelených kapek se slije do stonku.' });
    kap(0, -36, 14.5, 3, 'Velká červená kapka na květ.'); 
    tah(4.2, 'Levý okvětní lístek.', [-8, -36], [-10, -52], [-13, -70]); tah(4.2, 'Pravý okvětní lístek.', [8, -36], [10, -52], [13, -70]);
    tah(3.2, 'Prostřední lístek.', [0, -38], [0, -54], [0, -68]);
    tah(3.0, 'Zářez mezi lístky shora dolů.', [-6.5, -66], [-5.5, -52], [-4, -42]); tah(3.0, 'Druhý zářez.', [6.5, -66], [5.5, -52], [4, -42]);
    return z;
  }

  /* hotový projekt podle receptu pro daný arch */
  function projekt(id, o) {
    o = o || {}; const r = RECEPTY.find(x => x.id === id) || RECEPTY[0], P = PALETY[o.paleta || r.paleta], W = o.sirka || 210, H = o.vyska || 297, seed = o.seed === undefined ? 7 : o.seed;
    let a = (seed * 7919 + 13) >>> 0; const n = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return (a >>> 8) / 16777216; }; n(); n();
    return { format: 'mramorovani', verze: 1, nazev: r.nazev, recept: r.id, sirka: W, vyska: H, seed, dlazdice: !!o.dlazdice,
      papir: Object.assign({ barva: P.papir, zrno: 0.5, prenos: 'zadny', sila: 0.5, uhel: 35, krok: 11 }, r.papir || {}), paleta: paleta(o.paleta || r.paleta, r.prisady), kroky: r.kroky(W, H, n) };
  }
  const paleta = (id, prisady) => [{ nazev: 'čirá voda se žlučí', barva: '', prisada: 'cira' }].concat(PALETY[id].barvy.map((b, i) => ({ nazev: b.nazev, barva: b.barva, prisada: (prisady && prisady[i + 1]) || '' })));

  return { PALETY, DRUHE, seznam: RECEPTY, projekt, paleta, UW };
});
