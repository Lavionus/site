/* Teselace: ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro teselace zvláštní: druh, editor hran v ploše 2D, výsledky a výpočty pokrytí, obarvení,
   rozložení na podložku, kusovník, výkres a obrysy pro laser, exporty). */
/* global TESEL, TESEL_GEOM, TESEL_VYK, TESEL_NAHLED, TESEL_PLOCHA, TESEL_MOTIVY, PANTO_SAB, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const N = TESEL.NAZVY, fmt = TESEL.fmt, TG = TESEL_GEOM;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, o = null, wasm = null, model = null, tiskL = null, chybaStavby = '', chybaJadra = '', klicModelu = '', casovac = 0, tah = false, unie = null;
  const stavZobr = { rezim: 'plocha' };
  const nahled = TESEL_NAHLED.vytvorNahled($('platno'));
  const PISMENA = 'ABCD';

  const app = G3D.aplikace({
    typ: 'teselace', nazev: 'Teselace', klic: 'webapp_teselace', soubor: 'teselace',
    normalizuj: TESEL.normalizuj, vychozi: () => TESEL.predvolba('ryba'),
    ulozProjekt: TESEL.ulozProjekt, nactiProjekt: TESEL.nactiProjekt, popis: TESEL.popis,
    vezmi: TESEL.vezmi, poloz: TESEL.poloz,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => (stavZobr.rezim === 'plocha' ? $('plocha2d').toDataURL('image/png') : nahled.png()),
    pohled: j => { if (stavZobr.rezim === 'plocha') nastavRezim('sestava'); nahled.pohled(j); },
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(tiskL.site, app.p.nazev || 'Teselace'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', d: 't2d', c: 'tCisla', o: 'tOkoli', v: 'tVelke' },
    zmenaTematu: () => { nahled.barvy(css('--border-strong'), css('--border'), css('--text')); kresli2d(); },
  });

  /* ---------- plocha 2D a editor hran ---------- */
  const plocha = TESEL_PLOCHA.vytvor($('plocha2d'), {
    zmenBod: (k, j, b) => { tah = true; app.zmen(q => { if (q.escher.krivky[k] && q.escher.krivky[k][j]) q.escher.krivky[k][j] = b; q.escher.motiv = q.escher.motiv; }, `krivka${k}_${j}`); },
    konecTahu: () => { tah = false; planujStavbu(0); },
    pridejBod: (k, j, b) => {
      if ((app.p.escher.krivky[k] || []).length >= TESEL.MAX_BODU) { Dialog.info(`Hrana má nejvýš ${TESEL.MAX_BODU} bodů.`); return; }
      app.zmen(q => { q.escher.krivky[k].splice(j, 0, b); });
    },
    smazBod: (k, j) => app.zmen(q => { q.escher.krivky[k].splice(j, 1); }),
    vybrano: () => { tlacitkaHran(); souhrny(); },
    pridejTah: (B, tecka) => app.zmen(q => { q.escher.kresba.push(B ? { b: B } : tecka); }),
    dlazdice: ob => (o ? TESEL.plochaOblasti(app.p, o, ob) : []),
    metamorfoza: posun => {
      const D = TESEL.metamorfoza(app.p, 12, 4, posun);
      return D ? D.map(d => Object.assign(d, { barva: (d.i + d.j) % 2, kresba: TESEL.kresbaDilku(app.p, d) })) : null;
    },
  });
  function kresli2d(novy) { if (o && stavZobr.rezim === 'plocha') plocha.kresli(app.p, o, novy); }

  /* ---------- nabídky formuláře ---------- */
  function moznosti(sel, obj) {
    const h = sel.value;
    sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
    if (h && obj[h] !== undefined) sel.value = h;
  }
  const mapa = (obj, f) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, f(v, k)]));
  moznosti($('f_em'), mapa(TG.ESCHER_TYPY, v => `${v.nazev} (${v.sym})`));
  $('f_pt').innerHTML = `<optgroup label="Pravidelná">${Object.entries(TG.ARCH_DEF).filter(([, v]) => v.pravidelne).map(([k, v]) => `<option value="${k}">${esc(v.nazev)}</option>`).join('')}</optgroup>`
    + `<optgroup label="Archimedovská (polopravidelná)">${Object.entries(TG.ARCH_DEF).filter(([, v]) => !v.pravidelne && !v.dual).map(([k, v]) => `<option value="${k}">${esc(v.nazev)}</option>`).join('')}</optgroup>`
    + `<optgroup label="Duální (shodné dílky)">${Object.entries(TG.ARCH_DEF).filter(([, v]) => v.dual).map(([k, v]) => `<option value="${k}">${esc(v.nazev)}</option>`).join('')}</optgroup>`;
  moznosti($('f_at'), N.aperiodicke);
  moznosti($('f_st'), N.sada);
  moznosti($('f_so'), N.obdelnik);
  moznosti($('f_sh'), N.hexi);
  moznosti($('f_sob'), N.oblast);
  moznosti($('f_dh'), N.hrana);
  moznosti($('f_br'), N.barvy);
  moznosti($('f_rt'), N.ramTvar);
  moznosti($('f_rozl'), N.rozlozeni);
  moznosti($('f_material'), mapa(TESEL.MATERIALY, m => m.nazev));
  moznosti($('f_epr'), { ryba: 'Rybky', ptak: 'Ptáci', jesterka: 'Ještěrky', vrtule: 'Větrníky', vlna: 'Vlny', rovne: 'Rovné hrany (čistá buňka)' });
  moznosti($('f_k3'), N.kresba3d);
  moznosti($('f_gpal'), N.paleta);
  moznosti($('f_gbar'), N.barveni);
  moznosti($('f_ast'), N.start);
  // motivy jako dlaždice
  $('paletaMotivu').innerHTML = TESEL.MOT.map(m => `<button type="button" data-motiv="${m.id}" aria-pressed="false" title="${esc(TG.ESCHER_TYPY[m.mrizka].nazev)}"><span aria-hidden="true">${m.ikona}</span>${esc(m.nazev)}</button>`).join('');
  document.querySelectorAll('#paletaMotivu button').forEach(b => b.addEventListener('click', () => {
    const q = TESEL.predvolba(b.dataset.motiv);
    app.zmen(x => { x.escher = q.escher; x.nazev = q.nazev; if (x.druh !== 'escher') x.druh = 'escher'; });
    app.naplnFormular(); kresli2d(true); nastavRezim('plocha');
  }));
  $('btnPrizpusob').addEventListener('click', () => {
    const id = app.p.escher.motiv || 'ryba', st = $('stav3d');
    st.textContent = 'Napasovávám motiv na mřížku…';
    setTimeout(() => {
      const r = TESEL.prizpusobMotiv(id, app.p.escher.mrizka, { plocha: Math.abs(o && o.zaklad ? o.zaklad.plochaBunky : 1300) });
      if (!r) { Dialog.chyba('Motiv se na tuto mřížku napasovat nepodařilo (obrys by se protínal).'); prepocitej(); return; }
      app.zmen(x => { Object.assign(x.escher, { mrizka: r.mrizka, pomer: r.pomer, uhel: r.uhel, natoceni: r.natoceni, motiv: r.motiv, krivky: r.krivky, kresba: r.kresba }); });
      app.naplnFormular(); kresli2d(true);
    }, 30);
  });
  let semeno = 1;
  $('btnNahodny').addEventListener('click', () => {
    const kr = TESEL.nahodnyTvar(app.p.escher, (semeno = (semeno * 7919 + Date.now()) % 99991 + 1));
    if (!kr) { Dialog.info('Pěkný náhodný tvar se nenašel – zkuste znovu.'); return; }
    app.zmen(x => { x.escher.krivky = kr; x.escher.kresba = []; x.escher.motiv = ''; x.escher.natoceni = 0; });
    kresli2d(true);
  });
  $('btnUzel').addEventListener('click', () => {
    const k = plocha.stav.k, j = plocha.stav.j, B = app.p.escher.krivky[k];
    if (!B || !B[j]) { Dialog.info('Nejdřív klikněte na uzel hrany v ploše 2D.'); return; }
    app.zmen(x => { const q = x.escher.krivky[k][j]; x.escher.krivky[k][j] = q.length === 3 ? [q[0], q[1]] : [q[0], q[1], 0]; });
  });
  const prepniTl = (id, f) => $(id).addEventListener('click', () => { const h = $(id).getAttribute('aria-pressed') !== 'true'; $(id).setAttribute('aria-pressed', String(h)); f(h); });
  prepniTl('btnSnap', h => { plocha.stav.prichytit = h; });
  prepniTl('btnKreslit', h => { plocha.stav.kreslit = h; if (h) nastavRezim('plocha'); kresli2d(); napovedy(); });
  $('btnVelke').addEventListener('click', () => $('tVelke').click());
  $('btnTahZpet').addEventListener('click', () => app.zmen(x => { x.escher.kresba.pop(); }));
  $('btnKresbaPryc').addEventListener('click', () => app.zmen(x => { x.escher.kresba = []; }));

  // druh = dlaždice: dílky, tisk a rám zůstávají
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    const druh = b.dataset.dlazdice;
    if (druh === app.p.druh) return;
    app.zmen(q => { q.druh = druh; });
    app.naplnFormular();
    kresli2d(true);
    nahled.pohled('iso');
  }));
  $('btnPredloha').addEventListener('click', () => {
    const k = $('f_epr').value;
    app.zmen(q => { q.escher.krivky = k === 'rovne' ? [[], [], [], []] : TESEL.kopie(TESEL.KRIVKY[k]); });
    kresli2d(true);
  });
  $('btnRovna').addEventListener('click', () => { const k = plocha.stav.k; app.zmen(q => { q.escher.krivky[k] = []; }); });
  $('btnVse2d').addEventListener('click', () => { nastavRezim('plocha'); kresli2d(true); });
  $('btnSeed').addEventListener('click', () => app.zmen(q => { q.sada.seed = 1 + Math.floor(Math.random() * 99998); }));
  function tlacitkaHran() {
    const el = $('hranyEsch'), def = TG.ESCHER_TYPY[app.p.escher.mrizka];
    if (plocha.stav.k >= def.krivek) plocha.stav.k = 0;
    el.innerHTML = Array.from({ length: def.krivek }, (_, k) => `<button type="button" data-k="${k}" aria-pressed="${k === plocha.stav.k}">${def.pulky ? 'Půlka hrany' : 'Hrana'} ${PISMENA[k]} <span class="pozn">${(app.p.escher.krivky[k] || []).length}</span></button>`).join('');
    el.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { plocha.stav.k = Number(b.dataset.k); tlacitkaHran(); nastavRezim('plocha'); kresli2d(); }));
  }

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    const def = TG.ESCHER_TYPY[p.escher.mrizka];
    const pravidla = {
      druh: v => seznam(v).includes(p.druh), mr: v => !!def[v], pen: () => p.aperiodicke.typ !== 'hat', sada: v => seznam(v).includes(p.sada.typ),
      obd: () => p.sada.oblast === 'obdelnik', shluk: () => p.druh !== 'sada' && p.druh !== 'kalibrace', hrana: () => p.dilky.hrana !== 'zadna',
      cisla: () => p.dilky.cisla, magnet: () => p.dilky.magnety, relief: () => p.povrch.relief, barvy: () => p.barvy.rezim !== 'jedna',
      ram: () => p.ram.ano, neram: () => p.druh !== 'kalibrace', vlastni: () => p.grafika.paleta === 'vlastni',
      meta: () => p.druh === 'escher' && ['ctverec', 'rovnobeznik'].includes(p.escher.mrizka),
    };
    const sel = Object.keys(pravidla).map(k => `[data-${k}]`).join(',');
    document.querySelectorAll(sel).forEach(el => {
      if (el.closest('#paletaDruhu')) return;
      let vid = true;
      for (const [k, f] of Object.entries(pravidla)) if (el.dataset[k] !== undefined && !f(el.dataset[k])) vid = false;
      el.hidden = !vid;
    });
    $('lSirka').textContent = p.sada.oblast === 'kruh' ? 'Průměr' : 'Šířka';
    $('lAperA').textContent = p.aperiodicke.typ === 'hat' ? 'Krátká hrana' : p.aperiodicke.typ === 'kite' ? 'Dlouhá hrana' : 'Hrana';
    tlacitkaHran();
    document.querySelectorAll('#paletaMotivu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.motiv === p.escher.motiv)));
  }

  /* ---------- přepočet ---------- */
  const klicGeometrie = q => JSON.stringify([q.druh, q.escher, q.pravidelne, q.aperiodicke, q.sada, q.kalibrace, q.dilky, q.povrch, q.barvy, q.ram, q.tisk.mezera, q.tisk.rozlozeni, q.tisk.podlozka]);
  function planujStavbu(zpozdeni) {
    clearTimeout(casovac);
    casovac = setTimeout(stav, zpozdeni === undefined ? (tah ? 400 : 20) : zpozdeni);
  }
  function stav() {
    if (!wasm || tah) { if (tah) planujStavbu(); return; }
    const q = app.p, kl = klicGeometrie(q);
    if (model && kl === klicModelu) return;
    try {
      const oo = TESEL.odvozene(q);
      if (TESEL.kontroly(q, oo).some(h => h.uroven === 'chyba')) return;
      model = TESEL.postav(wasm, q, { o: oo });
      tiskL = TESEL.kusyTisku(q, model);
      unie = TESEL.kontrolaPokryti(wasm, oo);
      klicModelu = kl; chybaStavby = '';
    } catch (e) { model = null; tiskL = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    prepocitej();
  }
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let chybaOdv = '';
    try { o = TESEL.odvozene(p); } catch (e) { o = null; chybaOdv = String(e && e.message || e); }
    let H = o ? TESEL.kontroly(p, o) : [{ uroven: 'chyba', text: 'Dláždění nejde spočítat: ' + chybaOdv, pole: ['druh'] }];
    const chyby = H.some(h => h.uroven === 'chyba');
    const kl = klicGeometrie(p);
    if (kl !== klicModelu) { model = null; tiskL = null; unie = null; }
    if (wasm && !chyby && o && !model) planujStavbu();
    if (model) H = H.concat(TESEL.kontrolyModelu(p, model, tiskL));
    if (unie) {
      const d = Math.abs(unie.soucet - unie.sjednoceni);
      H.push(d <= 1e-4 * unie.soucet ? { uroven: 'info', pole: [], text: `Bez mezer a překryvů: součet ploch ${fmt(unie.soucet, 1)} mm² = plocha sjednocení ${fmt(unie.sjednoceni, 1)} mm² (odpad 0 %).` }
        : { uroven: 'chyba', pole: [], text: `Dílky se překrývají nebo mezi nimi zůstaly mezery: součet ${fmt(unie.soucet, 1)} ≠ sjednocení ${fmt(unie.sjednoceni, 1)} mm².` });
    }
    const st = $('stav3d');
    const ceka = wasm && !chyby && o && !model && !chybaStavby;
    st.textContent = !wasm && !chybaJadra ? 'Načítám geometrické jádro…' : chybaJadra || (chyby ? 'Model nelze sestavit – opravte chybu v záložce Kontrola.' : chybaStavby || (ceka ? 'Počítám dílky…' : ''));
    st.classList.toggle('chyba', !!(chybaJadra || chybaStavby || chyby));
    if (stavZobr.rezim === 'plocha' && !chyby && !chybaStavby && !chybaJadra) st.textContent = ceka ? 'Počítám dílky…' : '';
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxTvar', 'boxDilky'] });
    if (!o) return;
    souhrny();
    napovedy();
    vypisVysledky();
    vypisVypocty();
    vypisTisk();
    vypisKusovnik();
    exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }
  function souhrny() {
    if (!o) return;
    const S = TrubkyGui.souhrn, def = TG.ESCHER_TYPY[p.escher.mrizka];
    S('sEscher', `${def.sym} · a ${fmt(p.escher.a, 0)}`, true);
    S('sMotiv', p.escher.motiv ? (TESEL.MOT.find(m => m.id === p.escher.motiv) || {}).nazev || '' : 'vlastní tvar', true);
    S('sKresba', `${p.escher.kresba.length} tahů`, true);
    S('sHrany', Array.from({ length: def.krivek }, (_, k) => `${PISMENA[k]} ${(p.escher.krivky[k] || []).length}`).join(' · '), true);
    S('sPrav', `${p.pravidelne.typ} · ${fmt(p.pravidelne.a, 0)} mm`, true);
    S('sAper', `${{ kite: 'P2', rhomb: 'P3', hat: 'klobouk' }[p.aperiodicke.typ]} · ${fmt(p.aperiodicke.a, 0)} mm`, true);
    S('sSada', p.sada.typ === 'voronoi' ? `${p.sada.pocet} ks · ${N.oblast[p.sada.oblast]}` : p.sada.typ === 'pentomina' ? N.obdelnik[p.sada.obdelnik] : N.hexi[p.sada.hexi], true);
    S('sKal', o.kalibrace ? o.kalibrace.map(x => fmt(x, 2)).join(' · ') : '', true);
    S('sDilky', `${o.shluk.length} ks · tl. ${fmt(p.dilky.tl, 1)} · vůle ${fmt(p.dilky.vule, 2)}`, true);
    S('sMagnety', p.dilky.magnety ? `Ø ${fmt(p.dilky.magnetD, 1)} × ${fmt(p.dilky.magnetH, 1)}` : 'bez', p.dilky.magnety);
    S('sPovrch', `${p.povrch.relief ? 'reliéf · ' : ''}${{ jedna: '1 barva', vymena: 'výměna', telesa: '3MF tělesa' }[p.barvy.rezim]}`, true);
    S('sRam', p.ram.ano ? `${N.ramTvar[p.ram.tvar]} · okraj ${fmt(p.ram.okraj, 0)}` : 'bez', p.ram.ano);
  }
  const NAZ_N = { 3: 'trojúhelník', 4: 'čtverec', 6: 'šestiúhelník', 8: 'osmiúhelník', 12: 'dvanáctiúhelník' };
  function napovedy() {
    p = app.p;
    if (!o) return;
    const def = TG.ESCHER_TYPY[p.escher.mrizka];
    // každá věta zvlášť (vlastní textový uzel – překlad celých vět)
    $('napSym').innerHTML = `<span>${esc(def.sym)}</span>: <span>${esc(def.popis)}</span>. <span>Volných křivek: ${def.krivek}.</span>${def.pulky ? ' <span>Kreslí se půlka hrany, druhá je otočená o 180°.</span>' : ''}`;
    const mot = TESEL.MOT.find(m => m.id === p.escher.motiv);
    $('napMotiv').innerHTML = mot ? (mot.mrizka === p.escher.mrizka ? `<span>Motiv napasovaný na mřížku:</span> <span>${esc(TG.ESCHER_TYPY[mot.mrizka].nazev)}</span>. <span>Kresba se přenese na každý dílek.</span>` : '<span>Mřížka se liší od motivu – tlačítkem 🎯 motiv napasujete znovu.</span>') : '<span>Vlastní tvar – táhněte uzly hran v ploše 2D, nebo zvolte motiv.</span>';
    $('napKresba').innerHTML = plocha.stav.kreslit ? '<span>Kreslete tahy myší do dílku s obrysem v ploše 2D (klik = tečka). Kresba se kopíruje do všech dílků.</span>'
      : `<span>Odstup kresby od okraje celkem ${fmt(TESEL.odstupKresby(p), 2)} mm (vůle + zaoblení + půl čáry + odstup).</span>${o.kresbaVypusteno ? ` <span>${o.kresbaVypusteno} bodů je blíž a do 3D se nedostane.</span>` : ''}`;
    const t = p.pravidelne.typ, ad = TG.ARCH_DEF[t];
    $('napPrav').textContent = ad.dual ? (t === 'cairo' ? 'Shodné pětiúhelníky (duál natočených čtverců 3².4.3.4) – kolem vrcholu se střídají 3 a 4 dílky.' : 'Shodné kosočtverce se 60° a 120° – tři tvoří „krychli“ (duál 3.6.3.6).')
      : `Kolem každého vrcholu: ${t.split('.').map(x => NAZ_N[x] || x).join(', ')}. ${ad.pravidelne ? 'Pravidelné – jediný druh mnohoúhelníku.' : 'Archimedovské – všechny vrcholy stejné.'} Hrana ${fmt(p.pravidelne.a, 1)} mm.`;
    $('napAper').textContent = p.aperiodicke.typ === 'hat' ? 'Klobouk („einstein“, 2023): jeden tvar z 8 draků, vyplní rovinu jen neperiodicky; asi každý 7. kus je zrcadlový. Úsek se hledá prohledáváním mřížky draků.'
      : p.aperiodicke.typ === 'kite' ? 'Drak a šipka (P2): zámky na hranách odpovídají dvoubarevným vrcholům – složit jde jen správně (neperiodicky). Poměr hran φ ≈ 1,618.'
        : 'Tenký (36°) a tlustý (72°) kosočtverec (P3): výstupky a zářezy podle šipek na hranách vynutí neperiodické skládání.';
    $('napSada').textContent = p.sada.typ === 'voronoi' ? `Náhodné body (semínko ${p.sada.seed}), každému dílku patří místa, která má nejblíž; relaxace vyrovná velikosti.` : p.sada.typ === 'pentomina' ? 'Všech 12 tvarů z 5 čtverců; rozložení najde Algorithm X (přesné pokrytí).' : 'Všech 12 tvarů ze 6 trojúhelníků; rozložení najde Algorithm X.';
    const v = p.dilky.vule;
    $('napDilky').textContent = `Obrys každého dílku je posunutý dovnitř o ${fmt(v / 2, 2)} mm – mezi sousedy zůstane ${fmt(v, 2)} mm. ${p.dilky.cisla ? 'Čísla zespodu jsou zrcadlová – po otočení dílku se čtou správně.' : ''}`;
    const vrstva = p.tisk.vrstva, z = p.povrch.relief ? p.dilky.tl : p.dilky.tl - p.barvy.vrstva;
    $('napBarvy').textContent = p.barvy.rezim === 'vymena' ? `Pauza a výměna filamentu ve výšce ${fmt(z, 2)} mm (začátek vrstvy č. ${Math.floor(z / vrstva + 1e-6) + 1} při vrstvě ${fmt(vrstva, 2)} mm).`
      : p.barvy.rezim === 'telesa' ? `3MF: spodek a vrchní ${p.povrch.relief ? 'plošina' : 'vrstva'} jako dvě tělesa – ve sliceru přiřaďte extrudery (barvy podle obarvení: ${o.pocetBarev}).` : '';
    $('napRam').textContent = p.ram.ano ? `Kapsa = obrys shluku + ${fmt(v / 2, 2)} mm, dno ${fmt(p.ram.dno, 1)} mm, stěna ${fmt(p.ram.vyska, 1)} mm (dílky ${fmt(p.dilky.tl, 1)} mm vyčnívají ${fmt(Math.max(0, p.dilky.tl - p.ram.vyska), 1)} mm).` : '';
    $('napPlochy').textContent = stavZobr.rezim !== 'plocha' ? '' : p.druh === 'escher'
      ? `Táhněte body hrany ${PISMENA[plocha.stav.k]} · dvojklik = přidat / smazat bod · kolečko = zoom · tažení = posun`
      : 'kolečko = zoom · tažení = posun';
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  const pruh = () => `<span class="pruh-barev">${Array.from({ length: Math.min(o.pocetBarev, o.paleta.length) }, (_, i) => `<i style="background:${o.paleta[i]}"></i>`).join('')}</span>`;
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d');
    let h = box('Dílků', `${o.shluk.length}`, `${o.tridy.length} ${o.tridy.length === 1 ? 'tvar' : o.tridy.length < 5 ? 'tvary' : 'tvarů'}`);
    if (p.druh === 'escher') {
      const z = o.zaklad, ok = Math.abs(Math.abs(z.plochaDilku) - o.plochaBunky) <= 1e-6 * o.plochaBunky;
      h += box('Plocha dílku', `${fmt(Math.abs(z.plochaDilku), 1)} mm²`, ok ? `= základní buňka ${fmt(o.plochaBunky, 1)} ✔` : `buňka ${fmt(o.plochaBunky, 1)} ✖`, ok ? 'ok-t' : 'chyba-t');
    } else h += box('Plocha dílku', o.tridy.length === 1 ? `${fmt(o.tridy[0].plocha, 1)} mm²` : `${fmt(Math.min(...o.tridy.map(t => t.plocha)), 0)}–${fmt(Math.max(...o.tridy.map(t => t.plocha)), 0)} mm²`, `průměr ${fmt(o.plochaPrumer, 1)} mm²`);
    const b = o.obalShluku;
    h += box('Shluk', `${fmt(b[2] - b[0], 0)} × ${fmt(b[3] - b[1], 0)} mm`, `součet ploch ${fmt(o.plochaShluku / 100, 1)} cm²`);
    h += box('Barev', `${o.pocetBarev}${pruh()}`, 'sousedé různou barvou');
    if (model) {
      const mat = TESEL.MATERIALY[p.tisk.material], V0 = model.dily.reduce((s, d) => s + d.objem * (d.ks || 1), 0), kusu = model.kusy.length + (model.ram !== null ? 1 : 0);
      const od = G3D.odhadTisku(V0, mat.hustota, { dilu: kusu });
      h += box('Objem', `${fmt(V0 / 1000, 1)} cm³`, `<span>${kusu} dílů</span>${model.ram !== null ? ' <span>vč. rámu</span>' : ''}`);
      h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, `${mat.nazev}, plné díly`);
      h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
      h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad');
    } else h += box('Model', wasm || chybaJadra ? (chybaStavby ? 'nelze sestavit' : 'počítám…') : 'načítám…', esc(chybaStavby));
    el.innerHTML = h;
    const mat = TESEL.MATERIALY[p.tisk.material];
    $('tabTridy').innerHTML = '<thead><tr><th>Tvar dílku</th><th class="c">Kusů</th><th class="c">Plocha</th><th class="c">Vepsaná Ø</th><th class="c">Objem / ks</th><th class="c">Hmotnost / ks</th></tr></thead><tbody>'
      + o.tridy.map(t => {
        const d = model ? model.dily.find(x => x.trida === t.index && !x.vrch) : null;
        return `<tr><td>${esc(t.nazev)}</td><td class="c">${t.ks}</td><td class="c">${fmt(t.plocha, 1)} mm²</td><td class="c">${fmt(2 * t.rVepsana, 1)} mm</td><td class="c">${d ? fmt(d.objem / 1000, 2) + ' cm³' : '–'}</td><td class="c">${d ? fmt(d.objem * mat.hustota / 1000, 1) + ' g' : '–'}</td></tr>`;
      }).join('') + '</tbody>';
    karta.innerHTML = `<div class="titul">${esc(N.druh[p.druh])}</div><b>${o.shluk.length}</b> dílků · <b>${o.tridy.length}</b> <span>${o.tridy.length === 1 ? 'tvar' : 'tvarů'}</span> · <b>${o.pocetBarev}</b> barvy<br>tl. <b>${fmt(p.dilky.tl, 1)}</b> · vůle <b>${fmt(p.dilky.vule, 2)}</b> mm`;
    if (model) {
      const kont = model.dily.map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx) })), net = kont.filter(x => !x.k.uzavrena).length;
      $('vSit').innerHTML = box('Sítě', net ? `✖ ${net} netěsných` : `✔ ${kont.length} těsných`, `${kont.reduce((s, x) => s + x.k.trojuhelniku, 0)} trojúhelníků`, net ? 'chyba-t' : 'ok-t')
        + (unie ? box('Pokrytí', `${fmt(unie.sjednoceni, 0)} mm²`, `součet ${fmt(unie.soucet, 0)} mm² · ${unie.smycek} ${unie.smycek === 1 ? 'obrys' : 'obrysy'}`, Math.abs(unie.soucet - unie.sjednoceni) <= 1e-4 * unie.soucet ? 'ok-t' : 'chyba-t') : '')
        + box('Stavba', `${model.cas} ms`, 'prstence + manifold-3d');
    } else $('vSit').innerHTML = '';
  }
  function vypisVypocty() {
    const r = TESEL.pokryti(p, o);
    let h = box('Plocha k pokrytí', `${fmt(r.W / 1000, 2)} × ${fmt(r.H / 1000, 2)} m`, `${fmt(r.W * r.H / 1e6, 3)} m²`);
    h += box('Dílků potřeba', `≈ ${Math.ceil(r.odhad)}`, `plocha / průměrný dílek ${fmt(o.plochaPrumer, 0)} mm²`);
    if (r.presne) h += box('Při položení', `${r.cele + r.rezane}`, `celých ${r.cele} · řezaných na okraji ${r.rezane}`);
    h += box('Dílků na m²', `${fmt(1e6 / Math.max(1, o.plochaPrumer), 1)}`, 'bez spár');
    if (p.druh === 'escher') h += box('Plocha dílku = buňka', `${fmt(Math.abs(o.zaklad.plochaDilku), 2)} mm²`, `buňka ${fmt(o.plochaBunky, 2)} mm² · rozdíl ${fmt(Math.abs(Math.abs(o.zaklad.plochaDilku) - o.plochaBunky), 6)}`, 'ok-t');
    if (o.plochaBunky && p.druh === 'pravidelne') h += box('Buňka mřížky', `${fmt(o.plochaBunky, 1)} mm²`, `${o.dilkuBunky} mnohoúhelníků v buňce`);
    if (o.plochaOblasti) h += box('Oblast sady', `${fmt(o.plochaOblasti, 1)} mm²`, `součet dílků ${fmt(o.plochaShluku, 1)} mm²`, Math.abs(o.plochaOblasti - o.plochaShluku) < 1e-4 * o.plochaOblasti ? 'ok-t' : 'chyba-t');
    h += box('Odpad', unie ? `${fmt(Math.max(0, 100 * (unie.soucet - unie.sjednoceni) / unie.soucet), 3)} %` : '0 %', unie ? 'součet ploch = sjednocení' : 'teselace bez mezer', 'ok-t');
    h += box('Barvy', `${o.pocetBarev}${pruh()}`, o.pocetBarev <= 4 ? 'DSatur + hledání 4 barev' : 'greedy (DSatur)');
    $('vVypocty').innerHTML = h;
  }
  function vypisTisk() {
    const mat = TESEL.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, 'PLA na skládačky, PETG na podtácky');
    h += box('Poloha', 'naplocho', 'spodní stranou dolů, bez podpor');
    if (model && tiskL) {
      const vejde = Math.max(...tiskL.rozmDilu) <= p.tisk.podlozka;
      h += box('Dílky na podložce', `${fmt(tiskL.rozmDilu[0], 0)} × ${fmt(tiskL.rozmDilu[1], 0)} mm`, `${tiskL.huste ? 'hustě (jako skládanka)' : 'v řadách'} · ${vejde ? 'vejde se' : 'větší než podložka'}`, vejde ? 'ok-t' : 'mez-t');
      if (tiskL.ramR) h += box('Rám', `${fmt(tiskL.ramR[0], 0)} × ${fmt(tiskL.ramR[1], 0)} mm`, tiskL.ramSam ? 'tisknout zvlášť' : 'na stejnou podložku');
      const rb = TESEL.rozborDilu(p, model), most = rb.reduce((s, x) => s + x.most * (x.d.ks || 1), 0), previs = rb.reduce((s, x) => s + x.previs * (x.d.ks || 1), 0);
      h += box('Převisy', previs > 3 ? `${fmt(previs, 0)} mm²` : 'žádné', most > 0.5 ? `stropy ${fmt(most, 0)} mm² (přemostí)` : `nad ${fmt(p.tisk.uhel)}° od svislice`, previs > 3 ? 'mez-t' : 'ok-t');
      const hmax = Math.max(...model.dily.map(d => G3D.obal(d.poz)[5]));
      h += box('Vrstev', `${Math.ceil(hmax / p.tisk.vrstva - 1e-6)}`, `nejvyšší díl ${fmt(hmax, 1)} mm`);
      if (p.barvy.rezim === 'vymena') { const z = p.povrch.relief ? p.dilky.tl : p.dilky.tl - p.barvy.vrstva; h += box('Výměna filamentu', `z = ${fmt(z, 2)} mm`, `vrstva č. ${Math.floor(z / p.tisk.vrstva + 1e-6) + 1}`); }
    }
    $('vTisk').innerHTML = h;
  }

  /* ---------- 3D náhled / plocha ---------- */
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    const ploch = stavZobr.rezim === 'plocha';
    $('plocha2d').hidden = !ploch; $('tip3d').hidden = ploch;
    $('t2d').setAttribute('aria-pressed', String(ploch));
    if (ploch) { kresli2d(novyPohled); $('legPrevisy').hidden = true; return; }
    if (!model) { nahled.nastav(null); $('legPrevisy').hidden = true; return; }
    if (stavZobr.rezim === 'tisk') nahled.nastav(tiskL.site, { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else nahled.nastav(TESEL.sestava(p, model), { novyPohled });
    $('legPrevisy').hidden = !(stavZobr.rezim === 'tisk' && nahled.stav.previsy);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
    napovedy();
    if (pred === 'plocha' && r !== 'plocha') prepocitej();
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_teselace_gui', pohled: j => { if (stavZobr.rezim === 'plocha') nastavRezim('sestava'); nahled.pohled(j); } });
  {
    let skup = '';
    for (const v of TESEL.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = TESEL.predvolba(v.id);
        q.tisk = TESEL.kopie(app.p.tisk);
        app.nahrad(TESEL.normalizuj(q).p);
        plocha.stav.k = 0;
        kresli2d(true);
        nahled.pohled('iso');
      });
      $('seznamPredvoleb').appendChild(b);
    }
  }

  /* ---------- export ---------- */
  function lzeExport() {
    if (!model || !tiskL) { Dialog.chyba(chybaStavby || (wasm ? 'Model se ještě staví – zkuste to za okamžik.' : 'Geometrické jádro se ještě načítá.')); return false; }
    return true;
  }
  function exportVse(co, bezRamu) {
    if (!lzeExport()) return;
    const site = bezRamu ? tiskL.site.filter(d => d.jmeno !== 'ram') : tiskL.site;
    if (co === 'stl') app.stahni(KRAB.stlBinarni(site, 'teselace - github_site'), app.jmeno(bezRamu ? '_dilky.stl' : '.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(site, app.p.nazev || 'Teselace'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  $('btnStlDilky').addEventListener('click', () => exportVse('stl', true));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2 && (model.dily[0].ks || 1) < 2) return;
    const nad = document.createElement('div'); nad.className = 'nab-nadpis'; nad.textContent = 'Díly zvlášť (1 kus)'; el.appendChild(nad);
    const max = 24;
    model.dily.slice(0, max).forEach(d => {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `<span>⬇ STL</span>&nbsp;–&nbsp;<span>${esc(d.nazev)}</span><span class="pozn">${d.ks > 1 ? d.ks + '×' : '1 kus'}</span>`;
      b.addEventListener('click', () => {
        const k = G3D.tiskoveRozlozeni([d], 1, 6, app.p.tisk.podlozka);
        app.stahni(KRAB.stlBinarni(k, 'teselace - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl');
      });
      el.appendChild(b);
    });
    if (model.dily.length > max) { const t = document.createElement('div'); t.className = 'nab-tip'; t.textContent = `… a dalších ${model.dily.length - max} dílů (všechny jsou v STL / 3MF – vše).`; el.appendChild(t); }
  }
  $('btnKalibrace').addEventListener('click', () => {
    if (!wasm) { Dialog.chyba('Geometrické jádro se ještě načítá.'); return; }
    try {
      const q = TESEL.kopie(app.p); q.druh = 'kalibrace'; q.ram.ano = false; q.kalibrace = TESEL.kopie(TESEL.VYCHOZI.kalibrace);
      const m = TESEL.postav(wasm, q), k = TESEL.kusyTisku(q, m);
      app.stahni(KRAB.stlBinarni(k.site, 'teselace - kalibrace vule'), app.jmeno('_kalibrace.stl'), 'model/stl');
    } catch (e) { Dialog.chyba('Kalibrační dvojice nejde sestavit: ' + (e && e.message || e)); }
  });
  $('btnPlochaPng').addEventListener('click', () => {
    const zob = stavZobr.rezim;
    if (zob !== 'plocha') nastavRezim('plocha');
    kresli2d();
    $('plocha2d').toBlob(bl => { if (bl) app.stahni(bl, app.jmeno('_plocha.png'), 'image/png'); if (zob !== 'plocha') nastavRezim(zob); });
  });

  /* ---------- kusovník ---------- */
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = TESEL.kusovnik(p, model);
    $('kusovnik').innerHTML = '<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr (mm)</th><th class="c">Hmotnost / ks</th><th>Pozn.</th></tr></thead><tbody>'
      + r.map(x => `<tr class="${x.druh}"><td>${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${esc(x.rozmer || '')}</td><td class="c">${x.g ? fmt(x.g, 1) + ' g' : ''}</td><td>${esc(x.pozn || '')}</td></tr>`).join('')
      + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl, 🛒 = nakupovaná položka (rozměry typické – ověřit). Každý díl jde stáhnout zvlášť (Soubor → díly zvlášť).</p>';
  }

  /* ---------- výkres a obrysy ---------- */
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
  const strany = () => TESEL_VYK.stranky(app.p, o, model, { datum: new Date().toLocaleDateString('cs-CZ') });
  function kresliVykres() { $('vykresNahled').innerHTML = o && o.shluk.length ? PANTO_SAB.svgStrana(strany()[0]) : '<p class="napoveda">Výkres se ukáže, až bude dláždění v pořádku.</p>'; }
  async function vykresPdf() {
    if (!o || !o.shluk.length) return;
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = PANTO_SAB.pdfStranky(window.jspdf.jsPDF, strany(), { pismo, nazev: app.p.nazev || 'Teselace' });
      app.stahni(doc.output('blob'), app.jmeno('_sablona.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => { if (o && o.shluk.length) app.stahni(PANTO_SAB.svgStrana(strany()[0]), app.jmeno('_prehled.svg'), 'image/svg+xml'); };
  const obrysy = (fmt2, rezim) => () => {
    if (!o || !o.shluk.length) return;
    if (fmt2 === 'svg') app.stahni(TESEL.svgObrysy(app.p, o, rezim), app.jmeno(`_${rezim}.svg`), 'image/svg+xml');
    else app.stahni(TESEL.dxfObrysy(app.p, o, rezim), app.jmeno(`_${rezim}.dxf`), 'application/dxf');
  };
  for (const id of ['btnVykresPdf', 'btnVykresPdf2']) $(id).addEventListener('click', vykresPdf);
  for (const id of ['btnVykresSvg', 'btnVykresSvg2']) $(id).addEventListener('click', vykresSvg);
  for (const id of ['btnSvgSkl', 'btnSvgSkl2']) $(id).addEventListener('click', obrysy('svg', 'skladanka'));
  for (const id of ['btnDxfSkl', 'btnDxfSkl2']) $(id).addEventListener('click', obrysy('dxf', 'skladanka'));
  $('btnSvgDil').addEventListener('click', obrysy('svg', 'dilky'));
  $('btnDxfDil').addEventListener('click', obrysy('dxf', 'dilky'));
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h || stavZobr.rezim === 'plocha'; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && stavZobr.rezim === 'tisk'); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tCisla', h => { plocha.stav.cisla = h; kresli2d(); }, true);
  app.prepinac('tOmal', h => { plocha.stav.omalovanky = h; kresli2d(); });
  app.prepinac('tVelke', h => { document.querySelector('.aplikace').classList.toggle('velke-platno', h); $('btnVelke').setAttribute('aria-pressed', String(h)); setTimeout(() => { kresli2d(); nahled.prekresli(); }, 50); });
  // metamorfóza: animace posunem pásu
  let animace = 0;
  $('btnAnimace').addEventListener('click', () => {
    if (animace) { cancelAnimationFrame(animace); animace = 0; $('btnAnimace').firstChild.textContent = '▶ Animovat metamorfózu '; return; }
    if (!app.p.grafika.metamorfoza) app.zmen(x => { x.grafika.metamorfoza = true; });
    nastavRezim('plocha');
    const t0 = performance.now();
    const krok = t => { plocha.stav.posun = -6 + ((t - t0) / 900) % 18; kresli2d(); animace = requestAnimationFrame(krok); };
    $('btnAnimace').firstChild.textContent = '⏸ Zastavit animaci ';
    animace = requestAnimationFrame(krok);
  });
  // plakát a omalovánky
  const plakatPng = (W, oml, jm) => { nastavRezim('plocha'); kresli2d(); plocha.plakat(W, oml).toBlob(bl => { if (bl) app.stahni(bl, app.jmeno(jm), 'image/png'); }); };
  $('btnPlakatPng').addEventListener('click', () => plakatPng(4000, false, '_plakat.png'));
  $('btnOmalPng').addEventListener('click', () => plakatPng(3000, true, '_omalovanky.png'));
  $('btnPlakatSvg').addEventListener('click', () => { nastavRezim('plocha'); kresli2d(); app.stahni(plocha.svg(400, plocha.stav.omalovanky), app.jmeno('_plakat.svg'), 'image/svg+xml'); });
  const plakatPdf = (format, oml, jm) => {
    if (!window.jspdf) { Dialog.chyba('Knihovna jsPDF se nenačetla.'); return; }
    nastavRezim('plocha'); kresli2d();
    const doc = TESEL_VYK.plakatPdf(window.jspdf.jsPDF, { p: app.p, dilky: (plocha.dilky || []).concat(app.p.grafika.metamorfoza ? [] : o.shluk), paleta: o.paleta, omalovanky: oml }, plocha.oblastPohledu(), format, app.p.nazev || 'Teselace');
    app.stahni(doc.output('blob'), app.jmeno(jm), 'application/pdf');
  };
  $('btnPlakatPdf').addEventListener('click', () => plakatPdf('a3', false, '_plakat.pdf'));
  $('btnOmalPdf').addEventListener('click', () => plakatPdf('a4', true, '_omalovanky.pdf'));
  app.prepinac('tOkoli', h => { plocha.stav.okoli = h; kresli2d(); }, true);
  app.prepinac('tTisk', h => {
    if (h) stavZobr.rezim = 'tisk';
    else if (stavZobr.rezim === 'tisk') stavZobr.rezim = 'sestava';
    zobraz(true); napovedy();
  });
  $('t2d').addEventListener('click', () => nastavRezim(stavZobr.rezim === 'plocha' ? 'sestava' : 'plocha'));

  /* ---------- start ---------- */
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – 3D model ani export STL nejsou k dispozici (plocha 2D a obrysy fungují).'; prepocitej(); },
    },
  });
  window.TESEL_UI = { get p() { return app.p; }, get model() { return model; }, get o() { return o; }, get tisk() { return tiskL; }, get unie() { return unie; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, plocha, app, nastavRezim, stav };
})();
