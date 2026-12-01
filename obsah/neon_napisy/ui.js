/* Světelné nápisy – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro nápisy zvláštní: druh a zdroj dlaždicemi, písma, SVG, pásek z databáze,
   viditelnost polí, souhrny, výsledky, napájení, kusovník, výkres, export po dílech). */
/* global NEON, NTRASY, NEON_NAHLED, NEON_VYKRES, KRAB, G3D, Dialog, TrubkyGui, FONTY */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = NEON.fmt;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const BARVY_SEG = ['#c62828', '#1565c0', '#2e7d32', '#6a1b9a', '#ef6c00', '#00838f', '#5d4037', '#ad1457'];
  let p, wasm = null, model = null, tiskDily = null, tr = null, chybaStavby = '';
  const stavZobr = { tisk: false, novyPohled: false };   // novyPohled: po předvolbě / jiném druhu znovu zaměřit
  const nahled = NEON_NAHLED.vytvorNahled($('platno'));
  // písmo pro zdroj „font“ (opentype)
  let font = null, fontId = null, fontNacita = null, fontChyba = '', fonty = [];

  const app = G3D.aplikace({
    typ: 'neon_napisy', nazev: 'Světelné nápisy', klic: 'webapp_neon_napisy', soubor: 'neon_napis',
    normalizuj: NEON.normalizuj, vychozi: () => NEON.predvolba('open'),
    ulozProjekt: NEON.ulozProjekt, nactiProjekt: NEON.nactiProjekt, popis: NEON.popis,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(), zpozdeni: 200,
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Nápis'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', b: 'tPasek', s: 'tSvit', c: 'tZnacky' },
    zmenaTematu: () => prepocitej(),
    hlasitOriznuti: true, zive: true,
  });

  /* ---------- formulář ---------- */
  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    const ano = v => (v ? 'ano' : 'ne');
    const stav = {
      druhy: p.druh, nedruhy: p.druh, zdroje: p.zdroj, rezim: p.fontRezim, tvary: p.deska.tvar,
      kabel: ano(p.kabel.diry !== 'zadne'), kanal: ano(p.kabel.kanal), klic: ano(p.montaz.klicove > 0), sroub: ano(p.montaz.srouby > 0),
      zapust: ano(p.montaz.zapustit), ret: ano(p.montaz.retizek > 0),
      sloupek: ano(p.druh === 'sloupky' || (p.druh === 'deska' && p.montaz.srouby > 0 && p.montaz.sloupky)),
    };
    document.querySelectorAll('[data-druhy],[data-nedruhy],[data-zdroje],[data-rezim],[data-tvary],[data-kabel],[data-kanal],[data-klic],[data-sroub],[data-zapust],[data-ret],[data-sloupek],[data-deska-styl]').forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.druhy && !seznam(d.druhy).includes(p.druh)) vid = false;
      if (d.deskaStyl && d.druhy && !seznam(d.druhy).includes(p.druh) && p.druh === 'deska' && p.deska.styl === d.deskaStyl) vid = true;
      if (d.nedruhy && seznam(d.nedruhy).includes(p.druh)) vid = false;
      if (d.zdroje && !seznam(d.zdroje).includes(p.zdroj)) vid = false;
      if (d.rezim && d.rezim !== p.fontRezim) vid = false;
      if (d.tvary && !seznam(d.tvary).includes(p.deska.tvar)) vid = false;
      for (const k of ['kabel', 'kanal', 'klic', 'sroub', 'zapust', 'ret', 'sloupek']) if (d[k] && d[k] !== stav[k]) vid = false;
      el.hidden = !vid;
    });
    $('pPresah').hidden = !p.kanal.zamek;
    $('lPolomer').textContent = p.deska.tvar === 'obrys' ? 'Zaoblení obrysu' : 'Poloměr rohů';
    $('lSloupekD').textContent = p.druh === 'sloupky' ? 'Průměr sloupku (max. kanál)' : 'Průměr sloupku';
    document.querySelectorAll('#paletaDruhu [data-dlazdice]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    document.querySelectorAll('#paletaZdroje [data-zdroj-dl]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.zdrojDl === p.zdroj)));
    const pis = NTRASY.PISMA[p.pismo];
    $('napZdroj').textContent = {
      pismo: `${pis ? pis.nazev : ''} – licence ${pis && pis.licence === 'hershey' ? 'Hershey (volné použití s uvedením autorů: Dr. A. V. Hershey, U. S. National Bureau of Standards; formát James Hurt, Cognition, Inc.)' : 'SIL Open Font License 1.1 (Sheldon B. Michaels, převod Windell H. Oskay)'}. Chybějící znaky s diakritikou se skládají.`,
      font: p.fontRezim === 'obrys' ? 'Obrysový neon: pásek vede po obrysu tučného písma (kladné odsazení = dovnitř písmene). Vhodné jsou silná bezpatková písma.' : 'Kostra písma: obrys se převede na rastr, ztenčí (Zhang–Suen) a převede zpět na čáry. Nejlépe fungují písma se stejně silným tahem (Pacifico, Courgette, Lobster).',
      svg: 'Každá cesta, čára nebo tvar je jedna trasa (otevřená i uzavřená). Výplně a barvy se nepoužijí, transformace ano.',
    }[p.zdroj];
    const db = NEON.PASKY[p.pasek.typ];
    $('napPasek').innerHTML = db ? `${esc(db.nazev)} – ohyb ${esc(db.ohyb)}. Hodnoty jsou typické z katalogových listů, mezi výrobci se liší – <b>ověřte měřením</b>.` : '';
    $('napDeska').textContent = p.druh === 'kalibrace' ? 'Deska vzorku s vyrytými vůlemi u drážek.' : p.deska.styl === 'steny'
      ? 'Tenká deska se stěnami drážek nad ní – málo materiálu, rychlý tisk.' : 'Plná deska tloušťky dno + hloubka drážky, drážky vyfrézované shora – rovný líc.';
    $('napMontaz').textContent = p.druh === 'sloupky' ? 'Sloupky jsou pod kanálem, mají otvor pro vrut zezadu (přes akrylovou nebo dřevěnou desku).'
      : 'Klíčová dírka: hlava šroubu projde kruhem, nápis se posune dolů a štěrbina ho zachytí. Otvory se kladou mimo drážky; když se nevejdou, kontrola to ohlásí.';
  }
  // seznamy
  $('f_pismo').innerHTML = Object.entries(NTRASY.PISMA).map(([k, v]) => `<option value="${k}">${esc(v.nazev)}</option>`).join('');
  $('f_pasek').innerHTML = Object.entries(NEON.PASKY).map(([k, v]) => `<option value="${k}">${esc(v.nazev)}</option>`).join('');
  $('f_material').innerHTML = Object.entries(NEON.MATERIALY).map(([k, m]) => `<option value="${k}">${m.nazev}</option>`).join('');
  $('datumDb').textContent = `typické – ověřit měřením (${NEON.DATUM_DB})`;
  $('f_pasek').addEventListener('change', e => { const v = e.target.value; app.zmen(q => { q.pasek = NEON.nastavPasek(q, v).pasek; }); app.naplnFormular(); });
  document.querySelectorAll('#paletaDruhu [data-dlazdice]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.dlazdice === app.p.druh) return;
    stavZobr.novyPohled = true;
    app.zmen(q => { q.druh = b.dataset.dlazdice; }); app.naplnFormular();
  }));
  document.querySelectorAll('#paletaZdroje [data-zdroj-dl]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.zdrojDl === app.p.zdroj) return;
    app.zmen(q => { q.zdroj = b.dataset.zdrojDl; if (q.zdroj === 'svg' && !q.svg.trim()) q.svg = NEON.SVG_SRDCE; }); app.naplnFormular();
  }));
  // SVG ze souboru
  $('btnSvg').addEventListener('click', () => $('souborSvg').click());
  $('btnSvgSrdce').addEventListener('click', () => { app.zmen(q => { q.svg = NEON.SVG_SRDCE; q.zdroj = 'svg'; }); app.naplnFormular(); });
  $('souborSvg').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (f.size > 400000) { Dialog.chyba('Soubor SVG je větší než 400 kB – zjednodušte ho (např. Inkscape: Cesta → Zjednodušit).'); return; }
    const text = await f.text();
    if (!/<svg[\s>]/i.test(text)) { Dialog.chyba('Soubor není SVG.'); return; }
    app.zmen(q => { q.svg = text; q.zdroj = 'svg'; q.nazev = f.name.replace(/\.svg$/i, ''); }); app.naplnFormular();
  });
  // písma z knihovny webu
  const vyberFontu = FONTY.vyberFontu($('fontVyber'), {
    ukazka: () => (app.p.text || 'Neon').split('\n')[0] || 'Neon',
    poznamka: f => (f.typ === 'woff2' ? 'WOFF2 – nejde načíst' : ''),
    onZmena: id => { app.zmen(q => { q.font = id; }); app.naplnFormular(); },
    onNahrat: () => $('souborFontu').click(),
    onSmazat: async f => {
      if (!(await Dialog.potvrd(`Smazat font „${f.nazev}“ z knihovny písem webu?`))) return;
      await FONTY.smaz(f.id); await obnovFonty();
    },
  });
  async function obnovFonty() {
    try { fonty = await FONTY.seznam(); } catch (e) { fonty = FONTY.KATALOG.slice(); }
    vyberFontu.nastav(fonty, app.p.font);
  }
  $('souborFontu').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try { const n = await FONTY.pridej(f); await obnovFonty(); app.zmen(q => { q.font = n.id; q.zdroj = 'font'; }); app.naplnFormular(); }
    catch (err) { Dialog.chyba(err.message || String(err)); }
  });
  function zajistiFont() {
    if (app.p.zdroj !== 'font') return true;
    if (fontId === app.p.font && font) return true;
    if (fontNacita === app.p.font) return false;
    const id = app.p.font;
    fontNacita = id; fontChyba = '';
    FONTY.opentype(id).then(f => { if (fontNacita !== id) return; font = f; fontId = id; fontNacita = null; prepocitej(); })
      .catch(e => { if (fontNacita !== id) return; fontNacita = null; font = null; fontId = null; fontChyba = 'Písmo se nepodařilo načíst: ' + (e && e.message || e); prepocitej(); });
    return false;
  }

  /* ---------- přepočet ---------- */
  let casVypoctu = null;
  function prepocitej() {
    p = app.p;
    const st = $('stav3d');
    if (wasm) { st.textContent = 'Počítám…'; st.classList.remove('chyba'); }
    clearTimeout(casVypoctu);
    casVypoctu = setTimeout(vypocet, 30);
  }
  function vypocet() {
    p = app.p;
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'), undefined, css('--bg-panel'));
    const fontOk = zajistiFont();
    tr = NEON.trasy(p, p.zdroj === 'font' && fontOk ? font : null);
    if (p.zdroj === 'font' && fontChyba) tr = Object.assign({}, tr, { chyba: fontChyba });
    let H = NEON.kontroly(p, tr);
    model = null; tiskDily = null; chybaStavby = '';
    if (wasm && tr.segmenty.length) {
      try {
        model = NEON.postav(wasm, p, tr);
        tiskDily = NEON.tiskoveRozlozeni(p, model);
        H = H.concat(NEON.kontrolyModelu(p, model, tiskDily));
      } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); console.error(e); }
    }
    const st = $('stav3d');
    const ceka = p.zdroj === 'font' && !fontOk && !fontChyba;
    st.textContent = !wasm ? 'Načítám geometrické jádro…' : ceka ? 'Načítám písmo…' : chybaStavby || (!tr.segmenty.length ? (tr.chyba || 'Nápis nemá trasu – zadejte text.') : '');
    st.classList.toggle('chyba', !!chybaStavby || (!!wasm && !ceka && !tr.segmenty.length));
    zobraz(stavZobr.novyPohled && !!model);
    if (model) stavZobr.novyPohled = false;
    app.hlaseni(H, { chybaStavby, boxy: ['boxNapis', 'boxDeska'] });
    vypisVysledky();
    napajeni();
    kusovnik();
    souhrny();
    exportDilu();
  }
  function zobraz(novyPohled) {
    if (!model) { nahled.nastav(null); $('legZnacky').hidden = true; return; }
    const tisk = stavZobr.tisk;
    nahled.nastav(tisk ? tiskDily : model.dily, {
      tisk, uhel: p.tisk.uhel, novyPohled, pasky: model.pasky, barva: p.pasek.barva, rmin: p.pasek.rmin,
      znacky: { kriticke: tr.rozbor.kriticke, blizko: tr.rozbor.blizko },
    });
    $('legZnacky').hidden = tisk || !nahled.stav.znacky || !(tr.rozbor.kriticke.length || tr.rozbor.blizko.length);
  }
  function souhrny() {
    const S = TrubkyGui.souhrn, o = NEON.odvozene(p);
    S('sZdroj', p.zdroj === 'svg' ? `SVG · ${fmt(p.svgRozmer, 0)} mm` : `„${String(p.text).split('\n')[0].slice(0, 16)}“ · ${fmt(p.vyska, 0)} mm`, true);
    S('sTrasa', `${tr.segmenty.length} ${tr.segmenty.length === 1 ? 'kus' : tr.segmenty.length < 5 ? 'kusy' : 'kusů'} · zlom ${fmt(p.trasa.zlom, 0)}°`, true);
    S('sPasek', `${fmt(p.pasek.sirka)} × ${fmt(p.pasek.vyska)} · ${fmt(p.pasek.napeti, 0)} V · R ${fmt(p.pasek.rmin)}`, true);
    S('sDrazka', `${fmt(o.g, 2)} × ${fmt(o.H)} mm${p.kanal.zamek ? ' · zámek' : ''}`, true);
    S('sDeska', p.druh === 'kalibrace' ? `${fmt(o.T)} mm` : `${{ obrys: 'obrys', obdelnik: 'obdélník', zaobleny: 'zaoblená' }[p.deska.tvar]} · ${fmt(o.T)} mm`, true);
    S('sKabel', p.kabel.diry === 'zadne' ? 'bez otvorů' : `Ø ${fmt(p.kabel.prumer)}${p.druh === 'deska' && p.kabel.kanal ? ' · kanál vzadu' : ''}`, p.kabel.diry !== 'zadne');
    const m = p.montaz;
    S('sMontaz', p.druh === 'sloupky' ? `sloupky ${fmt(m.sloupekV)} mm` : [m.klicove ? `${m.klicove}× klíčová dírka` : '', m.srouby ? `${m.srouby}× šroub` : '', m.retizek ? `${m.retizek}× řetízek` : ''].filter(Boolean).join(' · ') || 'bez otvorů', true);
    $('tabDrazka').innerHTML = '<tr><th>Rozměr</th><th class="c">mm</th></tr>'
      + [['Šířka drážky (pásek + vůle)', fmt(o.g, 2)], ['Hloubka drážky', fmt(o.H, 2)], ['Pásek nad hranou', fmt(o.vycnivani, 2)], ['Šířka kanálu se stěnami', fmt(o.g + 2 * o.stena, 2)],
        p.kanal.zamek ? ['Otvor u horní hrany (zámek)', fmt(o.g - 2 * o.presah, 2)] : null, ['Dno drážky nad zády', fmt(o.z0, 2)], ['Prodloužení za konec trasy', fmt(o.ext, 1)]]
        .filter(Boolean).map(r => `<tr><td>${r[0]}</td><td class="c">${r[1]}</td></tr>`).join('');
  }
  const box = G3D.dlazdice;
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d');
    if (!model) { el.innerHTML = box('Model', wasm ? (chybaStavby ? 'nelze sestavit' : 'bez trasy') : 'načítám…', chybaStavby || tr.chyba || ''); karta.innerHTML = ''; $('vSit').innerHTML = ''; $('sTisk').textContent = ''; return; }
    const mat = NEON.MATERIALY[p.tisk.material], o = NEON.odvozene(p);
    const ob = model.dily.filter(d => !d.sloupek).reduce((a, d) => [Math.min(a[0], d.obal[0]), Math.min(a[1], d.obal[1]), Math.min(a[2], d.obal[2]), Math.max(a[3], d.obal[3]), Math.max(a[4], d.obal[4]), Math.max(a[5], d.obal[5])], [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    const V = model.dily.reduce((s, d) => s + d.objem * (d.kusu || 1), 0) * p.tisk.kusu;
    const nd = model.dily.reduce((s, d) => s + (d.kusu || 1), 0);
    const odh = G3D.odhadTisku(V, mat.hustota, { dilu: nd });
    const e = p.druh !== 'kalibrace' ? NEON.napajeni(p, tr.segmenty) : null;
    const minR = Math.min(Infinity, ...tr.rozbor.minR);
    let h = box('Rozměry nápisu', `${fmt(ob[3] - ob[0], 0)} × ${fmt(ob[4] - ob[1], 0)} × ${fmt(ob[5] - ob[2], 1)} mm`, 'šířka × výška × tloušťka (s páskem + ' + fmt(Math.max(0, o.vycnivani), 1) + ' mm)');
    if (e) {
      h += box('Pásek', `${fmt(e.L, 2)} m`, `${e.kusu} ${e.kusu === 1 ? 'kus' : e.kusu < 5 ? 'kusy' : 'kusů'}, ${e.radky.reduce((a, r) => a + r.n, 0)} úseků po ${fmt(p.pasek.krok)} mm`);
      h += box('Příkon', `${fmt(e.P, 1)} W`, `${fmt(e.I, 2)} A při ${fmt(e.U, 0)} V`);
      h += box('Zdroj', `≥ ${fmt(e.zdroj, 0)} W`, `${fmt(e.U, 0)} V, rezerva ${fmt(p.napajeni.rezerva, 0)} %`);
    }
    h += box('Drážka', `${fmt(o.g, 2)} × ${fmt(o.H, 1)} mm`, `pásek ${fmt(p.pasek.sirka)} × ${fmt(p.pasek.vyska)} + vůle ${fmt(p.kanal.vule, 2)}`);
    h += box('Nejmenší poloměr', Number.isFinite(minR) ? `R ${fmt(minR, 1)} mm` : 'rovně', `min. pásku R ${fmt(p.pasek.rmin)} mm`, minR < p.pasek.rmin * 0.97 ? 'mez-t' : 'ok-t');
    h += box('Objem', `${fmt(V / 1000, 1)} cm³`, `${nd} ${nd === 1 ? 'díl' : nd < 5 ? 'díly' : 'dílů'} na tisk`);
    h += box('Hmotnost', `${fmt(odh.g, odh.g < 10 ? 1 : 0)} g`, `${mat.nazev}, plný díl (při 30 % výplni ≈ ${fmt(odh.g * 0.6, 0)} g)`);
    h += box('Filament', `${fmt(odh.metru, 1)} m`, 'průměr 1,75 mm, plný díl');
    h += box('Doba tisku', `≈ ${odh.minut < 60 ? odh.minut + ' min' : fmt(odh.minut / 60, 1) + ' h'}`, 'hrubý odhad, vrstva 0,2 mm');
    el.innerHTML = h;
    karta.innerHTML = `<div class="titul">${esc(NEON.NAZVY.druh[p.druh])}</div><b>${fmt(ob[3] - ob[0], 0)} × ${fmt(ob[4] - ob[1], 0)}</b> mm · <b>${fmt(odh.g, 0)}</b> g ${mat.nazev}<br>`
      + (e ? `pásek <b>${fmt(e.L, 2)}</b> m · <b>${fmt(e.P, 1)}</b> W · zdroj ≥ ${fmt(e.zdroj, 0)} W<br>` : '')
      + `${model.dily.length} ${model.dily.length === 1 ? 'díl' : model.dily.length < 5 ? 'díly' : 'dílů'}${model.deleni && model.deleni.nx * model.deleni.ny > 1 ? ` (dělení ${model.deleni.nx} × ${model.deleni.ny})` : ''}`;
    $('sTisk').textContent = `${nd} ${nd === 1 ? 'díl' : nd < 5 ? 'díly' : 'dílů'}`;
    $('vSit').innerHTML = model.dily.map(d => {
      const ok = NEON.kontrolaHran(d.idx);
      return box('Síť – ' + d.nazev, ok ? '✔ těsná' : '✖ netěsná', `${d.idx.length / 3} trojúhelníků, ${d.teles} ${d.teles === 1 ? 'těleso' : 'tělesa'}, ${model.cas} ms`, ok && d.teles === 1 ? 'ok-t' : 'chyba-t');
    }).join('');
  }
  function napajeni() {
    const el = $('vNapajeni'), tab = $('tabSegmenty');
    if (p.druh === 'kalibrace' || !tr.segmenty.length) { el.innerHTML = box('Pásek', p.druh === 'kalibrace' ? 'vzorek – bez napájení' : 'bez trasy', ''); tab.innerHTML = ''; $('sNapajeni').textContent = ''; return; }
    const e = NEON.napajeni(p, tr.segmenty), U = e.U;
    const pr = (x, tr2) => `${fmt(x, 2)} V (${fmt(x / U * 100, 1)} %)`;
    let h = box('Svítící délka', `${fmt(e.L, 2)} m`, `${e.kusu} kusů, příkon ${fmt(p.pasek.wm, 1)} W/m`);
    h += box('Příkon a proud', `${fmt(e.P, 1)} W`, `${fmt(e.I, 2)} A při ${fmt(U, 0)} V`);
    h += box('Doporučený zdroj', `${fmt(U, 0)} V / ≥ ${fmt(e.zdroj, 0)} W`, `potřeba ${fmt(e.Preq, 1)} W s rezervou ${fmt(p.napajeni.rezerva, 0)} %`);
    const dU = e.dUjeden / U * 100;
    h += box('Úbytek na pásku', pr(e.dUjeden), `${e.retez ? 'řetěz' : 'nejdelší kus'} ${fmt(e.Lu, 2)} m z jednoho konce; z obou konců ${pr(e.dUoba)}`, dU > 10 ? 'chyba-t' : dU > 5 ? 'mez-t' : 'ok-t');
    h += box('Úbytek na přívodu', pr(e.dUkabel), `${fmt(p.napajeni.kabelDelka, 1)} m × ${fmt(p.napajeni.kabelPrurez, 2)} mm²; pro 3 % stačí ${fmt(e.kabelPrurezMin, 2)} mm²`, e.dUkabel / U > 0.05 ? 'mez-t' : 'ok-t');
    h += box('Odpor pásku', `${fmt(e.r * 1000, 0)} mΩ/m`, `smyčka, odvozeno z max. ${fmt(e.Lmax, 1)} m z jednoho konce (orientačně)`);
    el.innerHTML = h;
    $('sNapajeni').textContent = `${fmt(e.L, 2)} m · ${fmt(e.P, 0)} W`;
    tab.innerHTML = '<thead><tr><th>#</th><th>Tah</th><th class="c">Trasa</th><th class="c">Drážka</th><th class="c">Střih</th><th class="c">Svítí</th><th class="c">Tma</th><th class="c">W</th></tr></thead><tbody>'
      + e.radky.map((r, i) => `<tr><td><span class="seg" style="background:${BARVY_SEG[i % BARVY_SEG.length]}"></span>${r.cislo}</td><td>${esc(r.popis || '–')}${r.uzavrena ? ' ◯' : ''}</td><td class="c">${fmt(r.delka, 0)}</td><td class="c">${fmt(r.drazka, 0)}</td>`
        + `<td class="c${r.n ? '' : ' chyba-t'}">${r.n} × ${fmt(p.pasek.krok)}</td><td class="c">${fmt(r.svit, 0)}</td><td class="c">${fmt(r.tma, 0)}</td><td class="c">${fmt(r.W, 2)}</td></tr>`).join('')
      + `</tbody><tfoot><tr><td></td><td>celkem</td><td class="c">${fmt(e.radky.reduce((a, r) => a + r.delka, 0), 0)}</td><td class="c"></td><td class="c">${e.radky.reduce((a, r) => a + r.n, 0)}</td><td class="c">${fmt(e.L * 1000, 0)}</td><td class="c"></td><td class="c">${fmt(e.P, 1)}</td></tr></tfoot>`;
  }
  function kusovnik() {
    const r = NEON.kusovnik(p, tr, model);
    const sk = { tisk: '🖨 Tisk', el: '⚡ Elektro', mont: '🔩 Montáž' };
    $('tabKusovnik').innerHTML = '<thead><tr><th>Položka</th><th class="c">ks</th><th>Poznámka</th></tr></thead><tbody>'
      + r.map(x => `<tr><td>${sk[x.druh] ? `<span class="pozn">${sk[x.druh]}</span> ` : ''}${esc(x.polozka)}</td><td class="c">${x.ks}</td><td>${esc(x.pozn)}</td></tr>`).join('') + '</tbody>';
  }

  /* ---------- nabídky, export ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_neon_napisy_gui', pohled: j => nahled.pohled(j) });
  for (const [id, nazev] of Object.entries(NEON.NAZVY.druh)) {
    const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
    b.textContent = { deska: '🪧 ', kanaly: '✒️ ', sloupky: '📌 ', kalibrace: '🧪 ' }[id] + nazev;
    b.addEventListener('click', () => { stavZobr.novyPohled = true; app.zmen(q => { q.druh = id; }); app.naplnFormular(); });
    $('seznamDruhu').appendChild(b);
  }
  for (const v of NEON.PREDVOLBY) {
    const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
    b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
    b.addEventListener('click', () => { stavZobr.novyPohled = true; const q = NEON.predvolba(v.id); q.kanal.vule = app.p.kanal.vule; q.tisk.podlozkaX = app.p.tisk.podlozkaX; q.tisk.podlozkaY = app.p.tisk.podlozkaY; app.nahrad(q); });
    $('seznamPredvoleb').appendChild(b);
  }
  function lzeExport() {
    if (!model) { Dialog.chyba(chybaStavby || tr && tr.chyba || 'Model se ještě počítá.'); return false; }
    return true;
  }
  const kusy = () => tiskDily || NEON.tiskoveRozlozeni(app.p, model);
  function exportVse(co) {
    if (!lzeExport()) return;
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'neon_napisy - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Nápis'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2) return;
    for (const d of model.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">jen tento díl</span>`;
      b.addEventListener('click', () => {
        const jeden = G3D.tiskoveRozlozeni([Object.assign({}, d, { kusu: 1 })], 1);
        app.stahni(KRAB.stlBinarni(jeden, 'neon_napisy - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl');
      });
      el.appendChild(b);
    }
  }
  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && stavZobr.tisk); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tPasek', h => nahled.prepni('pasek', h), true);
  app.prepinac('tSvit', h => nahled.prepni('svit', h), true);
  app.prepinac('tZnacky', h => { nahled.prepni('znacky', h); if (model && tr) $('legZnacky').hidden = stavZobr.tisk || !h || !(tr.rozbor.kriticke.length || tr.rozbor.blizko.length); }, true);
  app.prepinac('tTisk', h => {
    stavZobr.tisk = h;
    $('legPrevisy').hidden = !(h && nahled.stav.previsy);
    if (model) zobraz(true);
  });

  /* ---------- výkres ---------- */
  const meta = () => ({ datum: new Date().toLocaleDateString('cs-CZ') });
  function svgVykresu() {
    if (!lzeExport()) return null;
    return NEON_VYKRES.svg(app.p, tr, model, meta());
  }
  $('btnVykres').addEventListener('click', () => { const s = svgVykresu(); if (!s) return; $('vykresObsah').innerHTML = s; $('vykresDlg').showModal(); });
  const stahniSvg = () => { const s = svgVykresu(); if (s) app.stahni(s, app.jmeno('_sablona_1-1.svg'), 'image/svg+xml'); };
  $('btnVykresSvg').addEventListener('click', stahniSvg);
  $('btnVykresSvg2').addEventListener('click', stahniSvg);
  let pismoPdf = null;
  function nactiPismoPdf() {
    if (pismoPdf) return pismoPdf;
    pismoPdf = new Promise(ok => {
      const s = document.createElement('script'); s.src = 'stitky_panely/fonty/LiberationSans-Regular.ttf.js';
      s.onload = () => ok((window.FONTY_JS || {})['LiberationSans-Regular.ttf'] || null);
      s.onerror = () => { pismoPdf = null; ok(null); };
      document.head.appendChild(s);
    });
    return pismoPdf;
  }
  async function stahniPdf() {
    if (!lzeExport()) return;
    try {
      if (!window.jspdf) await G3D.nactiSkript('lib/jspdf.umd.min.js');
      const pismo = await nactiPismoPdf();
      const doc = NEON_VYKRES.pdf(window.jspdf.jsPDF, app.p, tr, model, { pismo, meta: meta() });
      app.stahni(doc.output('blob'), app.jmeno('_sablona_A4.pdf'), 'application/pdf');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  $('btnVykresPdf').addEventListener('click', stahniPdf);
  $('btnVykresPdf2').addEventListener('click', stahniPdf);
  $('btnZavritVyk').addEventListener('click', () => $('vykresDlg').close());

  /* ---------- start ---------- */
  obnovFonty();
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaStavby = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; vypocet(); },
    },
  });
  window.NEON_UI = { get p() { return app.p; }, get model() { return model; }, get trasy() { return tr; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app };
})();
