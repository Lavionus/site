/* Svěrky a upínky – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro svěrky zvláštní: dlaždice druhů, viditelnost polí podle druhu, schémata, posuvník otevřeno–sevřeno,
   výsledky, síly s grafem, kalibrace s „Nejlépe sedí č.“ → Použít, ověřené opravy a „Opravit vše“, obrys ze SVG, kusovník,
   výkres, export). Náhled = KNOF_NAHLED. Posuvník jen přepočítá polohy dílů (SVRK_STAVBA.sestava), nic nestaví znovu. */
/* global I18N, SVRK, SVRK_STAVBA, SVRK_OPRAVY, SVRK_VYK, KNOF_NAHLED, KRAB, G3D, Dialog, TrubkyGui, MDL */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const K = SVRK, ST = SVRK_STAVBA, VY = SVRK_VYK, fmt = K.fmt, N = K.NAZVY, RAD = Math.PI / 180;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const tr = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  // věta po větě: překlad sedí na celou šablonu, ne na slepené věty
  const vety = (...a) => a.filter(Boolean).map(tr).join(' ');
  const f1 = x => fmt(x, 1);
  let p, o = null, S = null, wasm = null, model = null, klicModelu = '', chybaStavby = '', chybaJadra = '', nalezy = [], casovacOprav = null;
  const stavZobr = { rezim: 'sestava', kontext: true, s: 1 };
  const nejlepe = {};   // vybraná čísla kalibrace podle řady (jen v prohlížeči)
  const nahled = KNOF_NAHLED.vytvorNahled($('platno'), { drzPohled: true });

  const kusy = () => G3D.tiskoveRozlozeni(ST.kusy(model), app.p.tisk.sady, 6, app.p.tisk.podlozkaX);
  const app = G3D.aplikace({
    typ: 'sverky', nazev: 'Svěrky a upínky', klic: 'webapp_sverky', soubor: 'sverka', diry: true,
    normalizuj: K.normalizuj, vychozi: () => K.predvolba('c_60'),
    ulozProjekt: K.ulozProjekt, nactiProjekt: K.nactiProjekt, popis: K.popis,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Svěrka'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', t: 'tKontext' },
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  $('f_tisk_material').innerHTML = Object.entries(K.MATERIALY).map(([k, m]) => `<option value="${k}">${esc(m.nazev)}</option>`).join('');
  const prvni = {};   // první předvolba každého druhu
  for (const v of K.PREDVOLBY) { const d = v.p.druh || 'c'; if (!prvni[d]) prvni[d] = v.id; }
  /** Převezme předvolbu, ale nechá uživateli tiskárnu, materiál, vůle z kalibrace a druh díry. */
  function pouzijPredvolbu(id) {
    const q = K.predvolba(id), a = app.p;
    for (const c of ['tisk', 'vule', 'diry']) q[c] = K.kopie(a[c]);
    app.nahrad(q);
    if (stavZobr.rezim === 'kalibrace') nastavRezim('sestava');
    zobraz(true); nahled.pohled('iso');
  }
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => { if (b.dataset.dlazdice !== app.p.druh) pouzijPredvolbu(prvni[b.dataset.dlazdice]); }));

  function viditelnost() {
    p = app.p; o = K.odvozene(p); S = K.sily(p, o);
    const kovovy = p.druh !== 'c' || p.c.sroub === 'kov', vuleP = { matice: ['c', 'upinka'], dira: ['c', 'excentr', 'upinka'], zavit: ['c'], pohyb: ['excentr', 'klin'], magnet: ['celisti'] };
    const ma = (seznam, h) => seznam.split(' ').includes(h);
    document.querySelectorAll('.box [data-druh],.box [data-bez],.box [data-rohy],.box [data-tvar],.box [data-profil],.box [data-opera],.box [data-kov],.box [data-sroub],.box [data-lem],.box [data-magnety],.box [data-vule],.box [data-material],.box [data-kovzavit]').forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.druh && !ma(d.druh, p.druh)) vid = false;
      if (d.bez && ma(d.bez, p.druh)) vid = false;
      if (d.rohy && d.rohy !== p.rohy.druh) vid = false;
      if (d.tvar && !ma(d.tvar, p.rohy.tvar)) vid = false;
      if (d.profil && !ma(d.profil, p.celisti.profil)) vid = false;
      if (d.opera && d.opera !== p.upinka.opera) vid = false;
      if (d.kov && !(kovovy && (d.kov === '1' || p.kov.velikost === 'vlastni'))) vid = false;
      if (d.sroub && !(p.druh === 'c' && d.sroub === p.c.sroub)) vid = false;
      if (d.kovzavit && !(p.druh === 'upinka' || (p.druh === 'c' && kovovy))) vid = false;
      if (d.lem && !p.celisti.lem) vid = false;
      if (d.magnety && !p.celisti.magnety) vid = false;
      if (d.vule && !(vuleP[d.vule].includes(p.druh) && (p.druh !== 'c' || (d.vule === 'zavit') === !kovovy) && (d.vule !== 'magnet' || p.celisti.magnety))) vid = false;
      if (d.material && d.material !== p.tisk.material) vid = false;
      el.hidden = !vid;
    });
    document.querySelector('[data-oddil="vule"]').hidden = !document.querySelector('[data-vule]:not([hidden])');
    if (p.druh === 'celisti' && /^luzko|^vlastni/.test(p.celisti.profil)) document.querySelector('[data-oddil="dilec"]').hidden = true;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    const T = (id, ...v) => { $(id).textContent = vety(...v); };
    $('lDilec').textContent = tr(p.druh === 'celisti' && /^v_/.test(p.celisti.profil) ? 'Průměr kulatiny' : 'Tloušťka dílce');
    T('napDilec', p.druh === 'c' ? 'Jen pro náhled v sestavě – svěrka sevře cokoli do svého rozevření.' : p.druh === 'excentr' ? `Tělo se navrhne na tuto tloušťku, sevře ${f1(o.tMin)} až ${f1(o.tMax)} mm.`
      : p.druh === 'klin' ? `Tělo se navrhne na tuto tloušťku, klíny pokryjí ${f1(o.tMin)} až ${f1(o.tMax)} mm.` : p.druh === 'upinka' ? 'Podle výšky dílce se nastaví opěra.' : 'Jen pro náhled a kontrolu mezery mezi čelistmi.');
    if (p.druh === 'c') T('napC', `Mezi rameny je ${f1(o.A)} mm, aby se nad dílec vešla i patka (${f1(o.pat.H)} mm).`, `Rám je vysoký ${fmt(o.vyskaRamu, 0)} mm.`);
    if (p.druh === 'excentr') {
      T('napExc', S.samosvorny ? `Drží sama: výstřednost ${f1(o.e)} mm je pod mezí ${fmt(S.mezE, 2)} mm.` : `Nedrží sama: výstřednost ${f1(o.e)} mm je nad mezí ${fmt(S.mezE, 2)} mm.`, `Celý zdvih je ${f1(o.zdvih)} mm.`);
      T('napExcTelo', `Tělo jsou dvě zrcadlové půlky po ${f1(o.th)} mm, páka chodí mezi nimi.`);
      kresliGraf($('grafZdvihMaly'), 300, 120);
    }
    if (p.druh === 'klin') {
      T('napKlin', `Posuvem o ${fmt(o.posuv, 0)} mm dvojice zesílí o ${f1(o.zdvih)} mm.`, S.samosvorny ? `Klíny drží samy do ${f1(S.treniU)}°.` : `Klíny samy nedrží – mez je ${f1(S.treniU)}°.`);
      T('napKlinTelo', `Mezi dorazy je ${f1(o.D)} mm.`);
    }
    if (p.druh === 'rohy') {
      $('lRamA').textContent = tr(p.rohy.tvar === 'pravidelny' ? 'Délka strany' : 'Strana A');
      if (o.druh === 'popruh') {
        T('napRam', `Sada: ${o.sada.map(s => `${s.ks} × ${f1(s.w)}°`).join(', ')}.`, `Popruh kolem rámu měří ${fmt(o.popruh, 0)} mm.`);
        T('napBotka', `Drážka na popruh je ${f1(o.vd)} mm široká, botka ${f1(o.H)} mm vysoká.`);
      } else { T('napRam', 'Rovný roh, ke kterému desky přitáhnete běžnými svěrkami.'); T('napUhelnik', 'Desky se opřou o vnější hrany, čelist svěrky projde otvorem.'); }
    }
    if (p.druh === 'celisti') {
      T('napLic', /^luzko|^vlastni/.test(p.celisti.profil) ? `Lůžko je hluboké ${f1(o.hl)} mm, mezi čelistmi zbude ${f1(o.gapSv)} mm.` : /^v_/.test(p.celisti.profil) ? `V je široké ${f1(o.sirV)} mm, u kulatiny zbude mezi čelistmi ${f1(o.gapSv)} mm.` : '',
        o.profil === 'schod' ? 'Dílec leží na schodu a vyčnívá nad čelisti.' : '');
      T('napCelist', `V nejtenčím místě zbývá ${f1(o.zbyva)} mm.`, o.naBok ? 'Tiskne se nastojato na boku.' : 'Tiskne se horní hranou dolů.');
      T('napUchyceni', !p.celisti.lem && !p.celisti.magnety ? 'Bez lemu a magnetů čelist při povolení spadne.' : '', p.celisti.magnety ? 'Magnety zalepte a zkontrolujte, že se ke svěráku přitahují.' : '');
      kresliCelisti();
    }
    if (p.druh === 'upinka') {
      T('napRameno', `Na dílec jde ${fmt(100 * S.podil, 0)} % síly šroubu.`, 'Posunutím šroubu k dílci podíl roste.');
      T('napOpera', o.stupne ? `Rameno stojí na ${o.j}. stupni ve výšce ${f1(o.hop)} mm, sklon ${f1(o.sklon)}°.` : `Hlava šroubu stojí na stole, matice je v rameni zespodu. Šroub ${o.K.nazev} × ${o.Lop || '?'}.`);
      T('napDrazka', `Kámen ${f1(o.ks.hlB)} / ${f1(o.ks.krB)} mm, nad hlavou šroubu zbývá ${f1(o.nadHlavou)} mm.`);
      kresliDrazku();
    }
    if (p.druh === 'c' && !kovovy) T('napKov', `Šroub se tiskne naležato na plošce, závit Ø ${f1(o.D)} mm se stoupáním ${f1(o.P)} mm.`, S.stoupani < S.treniU ? 'Závit drží sám.' : 'Závit sám nedrží.');
    else if (o.K) T('napKov', p.druh === 'c' ? `Potřebujete šroub ${o.K.nazev} × ${o.Lb || '?'} mm a tři matice.` : p.druh === 'excentr' ? `Čep je šroub ${o.K.nazev} × ${o.Lb || '?'} mm s pojistnou maticí.` : `Upínací šroub ${o.K.nazev} × ${o.Lb || '?'} mm.`, `Rozměry matic a hlav podle DIN 934 a DIN 933 (${K.AKTUALIZACE}) – ověřte posuvkou.`);
  }

  /* ---------- schémata ---------- */
  const n1 = x => x.toFixed(1);
  const cara = b => b.map(q => n1(q[0]) + ',' + n1(q[1])).join(' ');
  /** Graf tloušťky dílce, kterou excentr právě svírá, podle natočení páky. */
  function kresliGraf(el, W, H) {
    const L = 34, R = 10, D = 22, U = 12, w = W - L - R, h = H - D - U, t0 = o.vp - o.R - o.e, t1 = o.vp - o.R + o.e, r = (t1 - t0) * 0.12;
    const X = u => L + w * u / 180, Y = t => U + h * (1 - (t - t0 + r) / (t1 - t0 + 2 * r)), t = u => o.vp - o.y(u);
    const kr = (a, b) => Array.from({ length: 61 }, (_, i) => { const u = a + (b - a) * i / 60; return [X(u), Y(t(u))]; });
    let s = '';
    for (const u of [0, 45, 90, 135, 180]) s += `<line class="mriz" x1="${n1(X(u))}" y1="${U}" x2="${n1(X(u))}" y2="${H - D}"/><text x="${n1(X(u))}" y="${H - D + 11}" text-anchor="middle">${u}°</text>`;
    for (const x of [t0, (t0 + t1) / 2, t1]) s += `<line class="mriz" x1="${L}" y1="${n1(Y(x))}" x2="${W - R}" y2="${n1(Y(x))}"/><text x="${L - 4}" y="${n1(Y(x) + 3)}" text-anchor="end">${f1(x)}</text>`;
    s += `<polyline class="krivka" fill="none" stroke="var(--accent)" stroke-width="2" points="${cara(kr(0, o.uMax))}"/><polyline class="mimo" fill="none" stroke="var(--text-faint)" stroke-dasharray="4 3" points="${cara(kr(o.uMax, 180))}"/>`;
    s += `<circle class="bod" fill="var(--accent)" cx="${n1(X(o.ts))}" cy="${n1(Y(o.t))}" r="4"/><text x="${n1(X(o.ts) + 7)}" y="${n1(Y(o.t) - 5)}">${esc(tr('sevřeno'))} ${f1(o.t)} mm</text>`;
    s += `<text x="${W - R}" y="${H - 1}" text-anchor="end">${esc(tr('natočení páky → svíraná tloušťka v mm'))}</text>`;
    el.setAttribute('viewBox', `0 0 ${W} ${H}`); el.innerHTML = s;
  }
  function kresliCelisti() {
    const c = p.celisti, sv = $('celistSchema'), vod = /vodorovne|schod|vroubky|hladka/.test(c.profil), B = vod ? o.H : o.W, g = o.gapSv, D = /^luzko/.test(c.profil) ? c.prumer : p.dilec.tloustka;
    const s = Math.min(100 / B, 250 / (2 * o.t + g)), cx = 150, cy = 60, X = x => cx + x * s, Y = y => cy - y * s;
    // obrys jedné čelisti: (hloubka od líce, poloha podél)
    const b = B / 2, H2 = o.hl, tg = Math.tan(c.uhelV / 2 * RAD);
    let L = [];
    if (/^v_/.test(c.profil)) L = [[0, -b], [0, -H2 * tg], [H2, 0], [0, H2 * tg], [0, b]];
    else if (/^luzko/.test(c.profil)) { const r = c.prumer / 2, m = o.gap / 2, a = Math.acos(Math.min(1, m / r)); L = [[0, -b]].concat(Array.from({ length: 21 }, (_, i) => { const u = -a + 2 * a * i / 20; return [r * Math.cos(u) - m, r * Math.sin(u)]; }), [[0, b]]); }
    else if (c.profil === 'schod') L = [[0, -b], [0, b - c.schodV], [H2, b - c.schodV], [H2, b]];
    else if (c.profil === 'vroubky') { const q = c.roztec, n = Math.floor((B - 4) / q); L = [[0, -b]]; for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * q; L.push([0, z - H2], [H2, z], [0, z + H2]); } L.push([0, b]); }
    else L = [[0, -b], [0, b]];
    const pl = z => `<polygon class="deska" points="${cara(L.concat([[o.t, b], [o.t, -b]]).map(q => [X(z * (g / 2 + q[0])), Y(q[1])]))}"/>`;
    let d = '';
    if (/^v_|^luzko/.test(c.profil)) d = `<circle class="cara" cx="${cx}" cy="${cy}" r="${n1(D / 2 * s)}"/>`;
    else if (c.profil === 'vlastni') d = o.body ? `<polygon class="cara" points="${cara(o.body.map(q => [X(q[1]), Y(q[0])]))}"/>` : '';
    else d = `<rect class="cara" x="${n1(X(-D / 2))}" y="${n1(Y(c.profil === 'schod' ? b + 8 : b * 0.8))}" width="${n1(D * s)}" height="${n1((c.profil === 'schod' ? c.schodV + 8 : b * 1.6) * s)}"/>`;
    sv.innerHTML = pl(-1) + pl(1) + d + `<text x="4" y="11">${esc(tr(vod ? 'pohled z boku' : 'pohled shora'))}</text>`;
  }
  function kresliDrazku() {
    const u = p.upinka, A = u.drazkaA / 2, B = u.drazkaB / 2, H = u.drazkaH, C = u.drazkaC, s = Math.min(110 / (2 * B + 16), 84 / (H + C + 6)), cx = 110, y0 = 16, X = x => cx + x * s, Y = z => y0 - z * s, w = B + 10;
    const stul = [[-w, 0], [-A, 0], [-A, -H], [-B, -H], [-B, -H - C], [B, -H - C], [B, -H], [A, -H], [A, 0], [w, 0], [w, -H - C - 6], [-w, -H - C - 6]];
    const k = o.ks, zs = -H - k.hlV, a = k.krB / 2, b = k.hlB / 2, kam = [[-b, zs], [b, zs], [b, -H], [a, -H], [a, -H + k.krV], [-a, -H + k.krV], [-a, -H], [-b, -H]];
    const tx = X(w) + 8;
    $('drazkaSchema').innerHTML = `<polygon class="cara" points="${cara(stul.map(q => [X(q[0]), Y(q[1])]))}"/><polygon class="deska" points="${cara(kam.map(q => [X(q[0]), Y(q[1])]))}"/>`
      + `<text x="${n1(tx)}" y="${n1(y0 + 3)}">${esc(tr('šířka nahoře'))} ${f1(2 * A)}</text><text x="${n1(tx)}" y="${n1(Y(-H / 2) + 3)}">${esc(tr('hloubka'))} ${f1(H)}</text>`
      + `<text x="${n1(tx)}" y="${n1(Y(-H - C / 2) + 3)}">${esc(tr('výška dole'))} ${f1(C)}</text><text x="${n1(tx)}" y="${n1(Y(-H - C) + 12)}">${esc(tr('šířka dole'))} ${f1(2 * B)}</text>`;
  }

  /* ---------- přepočet ---------- */
  function prepocitej() {
    p = app.p; o = K.odvozene(p); S = K.sily(p, o);
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    const H = K.kontroly(p);
    // geometrie závisí jen na druhu, rozměrech, dílci a vůlích – změna sil nebo tisku ji nestaví znovu
    const klic = JSON.stringify([p.druh, p[p.druh], p.kov, p.vule, p.dilec, p.diry, p.tisk.krokKalibrace]);
    if (wasm && (klic !== klicModelu || !model)) {
      model = null; chybaStavby = ''; klicModelu = klic;
      try { model = K.postav(wasm, p, { kalibrace: stavZobr.rezim === 'kalibrace' }); } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (!wasm) chybaStavby = chybaJadra;
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    const modelH = model ? ST.kontrolyModelu(p, model).map(h => Object.assign(h, { model: true })) : [];
    nalezy = H.map(h => Object.assign({}, h, { oprava: h.uroven === 'info' ? h.oprava : undefined })).concat(modelH);
    vypisKontrolu(nalezy);
    clearTimeout(casovacOprav);
    const pro = JSON.stringify(p);
    casovacOprav = setTimeout(() => {   // ověřené opravy doplnit krátce po změně, ať psaní nezdržují
      if (JSON.stringify(app.p) !== pro) return;
      nalezy = SVRK_OPRAVY.doplnOpravy(app.p, H.map(h => Object.assign({}, h))).concat(modelH);
      vypisKontrolu(nalezy);
    }, 120);
    if (souhrnPro && souhrnPro !== pro) { souhrnPro = null; $('souhrnOprav').innerHTML = ''; $('stavOprav').textContent = ''; }
    souhrny(); vypisVysledky(); vypisSily(); vypisKalibraci(); vypisTisk(); vypisKusovnik(); exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }
  function vypisKontrolu(H) {
    const chyby = H.some(h => h.uroven === 'chyba');
    app.hlaseni(H, { chybaStavby: chyby ? '' : chybaStavby, boxy: ['boxSverka', 'boxDetaily'] });
    $('btnOpravitVse').disabled = !H.some(h => h.uroven !== 'info' && !h.model);
  }
  let souhrnPro = null;
  $('btnOpravitVse').addEventListener('click', () => {
    const R = SVRK_OPRAVY.opravVse(app.p, 20);
    if (R.kroky.length) app.nahrad(R.p);
    $('souhrnOprav').innerHTML = R.kroky.length
      ? `<div class="souhrn-oprav">${esc(tr('Provedené opravy (vrátíte je Zpět ↶)'))}:<ol>${R.kroky.map(k => `<li>${esc(tr(k.nalez))} → <b>${esc(tr(k.oprava.text))}</b></li>`).join('')}</ol></div>`
      : `<div class="souhrn-oprav">${esc(tr('Nic k automatické opravě.'))}</div>`;
    $('stavOprav').textContent = R.zbyva.length ? tr(`zbývá ${R.zbyva.length}`) : tr('vše opraveno');
    souhrnPro = JSON.stringify(app.p);
  });

  /* ---------- souhrny a výsledky ---------- */
  function souhrny() {
    const s = (id, t, a = true) => TrubkyGui.souhrn(id, t, a), mm = ' mm';
    s('sDilec', f1(p.dilec.tloustka) + mm);
    if (p.druh === 'c') { s('sC', `${f1(o.G)} · ${f1(o.L)} · ${f1(o.h)} × ${f1(o.T)}`); s('sHrany', f1(p.c.srazeni) + mm); }
    if (p.druh === 'excentr') { s('sExc', `R ${f1(o.R)} · e ${f1(o.e)}`); s('sExcTelo', `${f1(o.T)} × ${f1(o.h)}`); s('sHrany', f1(p.excentr.srazeni) + mm); }
    if (p.druh === 'klin') { s('sKlin', `${f1(o.al)}° · ${f1(o.Lk)} × ${f1(o.hk)}`); s('sKlinTelo', f1(o.D) + mm); s('sHrany', f1(p.klin.srazeni) + mm); }
    if (p.druh === 'rohy') { if (o.druh === 'popruh') { s('sRam', `${o.uhly.length} × · ${f1(p.rohy.a)}` + (p.rohy.tvar === 'pravidelny' ? '' : ` × ${f1(p.rohy.b)}`)); s('sBotka', `${f1(p.rohy.rameno)} · ${f1(p.rohy.stena)}`); } else { s('sRam', '90°'); s('sUhelnik', `${f1(o.L)} × ${f1(o.S)}`); } }
    if (p.druh === 'celisti') { s('sLic', tr(N.profil[p.celisti.profil])); s('sCelist', `${f1(o.W)} × ${f1(o.H)} × ${f1(o.t)}`); s('sUchyceni', [p.celisti.lem ? tr('lem') : '', p.celisti.magnety ? tr('magnety') : ''].filter(Boolean).join(' + ') || tr('nic'), p.celisti.lem || p.celisti.magnety); }
    if (p.druh === 'upinka') { s('sRameno', `${f1(o.L)} × ${f1(o.W)} × ${f1(o.H)}`); s('sOpera', tr(N.opera[p.upinka.opera])); s('sDrazka', `${f1(p.upinka.drazkaA)} / ${f1(p.upinka.drazkaB)}`); }
    s('sKov', o.K ? o.K.nazev : p.druh === 'c' ? `Ø ${f1(o.D)} × ${f1(o.P)}` : '');
    s('sVule', p.druh === 'c' ? fmt(o.K ? p.vule.matice : p.vule.zavit, 2) + mm : fmt(p.druh === 'celisti' ? p.vule.magnet : p.druh === 'upinka' ? p.vule.matice : p.vule.pohyb, 2) + mm);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  const cas = m => (m < 60 ? m + ' min' : fmt(m / 60, 1) + ' h');
  const Nw = x => `${fmt(x, x < 10 ? 1 : 0)} N`, kg = x => `asi ${fmt(x / 9.81, x < 100 ? 1 : 0)} kg`, Nm = x => `${fmt(x, 2)} N·m`;
  function vypisVysledky() {
    let h = '';
    if (p.druh === 'c') { h += box('Rozevření', `${f1(o.G)} mm`, `vyložení ${f1(o.L)} mm`); h += box('Šroub', o.K ? `${o.K.nazev} × ${o.Lb || '?'}` : `Ø ${f1(o.D)} × ${f1(o.P)} mm`, o.K ? 'závit po celé délce' : 'tištěný'); }
    if (p.druh === 'excentr') { h += box('Sevře tloušťku', `${f1(o.tMin)}–${f1(o.tMax)} mm`, `navrženo na ${f1(o.t)} mm`); h += box('Zdvih', `${f1(o.zdvihPouz)} mm`, `celý kruh ${f1(o.zdvih)} mm`); h += box('Drží sama', S.samosvorny ? 'ano' : 'ne', `nejvýš ${fmt(S.mezE, 2)} mm výstřednosti`, S.samosvorny ? 'ok-t' : 'chyba-t'); }
    if (p.druh === 'klin') { h += box('Sevře tloušťku', `${f1(o.tMin)}–${f1(o.tMax)} mm`, `navrženo na ${f1(o.t)} mm`); h += box('Zdvih', `${f1(o.zdvih)} mm`, `posuv ${fmt(o.posuv, 0)} mm`); h += box('Drží sama', S.samosvorny ? (S.rezerva ? 'ano' : 'jen těsně') : 'ne', `mez ${f1(S.treniU)}°`, S.rezerva ? 'ok-t' : S.samosvorny ? 'mez-t' : 'chyba-t'); }
    if (p.druh === 'rohy') {
      if (o.druh === 'popruh') { h += box('Botky', o.sada.map(s => `${s.ks} × ${f1(s.w)}°`).join(' + '), `výška ${f1(o.H)} mm`); h += box('Popruh kolem rámu', `${fmt(o.popruh, 0)} mm`, `obvod rámu ${fmt(o.obvodRamu, 0)} mm`); }
      else h += box('Úhelník', `${f1(o.L)} × ${f1(o.L)} mm`, `otvory Ø ${f1(o.d)} mm`);
    }
    if (p.druh === 'celisti') { h += box('Čelist', `${f1(o.W)} × ${f1(o.H)} mm`, `tloušťka ${f1(o.t)} mm`); h += box('Mezera při sevření', `${f1(o.gapSv)} mm`, o.gap >= 0.5 ? 'čelisti svírají' : 'čelisti dosednou na sebe', o.gap >= 0.5 ? 'ok-t' : 'chyba-t'); }
    if (p.druh === 'upinka') { h += box('Na dílec jde', `${fmt(100 * S.podil, 0)} %`, 'ze síly šroubu', S.podil >= 0.5 ? 'ok-t' : 'mez-t'); h += box('Výška opěry', `${f1(o.hop)} mm`, `dílec ${f1(o.t)} mm`); h += box('Šroub', `${o.K.nazev} × ${o.Lb || '?'}`, 'hlavou do kamene'); }
    if (S.Fmax !== null) h += box('Nejvyšší síla', Nw(S.Fdop), 'doporučená, hrubý odhad');
    if (model) {
      const od = K.odhadSlicer(model.dily, p), V = model.dily.reduce((s, d) => s + d.objem * d.ks, 0) * p.tisk.sady, mat = K.material(p), b = G3D.obal(model.dily[0].poz);
      h += box(model.dily[0].nazev, `${fmt(b[3] - b[0], 0)} × ${fmt(b[4] - b[1], 0)} × ${fmt(b[5] - b[2], 0)} mm`, 'v tiskové poloze');
      h += box('Objem', `${f1(V / 1000)} cm³`, `dílů: ${od.dilu}`); h += box('Hmotnost', `${fmt(od.g, 0)} g`, `${mat.nazev}, výplň ${fmt(p.tisk.vypln, 0)} %`);
      h += box('Filament', `${f1(od.metru)} m`, 'průměr 1,75 mm'); h += box('Doba tisku', `≈ ${cas(od.minut)}`, 'hrubý odhad');
      $('vSit').innerHTML = model.dily.concat(model.kalibrace).map(d => {
        const k = KRAB.kontrolaSite(d.poz, d.idx), r = G3D.rozborTisku(d, p.tisk.uhel), ok = k.uzavrena && d.teles === 1;
        return box(d.nazev, ok ? '✔ těsná síť' : '✖ netěsná', `${k.trojuhelniku} trojúhelníků · převis ${f1(r.previs + r.most)} mm²`, ok && r.previs + r.most < 3 ? 'ok-t' : ok ? 'mez-t' : 'chyba-t');
      }).join('');
    } else { h += box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', esc(chybaStavby)); $('vSit').innerHTML = ''; }
    $('vVysledky').innerHTML = h;
    $('karta3d').innerHTML = `<div class="titul">${esc(tr(N.druh[p.druh]))}</div>` + (S.Fmax !== null ? `<span>${esc(tr('nejvyšší síla'))}</span> <b>${Nw(S.Fdop)}</b>` : p.druh === 'rohy' && o.druh === 'popruh' ? `<span>${esc(tr('popruh'))}</span> <b>${fmt(o.popruh, 0)}</b> mm` : `<b>${f1(o.L)}</b> mm`);
  }
  function vypisSily() {
    let h = '';
    const el = $('grafSily'); el.innerHTML = ''; el.style.display = 'none';
    $('lSila').textContent = tr(p.druh === 'upinka' ? 'Síla šroubu' : 'Přítlačná síla');
    if (S.Fmax !== null) h += box('Doporučená nejvyšší síla', Nw(S.Fdop), `${kg(S.Fdop)} · nejslabší: ${S.slabe.nazev}`, p.druh === 'celisti' || S.F <= S.Fmax ? 'ok-t' : 'chyba-t');
    if (p.druh === 'c') {
      h += box('Nejvyšší utahovací moment', Nm(S.Tdop), 'na šroubu'); h += box('Moment pro zadanou sílu', Nm(S.T), Nw(S.F));
      if (!o.K) h += box('Závit drží sám', S.stoupani < S.treniU ? 'ano' : 'ne', `stoupání ${f1(S.stoupani)}°, tření ${f1(S.treniU)}°`, S.stoupani < S.treniU ? 'ok-t' : 'chyba-t');
    }
    if (p.druh === 'excentr') { h += box('Síla od ruky', Nw(S.FzRuky), `${Nw(p.sily.ruka)} na konci páky, převod ${f1(S.prevod)}×`, S.FzRuky > S.Fmax ? 'mez-t' : 'ok-t'); h += box('Na páku nejvýš', Nw(S.rukaDop), 'aby tělo neprasklo'); kresliGraf(el, 560, 190); el.style.display = ''; }
    if (p.druh === 'klin') { h += box('Síla od klínu', Nw(S.FzUderu), `${Nw(p.sily.uder)} na klín, převod ${f1(S.prevod)}×`, S.FzUderu > S.Fmax ? 'mez-t' : 'ok-t'); h += box('Na klín nejvýš', Nw(S.uderDop), 'aby tělo neprasklo'); }
    if (S.hrbet) { h += box('Napětí ve hřbetu', `${f1(S.hrbet.celkem / S.hrbet.plnost)} MPa`, `dovoleno ${f1(S.dov)} MPa při ${Nw(S.F)}`, S.hrbet.celkem / S.hrbet.plnost <= S.dov ? 'ok-t' : 'chyba-t'); h += box('Svěrka se rozevře o', `${fmt(S.pruhyb, 2)} mm`, `při ${Nw(S.F)}`); }
    if (p.druh === 'rohy') {
      if (o.druh === 'popruh') { h += box('Tah v popruhu', Nw(S.F), kg(S.F)); h += box('Síla na jeden roh', S.naRoh[1] - S.naRoh[0] < 1 ? Nw(S.naRoh[0]) : `${fmt(S.naRoh[0], 0)}–${fmt(S.naRoh[1], 0)} N`, 'směrem do středu rámu'); h += box('Tlak na lepenou spáru', `${fmt(S.tlakSpary, 2)} MPa`, 'u dřeva obvykle 0,2–1 MPa'); }
      else h += box('Úhelník', 'síly nesou svěrky', 'plast jen drží pravý úhel');
    }
    if (p.druh === 'upinka') { h += box('Síla na dílec', Nw(S.Fdilec), `${fmt(100 * S.podil, 0)} % z ${Nw(S.F)}`); h += box('Síla na opěru', Nw(S.Fopera), `šroub ${f1(o.a)} mm od dílce, ${f1(o.b)} mm od opěry`); h += box('Nejvyšší utahovací moment', Nm(S.Tdop), 'na matici'); kresliPaku(el); el.style.display = ''; }
    if (p.druh === 'celisti') h += box('Utahování', 's citem', 'kovový svěrák vyvine tisíce newtonů');
    $('vSily').innerHTML = h;
    $('tabSily').innerHTML = S.mista.length ? `<thead><tr><th>${esc(tr('Místo'))}</th><th class="c">${esc(tr('Unese'))}</th><th class="c">${esc(tr('Využití'))}</th></tr></thead><tbody>` + S.mista.slice().sort((a, b) => a.F - b.F).map(x =>
      `<tr><td>${esc(tr(x.nazev))}</td><td class="c">${Nw(x.F)}</td><td class="c">${p.druh === 'celisti' ? '–' : fmt(100 * S.F / Math.max(1e-6, x.F), 0) + ' %'}</td></tr>`).join('') + '</tbody>' : '';
  }
  /** Rameno jako páka: kam se rozdělí síla šroubu. */
  function kresliPaku(el) {
    const L = 50, w = 460, X = x => L + w * x / o.xo, y = 90;
    const sip = (x, dolu, v, t) => { const d = 18 + 42 * v, y1 = dolu ? y - 8 : y + 12, y0 = dolu ? y1 - d : y1 + d, z = dolu ? -1 : 1; return `<line x1="${n1(x)}" y1="${n1(y0)}" x2="${n1(x)}" y2="${n1(y1)}" stroke="var(--accent)" stroke-width="3"/><polygon class="bod" fill="var(--accent)" points="${n1(x)},${n1(y1)} ${n1(x - 6)},${n1(y1 + 11 * z)} ${n1(x + 6)},${n1(y1 + 11 * z)}"/><text x="${n1(x)}" y="${n1(dolu ? y0 - 5 : y0 + 12)}" text-anchor="middle">${esc(t)}</text>`; };
    el.setAttribute('viewBox', '0 0 560 190');
    el.innerHTML = `<rect x="${L}" y="${y - 6}" width="${w}" height="14" rx="3" fill="var(--bg-elevated)" stroke="var(--border-strong)"/>`
      + sip(X(o.a), true, 1, `${tr('šroub')} ${Nw(S.F)}`) + sip(X(0), false, S.podil, `${tr('dílec')} ${Nw(S.Fdilec)}`) + sip(X(o.xo), false, 1 - S.podil, `${tr('opěra')} ${Nw(S.Fopera)}`);
  }

  /* ---------- kalibrace ---------- */
  function vypisKalibraci() {
    const R = K.kalibrace(p), el = $('kalRady');
    $('kalTlacitka').hidden = !R.length;
    if (!R.length) { el.innerHTML = `<p class="napoveda">${esc(tr('U tohoto druhu není co kalibrovat – díly na sebe nejsou lícované.'))}</p>`; return; }
    el.innerHTML = R.map(r => {
      const nej = nejlepe[r.id] || 0;
      const akt = K.vezmi(p, r.pole);
      const nove = nej ? fmt(r.hodnoty[nej - 1], 2) : '', ted = fmt(akt, 2);
      const stav = nej ? `nyní vůle ${ted} mm → ${nove} mm` : `nyní vůle ${ted} mm`;
      return `<div class="kal-rada" data-rada="${r.id}"><h4>${esc(tr(r.nazev))}</h4><div class="napoveda">${esc(tr(r.navod))}</div>`
        + `<div class="hodnoty">${r.hodnoty.map((x, i) => `<span class="${nej === i + 1 ? 'vybrano' : ''}">${i + 1}: ${fmt(x, 2)}</span>`).join('')}<span>${esc(tr(r.jednotka))}</span></div>`
        + `<div class="radek"><label>${esc(tr('Nejlépe sedí č.'))} <select data-kalr="${r.id}" aria-label="Nejlépe sedí – ${esc(r.nazev)}"><option value="0">–</option>${r.hodnoty.map((_, i) => `<option value="${i + 1}"${nej === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>`
        + `<button type="button" class="tl" data-kalp="${r.id}"${nej ? '' : ' disabled'}>✔ ${esc(tr('Použít'))}</button><span class="napoveda">${esc(tr(stav))}</span></div></div>`;
    }).join('');
    el.querySelectorAll('[data-kalr]').forEach(s => s.addEventListener('change', () => { nejlepe[s.dataset.kalr] = Number(s.value); vypisKalibraci(); }));
    el.querySelectorAll('[data-kalp]').forEach(b => b.addEventListener('click', () => {
      const r = K.kalibrace(app.p).find(x => x.id === b.dataset.kalp), i = nejlepe[r.id];
      if (!i) return;
      const h = r.hodnoty[i - 1];
      nejlepe[r.id] = 0;   // nová řada je vystředěná kolem použité hodnoty
      app.zmen(q => K.poloz(q, r.pole, h));
      app.naplnFormular();
      Dialog.info(`Nastavena vůle ${fmt(h, 2)} mm (vzorek č. ${i}). Vrátíte ji tlačítkem Zpět.`);
    }));
  }

  function vypisTisk() {
    const mat = K.material(p);
    let h = box('Materiál', mat.nazev, `pevnost ${fmt(mat.pevnost, 0)} MPa (orientačně)`);
    if (model) {
      const q = K.rozmeryDilu(p, o), max = q.reduce((a, b) => (b[1] * b[2] > a[1] * a[2] ? b : a)), X = p.tisk.podlozkaX - 4, Y = p.tisk.podlozkaY - 4;
      const vej = q.every(([, x, y, z]) => ((x <= X && y <= Y) || (x <= Y && y <= X)) && z <= p.tisk.podlozkaZ);
      h += box('Největší díl', `${fmt(max[1], 0)} × ${fmt(max[2], 0)} mm`, vej ? 'vejde se na podložku' : 'nevejde se – viz Kontrola', vej ? 'ok-t' : 'mez-t');
      const r = model.dily.reduce((s, d) => { const z = G3D.rozborTisku(d, Math.max(45, p.tisk.uhel)); return s + z.previs + z.most; }, 0);
      h += box('Převisy', r < 3 ? 'žádné' : `${fmt(r, 0)} mm²`, `nad ${fmt(Math.max(45, p.tisk.uhel), 0)}° od svislice`, r < 3 ? 'ok-t' : 'mez-t');
    }
    h += box('Doporučení', `počet stěn ${p.tisk.steny}, výplň ${fmt(p.tisk.vypln, 0)} %`, 'víc stěn pomůže víc než výplň');
    $('vTisk').innerHTML = h;
    $('napTisk').textContent = tr({
      c: 'Rám leží naplocho a kapsa na matici je otevřená nahoru. Patka stojí na boku, aby se vytiskla i drážka uvnitř.',
      excentr: 'Obě půlky těla leží vnější stranou dolů, páka naplocho.', klin: 'Tělo leží na boku, klíny na spodní hraně – šikmé plochy jsou svislé stěny a vyjdou přesně.',
      rohy: 'Botky i úhelník se tisknou tak, jak se používají.', celisti: 'Čelisti stojí horní hranou dolů (se schodem nastojato na boku). Použijte lem kolem dílu (brim).',
      upinka: 'Rameno leží horní plochou dolů, kámen a opěra stojí tak, aby vrstvy nesly tah šroubu.' }[p.druh]);
  }
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    $('kusovnik').innerHTML = '<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr</th><th>Pozn.</th></tr></thead><tbody>'
      + K.kusovnik(p, model).map(x => {
        const b = x.d ? G3D.obal(x.d.poz) : null;
        return `<tr class="${x.druh}"><td>${esc(tr(x.nazev))}</td><td class="c">${x.ks}</td><td class="c">${b ? `${f1(b[3] - b[0])} × ${f1(b[4] - b[1])} × ${f1(b[5] - b[2])}` : ''}</td><td>${esc(tr(x.pozn))}</td></tr>`;
      }).join('') + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl (rozměr v tiskové poloze), 🛒 = nakupovaná položka.</p>';
  }

  /* ---------- náhled ---------- */
  function zajistiKalibraci() {
    if (model && !model.kalibrace.length) {
      try { model.kalibrace = K.postav(wasm, app.p, { kalibrace: true, bezOkoli: true }).kalibrace; } catch (e) { Dialog.chyba('Kalibrační vzorky nelze sestavit: ' + (e && e.message || e)); return false; }
    }
    return !!model;
  }
  function zobraz(novyPohled) {
    const r = stavZobr.rezim;
    document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === r)));
    $('posuvnik').hidden = r !== 'sestava';
    $('legPrevisy').hidden = !(r !== 'sestava' && nahled.stav.previsy);
    if (!model) { nahled.nastav(null); return; }
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') { if (!model.kalibrace.length && K.kalibrace(p).length) zajistiKalibraci(); nahled.nastav(model.kalibrace.length ? G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 200) : null, { tisk: true, novyPohled, uhel: p.tisk.uhel }); }
    else nahled.nastav(ST.sestava(p, model, stavZobr.s, stavZobr.kontext), { novyPohled });
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
  }
  document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));
  $('btnKalNahled').addEventListener('click', () => nastavRezim('kalibrace'));
  let ceka = 0;
  $('sevreni').addEventListener('input', () => { stavZobr.s = Number($('sevreni').value) / 100; if (!ceka) ceka = requestAnimationFrame(() => { ceka = 0; zobraz(false); }); });

  /* ---------- obrys čelisti ze SVG (čtení z Modeláře) ---------- */
  $('btnObrysVzor').addEventListener('click', () => { app.zmen(q => { q.celisti.obrys = K.OBRYS_VZOR; }); app.naplnFormular(); });
  $('btnObrysSvg').addEventListener('click', () => $('souborSvg').click());
  $('souborSvg').addEventListener('change', async e => {
    const s = e.target.files[0]; e.target.value = '';
    if (!s) return;
    try {
      if (!window.ClipperLib) await G3D.nactiSkript('lib/clipper.min.js');
      if (!(window.MDL && MDL.svgNaKontury)) await G3D.nactiSkript('modelar/jadro/soubory/svg.js');
      const R = MDL.svgNaKontury(MDL.ctiSvg(await s.text()), 'silueta'), A = b => Math.abs(ST.obsah(b));
      const kont = R.kontury.map(k => (Array.isArray(k) ? k : k.body || k.vnejsi || [])).filter(b => b.length > 2).sort((a, b) => A(b) - A(a));
      if (!kont.length) throw new Error('v souboru není uzavřený tvar');
      let b = kont[0].map(q => [q[0], q[1]]);
      for (let tol = 0.05; b.length > 120 && tol < 3; tol *= 1.5) b = zjednodus(b, tol);
      app.zmen(q => { q.celisti.obrys = b.map(q2 => `${Math.round(q2[0] * 10) / 10} ${Math.round(q2[1] * 10) / 10}`).join('; '); }); app.naplnFormular();
      if (kont.length > 1) Dialog.info('Soubor má víc tvarů – použil se největší.');
    } catch (err) { Dialog.chyba('Obrys ze SVG se nepodařilo načíst: ' + (err && err.message || err)); }
  });
  /** Vynechá body, které leží na spojnici sousedů s odchylkou do tol. */
  function zjednodus(b, tol) {
    const out = [];
    for (let i = 0; i < b.length; i++) {
      const a = out.length ? out[out.length - 1] : b[b.length - 1], c = b[(i + 1) % b.length], q = b[i], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      if (Math.abs((c[0] - a[0]) * (q[1] - a[1]) - (c[1] - a[1]) * (q[0] - a[0])) / l > tol) out.push(q);
    }
    return out.length > 3 ? out : b;
  }

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_sverky_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of K.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => pouzijPredvolbu(v.id));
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
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'sverky - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Svěrka'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2) return;
    for (const d of model.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">jen tento díl, 1 kus</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni([d], 1, 6, app.p.tisk.podlozkaX), 'sverky - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  function exportKalibrace() {
    if (!K.kalibrace(app.p).length) { Dialog.info('U tohoto druhu není co kalibrovat – díly na sebe nejsou lícované.'); return; }
    if (!lzeExport() || !zajistiKalibraci()) return;
    app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 200), 'sverky - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
  }
  $('btnKalibrace').addEventListener('click', exportKalibrace);
  $('btnKalibrace2').addEventListener('click', exportKalibrace);

  /* ---------- výkres ---------- */
  function vykresTed() {
    const d = new Date(), q = app.p;
    let pohledy = [];
    if (wasm) { try { pohledy = K.postav(wasm, q, { pohledy: true, bezOkoli: true }).pohledy; } catch (e) { /* výkres bez pohledů */ } }
    const kus = model ? K.kusovnik(q, model).map(x => [tr(x.nazev), x.ks, tr(x.pozn)]) : [], S = K.sily(q);
    return VY.vykres(q, K.odvozene(q), { datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, pohledy, kusovnik: kus, hmotnost: model ? K.odhadSlicer(model.dily, q).g : 0, material: K.material(q).nazev, sila: S.Fdop });
  }
  function kresliVykres() { $('vykresNahled').innerHTML = VY.svg(vykresTed()); }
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
  async function vykresPdf() {
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = VY.pdf(window.jspdf.jsPDF, vykresTed(), { pismo, nazev: app.p.nazev || 'Svěrka' });
      app.stahni(doc.output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => app.stahni(VY.svg(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml');
  $('btnVykresPdf').addEventListener('click', vykresPdf); $('btnVykresPdf2').addEventListener('click', vykresPdf);
  $('btnVykresSvg').addEventListener('click', vykresSvg); $('btnVykresSvg2').addEventListener('click', vykresSvg);
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && stavZobr.rezim !== 'sestava'); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tKontext', h => { stavZobr.kontext = h; zobraz(false); }, true);
  app.prepinac('tTisk', h => {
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
  window.SVRK_UI = { get p() { return app.p; }, get model() { return model; }, prepocitej, nahled, app, nastavRezim, vykresTed, stavZobr, zobraz };
})();
