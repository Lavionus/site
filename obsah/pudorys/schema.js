/* Půdorys a rozvody – jednopólové schéma rozvaděče jako primitiva v milimetrech papíru (bez DOM).
   Kreslí je stejný kód jako výkres, takže schéma vypadá stejně na obrazovce i v PDF. */
(function () {
'use strict';
const uzel = typeof module !== 'undefined';
const J = uzel ? require('./jadro.js') : window.PUDJADRO;
const EL = () => (uzel ? require('../elektroinstalace/jadro.js') : window.ElektroJadro);
const { bod, elipsa } = J;
const cz = (v, n) => J.fmtCislo(v, n == null ? 1 : n);
const zkrat = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

/* O = výsledek PUDVYPOCTY.okruhy(proj) → { prims, w, h } */
function schema(proj, O) {
  const E = EL(), pel = O.pel, sit = pel.sit, prims = [];
  const c = (x0, y0, x1, y1, w, d) => prims.push({ t: 'p', pts: [bod(x0, y0), bod(x1, y1)], s: 'cara', w: w || 1.4, d });
  const t = (x, y, txt, dal) => prims.push(Object.assign({ t: 't', x, y, txt, s: 9, f: 'text' }, dal || {}));
  const teckaNaSbernici = (x, y) => prims.push({ t: 'c', x, y, r: 0.7, f: 'cara' });
  /* Spínací přístroj mezi y a y + 12: 'jistic' (×), 'chranic' (součtový transformátor), 'oba', 'vypinac'. */
  const pristroj = (x, y, druh, tri) => {
    c(x, y, x, y + 2.5); c(x - 3.6, y + 2.9, x, y + 9); c(x, y + 9, x, y + 12);
    if (druh === 'jistic' || druh === 'oba') { c(x - 1.1, y + 1.4, x + 1.1, y + 3.6, 1.2); c(x - 1.1, y + 3.6, x + 1.1, y + 1.4, 1.2); }
    if (druh === 'vypinac') c(x - 1.2, y + 2.5, x + 1.2, y + 2.5, 1.2);
    if (druh === 'chranic' || druh === 'oba') prims.push({ t: 'p', pts: elipsa(x, y + 10.4, 2.4, 0.9, 20), z: true, s: 'cara', w: 1 });
    if (tri) for (const k of [-0.9, 0, 0.9]) c(x - 1, y + 11.6 + k + 0.5, x + 1, y + 11.6 + k - 0.5, 0.9);
  };
  const skup = E.poradi(pel).filter(s => s.okruhy.length), cw = 15, x0 = 48, mezera = 5;
  const sbernice = 40, ySkup = 58, yJist = 62, yText = 84;
  let x = x0; const naSbernici = [];
  for (const s of skup) {
    const od = x, xs = s.okruhy.map((_, i) => od + cw * (i + 0.5)), stred = (xs[0] + xs[xs.length - 1]) / 2;
    if (s.rcd) {
      naSbernici.push(stred); teckaNaSbernici(stred, sbernice);
      pristroj(stred, sbernice, 'chranic', s.rcd.poly === 4);
      c(stred, sbernice + 12, stred, ySkup);
      t(stred + 4, sbernice + 5, s.rcd.nazev, { a: 'start', b: true });
      t(stred + 4, sbernice + 9.4, `${s.rcd.In} A / ${s.rcd.IdN} mA typ ${s.rcd.typ}`, { a: 'start', s: 8 });
      if (xs.length > 1) c(xs[0], ySkup, xs[xs.length - 1], ySkup, 2.6);
    }
    s.okruhy.forEach((o, i) => {
      const xx = xs[i], info = O.seznam.find(q => q.ozn === o.id), tri = E.trojfaz(o), r = info.rozbor;
      if (s.rcd) { if (xs.length > 1) teckaNaSbernici(xx, ySkup); c(xx, ySkup, xx, yJist); } else { naSbernici.push(xx); teckaNaSbernici(xx, sbernice); c(xx, sbernice, xx, yJist); }
      pristroj(xx, yJist, o.rcd === 'rcbo' ? 'oba' : 'jistic', tri);
      c(xx, yJist + 12, xx, yText - 5); prims.push({ t: 'p', pts: [bod(xx - 1, yText - 5.4), bod(xx + 1, yText - 5.4), bod(xx, yText - 3.4)], z: true, f: 'cara', s: 'cara', w: 0.6 });
      t(xx + 1.6, yJist + 6.4, o.ch + o.In, { a: 'start', s: 9, b: true });
      if (r.stav !== 'ok') t(xx + 1.6, yJist + 10, r.stav === 'chyba' ? '!!' : '!', { a: 'start', s: 9, b: true, f: '#c62828' });
      t(xx, yText, o.id, { s: 11, b: true });
      t(xx, yText + 4, tri ? 'L1–L3' : info.faze, { s: 8 });
      const popis = [E.DRUHY[o.druh].nazev + (o.nazev !== o.id ? ' – ' + o.nazev : ''), info.kdeText || info.kde, `${info.kabel}, ${cz(info.delkaVypoctu / 100)} m, úbytek ${cz(r.duCelk, 1)} %`];
      popis.filter(Boolean).forEach((s2, k) => t(xx - 3.4 + k * 3.7, yText + 8, zkrat(s2, 44), { r: 90, a: 'start', s: 8 }));
    });
    x = xs[xs.length - 1] + cw / 2 + mezera;
  }
  const konec = Math.max(x - mezera, x0 + 30), xp = 20;
  // přívod a hlavní přístroje
  t(4, 5, 'Přívod CYKY-J 5×' + cz(sit.privodS) + ', ' + cz(sit.privodDelka) + ' m', { a: 'start', s: 9 });
  t(4, 9.4, `Hlavní jistič před elektroměrem ${sit.hlChar}${sit.hlIn}/3`, { a: 'start', s: 8 });
  c(xp, 12, xp, 18); pristroj(xp, 18, 'vypinac', true); c(xp, 30, xp, sbernice);
  if (sit.vypinac) t(xp + 4, 25, 'Q1 hlavní vypínač', { a: 'start', s: 8 });
  c(8, sbernice, konec, sbernice, 3.4); teckaNaSbernici(xp, sbernice);
  t(konec, sbernice - 2, '3+N+PE 50 Hz 230/400 V, TN-C-S', { a: 'end', s: 8 });
  if (sit.spd) {
    teckaNaSbernici(10, sbernice); c(10, sbernice, 10, 48);
    prims.push({ t: 'p', pts: [bod(7.5, 48), bod(12.5, 48), bod(12.5, 57), bod(7.5, 57)], z: true, s: 'cara', w: 1.2 });
    c(10, 50, 10, 55, 1); c(8.8, 53.4, 10, 55, 1); c(11.2, 53.4, 10, 55, 1); c(10, 57, 10, 61);
    c(7.6, 61, 12.4, 61, 1.4); c(8.6, 62.2, 11.4, 62.2, 1.2); c(9.4, 63.4, 10.6, 63.4, 1);
    t(14, 53.5, 'FV1', { a: 'start', s: 8, b: true }); t(14, 57, 'T1+T2', { a: 'start', s: 8 });
  }
  const rz = E.rozvadec(pel);
  t(4, yText + 4, 'Rozvodnice', { a: 'start', s: 9, b: true });
  t(4, yText + 8.4, `${rz.radNavrh} × ${sit.naRadu} modulů`, { a: 'start', s: 8 });
  t(4, yText + 12.4, `obsazeno ${rz.moduly}`, { a: 'start', s: 8 });
  t(4, yText + 18, 'Fáze (soudobě)', { a: 'start', s: 9, b: true });
  ['L1', 'L2', 'L3'].forEach((f, i) => t(4, yText + 22.4 + i * 4, `${f}  ${cz(O.sd.I[f])} A`, { a: 'start', s: 8 }));
  return { prims, w: konec + 6, h: yText + 76 };
}
const api = { schema };
if (uzel) module.exports = api; else window.PUDSCHEMA = api;
})();
