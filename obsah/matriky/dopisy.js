/* Žádosti, dopisy a výlet do archivu – texty bez DOM (prohlížeč: window.MATRIKY_DOPISY, node: require).
   Zákonná ustanovení: 301/2000 Sb. ve znění od 20. 11. 2026, 499/2004 Sb. ve znění od 20. 11. 2026 (§ 34–38 se od 1. 1. 2027 nemění). */
(function (koren) {
'use strict';
const uzel = typeof module !== 'undefined' && module.exports;
const D = uzel ? require('./data.js') : koren.MATRIKY_DATA, M = uzel ? require('./jadro.js') : koren.MATRIKY;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* pole formuláře: klíč → [popisek, ukázka] */
const POLE = {
  jmeno: ['Vaše jméno', ''], naroz: ['Vaše datum narození', ''], adresa: ['Vaše adresa', ''], kontakt: ['Telefon nebo e-mail', ''],
  adresat: ['Komu píšete (název a adresa)', ''], osoba: ['Koho hledáte', 'Josef Kalina'], kdy: ['Kdy se to stalo', 'asi 1811'], misto: ['Obec, číslo domu, farnost', 'Lipová Lhotka 12'],
  kniha: ['Fond a signatura', 'Sbírka matrik, sign. N 4'], den: ['Den návštěvy', '14. 1. 2027'], strana: ['Strana, folio nebo snímek', 's. 41'], utvar: ['Pluk nebo jiný útvar', 'pěší pluk č. 75'],
  zmocnenec: ['Zmocněnec: jméno, datum narození, adresa', ''], vztah: ['Váš vztah k té osobě', 'pravnuk'],
};
const UDALOSTI = { N: ['narození nebo křtu', 'die Geburt oder Taufe', 'Geburt oder Taufe'], O: ['oddání', 'die Trauung', 'Trauung'], Z: ['úmrtí', 'den Tod', 'Tod'] };

/* sestav(x) dostane x(klíč) = vyplněný text nebo viditelné prázdné místo; vrací { hlava: bool, vec, odstavce, jazyk } */
const DOPISY = {
  archiv: { nazev: 'Dotaz archivu na knihu', kdy: 'Matriku na internetu nevidíte a nevíte, jestli ji archiv má.', pole: ['adresat', 'osoba', 'kdy', 'misto'], udalost: true,
    sestav: (x, u) => ({ vec: 'Dotaz na uložení matriky', odstavce: [`Dobrý den,`, `hledám zápis o ${UDALOSTI[u][0]}: ${x('osoba')}, ${x('kdy')}, ${x('misto')}.`, `Prosím o sdělení, zda matriku z této doby a místa máte uloženou, jakou má signaturu a zda je přístupná na internetu nebo v badatelně. Pokud ji ještě nemáte, budu vděčný(á) za informaci, který matriční úřad ji vede.`, 'Zápis si vyhledám sám (sama), o rešerši tímto nežádám.', 'Děkuji za odpověď.'] }) },
  objednavka: { nazev: 'Objednání do badatelny', kdy: 'Jedete do archivu. Knihy a spisy se nosí ze skladu, objednávají se dopředu.', pole: ['adresat', 'den', 'kniha', 'misto'],
    sestav: x => ({ vec: 'Objednávka archiválií ke studiu', odstavce: ['Dobrý den,', `rád(a) bych navštívil(a) badatelnu dne ${x('den')} a prosím o přípravu těchto archiválií:`, `${x('kniha')}, ${x('misto')}.`, 'Účel studia: soukromý, dějiny rodiny.', 'Prosím o potvrzení, že budou v ten den k dispozici, případně zda se předkládají jen v kopii.', 'Děkuji.'] }) },
  kopie: { nazev: 'Žádost o kopii zápisu', kdy: 'Zápis jste našli v badatelně nebo v knize, která není na internetu.', pole: ['adresat', 'kniha', 'strana', 'osoba'],
    sestav: x => ({ vec: 'Žádost o kopii archiválie', odstavce: ['Dobrý den,', `prosím o digitální kopii: ${x('kniha')}, ${x('strana')} (zápis: ${x('osoba')}).`, 'Kopii potřebuji pro soukromé studium dějin rodiny. Prosím nejdřív o sdělení ceny podle ceníku archivu a způsobu platby.', 'Děkuji.'] }) },
  fara: { nazev: 'Dopis na faru', kdy: 'Hledáte kroniku, hrob nebo zprávy o rodině, které v matrikách nejsou.', pole: ['adresat', 'osoba', 'kdy', 'misto'],
    sestav: x => ({ vec: 'Prosba o radu při pátrání po předcích', odstavce: ['Dobrý den,', `pátrám po své rodině, která žila ve vaší farnosti: ${x('osoba')}, ${x('kdy')}, ${x('misto')}. Matriky jsem hledal(a) ve státním archivu.`, 'Chci se zeptat, zda se na faře dochovala farní kronika, hřbitovní kniha nebo jiné zápisy z té doby a zda by do nich bylo možné nahlédnout. Pomůže mi i kontakt na místního kronikáře nebo pamětníka.', 'Rád(a) přijedu v době, která se vám hodí, a případné náklady uhradím.', 'Děkuji za váš čas.'] }) },
  vojak: { nazev: 'Dotaz na vojáka', kdy: 'Předek sloužil v armádě nebo padl. Píše se Vojenskému historickému archivu.', pole: ['adresat', 'osoba', 'kdy', 'misto', 'utvar', 'vztah'], adresat: 'Vojenský ústřední archiv – Vojenský historický archiv, Praha',
    sestav: x => ({ vec: 'Dotaz na vojenské záznamy předka', odstavce: ['Dobrý den,', 'prosím o sdělení, zda máte dochované vojenské záznamy k této osobě:', `Jméno: ${x('osoba')}`, `Narozen: ${x('kdy')}, ${x('misto')}`, `Útvar: ${x('utvar')}`, `Můj vztah k němu: ${x('vztah')}`, 'Prosím také o informaci, jakým způsobem lze do záznamů nahlédnout nebo získat jejich kopie a kolik stojí.', 'Děkuji.'] }) },
  moc: { nazev: 'Plná moc k matrice', kdy: 'Zápis je ještě chráněný a na úřad jde místo oprávněného někdo jiný.', pole: ['zmocnenec', 'osoba', 'vztah'], udalost: true, bezAdresata: true,
    sestav: (x, u) => ({ vec: 'Plná moc', odstavce: [`Já, ${x('jmeno')}, narozen(a) ${x('naroz')}, bytem ${x('adresa')},`, `zmocňuji tímto: ${x('zmocnenec')},`, `aby za mě podle § 25 zákona č. 301/2000 Sb., o matrikách, nahlédl(a) do zápisu o ${UDALOSTI[u][0]} osoby ${x('osoba')}, pořídil(a) si z něj výpisy a převzal(a) doslovný výpis nebo matriční doklad.`, `Můj vztah k této osobě: ${x('vztah')}.`, 'Plná moc platí pro toto jedno vyřízení.'], podpis: 'úředně ověřený podpis zmocnitele' }) },
  nemecky: { nazev: 'Dopis do ciziny německy', kdy: 'Rodina přišla z Rakouska nebo Německa, případně tam odešla.', pole: ['adresat', 'osoba', 'kdy', 'misto'], udalost: true, jazyk: 'de',
    preklad: 'Dobrý den, zkoumám dějiny své rodiny a hledám tento zápis (jméno, datum, místo). Prosím o sdělení, zda se příslušná matrika nachází u vás, zda do ní lze nahlédnout nebo zda už je na internetu. Pokud se zápis dochoval, prosím o jeho kopii nebo opis. Napište mi prosím předem, jaké budou poplatky. Děkuji za vaši námahu. S přátelským pozdravem',
    sestav: (x, u) => ({ vec: 'Anfrage zur Familienforschung', odstavce: ['Sehr geehrte Damen und Herren,', `ich erforsche die Geschichte meiner Familie und suche den Eintrag über ${UDALOSTI[u][1]} der folgenden Person:`, `Name: ${x('osoba')}`, `Datum oder Jahr: ${x('kdy')}`, `Ort: ${x('misto')}`, 'Könnten Sie mir bitte mitteilen, ob sich das betreffende Kirchenbuch bei Ihnen befindet, ob man es einsehen kann oder ob es bereits im Internet zugänglich ist?', 'Falls der Eintrag erhalten ist, bitte ich um eine Kopie oder eine Abschrift. Bitte teilen Sie mir vorab mit, welche Gebühren anfallen.', 'Vielen Dank für Ihre Mühe.', 'Mit freundlichen Grüßen'] }) },
};
const OTAZKY_RODINE = [
  ['Vy sami', ['Celé jméno, rodné příjmení', 'Datum a místo narození', 'Datum a místo sňatku, s kým']],
  ['Vaši rodiče', ['Otec: jméno, datum a místo narození', 'Matka: jméno, rodné příjmení, datum a místo narození', 'Kdy a kde se brali', 'Čím se živili', 'Kdy a kde zemřeli, kde jsou pohřbeni']],
  ['Prarodiče', ['Z otcovy strany: jména, odkud byli', 'Z matčiny strany: jména, odkud byli', 'Jejich sourozenci a kam odešli']],
  ['Vzpomínky', ['Jak se u nás doma říkalo (dům, statek, přezdívka)', 'Sloužil někdo na vojně? U jakého útvaru?', 'Odešel někdo do ciziny?', 'Kdo má rodinné fotografie, listiny, modlitební knížky se zápisy?', 'Na koho dalšího se zeptat']],
];
/* → HTML dopisu; f = vyplněné hodnoty, dnes = '30. 12. 2026' (místo a den se podepisují rukou) */
function dopis(typ, f, udalost) {
  const t = DOPISY[typ], de = t.jazyk === 'de', x = k => { const v = String((f || {})[k] ?? '').trim(); return v ? esc(v).replace(/\n/g, '<br>') : `<span class="chybi">[${esc(POLE[k][0].toLowerCase())}]</span>`; }, o = t.sestav(x, UDALOSTI[udalost] ? udalost : 'N');
  const hlava = t.bezAdresata ? '' : `<p>${x('jmeno')}<br>${x('adresa')}<br>${x('kontakt')}</p><p>${(f || {}).adresat || !t.adresat ? x('adresat') : esc(t.adresat)}</p>`;
  const konec = o.podpis ? `<p>${de ? '' : 'V ................................ dne ....................'}</p><p style="margin-top:14mm">................................................<br>${esc(o.podpis)}</p>` : `${de ? '' : '<p>S pozdravem</p>'}<p>${x('jmeno')}</p>`;
  return `<div class="dopis" lang="${de ? 'de' : 'cs'}">${hlava}<p><b>${esc(o.vec)}</b></p>${o.odstavce.map(p => `<p>${p}</p>`).join('')}${konec}</div>`;
}
/* list s otázkami pro příbuzné, linky k ručnímu vyplnění */
const dotaznik = () => `<div class="dotaznik"><h1>Otázky pro příbuzné</h1><p>Napište, co si pamatujete. I „asi“ a „říkalo se“ pomůže; u odhadu udělejte otazník.</p>${OTAZKY_RODINE.map(([n, o]) => `<section><h2>${esc(n)}</h2>${o.map(q => `<div class="otazka"><span>${esc(q)}</span><i></i></div>`).join('')}</section>`).join('')}</div>`;

/* ---------- výlet do archivu ---------- */
const KROKY = [
  ['pred', 'Ověřte na webu archivu otevírací dobu a jestli je volné místo; přes svátky bývá zavřeno.'],
  ['pred', 'Zkontrolujte, že kniha není na internetu. Co má archiv jako kopii, to v originále předloží jen se svým souhlasem (§ 34 zákona o archivnictví).'],
  ['pred', 'Objednejte archiválie dopředu a počkejte na potvrzení.'],
  ['pred', 'Opište si signatury, ne jen názvy knih.'],
  ['sebou', 'Průkaz totožnosti. Vyplňuje se badatelský list a archiv může průkaz chtít (§ 35).'],
  ['sebou', 'U zápisů, které ještě nejsou volně přístupné, doklady o příbuzenství nebo plná moc s ověřeným podpisem.'],
  ['sebou', 'Tužka, papír, nabitý telefon nebo fotoaparát. Pravidla focení určuje badatelský řád archivu, zeptejte se předem.'],
  ['sebou', 'Lupa a vytištěný deník: víte, co už jste prošli.'],
  ['misto', 'U každého nálezu zapište archiv, fond, signaturu a stranu. Zapište i knihy, kde nic nebylo.'],
  ['misto', 'Vyfoťte celou stránku i hřbet nebo štítek knihy.'],
  ['misto', 'Vyhledejte rejstřík na konci knihy nebo ve zvláštním svazku.'],
];
const ODDILY = { pred: 'Než pojedete', sebou: 'S sebou', misto: 'Na místě' };
/* tabulky bez prototypu: klíč „constructor“ ze souboru nebo z úložiště v nich není */
for (const o of [DOPISY, UDALOSTI, POLE]) Object.setPrototypeOf(o, null);
const PRAZDNY = () => ({ v: 1, archiv: '', den: '', pozn: '', hotovo: Object.create(null), vlastni: [] });
const platnyDen = t => { const d = M.naDen(t); return !!d && M.K.platneDatum(d.r, d.m, d.d, 'greg'); };
function normalizujVylet(x) {
  const n = PRAZDNY(); if (!x || typeof x !== 'object' || Array.isArray(x)) return n; const s = (v, m) => (typeof v === 'string' ? v.slice(0, m) : '');
  n.archiv = typeof x.archiv === 'string' && D.ARCHIVY[x.archiv] ? x.archiv : ''; n.den = typeof x.den === 'string' && platnyDen(x.den) ? x.den : ''; n.pozn = s(x.pozn, 5000);
  if (x.hotovo && typeof x.hotovo === 'object') for (const k of Object.keys(x.hotovo).slice(0, 500)) if (x.hotovo[k] === true) n.hotovo[k.slice(0, 60)] = true;
  if (Array.isArray(x.vlastni)) n.vlastni = x.vlastni.filter(v => v && typeof v.t === 'string' && v.t.trim()).slice(0, 100).map((v, i) => ({ id: s(v.id, 40) || 'v' + i, t: v.t.slice(0, 300) })); return n;
}
/* plánovaná hledání pro archiv: přesně určená, a zvlášť ta, u nichž archiv chybí */
function planVyletu(p, archiv) { const v = p.hledani.filter(h => h.vysledek === 'planovano'); return { sem: v.filter(h => h.archiv === archiv), bez: v.filter(h => !h.archiv) }; }
const api = { POLE, UDALOSTI, DOPISY, OTAZKY_RODINE, dopis, dotaznik, KROKY, ODDILY, PRAZDNY, normalizujVylet, planVyletu };
if (uzel) module.exports = api; else koren.MATRIKY_DOPISY = api;
})(typeof window !== 'undefined' ? window : globalThis);
