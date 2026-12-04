/* Ohýbání drátu: ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro přípravky na drát zvláštní: druh, tvar – předlohy, úseky, kreslení a SVG, výsledky, tabulka ohybů,
   editor tvaru, animace ohýbání, kusovník, výkres / šablona 1:1, laser, exporty). */
/* global OHYB, OHYB_TVAR, OHYB_SAB, OHYB_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const T = OHYB_TVAR, N = OHYB.NAZVY, fmt = OHYB.fmt;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, o = null, wasm = null, model = null, chybaStavby = '', chybaJadra = '', klicModelu = '';
  const stavZobr = { rezim: 'sestava', krok: 1e9, hraje: false, plne: true };
  const nahled = OHYB_NAHLED.vytvorNahled($('platno'));

  const app = G3D.aplikace({
    typ: 'ohyb_dratu', nazev: 'Ohýbání drátu', klic: 'webapp_ohyb_dratu', soubor: 'ohyb_dratu',
    normalizuj: OHYB.normalizuj, vychozi: () => OHYB.predvolba('shacek'),
    ulozProjekt: OHYB.ulozProjekt, nactiProjekt: OHYB.nactiProjekt, popis: OHYB.popis,
    vezmi: OHYB.vezmi, poloz: OHYB.poloz, diry: true,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(),
    pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Ohýbání drátu'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', d: 'tDrat' },
    cilPole: c => (c === 'tvar.useky' ? document.querySelector('#tabUseky input') : null),
    zmenaTematu: () => { nahled.barvy(css('--border-strong'), css('--border'), css('--text')); kresliEditor(); },
  });

  /* ---------- nabídky formuláře ---------- */
  function moznosti(sel, obj) {
    const h = sel.value;
    sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
    if (h && obj[h] !== undefined) sel.value = h;
  }
  const mapa = (obj, f) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, f(v, k)]));
  moznosti($('f_dm'), mapa(T.DRATY, m => m.nazev));
  moznosti($('f_dko'), N.kompenzace);
  moznosti($('f_tz'), N.zdroj);
  moznosti($('f_tp'), mapa(T.PREDLOHY, x => x.nazev));
  moznosti($('f_ko'), N.kolik);
  moznosti($('f_dpo'), N.poradi);
  moznosti($('f_pdo'), N.dorazy);
  moznosti($('f_nt'), N.trn);
  moznosti($('f_material'), mapa(OHYB.MATERIALY, m => m.nazev));

  // druh = dlaždice: tvar, drát i tisk zůstávají
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    const druh = b.dataset.dlazdice;
    if (druh === app.p.druh) return;
    app.zmen(q => { q.druh = druh; });
    app.naplnFormular();
    nahled.pohled('iso');
  }));

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  const tvarovy = q => q.druh === 'deska' || q.druh === 'drazka' || (q.druh === 'paka' && q.paka.dorazy === 'tvar');
  function viditelnost() {
    p = app.p;
    const pr = T.PREDLOHY[p.tvar.predloha];
    const pravidla = {
      druh: v => seznam(v).includes(p.druh), zdroj: v => seznam(v).includes(p.tvar.zdroj), par: v => !!pr[v],
      komp: v => p.drat.kompenzace === v, kolik: v => p.deska.kolik === v, vodit: () => p.deska.vodit,
      dorazy: v => p.paka.dorazy === v, trn: v => p.trn.typ === v, tvarovy: () => tvarovy(p),
    };
    const sel = Object.keys(pravidla).map(k => `[data-${k}]`).join(',');
    document.querySelectorAll(sel).forEach(el => {
      if (el.closest('#paletaDruhu')) return;
      let vid = true;
      for (const [k, f] of Object.entries(pravidla)) if (el.dataset[k] !== undefined && !f(el.dataset[k])) vid = false;
      el.hidden = !vid;
    });
    for (const k of ['A', 'B', 'C', 'N']) if (pr[k]) $('l' + k).textContent = pr[k][0];
    $('animace').hidden = p.druh === 'kalibrace';
    vykresliUseky();
  }

  /* ---------- seznam úseků ---------- */
  function vykresliUseky() {
    const tb = $('tabUseky').tBodies[0], us = app.p.tvar.useky;
    if (tb.contains(document.activeElement) && tb.rows.length === us.length) return;   // rozepsané pole nepřepisovat
    tb.innerHTML = us.map((u, i) => `<tr data-i="${i}"><td class="cis">${i + 1}</td>`
      + `<td><input type="text" inputmode="decimal" data-k="L" value="${fmt(u.L, 3)}" aria-label="Rovně, úsek ${i + 1}"></td>`
      + `<td><input type="text" inputmode="decimal" data-k="uhel" value="${fmt(u.uhel, 2)}" aria-label="Úhel, úsek ${i + 1}"${i === us.length - 1 ? ' title="Poslední úsek = konec drátu; úhel přidá další ohyb"' : ''}></td>`
      + `<td><input type="text" inputmode="decimal" data-k="r" value="${fmt(u.r, 2)}" aria-label="Vnitřní poloměr, úsek ${i + 1}"></td>`
      + `<td><button type="button" data-smaz="${i}" aria-label="Smazat úsek ${i + 1}" title="Smazat úsek">✕</button></td></tr>`).join('');
  }
  $('tabUseky').addEventListener('change', e => {
    const inp = e.target.closest('input[data-k]'); if (!inp) return;
    const i = Number(inp.closest('tr').dataset.i), k = inp.dataset.k, x = G3D.ctiCislo(inp.value);
    if (!Number.isFinite(x)) { inp.classList.add('spatne'); return; }
    inp.classList.remove('spatne');
    app.zmen(q => { if (q.tvar.useky[i]) q.tvar.useky[i][k] = x; });
    const act = document.activeElement; if (act && act.blur && $('tabUseky').contains(act)) { /* nechat fokus */ }
    vykresliUseky();
  });
  $('tabUseky').addEventListener('click', e => {
    const b = e.target.closest('[data-smaz]'); if (!b) return;
    const i = Number(b.dataset.smaz);
    if (app.p.tvar.useky.length < 2) return;
    app.zmen(q => { q.tvar.useky.splice(i, 1); });
    vykresliUseky();
  });
  $('btnPridatUsek').addEventListener('click', () => {
    app.zmen(q => {
      const us = q.tvar.useky, l = us[us.length - 1];
      if (l && !l.uhel) l.uhel = 90;
      if (l && !l.r) l.r = Math.max(q.tvar.r, 1);
      us.push({ L: 20, uhel: 0, r: 0 });
    });
    vykresliUseky();
  });
  $('btnNaUseky').addEventListener('click', () => {
    if (!o || !o.tv.useky.length) return;
    const us = o.tv.useky.map(u => ({ L: Math.round(u.L * 100) / 100, uhel: Math.round(u.uhel * 100) / 100, r: Math.round(u.r * 100) / 100 }));
    if (us.length > 300) { Dialog.chyba('Tvar má přes 300 úseků – nejde převést.'); return; }
    app.zmen(q => { q.tvar.useky = us; q.tvar.zdroj = 'useky'; });
    app.naplnFormular();
  });

  /* ---------- SVG ---------- */
  const otevriSvg = () => $('souborSvg').click();
  $('btnSvg').addEventListener('click', otevriSvg); $('btnSvg2').addEventListener('click', otevriSvg);
  $('souborSvg').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const body = T.svgNaBody(await f.text(), app.p.tvar.svgSirka);
      if (body.length < 2) throw new Error('V souboru není žádná cesta (path, polyline, line, rect, circle).');
      if (body.length > 4000) throw new Error(`Cesta má ${body.length} bodů – zjednodušte ji (nejvýš 4 000).`);
      app.zmen(q => { q.tvar.body = body; q.tvar.zdroj = 'body'; });
      app.naplnFormular();
      Dialog.info(`Načteno ${body.length} bodů, šířka ${fmt(app.p.tvar.svgSirka, 0)} mm. Oblé části se převedly na oblouky – výsledek zkontrolujte v záložce ✏️ Tvar.`);
    } catch (err) { Dialog.chyba('SVG nejde načíst: ' + (err && err.message || err)); }
  });

  /* ---------- editor tvaru (záložka ✏️ Tvar) ---------- */
  const ed = { kresli: false, tah: -1, vb: null };
  function kresliEditor() {
    const el = $('editor');
    if (!o || el.closest('[hidden]')) return;
    const B = o.B, ob = T.obalBodu(B.length ? B : [[0, 0]]);
    let x0 = ob[0], y0 = ob[1], x1 = ob[2], y1 = ob[3];
    for (const k of o.koliky) { x0 = Math.min(x0, k.x - k.r); x1 = Math.max(x1, k.x + k.r); y0 = Math.min(y0, k.y - k.r); y1 = Math.max(y1, k.y + k.r); }
    if (ed.kresli) { x0 = Math.min(x0, -10); y0 = Math.min(y0, -10); x1 = Math.max(x1, x0 + 160); y1 = Math.max(y1, y0 + 100); }
    if (ed.tah >= 0 && ed.vb) [x0, y0, x1, y1] = ed.vb;
    const m = Math.max(8, (x1 - x0) * 0.06);
    x0 -= m; y0 -= m; x1 += m; y1 += m;
    ed.vb = [x0 + m, y0 + m, x1 - m, y1 - m];
    const W = x1 - x0, H = y1 - y0, Y = y => -y;
    let s = `<svg viewBox="${x0} ${-y1} ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Tvar drátu shora">`;
    const krok = W > 600 ? 50 : W > 250 ? 20 : 10;
    for (let x = Math.ceil(x0 / krok) * krok; x <= x1; x += krok) s += `<line class="${x % (krok * 5) ? 'mriz' : 'mriz10'}" x1="${x}" x2="${x}" y1="${-y1}" y2="${-y0}"/>`;
    for (let y = Math.ceil(y0 / krok) * krok; y <= y1; y += krok) s += `<line class="${y % (krok * 5) ? 'mriz' : 'mriz10'}" x1="${x0}" x2="${x1}" y1="${Y(y)}" y2="${Y(y)}"/>`;
    const vadi = new Set();
    for (const st of o.poradi.kroky) for (const v of st.vadi) vadi.add(v);
    o.koliky.forEach((k, i) => { s += `<circle class="kol${vadi.has(i) ? ' vadi' : ''}" cx="${k.x}" cy="${Y(k.y)}" r="${Math.max(0.4, k.r)}"/>`; });
    if (B.length > 1) s += `<polyline class="osa" style="stroke-width:${Math.max(0.4, o.d)}" points="${B.map(b => `${b[0].toFixed(2)},${Y(b[1]).toFixed(2)}`).join(' ')}"/>`;
    const fs = Math.max(2.4, W / 60);
    o.poradi.kroky.forEach((st, n) => { const ob2 = o.g.ohyby[st.ohyb]; s += `<text class="cislo" style="font-size:${fs}px" x="${ob2.c[0]}" y="${Y(ob2.c[1]) + fs / 3}">${n + 1}</text>`; });
    if (app.p.tvar.zdroj === 'body') {
      const bd = app.p.tvar.body;
      if (bd.length > 1) s += `<polyline class="lom" points="${bd.map(b => `${b[0]},${Y(b[1])}`).join(' ')}"/>`;
      if (bd.length <= 400) bd.forEach((b, i) => { s += `<circle class="bod${i ? '' : ' prvni'}" data-bod="${i}" cx="${b[0]}" cy="${Y(b[1])}" r="${Math.max(1, W / 120)}"/>`; });
    }
    if (o.g.segs.length) s += `<circle class="zac" cx="${o.g.zacatek[0]}" cy="${Y(o.g.zacatek[1])}" r="${Math.max(0.8, W / 160)}"/>`;
    el.innerHTML = s + '</svg>';
    el.classList.toggle('kresli', ed.kresli);
  }
  function bodMysi(e) {
    const svg = $('editor').querySelector('svg'); if (!svg) return null;
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const q = pt.matrixTransform(svg.getScreenCTM().inverse()), mr = Number($('f_mriz').value) || 0;
    const sn = v => (mr ? Math.round(v / mr) * mr : Math.round(v * 10) / 10);
    return [sn(q.x), sn(-q.y)];
  }
  function prepniKresleni(h) {
    ed.kresli = h;
    $('btnKreslit2').setAttribute('aria-pressed', String(h));
    if (h && app.p.tvar.zdroj !== 'body') { app.zmen(q => { q.tvar.zdroj = 'body'; }); app.naplnFormular(); }
    kresliEditor();
  }
  $('btnKreslit2').addEventListener('click', () => prepniKresleni(!ed.kresli));
  $('btnKreslit').addEventListener('click', () => { TrubkyGui.otevriZalozku('tvar'); prepniKresleni(true); });
  $('btnBodZpet').addEventListener('click', () => { if (app.p.tvar.body.length) app.zmen(q => { q.tvar.body.pop(); }); });
  $('btnSmazatBody').addEventListener('click', async () => {
    if (!app.p.tvar.body.length) return;
    if (!await Dialog.potvrd('Smazat celou kresbu?')) return;
    app.zmen(q => { q.tvar.body = []; q.tvar.zdroj = 'body'; }); app.naplnFormular(); prepniKresleni(true);
  });
  $('editor').addEventListener('pointerdown', e => {
    if (!ed.kresli && app.p.tvar.zdroj !== 'body') return;
    const c = e.target.closest('[data-bod]');
    if (c) { ed.tah = Number(c.dataset.bod); $('editor').setPointerCapture(e.pointerId); e.preventDefault(); return; }
    if (!ed.kresli) return;
    const b = bodMysi(e); if (!b) return;
    const bd = app.p.tvar.body, l = bd[bd.length - 1];
    if (l && Math.hypot(l[0] - b[0], l[1] - b[1]) < 0.5) return;
    app.zmen(q => { q.tvar.body.push(b); q.tvar.zdroj = 'body'; });
  });
  $('editor').addEventListener('pointermove', e => {
    if (ed.tah < 0) return;
    const b = bodMysi(e); if (!b) return;
    const i = ed.tah;
    app.zmen(q => { if (q.tvar.body[i]) q.tvar.body[i] = b; }, 'tah-bodu');
  });
  const konecTahu = () => { if (ed.tah >= 0) { ed.tah = -1; kresliEditor(); } };
  $('editor').addEventListener('pointerup', konecTahu); $('editor').addEventListener('pointercancel', konecTahu);
  document.querySelector('[data-zalozka="tvar"]').addEventListener('click', () => setTimeout(kresliEditor, 0));

  /* ---------- přepočet ---------- */
  const klicGeometrie = q => JSON.stringify([q.druh, q.diry, q.tvar, q.drat, q.deska, q.drazka, q.paka, q.trn, q.kalibrace, q.tisk.podlozka]);
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    try { o = OHYB.odvozene(p); } catch (e) { o = null; }
    let H = o ? OHYB.kontroly(p, o) : [{ uroven: 'chyba', text: 'Tvar nejde spočítat.', pole: ['tvar.zdroj'] }];
    chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    const kl = klicGeometrie(p);
    if (kl !== klicModelu) model = null;
    if (wasm && !chyby && o) {
      try {
        if (!model) { model = OHYB.postav(wasm, p, { o }); klicModelu = kl; }
        model.o = o;
        H = H.concat(OHYB.kontrolyModelu(p, model));
      } catch (e) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (wasm) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit – opravte chybu v záložce Kontrola.'; }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    nastavAnimaci();
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxTvar', 'boxPripravek'] });
    if (!o) return;
    souhrny();
    napovedy();
    vypisVysledky();
    vypisOhyby();
    vypisTisk();
    vypisKusovnik();
    exportDilu();
    kresliEditor();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }
  function souhrny() {
    const S = TrubkyGui.souhrn, d = p.drat.d;
    S('sDrat', `${T.DRATY[p.drat.material].nazev.split(' (')[0]} Ø ${fmt(d, 2)}`, true);
    S('sTvar', `${p.tvar.zdroj === 'predloha' ? T.PREDLOHY[p.tvar.predloha].nazev : N.zdroj[p.tvar.zdroj].split(' (')[0]} · ${o.g.ohyby.length} ohybů`, true);
    S('sDeska', `${N.kolik[p.deska.kolik].split(' ')[0]} · ${o.koliky.length} ks`, true);
    S('sDrazka', `š. ${fmt(o.drazkaW, 2)} × hl. ${fmt(p.drazka.hloubka, 2)}`, true);
    S('sPaka', `trn r ${fmt(p.paka.r, 1)} · ${o.paka.dorazy.filter(q => !q.kolize && !q.mimo).length} dorazů`, true);
    S('sTrn', `Ø ${fmt(p.trn.Di, 1)} × ${p.trn.zavitu} z. · trn Ø ${fmt(2 * o.trn.rt, 2)}`, true);
    S('sKalibrace', `${o.kal.drazky.length} drážek · ${o.kal.kol.length} kolíků`, true);
  }
  function napovedy() {
    const m = o.mat, d = p.drat.d;
    $('napDrat').textContent = `${m.nazev}: E ${fmt(m.E / 1000, 0)} GPa, mez kluzu ≈ ${fmt(m.sigma, 0)} MPa, nejmenší vnitřní poloměr ohybu ${fmt(m.rmin, 1)} × Ø = ${fmt(m.rmin * d, 2)} mm. Typické – ověřit (${OHYB.AKTUALIZACE}).`;
    $('napTvar').textContent = o.g.segs.length ? `Rozvinutá délka ${fmt(o.delka, 1)} mm, přířez ${fmt(o.prirez, 0)} mm, ${o.g.ohyby.length} ohybů${o.g.uzavreny ? ', uzavřený tvar (konce se sejdou)' : ''}.` : '';
    const D = p.deska;
    $('napDeska').textContent = D.kolik === 'tistene'
      ? `Tištěné kolíky mají poloměr = vnitřní poloměr ohybu (nejméně 0,75 mm). Volný konec drátu přenášejte nad kolíky.`
      : `Otvory Ø ${fmt(D.kolikD + D.vule, 2)} pro ocelové kolíky Ø ${fmt(D.kolikD, 1)} (hřeb, vrták, šroub); kolíky vkládejte postupně podle pořadí. Větší poloměry dostanou tištěný návlek.`;
    $('napDrazka').textContent = `Drážka ${fmt(o.drazkaW, 2)} mm (Ø ${fmt(d, 2)} + vůle ${fmt(p.drazka.vule, 2)}), hloubka ${fmt(Math.min(p.drazka.hloubka, p.drazka.tl - 0.8), 2)} mm. Na začátku a konci je kapsa pro prst – drát vyjmete páčením.`;
    const g = o.paka;
    $('napPaka').textContent = `Ohýbací kolík ${fmt(g.a, 1)} mm od osy, dorazy na kruhu r ${fmt(g.rho, 1)} mm, odpružení na trnu ${fmt(100 * (1 - g.K), 1)} % (přeohnutí je v poloze dorazů). Moment ohybu ≈ ${fmt(g.M / 1000, 2)} N·m, na konci páky ≈ ${fmt(g.Fruka, 0)} N.`;
    const t = o.trn;
    $('napTrn').textContent = `Trn Ø ${fmt(2 * t.rt, 2)} mm (pružina Ø ${fmt(p.trn.Di, 2)} se po navinutí rozvine o odpružení), navíjená délka ${fmt(t.Lnav, 1)} mm, drát ≈ ${fmt(t.delkaDratu, 0)} mm. Držák upněte na hranu ponku nebo do svěráku – klika musí přesahovat.`;
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d');
    if (!model) { el.innerHTML = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', chybaStavby); karta.innerHTML = ''; $('vSit').innerHTML = ''; $('tabDily').innerHTML = ''; return; }
    const mat = OHYB.MATERIALY[p.tisk.material], dily = model.dily;
    const V0 = dily.reduce((s, d) => s + d.objem * d.ks, 0), kusu = dily.reduce((s, d) => s + d.ks, 0);
    const od = G3D.odhadTisku(V0, mat.hustota, { dilu: kusu });
    let h = '';
    if (tvarovy(p)) {
      h += box('Rozvinutá délka', `${fmt(o.delka, 1)} mm`, `po neutrální vrstvě (k = ${fmt(p.drat.k, 2)})`);
      h += box('Přířez drátu', `${fmt(o.prirez, 0)} mm`, `${fmt(o.hmotnostDratu, 1)} g · Ø ${fmt(p.drat.d, 2)}`);
      h += box('Ohybů', `${o.g.ohyby.length}`, `${o.koliky.length} kolíků / středů`);
    }
    if (p.druh === 'trn') { h += box('Trn', `Ø ${fmt(2 * o.trn.rt, 2)} mm`, `pro vnitřní Ø ${fmt(p.trn.Di, 2)} po odpružení`); h += box('Tuhost pružiny', `${fmt(o.trn.k, 2)} N/mm`, `G·d⁴ / (8·D³·n), D/d = ${fmt(o.trn.C, 1)}`); }
    if (p.druh === 'paka') h += box('Dorazů', `${o.paka.dorazy.filter(q => !q.kolize && !q.mimo).length}`, N.dorazy[p.paka.dorazy]);
    const b0 = G3D.obal(OHYB.tiskovaPoloha(dily[0]).poz);
    h += box('Hlavní díl', `${fmt(b0[3] - b0[0], 0)} × ${fmt(b0[4] - b0[1], 0)}`, `výška ${fmt(b0[5] - b0[2], 1)} mm`);
    h += box('Objem', `${fmt(V0 / 1000, 1)} cm³`, `${kusu} ${kusu === 1 ? 'díl' : kusu < 5 ? 'díly' : 'dílů'}`);
    h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, mat.nazev);
    h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
    h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad');
    el.innerHTML = h;
    $('tabDily').innerHTML = '<thead><tr><th>Díl</th><th class="c">Kusů</th><th class="c">Rozměr (mm)</th><th class="c">Objem</th><th class="c">Hmotnost</th></tr></thead><tbody>'
      + dily.map(d => { const b = G3D.obal(OHYB.tiskovaPoloha(d).poz); return `<tr><td>${esc(d.nazev)}</td><td class="c">${d.ks}</td><td class="c">${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}</td><td class="c">${fmt(d.objem / 1000, 2)} cm³</td><td class="c">${fmt(d.objem * mat.hustota / 1000, 1)} g</td></tr>`; }).join('') + '</tbody>';
    karta.innerHTML = `<div class="titul">${esc(N.druh[p.druh])}</div>`
      + (tvarovy(p) ? `přířez <b>${fmt(o.prirez, 0)}</b> mm · <b>${o.g.ohyby.length}</b> ohybů<br>Ø <b>${fmt(p.drat.d, 2)}</b> · ${esc(o.mat.nazev.split(' (')[0])}` : '')
      + (p.druh === 'trn' ? `trn Ø <b>${fmt(2 * o.trn.rt, 2)}</b> mm · k <b>${fmt(o.trn.k, 2)}</b> N/mm` : '')
      + (p.druh === 'kalibrace' ? `${o.kal.drazky.length} drážek · ${o.kal.kol.length} kolíků` : '');
    const kont = dily.map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx) }));
    $('vSit').innerHTML = kont.map(({ d, k: c }) => box('Síť', c.uzavrena && d.teles === 1 ? '✔ těsná' : '✖ netěsná', `<span>${esc(d.nazev)}</span> · <span>${c.trojuhelniku} trojúhelníků</span>`, c.uzavrena && d.teles === 1 ? 'ok-t' : 'chyba-t')).join('')
      + box('Stavba', `${model.cas} ms`, 'manifold-3d');
  }
  function vypisOhyby() {
    const el = $('vOhyby'), tab = OHYB_SAB.tabulka(p, o), m = o.mat;
    let h = '';
    if (tvarovy(p) || o.g.ohyby.length) {
      h += box('Rozvinutá délka', `${fmt(o.delka, 2)} mm`, `rovně ${fmt(o.tv.useky.reduce((s, u) => s + u.L, 0), 1)} + oblouky ${fmt(o.g.ohyby.reduce((s, x) => s + x.delka, 0), 1)}`);
      h += box('Přířez', `${fmt(o.prirez, 1)} mm`, `+ ${fmt(p.drat.pridavek, 0)} na upnutí`);
      if (o.ohyby.length) {
        const rmin = Math.min(...o.ohyby.map(x => x.r)), maxP = Math.max(...o.ohyby.map(x => Math.abs(x.uhelOhybu - x.uhel)));
        h += box('Nejmenší vnitřní r', `${fmt(rmin, 2)} mm`, `materiál snese ${fmt(m.rmin * p.drat.d, 2)} mm`, rmin < m.rmin * p.drat.d - 1e-6 ? 'mez-t' : 'ok-t');
        h += box('Největší přeohnutí', `${fmt(maxP, 1)}°`, p.drat.kompenzace === 'rucne' ? `ručně ${fmt(p.drat.odpruzeni, 1)} %` : 'výpočet – typické, ověřit');
      }
      h += box('Ohýbat', N.poradi[tab.smer], `${o.poradi.kolizi ? `${o.poradi.kolizi}× přenést přes kolík` : 'volný konec nikde nezavadí'} (opačně ${o.poradiAlt.kolizi}×)`, o.poradi.kolizi ? 'mez-t' : 'ok-t');
    }
    if (p.druh === 'paka') {
      const g = o.paka;
      h += box('Moment ohybu', `${fmt(g.M / 1000, 2)} N·m`, 'plně plastický průřez σ·d³/6');
      h += box('Síla na konci páky', `≈ ${fmt(g.Fruka, 0)} N`, `páka ${fmt(g.L, 0)} mm`, g.Fruka > 150 ? 'mez-t' : 'ok-t');
      h += box('Na ohýbací kolík', `≈ ${fmt(g.Fkolik, 0)} N`, `ohyb kolíku ${fmt(g.sigKolik, 0)} MPa`, g.sigKolik > OHYB.MATERIALY[p.tisk.material].sigma ? 'mez-t' : 'ok-t');
    }
    if (p.druh === 'trn') {
      const g = o.trn;
      h += box('Trn', `Ø ${fmt(2 * g.rt, 2)} mm`, `odpružení: osa ${fmt(2 * g.Ri, 2)} → ${fmt(2 * g.Rf, 2)} mm`);
      h += box('Tuhost', `${fmt(g.k, 3)} N/mm`, `G ${fmt(m.G / 1000, 0)} GPa, ${p.trn.zavitu} činných závitů`);
      h += box('Délka pružiny', `${fmt(g.L0, 1)} mm`, p.trn.typ === 'tazna' ? 'včetně oček' : `stoupání ${fmt(g.stoupani, 2)} mm`);
      h += box('Drát', `≈ ${fmt(g.delkaDratu + p.drat.pridavek, 0)} mm`, `${fmt(Math.PI * p.drat.d ** 2 / 4 * (g.delkaDratu + p.drat.pridavek) * m.hustota / 1000, 1)} g`);
      h += box('Index D/d', fmt(g.C, 1), '4–12 je ideál', g.C < 4 || g.C > 16 ? 'mez-t' : 'ok-t');
    }
    el.innerHTML = h;
    if (p.druh === 'paka') {
      $('tabOhyby').innerHTML = '<thead><tr><th>Doraz</th><th class="c">Úhel po odpružení</th><th class="c">Ohýbat na</th><th class="c">Poloha otvoru</th><th>Pozn.</th></tr></thead><tbody>'
        + o.paka.dorazy.map((q, i) => `<tr><td>${i + 1}</td><td class="c">${fmt(q.cil, 1)}°</td><td class="c">${fmt(q.ohyb, 1)}°</td><td class="c">${fmt(q.fi, 1)}°</td><td>${q.kolize ? 'nevejde se' : q.mimo ? 'za lůžkem' : ''}</td></tr>`).join('') + '</tbody>';
    } else if (tab.radky.length) {
      $('tabOhyby').innerHTML = '<thead><tr><th>Krok</th><th class="c">Ohyb</th><th class="c">Značka od zač.</th><th class="c">Rovně před</th><th class="c">Úhel</th><th class="c">Ohýbat na</th><th class="c">Vnitřní r</th><th class="c">r po odpr.</th><th class="c">Oblouk</th><th class="c">Kolík x / y</th></tr></thead><tbody>'
        + tab.radky.map(r => `<tr${r.vadi.length ? ' class="akt"' : ''}><td>${r.n}</td><td class="c">${r.ohyb}</td><td class="c">${fmt(r.znacka, 1)}</td><td class="c">${fmt(r.rovne, 1)}</td><td class="c">${fmt(r.uhel, 1)}°</td><td class="c"><b>${fmt(r.uhelOhybu, 1)}°</b></td><td class="c">${fmt(r.r, 2)}</td><td class="c">${Number.isFinite(r.Rpo) ? fmt(r.Rpo - p.drat.d / 2, 1) : '∞'}</td><td class="c">${fmt(r.oblouk, 1)}</td><td class="c">${fmt(r.x, 1)} / ${fmt(r.y, 1)}</td></tr>`).join('')
        + `<tr><td colspan="3">konec</td><td class="c">${fmt(tab.konec, 1)}</td><td colspan="6"></td></tr></tbody>`;
    } else $('tabOhyby').innerHTML = '';
    const vadi = tab.radky.filter(r => r.vadi.length);
    $('vPoradi').innerHTML = p.druh === 'deska' && vadi.length ? `<p class="podnadpis graf-titul">Pořadí a překážky</p><ol class="poradi-seznam">${tab.radky.map(r => `<li${r.vadi.length ? ' class="vadi"' : ''}>ohyb ${r.ohyb}: ${fmt(r.uhel, 0)}° na ${fmt(r.uhelOhybu, 0)}°${r.vadi.length ? ` – volný konec přejde přes ${r.vadi.map(v => (o.koliky[v] ? `kolík ${v + 1}` : 'doraz')).join(', ')}` : ''}</li>`).join('')}</ol>` : '';
  }
  function vypisTisk() {
    const mat = OHYB.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, 'PETG pro kolíky a páku');
    h += box('Poloha', p.druh === 'trn' ? 'trn nastojato' : 'naplocho', 'bez podpor');
    if (model) {
      const k = kusy(), b = k.reduce((a, d) => { const x = G3D.obal(d.poz); return [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[3]), Math.max(a[3], x[4])]; }, [Infinity, Infinity, -Infinity, -Infinity]);
      const sx = b[2] - b[0], sy = b[3] - b[1], vejde = sx <= p.tisk.podlozka && sy <= p.tisk.podlozka;
      h += box('Na podložce', `${fmt(sx, 0)} × ${fmt(sy, 0)} mm`, vejde ? 'vejde se najednou' : `větší než ${fmt(p.tisk.podlozka, 0)} – tiskněte po dílech`, vejde ? 'ok-t' : 'mez-t');
      const rb = OHYB.rozborDilu(p, model), most = rb.reduce((s, x) => s + x.most, 0), previs = rb.reduce((s, x) => s + x.previs, 0);
      h += box('Převisy', previs > 3 ? `${fmt(previs, 0)} mm²` : 'žádné', most > 0.5 ? `stropy ${fmt(most, 0)} mm² (přemostí)` : `nad ${fmt(p.tisk.uhel)}° od svislice`, previs > 3 ? 'mez-t' : 'ok-t');
      const hmax = Math.max(...model.dily.map(d => G3D.obal(OHYB.tiskovaPoloha(d).poz)[5]));
      h += box('Vrstev', `${Math.ceil(hmax / p.tisk.vrstva)}`, `výška ${fmt(hmax, 1)} mm po ${fmt(p.tisk.vrstva, 2)}`);
      if (o.dlazdic > 1 && ['deska', 'drazka'].includes(p.druh)) h += box('Deska dělená', `${o.dlazdic} díly`, 'přišroubovat na prkno');
    }
    $('vTisk').innerHTML = h;
  }

  /* ---------- 3D náhled a animace ---------- */
  const kusy = () => OHYB.kusy(model, app.p);
  const pocetKroku = () => (p.druh === 'deska' || p.druh === 'drazka' ? o.g.ohyby.length : 1);
  function nastavAnimaci() {
    if (!o) return;
    const n = pocetKroku(), r = $('rozsahKrok');
    r.max = String(n); r.step = n > 1 ? '0.02' : '0.01';
    if (stavZobr.krok > n || stavZobr.plne) stavZobr.krok = n;
    r.value = String(stavZobr.krok);
    popisKroku();
  }
  function popisKroku() {
    const n = pocetKroku(), k = stavZobr.krok;
    if (p.druh === 'paka') { const dz = o.paka.dorazy.filter(q => !q.kolize && !q.mimo), cil = dz.length ? dz[dz.length - 1].cil : 90; $('popKrok').textContent = `${fmt(k * cil, 0)}° (${fmt(k * OHYB.pakaUhel(p, o), 0)}°)`; }
    else if (p.druh === 'trn') $('popKrok').textContent = `${fmt(k * p.trn.zavitu, 1)} z.`;
    else $('popKrok').textContent = n ? `${Math.min(n, Math.floor(k + 1e-6))} / ${n}` : '–';
  }
  const barvaDratu = () => T.DRATY[app.p.drat.material].barva;
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim, krok = stavZobr.krok;
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else { const s = OHYB.sestava(p, model, krok); nahled.nastav(s.dily, { novyPohled, drat: s.drat, d: p.drat.d, barvaDratu: barvaDratu() }); }
    $('legPrevisy').hidden = !(r === 'tisk' && nahled.stav.previsy);
    $('animace').hidden = r === 'tisk' || p.druh === 'kalibrace';
  }
  let posledniPaka = 0;
  function animuj(krok) {
    stavZobr.krok = krok; stavZobr.plne = krok >= pocetKroku() - 1e-9;
    $('rozsahKrok').value = String(krok);
    popisKroku();
    if (!model || stavZobr.rezim === 'tisk') return;
    if (p.druh === 'paka') {   // páka se otáčí – přestavět sestavu (nejvýš ~25×/s)
      const t = performance.now(); if (t - posledniPaka < 40 && stavZobr.hraje) return; posledniPaka = t;
      const s = OHYB.sestava(p, model, krok); nahled.nastav(s.dily, { drat: s.drat, d: p.drat.d, barvaDratu: barvaDratu() });
      return;
    }
    nahled.drat(OHYB.dratSestavy(p, o, krok), p.drat.d, barvaDratu());
  }
  $('rozsahKrok').addEventListener('input', e => { stop(); if (stavZobr.rezim === 'tisk') nastavRezim('sestava'); animuj(Number(e.target.value)); });
  let raf = 0, t0 = 0;
  function stop() { stavZobr.hraje = false; cancelAnimationFrame(raf); $('btnAnim').setAttribute('aria-pressed', 'false'); $('btnAnim').textContent = '▶'; }
  function snimek(t) {
    if (!stavZobr.hraje) return;
    const n = pocetKroku(), rychlost = n > 1 ? 0.9 : 0.25;   // ohybů za sekundu / podíl za sekundu
    const k = Math.min(n, (t - t0) / 1000 * rychlost);
    animuj(k);
    if (k >= n) { stop(); return; }
    raf = requestAnimationFrame(snimek);
  }
  $('btnAnim').addEventListener('click', () => {
    if (stavZobr.hraje) { stop(); return; }
    if (!model) return;
    if (stavZobr.rezim === 'tisk') nastavRezim('sestava');
    stavZobr.hraje = true; $('btnAnim').setAttribute('aria-pressed', 'true'); $('btnAnim').textContent = '⏸';
    t0 = performance.now(); animuj(0);
    raf = requestAnimationFrame(snimek);
  });
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => { stop(); nastavRezim(b.dataset.rezim); }));

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_ohyb_dratu_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of OHYB.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = OHYB.predvolba(v.id);
        q.tisk = OHYB.kopie(app.p.tisk);
        stop(); stavZobr.krok = 1e9;
        app.nahrad(OHYB.normalizuj(q).p);
        nahled.pohled('iso');
      });
      $('seznamPredvoleb').appendChild(b);
    }
  }

  /* ---------- export ---------- */
  function lzeExport() {
    if (!model) { Dialog.chyba(chybaStavby || 'Geometrické jádro se ještě načítá.'); return false; }
    return true;
  }
  function exportVse(co) {
    if (!lzeExport()) return;
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'ohyb dratu - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Ohýbání drátu'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || (model.dily.length < 2 && model.dily[0].ks < 2)) return;
    for (const d of model.dily) for (const [pr, typ] of [['stl', 'model/stl'], ['3mf', 'model/3mf']]) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `<span>⬇ ${pr.toUpperCase()}</span>&nbsp;–&nbsp;<span>${esc(d.nazev)}</span><span class="pozn">1 kus</span>`;
      b.addEventListener('click', () => {
        const k = G3D.tiskoveRozlozeni([d], 1, 6, app.p.tisk.podlozka);
        app.stahni(pr === 'stl' ? KRAB.stlBinarni(k, 'ohyb dratu - ' + d.jmeno) : KRAB.soubor3mf(k, d.nazev), app.jmeno('_' + d.jmeno + '.' + pr), typ);
      });
      el.appendChild(b);
    }
  }
  $('btnKalibrace').addEventListener('click', () => {
    if (!wasm) { Dialog.chyba('Geometrické jádro se ještě načítá.'); return; }
    try {
      const q = OHYB.kopie(app.p); q.druh = 'kalibrace';
      const m = OHYB.postav(wasm, q);
      app.stahni(KRAB.stlBinarni(OHYB.kusy(m, q), 'ohyb dratu - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
    } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); }
  });

  /* ---------- kusovník ---------- */
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = OHYB.kusovnik(p, model);
    $('kusovnik').innerHTML = '<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr (mm)</th><th class="c">Hmotnost / ks</th><th>Pozn.</th></tr></thead><tbody>'
      + r.map(x => `<tr class="${x.druh}"><td>${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${esc(x.rozmer || '')}</td><td class="c">${x.g ? fmt(x.g, 1) + ' g' : ''}</td><td>${esc(x.pozn || '')}</td></tr>`).join('')
      + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl, 🛒 = nakupovaná položka (rozměry typické – ověřit). Každý díl jde stáhnout zvlášť (Soubor → STL / 3MF – díl).</p>';
  }

  /* ---------- výkres / šablona 1:1 ---------- */
  let pismoSlib = null;
  function nactiPismo() {
    if (window.FONTY_JS && window.FONTY_JS['LiberationSans-Regular.ttf']) return Promise.resolve(window.FONTY_JS['LiberationSans-Regular.ttf']);
    if (pismoSlib) return pismoSlib;
    pismoSlib = new Promise(ok => {
      const s = document.createElement('script'); s.src = 'stitky_panely/fonty/LiberationSans-Regular.ttf.js';
      s.onload = () => ok((window.FONTY_JS || {})['LiberationSans-Regular.ttf'] || null);
      s.onerror = () => { pismoSlib = null; ok(null); };
      document.head.appendChild(s);
    });
    return pismoSlib;
  }
  const strana = { i: 0 };
  const stranky = () => OHYB_SAB.stranky(app.p, o, $('f_format').value);
  function kresliVykres() {
    if (!o) return;
    const s = stranky();
    strana.i = Math.max(0, Math.min(strana.i, s.length - 1));
    $('vykresNahled').innerHTML = OHYB_SAB.svgStrana(s[strana.i]);
    $('popStrana').textContent = `strana ${strana.i + 1} / ${s.length}`;
  }
  $('btnStrPred').addEventListener('click', () => { strana.i--; kresliVykres(); });
  $('btnStrDal').addEventListener('click', () => { strana.i++; kresliVykres(); });
  $('f_format').addEventListener('change', () => { strana.i = 0; kresliVykres(); });
  async function sablonaPdf() {
    if (!o) return;
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = OHYB_SAB.pdfStranky(window.jspdf.jsPDF, stranky(), { pismo, nazev: app.p.nazev || 'Ohýbání drátu' });
      app.stahni(doc.output('blob'), app.jmeno('_sablona_1-1.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const sablonaSvg = () => { if (o) { const s = stranky(); app.stahni(OHYB_SAB.svgStrana(s[Math.min(strana.i, s.length - 1)]), app.jmeno(`_strana${strana.i + 1}.svg`), 'image/svg+xml'); } };
  const laserSvg = () => { if (o) app.stahni(OHYB_SAB.svgLaser(app.p, o), app.jmeno('_laser.svg'), 'image/svg+xml'); };
  const laserDxf = () => { if (o) app.stahni(OHYB_SAB.dxfLaser(app.p, o), app.jmeno('_laser.dxf'), 'application/dxf'); };
  const csv = () => { if (o) app.stahni('﻿' + OHYB_SAB.csv(app.p, o), app.jmeno('_ohyby.csv'), 'text/csv'); };
  for (const id of ['btnSablonaPdf', 'btnSablonaPdf2', 'btnSablonaPdf3']) $(id).addEventListener('click', sablonaPdf);
  for (const id of ['btnSablonaSvg', 'btnSablonaSvg2']) $(id).addEventListener('click', sablonaSvg);
  for (const id of ['btnLaserSvg', 'btnLaserSvg2']) $(id).addEventListener('click', laserSvg);
  for (const id of ['btnLaserDxf', 'btnLaserDxf2']) $(id).addEventListener('click', laserDxf);
  for (const id of ['btnCsv', 'btnCsv2', 'btnCsv3']) $(id).addEventListener('click', csv);
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && stavZobr.rezim === 'tisk'); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tDrat', h => nahled.prepni('drat', h), true);
  app.prepinac('tTisk', h => {
    stop();
    if (h) stavZobr.rezim = 'tisk';
    else if (stavZobr.rezim === 'tisk') stavZobr.rezim = 'sestava';
    zobraz(true);
  });

  /* ---------- start ---------- */
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; prepocitej(); },
    },
  });
  window.OHYB_UI = { get p() { return app.p; }, get model() { return model; }, get o() { return o; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim, animuj };
})();
