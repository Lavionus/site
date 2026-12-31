/* ============================================================
   Reproboxy na míru – co křivky znamenají pro poslech (bez DOM, běží i v node).
   vety(V) → {spl, x, xp, v, z, max, gd}: pole krátkých vět ke každému grafu pro zvolený návrh.
   Hranice hlasitosti a zpoždění jsou orientační. Tóny: E1 basové kytary i kontrabasu 41,2 Hz, A0 klavíru 27,5 Hz.
   ============================================================ */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports, BE = uzel ? require('./bedna.js') : window.REPRO_BEDNA, F = BE.F;

  const bas = (f) => (!isFinite(f) ? 'Ekvalizér křivku mění tak, že dolní mez nejde určit.' : f < 28 ? 'Zahraje i nejhlubší tón klavíru a filmové efekty.' : f < 38 ? 'Basová kytara i velký buben zazní celé, chybí jen nejspodnější efekty z filmů.' : f < 46 ? 'Basová kytara zazní celá, její nejhlubší tón o něco slaběji.' : f < 62 ? 'Nejhlubší struna basové kytary bude slabší, bas zůstane plný.'
    : f < 85 ? 'Bas bude lehčí, základ basové kytary a velkého bubnu chybí.' : f < 130 ? 'Hluboké tóny chybí, k hudbě se hodí doplnit subwoofer.' : 'Hodí se na řeč a rádio, bas skoro chybí.');
  const zes = (z) => (z >= 6 ? 'Zvládne ji každý zesilovač.' : z >= BE.ZMIN ? 'Potřebuje zesilovač, který snese 4 Ω.' : 'Tak malou zátěž většina zesilovačů neunese.');
  const hlas = (L) => (L < 88 ? 'stačí na tichý poslech zblízka' : L < 98 ? 'stačí na běžný poslech v pokoji' : L < 106 ? 'stačí i na hlasitý poslech v obýváku' : 'stačí i na oslavu');

  function vety(V) {
    const { U, n, m, K } = V, o = {}, pas = n.typ === 'pasmova', xm = m.xmax * 1000;
    o.spl = pas ? [`Hraje jen od ${F(U.f3)} do ${F(U.f3h)} Hz, hlasy a výšky musí obstarat jiné bedny.`] : [bas(U.f3)]; const bedna = pas || U.spickaB > 1.5; if (U.spicka > 1.5 && (bedna || U.fSpicka < 250)) o.spl.push(`Hrb u ${F(bedna && !pas ? U.fSpickaB : U.fSpicka)} Hz bas zdůrazní.`);
    const r = xm ? U.x / xm : 0;
    o.x = !xm ? 'Bez údaje Xmax nejde poznat, kdy začne bas zkreslovat.' : r > 1.0001 ? `Bas bude zkreslený. Čistě zahraje nejvýš s ${F(U.pX, U.pX < 10 ? 1 : 0)} W.` : r > 0.8 ? 'Membrána je skoro na mezi, hlasitěji už to čistě nepůjde.' : `Bas zůstane čistý, rezerva je ještě ${F(20 * Math.log10(1 / r))} dB.`;
    if (n.typ === 'reflex' || pas) { const q = U.v / n.vMax; o.v = q > 1.0001 ? 'Při hlasitém basu bude z nátrubku slyšet foukání.' : q > 0.7 ? 'Proudění je těsně pod mezí, foukání ještě neruší.' : 'Foukání z nátrubku neuslyšíte.'; }
    if (n.typ === 'pasivni') { const q = n.pz.xmax ? U.xp / n.pz.xmax : 0; o.xp = q > 1.0001 ? 'Zářič narazí na doraz závěsu a začne rušit.' : q > 0.8 ? 'Zářič je skoro na mezi.' : 'Zářič má rezervu a nefouká jako nátrubek.'; }
    o.z = [`Nejmenší impedance je ${F(U.zMin, 1)} Ω.`, zes(U.zMin)];
    const od = Math.max(n.fmin, U.f3 || 0), po = pas ? U.f3h : Math.max(200, od * 1.5);      // pod mezí basu hladina padá u každé bedny, o hlasitosti to nic neříká
     let L = Infinity, mez = 'P'; for (const b of K) if (b.f >= od && b.f <= po && b.max < L) { L = b.max; mez = b.mez; }
    o.max = isFinite(L) ? `Od ${F(od)} Hz zahraje aspoň ${F(L)} dB, to ${hlas(L)}.` : 'Chybí údaje o zatížitelnosti a výchylce.'; if (isFinite(L)) o.max = [o.max, { X: 'První dojde výchylka membrány.', P: 'První dojde zatížitelnost cívky.', V: 'První se ozve šum v nátrubku.', R: 'První dojde výchylka zářiče.' }[mez]];
    let c = 0; for (const b of K) if (b.f >= od && b.f <= Math.max(200, od * 1.5)) c = Math.max(c, b.gd * b.f / 1000);
    o.gd = c < 0.4 ? 'Bas nastoupí i skončí sevřeně.' : c < 0.8 ? 'Nejhlubší tóny doznívají o zlomek déle, většinou to není poznat.' : 'Nejhlubší tóny doznívají znatelně déle, bas může působit rozmazaně.';
    for (const k in o) if (!Array.isArray(o[k])) o[k] = [o[k]];
    return o;
  }

  /** Věta k místnosti: H = přenos místnosti, nejslabší a nejsilnější místo mezi 30 a 200 Hz. */
  function vetaMistnosti(body) {
    const q = body.filter((b) => b[0] >= 30 && b[0] <= 200), pr = q.reduce((a, b) => a + b[1], 0) / q.length, hi = q.reduce((a, b) => (b[1] > a[1] ? b : a)), lo = q.reduce((a, b) => (b[1] < a[1] ? b : a)); if (hi[1] - pr < 4 && pr - lo[1] < 5) return { t: 'Bas je tu nezvykle vyrovnaný.', hi, lo, pr };
    return { t: `Tóny kolem ${F(hi[0])} Hz budou dunět (+${F(hi[1] - pr)} dB), kolem ${F(lo[0])} Hz se skoro ztratí (−${F(pr - lo[1])} dB).`, hi, lo, pr };
  }
  const API = { vety, vetaMistnosti };
  if (uzel) module.exports = API; else window.REPRO_POSLECH = API;
})();
