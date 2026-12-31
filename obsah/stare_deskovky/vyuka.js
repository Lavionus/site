/* Staré deskové hry – výuka krok za krokem. Krok = pozice, úkol a kontrola tahu; správnost všech kroků hlídá _test/stare_deskovky_vyuka_test.js.
   s: pozice (chybí = pokračuje se z minulého kroku), v: volby hry, t: zadání, cil: co má tah splnit, ano/ne: komentář, odp: možné odpovědi soupeře (zahraje se první dovolená). */
(function (g) {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const M = uzel ? require('./mlyn.js') : g.STARE_MLYN, V = uzel ? require('./vrhcaby.js') : g.STARE_VRHCABY, T = uzel ? require('./tafl.js') : g.STARE_TAFL;
  const ZAC = '24:2 13:5 8:3 6:5', ML = { letani: true, zMlynu: true }, VR = { cil: 0, krychle: true, crawford: true, jacoby: false }, BR = { varianta: 'brandubh' };
  const LEKCE = [
    { id: 'mlyn1', hra: 'mlyn', nazev: 'První partie mlýna', volby: ML, kroky: [
      { s: { r: [9, 9], h: 0 }, t: 'Kameny se pokládají na průsečíky čar. Položte první kámen kamkoli.', cil: {}, ano: 'Nejsilnější místa jsou d6, f4, d2 a b4. Vedou z nich čtyři čáry, z rohu jen dvě.' },
      { s: { b: 'a7 d7', c: 'f4 d2', r: [7, 7], h: 0 }, t: 'Tři kameny na jedné čáře jsou mlýn. Zavřete ho a pak klepněte na černý kámen, který chcete vzít.', cil: { bere: 1 }, ano: 'Zavřený mlýn hned bere jeden kámen. Takhle se ve mlýně vyhrává.', ne: 'Mlýn nevznikl. Na horní čáře chybí kámen na g7.' },
      { s: { b: 'a7 f4', c: 'b2 d2', r: [7, 7], h: 0 }, t: 'Černý má dva kameny na čáře a třetí místo je volné. Nedovolte mu mlýn.', cil: { tah: ['f2'] }, ano: 'Mlýn na čáře b2, d2, f2 už černý nepostaví.', ne: 'Černý teď položí kámen na f2 a jeden vám vezme.' },
      { s: { b: 'a7 d7 b4', c: 'b2 d2 f2 e4', r: [6, 5], h: 0 }, t: 'Zavřete mlýn a zkuste, které kameny jdou vzít. Kámen, který sám stojí v mlýně, je chráněný.', cil: { bere: 1 }, ano: 'Vzít šel jen kámen e4. Ostatní chrání jejich vlastní mlýn, dokud má soupeř i jiné kameny.', ne: 'Mlýn zavřete na g7.' },
      { s: { b: 'a7 d7 g4 b2 e3', c: 'd6 b4 d2 f2 c5', h: 0 }, t: 'Všechny kameny už jsou na desce. Teď se posouvají po čáře na sousední průsečík. Zavřete mlýn posunem.', cil: { bere: 1 }, ano: 'Posun po čáře stačil.', ne: 'Podívejte se na horní čáru. Kámen g4 je hned pod g7.' },
      { s: { b: 'a7 d7 g7 b6 f6', c: 'b4 c4 d1 a1 e3 c3', h: 0 }, t: 'Bílý má nahoře zavřený mlýn. Najděte posun, který ho otevře a zároveň zavře jiný.', cil: { bere: 1 }, ano: 'Tomu se říká dvojitý mlýn. Kámen se příštím tahem vrátí a bere znovu.', ne: 'Zkuste střední kámen horní čáry posunout dolů mezi b6 a f6.', odp: ['e3-e4', 'c3-d3', 'c4-c5', 'd1-g1', 'b4-b2', 'a1-a4'] },
      { t: 'Černý na to nemá odpověď. Vraťte kámen a vezměte další.', cil: { bere: 1 }, ano: 'Kdo postaví dvojitý mlýn, bere každým tahem a skoro vždy vyhraje.', ne: 'Vraťte kámen z d6 zpátky na d7.' },
      { s: { b: 'a7 d7 f4', c: 'b6 d6 f2 e4 c3 e3', h: 0 }, t: 'Zbyly vám tři kameny, a tak smíte skákat kamkoli. Zavřete mlýn.', cil: { bere: 1 }, ano: 'Tři kameny nejsou prohra. Skákající hráč se dostane kamkoli jedním tahem.', ne: 'Třetí kámen skočí na g7, i když tam po čáře nedojde.' },
      { s: { b: 'a7 d7 g4 f4', c: 'b2 d2 c4', h: 0 }, t: 'Soupeř má poslední tři kameny. Jeden mu vezměte a je konec.', cil: { vyhra: 1 }, ano: 'Dva kameny na mlýn nestačí, partie je vyhraná. Vyhrává i ten, kdo soupeře zablokuje.', ne: 'Zavřete mlýn na horní čáře.' }] },
    { id: 'mlyn2', hra: 'mlyn', nazev: 'Jak ve mlýně vyhrávat', volby: ML, kroky: [
      { s: { b: 'a7 g4', c: 'd2 b4', r: [7, 7], h: 0 }, t: 'Jedna hrozba nestačí, soupeř ji zakryje. Položte kámen tak, abyste hrozili dvěma mlýny najednou.', cil: { hrozby: 2 }, ano: 'Hrozíte na d7 i na g1.', ne: 'Hledejte místo, kterým procházejí dvě čáry s vaším kamenem.', odp: ['d7'] },
      { t: 'Černý zakryl d7. Dokončete druhou hrozbu.', cil: { bere: 1 }, ano: 'Dvě hrozby najednou jsou ve mlýně nejčastější cesta ke kameni navíc.', ne: 'Mlýn se zavře na g1.' },
      { s: { b: 'b2 d2 f2 g7 c5', c: 'd1 a7 e4 b6 c4', h: 0 }, t: 'Mlýn bere, jen když se znovu zavře. Otevřete ho tak, aby do něj černý kámen z d1 nemohl vstoupit.', cil: { tah: ['b2-b4', 'f2-f4'] }, ano: 'K uvolněnému rohu se černý nedostane a příštím tahem berete.', ne: 'Mlýn buď zůstal zavřený, nebo se do něj černý dostane z d1. Posuňte krajní kámen.' },
      { s: { b: 'a4 d6 f4 d1 c3', c: 'a7 d7 g7 g4', h: 0 }, t: 'Vyhrát jde i bez braní. Vezměte černému poslední volné místo.', cil: { vyhra: 1 }, ano: 'Černý nemá kam táhnout a prohrál. Se třemi kameny by ovšem mohl skákat.', ne: 'Černý má jediný volný tah: z g4 na g1.' }] },
    { id: 'vrh1', hra: 'vrhcaby', nazev: 'První partie vrhcáb', volby: VR, kroky: [
      { s: { b: ZAC, c: ZAC, h: 0, k: [6, 5] }, t: 'Bílé kameny jdou od pole 24 k poli 1 a pak ven z desky. Padlo 6 a 5. Zahrajte obě čísla, klidně jedním kamenem, a tah potvrďte.', cil: {}, ano: 'Obvykle se tu hraje 24/13. Jeden ze dvou zadních kamenů uteče do bezpečí.' },
      { s: { b: ZAC, c: ZAC, h: 0, k: [3, 1] }, t: 'Na pole se dvěma vašimi kameny soupeř nesmí. Padlo 3 a 1, obsaďte takhle pole 5.', cil: { bod: 5 }, ano: 'Tah 8/5 6/5 je nejlepší začátek hry vůbec. Pole 5 soupeři překáží celou partii.', ne: 'Na pole 5 dojde kámen z pole 8 trojkou a z pole 6 jedničkou.' },
      { s: { b: ZAC, c: '24:1 18:1 13:5 8:3 6:5', h: 0, k: [6, 2] }, t: 'Černý nechal na vašem poli 7 osamělý kámen. Vyhoďte ho.', cil: { vyhodi: 1 }, ano: 'Kámen leží na baru. Černý ho musí nejdřív vrátit do hry, teprve pak smí táhnout jinými.', ne: 'Z pole 13 je to na pole 7 právě šest.' },
      { s: { b: '25:1 24:1 13:5 8:3 6:5', c: '24:2 13:4 8:3 6:4 4:2', h: 0, k: [4, 3] }, t: 'Teď máte na baru kámen vy. Padlo 4 a 3. Číslo 4 vede na pole 21, které drží soupeř, vejít tedy jde jen trojkou.', cil: {}, ano: 'Kámen vstoupil na pole 22 a čtyřku zahrál některý kámen po něm.' },
      { s: { b: ZAC, c: ZAC, h: 0, k: [2, 2] }, t: 'Stejná čísla se hrají čtyřikrát. Padly dvě dvojky, obsaďte dvěma kameny pole 4.', cil: { bod: 4 }, ano: 'Čtyři posuny najednou často rozhodnou partii.', ne: 'Dva kameny z pole 6 dojdou na pole 4 po jedné dvojce.' },
      { s: { b: '18:1 13:2 8:3 6:4 5:3 4:2', c: '24:1 13:4 8:3 6:5 5:2', h: 0, k: [5, 5] }, t: 'Osamělý kámen je terč. Padly dvě pětky. Zahrajte je tak, aby na desce žádný váš kámen nestál sám.', cil: { bezsam: 1 }, ano: 'Soupeř nemá co vyhodit.', ne: 'Některý kámen zůstal sám. Zkuste kámen z pole 18 dovést na 8 a dva z pole 13 taky na 8.' },
      { s: { b: '6:2 5:3 4:2 3:2 2:2 1:1', c: '6:3 5:3 4:2 3:2 2:2', h: 0, k: [6, 4] }, t: 'Všechny vaše kameny jsou doma, a tak se smějí vyvádět. Vyveďte oběma čísly po jednom.', cil: { ven: 2 }, ano: 'Vyhrává, kdo první vyvede všechny.', ne: 'Číslo 6 vyvede kámen z pole 6 a číslo 4 z pole 4.' },
      { s: { b: '6:3 5:3 4:3 3:3 2:2 1:1', c: '6:4 5:4 4:4 3:2 2:1', h: 0 }, t: 'V závodě vedete. Před hodem smíte navrhnout hru za dvojnásobek. Zdvojte.', cil: { dvoj: 1 }, ano: 'Soupeř buď přijme a hraje se o dva body, nebo se vzdá a zaplatí jeden.', ne: 'Házet se smí taky, ale s takovým náskokem na tom proděláte.' },
      { s: { b: '6:3 5:2 4:2 3:1', c: '6:2 5:2 4:2 3:2', h: 1, dv: 1 }, t: 'Tentokrát zdvojil černý. Přijmout se vyplatí, když máte šanci vyhrát aspoň zhruba 1 ze 4. Tady je o něco větší. Rozhodněte.', cil: { prijmi: 1 }, ano: 'Správně. A krychli teď držíte vy, takže další zdvojení smíte nabídnout jen vy.', ne: 'Odmítnutím ztratíte celý bod. Přijetím v průměru méně.' }] },
    { id: 'tafl1', hra: 'tafl', nazev: 'Král na útěku', volby: BR, kroky: [
      { s: { d: '...U.../...U.../...O.../UUOKOUU/...O.../...U.../...U...', h: 1 }, t: 'Hrajete za krále a jeho obránce. Všechny kameny chodí rovně o libovolný počet volných polí. Táhněte kterýmkoli obráncem.', cil: {}, ano: 'Šikmo se netáhne a kameny se nepřeskakují.' },
      { s: { d: '......./..OU.../......./...KO../......./.U...../..U..U.', h: 1 }, t: 'Kámen padne, když ho sevřete ze dvou protějších stran. Vezměte útočníka na d6.', cil: { padne: 1 }, ano: 'Obránci c6 a e6 ho sevřeli.', ne: 'Jeden obránce už na c6 stojí. Druhý patří na e6.' },
      { s: { d: '......./..O..../......./...K.../.U.U.../......./U.....U', h: 1 }, t: 'Vstoupit mezi dva soupeřovy kameny je bezpečné, zajímá jen ten, kdo sám táhl. Postavte obránce mezi oba útočníky na c3.', cil: { tah: ['c6-c3'] }, ano: 'Nic se nestalo. Útočníci by museli odejít a vrátit se.', ne: 'Obránce z c6 může jít rovně dolů až na c3.' },
      { s: { d: '..U..../......./.....U./......K/.O...../....U../U......', h: 1 }, t: 'Král vyhrává, když dojde do rohu. Cestu má volnou.', cil: { vyhra: 1 }, ano: 'Roh je cíl. Ostatní kameny do něj nesmějí.', ne: 'Ze sloupce g vede cesta nahoru na g7 i dolů na g1.' },
      { s: { d: '...U.../....U../..K..../.U...../....O../......U/...U...', h: 1 }, t: 'Jeden roh by útočníci zavřeli. Postavte krále na okraj, odkud vedou volné cesty do dvou rohů.', cil: { cesty: 2 }, ano: 'Útočníci mají jediný tah a zavřou jen jeden roh.', ne: 'Z takového místa král do dvou rohů najednou nedojde. Zkuste levý okraj.' },
      { s: { d: '..U..../....U../K....U./......./....O../......./U..U...', h: 0 }, t: 'Teď hrajete za útočníky. Král na a5 hrozí útěkem do rohu a7. Zastavte ho.', cil: { cesty: 0 }, ano: 'Roh je pro tuhle chvíli zavřený.', ne: 'Král má do rohu pořád volno. Postavte mu do cesty kámen na a6.' },
      { s: { d: '......./...U.../......./......./.UK...U/......./...U...', h: 0 }, t: 'Mimo trůn krále zajmou dva útočníci z protějších stran. Jeden už stojí na b3. Zajměte ho.', cil: { vyhra: 1 }, ano: 'Král je zajatý a útočníci vyhráli.', ne: 'Druhý útočník patří na d3.' },
      { s: { d: '......./......./...U.../..UKU../......./...U.../O......', h: 0 }, t: 'Na trůnu ho musejí obklopit čtyři. Tři už stojí.', cil: { vyhra: 1 }, ano: 'Obklíčený král na trůnu nemá kam ustoupit.', ne: 'Zbývá pole d3.' }] },
  ];
  const cesty = (s) => { const W = T.varianta(s), k = s.d.indexOf(3); return T.tahyZ(W, s.d, k).filter(na => W.rohy ? W.rohyPole.includes(na) : W.okraj[na]).length; };
  /* splnil tah u ze stavu a do stavu b úkol kroku? */
  function splnil(hra, cil, a, u, b) {
    const h = a.naTahu, c = cil || {};
    if (c.tah && !c.tah.some(t => (hra === 'mlyn' ? M.zapisTahu(u, a.volby.druh) : hra === 'tafl' ? T.zapisTahu(a, u, []) : '').startsWith(t))) return false;
    if (c.bere && !(u.ber >= 0)) return false;
    if (c.vyhra && !(b.vysledek && b.vysledek.vitez === h)) return false;
    if (c.hrozby) { const W = M.varianta(b); if (W.MASKY.filter(m => M.bitu(b.d[h] & m) === 2 && !(b.d[1 - h] & m)).length < c.hrozby) return false; }
    if (c.padne && !(b.padli && b.padli.length)) return false;
    if (c.cesty !== undefined) { const n = cesty(b); if (c.cesty ? n < c.cesty : n > 0) return false; }
    if (c.dvoj && u.t !== 'dvoj') return false; if (c.prijmi && u.t !== 'prijmi') return false;
    if (hra === 'vrhcaby' && u.t === 'tah') {
      const o = h * 26, p = b.p; if (c.bod && p[o + c.bod] < 2) return false; if (c.vyhodi && !(p[26 - o + 25] > a.p[26 - o + 25])) return false; if (c.ven && p[o] - a.p[o] < c.ven) return false;
      if (c.bezsam) for (let i = 1; i <= 24; i++) if (p[o + i] === 1) return false;
    }
    return true;
  }
  const API = { LEKCE, splnil };
  if (uzel) module.exports = API;
  g.STARE_VYUKA = API;
})(typeof self !== 'undefined' ? self : globalThis);
