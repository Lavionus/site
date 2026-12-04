/* Harmonograf a elipsograf – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro stránku zvláštní: druh, viditelnost polí, souhrny, výsledky, kusovník, vrstvy obrazce s animací,
   mechanika kyvadel s posuvníky závaží a grafem periody, výroba z překližky, výkres, export po dílech, poloha ramene elipsografu).
   Náhled = KARDAN_NAHLED (díly s maticemi). Režimy: sestava, tisk (díly na podložce), kalibrace, obrazec (2D plátno). */
/* global HARMO, HARMO_GEOM, HARMO_OBR, HARMO_VYR, PANTO_SAB, KARDAN_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const K = HARMO, GE = HARMO_GEOM, OB = HARMO_OBR, VY = HARMO_VYR, fmt = K.fmt;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, wasm = null, model = null, klicModelu = '', chybaStavby = '', chybaJadra = '';
  const stavZobr = { rezim: 'sestava', theta: 40 };
  const nahled = KARDAN_NAHLED.vytvorNahled($('platno'));
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);

  const app = G3D.aplikace({
    typ: 'harmonograf', nazev: 'Harmonograf', klic: 'webapp_harmonograf', soubor: 'harmonograf', diry: true,
    normalizuj: K.normalizuj, vychozi: () => K.predvolba('harmonograf'),
    ulozProjekt: K.ulozProjekt, nactiProjekt: K.nactiProjekt, popis: K.popis,
    vezmi: K.vezmi, poloz: K.poloz,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => (stavZobr.rezim === 'obrazec' ? $('obrazec').toDataURL('image/png') : nahled.png()), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(dilyKTisku()), app.p.nazev || 'Harmonograf'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', o: 'rezObrazec', a: 'btnAnim' },
    zmenaTematu: () => { prepocitej(); },
  });

  /* ---------- výběry ---------- */
  $('f_material').innerHTML = Object.entries(K.MATERIALY).map(([k, v]) => `<option value="${k}">${esc(v.nazev)}</option>`).join('');
  $('f_drevo').innerHTML = Object.entries(K.DREVA).map(([k, v]) => `<option value="${k}">${esc(v.nazev)} · ${fmt(v.hustota, 2)} g/cm³</option>`).join('');
  $('f_napln').innerHTML = Object.entries(K.NAPLNE).map(([k, v]) => `<option value="${k}">${esc(v.nazev)} · ${fmt(v.hustota, 1)} kg/l</option>`).join('');
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.dlazdice === app.p.druh) return;
    zastavAnimaci();
    app.zmen(q => { q.druh = b.dataset.dlazdice; q.nazev = { harmonograf: 'Harmonograf', elipsograf: 'Elipsograf', kalibrace: 'Kalibrace vůlí' }[q.druh]; });
    app.naplnFormular();
    if (stavZobr.rezim === 'obrazec' && app.p.druh === 'kalibrace') nastavRezim('sestava');
    nahled.pohled('iso');
  }));

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    const tri = p.hg.sestava === 'tri';
    document.querySelectorAll('[data-druh]').forEach(el => { el.hidden = !seznam(el.dataset.druh).includes(p.druh); });
    document.querySelectorAll('[data-tri]').forEach(el => { if (!tri) el.hidden = true; else if (!el.matches('[data-druh]')) el.hidden = false; });
    document.querySelectorAll('[data-nast]').forEach(el => { el.hidden = el.dataset.nast !== p.el.nastaveni; });
    for (const j of [2, 3]) { const el = $(`f_k${j}s`); el.readOnly = p.hg.ladit; el.title = p.hg.ladit ? 'Naladěno na poměr – vypněte ladění, chcete-li polohu zadat ručně' : 'Vzdálenost středu misky od osy závěsu'; }
    $('simHarm').hidden = p.druh !== 'harmonograf'; $('simEl').hidden = p.druh !== 'elipsograf';
    $('vNahoda').hidden = p.druh !== 'harmonograf';
    $('rezObrazec').hidden = p.druh === 'kalibrace';
    document.querySelector('[data-rezim="kalibrace"]').hidden = p.druh === 'kalibrace';
    $('rezUhel').hidden = !(p.druh === 'elipsograf' && stavZobr.rezim === 'sestava');
    $('f_k3z').querySelector('[value="osa"]').textContent = 'osa (jen y)';
  }

  /* ---------- přepočet ---------- */
  /** Klíč modelu: bez simulace, názvu a parametrů, které geometrii nemění (poloha a hmotnost závaží, útlum, poměr). */
  function klicGeometrie(q, kal) {
    const c = K.kopie(q); delete c.nazev; delete c.sim; delete c.vyroba;
    for (const j of [1, 2, 3]) { delete c.hg['k' + j].s; delete c.hg['k' + j].m; delete c.hg['k' + j].utlum; }
    delete c.hg.pomer; delete c.hg.pomer3; delete c.hg.ladit; delete c.el.uhel;
    if (q.druh === 'elipsograf') delete c.hg; else if (q.druh === 'harmonograf') delete c.el;
    return JSON.stringify(c) + kal;
  }
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = K.kontroly(p);
    chybaStavby = chybaJadra;
    const kal = stavZobr.rezim === 'kalibrace' || p.tisk.kalibrace;
    const klic = klicGeometrie(p, kal);
    if (wasm) {
      if (klic !== klicModelu || !model) {
        model = null;
        try { model = GE.postav(wasm, p, { kalibrace: kal }); klicModelu = klic; } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); klicModelu = ''; }
      }
      if (model) H = H.concat(GE.kontrolyModelu(p, model));
    }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    obnovPole();
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxMech', 'boxDily'] });
    vypisVysledky();
    souhrny();
    vypisMechaniku();
    vypisObrazec();
    exportDilu();
    vypisVyrobu();
    vypisTisk();
    if (!$('vykresObsah').closest('[hidden]')) kresliVykres();
  }
  /** Pole, která normalizace dopočítá (ladění závaží, poloosy na řadě otvorů) – přepsat, když nejsou rozepsaná. */
  function obnovPole() {
    for (const [id, c] of [['f_k2s', 'hg.k2.s'], ['f_k3s', 'hg.k3.s'], ['f_a', 'el.a'], ['f_b', 'el.b'], ['f_amax', 'el.aMax'], ['f_pomer', 'hg.pomer'], ['f_pomer3', 'hg.pomer3']]) {
      const el = $(id); if (!el || el === document.activeElement) continue;
      const h = K.vezmi(p, c), t = typeof h === 'number' ? fmt(h, 2) : String(h).replace('.', ',');
      if (el.value !== t) el.value = typeof h === 'number' ? t : h;
    }
  }
  const N = K.NAZVY;
  function souhrny() {
    const S = (id, t, ok = true) => TrubkyGui.souhrn(id, t, ok);
    if (p.druh === 'harmonograf') {
      const ky = K.kyvadlaSestavy(p);
      S('sSestava', `${p.hg.sestava === 'tri' ? '3 kyvadla' : '2 kyvadla'} · ${p.hg.pomer.replace('.', ',')}${p.hg.ladit ? ' (laděno)' : ''}`);
      for (const x of ky) S('sK' + x.j, x.Ty.ok ? `T ${fmt(x.Ty.T, 3)} s · závaží ${fmt(x.k.m, 1)} kg v ${fmt(x.k.s, 0)}` : 'nestabilní', x.Ty.ok);
      const o = K.rozmeryHg(p), Vm = o.objemMisky / 1e6;
      S('sTyc', `Ø ${fmt(p.hg.tyc, 0)} ${K.DREVA[p.hg.drevo].nazev} · miska ${fmt(Vm, 2)} l`);
      S('sStolek', `${fmt(p.hg.stolek, 0)} mm · lišta ${fmt(p.hg.listaS, 0)} × ${fmt(p.hg.listaV, 0)} · pero Ø ${fmt(p.hg.pero, 1)}`);
      const r = K.ramHg(p);
      S('sRam', `${fmt(r.L, 0)} × ${fmt(r.W, 0)} · výška ${fmt(r.Hdesky, 0)} mm`);
      $('napSestava').innerHTML = p.hg.sestava === 'tri'
        ? 'Kyvadlo 1 nese stolek na kardanu (rotační pohyb), kyvadla 2 a 3 kývají jen ve směru x a y a jejich ramena se potkají v držáku pera (oko ramene 3 na držáku ramene 2).'
        : 'Kyvadlo 1 nese stolek s papírem, kyvadlo 2 rameno s perem. Na kardanu kývají obě ve směru x i y – obrazec je kombinace obou pohybů.';
      $('napTyc').textContent = `Miska pojme ${fmt(Vm, 2)} l – ${Object.values(K.NAPLNE).map(n => `${n.nazev} ${fmt(Vm * n.hustota, 1)} kg`).join(', ')} (sypné hustoty typické – ověřit vážením).`;
      $('napRam').textContent = `Nohy ${fmt(r.noha, 0)} mm, deska ${fmt(r.L, 0)} × ${fmt(r.W, 0)} × ${fmt(p.hg.deska, 0)} mm. Rám zavětrujte příčkami – kývání kyvadel ho rozkmitá.`;
    } else if (p.druh === 'elipsograf') {
      const o = K.rozmeryEl(p);
      S('sPoloosy', `a ${fmt(p.el.a, 1)} × b ${fmt(p.el.b, 1)} · ${N.nastaveni[p.el.nastaveni]}`);
      S('sDeska', `Ø ${fmt(p.el.deska, 0)} · drážka ${fmt(o.w1, 1)}/${fmt(o.w2, 1)} · vůle ${fmt(p.el.vule, 2)}`);
      S('sCep', `Ø ${fmt(p.el.cep, 1)} · vůle ${fmt(p.el.vuleCepu, 2)} · ${p.el.sroub}`);
      S('sRamenoEl', `${fmt(o.delkaRamene, 0)} × ${fmt(o.wA, 0)} × ${fmt(o.tA, 0)} · pero Ø ${fmt(p.el.pero, 1)}`);
      $('napPoloosy').innerHTML = `Kluzák X (drážka x) je <b>b</b> od pera, kluzák Y <b>a</b> od pera. Rameno umí a i b od ${fmt(o.bStart, 0)} do ${fmt(o.aMax, 0)} mm${p.el.nastaveni === 'otvory' ? ` po ${fmt(p.el.krok, 1)} mm` : ' plynule'};`
        + ` a − b musí být ${fmt(o.rozdilMin, 1)}–${fmt(o.rozdilMax, 1)} mm (kluzáky se nesrazí v kříži a nevyjedou z desky).`;
    } else {
      S('sDeska', `drážka ${fmt(p.el.krk, 1)} · vůle ${fmt(p.el.vule, 2)} ± 2 × ${fmt(p.tisk.krok, 2)}`);
      S('sCep', `Ø ${fmt(p.el.cep, 1)} · vůle ${fmt(p.el.vuleCepu, 2)}`);
    }
  }
  const dilyKTisku = () => (model ? model.tisk.concat(p.tisk.kalibrace ? model.kalibrace : []) : []);
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d');
    if (!model) { el.innerHTML = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', chybaStavby); karta.innerHTML = ''; $('vSit').innerHTML = ''; $('kusovnik').innerHTML = ''; return; }
    const mat = K.MATERIALY[p.tisk.material], dily = dilyKTisku(), V = dily.reduce((s, d) => s + d.objem, 0);
    const od = G3D.odhadTisku(V, mat.hustota, { dilu: dily.length });
    let h = '', titul = '';
    if (p.druh === 'harmonograf') {
      const ky = K.kyvadlaSestavy(p), r = K.ramHg(p), f1 = ky[0].Ty.ok ? 1 / ky[0].Ty.T : 0;
      for (const x of ky) h += box(`Kyvadlo ${x.j} – ${x.role}`, x.Ty.ok ? `T ${fmt(x.Ty.T, 3)} s` : '✖ nestabilní', x.Ty.ok ? `f ${fmt(1 / x.Ty.T, 3)} Hz${x.j > 1 && f1 ? ` · poměr ${fmt(1 / x.Ty.T / f1, 3)}` : ''}${x.kard ? ` · x ${fmt(x.Tx.T, 3)} s` : ''}` : 'těžiště nad osou', x.Ty.ok ? '' : 'chyba-t');
      h += box('Rám', `${fmt(r.L, 0)} × ${fmt(r.W, 0)} mm`, `deska ve výšce ${fmt(r.Hdesky, 0)} mm, nohy ${fmt(r.noha, 0)} mm`);
      titul = `${p.hg.sestava === 'tri' ? '3' : '2'} kyvadla · ${p.hg.pomer.replace('.', ',')}`;
    } else if (p.druh === 'elipsograf') {
      const o = K.rozmeryEl(p);
      h += box('Elipsa', `${fmt(2 * p.el.a, 0)} × ${fmt(2 * p.el.b, 0)} mm`, `a ${fmt(p.el.a, 1)}, b ${fmt(p.el.b, 1)}, obvod ${fmt(OB.obvodElipsy(p.el.a, p.el.b), 0)} mm`);
      h += box('Rozsah', `a, b ${fmt(o.bStart, 0)}–${fmt(o.aMax, 0)} mm`, `a − b ${fmt(o.rozdilMin, 0)}–${fmt(o.rozdilMax, 0)} mm`);
      titul = `elipsa ${fmt(2 * p.el.a, 0)} × ${fmt(2 * p.el.b, 0)} mm`;
    } else titul = 'kalibrační vzorek';
    let nejv = 0, jm = '';
    for (const d of model.dily) { const b = G3D.obal(d.poz), s = Math.max(b[3] - b[0], b[4] - b[1]); if (s > nejv) { nejv = s; jm = d.nazev; } }
    h += box('Díly k tisku', `${dily.length}`, `největší ${fmt(nejv, 0)} mm (${esc(jm.split(' (')[0])}) · podložka ${fmt(p.tisk.podlozkaX, 0)} × ${fmt(p.tisk.podlozkaY, 0)}`);
    h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, `${mat.nazev}, plné díly · ${fmt(V / 1000, 1)} cm³`);
    h += box('Filament', `${fmt(od.metru, 1)} m`, 'průměr 1,75 mm');
    h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad, plné díly');
    el.innerHTML = h;
    const radky = model.dily.concat(p.tisk.kalibrace ? model.kalibrace : []);
    $('kusovnik').innerHTML = `<table class="tabulka"><thead><tr><th>Díl k tisku</th><th class="c">Kusů</th><th class="c">Rozměr</th><th class="c">Objem</th></tr></thead><tbody>`
      + radky.map(d => { const b = G3D.obal(d.poz); return `<tr><td>${esc(d.nazev)}</td><td class="c">${d.kusu}</td><td class="c">${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}</td><td class="c">${fmt(d.objem / 1000, 2)} cm³</td></tr>`; }).join('')
      + K.nakup(p).map(x => `<tr><td colspan="3">+ ${esc(x.oznaceni)}</td><td class="c">${x.kusu} ks</td></tr>`).join('') + '</tbody></table>';
    const tit = { sestava: 'Sestava', tisk: 'Díly k tisku', kalibrace: 'Kalibrační vzorek', obrazec: 'Obrazec' }[stavZobr.rezim];
    karta.innerHTML = `<div class="titul">${tit}</div>${esc(titul)}<br><b>${dily.length}</b> dílů · <b>${fmt(od.g, 0)}</b> g ${esc(mat.nazev)}`;
    $('vSit').innerHTML = model.dily.concat(model.kalibrace).map(d => { const k = KRAB.kontrolaSite(d.poz, d.idx), ok = k.uzavrena && d.teles === 1; return box('Síť – ' + esc(d.nazev), ok ? '✔ těsná' : '✖ chyba', `${k.trojuhelniku} trojúhelníků, objem ${fmt(d.objem / 1000, 2)} cm³`, ok ? 'ok-t' : 'chyba-t'); }).join('')
      + box('Stavba', `${model.cas} ms`, 'manifold-3d');
  }
  function vypisTisk() {
    const kr = p.tisk.krok, e = p.el;
    let h = [1, 2, 3, 4, 5].map(i => box(`Drážka / otvor ${i}`, `vůle ${fmt(e.vule + (i - 3) * kr, 2)}`, `otvor čepu Ø ${fmt(e.cep + e.vuleCepu + (i - 3) * kr, 2)} mm`, i === 3 ? 'ok-t' : '')).join('');
    h += [1, 2, 3].map(i => box(`Sedlo 608 – ${i}`, `Ø ${fmt(22 + p.tisk.uloz608 + (i - 2) * 0.1, 2)}`, `uložení ${fmt(p.tisk.uloz608 + (i - 2) * 0.1, 2)} mm`, i === 2 ? 'ok-t' : '')).join('');
    $('vKal').innerHTML = h;
    $('napTisk').innerHTML = p.druh === 'harmonograf'
      ? 'Ložiskové domky se tisknou <b>na boku</b> (sedlo ložiska svisle, kruhové), vodorovné díry pro šrouby jsou kapky. Ložisko zalisujte svěrákem přes podložku. Náboj, příruba, miska a spojky se tisknou jak stojí, příruba a hlava ramene deskou dolů. Doporučeno PETG, 3–4 perimetry, výplň 30 %, domky a náboje 50 %.'
      : 'Deska se tiskne <b>drážkami nahoru</b> – rybina má stěny 45° a tiskne se bez podpor; kluzák leží na široké základně, čep límcem dolů, rameno naplocho. <b>Kalibrace:</b> zkušební kluzák zkoušejte v drážkách 1–5 – zvolte tu, kde klouže bez viklání, a její vůli zapište do pole Vůle drážky; stejně čep v otvorech.';
  }

  /* ---------- obrazec: vrstvy a simulace ---------- */
  const vrstvyP = () => (p.druh === 'elipsograf' ? p.sim.elips : p.sim.harm);
  const aktivni = () => (p.druh === 'elipsograf' ? p.sim.aktE : p.sim.aktH);
  const simCache = new Map();
  function simData(v, i) {
    if (p.druh === 'elipsograf') return OB.elipsaBody(v, 720);
    const klic = JSON.stringify([p.hg, p.sim.cas, p.sim.papir, v.k1, v.k2, v.k3, p.tisk.uloz608]);
    if (simCache.has(klic)) return simCache.get(klic);
    const b = OB.harmBody(p, v);
    if (simCache.size > 24) simCache.clear();
    simCache.set(klic, b);
    void i;
    return b;
  }
  const viditelne = () => (p.druh === 'kalibrace' ? [] : vrstvyP().map((v, i) => ({ v, i, b: simData(v, i) })).filter(x => !x.v.skryta));
  const KOMP = [['ax', 'A<sub>x</sub>', 'mm'], ['ay', 'A<sub>y</sub>', 'mm'], ['px', 'φ<sub>x</sub>', '°'], ['py', 'φ<sub>y</sub>', '°'], ['roz', 'rozladění', '%']];
  function vypisObrazec() {
    if (p.druh === 'kalibrace') { $('vrstvy').innerHTML = ''; $('souhrnVrstvy').textContent = ''; $('napObrazec').textContent = 'Kalibrační vzorek nekreslí – zvolte harmonograf nebo elipsograf.'; return; }
    const vr = vrstvyP(), akt = aktivni();
    $('vrstvy').innerHTML = vr.map((x, i) => `<button type="button" data-vrstva="${i}" aria-pressed="${i === akt}" class="${x.skryta ? 'skryta' : ''}" title="Vrstva ${i + 1}"><i style="background:${esc(x.barva)}"></i>${i + 1}${p.druh === 'elipsograf' ? `: ${fmt(x.a, 0)} × ${fmt(x.b, 0)}` : ''}</button>`).join('');
    const v = vr[akt];
    $('vOdebrat').disabled = vr.length < 2; $('vPridat').disabled = vr.length >= 8; $('eSoustredne').disabled = vr.length >= 8;
    if (p.druh === 'harmonograf') {
      const ky = K.kyvadlaSestavy(p);
      $('tabSim').innerHTML = `<thead><tr><th>Kyvadlo</th>${KOMP.map(([, n, j]) => `<th>${n} <span class="pozn">${j}</span></th>`).join('')}</tr></thead><tbody>`
        + ky.map(x => `<tr><td>${x.j} · ${esc(x.role)}</td>${KOMP.map(([c]) => {
          const vyp = (c === 'ax' || c === 'px') ? x.smer === 'y' : (c === 'ay' || c === 'py') ? x.smer === 'x' : false;
          const h = v['k' + x.j][c];
          return `<td><input type="text" inputmode="decimal" data-typ="vlastni" data-komp="${x.j}:${c}" value="${fmt(h, 2)}"${vyp ? ' disabled' : ''} aria-label="${esc(`Kyvadlo ${x.j} ${c}`)}"></td>`;
        }).join('')}</tr>`).join('') + '</tbody>';
      $('vBarvaH').value = v.barva;
      const viz = viditelne(), b = simData(v, akt), ky2 = b.ky;
      $('souhrnVrstvy').innerHTML = `Vrstva ${akt + 1}: obrazec <b>${fmt(b.box[2] - b.box[0], 0)} × ${fmt(b.box[3] - b.box[1], 0)}</b> mm, kreslí <b>${fmt(b.t1, 0)}</b> s, čára <b>${fmt(b.delka / 1000, 1)}</b> m · `
        + ky2.map(k => `ω${k.j} ${fmt(k.wy, 3)}${k.smer === 'xy' && Math.abs(k.wx - k.wy) > 1e-6 ? ` / ${fmt(k.wx, 3)}` : ''} rad/s`).join(', ') + ` · viditelných vrstev ${viz.length}`;
      $('napObrazec').innerHTML = 'Frekvence ω = 2π / T jsou z mechaniky – posuňte závaží (🧮 Mechanika) a obrazec se změní. A = amplituda v mm na papíře (u stolku i pera nejvýš „výška nad osou × sin výkyvu“), φ = fáze startu, rozladění = posun frekvence v procentech (jemné doladění). Útlum podle poločasů kyvadel.'
        + ' Pro kreslení bez mechaniky je <a href="spirograf.html" target="_top">✒️ 2D Spirograf</a>.';
    } else {
      $('eA').value = fmt(v.a, 1); $('eB').value = fmt(v.b, 1); $('eU').value = fmt(v.uhel, 1); $('vBarvaE').value = v.barva;
      const b = simData(v, akt);
      $('souhrnVrstvy').innerHTML = `Vrstva ${akt + 1}: elipsa <b>${fmt(2 * b.a, 0)} × ${fmt(2 * b.b, 0)}</b> mm, obvod <b>${fmt(OB.obvodElipsy(b.a, b.b), 1)}</b> mm, a − b ${fmt(b.a - b.b, 1)} mm`;
      $('napObrazec').innerHTML = 'Každá vrstva je jedna elipsa: kluzák X ve vzdálenosti b od pera, kluzák Y ve vzdálenosti a. Soustředné elipsy mají stejné a − b (oba čepy se posunou o stejný krok) – kluzáky zůstanou v drážkách. Natočení = deska pootočená na papíře.';
    }
    kresliObrazec();
  }
  const zmenVrstvu = (f, sl) => app.zmen(q => { const vr = q.druh === 'elipsograf' ? q.sim.elips : q.sim.harm, i = q.druh === 'elipsograf' ? q.sim.aktE : q.sim.aktH; f(vr[i], q); }, sl);
  $('vrstvy').addEventListener('click', e => {
    const b = e.target.closest('[data-vrstva]'); if (!b) return;
    const i = Number(b.dataset.vrstva);
    app.zmen(q => { if (q.druh === 'elipsograf') q.sim.aktE = i; else q.sim.aktH = i; });
  });
  $('tabSim').addEventListener('change', e => {
    const el = e.target.closest('[data-komp]'); if (!el) return;
    const [j, c] = el.dataset.komp.split(':'), x = G3D.ctiCislo(el.value);
    if (!Number.isFinite(x)) { el.classList.add('spatne'); return; }
    zmenVrstvu(v => { v['k' + j][c] = x; });
  });
  $('vBarvaH').addEventListener('input', e => zmenVrstvu(v => { v.barva = e.target.value; }, 'barva'));
  $('vBarvaE').addEventListener('input', e => zmenVrstvu(v => { v.barva = e.target.value; }, 'barva'));
  for (const [id, c] of [['eA', 'a'], ['eB', 'b'], ['eU', 'uhel']]) $(id).addEventListener('change', e => { const x = G3D.ctiCislo(e.target.value); if (Number.isFinite(x)) zmenVrstvu(v => { v[c] = x; }); else e.target.classList.add('spatne'); });
  $('eMech').addEventListener('click', () => zmenVrstvu((v, q) => { v.a = q.el.a; v.b = q.el.b; }));
  $('eSoustredne').addEventListener('click', () => app.zmen(q => {
    // stejné a − b (oba čepy o stejný krok): nejdřív ven do konce ramene, pak dovnitř, dokud pero obejde desku
    const v = q.sim.elips[q.sim.aktE], krok = q.el.nastaveni === 'otvory' ? q.el.krok : 5, o = K.rozmeryEl(q);
    const pridej = (a, b) => q.sim.elips.push(K.normVrstvaE({ a, b, uhel: v.uhel, barva: K.BARVY[q.sim.elips.length % K.BARVY.length] }, q.sim.elips.length));
    for (let i = 1; q.sim.elips.length < 8 && v.a + i * krok <= o.aMax + 1e-9; i++) pridej(v.a + i * krok, v.b + i * krok);
    for (let i = 1; q.sim.elips.length < 8 && v.b - i * krok >= o.R + o.Rr + 2 - 1e-9; i++) pridej(v.a - i * krok, v.b - i * krok);
  }));
  $('vPridat').addEventListener('click', () => app.zmen(q => {
    if (q.druh === 'elipsograf') {
      if (q.sim.elips.length >= 8) return;
      const a = q.sim.elips[q.sim.aktE];
      q.sim.elips.push(K.normVrstvaE(Object.assign({}, a, { uhel: a.uhel + 30, barva: K.BARVY[q.sim.elips.length % K.BARVY.length] }), q.sim.elips.length));
      q.sim.aktE = q.sim.elips.length - 1;
    } else {
      if (q.sim.harm.length >= 8) return;
      const a = K.kopie(q.sim.harm[q.sim.aktH]);
      a.barva = K.BARVY[q.sim.harm.length % K.BARVY.length]; a.skryta = false; a.k2.px += 30; a.k2.roz += 0.1;
      q.sim.harm.push(K.normVrstvaH(a, q.sim.harm.length)); q.sim.aktH = q.sim.harm.length - 1;
    }
  }));
  $('vSkryt').addEventListener('click', () => zmenVrstvu(v => { v.skryta = !v.skryta; }));
  $('vOdebrat').addEventListener('click', () => app.zmen(q => {
    const vr = q.druh === 'elipsograf' ? q.sim.elips : q.sim.harm, k = q.druh === 'elipsograf' ? 'aktE' : 'aktH';
    if (vr.length > 1) { vr.splice(q.sim[k], 1); q.sim[k] = Math.min(q.sim[k], vr.length - 1); }
  }));
  /** 🎲 Náhodný vzor: amplitudy 40–100 % dovoleného výkyvu, fáze, rozladění ±0,8 % (stolek bez rozladění). */
  $('vNahoda').addEventListener('click', () => zmenVrstvu((v, q) => {
    const r = (a, b) => a + (b - a) * Math.random(), ky = K.kyvadlaSestavy(q);
    for (const x of ky) {
      const c = v['k' + x.j], A = Math.floor(x.amax);
      c.ax = x.smer === 'y' ? 0 : Math.round(r(0.4, 1) * A); c.ay = x.smer === 'x' ? 0 : Math.round(r(0.4, 1) * A);
      c.px = Math.round(r(0, 360)); c.py = Math.round(r(0, 360)); c.roz = x.j === 1 ? 0 : Math.round(r(-0.8, 0.8) * 100) / 100;
    }
  }));

  /* ---------- 2D plátno obrazce a animace ---------- */
  const plat = $('obrazec');
  const anim = { bezi: false, vrstva: 0, t: 0, raf: 0, posl: 0 };
  function velikostPlatna() {
    const r = plat.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(10, Math.round(r.width * dpr)), h = Math.max(10, Math.round(r.height * dpr));
    if (plat.width !== w || plat.height !== h) { plat.width = w; plat.height = h; }
    return { w, h, dpr };
  }
  /** Kreslí papír, (u elipsografu desku a mechanismus) a vrstvy do postupu animace. */
  function kresli(ctx, w, h, vol = {}) {
    const vr = viditelne(), dpr = vol.dpr || 1, el = p.druh === 'elipsograf';
    ctx.save();
    ctx.fillStyle = vol.pozadi || '#ffffff'; ctx.fillRect(0, 0, w, h);
    const [Lp, Sp] = K.FORMATY[p.sim.papir];
    const B = [-Lp / 2, -Sp / 2, Lp / 2, Sp / 2];
    for (const x of vr) { B[0] = Math.min(B[0], x.b.box[0]); B[1] = Math.min(B[1], x.b.box[1]); B[2] = Math.max(B[2], x.b.box[2]); B[3] = Math.max(B[3], x.b.box[3]); }
    const okraj = 14 * dpr, m = Math.min((w - 2 * okraj) / (B[2] - B[0]), (h - 2 * okraj) / (B[3] - B[1]));
    const X = x => w / 2 + (x - (B[0] + B[2]) / 2) * m, Y = y => h / 2 - (y - (B[1] + B[3]) / 2) * m;
    if (!vol.bezPapiru) { ctx.strokeStyle = 'rgba(120,120,130,.55)'; ctx.lineWidth = 1 * dpr; ctx.setLineDash([6 * dpr, 4 * dpr]); ctx.strokeRect(X(-Lp / 2), Y(Sp / 2), Lp * m, Sp * m); ctx.setLineDash([]); }
    const akt = vr.find(x => x.i === (vol.anim ? anim.vrstva : aktivni())) || vr[0];
    if (el && !vol.bezPapiru) {      // deska elipsografu s drážkami (natočená podle aktivní vrstvy)
      const o = K.rozmeryEl(p), f = akt ? akt.v.uhel * Math.PI / 180 : 0, c = Math.cos(f), s = Math.sin(f);
      ctx.fillStyle = 'rgba(79,134,217,.10)'; ctx.strokeStyle = 'rgba(79,134,217,.55)'; ctx.lineWidth = 1 * dpr;
      ctx.beginPath(); ctx.arc(X(0), Y(0), o.R * m, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
      ctx.lineWidth = Math.max(1, o.w1 * m); ctx.strokeStyle = 'rgba(79,134,217,.22)';
      ctx.beginPath(); ctx.moveTo(X(-o.R * c), Y(-o.R * s)); ctx.lineTo(X(o.R * c), Y(o.R * s)); ctx.moveTo(X(o.R * s), Y(-o.R * c)); ctx.lineTo(X(-o.R * s), Y(o.R * c)); ctx.stroke();
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    let pero = null;
    for (const x of vr) {
      const b = x.b, n = b.n;
      let konec = n;
      if (vol.anim) {
        if (x.i > anim.vrstva) continue;
        if (x.i === anim.vrstva) konec = Math.min(n, Math.floor(el ? anim.t / (2 * Math.PI) * n : anim.t / b.t1 * n));
      }
      if (konec < 1) continue;
      ctx.strokeStyle = x.v.barva; ctx.lineWidth = Math.max(0.6 * dpr, (vol.tloustka || p.sim.tloustka) * m);
      ctx.beginPath(); ctx.moveTo(X(b.body[0]), Y(b.body[1]));
      for (let i = 1; i <= konec; i++) ctx.lineTo(X(b.body[2 * i]), Y(b.body[2 * i + 1]));
      ctx.stroke();
      if (vol.anim && x.i === anim.vrstva) pero = [b.body[2 * konec], b.body[2 * konec + 1], x.v.barva];
    }
    if (el && akt && !vol.bezPapiru) {   // mechanismus elipsografu v poloze θ
      const o = K.rozmeryEl(p), th = vol.anim ? anim.t : stavZobr.theta * Math.PI / 180, q = OB.mechEl(akt.v, th);
      const a = Math.max(akt.v.a, akt.v.b), konec = [q.P[0] + q.u[0] * (a + 10), q.P[1] + q.u[1] * (a + 10)];
      ctx.strokeStyle = 'rgba(181,101,201,.45)'; ctx.lineWidth = Math.max(2, o.wA * m);
      ctx.beginPath(); ctx.moveTo(X(q.P[0]), Y(q.P[1])); ctx.lineTo(X(konec[0]), Y(konec[1])); ctx.stroke();
      const kl = (S, osa) => { ctx.save(); ctx.translate(X(S[0]), Y(S[1])); ctx.rotate(-Math.atan2(osa[1], osa[0])); ctx.fillStyle = 'rgba(93,170,107,.8)'; ctx.fillRect(-o.Ls / 2 * m, -o.w2 / 2 * m, o.Ls * m, o.w2 * m); ctx.restore(); };
      kl(q.X, q.osaX); kl(q.Y, q.osaY);
      ctx.fillStyle = 'rgba(40,40,48,.85)';
      for (const S of [q.X, q.Y]) { ctx.beginPath(); ctx.arc(X(S[0]), Y(S[1]), Math.max(2 * dpr, o.dc / 2 * m), 0, 2 * Math.PI); ctx.fill(); }
      ctx.strokeStyle = '#2D6CDF'; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.arc(X(q.P[0]), Y(q.P[1]), Math.max(3 * dpr, o.Rr * m), 0, 2 * Math.PI); ctx.stroke();
    }
    if (pero && !el) { ctx.fillStyle = pero[2]; ctx.strokeStyle = '#000'; ctx.lineWidth = 1 * dpr; ctx.beginPath(); ctx.arc(X(pero[0]), Y(pero[1]), 4 * dpr, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); }
    if (!vr.length) { ctx.fillStyle = '#666'; ctx.font = `${14 * dpr}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText(p.druh === 'kalibrace' ? 'Kalibrace nekreslí' : 'Žádná viditelná vrstva', w / 2, h / 2); }
    ctx.restore();
    return m;
  }
  function kresliObrazec() {
    if (stavZobr.rezim !== 'obrazec' || !p) return;
    const { w, h, dpr } = velikostPlatna();
    kresli(plat.getContext('2d'), w, h, { dpr, anim: anim.bezi });
    const vr = viditelne(), x = vr.find(q => q.i === anim.vrstva);
    if (anim.bezi && x) $('animInfo').textContent = p.druh === 'elipsograf' ? `vrstva ${x.i + 1} · ${fmt(anim.t * 180 / Math.PI, 0)}°`
      : `vrstva ${x.i + 1} · t ${fmt(anim.t, 0)} s · amplituda ${fmt(100 * Math.exp(-Math.min(...x.b.ky.map(k => k.d)) * anim.t), 0)} %`;
    else $('animInfo').textContent = vr.length ? `${vr.length} ${vr.length === 1 ? 'vrstva' : vr.length < 5 ? 'vrstvy' : 'vrstev'}` : '';
  }
  function krokAnimace(cas) {
    if (!anim.bezi) return;
    const dt = anim.posl ? Math.min(0.1, (cas - anim.posl) / 1000) : 0; anim.posl = cas;
    const vr = viditelne(), x = vr.find(q => q.i === anim.vrstva);
    if (!x) { zastavAnimaci(); return; }
    const r = Number($('animRychlost').value);
    const konec = p.druh === 'elipsograf' ? 2 * Math.PI : x.b.t1;
    anim.t += p.druh === 'elipsograf' ? dt * r * 0.35 : dt * r;
    if (anim.t >= konec) {
      const dalsi = vr.find(q => q.i > anim.vrstva);
      if (dalsi) { anim.vrstva = dalsi.i; anim.t = 0; } else { zastavAnimaci(); return; }
    }
    kresliObrazec();
    anim.raf = requestAnimationFrame(krokAnimace);
  }
  function spustAnimaci() {
    if (p.druh === 'kalibrace') return;
    const vr = viditelne();
    if (!vr.length) { Dialog.info('Žádná viditelná vrstva – není co animovat.'); return; }
    if (stavZobr.rezim !== 'obrazec') nastavRezim('obrazec');
    anim.bezi = true; anim.vrstva = vr[0].i; anim.t = 0; anim.posl = 0;
    $('btnAnim').textContent = '⏸ Zastavit'; $('vAnim').textContent = '⏸ Zastavit';
    cancelAnimationFrame(anim.raf); anim.raf = requestAnimationFrame(krokAnimace);
  }
  function zastavAnimaci() {
    if (!anim.bezi) return;
    anim.bezi = false; cancelAnimationFrame(anim.raf);
    $('btnAnim').textContent = '▶ Animovat'; $('vAnim').textContent = '▶ Animovat';
    kresliObrazec();
  }
  const prepniAnimaci = () => (anim.bezi ? zastavAnimaci() : spustAnimaci());
  $('btnAnim').addEventListener('click', prepniAnimaci);
  $('vAnim').addEventListener('click', prepniAnimaci);
  $('btnAnimHotovo').addEventListener('click', zastavAnimaci);
  new ResizeObserver(() => kresliObrazec()).observe($('canvas-container'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) { zastavAnimaci(); zastavEl(); } });

  /* ---------- mechanika ---------- */
  function grafT(x) {
    const [s0, s1] = K.rozsahZavazi(p, x.j); if (!(s1 > s0)) return '';
    const n = 60, body = [], bodyM = [];
    let tmin = Infinity, tmax = 0;
    for (let i = 0; i <= n; i++) {
      const s = s0 + (s1 - s0) * i / n, r = K.kyvadlo(p, x.j, s), tm = 2 * Math.PI * Math.sqrt(s / K.GRAV);
      if (r.ok && r.T < 8) { body.push([s, r.T]); tmin = Math.min(tmin, r.T); tmax = Math.max(tmax, r.T); }
      bodyM.push([s, tm]); tmin = Math.min(tmin, tm); tmax = Math.max(tmax, tm);
    }
    const T1 = K.kyvadlo(p, 1);
    let cil = null;
    if (x.j > 1 && T1.ok) { const pq = K.ctiPomer(x.j === 2 ? p.hg.pomer : p.hg.pomer3); cil = T1.T * pq[1] / pq[0]; tmin = Math.min(tmin, cil); tmax = Math.max(tmax, cil); }
    const W = 300, H = 130, ml = 34, mb = 18, X = s => ml + (s - s0) / (s1 - s0) * (W - ml - 6), Y = t => 6 + (tmax - t) / Math.max(1e-6, tmax - tmin) * (H - mb - 6);
    const pl = b => b.map(([a, c]) => `${X(a).toFixed(1)},${Y(c).toFixed(1)}`).join(' ');
    const ted = x.Ty;
    return `<div class="graf"><h3>Kyvadlo ${x.j}: perioda podle polohy závaží</h3><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Perioda kyvadla ${x.j} podle polohy závaží">`
      + `<line class="osa" x1="${ml}" y1="${H - mb}" x2="${W - 6}" y2="${H - mb}"/><line class="osa" x1="${ml}" y1="6" x2="${ml}" y2="${H - mb}"/>`
      + `<text class="popis-osy" x="${ml}" y="${H - 4}">${fmt(s0, 0)}</text><text class="popis-osy" x="${W - 6}" y="${H - 4}" text-anchor="end">${fmt(s1, 0)} mm</text>`
      + `<text class="popis-osy" x="${ml - 3}" y="12" text-anchor="end">${fmt(tmax, 2)}</text><text class="popis-osy" x="${ml - 3}" y="${H - mb}" text-anchor="end">${fmt(tmin, 2)} s</text>`
      + (cil ? `<line class="cil" x1="${ml}" y1="${Y(cil).toFixed(1)}" x2="${W - 6}" y2="${Y(cil).toFixed(1)}"/>` : '')
      + `<polyline class="cara2" points="${pl(bodyM)}"/><polyline class="cara" points="${pl(body)}"/>`
      + (ted.ok && ted.T < 8 ? `<circle class="bod" cx="${X(x.k.s).toFixed(1)}" cy="${Y(ted.T).toFixed(1)}" r="5"/>` : '')
      + `</svg><div class="legenda"><span><i></i>fyzické kyvadlo</span><span><i class="l2"></i>matematické 2π√(s/g)</span>${cil ? '<span><i class="l3"></i>cíl podle poměru</span>' : ''}</div></div>`;
  }
  function vypisMechaniku() {
    if (p.druh === 'harmonograf') {
      const ky = K.kyvadlaSestavy(p), T1 = ky[0].Ty;
      let h = '';
      for (const x of ky.slice(1)) {
        const pq = K.ctiPomer(x.j === 2 ? p.hg.pomer : p.hg.pomer3), sk = T1.ok && x.Ty.ok ? T1.T / x.Ty.T : NaN, chce = pq[0] / pq[1];
        h += box(`Poměr f${x.j} : f1`, Number.isFinite(sk) ? fmt(sk, 4) : '–', `cíl ${fmt(chce, 4)} (${x.j === 2 ? p.hg.pomer : p.hg.pomer3}) · odchylka ${Number.isFinite(sk) ? fmt((sk / chce - 1) * 100, 3) : '–'} %`, Number.isFinite(sk) && Math.abs(sk / chce - 1) < 2e-3 ? 'ok-t' : 'mez-t');
      }
      for (const x of ky) {
        const pr = K.prvkyKyvadla(p, x.j);
        h += box(`Kyvadlo ${x.j} · ${x.kard ? 'kardan' : 'osa'}`, x.Ty.ok ? `L ${fmt(x.Ty.Leff, 0)} mm` : '✖', `redukovaná délka · těžiště ${fmt(x.Ty.d, 0)} mm pod osou · tyč ${fmt(pr.tyc.m, 2)} kg, nahoře ${fmt(pr.body[0].m, 2)} kg`);
      }
      $('vMech').innerHTML = h;
      $('posuvniky').innerHTML = ky.map(x => {
        const [s0, s1] = K.rozsahZavazi(p, x.j), lad = x.j > 1 && p.hg.ladit;
        return `<label class="posuvnik" for="pos${x.j}">Závaží ${x.j}<input type="range" id="pos${x.j}" data-kyv="${x.j}" min="${s0}" max="${s1}" step="1" value="${x.k.s}"${lad ? ' disabled title="Laděno na poměr – vypněte ladění"' : ''}><b id="posT${x.j}">${fmt(x.k.s, 0)} mm · ${x.Ty.ok ? fmt(x.Ty.T, 3) + ' s' : '–'}</b></label>`;
      }).join('');
      $('grafy').innerHTML = ky.map(grafT).join('');
      $('tabMech').innerHTML = '<thead><tr><th>Kyvadlo</th><th class="c">s</th><th class="c">m</th><th class="c">T mat.</th><th class="c">T x</th><th class="c">T y</th><th class="c">f</th><th class="c">d</th><th class="c">A max</th></tr></thead><tbody>'
        + ky.map(x => `<tr><td>${x.j} · ${esc(x.role)}</td><td class="c">${fmt(x.k.s, 0)} mm</td><td class="c">${fmt(x.k.m, 2)} kg</td><td class="c">${fmt(x.Ty.Tmat, 3)} s</td>`
          + `<td class="c">${x.smer !== 'y' && x.Tx.ok ? fmt(x.Tx.T, 3) + ' s' : '–'}</td><td class="c">${x.smer !== 'x' && x.Ty.ok ? fmt(x.Ty.T, 3) + ' s' : '–'}</td><td class="c">${x.Ty.ok ? fmt(1 / x.Ty.T, 3) : '–'} Hz</td>`
          + `<td class="c">${fmt(Math.LN2 / x.k.utlum, 4)} 1/s</td><td class="c">${fmt(x.amax, 0)} mm</td></tr>`).join('') + '</tbody>';
      $('napMech').innerHTML = 'Fyzické kyvadlo: <b>T = 2π √(I / (m·g·d))</b>, I = moment setrvačnosti tyče, stolku nebo ramene, misky se závažím (i její vlastní) a náboje k ose, m·d = statický moment. Matematické <b>T = 2π √(s / g)</b> platí jen pro samotné závaží na nehmotné tyči. Když závaží posunete výš, perioda klesne – až do minima, pak zase roste (tyč a stolek nad osou převáží). Kardan: osa náboje je výš než osa rámečku, perioda ve směru x je proto o něco jiná (obvykle kratší) – obrazec se sám pomalu stáčí. Útlum d = ln 2 / poločas, amplituda klesá jako e<sup>−d t</sup>. Hmotnosti dřeva typické – ověřit vážením.';
    } else if (p.druh === 'elipsograf') {
      const o = K.rozmeryEl(p), a = p.el.a, b = p.el.b;
      let chE = 0, chA = 0, chB = 0;
      for (let i = 0; i < 360; i++) {
        const X = K.polohaEl(a, b, i * Math.PI / 180);
        chE = Math.max(chE, Math.abs((X.P[0] / a) ** 2 + (X.P[1] / b) ** 2 - 1));
        chB = Math.max(chB, Math.abs(Math.hypot(X.P[0] - X.X[0], X.P[1] - X.X[1]) - b)); chA = Math.max(chA, Math.abs(Math.hypot(X.P[0] - X.Y[0], X.P[1] - X.Y[1]) - a));
      }
      let h = box('Kinematika', chE < 1e-9 ? '✔ elipsa' : fmt(chE, 6), `x²/a² + y²/b² − 1 ≤ ${chE.toExponential(1)} · |PX| − b ≤ ${chB.toExponential(1)} · |PY| − a ≤ ${chA.toExponential(1)}`, chE < 1e-9 ? 'ok-t' : 'chyba-t');
      h += box('a − b', `${fmt(a - b, 1)} mm`, `povoleno ${fmt(o.rozdilMin, 1)}–${fmt(o.rozdilMax, 1)} (kluzáky v kříži / v desce)`, a - b >= o.rozdilMin && a - b <= o.rozdilMax ? 'ok-t' : 'chyba-t');
      h += box('Pero od desky', `${fmt(b - o.R - o.Rr, 1)} mm`, `nejbližší bod elipsy je b = ${fmt(b, 0)} od středu, deska R ${fmt(o.R, 0)}, kroužek pera ${fmt(o.Rr, 1)}`, b - o.R - o.Rr >= 2 ? 'ok-t' : 'chyba-t');
      h += box('Dráha kluzáků', `± ${fmt(a - b, 1)} mm`, `konec kluzáku ${fmt(a - b + o.Ls / 2, 1)} mm od středu (deska ${fmt(o.R, 0)})`);
      h += box('Elipsa', `${fmt(2 * a, 0)} × ${fmt(2 * b, 0)}`, `obvod ${fmt(OB.obvodElipsy(a, b), 1)} mm · plocha ${fmt(Math.PI * a * b / 100, 0)} cm² · výstřednost ${fmt(Math.sqrt(1 - (b / a) ** 2), 3)}`);
      $('vMech').innerHTML = h;
      $('posuvniky').innerHTML = ''; $('grafy').innerHTML = '';
      $('tabMech').innerHTML = '<thead><tr><th>θ</th><th class="c">pero x</th><th class="c">pero y</th><th class="c">kluzák X</th><th class="c">kluzák Y</th></tr></thead><tbody>'
        + [0, 15, 30, 45, 60, 75, 90].map(d => { const X = K.polohaEl(a, b, d * Math.PI / 180); return `<tr><td>${d}°</td><td class="c">${fmt(X.P[0], 2)}</td><td class="c">${fmt(X.P[1], 2)}</td><td class="c">${fmt(X.X[0], 2)}</td><td class="c">${fmt(X.Y[1], 2)}</td></tr>`; }).join('') + '</tbody>';
      $('napMech').innerHTML = 'Pero P = (a·cos θ, b·sin θ), kluzák X = ((a − b)·cos θ, 0), kluzák Y = (0, (b − a)·sin θ). Rameno má stálou délku, a proto |PX| = b a |PY| = a v každé poloze a pero opisuje elipsu x²/a² + y²/b² = 1. Kluzáky jsou od sebe a − b a oba projíždějí středem kříže, ale nikdy současně.';
    } else { $('vMech').innerHTML = box('Kalibrace', '–', 'mechanika se počítá u harmonografu a elipsografu'); $('posuvniky').innerHTML = ''; $('grafy').innerHTML = ''; $('tabMech').innerHTML = ''; $('napMech').textContent = ''; }
  }
  $('posuvniky').addEventListener('input', e => {
    const el = e.target.closest('[data-kyv]'); if (!el) return;
    const j = Number(el.dataset.kyv), s = Number(el.value);
    app.zmen(q => { q.hg['k' + j].s = s; }, 'zavazi' + j);
  });

  /* ---------- výroba ---------- */
  const nahStr = { i: 0 };
  function kresliNahledSablony() {
    const el = $('sablonaNahled');
    if (el.closest('[hidden]')) return;
    const s = p.druh === 'kalibrace' ? [] : VY.stranky(p, p.vyroba.format);
    if (!s.length) { el.innerHTML = '<p class="napoveda">Kalibrační vzorek se jen tiskne.</p>'; $('popStrana').textContent = ''; return; }
    nahStr.i = Math.max(0, Math.min(nahStr.i, s.length - 1));
    el.innerHTML = PANTO_SAB.svgStrana(s[nahStr.i]);
    $('popStrana').textContent = `strana ${nahStr.i + 1} / ${s.length}`;
  }
  $('btnStrPred').addEventListener('click', () => { nahStr.i--; kresliNahledSablony(); });
  $('btnStrDal').addEventListener('click', () => { nahStr.i++; kresliNahledSablony(); });
  document.querySelector('[data-zalozka="vyroba"]').addEventListener('click', () => setTimeout(kresliNahledSablony, 0));
  function postup() {
    if (p.druh === 'elipsograf') return [
      'Vytiskněte nejdřív kalibrační vzorek a nastavte vůli drážky a čepu.',
      'Desku vytiskněte drážkami nahoru, kluzáky na široké základně – bez podpor.',
      'Čepy přišroubujte k ramenu do otvorů a, b (nebo zaaretujte v drážce podle stupnice), šroub samořezně do předvrtu čepu.',
      'Kluzáky zasuňte do drážek z okraje desky, nasaďte rameno čepy do kluzáků.',
      'Desku připíchněte na papír (nebo podložte protiskluzovou podložkou), pero zasuňte do kroužku, aby kreslilo vlastní vahou.',
      'Ramenem pomalu otáčejte za konec u pera – elipsa vznikne jedním tahem.',
      'Bez 3D tiskárny: šablona 1:1 – základní deska, 4 dolní a 4 horní dlaždice (T-drážka), kluzáky ze dvou vrstev, rameno z lišty; slepte disperzním lepidlem a otvory vrtejte podle šablony.',
    ];
    if (p.druh === 'harmonograf') return [
      'Nařežte dřevo podle kusovníku, desku rámu a stolek podle šablony 1:1 (díry pro tyče, předvrty pro domky a spojky).',
      'Spojky přišroubujte zespodu do rohů desky, nohy do nich zasuňte a zajistěte vruty; rám zavětrujte příčkami.',
      'Do domků zalisujte ložiska 608 (svěrák, podložka přes vnější kroužek). Domky přišroubujte k desce (kardan: na desku dva, na rámeček dva).',
      'Náboje navlékněte na tyče do výšky osy, matice M8 vložte do kapes, čepy M8 prostrčte ložisky do matic (podložka mezi ložisko a díl).',
      'Na tyč 1 nahoru přírubu se stolkem, na tyč 2 (3) hlavu s vidlicí; lištu zasuňte do objímky a držáku pera, kloub ve vidlici šroubem M5 s pojistnou maticí.',
      'Misky nasuňte na tyče, naplňte závažím a nastavte polohu podle 🧮 Mechaniky (vzdálenost středu misky od osy).',
      'Ověřte periody stopkami (10 kyvů) a případně posuňte závaží; pero se zvedá za rameno v kloubu.',
      'Stolek i rameno vychylte do startovní polohy, spusťte a položte pero na papír.',
    ];
    return ['Vytiskněte vzorek, zkoušejte kluzák v drážkách 1–5 a čep v otvorech 1–5, ložisko 608 v sedlech 1–3.', 'Nejlepší vůle zapište do polí Vůle drážky, Vůle čepu a Uložení ložiska 608.'];
  }
  function vypisVyrobu() {
    const nak = K.nakup(p), dily = p.druh === 'kalibrace' ? [] : VY.dilyPloche(p);
    let h = '';
    if (dily.length) {
      const plocha = dily.reduce((s, d) => s + (d.x1 - d.x0) * (d.y1 - d.y0) * d.kusu, 0) / 1e6;
      h += box('Díly z desky', `${dily.reduce((s, d) => s + d.kusu, 0)} ks`, `${dily.length} tvarů · plocha obdélníků ${fmt(plocha, 2)} m²`);
      h += box('Šablona', `${VY.stranky(p, p.vyroba.format).length} stran ${p.vyroba.format}`, 'tisk 100 %, kontrolní čtverec 100 mm');
    }
    h += box('Kupované díly', `${nak.filter(x => x.druh === 'sroub').reduce((s, x) => s + x.kusu, 0)} ks`, 'šrouby, matice, podložky, ložiska (DIN / ISO)');
    $('vVyroba').innerHTML = h;
    const sk = { drevo: 'Dřevo', sroub: 'Spojovací materiál', jine: 'Ostatní' };
    $('tabNakup').innerHTML = nak.length ? '<thead><tr><th>Položka</th><th>Kde</th><th class="c">Kusů</th></tr></thead><tbody>'
      + ['drevo', 'sroub', 'jine'].map(d => { const r = nak.filter(x => x.druh === d); return r.length ? `<tr><td colspan="3"><b>${sk[d]}</b></td></tr>` + r.map(x => `<tr><td>${esc(x.oznaceni)}</td><td><span class="napoveda">${esc(x.popis)}</span></td><td class="c">${x.kusu}</td></tr>`).join('') : ''; }).join('') + '</tbody>'
      : '<tbody><tr><td>Vzorek nepotřebuje kupované díly.</td></tr></tbody>';
    $('postup').innerHTML = postup().map(x => `<li>${esc(x)}</li>`).join('');
    kresliNahledSablony();
  }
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
  async function pdfStran(strany, pripona) {
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      if (!strany.length) throw new Error('Není co tisknout.');
      const pismo = await nactiPismo();
      const doc = PANTO_SAB.pdfStranky(window.jspdf.jsPDF, strany, { pismo, nazev: app.p.nazev || 'Harmonograf' });
      app.stahni(doc.output('blob'), app.jmeno(pripona), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const sablonaPdf = () => pdfStran(app.p.druh === 'kalibrace' ? [] : VY.stranky(app.p, app.p.vyroba.format), `_sablona_${app.p.vyroba.format}.pdf`);
  for (const id of ['btnSablonaPdf', 'btnSablonaPdf2']) $(id).addEventListener('click', sablonaPdf);
  const lzeObrysy = () => { if (app.p.druh === 'kalibrace') { Dialog.info('Kalibrační vzorek nemá díly z desky.'); return false; } return true; };
  for (const id of ['btnObrysySvg', 'btnObrysySvg2']) $(id).addEventListener('click', () => { if (lzeObrysy()) app.stahni(VY.svgObrysy(app.p), app.jmeno('_obrysy.svg'), 'image/svg+xml'); });
  for (const id of ['btnObrysyDxf', 'btnObrysyDxf2']) $(id).addEventListener('click', () => { if (lzeObrysy()) app.stahni(VY.dxfObrysy(app.p), app.jmeno('_obrysy.dxf'), 'application/dxf'); });

  /* ---------- výkres ---------- */
  function metaVykresu() {
    const q = app.p, d = new Date(), radky = [];
    if (q.druh === 'harmonograf') {
      for (const x of K.kyvadlaSestavy(q)) radky.push([`Kyvadlo ${x.j} (${x.kard ? 'kardan' : 'osa'})`, `T ${fmt(x.Ty.T, 3)} s · s ${fmt(x.k.s, 0)} · ${fmt(x.k.m, 2)} kg`]);
      radky.push(['Poměr f₂ : f₁', q.hg.pomer], ['Kulatina', `Ø ${fmt(q.hg.tyc, 0)} ${K.DREVA[q.hg.drevo].nazev}`], ['Stolek', `${fmt(q.hg.stolek, 0)} × ${fmt(q.hg.stolekTl, 0)}`], ['Ložiska', `${K.LOZISKO.oznaceni}, uložení +${fmt(q.tisk.uloz608, 2)}`]);
    } else if (q.druh === 'elipsograf') {
      const o = K.rozmeryEl(q);
      radky.push(['Poloosy a × b', `${fmt(q.el.a, 1)} × ${fmt(q.el.b, 1)}`], ['Deska', `Ø ${fmt(q.el.deska, 0)} × ${fmt(o.T, 1)}`], ['Drážka hrdlo / kanál', `${fmt(o.w1, 2)} / ${fmt(o.w2, 2)} × ${fmt(o.H, 1)}`],
        ['Kluzák', `${fmt(o.Ls, 0)} × ${fmt(o.ws1, 2)} / ${fmt(o.ws2, 2)}`], ['Vůle drážky / čepu', `${fmt(q.el.vule, 2)} / ${fmt(q.el.vuleCepu, 2)}`], ['Čep', `Ø ${fmt(o.dc, 1)}, šroub ${q.el.sroub}`], ['Rameno', `${fmt(o.delkaRamene, 1)} × ${fmt(o.wA, 0)} × ${fmt(o.tA, 0)}`]);
    } else radky.push(['Drážka', `${fmt(q.el.krk, 2)} + vůle ${fmt(q.el.vule, 2)} ± 2 × ${fmt(q.tisk.krok, 2)}`], ['Čep', `Ø ${fmt(q.el.cep, 1)} + vůle ${fmt(q.el.vuleCepu, 2)} ± 2 × ${fmt(q.tisk.krok, 2)}`], ['Ložisko 608', `sedlo 22 + ${fmt(q.tisk.uloz608, 2)} ± 0,1`]);
    radky.push(['Materiál', K.MATERIALY[q.tisk.material].nazev]);
    return { radky, nazev: q.nazev, datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}` };
  }
  const vykresTed = () => VY.vykres(app.p, metaVykresu());
  function kresliVykres() { $('vykresObsah').innerHTML = vykresTed().map(s => PANTO_SAB.svgStrana(s)).join(''); }
  function svgVykres() {
    const s = vykresTed(), H = s.reduce((a, x) => a + x.H + 10, -10), W = Math.max(...s.map(x => x.W));
    let y = 0, t = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">`;
    for (const x of s) { t += PANTO_SAB.svgStrana(x).replace('<svg ', `<svg y="${y}" `); y += x.H + 10; }
    app.stahni(t + '</svg>', app.jmeno('_vykres.svg'), 'image/svg+xml');
  }
  $('btnVykres').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  for (const id of ['btnVykresSvg', 'btnVykresSvg2']) $(id).addEventListener('click', svgVykres);
  for (const id of ['btnVykresPdf', 'btnVykresPdf2']) $(id).addEventListener('click', () => pdfStran(vykresTed(), '_vykres.pdf'));
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => kresliVykres());

  /* ---------- exporty obrazce ---------- */
  function vrstvyKExportu() {
    const vr = viditelne();
    if (!vr.length) { Dialog.chyba('Žádná viditelná vrstva.'); return null; }
    return vr.map(x => ({ body: x.b.body, box: x.b.box, barva: x.v.barva,
      popis: p.druh === 'elipsograf' ? `Vrstva ${x.i + 1}: a ${fmt(x.b.a, 1)} × b ${fmt(x.b.b, 1)} mm, natočení ${fmt(x.v.uhel, 0)}°` : `Vrstva ${x.i + 1}: ${fmt(x.b.t1, 0)} s, ${K.kyvadlaSestavy(p).map(k => `T${k.j} ${fmt(k.Ty.T, 3)} s`).join(', ')}` }));
  }
  const obrSvg = () => { const v = vrstvyKExportu(); if (v) app.stahni(OB.svg(v, { tloustka: app.p.sim.tloustka, pozadi: '#ffffff', stred: app.p.druh === 'elipsograf' }), app.jmeno('_obrazec.svg'), 'image/svg+xml'); };
  function obrPng() {
    const vr = viditelne(); if (!vr.length) { Dialog.chyba('Žádná viditelná vrstva.'); return; }
    const c = document.createElement('canvas'), B = OB.spojBox(vr.map(x => x.b)), k = Math.min(8, 4000 / Math.max(B[2] - B[0], B[3] - B[1]));
    c.width = Math.round((B[2] - B[0]) * k + 60); c.height = Math.round((B[3] - B[1]) * k + 60);
    kresli(c.getContext('2d'), c.width, c.height, { bezPapiru: true, dpr: 2 });
    c.toBlob(b => app.stahni(b, app.jmeno('_obrazec.png'), 'image/png'));
  }
  async function obrPdf() {
    const v = vrstvyKExportu(); if (!v) return;
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      app.stahni(OB.pdf(window.jspdf.jsPDF, v, { nazev: app.p.nazev, pismo, tloustka: app.p.sim.tloustka, papir: app.p.sim.papir, stred: app.p.druh === 'elipsograf' }).output('blob'), app.jmeno('_obrazec.pdf'), 'application/pdf');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  for (const id of ['vSvg', 'btnObrSvg']) $(id).addEventListener('click', obrSvg);
  for (const id of ['vPng', 'btnObrPng']) $(id).addEventListener('click', obrPng);
  for (const id of ['vPdf', 'btnObrPdf']) $(id).addEventListener('click', obrPdf);

  /* ---------- 3D náhled ---------- */
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    const obr = stavZobr.rezim === 'obrazec';
    $('canvas-container').classList.toggle('rezim-obrazec', obr);
    plat.hidden = !obr; $('animOvl').hidden = !obr; $('tip3d').hidden = obr; $('karta3d').hidden = obr;
    $('platno').style.visibility = obr ? 'hidden' : '';
    $('rezUhel').hidden = !(p.druh === 'elipsograf' && stavZobr.rezim === 'sestava');
    $('popUhel').textContent = `${fmt(stavZobr.theta, 0)}°`;
    if (obr) { $('legPrevisy').hidden = true; kresliObrazec(); return; }
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim, sirka = Math.max(p.tisk.podlozkaX, 200);
    if (r === 'tisk' || (r === 'sestava' && p.druh === 'kalibrace')) nahled.nastav(G3D.tiskoveRozlozeni(dilyKTisku(), 1, 8, sirka), { tisk: r === 'tisk', novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(G3D.tiskoveRozlozeni(model.kalibrace, 1, 6, 200), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else nahled.nastav(GE.sestava(model, p, { theta: stavZobr.theta * Math.PI / 180 }), { novyPohled });
    $('legPrevisy').hidden = !((r === 'tisk' || r === 'kalibrace') && nahled.stav.previsy);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    if (r !== 'obrazec') zastavAnimaci();
    if (r !== 'sestava') zastavEl();
    stavZobr.rezim = r;
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); if (!(r === 'kalibrace' && model && !model.kalibrace.length)) return; }
    if (r === 'kalibrace' && model && !model.kalibrace.length) { prepocitej(); return; }
    zobraz(pred !== r && r !== 'obrazec');
    if (model) vypisVysledky();
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));
  document.querySelector('[data-zalozka="obrazec"]').addEventListener('click', () => { if (stavZobr.rezim !== 'obrazec' && p.druh !== 'kalibrace') nastavRezim('obrazec'); });
  /* poloha ramene elipsografu (θ) a pohyb dokola */
  const pohniEl = () => { if (model && p.druh === 'elipsograf' && stavZobr.rezim === 'sestava') nahled.pohni(GE.sestava(model, p, { theta: stavZobr.theta * Math.PI / 180 }).map(d => d.mat), false); $('popUhel').textContent = `${fmt(stavZobr.theta, 0)}°`; };
  $('rozsahUhel').value = String(stavZobr.theta);
  $('rozsahUhel').addEventListener('input', e => { stavZobr.theta = Number(e.target.value); pohniEl(); });
  const animEl = { raf: 0 };
  function zastavEl() { if (!animEl.raf) return; cancelAnimationFrame(animEl.raf); animEl.raf = 0; $('btnAnimEl').textContent = '▶'; $('btnAnimEl').setAttribute('aria-pressed', 'false'); }
  $('btnAnimEl').addEventListener('click', () => {
    if (animEl.raf) { zastavEl(); return; }
    $('btnAnimEl').textContent = '⏸'; $('btnAnimEl').setAttribute('aria-pressed', 'true');
    let posl = 0;
    const krok = t => {
      animEl.raf = requestAnimationFrame(krok);
      if (t - posl < 33) return;
      posl = t;
      stavZobr.theta = (stavZobr.theta + 3) % 360; $('rozsahUhel').value = String(stavZobr.theta); pohniEl();
    };
    animEl.raf = requestAnimationFrame(krok);
  });

  /* ---------- nabídky, export ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_harmonograf_gui', pohled: j => nahled.pohled(j) });
  for (const v of K.PREDVOLBY) {
    const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
    b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
    b.addEventListener('click', () => {
      zastavAnimaci();
      const q = K.predvolba(v.id);
      q.tisk = K.kopie(app.p.tisk); q.diry = app.p.diry;
      if (v.akce === 'kalibrace') q.tisk.kalibrace = true;
      app.nahrad(q);
      if (q.druh === 'kalibrace' && stavZobr.rezim === 'obrazec') nastavRezim('sestava');
      nahled.pohled('iso');
    });
    $(v.skupina === 'druh' ? 'seznamDruhu' : 'seznamPredvoleb').appendChild(b);
  }
  function lzeExport() {
    if (!model) { Dialog.chyba(chybaStavby || 'Geometrické jádro se ještě načítá.'); return false; }
    return true;
  }
  const kusy = dily => G3D.tiskoveRozlozeni(dily, 1, 8, Math.max(p.tisk.podlozkaX, 200));
  function exportVse(druh) {
    if (!lzeExport()) return;
    if (druh === 'stl') app.stahni(KRAB.stlBinarni(kusy(dilyKTisku()), 'harmonograf - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(dilyKTisku()), app.p.nazev || 'Harmonograf'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  /** Díly zvlášť – každý jedinečný díl jednou (počet kusů v názvu). */
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2) return;
    for (const d of model.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">${d.kusu > 1 ? `tiskněte ${d.kusu}×` : 'jen tento díl'}</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(kusy([d]), 'harmonograf - ' + d.jmeno), app.jmeno('_' + d.jmeno + (d.kusu > 1 ? `_${d.kusu}x` : '') + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  document.querySelectorAll('[data-export]').forEach(b => b.addEventListener('click', () => {
    if (!lzeExport()) return;
    const co = b.dataset.export;
    if (co === 'kalibrace') {
      let kal = p.druh === 'kalibrace' ? model.dily : model.kalibrace;
      if (!kal.length) { try { kal = GE.postav(wasm, app.p, { kalibrace: true }).kalibrace; } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); return; } }
      app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(kal, 1, 6, 200), 'harmonograf - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
    } else if (co === 'sestava') {
      const d = GE.sestava(model, p, { theta: stavZobr.theta * Math.PI / 180 }).filter(x => !x.nahled && !x.jenNahled).map(GE.presun);
      if (!d.length) { Dialog.info('Kalibrační vzorek nemá sestavu.'); return; }
      app.stahni(KRAB.stlBinarni(d, 'harmonograf - sestava (vizualizace)'), app.jmeno('_sestava.stl'), 'model/stl');
    }
  }));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && (stavZobr.rezim === 'tisk' || stavZobr.rezim === 'kalibrace')); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tTisk', h => {
    if (h) { stavZobr.rezim = 'tisk'; zastavAnimaci(); zastavEl(); }
    else if (stavZobr.rezim === 'tisk') stavZobr.rezim = 'sestava';
    if (p) { zobraz(true); if (model) vypisVysledky(); }
  });

  /* ---------- start ---------- */
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; prepocitej(); },
    },
  });
  window.HARMO_UI = { get p() { return app.p; }, get model() { return model; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim, stavZobr, anim, spustAnimaci, kresli };
})();
