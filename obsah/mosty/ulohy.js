/* ============================================================
   Mostní dílna – úkoly. Staveniště, vozidlo a pravidla; rozpočet a hranice
   tří hvězd se odvozují od vzorového řešení v reseni.js (generuje
   _test/mosty_reseni.js, ověřuje _test/mosty_test.js).
   ============================================================ */
(function (koren, tovarna) {
  if (typeof module === 'object' && module.exports) module.exports = tovarna(require('./jadro.js'), require('./reseni.js'));
  else koren.MOSTY_ULOHY = tovarna(koren.MOSTY, koren.MOSTY_RESENI);
})(typeof self !== 'undefined' ? self : this, function (M, RESENI) {
  'use strict';
  const D = M.RADY.drevo, A = M.RADY.s235, B = M.RADY.s355, L = M.RADY.lano;
  // rezerva = kolikrát smí být most dražší než vzorové řešení
  const ULOHY = [
    { id: 'potok', nazev: 'Lávka přes potok', text: 'Samotná mostovka by se uprostřed ohnula – podepřete ji. Trojúhelník je jediný tvar z kloubově spojených prutů, který se sám nezhroutí.', povolene: ['m1', 'd10', 'd14'], rezerva: 1.5,
      st: { L: 6, hloubka: 3, ymax: 4, vozidlo: 'pruvod' } },
    { id: 'vesadlo', nazev: 'Polní cesta', text: 'Auto je těžší než průvod a rozpětí delší. Šikmé pruty budou tlačené, svislý tažený.', povolene: ['m1', ...D], rezerva: 1.4,
      st: { L: 8, hloubka: 4, ymax: 5, vozidlo: 'osobni' } },
    { id: 'vzpery', nazev: 'Podepřít zespodu', text: 'Nad mostem vede elektrické vedení, stavět jde jen pod silnici. Ve skále jsou připravené kotvy.', povolene: ['m1', ...D], rezerva: 1.4,
      st: { L: 8, hloubka: 6, ymax: 0, vozidlo: 'dodavka', kotvy: [[0, 0, 'p'], [8, 0, 'k'], [0, -3, 'p'], [8, -3, 'p']] } },
    { id: 'traktor', nazev: 'Traktor s vlekem', text: 'Na dvanáct metrů už jeden trojúhelník nestačí. Zkuste jich postavit víc vedle sebe – vznikne příhradový nosník.', povolene: ['m1', 'm2', ...D], rezerva: 1.35,
      st: { L: 12, krajina: 1, hloubka: 5, ymax: 5, vozidlo: 'traktor' } },
    { id: 'ocel', nazev: 'První ocel', text: 'Ocelová trubka unese v tahu mnohem víc než v tlaku, když je dlouhá a štíhlá: dřív se vybočí. Dlouhé pruty dávejte tam, kde je tah.', povolene: ['m2', ...A], rezerva: 1.35,
      st: { L: 12, hloubka: 6, ymax: 5, vozidlo: 'nakladak' } },
    { id: 'lod', nazev: 'Lodě musí projet', text: 'Pod mostem je plavební průjezd, do kterého nesmí zasáhnout žádný prut.', povolene: ['m2', ...D, ...A], rezerva: 1.3,
      st: { L: 16, hloubka: 7, ymax: 6, vozidlo: 'autobus', prekazky: [[1, -6, 15, 0, 'plavební průjezd']] } },
    { id: 'vyhled', nazev: 'Nerušený výhled', text: 'Památkáři nechtějí nad silnicí vidět nic. Hloubka pod mostovkou je omezená na tři metry.', povolene: ['m2', ...D, ...A], rezerva: 1.3,
      st: { L: 16, krajina: 1, hloubka: 7, ymax: 0, ymin: -3, vozidlo: 'nakladak' } },
    { id: 'svah', nazev: 'Každý břeh jinak', text: 'Pravý břeh je o čtyři metry výš. Mostovka smí stoupat nejvýš jeden metr na čtyři metry délky, takže ji čeká stoupání po celém mostě.', povolene: ['m1', 'm2', ...D, ...A], rezerva: 1.35,
      st: { L: 16, krajina: 2, y1: 4, hloubka: 6, ymax: 10, vozidlo: 'dodavka' } },
    { id: 'pilir', nazev: 'Starý pilíř', text: 'Uprostřed řeky zůstal pilíř po starém mostě. Metr pod silnicí je na něm ložisko.', povolene: ['m2', ...A], rezerva: 1.3,
      st: { L: 24, hloubka: 7, ymax: 6, vozidlo: 'nakladak', pilire: [[12, -1]], kotvy: [[0, 0, 'p'], [24, 0, 'k'], [12, -1, 'k']] } },
    { id: 'souteska', nazev: 'Soutěska', text: 'Hrany skály se drolí, pevné kotvy jsou až šest metrů pod silnicí. Unesou i vodorovný tlak, a právě to potřebuje oblouk.', povolene: ['m2', ...A], rezerva: 1.3,
      st: { L: 20, krajina: 2, hloubka: 14, ymin: -10, ymax: 4, vozidlo: 'nakladak', kotvy: [[0, -6, 'p'], [20, -6, 'p']] } },
    { id: 'linka', nazev: 'Linkový autobus', text: 'Dvacet metrů a zadní náprava s jedenácti a půl tunami. Hlídejte si, kde stojí autobus, když je který prut nejvíc namáhaný.', povolene: ['m2', ...A], rezerva: 1.25,
      st: { L: 20, krajina: 1, hloubka: 7, ymax: 7, vozidlo: 'autobus' } },
    { id: 'kamion', nazev: 'Čtyřicet tun', text: 'Pevnější ocel S355 pomůže v tahu. U štíhlých tlačených prutů skoro ne – o vybočení rozhoduje tuhost, a ta je u obou ocelí stejná.', povolene: ['m2', ...A, ...B], rezerva: 1.25,
      st: { L: 24, krajina: 3, krok: 2, hloubka: 8, ymax: 8, vozidlo: 'kamion' } },
    { id: 'lana', nazev: 'Na lanech', text: 'Lano je lehké a v tahu silné, tlak ale nepřenese vůbec. Kotvy za břehem drží sloupy, aby se nenaklonily.', povolene: ['m1', 'm2', ...A, ...L], rezerva: 1.3, pruhyb: 150,
      st: { L: 24, krajina: 2, krok: 2, hloubka: 10, xmin: -10, xmax: 34, ymin: 0, ymax: 14, vozidlo: 'dodavka', kotvy: [[0, 0, 'p'], [24, 0, 'k'], [-8, 0, 'p'], [32, 0, 'p']] } },
    { id: 'konzola', nazev: 'Křehký břeh', text: 'Pravý břeh se drolí a neunese nic. Most musí celý viset na levé skále jako konzola.', povolene: ['m1', 'm2', ...A, ...L], rezerva: 1.3, pruhyb: 100,
      st: { L: 10, krajina: 2, hloubka: 8, ymin: -6, ymax: 6, vozidlo: 'dodavka', kotvy: [[0, 0, 'p'], [0, 4, 'p'], [0, -4, 'p']] } },
    { id: 'koleje', nazev: 'Vlečka', text: 'Lokomotiva má osmdesát tun a koleje se nesmí prohnout o víc než šestisetinu rozpětí.', povolene: ['m3', ...A, ...B], rezerva: 1.25, pruhyb: 600,
      st: { L: 16, krajina: 3, krok: 2, hloubka: 7, ymax: 8, vozidlo: 'lokomotiva' } },
    { id: 'jerab', nazev: 'Autojeřáb nad roklí', text: 'Třicet dva tun na necelých šesti metrech. Dole v rokli jsou kotvy, nahoře volno – oblouk, nebo nosník?', povolene: ['m2', 'm3', ...A, ...B], rezerva: 1.25,
      st: { L: 28, krajina: 2, krok: 2, hloubka: 16, ymin: -12, ymax: 8, vozidlo: 'jerab', kotvy: [[0, 0, 'p'], [28, 0, 'k'], [0, -8, 'p'], [28, -8, 'p']] } },
    { id: 'reka', nazev: 'Velká řeka', text: 'Čtyřicet metrů bez jediného pilíře a pod mostem plavební průjezd. Výška nosníku je tu důležitější než tlusté pruty.', povolene: ['m2', ...A, ...B], rezerva: 1.25,
      st: { L: 40, krok: 2, hloubka: 9, ymax: 12, vozidlo: 'kamion', prekazky: [[4, -8, 36, 0, 'plavební průjezd']] } },
    { id: 'trat', nazev: 'Hlavní trať', text: 'Mistrovský kus: celý nákladní vlak, dvaatřicet metrů a přísný průhyb.', povolene: ['m3', ...A, ...B], rezerva: 1.2, pruhyb: 600,
      st: { L: 32, krajina: 1, krok: 2, hloubka: 9, ymax: 12, vozidlo: 'vlak' } },
  ];
  const tisice = x => Math.ceil(x / 5000) * 5000;
  /** Rozpočet a hranice hvězd z ceny vzorového (nebo autorova) mostu: na tři hvězdy vždy stačí most, který už někdo postavil. */
  const meze = (u, cena, rezerva) => { u.vzor = cena; u.tri = tisice(cena * 1.03); u.rozpocet = Math.max(u.tri + 10000, tisice(cena * rezerva)); u.dve = tisice((u.tri + u.rozpocet) / 2); return u; };
  ULOHY.forEach((u, i) => {
    u.cislo = i + 1;
    const r = RESENI[u.id]; if (!r) return;
    u.reseni = () => { const m = M.prazdny(u.st.L, u.st); m.nazev = u.nazev; m.uzly = r.u.map(q => q.slice()); m.pruty = r.p.map(q => q.slice()); return m; };
    meze(u, M.cena(u.reseni()).celkem, u.rezerva);
  });
  /** Rozestavěné staveniště: mostovka už leží, zbytek je na hráči. */
  const zacatek = u => {
    const m = zaklad(u), d = u.povolene.find(p => M.PROFILY[p].deck), b = M.deleni([0, 0], [u.st.L, u.st.y1 || 0], m.krok, M.PROFILY[d].maxL) || [];
    for (let i = 1; i < b.length; i++) M.pridejPrut(m, ...b[i - 1], ...b[i], d);
    return m;
  };
  const zaklad = u => { const m = M.prazdny(u.st.L, u.st); m.nazev = u.nazev; return m; };
  const hvezdy = (u, cena) => cena > u.rozpocet ? 0 : cena <= u.tri ? 3 : cena <= u.dve ? 2 : 1;
  /** Stejný most bez ohledu na pořadí prutů (opsané vzorové řešení se do rekordů nepočítá). */
  const otisk = m => m.pruty.map(p => [m.uzly[p[0]].join(), m.uzly[p[1]].join()].sort().join('–') + p[2]).sort().join(';');
  return { ULOHY, zaklad, zacatek, hvezdy, otisk, meze, podle: id => ULOHY.find(u => u.id === id) || null };
});
