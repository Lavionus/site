/* Papírové vločky a řetězy – stránka nad papir2d/stranka.js; navíc kreslení zářezů prstem / myší přímo do klínu. */
/* global PAPIR_STRANKA, VLOCKY, PAPIR, PLOCHY */
(function () {
  'use strict';
  const vl = p => p.druh === 'vlocka', re = p => p.druh === 'retez', Q = PLOCHY, P = PAPIR;
  let tah = null;
  const M = 100, kraj = 12;   // klín v náhledu: poloměr 100, vrchol dole
  const doKlinu = (x, y) => { const c = (kraj + 100 - y) / M, d = (x - 60 - kraj) / M; return [c, d]; }, zKlinu = (x, y) => [60 + kraj + y * M, kraj + 100 - x * M];
  const S = PAPIR_STRANKA({
    typ: 'vlocky', nazev: 'Vločky a vystřihovánky', ikona: '❄️', klic: 'webapp_vlocky', soubor: 'vlocka', vychozi: VLOCKY.VYCHOZI, uprav: VLOCKY.uprav,
    vycty: { cipy: [4, 5, 6, 8, 10, 12] }, meze: { prumer: [30, 400], hustota: [0, 100], seed: [0, 999999, true], mustek: [0.5, 10], kusu: [1, 60, true], dil: [20, 140], vyskaFigurky: [30, 200] },
    popis: p => (vl(p) ? `vločka ${p.cipy} cípů, ${Math.round(p.prumer)} mm` : `řetěz – ${VLOCKY.FIGURKY[p.figurka]}`),
    dlazdice: { p: 'druh', nazev: 'Co vystřihovat', moznosti: [['vlocka', '❄️', 'Vločka'], ['retez', '👫', 'Řetěz figurek']] },
    levy: { nazev: 'Tvar', ikona: '✂️', oddily: [
      { id: 'vlocka', nazev: 'Vločka', kdyz: vl, souhrn: p => `${p.cipy} cípů · ${Math.round(p.prumer)} mm`, pole: [
        { p: 'cipy', popis: 'Počet cípů', typ: 'vyber', moznosti: [[4, '4'], [5, '5'], [6, '6 – jako skutečná'], [8, '8'], [10, '10'], [12, '12']] }, { p: 'prumer', popis: 'Průměr', krok: 10 },
        { p: 'okraj', popis: 'Okraj', typ: 'vyber', moznosti: [['hvezda', 'hvězda'], ['kruh', 'kruh'], ['zuby', 'zuby'], ['vlnky', 'vlnky']] }, { p: 'stred', popis: 'Střed', typ: 'vyber', moznosti: [['ne', 'plný'], ['kruh', 'kulatý otvor'], ['hvezda', 'hvězda']] }] },
      { id: 'zarezy', nazev: 'Zářezy', kdyz: vl, pole: [
        { p: 'auto', popis: 'Vymyslet zářezy', typ: 'zaskrt' }, { p: 'styl', popis: 'Tvar zářezů', typ: 'vyber', kdyz: p => p.auto, moznosti: [['mix', 'různé'], ['krystal', 'trojúhelníky'], ['oblouky', 'oblouky'], ['sipky', 'šikmé'], ['listky', 'lístky']] },
        { p: 'hustota', popis: 'Zdobnost', jedn: '%', krok: 10, kdyz: p => p.auto }, { p: 'seed', popis: 'Číslo vzoru', jedn: '', kdyz: p => p.auto, title: 'Stejné číslo dá vždy stejnou vločku' }, { p: 'mustek', popis: 'Nejužší spoj', krok: 0.5, title: 'Zářezy se zmenší, aby žádné místo nebylo užší' }],
        html: '<div class="tlacitka"><button type="button" class="tl" id="btnSmazRucni">🧽 Smazat vlastní zářezy</button></div><p class="napoveda">V pohledu Klín nakreslete myší nebo prstem uzavřený tvar – to je místo, které se vystřihne. Kliknutím na vlastní zářez ho smažete.</p>' },
      { id: 'retez', nazev: 'Figurka', kdyz: re, souhrn: p => VLOCKY.FIGURKY[p.figurka], pole: [{ p: 'figurka', popis: 'Figurka', typ: 'vyber', cele: true, moznosti: Object.entries(VLOCKY.FIGURKY) }, { p: 'dil', popis: 'Šířka dílu', krok: 5, title: 'Vzdálenost sousedních figurek = šířka jednoho dílu harmoniky' }, { p: 'vyskaFigurky', popis: 'Výška', krok: 5 }] }] },
    pravy: { nazev: 'Papír a tisk', kratce: 'Papír', ikona: '🖨️', oddily: [
      { id: 'papir', nazev: 'Co vytisknout', souhrn: p => p.format, pole: [
        { p: 'rozvrzeni', popis: 'Způsob výroby', typ: 'vyber', cele: true, moznosti: [['sablona', 'složit a stříhat nůžkami'], ['hotova', 'vyříznout hotový tvar (nůž, plotr)'], ['oboje', 'oboje']] },
        { p: 'format', popis: 'Papír', typ: 'vyber', moznosti: [['A4', 'A4'], ['A3', 'A3'], ['A5', 'A5'], ['Letter', 'Letter']] }, { p: 'kusu', popis: 'Kusů', jedn: 'ks' },
        { p: 'ruzne', popis: 'Každá vločka jiná', typ: 'zaskrt', kdyz: p => vl(p) && p.auto && p.rozvrzeni !== 'sablona' && p.kusu > 1 }, { p: 'prehyby', popis: 'Vyznačit přehyby', typ: 'zaskrt', kdyz: p => re(p) && p.rozvrzeni !== 'sablona' }],
        html: '<p class="napoveda">Na skládání se hodí tenký papír (80 g a míň). Tiskněte v měřítku 100 %. Barvy čar: černá = řez, modrá čárkovaná = přehyb k sobě, červená čerchovaná = přehyb od sebe.</p>' }] },
    predvolby: [
      { nazev: 'Klasická vločka', popis: '6 cípů, na nůžky', z: { druh: 'vlocka', cipy: 6, okraj: 'hvezda', stred: 'ne', auto: true, styl: 'mix', hustota: 55, prumer: 180, rozvrzeni: 'oboje', kusu: 1 } },
      { nazev: 'Pro nejmenší', popis: '4 cípy, málo zářezů', z: { druh: 'vlocka', cipy: 4, okraj: 'kruh', stred: 'ne', auto: true, styl: 'oblouky', hustota: 10, mustek: 6, prumer: 180, rozvrzeni: 'sablona' } },
      { nazev: 'Ledový krystal', popis: 'ostré trojúhelníky', z: { druh: 'vlocka', cipy: 6, okraj: 'hvezda', stred: 'hvezda', auto: true, styl: 'krystal', hustota: 80, prumer: 180 } },
      { nazev: 'Krajková dečka', popis: '12 cípů, obloučky', z: { druh: 'vlocka', cipy: 12, okraj: 'vlnky', stred: 'kruh', auto: true, styl: 'oblouky', hustota: 60, prumer: 190, rozvrzeni: 'hotova' } },
      { nazev: 'Malé vločky na okno', popis: '6 různých na A4 pro plotr', z: { druh: 'vlocka', cipy: 6, okraj: 'hvezda', auto: true, styl: 'mix', hustota: 40, prumer: 90, mustek: 1.5, rozvrzeni: 'hotova', kusu: 6, ruzne: true } },
      { nazev: 'Řetěz panáčků', popis: 'skládaná harmonika', z: { druh: 'retez', figurka: 'panacek', dil: 45, vyskaFigurky: 90, rozvrzeni: 'sablona', kusu: 2 } },
      { nazev: 'Andílci na okno', popis: 'řetěz na A4', z: { druh: 'retez', figurka: 'andel', dil: 55, vyskaFigurky: 85, rozvrzeni: 'sablona', kusu: 2 } }],
    nahodny: p => Object.assign({}, p, vl(p) ? { seed: Math.floor(Math.random() * 1e6), auto: true } : { figurka: Object.keys(VLOCKY.FIGURKY)[Math.floor(Math.random() * 10)] }),
    sestav: p => VLOCKY.sestav(p),
    pohledy: [
      { id: 'vysledek', nazev: 'Rozložené', svg: (p, r) => {
        const O = r.vlocka ? r.vlocka.obrys : r.retez ? r.retez.cely : []; if (!O.length) return { w: 100, h: 60, svg: '' };
        const b = Q.obal(O), k = 12, w = b[2] - b[0] + 2 * k, h = b[3] - b[1] + 2 * k; return { w, h, svg: `<rect x="${-w}" y="${-h}" width="${3 * w}" height="${3 * h}" fill="#27466f"/>` + P.vnitrekSvg({ prvky: [P.tisk(P.posun(P.oblast(O), k - b[0] + 0.8, k - b[1] + 1), { vypln: '#0c1a30', sila: 0, kryti: 0.35 }), P.tisk(P.posun(P.oblast(O), k - b[0], k - b[1]), { vypln: '#f7fbff', sila: 0 })] }) }; } },
      { id: 'klin', nazev: 'Klín – kreslit zářezy', tip: 'nakreslete tvar, který se vystřihne · klik na vlastní zářez ho smaže', svg: p => {
        if (!vl(p)) return { w: 120, h: 40, svg: '<text x="60" y="22" text-anchor="middle" font-size="5" class="nazev-archu">Kreslení do klínu je jen u vločky.</text>' };
        const v = S.r.vlocka, m = O => P.oblast(Q.mapuj(O, (x, y) => zKlinu(x / (p.prumer / 2), y / (p.prumer / 2)))), prvky = v ? [P.tisk(m(v.zaklad), { vypln: '#e4e8ee', sila: 0.3, carka: '2 1.5' }), P.tisk(m(v.klin), { vypln: '#ffffff', sila: 0.5 })] : [];
        prvky.push(...p.rucni.map(z => P.tisk(P.lomena(z.map(b => zKlinu(b[0], b[1])), true), { vypln: '#d9480f', kryti: 0.35, sila: 0.4, barva: '#d9480f' })));
        return { w: 160, h: 124, svg: `<rect x="-200" y="-200" width="600" height="600" fill="#8fa3bd"/>${P.vnitrekSvg({ prvky })}<path id="tahKlin" fill="#d9480f55" stroke="#d9480f" stroke-width="0.6"/>` }; },
        pripoj: el => {
          el.addEventListener('pointerdown', e => { if (e.button || !vl(S.app.p) || e.shiftKey) return; e.preventDefault(); e.stopImmediatePropagation(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ } tah = [doKlinu(...S.bod('klin', e))]; });
          el.addEventListener('pointermove', e => { if (!tah) return; const b = doKlinu(...S.bod('klin', e)), l = tah[tah.length - 1]; if (Math.hypot(b[0] - l[0], b[1] - l[1]) > 0.008) tah.push(b); const c = el.querySelector('#tahKlin'); if (c) c.setAttribute('d', 'M' + tah.map(q => zKlinu(q[0], q[1]).join(' ')).join('L') + 'Z'); });
          const konec = () => {
            if (!tah) return; const T = tah; tah = null;
            if (T.length < 4 || Math.abs(Q.obsah(T)) < 0.0004) { const i = S.app.p.rucni.findIndex(z => Q.uvnitr([z], T[0][0], T[0][1])); if (i >= 0) S.app.zmen(q => { q.rucni.splice(i, 1); }); else S.kresli(); return; }
            S.app.zmen(q => { q.rucni.push(Q.zjednodus(T, 0.004).map(b => b.map(x => Math.round(x * 1e4) / 1e4))); });
          };
          el.addEventListener('pointerup', konec); el.addEventListener('pointercancel', () => { tah = null; S.kresli(); });
        } }],
    napoveda: '<p><b>Vločka.</b> Vytiskněte papír ke složení, vystřihněte čtverec, složte podle čar a vystřihněte šedá místa přes všechny vrstvy. Kdo má řezací plotr, vytiskne nebo vyřízne rovnou hotový tvar.</p><p><b>Vlastní zářezy</b> kreslete v pohledu Klín. Hned vidíte, jak bude vločka vypadat rozložená.</p><p><b>Řetěz figurek</b> se skládá jako harmonika. Figurky drží za ruce, proto se na okraji dílu nestříhá.</p>',
  });
  document.getElementById('btnSmazRucni').addEventListener('click', () => S.app.zmen(q => { q.rucni = []; }));
})();
