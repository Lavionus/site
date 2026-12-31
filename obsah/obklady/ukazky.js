/* Kladečský plán – ukázkové projekty (rozměry smyšlené). */
(function () {
  'use strict';
  const uzel = typeof module !== 'undefined' && module.exports;
  const O = uzel ? require('./jadro.js') : window.OBKLADY;
  const MI = () => (uzel ? require('./mistnost.js') : window.OBKLADY_MISTNOST);
  const { novyMaterial: mat, novaPlocha: pl, novyOtvor: ot, obdelnik: ob, tvarL } = O;
  function projekt(nazev, materialy, plochy, hotovo) {   // hotovo = počátky už jsou spočtené hledejVse()
    const P = O.novyProjekt({ nazev, materialy, plochy });
    if (hotovo) return P;
    const g = O.hledejVse(P, 'vyvazene'); while (!g.next().done) { /* dopočítat */ }
    return P;
  }
  const UKAZKY = [
    { nazev: 'Koupelna', popis: '4 stěny a podlaha, okno, vana, vývody', udelej: () => {
      const m = [mat({ nazev: 'Obklad bílý 60 × 30', a: 600, b: 300, tl: 9, barva: '#e6ebee', ksBal: 6, cenaM2: 420 }), mat({ nazev: 'Obklad modrý 60 × 30', a: 600, b: 300, tl: 9, barva: '#8fb1c4', ksBal: 6, cenaM2: 690 }), mat({ nazev: 'Dlažba šedá 60 × 60', a: 600, b: 600, tl: 9, barva: '#a9aeb2', ksBal: 4, cenaM2: 560 })];
      const [A, B, C] = m.map(x => x.id), st = o => pl(Object.assign({ mat: A, vzor: 'vazba', posun: 33.3, mez: 60 }, o));
      const P = [
        st({ ox: 387.6, oy: 142.5, nazev: 'Stěna s vanou', body: ob(2600, 2100), otvory: [ot('vana', { x: 900, y: 0 }), ot('prostup', { x: 1675, y: 800 }), ot('prostup', { x: 1825, y: 800 })] }),
        st({ ox: 348.5, oy: 142.5, nazev: 'Stěna s oknem', body: ob(1900, 2100), otvory: [ot('okno', { x: 500, y: 1220, w: 900, h: 600 }), ot('vana', { x: 0, y: 0, w: 750 })] }),
        st({ ox: 387.6, oy: 142.5, nazev: 'Stěna s umyvadlem', body: ob(2600, 2100), otvory: [ot('krabice', { x: 1660, y: 1200 }), ot('krabice', { x: 1731, y: 1200 }), ot('prostup', { x: 1125, y: 560 }), ot('prostup', { x: 1275, y: 560 }), ot('odpad', { x: 1200, y: 520 })] }),
        st({ ox: 348.5, oy: 142.5, nazev: 'Stěna s dveřmi', body: ob(1900, 2100), otvory: [ot('dvere', { x: 250, y: 0, w: 800, h: 2020 })] }),
        pl({ ox: 5, oy: 348.5, nazev: 'Podlaha', typ: 'podlaha', mat: C, vzor: 'strih', body: ob(2600, 1900), okraj: 5, mez: 100, otvory: [ot('vana', { x: 900, y: 1150, w: 1700, h: 750 })] }),
      ];
      const X = projekt('Koupelna', m, P, true);
      // modrý pás dekoru nad vanou
      const s = X.plochy[0]; for (const d of O.rozloz(s, m).dlazdice) if (d.box[1] > 1000 && d.box[1] < 1100) s.dekor[d.klic] = B;
      return X;
    } },
    { nazev: 'Kuchyňská zástěna', popis: 'malé dlaždice na poloviční vazbu, zásuvky', udelej: () => {
      const m = [mat({ nazev: 'Metro bílé 15 × 7,5', a: 150, b: 75, tl: 8, barva: '#eef0ea', ksBal: 88, cenaM2: 520 })];
      return projekt('Kuchyňská zástěna', m, [pl({ nazev: 'Za linkou', vyska0: 900, mat: m[0].id, vzor: 'vazba', posun: 50, spara: 2, body: tvarL(3200, 1400, 2280, 660), mez: 40, otvory: [ot('krabice', { x: 700, y: 200 }), ot('krabice', { x: 771, y: 200 }), ot('krabice', { x: 2000, y: 200 })] })]);
    } },
    { nazev: 'Chodba do L', popis: 'dva formáty, vzor větrník', udelej: () => {
      const m = [mat({ nazev: 'Dlažba béžová 30 × 30', a: 300, b: 300, tl: 9, barva: '#d8c9ac', ksBal: 11, cenaM2: 480 }), mat({ nazev: 'Dlažba tmavá 15 × 15', a: 148.5, b: 148.5, tl: 9, barva: '#7d6b58', ksBal: 44, cenaM2: 620 })];
      return projekt('Chodba do L', m, [pl({ nazev: 'Chodba', typ: 'podlaha', mat: m[0].id, mat2: m[1].id, vzor: 'vetrnik', okraj: 5, mez: 40, body: tvarL(3600, 2800, 1400, 1300), sokl: { vys: 80, dvere: 900 } })]);
    } },
    { nazev: 'Předsíň – stromeček', popis: 'prkna do rybí kosti pod 45°', udelej: () => {
      const m = [mat({ nazev: 'Dlažba dub 60 × 15', a: 600, b: 150, tl: 10, barva: '#b98f62', ksBal: 11, cenaM2: 640 })];
      return projekt('Předsíň – stromeček', m, [pl({ nazev: 'Podlaha předsíně', typ: 'podlaha', mat: m[0].id, vzor: 'stromecek', uhel: 45, okraj: 5, mez: 50, body: ob(3000, 1800) })]);
    } },
    { nazev: 'Obývák – prkna', popis: 'dlouhá prkna posunutá o třetinu', udelej: () => {
      const m = [mat({ nazev: 'Dlažba jasan 120 × 20', a: 1200, b: 200, tl: 10, barva: '#cbb490', ksBal: 5, cenaM2: 790, smer: true })];
      return projekt('Obývák – prkna', m, [pl({ nazev: 'Obývací pokoj', typ: 'podlaha', mat: m[0].id, vzor: 'vazba', posun: 33.3, okraj: 6, topeni: true, mez: 60, body: ob(3900, 2900) })]);
    } },
    { nazev: 'Šestihrany', popis: 'plástev, sprchový kout s vpustí', udelej: () => {
      const m = [mat({ nazev: 'Šestihran zelený 20', tvar: 'sestihran', a: 200, b: 231, tl: 9, barva: '#7fa08c', ksBal: 28, cenaM2: 890 })];
      return projekt('Šestihrany', m, [pl({ nazev: 'Podlaha sprchy', typ: 'podlaha', mat: m[0].id, vzor: 'sestihran', okraj: 5, mez: 40, body: ob(1800, 1200), hydro: { vys: 200, od: null, do: null }, otvory: [ot('vpust', { x: 825, y: 525 })] })]);
    } },
    { nazev: 'Sprchový kout', popis: 'listela dokola, nika z mozaiky, hydroizolace', udelej: () => {
      const m = [mat({ nazev: 'Obklad písek 60 × 30', a: 600, b: 300, tl: 9, barva: '#ddd6c8', ksBal: 6, cenaM2: 460 }), mat({ nazev: 'Listela 30 × 5', a: 300, b: 50, tl: 9, barva: '#3f7d8c', ksBal: 20, cenaM2: 1400 }), mat({ nazev: 'Mozaika 5 × 5', a: 47.25, b: 47.5, tl: 8, barva: '#6f93a8', ksBal: 0, cenaM2: 1100 }), mat({ nazev: 'Dlažba protiskluzová 30 × 30', a: 300, b: 300, tl: 9, barva: '#8f9497', ksBal: 11, cenaM2: 520 })];
      const pod = pl({ nazev: 'Podlaha sprchy', typ: 'podlaha', mat: m[3].id, vzor: 'strih', okraj: 5, mez: 60, body: ob(1800, 1200), hydro: { vys: 200, od: null, do: null }, otvory: [ot('vpust', { x: 825, y: 525 })] });
      const W = MI().stenyKolem(pod, 2100, { mat: m[0].id, vzor: 'strih', okraj: 3, mez: 60 }).slice(1);
      W.forEach((p, i) => { p.nazev = ['Levá stěna', 'Zadní stěna', 'Pravá stěna'][i]; p.hydro = { vys: 2000, od: null, do: null }; });
      W[0].otvory.push(ot('prostup', { x: 525, y: 1100 }), ot('prostup', { x: 675, y: 1100 }));
      const X = projekt('Sprchový kout', m, [...W, pod], true), r = v => Math.round(v * 10) / 10, y = 1215; W[1].ox = 150; W[1].oy = 3; pod.ox = pod.oy = 5;
      for (const p of W) { p.pasy.push(O.novyPas({ y, h: 50, mat: m[1].id })); p.listy.nahore = true; }
      const z = O.novaZona({ x: 750, y: y + 60, w: 600, h: 300, mat: m[2].id, zarov: 'spara' }); W[1].pasy.push(z); MI().vedDokola(X, 1); for (const p of W) { p.ox = r(p.ox); p.oy = r(p.oy); }
      const q = O.zonaBox(W[1], m, z); Object.assign(z, { x: r(q[0]), y: r(q[1]), w: r(q[2] - q[0]), h: r(q[3] - q[1]) }); return X;
    } },
    { nazev: 'Prázdná stěna', popis: 'obdélník 3 × 2,6 m bez otvorů', udelej: () => {
      const m = [mat({ nazev: 'Obklad 30 × 60', a: 300, b: 600, tl: 9 })];
      return projekt('Nový projekt', m, [pl({ nazev: 'Stěna 1', mat: m[0].id, body: ob(3000, 2600) })]);
    } },
  ];
  if (uzel) module.exports = UKAZKY; else window.OBKLADY_UKAZKY = UKAZKY;
})();
