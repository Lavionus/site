/* Mýdla a svíčky – hotové recepty do nabídky Příklady. Bez DOM; test hlídá, že kontrola pustí všechny kromě výslovně chybného. */
(function () {
  'use strict';
  const J = typeof module !== 'undefined' ? require('./jadro.js') : window.MydlaJadro;
  const m = (o) => Object.assign(J.kopie(J.MYDLO0), o), s = (o) => Object.assign(J.kopie(J.SVICKA0), o);
  const t = (o) => Object.entries(o).map(([id, g]) => ({ id, g }));
  const PRIKLADY = [
    { id: 'rodina', druh: 'mydlo', i: '🧼', n: 'Mýdlo pro celou rodinu', p: 'olivový, kokosový, sádlo a ricin', r: m({}) },
    { id: 'kastil', druh: 'mydlo', i: '🫒', n: 'Kastilské mýdlo', p: 'jen olivový olej, zraje půl roku', r: m({ nazev: 'Kastilské mýdlo', tuky: t({ oliva: 800 }) }) },
    { id: 'levandule', druh: 'mydlo', i: '🪻', n: 'Levandulové s bambuckým máslem', p: 'bez živočišných tuků, s vůní', r: m({ nazev: 'Levandulové mýdlo', tuky: t({ oliva: 400, kokos: 180, bambucke: 130, ricin: 60 }), vune: { typ: 'nevim', nazev: 'Levandulová silice', proc: 2 } }) },
    { id: 'babicka', druh: 'mydlo', i: '👵', n: 'Sádlové mýdlo jako od babičky', p: 'ze sádla a trochy kokosu', r: m({ nazev: 'Babiččino sádlové mýdlo', tuky: t({ sadlo: 600, kokos: 150, ricin: 40 }) }) },
    { id: 'kuchyn', druh: 'mydlo', i: '☕', n: 'Kuchyňské mýdlo s kávou', p: 's mletou kávou na špinavé ruce', r: m({ nazev: 'Kuchyňské mýdlo s kávou', tuky: t({ oliva: 350, kokos: 230, repka: 100, palma: 100 }), prisady: [{ n: 'Mletá káva', g: 15 }] }) },
    { id: 'tekute', druh: 'mydlo', i: '🧴', n: 'Tekuté mýdlo', p: 'z KOH, pasta se ředí vodou', r: m({ nazev: 'Tekuté mýdlo', louh: 'k', sf: 6, postup: 'HP', tuky: t({ oliva: 300, kokos: 150, ricin: 50 }), voda: { typ: 'konc', konc: 27, pomer: 2, proc: 33, g: 250 } }) },
    { id: 'chyba', druh: 'mydlo', i: '⚠️', n: 'Nebezpečný recept k prohlédnutí', p: 'kdosi zaměnil NaOH a KOH', chybny: true, r: m({ nazev: 'Recept z internetu', rezim: 'zadany', tuky: t({ oliva: 500, kokos: 300 }), zadNa: 168, voda: { typ: 'g', konc: 33, pomer: 2, proc: 33, g: 260 } }) },
    { id: 'sklo', druh: 'svicka', i: '🕯️', n: 'Sójová svíčka ve skle', p: '4 kusy, vůně 6 %', r: s({}) },
    { id: 'valec', druh: 'svicka', i: '🏛️', n: 'Parafínový válec', p: 'z formy, Ø 70 mm, bez vůně', r: s({ nazev: 'Parafínový válec', typ: 'forma', d: 70, h: 120, ks: 2, vosk: 'parafin', stearin: 10, vune: { nazev: '', proc: 0, max: 0, vzpl: 0 } }) },
    { id: 'vcela', druh: 'svicka', i: '🐝', n: 'Svíčka ze včelího vosku', p: 'úzký válec, voní sama', r: s({ nazev: 'Včelí svíčka', typ: 'forma', d: 40, h: 140, ks: 4, vosk: 'vcela', vune: { nazev: '', proc: 0, max: 0, vzpl: 0 } }) },
    { id: 'plech', druh: 'svicka', i: '🥫', n: 'Svíčky do plechovek', p: '12 malých dárků ze sójového vosku', r: s({ nazev: 'Svíčka v plechovce', d: 60, h: 40, ks: 12, nadobaMat: 'plech', vune: { nazev: '', proc: 5, max: 0, vzpl: 0 } }) },
  ];
  if (typeof module !== 'undefined') module.exports = { PRIKLADY }; else window.MydlaPriklady = { PRIKLADY };
})();
