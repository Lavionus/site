/* Otisky prstů – výuková stránka: texty s doloženými zdroji. Obrázky dodá worker (všechny jsou uměle vytvořené). */
(function () {
  'use strict';
  const K = OTISKY_KRESBA;
  const VZORY = [
    ['oblouk', 'Linie vejdou z jedné strany, uprostřed se zvednou a vyjdou na druhé. Nemá deltu ani jádro.'],
    ['klenuty', 'Uprostřed se linie prudce vztyčí. Delta leží přímo pod jádrem, takže mezi nimi není co počítat.'],
    ['smycka_l', 'Linie vejdou zleva, obtočí jádro a vrátí se na levou stranu. Delta je na opačné straně, tedy vpravo.'],
    ['smycka_p', 'Zrcadlově: linie se vracejí doprava a delta je vlevo.'],
    ['zavit', 'Aspoň jedna linie udělá celý oběh kolem středu. Delty jsou dvě, po stranách.'],
    ['kapsa', 'Vypadá jako smyčka, ale linie u jádra se zavírají do malé kapsy. Druhá delta je těsně pod ní.'],
    ['dvojita', 'Dvě smyčky se do sebe zaklesnou jako písmeno S. Každá má své jádro, delty jsou dvě.']
  ];
  const MARKANTY = [
    ['ukonceni', 'Linie začne nebo skončí. Který konec je začátek, záleží na směru čtení, proto se tu berou jako jeden druh.'],
    ['vidlice', 'Jedna linie se rozdělí na dvě.'],
    ['ocko', 'Linie se rozdělí a brzy zase spojí, takže uzavře malou plochu.'],
    ['hacek', 'Z linie odbočí krátká větev a hned skončí.'],
    ['mustek', 'Krátká šikmá spojka mezi dvěma sousedními liniemi.'],
    ['carka', 'Krátký samostatný kousek linie mezi dvěma průběžnými.'],
    ['bod', 'Kousek linie tak krátký, že vypadá jako tečka. Pozor na smítka nečistoty.'],
    ['trojita', 'Linie se v jednom místě rozdělí na tři. Vzácná, ve cvičeních je na čtvrté úrovni.'],
    ['krizeni', 'Dvě linie se v jednom místě protnou do písmene X. Také vzácné, na čtvrté úrovni.']
  ];
  const SKODY = [
    ['jizva', 'Jizva', 'Pruh bez linií. Linie u něj končí a obě strany jsou proti sobě posunuté.'],
    ['vraska', 'Vrásky', 'Úzké světlé rýhy napříč liniemi. Linie za nimi pokračují. Přibývají s věkem.'],
    ['oter', 'Opotřebení', 'Sedřené hřebeny, třeba u zedníků. Linie se trhají, ale kůže doroste do stejného obrazce.']
  ];
  const STRED = { jizva: { x: 236, y: 345, rx: 130, ry: 130, u: 0 }, vraska: { x: 240, y: 310, rx: 130, ry: 130, u: 0 }, oter: { x: 202, y: 175, rx: 130, ry: 130, u: 0 } };      // kde to na výukovém prstu je
  const ZDROJE = [
    ['Policie ČR: Shoda otisků prstů osob', 'odpověď na žádost o informace, 10. 3. 2023', 'https://policie.gov.cz/clanek/shoda-otisku-prstu-osob.aspx', 'Počty 10, 7 až 9 a méně než 7 znaků, 60 až 120 markantů na otisku. Portál policie byl při ověřování mimo provoz, text je z archivní kopie na web.archive.org.'],
    ['J. Kothánek: Kriminalistika V, Daktyloskopie', 'učební podklad', 'http://www.uai.tode.cz/stud_mat/Kriminalistika/KRIMINALISTIKA4.pdf', 'Tři zákonitosti daktyloskopie, české názvy vzorů a markantů.'],
    ['M. Jelínek: Daktyloskopie', 'diplomová práce, Právnická fakulta UK, 2012', 'https://dspace.cuni.cz/bitstream/handle/20.500.11956/65286/DPTX_2012_1_11220_0_282105_0_129572.pdf', 'Třídění stop podle počtu markantů a Locardova pravidla.'],
    ['FBI: The Science of Fingerprints', 'učebnice', 'https://www.crime-scene-investigator.net/fbiscienceoffingerprints.html', 'Určení vzorů, delta, jádro a pravidla počítání linií.'],
    ['Wilson, Candela, Watson: Neural Network Fingerprint Classification', 'NIST', 'https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=906486', 'Podíly vzorů z více než 222 milionů otisků.'],
    ['Ulery a kol.: Accuracy and reliability of forensic latent fingerprint decisions', 'PNAS, 2011', 'https://theiai.org/docs/FBI_BlackBox.pdf', 'Chybovost expertů při pokusu se známou pravdou.'],
    ['OIG: A Review of the FBI’s Handling of the Brandon Mayfield Case', 'ministerstvo spravedlnosti USA, 2006, závěr', 'https://oig.justice.gov/sites/default/files/legacy/special/s0601/Chapter7.pdf', 'Rozbor mylné identifikace.'],
    ['IAI Standardization II Committee', 'zpráva z 30. 9. 2010, příloha C s přehledem států', 'https://www.ojp.gov/pdffiles1/nij/grants/233980.pdf', 'V přehledu je u České republiky uvedeno 10 bodů, u řady zemí 12, jinde počet stanovený není.'],
    ['A. Kisel: Fast Fingerprint Image Synthesis', 'KTU', 'https://www.isd.ktu.lt/it2010/material/Proceedings/1_AI_13.pdf', 'Obvyklá rozteč linií 9 bodů při 500 dpi, tedy 0,46 mm.'],
    ['A. Kaderová: Kriminalistické metody identifikačního zkoumání osob v kontextu trestního práva', 'diplomová práce, Právnická fakulta ZČU, 2012', 'https://naos-be.zcu.cz/server/api/core/bitstreams/252ee963-2d48-41b0-bcab-a2d64f0e3b5a/content', 'Tatáž trojice 10, 7 až 9 a méně než 7 znaků v praxi Policie ČR.'],
    ['L. Semera: Daktyloskopie, historie, současnost a budoucnost', 'diplomová práce, Právnická fakulta UK, 2015', 'https://dspace.cuni.cz/bitstream/handle/20.500.11956/66042/DPTX_2013_1_11220_0_281952_0_142897.pdf?sequence=1', 'Kdy poranění zanechá jizvu a co dělá s otiskem stáří.'],
    ['The Fingerprint Sourcebook, kapitola 2 (A. V. Maceo)', 'National Institute of Justice', 'https://www.ojp.gov/pdffiles1/nij/225320.pdf', 'Vznik, trvalost a jedinečnost jizev a jejich použití při porovnání.'],
    ['Latent Print Examination and Human Factors', 'NIST a NIJ, 2012', 'https://tsapps.nist.gov/publication/get_pdf.cfm?pub_id=910745', 'Kroky ACE-V, zápis změn po pohledu na kontrolní otisk (doporučení 3.2), meze závěru (3.7), slepé ověření.'],
    ['SWGFAST: Standard for the Documentation of ACE-V', '2012', 'https://www.nist.gov/document/swgfaststandard-documentation-ace-v20121124pdf', 'Rozbor má být zapsaný před porovnáním, závěr před ověřením.'],
    ['Ulery a kol.: Repeatability and Reproducibility of Decisions by Latent Fingerprint Examiners', 'PLoS ONE, 2012', 'https://journals.plos.org/plosone/article?id=10.1371%2Fjournal.pone.0032800', 'Jak často examinátor po měsících rozhodne stejně.'],
    ['Razavi, Reed, Wohlleb: Descriptive Statistics of Fingerprints from the Files of NYSIIS', 'zpráva pro ministerstvo spravedlnosti USA', 'https://www.ojp.gov/pdffiles1/nij/grants/12313.pdf', 'Tabulka 17: vzory na jednotlivých prstech v evropských souborech, 29 mužských a 14 ženských.']
  ];
  const htm = `
<section><h2>Než začnete</h2>
<p class="uvodni">Všechny otisky na této stránce vytvořil program. Nepatří žádné osobě a stránka neumí načíst ani porovnat cizí otisk. Slouží k výuce a tréninku oka.</p>
<p>Daktyloskopie se opírá o tři zákonitosti: obrazce papilárních linií jsou individuální, relativně neměnné a relativně neodstranitelné. Linie jsou vyvýšené hřebeny kůže, na jejichž vrcholu ústí póry potních žláz. Právě pot a maz zanechávají stopu.</p></section>
<section><h2>Sedm vzorů</h2>
<p>Vzor poznáte podle počtu a polohy <b class="bDelta">delt</b> (místo, kde se linie rozbíhají do tří směrů) a <b class="bJadro">jader</b> (střed nejvnitřnějšího ohybu). Vzor sám osobu neurčí. Stačí ale k tomu, aby se otisk vyloučil.</p>
<div class="galerie" id="vyVzory">${VZORY.map(([t, p]) => `<figure><canvas data-vzor="${t}" width="210" height="280"></canvas><figcaption><b>${K.TYPY[t].nazev}</b><span>${p}</span></figcaption></figure>`).join('')}</div>
<p>Jak často se vzory vyskytují: smyčky dohromady 65,5 %, závity 27,9 %, oblouk 3,7 % a klenutý oblouk 2,9 %. Podíly spočítal americký NIST z více než 222 milionů otisků. České učebnice používají i názvy oblouček, klička a vír, pro střední kapsu centrální jádro a pro dvojitou smyčku dvojklička.</p>
<p><button type="button" class="tl hlavni-tl" data-cvic="vzor">Procvičit vzory</button></p></section>
<section><h2>Markanty</h2>
<p>Markant je místo, kde linie změní svůj běh. Celý otisk jich mívá 60 až 120. Na jejich druhu, poloze a směru stojí porovnání dvou otisků.</p>
<div class="galerie mala" id="vyMark">${MARKANTY.map(([d, p]) => `<figure><canvas data-druh="${d}" width="186" height="186"></canvas><figcaption><b>${K.DRUHY[d].nazev}</b><span>${p}</span></figcaption></figure>`).join('')}</div>
<p>Názvosloví není jednotné: slovo ostrůvek jedni používají pro očko, jiní pro krátkou čárku nebo bod. Stránka se mu proto vyhýbá.</p>
<p><button type="button" class="tl hlavni-tl" data-cvic="markanty">Procvičit markanty</button></p></section>
<section><h2>Počítání linií</h2>
<p>U smyčky se mezi deltu a jádro položí úsečka a spočítají se linie, které ji protnou nebo se jí dotknou. Delta a jádro se nepočítají. Když úsečka prochází očkem, počítají se obě jeho strany. Dva lidé se mohou lišit o jednu linii podle toho, kam přesně body položí. Cvičení proto uznává rozdíl jedné linie.</p>
<p><button type="button" class="tl hlavni-tl" data-cvic="linie">Procvičit počítání</button></p></section>
<section><h2>Poškozený prst</h2>
<div class="galerie" id="vySkody">${SKODY.map(([d, n, p]) => `<figure><canvas data-skoda="${d}" width="210" height="210"></canvas><figcaption><b>${n}</b><span>${p}</span></figcaption></figure>`).join('')}</div>
<p>Povrchové odřeniny nic trvalého nezanechají, linie dorostou stejné. Hlubší rána, která zasáhne škáru, zanechá jizvu. Linie u ní končí a bývají stažené k ní. Tyhle konce nejsou markanty, se kterými se člověk narodil, a ve starším otisku téhož prstu chybějí.</p>
<p>Zahojená jizva je ale trvalá a jedinečná. Když je na stopě i na otisku, při porovnání pomáhá. Když je jen na stopě, může být otisk starší než zranění.</p>
<p>Ve cvičeních je poškozený prst čtvrtá úroveň. Program počítá, které markanty zmizely a které konce vznikly navíc, a po vyhodnocení je vyznačí. Do deseti markantů se konce u jizvy nepočítají.</p></section>
<section><h2>Jak se porovnává stopa</h2>
<p>Postup se označuje ACE-V podle anglických slov analysis, comparison, evaluation a verification.</p>
<ol><li><b>Rozbor stopy.</b> Nejdřív jen stopa, bez pohledu na kontrolní otisk. Je dost čitelná? Které markanty jsou jisté? Rozbor se zapíše a uzavře.</li>
<li><b>Porovnání.</b> Vyjděte od výrazné skupiny dvou nebo tří markantů a hledejte ji v kontrolním otisku. Pak postupujte po liniích k dalšímu a počítejte linie mezi nimi. Co ve stopě najdete až teď, zapište zvlášť.</li>
<li><b>Vyhodnocení.</b> Zvažte shody i rozdíly. Jeden nevysvětlitelný rozdíl váží víc než řada podobností.</li>
<li><b>Ověření.</b> Druhý znalec posoudí stopu znovu. Při slepém ověření nezná závěr prvního.</li></ol>
<p>Dva obrazy téhož prstu nikdy nejsou stejné. Kůže se protáhne, přítlak rozšíří linie, část chybí. Tyto rozdíly jsou vysvětlitelné. Poloha markantů a jejich pořadí podél linií se ale nemění. Druh se v nejasném místě určuje hůř: vidlice s přerušeným ramenem vypadá ve stopě jako ukončení. Při porovnání proto stránka druh nehodnotí.</p>
<p>Americká pracovní skupina NIST a NIJ (2012) doporučuje brát opatrně každou změnu rozboru, ke které došlo až po pohledu na kontrolní otisk, a zapsat, že vznikla později. Cvičení ACE-V proto rozbor zamkne a doplněné značky počítá zvlášť.</p>
<p><button type="button" class="tl hlavni-tl" data-cvic="acev">Vyzkoušet celý postup</button></p></section>
<section><h2>Který prst a která ruka</h2>
<p>Většina smyček ústí k malíku, říká se jim ulnární. Na otisku pravé ruky leží malík vpravo, takže taková smyčka ústí doprava, na otisku levé ruky doleva. Smyčky k palci, radiální, jsou vzácné a bývají hlavně na ukazováku.</p>
<p>Ze smyčky se proto dá odhadnout ruka. Podle evropských souborů, které shrnuli Razavi, Reed a Wohlleb, vychází odhad správně asi v 94 případech ze 100, když každý prst zanechá stopu stejně často. Závity a oblouky o ruce skoro nic neřeknou a prst neurčí žádný vzor. Rozhodne až porovnání markantů s kartou.</p>
<p><button type="button" class="tl hlavni-tl" data-cvic="karta">Hledat prst na kartě</button></p></section>
<section><h2>Česká praxe</h2>
<table><thead><tr><th>Čitelné znaky ve stopě</th><th>Označení</th><th>K čemu stačí</th></tr></thead><tbody>
<tr><td>10 a více</td><td>upotřebitelná</td><td>individuální identifikace osoby</td></tr>
<tr><td>7 až 9</td><td>částečně upotřebitelná</td><td>osobu lze vyloučit, nebo říct, že stopu mohla zanechat</td></tr>
<tr><td>méně než 7</td><td>neupotřebitelná</td><td>k porovnání se nehodí</td></tr></tbody></table>
<p>Tak to popsala Policie ČR v odpovědi z 10. března 2023 a stejná čísla uvádějí práce z roku 2012. Je to zvyklost oboru, která vznikla historicky. Zákon počet nestanoví. Jestli se praxe od března 2023 změnila, se nám ověřit nepodařilo.</p>
<p>Jinde to mají jinak. V přehledu mezinárodní asociace IAI z roku 2010 žádá řada zemí 12 bodů a jiné číslo vůbec nestanovují a nechávají rozhodnutí na posouzení znalce. Od té doby se mohl údaj u jednotlivých zemí změnit.</p></section>
<section><h2>Omyly a nejistota</h2>
<p>V pokusu se známou pravdou (Ulery a kolegové, 2011) udělalo 169 examinátorů 6 mylných ztotožnění při 4 083 porovnáních cizích otisků se stopou, kterou sami uznali za vhodnou k identifikaci. To je 0,1 %. Naopak správný otisk mylně vyloučili v 7,5 % případů. Aspoň jednou se to stalo 85 % examinátorů.</p>
<p>Tíž autoři dali 72 examinátorům po sedmi měsících posoudit tytéž dvojice znovu. Zopakovali 89,1 % ztotožnění a 90,1 % vyloučení. Kdo rozhodoval jednou tak a podruhé jinak, nemusel se zmýlit, často šlo o hraniční stopy. Ukazuje to ale, že závěr závisí i na tom, kdo a kdy rozhoduje.</p>
<p>Závěr shoda proto neznamená, že byli vyloučeni všichni ostatní lidé na světě. Tak se o něm podle stejné pracovní skupiny NIST a NIJ mluvit nemá.</p>
<p>V roce 2004 ztotožnila FBI stopu z Madridu s americkým advokátem Brandonem Mayfieldem. Stopa patřila někomu jinému. Podle vyšetřovací zprávy se shodovalo až deset bodů a examinátoři si nejasná místa stopy dokreslovali podle toho, co viděli v jeho otisku. Mayfield strávil dva týdny ve vazbě.</p>
<ul><li>Nejdřív označte markanty ve stopě, teprve potom se dívejte na kontrolní otisk.</li><li>Nehledejte jen shody. Ptejte se, co by tu mělo být a není.</li><li>Neprůkazné je platný závěr, ne selhání.</li><li>Na cizím otisku se vždy najde pár markantů, které náhodou sednou. Stránka po vyhodnocení ukáže, kolik jich bylo.</li></ul></section>
<section><h2>V čem se cvičení liší od expertizy</h2>
<ul><li>Program zná pravdu. Znalec ji nezná nikdy.</li><li>Otisky mají skutečnou rozteč linií, póry i markanty, ale chybějí jim bradavice, nemoci kůže a vedlejší tenké linie. Jizvy, vrásky a opotřebení jsou jen na čtvrté úrovni a jsou zjednodušené.</li><li>Čitelnost markantu tu určuje výpočet. Člověk by hranici vedl jinde.</li><li>Jádro a delta se kladou na nejbližší linii, pravidla učebnic jsou podrobnější.</li><li>Expertizu dělá akreditované pracoviště a její závěr ověřuje další znalec. Výsledky odsud nic nedokazují.</li></ul>
<p>Modelový případ a další nástroje jsou ve <button type="button" class="odkaz" data-otevri="vysetrovani.html">Vyšetřovací laboratoři</button>. Zajištěné stopy eviduje <button type="button" class="odkaz" data-otevri="evidence_log.html">Evidenční deník důkazů</button>.</p></section>
<section><h2>Zdroje</h2><p>Ověřeno 31. 12. 2026.</p>
<ul class="zdroje">${ZDROJE.map(([n, c, u, p]) => `<li><a href="${u}" target="_blank" rel="noopener">${n}</a> <span>(${c})</span><br><span>${p}</span></li>`).join('')}</ul></section>`;

  let hotovo = false;
  function ukaz(box, pocitej) {
    if (hotovo) return; hotovo = true; box.innerHTML = htm;
    const kresli = (cv, O, vrstva) => { const x = cv.getContext('2d'), k = OTISKY_KRESBA.obraz(O), s = Math.min(cv.width / O.w, cv.height / O.h), ox = (cv.width - O.w * s) / 2, oy = (cv.height - O.h * s) / 2; x.fillStyle = '#f6f6f6'; x.fillRect(0, 0, cv.width, cv.height); x.imageSmoothingQuality = 'high'; x.drawImage(k, ox, oy, O.w * s, O.h * s); vrstva(x, (a, b) => [ox + a * s * O.meritko, oy + b * s * O.meritko]); cv.classList.add('hotovo'); };
    const cisla = { oblouk: 7, klenuty: 8, smycka_l: 11, smycka_p: 7, zavit: 8, kapsa: 5, dvojita: 27 };
    box.querySelectorAll('canvas').forEach(cv => { cv.width *= 2; cv.height *= 2; });
    box.querySelectorAll('[data-vzor]').forEach(cv => pocitej('otisk', { predloha: { typ: cv.dataset.vzor, seed: cisla[cv.dataset.vzor], slozene: 4 }, otisk: { seed: 3, meritko: 2, sum: 0.25 } }).then(O => kresli(cv, O, (x, p) => { O.jadra.forEach(b => K.jadro(x, ...p(b.x, b.y), 1.6)); O.delty.forEach(b => K.delta(x, ...p(b.x, b.y), 1.6)); })).catch(() => {}));
    const po = { jizva: { jizvy: 1 }, vraska: { vrasky: 3 }, oter: { oter: 0.9 } }; box.querySelectorAll('[data-skoda]').forEach(cv => pocitej('otisk', { predloha: { typ: 'smycka_p', seed: 7, slozene: 4, skody: po[cv.dataset.skoda] }, otisk: { seed: 3, meritko: 3, sum: 0.25, w: 190, h: 190, stred: true, dotyk: STRED[cv.dataset.skoda] } }).then(O => kresli(cv, O, () => {})).catch(() => {}));
    box.querySelectorAll('[data-druh]').forEach(cv => pocitej('ukazka', { druh: cv.dataset.druh }).then(O => O && kresli(cv, O, () => {})).catch(() => {}));
  }
  window.OTISKY_VYUKA = { ukaz, VZORY, MARKANTY, ZDROJE };
})();
