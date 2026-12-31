/* ============================================================
   Erbovní dílna – galerie_data.js
   Smyšlené příklady: žádný nepatří skutečnému rodu ani obci.
   Příklad = { nazev, stit, popis } – erb z něj postaví rozbor popisu,
   takže galerie je zároveň zkouškou rozboru (_test/erby_test.js).
   ============================================================ */
(function (kam) {
  'use strict';
  const PRIKLADY = [
    { nazev: 'Lev na modré', stit: 'spanelsky', popis: 'V modrém štítě zlatý dvouocasý lev s červenou zbrojí. Na štítě kolčí přilba s modro-zlatou točenicí a přikryvadly. V klenotu rostoucí dvouocasý lev jako ve štítě mezi modrým a zlatým orlím křídlem. Heslo „Nikdy naprázdno“.' },
    { nazev: 'Páni z Havraního Tisu', stit: 'goticky', popis: 'Ve stříbrném štítě černý havran s červenou zbrojí a zlatým prstenem. Na štítě kbelíková přilba s černo-stříbrnou točenicí a přikryvadly. V klenotu havran jako ve štítě.' },
    { nazev: 'Cech hodinářů z Tikotova', stit: 'renesancni', popis: 'V červeném štítě pod zlatou hlavou se třemi modrými osmihrotými hvězdami zlaté palečné kolo. Na štítě kolčí přilba se zlatou korunkou a červeno-zlatými přikryvadly. V klenotu stříbrná sova. Heslo „Čas měříme všem stejně“.' },
    { nazev: 'Městečko Trojvěží', stit: 'spanelsky', popis: 'V červeném štítě nad zelenou obloukovou patou stříbrný hrad se dvěma věžemi s modrými střechami.' },
    { nazev: 'Rybáři od Tří tůní', stit: 'kolci', popis: 'V modrém štítě stříbrné vlnité břevno, provázené třemi (2, 1) zlatými rybami.' },
    { nazev: 'Včelařský spolek Medná stráň', stit: 'francouzsky', popis: 'V zeleném štítě zlatá krokev, provázená třemi (2, 1) zlatými včelami se stříbrnými křídly.' },
    { nazev: 'Bratři z Dubiny', stit: 'goticky', popis: 'Kosmo dělený štít. V horním zlatém poli černá kančí hlava s červenou zbrojí. V dolním zeleném poli zlatá dubová ratolest. Na štítě kbelíková přilba s černo-zlatými přikryvadly. V klenotu kančí hlava jako ve štítě.' },
    { nazev: 'Ves Lipová Mez', stit: 'spanelsky', popis: 'Ve stříbrno-zeleně polceném štítě vykořeněná lípa opačných tinktur.' },
    { nazev: 'Rod Sedmihvězdných', stit: 'kolci', popis: 'V černém štítě sedm zlatých hvězd do kruhu. Na štítě mřížková přilba se zlatou korunkou a černo-zlatými přikryvadly. V klenotu pět černo-zlatých pštrosích per.' },
    { nazev: 'Přístav Kotviště', stit: 'spanelsky', popis: 'Dělený štít. V horním modrém poli zlatá plachetní loď se stříbrnou plachtou a červenou vlajkou. V dolním stříbrném poli dvě modré kotvy.' },
    { nazev: 'Rod z Dračí rokle', stit: 'goticky', popis: 'Ve zlatém štítě zelený drak s červenou zbrojí. Na štítě kolčí přilba se zeleno-zlatou točenicí a přikryvadly. V klenotu rostoucí drak jako ve štítě mezi zeleným a zlatým buvolím rohem. Heslo „Oheň hlídá zlato“.' },
    { nazev: 'Spojené panství', stit: 'spanelsky', popis: 'Čtvrcený štít. V prvním a čtvrtém červeném poli stříbrný jednorožec se zlatým rohem. Ve druhém a třetím zlatém poli černá orlice s červenou zbrojí. V modrém středním štítku zlatá lilie. Na štítě mřížková přilba se zlatou korunkou a červeno-stříbrnými přikryvadly. V klenotu rostoucí jednorožec jako ve štítě.' },
    { nazev: 'Šermířská škola U Dvou čepelí', stit: 'renesancni', popis: 'V červeno-černě polceném štítě dva zkřížené stříbrné meče se zlatým jílcem. Heslo „Rozvaha tne nejhloub“.' },
    { nazev: 'Mlýn Pod Jezem', stit: 'spanelsky', popis: 'V modrém štítě pod stříbrnou vlnitou hlavou zlaté mlýnské kolo.' },
    { nazev: 'Permonická Huť', stit: 'spanelsky', popis: 'V zeleném štítě stříbrný hrot, na něm černý zkřížený mlátek a želízko, provázený dvěma zlatými jedlemi.' },
    { nazev: 'Klášter Tichých růží', stit: 'ovalny', popis: 'V modrém, zlatými hvězdami posetém štítě stříbrná růže se zlatým semeníkem a zelenými kališními lístky.' },
    { nazev: 'Hermelínová paní', stit: 'routovy', popis: 'V hermelínovém štítě červené srdce.' },
    { nazev: 'Pohraniční stráž', stit: 'goticky', popis: 'V černém, zlatě lemovaném štítě stříbrná kvádrovaná věž, provázená nahoře zlatým stoupajícím půlměsícem a zlatou hvězdou.' },
    { nazev: 'Potulní pištci', stit: 'kolci', popis: 'V purpurovém štítě zlatá lyra se stříbrnými strunami. Na štítě kolčí přilba s purpurovo-zlatou točenicí a přikryvadly. V klenotu zlatý kohout s červenou zbrojí a červeným hřebínkem a lalokem. Heslo „Kdo hraje, nezlobí“.' },
    { nazev: 'Ovčí vršek', stit: 'spanelsky', popis: 'V modrém štítě nad zelenou obloukovou patou stříbrný kráčející beran se zlatou zbrojí a zlatými rohy, provázený nahoře zlatým sluncem s tváří.' },
    { nazev: 'Dědictví dvou řek', stit: 'spanelsky', popis: 'Vlnitě kosmo dělený štít. V horním stříbrném poli zelený jetelový trojlist. V dolním modrém poli stříbrná plovoucí labuť se zlatým zobákem.' },
    { nazev: 'Šachový spolek Rošáda', stit: 'ctvercovy', popis: 'Polcený štít. Pravé pole stříbrno-černě šachované. V levém červeném poli zlatý kůň ve skoku.' },
    { nazev: 'Dva rody z Podlesí', stit: 'spanelsky', popis: 'Dva štíty vedle sebe. První erb: Ve zlatém štítě zelený doleva obrácený jelen ve skoku s červenou zbrojí. Druhý erb: V červeném štítě tři (2, 1) stříbrné lipové listy. Společně: Nad oběma štíty zlatá koruna s pěti listy. Štítonoši dva zlatí lvi s červenou zbrojí, na zeleném trávníku. Heslo „Spolu dál“.' },
    { nazev: 'Panství Čtyři vrchy', stit: 'spanelsky', popis: 'Čtvrcený štít. V prvním modrém poli zlatá hvězda. Druhé pole polcené: v pravém zlatém poli černá kvádrovaná věž; v levém červeném poli stříbrný vztyčený klíč. Ve třetím stříbrném poli zelená jedle. Ve čtvrtém modrém poli zlatý obilný snop. Ve stříbrném středním štítku červená růže se zlatým semeníkem a zelenými kališními lístky. Na štítě zlatá koruna se třemi listy. Štítonoši vpravo stříbrný gryf se zlatou zbrojí, vlevo černý kůň ve skoku, na zlaté arabesce.' },
    { nazev: 'Mladší větev z Havranova', stit: 'goticky', popis: 'Ve zlatém štítě pod červeným turnajským límcem se třemi laloky černý havran. Štít obtočený zlatým řetězem se zavěšeným modrým tlapatým křížem.' },
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = PRIKLADY;
  kam.ERBY_GALERIE = PRIKLADY;
})(typeof globalThis !== 'undefined' ? globalThis : this);
