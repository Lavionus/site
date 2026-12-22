/* Pop-up přání – stránka nad papir2d/stranka.js s 3D náhledem otevírání. */
/* global PAPIR_STRANKA, POPUP, PAPIR_SCENA, PAPIR_PISMO, PAPIR */
(function () {
  'use strict';
  const tr = s => (window.I18N && I18N.preloz ? I18N.preloz(s) : s);   // texty na přání v jazyce stránky
  const J = POPUP, prv = J.prv, je = k => p => p[k].tvar !== 'zadny', FONTY_V = [['libsans', 'Liberation Sans Bold'], ['archivo', 'Archivo Black'], ['anton', 'Anton'], ['bebas', 'Bebas Neue'], ['russo', 'Russo One'], ['rubikmono', 'Rubik Mono One']];
  const oddil = (k, i) => ({ id: k, nazev: 'Prvek ' + i, zavreny: i > 2, souhrn: p => J.TVARY[p[k].tvar], pole: [
    { p: k + '.tvar', popis: 'Tvar', typ: 'vyber', cele: true, moznosti: Object.entries(J.TVARY) },
    { p: k + '.text', popis: 'Nápis', typ: 'text', max: 24, cele: true, kdyz: p => p[k].tvar === 'napis' },
    { p: k + '.s', popis: 'Šířka', krok: 2, kdyz: je(k) }, { p: k + '.v', popis: 'Výška', krok: 2, kdyz: je(k) }, { p: k + '.h', popis: 'Vysunutí', krok: 2, kdyz: je(k), title: 'Jak daleko od hřbetu prvek stojí' }, { p: k + '.x', popis: 'Posun do strany', krok: 2, kdyz: je(k), title: '0 = uprostřed' },
    { p: k + '.n', popis: 'Počet', jedn: '', kdyz: p => ['schody', 'dort'].includes(p[k].tvar), title: 'Schodů nebo svíček' }, { p: k + '.barva', popis: 'Barva', typ: 'barva', kdyz: p => p.barvit && je(k)(p) }] });
  let sc = null, posl = '';
  const meze = { sirka: [60, 400], vyska: [50, 280], pasek: [3, 40], velText: [2, 40], velNadpis: [3, 60], presah: [0, 15] };
  for (const k of ['v1', 'v2', 'v3', 'v4']) Object.assign(meze, { [k + '.s']: [6, 380], [k + '.v']: [5, 260], [k + '.h']: [4, 200], [k + '.x']: [-190, 190], [k + '.n']: [1, 10, true] });
  const nic = prv();
  const S = PAPIR_STRANKA({
    typ: 'popup_prani', nazev: 'Pop-up přání', ikona: '💌', klic: 'webapp_popup_prani', soubor: 'popup_prani', vychozi: J.VYCHOZI, meze, rucniStart: true,
    vycty: { font: FONTY_V.map(f => f[0]) }, uprav: p => { for (const k of ['v1', 'v2', 'v3', 'v4']) if (!/^#[0-9a-f]{6}$/i.test(p[k].barva)) p[k].barva = '#e8554e'; for (const k of ['pozadi', 'barvaTextu', 'barvaObalu']) if (!/^#[0-9a-f]{6}$/i.test(p[k])) p[k] = J.VYCHOZI[k]; },
    popis: p => ['v1', 'v2', 'v3', 'v4'].filter(k => p[k].tvar !== 'zadny').map(k => J.TVARY[p[k].tvar]).join(', ') || 'prázdné přání',
    levy: { nazev: 'Co vyskočí', kratce: 'Prvky', ikona: '🏠', oddily: [oddil('v1', 1), oddil('v2', 2), oddil('v3', 3), oddil('v4', 4)] },
    pravy: { nazev: 'Přání a papír', kratce: 'Přání', ikona: '✉️', oddily: [
      { id: 'rozmer', nazev: 'Rozměr', souhrn: p => `${Math.round(p.sirka)} × ${Math.round(p.vyska)} mm`, pole: [{ p: 'sirka', popis: 'Šířka', krok: 5, title: 'Podél hřbetu' }, { p: 'vyska', popis: 'Výška zavřeného', krok: 5 }, { p: 'format', popis: 'Papír', typ: 'vyber', moznosti: [['A4', 'A4'], ['A3', 'A3'], ['A5', 'A5'], ['Letter', 'Letter']] }, { p: 'pasek', popis: 'Šířka pásku', title: 'Proužek, kterým drží srdce, hvězda nebo písmeno u zadní stěny' }] },
      { id: 'text', nazev: 'Text a písmo', pole: [{ p: 'text', popis: 'Text uvnitř', typ: 'dlouhy' }, { p: 'velText', popis: 'Velikost' }, { p: 'barvaTextu', popis: 'Barva textu', typ: 'barva' }, { p: 'font', popis: 'Písmo vyskakovacího nápisu', typ: 'vyber', cele: true, moznosti: FONTY_V, kdyz: p => ['v1', 'v2', 'v3', 'v4'].some(k => p[k].tvar === 'napis') }] },
      { id: 'obal', nazev: 'Obal a barvy', pole: [{ p: 'obalka', popis: 'Přidat obal (druhý list)', typ: 'zaskrt', title: 'Zakryje otvory, které po vyskakovacích prvcích zůstanou' }, { p: 'nadpis', popis: 'Nadpis na obalu', typ: 'text', max: 40, cele: true, kdyz: p => p.obalka }, { p: 'velNadpis', popis: 'Velikost', kdyz: p => p.obalka }, { p: 'presah', popis: 'Přesah obalu', kdyz: p => p.obalka }, { p: 'barvit', popis: 'Tisknout barevné plochy', typ: 'zaskrt', title: 'Vypněte, když použijete barevný papír' }, { p: 'pozadi', popis: 'Vnitřek', typ: 'barva', kdyz: p => p.barvit }, { p: 'barvaObalu', popis: 'Obal', typ: 'barva', kdyz: p => p.barvit && p.obalka }],
        html: '<p class="napoveda">Nejlíp drží papír 160–220 g. Nejdřív všechno vyřízněte, pak přehyby rýhujte tupou stranou nože a skládejte najednou. Obal lepte jen kolem okrajů, ne pod prvky.</p>' }] },
    predvolby: [
      { nazev: 'Srdce a dárky', popis: 'k Valentýnu', z: { v1: prv({ tvar: 'srdce', s: 70, v: 62, h: 34 }), v2: J.VYCHOZI.v2, v3: J.VYCHOZI.v3, v4: nic, text: tr('S láskou'), nadpis: tr('Pro tebe'), barvaObalu: '#f6d5d0', barvaTextu: '#7a2f2b', pozadi: '#ffffff' } },
      { nazev: 'Schody', popis: 'nejjednodušší na výrobu', z: { v1: prv({ tvar: 'schody', s: 60, v: 60, h: 40, n: 4, barva: '#5b8def' }), v2: nic, v3: nic, v4: nic, text: tr('Jen tak dál!'), nadpis: tr('Gratuluji'), barvaObalu: '#d7e3fb', barvaTextu: '#1f3b73' } },
      { nazev: 'Městečko', popis: 'čtyři domy', z: { v1: prv({ tvar: 'dum', s: 40, v: 66, h: 20, x: -42, barva: '#d9805b' }), v2: prv({ tvar: 'dum', s: 44, v: 56, h: 30, x: 44, barva: '#7fa86b' }), v3: prv({ tvar: 'krabice', s: 34, v: 44, h: 26, x: 0, barva: '#e0b04c' }), v4: prv({ tvar: 'dum', s: 32, v: 34, h: 46, x: -14, barva: '#6b8fb8' }), text: tr('V novém bydlení…'), nadpis: tr('Hodně štěstí'), barvaObalu: '#e5eadd', barvaTextu: '#3c4a30' } },
      { nazev: 'Dort se svíčkami', popis: 'k narozeninám', z: { v1: prv({ tvar: 'dort', s: 90, v: 66, h: 36, n: 5, barva: '#e58fb0' }), v2: nic, v3: nic, v4: nic, text: tr('Všechno nejlepší!'), nadpis: tr('K narozeninám'), barvaObalu: '#fbe0ea', barvaTextu: '#8a2f55' } },
      { nazev: 'Vánoční stromky', popis: 'tři stromky a dárek', z: { v1: prv({ tvar: 'stromecek', s: 56, v: 74, h: 24, barva: '#3f8f5f' }), v2: prv({ tvar: 'stromecek', s: 36, v: 46, h: 34, x: -46, barva: '#57a873' }), v3: prv({ tvar: 'stromecek', s: 36, v: 46, h: 34, x: 46, barva: '#57a873' }), v4: prv({ tvar: 'krabice', s: 22, v: 14, h: 52, x: 19, barva: '#c94a45' }), text: tr('Veselé Vánoce'), nadpis: 'PF 2027', barvaObalu: '#d5e8dc', barvaTextu: '#1f5a38' } },
      { nazev: 'Vyskakovací nápis', popis: 'vlastní slovo', z: { v1: prv({ tvar: 'napis', s: 128, v: 34, h: 30, text: tr('DĚKUJI'), barva: '#4a7fc1' }), v2: nic, v3: nic, v4: nic, text: '', nadpis: tr('Pro vás'), barvaObalu: '#dbe7f5', barvaTextu: '#264a78' } },
      { nazev: 'Kočka na schodech', popis: 'dva prvky za sebou', z: { v1: prv({ tvar: 'schody', s: 90, v: 40, h: 30, n: 3, barva: '#c9a27a' }), v2: prv({ tvar: 'kocka', s: 34, v: 44, h: 44, x: 6, barva: '#4b4f57' }), v3: nic, v4: nic, text: tr('Mňau!'), nadpis: tr('Ahoj'), barvaObalu: '#efe3d5', barvaTextu: '#5a4028' } }],
    sestav: (p, s) => J.sestav(p, s),
    pohledy: [{ id: 'trojrozmer', nazev: 'Otevírání', kresli: el => {
      if (!sc) { el.classList.add('pohled3d'); sc = PAPIR_SCENA(el, { popis: 'otevření', cas: 3, az: 0.45, el: 0.5 }); }
      const L = S.r.list; if (!L) return; const kl = JSON.stringify(S.app.p); if (kl === posl) { sc.kresli(); return; } posl = kl;
      const { ys, x0 } = S.r, W = L.W, stare = sc.t === 1 && !sc.bylo ? 0.5 : sc.t; sc.bylo = true;
      const vnitrek = { w: W, h: 2 * L.H, prvky: PAPIR.presun(S.r.archy[0].prvky.filter(q => q.v === 'tisk'), -x0, -(ys - L.H)) };
      PAPIR_SCENA.potisk(vnitrek).then(pl => { if (kl !== posl) return; sc.nastav(L.panely.map(d => ({ O: d.O.map(r => r.map(([x, y]) => [x, L.H - y]).reverse()), rub: '#f4f1ea', poloha: t => J.poloha(d, 0.02 + t * (Math.PI - 0.02), W, L.H) })), { platno: pl, W, H: 2 * L.H, t: stare, vzorky: [0.25, 0.5, 0.8] }); });
    } }],
    napoveda: '<p>Přání se dělá <b>z jednoho listu</b>: černé čáry prořízněte, modré přehněte k sobě a červené od sebe. Když ho otevřete na 90°, prvky vyskočí.</p><p>Každý prvek stojí v dané <b>vzdálenosti od hřbetu</b> (vysunutí). Prvky vepředu mohou stát před těmi vzadu; kdyby některý ztratil oporu, kontrola na to upozorní.</p><p>Posuvníkem pod náhledem přání otevřete a zavřete, tažením ho otočíte.</p>',
  });
  let slib = null;
  async function pismo() { const id = S.app.p.font; if (S.fontId === id) return; S.fontId = id; try { slib = PAPIR_PISMO.nacti(id); S.font = await slib; if (S.fontId === id) { posl = ''; S.prepocitej(); } } catch (e) { console.error('písmo', e); } }
  const puv = S.cfg.sestav; S.cfg.sestav = (p, s) => { if (['v1', 'v2', 'v3', 'v4'].some(k => p[k].tvar === 'napis')) pismo(); return puv(p, s); };
  S.start();
})();
