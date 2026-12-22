/* Papírová letadla – stránka nad papir2d/stranka.js; skládání i let ve 3D, zápisník hodů. */
/* global PAPIR_STRANKA, LETADLA, PAPIR_SCENA, G3D */
(function () {
  'use strict';
  const L = LETADLA; let sc = null, posl = '', kroku = 1;
  const $ = id => document.getElementById(id);
  const S = PAPIR_STRANKA({
    typ: 'letadla', nazev: 'Papírová letadla', ikona: '✈️', klic: 'webapp_letadla', soubor: 'letadlo', vychozi: L.VYCHOZI, uprav: L.uprav, rucniStart: true,
    meze: { trup: [10, 60], klopky: [0, 40], vzepeti: [-10, 30] }, popis: p => L.MODELY[p.model].nazev,
    dlazdice: { p: 'model', nazev: 'Model', moznosti: Object.entries(L.MODELY).map(([k, m]) => [k, { sipka: '🚀', kluzak: '🕊️', sokol: '🦅', kridlo: '🪁', akrobat: '🎪' }[k], m.nazev, m.popis]), po: (q, h) => { q.trup = L.MODELY[h].trup; } },
    levy: { nazev: 'Letadlo', ikona: '✈️', oddily: [
      { id: 'tvar', nazev: 'Úpravy', souhrn: p => L.MODELY[p.model].let, pole: [{ p: 'trup', popis: 'Výška trupu', jedn: '%', krok: 2, title: 'Kde se ohýbají křídla: vyšší trup = menší křídla, rychlejší let' }, { p: 'klopky', popis: 'Svislé ploutve', krok: 2, title: 'Ohnuté konce křídel, letadlo drží směr. 0 = bez nich' }, { p: 'vzepeti', popis: 'Sklon křídel', jedn: '°', title: 'Jen v náhledu: o kolik míří konce křídel nahoru' }] },
      { id: 'poradna', nazev: 'Když neletí, jak má', html: `<dl class="poradna">${L.PORADNA.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>` }] },
    pravy: { nazev: 'Tisk a zápisník', kratce: 'Tisk', ikona: '📒', oddily: [
      { id: 'papir', nazev: 'Co vytisknout', souhrn: p => p.format, pole: [{ p: 'format', popis: 'Papír', typ: 'vyber', cele: true, moznosti: [['A4', 'A4'], ['A3', 'A3'], ['A5', 'A5'], ['Letter', 'Letter']] }, { p: 'linky', popis: 'Skládací linky s čísly kroků', typ: 'zaskrt' }, { p: 'postup', popis: 'Obrázkový postup', typ: 'zaskrt' }, { p: 'potisk', popis: 'Potisk vnější strany', typ: 'vyber', cele: true, moznosti: [['zadny', 'bez potisku'], ['pruhy', 'závodní pruhy'], ['plameny', 'plameny'], ['hvezdy', 'hvězdy'], ['sachovnice', 'šachovnice']] }, { p: 'barva1', popis: 'Základ', typ: 'barva', kdyz: p => p.potisk !== 'zadny' }, { p: 'barva2', popis: 'Vzor', typ: 'barva', kdyz: p => p.potisk !== 'zadny' }] },
      { id: 'lety', nazev: 'Zápisník hodů', html: '<div class="mrizka"><div class="pole"><label for="hodDelka">Doletělo</label><input type="text" inputmode="decimal" id="hodDelka" class="mm"><span class="jedn">m</span></div><div class="pole"><button type="button" class="tl hlavni" id="btnHod">Zapsat hod</button></div></div><div id="lety"></div>' }] },
    predvolby: [
      { nazev: 'Kluzák do parku', popis: 'dlouhý let', z: { model: 'kluzak', trup: 32, klopky: 0, potisk: 'pruhy', barva1: '#d9e8fb', barva2: '#2f6fc4' } }, { nazev: 'Závodní šipka', popis: 's plameny', z: { model: 'sipka', trup: 50, klopky: 0, potisk: 'plameny', barva1: '#fff3c4', barva2: '#e0532f' } },
      { nazev: 'Tiché křídlo', popis: 's ploutvemi', z: { model: 'kridlo', trup: 16, klopky: 14, potisk: 'hvezdy', barva1: '#26355d', barva2: '#f5d76b' } }, { nazev: 'Akrobat', popis: 'na přemety', z: { model: 'akrobat', trup: 26, klopky: 12, potisk: 'sachovnice', barva1: '#ffffff', barva2: '#3a9d6a' } }, { nazev: 'Sokol bez potisku', popis: 'jen linky a postup', z: { model: 'sokol', trup: 34, klopky: 0, potisk: 'zadny' } }],
    sestav: p => L.sestav(p),
    poPrepoctu: p => { const l = p.lety.map((x, i) => ({ x, i })).filter(q => q.x.m === p.model).sort((a, b) => b.x.d - a.x.d).slice(0, 8); $('lety').innerHTML = l.length ? `<ol class="lety" data-i18n="ne">${l.map(q => `<li>${String(q.x.d).replace('.', ',')} m <span>${q.x.k}</span> <button type="button" class="tl" data-smaz="${q.i}" aria-label="✕">✕</button></li>`).join('')}</ol>` : '<p class="napoveda">Zatím žádný hod s tímhle modelem.</p>'; },
    pohledy: [{ id: 'let', nazev: 'Skládání a let', kresli: el => {
      if (!sc) { const pop = document.createElement('div'); pop.className = 'krok3d'; pop.id = 'krok3d'; el.classList.add('pohled3d'); sc = PAPIR_SCENA(el, { popis: '', cas: () => kroku * 1.6, az: -0.55, el: 0.6, poZmene: popis }); el.appendChild(pop); }
      const r = S.r; if (!r.s) return; const p = S.app.p, kl = JSON.stringify([p.model, p.format, p.trup, p.klopky, p.vzepeti, p.potisk, p.barva1, p.barva2]); if (kl === posl) { sc.kresli(); return; } posl = kl;
      kroku = r.s.kroky.length + 1; const t = sc.bylo ? sc.t : 1; sc.bylo = true; const K = L.kusy3d(r.s, r.w, p.vzepeti);
      // vnější strana je rub listu: potisk se zrcadlí, aby seděl na souřadnice vnitřní strany
      PAPIR_SCENA.potisk({ w: r.w, h: r.h, prvky: p.potisk === 'zadny' ? [] : L.potisk(p, r.w, r.h) }, { px: 1400 }).then(pl => { if (kl !== posl) return; sc.nastav(K.map(k => ({ O: k.O, rub: '#fdfcf8', poloha: k.poloha })), { platno: pl, naRub: true, W: r.w, H: r.h, t, sledovat: true, vzorky: [0, 0.4, 0.75, 1] }); });
    } }],
    napoveda: '<p>Vyberte model, vytiskněte <b>skládací linky</b> a skládejte podle čísel. Linky jsou na vnitřní straně, potisk vyjde ven.</p><p>Posuvníkem pod náhledem projdete celé skládání až po let. Tažením letadlo otočíte.</p><p>Do <b>zápisníku</b> si pište vzdálenosti – uvidíte, jestli úprava pomohla. Házejte raději vícekrát, jeden hod moc neřekne.</p>',
  });
  function popis(t) {
    const r = S.r, e = $('krok3d'); if (!e || !r || !r.s) return; let n = 0; const c = r.s.kroky.flatMap((k, i) => (k.anim.typ === 'vice' ? k.anim.casti : [k]).map(() => i)), u = Math.floor(t * (c.length + 1.6)); n = c[u];
    const txt = n == null ? r.s.m.nazev + ' – ' + r.s.m.let : `${n + 1}. ${r.s.kroky[n].op.text}`; if (e.dataset.t !== txt) { e.dataset.t = txt; e.textContent = n == null ? tr(r.s.m.nazev) + ' – ' + tr(r.s.m.let) : `${n + 1}. ${tr(r.s.kroky[n].op.text)}`; }
  }
  const tr = s => (window.I18N && I18N.preloz ? I18N.preloz(s) : s);
  $('btnHod').addEventListener('click', () => { const d = G3D.ctiCislo($('hodDelka').value); if (!(d > 0 && d < 200)) { $('hodDelka').classList.add('spatne'); return; } $('hodDelka').classList.remove('spatne'); $('hodDelka').value = ''; S.app.zmen(q => { q.lety.push({ m: q.model, d, k: new Date().toISOString().slice(0, 10) }); }); });
  $('hodDelka').addEventListener('keydown', e => { if (e.key === 'Enter') $('btnHod').click(); });
  $('lety').addEventListener('click', e => { const b = e.target.closest('[data-smaz]'); if (b) S.app.zmen(q => { q.lety.splice(Number(b.dataset.smaz), 1); }); });
  S.start();
})();
