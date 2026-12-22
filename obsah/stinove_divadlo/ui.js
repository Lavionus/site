/* Stínové divadlo – ovládání nad papir2d/stranka.js: osvětlené plátno, loutky se tahají myší a hýbou se v kloubech. */
/* global PAPIR_STRANKA, DIVADLO, DIVADLO_POSTAVY */
(function () {
  'use strict';
  const J = DIVADLO, L = DIVADLO_POSTAVY, vl = p => p.hra === 'vlastni', d = O => O.map(r => 'M' + r.map(q => q[0].toFixed(2) + ' ' + q[1].toFixed(2)).join('L') + 'Z').join('');
  let hraje = true, cas = 0, pozy = [], podpis = '', vyjev = 0, drzi = null;
  const S = PAPIR_STRANKA({
    typ: 'stinove_divadlo', nazev: 'Stínové divadlo a loutky', ikona: '🎭', klic: 'webapp_stinove_divadlo', soubor: 'stinove_divadlo', vychozi: J.VYCHOZI, rucniStart: true, zpozdeni: 150,
    meze: { vyska: [120, 280], dira: [1.5, 6], sirkaKulisy: [150, 1200], vyskaKulisy: [100, 400], seed: [0, 9999, true] }, popis: p => (vl(p) ? 'vlastní výběr loutek' : J.HRY[p.hra].nazev),
    levy: { nazev: 'Hra', ikona: '🎭', oddily: [
      { id: 'hra', nazev: 'Co se bude hrát', pole: [{ p: 'hra', popis: 'Pohádka', typ: 'vyber', cele: true, moznosti: Object.entries(J.HRY).map(([k, h]) => [k, h.nazev]).concat([['vlastni', 'vlastní výběr loutek a kulis']]) }] },
      { id: 'postavy', nazev: 'Loutky', kdyz: vl, pole: J.DRUHY.map(k => ({ p: 'vyber.' + k, popis: L.POSTAVY[k][0], typ: 'zaskrt' })) },
      { id: 'vlkulisy', nazev: 'Kulisy', kdyz: vl, pole: J.KUL.map(k => ({ p: 'kulisy.' + k, popis: L.KULISY[k][0], typ: 'zaskrt' })) },
      { id: 'tisk', nazev: 'Co vytisknout', pole: [{ p: 'loutky', popis: 'Loutky', typ: 'zaskrt' }, { p: 'sKulisami', popis: 'Kulisy', typ: 'zaskrt' }, { p: 'navod', popis: 'Schéma složení', typ: 'zaskrt', kdyz: p => p.loutky }, { p: 'scenar', popis: 'Scénář', typ: 'zaskrt', kdyz: p => !vl(p) }] }] },
    pravy: { nazev: 'Rozměry', ikona: '📐', oddily: [
      { id: 'loutka', nazev: 'Loutky', pole: [{ p: 'vyska', popis: 'Výška člověka', krok: 5 }, { p: 'dira', popis: 'Dírka na kloub', krok: 0.5, title: 'Patentky z papírnictví mívají 3 mm, na režnou nit s uzlíkem stačí 1,5 mm' }, { p: 'cisla', popis: 'Čísla dílů', typ: 'zaskrt' }, { p: 'cerne', popis: 'Tisknout černě', typ: 'zaskrt', title: 'Pro tisk rovnou na bílý karton. Na černý karton tiskněte jen obrysy, nebo papír přilepte.' }] },
      { id: 'kulisa', nazev: 'Kulisy', kdyz: p => p.sKulisami, pole: [{ p: 'sirkaKulisy', popis: 'Šířka', krok: 10 }, { p: 'vyskaKulisy', popis: 'Výška', krok: 10 }, { p: 'seed', popis: 'Obměna', jedn: '', title: 'Jiné číslo = jinak rozestavěné stromy, domy a hory' }] },
      { id: 'papir', nazev: 'Papír', souhrn: p => p.format, pole: [{ p: 'format', popis: 'Formát', typ: 'vyber', moznosti: [['A4', 'A4'], ['A3', 'A3'], ['Letter', 'Letter']] }] }] },
    predvolby: Object.entries(J.HRY).map(([k, h]) => ({ nazev: h.nazev, popis: `${h.postavy.length} loutky, ${h.kulisy.length} kulisy`, z: { hra: k } })).concat([{ nazev: 'Malé divadlo do krabice', popis: 'loutky 12 cm', z: { hra: 'karkulka', vyska: 120, dira: 2, sirkaKulisy: 280, vyskaKulisy: 150 } }, { nazev: 'Všechny loutky', popis: '13 postav', z: { hra: 'vlastni', vyber: Object.fromEntries(J.DRUHY.map(k => [k, true])) } }]),
    sestav: p => J.sestav(p),
    pohledy: [{ id: 'jeviste', nazev: 'Jeviště', tip: 'loutku táhněte za tělo, končetiny se točí v kloubech', svg: (p, r) => jeviste(p, r), pripoj }],
    tlacitka: [{ id: 'btnHraj', text: '⏸', title: 'Zastavit nebo spustit pohyb', f: b => { hraje = !hraje; b.textContent = hraje ? '⏸' : '▶'; } }, { id: 'btnKulisa', text: '🏞', title: 'Další kulisa', f: () => { vyjev++; S.kresli(); } }, { id: 'btnPostav', text: '🧍', title: 'Postavit loutky zpět', f: () => { podpis = ''; S.kresli(); } }],
    napoveda: `<p><b>Plátno:</b> do rámu z krabice nebo laťek napněte bílou látku či pečicí papír. Lampu dejte 1–1,5 m za plátno, nejlépe s jednou malou žárovkou – čím menší zdroj světla, tím ostřejší stín.</p>
      <p><b>Loutky</b> držte těsně u plátna, od lampy se stín zvětšuje a rozmazává. Hrajte zespodu, abyste nestáli ve světle.</p>
      <p><b>Kulisy</b> přilepte páskou na spodní okraj plátna. Barevné okénko uděláte z celofánu nebo průhledných desek přilepených zezadu na vystřižený otvor.</p>
      <p><b>Klouby:</b> místo patentek poslouží režná nit s uzlíkem na obou stranách. V náhledu si můžete pohyb vyzkoušet: loutku táhněte za tělo, ruku, hlavu nebo nohu otočíte kolem kloubu.</p>`,
  });
  window.S_DIVADLO = S;

  /* ---------- jeviště ---------- */
  function jeviste(p, r) {
    const H = Math.max(p.vyskaKulisy, p.vyska * 1.35) + 10, sir = r.loutky.map(l => { const x = l.dily.map(q => q.obal); return [Math.min(...x.map(o => o[0])), Math.max(...x.map(o => o[2]))]; }), celk = sir.reduce((s, o) => s + o[1] - o[0] + 12, 20), W = Math.max(p.sirkaKulisy, celk), po = r.loutky.map(l => l.id).join() + p.vyska + W;
    if (po !== podpis) { podpis = po; let x = (W - celk) / 2 + 16; pozy = r.loutky.map((l, i) => { const q = { x: x - sir[i][0], y: 0, z: false, uhly: l.klouby.map(() => 0), rucne: l.klouby.map(() => false), f: i * 1.7 }; x += sir[i][1] - sir[i][0] + 12; return q; }); }
    const K = r.kulisy.length ? r.kulisy[vyjev % r.kulisy.length] : null, zem = H - 4, ky = zem - p.vyska;
    const g = `<defs><radialGradient id="svetloD" cx="50%" cy="58%" r="75%"><stop offset="0" stop-color="#fff6d8"/><stop offset="0.55" stop-color="#ffdf9a"/><stop offset="1" stop-color="#c9813a"/></radialGradient></defs><rect x="-8" y="-8" width="${W + 16}" height="${H + 16}" rx="4" fill="#4a2c1c"/><rect width="${W}" height="${H}" fill="url(#svetloD)"/>${K ? `<path d="${d(K.A)}" fill-rule="evenodd" fill="#5b3a22" fill-opacity="0.72" transform="translate(${(W - K.W) / 2} ${H - K.H})"/>` : ''}`;
    const LL = r.loutky.map((l, i) => `<g data-l="${i}" data-y="${ky}">${l.dily.map((q, j) => `<path data-l="${i}" data-d="${j}" d="${d([q.obrys, ...q.diry])}" fill-rule="evenodd" fill="#17110d"/>`).join('')}</g>`).join('');
    queueMicrotask(poloz); return { w: W + 16, h: H + 16, svg: `<g transform="translate(8 8)">${g}${LL}</g>` };
  }
  const uhel = (l, q, i) => { const c = l.klouby[i]; return q.rucne[i] || !hraje ? q.uhly[i] : Math.max(c.od, Math.min(c.po, q.uhly[i] + Math.sin(cas * 2.1 + q.f + i * 1.9) * Math.min(14, (c.po - c.od) / 5))); };
  /** Otočení dílů po řetězu kloubů. */
  function poloz() {
    const el = document.getElementById('pohled_jeviste'); if (!S.r || !el) return;
    S.r.loutky.forEach((l, i) => { const q = pozy[i], g = el.querySelector(`g[data-l="${i}"]`); if (!q || !g) return; g.setAttribute('transform', `translate(${q.x} ${Number(g.dataset.y) + q.y})`); const T = l.dily.map(() => ''); l.klouby.map((c, k) => k).sort((a, b) => (l.klouby[a].a === l.telo ? 0 : 1) - (l.klouby[b].a === l.telo ? 0 : 1)).forEach(k => { const c = l.klouby[k]; T[c.b] = T[c.a] + ` rotate(${uhel(l, q, k).toFixed(2)} ${c.x.toFixed(2)} ${c.y.toFixed(2)})`; }); l.dily.forEach((_, j) => { const e = g.children[j]; if (e) e.setAttribute('transform', T[j].trim() || 'rotate(0)'); }); });
  }
  function pripoj(el) {
    const bod = e => { const [x, y] = S.bod('jeviste', e); return [x - 8, y - 8]; };
    el.addEventListener('pointerdown', e => { const t = e.target.closest && e.target.closest('path[data-l]'); if (!t || e.button) return; e.preventDefault(); const i = Number(t.dataset.l), j = Number(t.dataset.d), l = S.r.loutky[i], k = l.klouby.findIndex(c => c.b === j); try { el.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ } drzi = { i, k, b: bod(e) }; if (k >= 0) { const q = pozy[i]; q.uhly[k] = uhel(l, q, k); q.rucne[k] = true; const m = t.getCTM(), s = el.querySelector('svg').getCTM(), M = s.inverse().multiply(m), c = l.klouby[k]; drzi.s = [M.a * c.x + M.c * c.y + M.e - 8, M.b * c.x + M.d * c.y + M.f - 8]; } });
    el.addEventListener('pointermove', e => { if (!drzi) return; const b = bod(e), q = pozy[drzi.i], { k, s } = drzi; if (k < 0) { q.x += b[0] - drzi.b[0]; q.y += b[1] - drzi.b[1]; } else { const c = S.r.loutky[drzi.i].klouby[k]; let u = (Math.atan2(b[1] - s[1], b[0] - s[0]) - Math.atan2(drzi.b[1] - s[1], drzi.b[0] - s[0])) * 180 / Math.PI; u = ((u + 540) % 360) - 180; q.uhly[k] = Math.max(c.od - 30, Math.min(c.po + 30, q.uhly[k] + u)); } drzi.b = b; poloz(); });
    const konec = () => { drzi = null; }; el.addEventListener('pointerup', konec); el.addEventListener('pointercancel', konec);
  }
  let pred = 0; (function smycka(t) { requestAnimationFrame(smycka); if (t - pred < 33) return; const dt = Math.min(0.1, (t - pred) / 1000 || 0); pred = t; if (!hraje || document.hidden || !S.r || document.getElementById('pohled_jeviste').hidden) return; cas += dt; poloz(); })(0);
  S.pozy = () => pozy; S.start();
})();
