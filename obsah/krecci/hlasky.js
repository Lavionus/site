/* Hadí komando – hlášky komentátora a hadů. Černý humor: nabušení hadi plní
   testosteronu, nemilosrdný komentář. {jmeno}, {t}, {n}, {zbran} se dosadí.
   Výběr se v ui.js neopakuje (pamatuje si poslední hlášky každé kategorie).
   Překlady v i18n/en/krecci.js. */
(function (global) {
  'use strict';
  global.KRECCI_HLASKY = {
    // bublina nad hadem na začátku tahu
    tah: ['Kdo má chuť umřít?', 'Dneska se bude pohřbívat.', 'Mám plán. Zahrnuje výbuchy.', 'Vítr? Ten mě nezajímá.',
      'Vylez, ty plazivej šmejde.', 'Cítíš ten testosteron?', 'Moje svaly mají svaly.', 'Psal jsem závěť. Vaši.',
      'Šupiny z oceli, srdce z kamene.', 'Kdo uteče, ten… stejně umře.', 'Rozdáváme díry zdarma.', 'Bicepsy? Já jsem jeden velkej biceps.',
      'Snídaně šampionů: střelný prach.', 'Jed mám v žilách. Brzo ho budeš mít ty.', 'Dneska nikdo nesvlíká kůži dobrovolně.',
      'Čas na trochu chirurgie.', 'Udělám z vás pásek k hodinkám.', 'Kdo chce autogram? Vyrytý granátem.', 'Neboj, bude to rychlý. Možná.',
      'Mám hlad. Po vítězství.', 'Tohle bude stát za zápis do kroniky.', 'Kdo dělá ten hluk? Aha, to jsem já.', 'Trénoval jsem na tohle celý ráno.',
      'Moje máma by byla pyšná. A vystrašená.', 'Ještě jeden tah a jdu do posilovny.', 'Jsem had. Plazím se jen k vítězství.'],
    // bublina zasaženého (škoda ≥ 20)
    boli: ['Tohle si zapíšu.', 'Fakt vtipný.', 'Moje ledviny!', 'Kůže byla nová! Svlíkal jsem ji včera.', 'To si vypiješ.',
      'Kdo to sem pustil?', 'Pomsta bude studená.', 'Tohle bolelo i mou rodinu.', 'Můj jedovej zub!', 'Jen škrábnutí. Velký škrábnutí.',
      'Tohle jsou svaly, ne terč!', 'Neřeš, to se zahojí. Asi.', 'Jsem v pohodě. Nedívej se dolů.', 'Kdo mi rozbil šupiny?',
      'Hej! Tohle je značkovej ocas!', 'Dobře, teď jsem naštvanej.', 'Tohle bylo osobní.', 'Mám pojistku? Mám pojistku?',
      'Slyšel jsem ptáčky. Mrtvý ptáčky.', 'Moje čelenka! Je celá od krve.'],
    // bublina útočníka po zabití
    zabil: ['Jeden do hlíny.', 'Odpočívej v kouscích.', 'Skóre: já 1, ty nula.', 'Někdo zavolejte hrobníka.',
      'Nic osobního. Vlastně jo.', 'Hezky jsi letěl.', 'Další, prosím.', 'Z tebe bude kabelka.', 'Svlíkni si kůži naposled.',
      'Ani jsem se nezapotil.', 'Tohle půjde do sestřihu.', 'Řekni mámě, že jsem to nemyslel zle. Myslel.', 'Pohřeb platím já. Kecám.',
      'Ups. Kdo to uklidí?', 'Byl jsi dobrej. Ne dost dobrej.', 'Mám tě v zaměřovači i ve snech.'],
    // komentátor: smrt
    smrt: ['{jmeno} je teď na víc kusů.', '{jmeno} vypustil duši.', '{jmeno} skončil jako hnojivo.', '{jmeno} odešel na věčnou svačinu.',
      '{jmeno} už nebude dělat potíže.', '{jmeno} byl. Teď není.', '{jmeno} se rozpadl na šupiny a vzpomínky.', 'Z {jmeno} zbyl jen náhrobek a ostuda.',
      '{jmeno} si dal šlofíka. Navždy.', '{jmeno} se přestěhoval do hrobu.', '{jmeno} je oficiálně mimo provoz.', '{jmeno}: konec vysílání.',
      'Tady leží {jmeno}. Hodně kusů {jmeno}.', '{jmeno} odevzdal zbraně i vnitřnosti.', '{jmeno} ukončil kariéru. I život.',
      '{jmeno} si zahrál na mrtvýho. Moc přesvědčivě.'],
    utonul: '{jmeno} skončil {kde}.',
    pad: ['{jmeno} objevil gravitaci.', '{jmeno} zkusil létat. Neúspěšně.', 'Gravitace 1, {jmeno} 0.', '{jmeno} přistál obličejem.',
      '{jmeno} si ověřil, že země je tvrdá.', 'Hadi nemají křídla, {jmeno}.', '{jmeno} sestoupil. Rychle.', 'Bum. To byl {jmeno}.'],
    minul: ['Ta krajina ti nic neudělala.', 'Netrefil ani stodolu.', 'Nádherná díra do ničeho.', 'Přesnost úrovně „zavřené oči“.',
      'Vítr se směje.', 'Aspoň máš vykopaný hrob.', 'Zbytečná munice, zbytečný tah.', 'Terén děkuje za úpravu.', 'Krásná rána. Do prázdna.',
      'Nepřítel zívá.', 'Tak to byla ostuda na kvadrát.', 'Mířil jsi vůbec?', 'Munice není zadarmo, génie.', 'Strašák na ptáky by trefil víc.',
      'Zapisuju: nula zásahů, sto procent trapnosti.'],
    sam: ['{jmeno} trefil sám sebe. Potlesk.', 'Přátelská palba – nejpřátelštější oheň.', 'Sebepoškozování jako taktika. Odvážné.',
      'Nepřítel děkuje za pomoc.', '{jmeno} si ublížil víc, než by zvládl nepřítel.', '{jmeno}: když nemůžeš porazit ostatní, poraz sebe.',
      'Vlastní tým: „Díky, kámo.“', 'Tohle se ve výcviku neučí. Z dobrého důvodu.', '{jmeno} si spletl nepřítele se zrcadlem.'],
    velka: ['Brutální zásah za {n}!', 'Tohle bolelo až sem. {n} zdraví.', '{n} zdraví v jedné ráně. Hrobník tleská.',
      'Krásných {n}. Tohle se bude vyprávět.', 'Kritický zásah: {n}. Nemocnice hlásí plno.', '{n} zdraví pryč. Úplně pryč.'],
    dvoj: ['Dvojitá porážka! Hrobník nestíhá.', 'Dva jednou ranou. Ekonomické.', 'Dva hadi, jeden hrob. Úspora místa.'],
    masakr: ['Masakr! {n} mrtví jednou ranou.', '{n} mrtví. Tady se bude dlouho uklízet.', '{n} mrtvých. Někdo volejte armádu.'],
    cas: ['Čas vypršel. Přemýšlení se nevyplácí.', '{jmeno} čekal na inspiraci. Nepřišla.', '{jmeno} tu jen tak stál. Krásné.',
      '{jmeno} usnul ve stoje.', 'Hodiny tikaly, {jmeno} ne.'],
    preskok: ['{jmeno} se rozhodl nic nedělat. Odvážné.', '{jmeno} si dal pauzu. Uprostřed války.', '{jmeno} šetří munici. Na pohřeb.',
      'Pasivita v podání {jmeno}.'],
    zdravi: ['Lékárnička. Smrt se odkládá.', 'Obvazy a náplasti. Ještě to chvíli vydrží.', 'Trochu zdraví. Ať je co ztrácet.',
      'Zdravotník by se styděl, ale pomůže to.'],
    zbran: ['Dárek z nebe: {zbran}.', 'Někdo tu nechal {zbran}. Ideální.', 'Vánoce přišly dřív: {zbran}.', 'Nová hračka: {zbran}. Opatrně.'],
    bednaPada: ['Shoz zásob. Kdo dřív přijde, ten dřív umře.', 'Z nebe padá bedna. Zkus pro ni neumřít.',
      'Zásoby dorazily. Nebe je dneska štědré.', 'Bedna na padáku. Velmi přitažlivý terč.'],
    voda: ['Hladina stoupá. Kdo neumí plavat, má smůlu.', 'Voda stoupá. Pohřby budou rychlejší.', 'Stoupá hladina, klesá naděje.'],
    vzdal: ['{t} se vzdává. Jak ponižující.', '{t} mává bílým praporem. Smutný pohled.', '{t} to vzdává. Mámy jsou zklamané.'],
    vyhra: ['{t} vyhrává. Pozůstalí si mohou vyzvednout zbytky.', '{t} vyhrává. Ostatní jsou hnojivo.',
      '{t} vyhrává. Pivo platí poražení. Teda jejich dědicové.'],
    remiza: ['Remíza. Všichni mrtví. Krásný den.', 'Nikdo nepřežil. Ekologové jásají.'],
    vitez: ['Kdo další?', 'To bylo moc snadný.', 'Uklidit to nechám vám.', 'Hadí nadvláda.', 'Testosteron vítězí.',
      'Kde je moje medaile?', 'Jdu do posilovny. Oslavit to.'],
    petarda: ['Tohle nebude hezký.', 'Raději odejdu.', 'Kdo má sirky? Aha, já.', 'Pět vteřin. Utíkej, nebo se modli.'],
    // další situace
    nalet: ['Letectvo, máte práci.', 'Objednávka: pět pum, rychle.', 'Podívej se nahoru. Naposled.', 'Pošta z nebe!'],
    davka: ['Ratatata!', 'Pro každého jedna.', 'Sklízím úrodu.', 'Olovo zdarma!'],
    strelba: ['Tohle je pro tebe.', 'Pozdravuj!', 'Chyť!', 'Doručení na adresu.', 'S láskou.', 'Ochutnej tohle.'],
    lano: ['Tarzan je amatér.', 'Hadí akrobacie!', 'Houpající se had. To jste ještě neviděli.'],
    teleport: ['Puf. Kde to jsem?', 'Teleport. Šupiny mě brní.', 'Překvapení!'],
    barel: ['Benzín a hadi. Kombinace roku.', 'Sud řekl své poslední slovo.', 'Kdo dal benzín vedle výbuchu?'],
  };

  // další dávka hlášek (doplňuje kategorie výše a přidává zóny zásahu)
  const H = global.KRECCI_HLASKY;
  const PRIDAT = {
    hlava: ['Do hlavy! {jmeno} teď myslí ještě míň.', 'Přímo mezi oči.', '{jmeno} to schytal do palice.', 'Rána do hlavy. Mozek nebyl doma.',
      'Trefa do kebule. Bolí to i nás.', 'Čelenka nepomohla.', '{jmeno} má teď v hlavě větrání.', 'Zásah do hlavy. Naštěstí tam nic důležitého nebylo.',
      'Hlavička! Bez míče.', '{jmeno}: nová účesová kreace.', 'Přímo do lebky. Učebnicová trefa.'],
    hlavaBoli: ['Moje hlava!', 'Vidím hvězdičky. Vojenský.', 'Kdo zhasl?', 'Tohle byla moje lepší strana!', 'Kolik je dva a dva? Pět?',
      'Mami? Jsi to ty?', 'Kde jsem? Kdo jsem? Proč mě všechno bolí?'],
    telo: ['Přímo do bicepsu!', 'Zásah do šestibalíčku.', 'Rána do hrudi. Svaly to schytaly.', '{jmeno} dostal přes svaly.',
      'Do těla. Šupiny lítaly.', 'Trefa do břicha. Oběd zrušen.'],
    ocas: ['Trefa do ocasu. Ponižující.', '{jmeno} přišel o kus ocasu. Doroste. Možná.', 'Zásah do zadku. Tohle se ve zprávách neříká.',
      'Ocas je na pochodu sám.', '{jmeno} dostal do ocasu. Bude sedět bokem.'],
    tah: ['Kdo si objednal výprask?', 'Dneska je den na spálenou zem.', 'Nemám rád pondělky. A vás.', 'Tenhle tah věnuju mámě.',
      'Kdo mi sáhne na čelenku, ten umře.', 'Mám šupiny jako pancíř a ego jako tank.', 'Kafe? Ne. Krev nepřátel.',
      'Tohle je moje území. Všechno.', 'Plazím se, ale stylově.', 'Kdo nestřílí, ten nevyhrává.'],
    boli: ['Tohle byla moje nejlepší šupina!', 'Doktore, budu ještě hrát na kytaru?', 'Hlásím zranění. A pomstu.', 'Ani to nebolelo. Lžu.'],
    zabil: ['Hezkej let. Škoda přistání.', 'Další do sbírky.', 'Tomu se říká profesionalita.', 'Pošli pohlednici z pekla.'],
    smrt: ['{jmeno} už nemá žádnou zbraň. Ani tělo.', '{jmeno} odešel s velkým třeskem.', '{jmeno} si to nechal na příště. Žádné příště nebude.',
      'Pohřební služba hlásí: {jmeno}.', '{jmeno} – šupiny všude, důstojnost nikde.'],
    minul: ['Nádherný ohňostroj. Bez obětí.', 'Hlavně že to bouchlo.', 'Ta díra se bude hodit. Komu, nevíme.', 'Míření pro pokročilé: nepoužito.',
      'Nepřítel posílá díky za nové okno.'],
    pad: ['{jmeno} zkoušel parašutismus bez padáku.', '{jmeno} si dal sešup. Doslova.'],
  };
  for (const kl in PRIDAT) H[kl] = (H[kl] || []).concat(PRIDAT[kl]);
})(typeof window !== 'undefined' ? window : globalThis);
