/* ============================================================
   papir2d/stranka.js – papírová / kreslicí stránka ze schématu, nad gen3d/aplikace.js (zpět, projekty, sdílení, kontroly, Moje).

   const S = PAPIR_STRANKA({
     typ, nazev, ikona, klic: 'webapp_x', soubor: 'x',
     vychozi: {…}, vycty: {cesta: […]}, meze: {cesta: [od, do, cele?]},
     dlazdice: {p: 'druh', nazev, moznosti: [[hodnota, ikona, popis, title?]], tri?},       // nahoře v levém boxu
     levy / pravy: {nazev, ikona, oddily: [{id, nazev, souhrn: p => '', zavreny?, kdyz?, pole: [pole], html?}]},
       pole = {p: cesta, popis, typ: 'cislo'|'text'|'dlouhy'|'vyber'|'zaskrt'|'barva', jedn, krok, moznosti: [[h, popis]], title, kdyz: p => bool, cele}
     predvolby: [{nazev, popis, z: {…}}],
     sestav: (p, extra) => ({archy: [], hlaseni: [], vysledky: [[popis, hodnota, dalsi]]}),
     pohledy: [{id, nazev, tip, svg: (p, r) => ({w, h, svg}), pripoj: (el, api) => void, kresli: (el, p, r) => void}],  // první = výchozí; „archy“ se přidá samo
     tlacitka: [{id, text, title, f}],   // vpravo dole v náhledu
     napoveda: html, zkratky, nahodny: p => p,
     exporty: [{text, pozn, f}]           // navíc do nabídky Soubor
   });
   S.app (viz G3D.aplikace), S.r = poslední výsledek, S.kresli(), S.ukaz(idPohledu)
   ============================================================ */
/* global G3D, PAPIR, TrubkyGui, Dialog, I18N */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const tr = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  let cisloPole = 0;
  function poleHtml(f) {
    const id = 'p2_' + (++cisloPole), t = f.title ? ` title="${esc(f.title)}"` : '', k = `data-kdyz="${f._k}"`;
    if (f.typ === 'zaskrt') return `<div class="pole cele" ${k}><label class="zaskrt"${t}><input type="checkbox" id="${id}" data-p="${f.p}" data-typ="bool"> <span>${esc(f.popis)}</span></label></div>`;
    let v;
    if (f.typ === 'vyber') v = `<select id="${id}" data-p="${f.p}"${typeof f.moznosti[0][0] === 'number' ? '' : ' data-typ="text"'}${t}>${f.moznosti.map(([h, n]) => `<option value="${esc(h)}">${esc(n)}</option>`).join('')}</select>`;
    else if (f.typ === 'dlouhy') v = `<textarea id="${id}" data-p="${f.p}" data-typ="text"${t}></textarea>`;
    else if (f.typ === 'text') v = `<input type="text" id="${id}" data-p="${f.p}" data-typ="text" maxlength="${f.max || 200}"${t}>`;
    else if (f.typ === 'barva') v = `<input type="color" id="${id}" data-p="${f.p}" data-typ="text"${t}>`;
    else v = `<input type="text" inputmode="decimal" class="mm" id="${id}" data-p="${f.p}" data-krok="${f.krok || 1}"${t}>${f.jedn === '' ? '' : `<span class="jedn">${f.jedn || 'mm'}</span>`}`;
    return `<div class="pole${f.cele || f.typ === 'dlouhy' ? ' cele' : ''}" ${k}><label for="${id}">${esc(f.popis)}</label>${v}</div>`;
  }

  window.PAPIR_STRANKA = function (cfg) {
    const kdyz = [], S = { r: null, cfg };
    const podm = f => { kdyz.push(f || null); return kdyz.length - 1; };
    const oddil = o => `<details class="oddil" data-oddil="${o.id}" data-kdyz="${podm(o.kdyz)}"${o.zavreny ? '' : ' open'}><summary><span class="oddil-nazev">${esc(o.nazev)}</span><span class="souhrn" id="souhrn_${o.id}"></span></summary><div class="oddil-telo">${o.pole ? `<div class="mrizka">${o.pole.map(f => poleHtml(Object.assign({ _k: podm(f.kdyz) }, f))).join('')}</div>` : ''}${o.html || ''}</div></details>`;
    const D = cfg.dlazdice, dl = D ? `<div class="typy${D.tri ? ' tri' : ''}" id="dlazdice2d" role="group" aria-label="${esc(D.nazev)}">${D.moznosti.map(([h, ik, n, t]) => `<button type="button" data-hodnota="${esc(h)}" aria-pressed="false"${t ? ` title="${esc(t)}"` : ''}><span aria-hidden="true">${ik}</span><span>${esc(n)}</span></button>`).join('')}</div>` : '';
    const box = (b, kam, id, navic) => `<aside class="box box-${kam}" id="${id}" data-box="${kam}" aria-label="${esc(b.nazev)}"><div class="box-hlava"><span class="box-znak" aria-hidden="true">${b.ikona}</span><h2>${esc(b.nazev)}</h2><span class="box-chyba" aria-hidden="true">!</span></div><div class="box-telo">${navic || ''}${b.oddily.map(oddil).join('')}</div></aside>`;
    const P = (cfg.pohledy || []).concat(cfg.bezArchu ? [] : [{ id: 'archy', nazev: 'Archy k tisku', svg: (p, r) => (r.archy.length ? PAPIR.prehled(r.archy) : { w: 100, h: 60, svg: '' }) }]);
    const jeRez = !cfg.bezRezu;
    document.body.insertAdjacentHTML('afterbegin', `<div class="aplikace">
      <header class="lista" role="menubar" aria-label="Hlavní nabídka"><h1 title="${esc(cfg.nazev)}"><span aria-hidden="true">${cfg.ikona}</span><span class="jmeno"> ${esc(cfg.nazev)}</span></h1><div class="lista-menu">
        <div class="menu"><button class="tl" data-nabidka="nabSoubor" aria-haspopup="true" aria-expanded="false">📁 Soubor<span class="sipka"> ▾</span></button><div class="nabidka" id="nabSoubor" role="menu" hidden>
          <div class="nab-pole"><label for="f_nazev">Název projektu <span class="pozn">i pro jména souborů</span></label><input id="f_nazev" type="text" data-p="nazev" data-typ="text" maxlength="120"></div><hr>
          <button class="pol" id="btnVychozi" role="menuitem">✨ Výchozí hodnoty</button><button class="pol" id="btnUlozit" role="menuitem">💾 Uložit projekt <span class="pozn">JSON</span></button><button class="pol" id="btnNacist" role="menuitem">📂 Načíst projekt…</button>
          <button class="pol" id="btnMoje" role="menuitem">🗂 Moje návrhy…</button><button class="pol" id="btnSdilet" role="menuitem">🔗 Sdílet odkazem <span class="pozn">celé nastavení v adrese</span></button></div></div>
        <div class="menu"><button class="tl" data-nabidka="nabExport" aria-haspopup="true" aria-expanded="false">🖨️ Tisk a export<span class="sipka"> ▾</span></button><div class="nabidka" id="nabExport" role="menu" hidden>
          ${cfg.bezArchu ? '' : `<button class="pol" id="btnTisk" role="menuitem">🖨️ Vytisknout <span class="pozn">Ctrl+P, měřítko 100 %</span></button><button class="pol" id="btnPdf" role="menuitem">⬇ PDF <span class="pozn">Ctrl+S</span></button><button class="pol" id="btnSvg" role="menuitem">⬇ SVG</button><button class="pol" id="btnPng" role="menuitem">🖼 PNG <span class="pozn">první arch, 300 dpi</span></button>
          ${jeRez ? '<hr><div class="nab-nadpis">Pro řezací plotr a laser (vrstvy řez, přehyb, tisk zvlášť)</div><button class="pol" id="btnSvgPlotr" role="menuitem">⬇ SVG pro plotr</button><button class="pol" id="btnDxf" role="menuitem">⬇ DXF <span class="pozn">mm</span></button>' : ''}`}
          <div class="sloupec-nab" id="dalsiExporty"></div></div></div>
        ${cfg.predvolby ? '<div class="menu"><button class="tl" data-nabidka="nabPredvolby" aria-haspopup="true" aria-expanded="false">✨ Předvolby<span class="sipka"> ▾</span></button><div class="nabidka" id="nabPredvolby" role="menu" hidden><div class="sloupec-nab" id="seznamPredvoleb"></div></div></div>' : ''}
        <button class="tl" id="btnZpet" title="Zpět (Ctrl+Z)" aria-label="Zpět" disabled>↶</button><button class="tl" id="btnZnovu" title="Znovu (Ctrl+Y)" aria-label="Znovu" disabled>↷</button>${cfg.nahodny ? '<button class="tl" id="btnNahoda" title="Náhodný návrh (N)">🎲<span class="jmeno"> Náhodně</span></button>' : ''}
        <button class="tl" id="btnNap" title="Nápověda (F1)">❓<span class="jmeno"> Nápověda</span></button></div>
        <div class="lista-stav"><button class="odznak" id="stavOdznak" title="Výsledek kontrol – otevře záložku Kontrola">…</button></div></header>
      <input type="file" id="soubor" accept=".json,application/json" class="skryty">
      <nav class="prepinac-boxu" aria-label="Části nastavení"><button data-ukaz="in" class="je-vstup">${cfg.levy.ikona} ${esc(cfg.levy.kratce || cfg.levy.nazev)}</button><button data-ukaz="obecne" class="aktivni">🧭 Náhled</button><button data-ukaz="out" class="je-vystup">${esc(cfg.pravy.kratce || cfg.pravy.nazev)} ${cfg.pravy.ikona}</button></nav>
      <main class="plocha" data-zobrazeno="obecne">${box(cfg.levy, 'in', 'boxLevy', dl)}
        <section class="stred"><div id="canvas-container" aria-label="Náhled">${P.map(q => `<div class="pohled2d${q.svg ? ' posuvny' : ''}" id="pohled_${q.id}" data-i18n="ne" hidden></div>`).join('')}
          <div class="rezimy" role="group" aria-label="Co náhled ukazuje">${P.length > 1 ? P.map(q => `<button type="button" data-rezim="${q.id}" aria-pressed="false">${esc(q.nazev)}</button>`).join('') : ''}</div><div class="tip2d" id="tip2d"></div>
          <div class="platno-tl" id="platnoTl"><button type="button" class="tl" id="btnCele" title="Celý náhled (0)" aria-label="Celý náhled">⛶</button></div></div>
          <div class="box box-obecne" aria-label="Výsledky a kontrola"><div class="zalozky" role="tablist"><button role="tab" data-zalozka="vysledky" aria-selected="true">📊 Přehled</button><button role="tab" data-zalozka="kontrola" aria-selected="false">✔ Kontrola <span class="souhrn-zal" id="sKontrola"></span></button><button role="tab" data-zalozka="tvary" aria-selected="false">💾 Moje návrhy</button></div>
            <div class="zalozka-telo" data-telo="vysledky" role="tabpanel"><div class="vysledky" id="vVysledky"></div><div id="navic2d"></div></div><div class="zalozka-telo" data-telo="kontrola" role="tabpanel" hidden><ul class="hlaseni" id="hlaseni"></ul></div><div class="zalozka-telo" data-telo="tvary" role="tabpanel" hidden><div id="tvary"></div></div></div></section>
        ${box(cfg.pravy, 'out', 'boxPravy')}</main></div>
      <dialog class="napoveda-dlg" id="dlgNapoveda"><div class="hlava"><h2>Nápověda</h2><button class="tl" id="btnZavritNap" aria-label="Zavřít">✕</button></div><div class="telo">${cfg.napoveda || ''}<p><b>Klávesy:</b> <kbd>Ctrl+Z</kbd>/<kbd>Ctrl+Y</kbd> zpět/znovu, <kbd>0</kbd> celý náhled, <kbd>Ctrl+S</kbd> PDF, <kbd>Ctrl+P</kbd> tisk, <kbd>F1</kbd> nápověda.</p></div></dialog>`);

    /* ---------- pohledy s posunem a zvětšením ---------- */
    let akt = P[0].id; const vid = {};
    const prvek = id => $('pohled_' + id), pohled = id => P.find(q => q.id === id);
    function nastavVb(id) { const v = vid[id], s = prvek(id).firstElementChild; if (s && v) s.setAttribute('viewBox', [v.x, v.y, v.w, v.h].join(' ')); }
    function cely(id) { const v = vid[id]; if (v) { Object.assign(v, { x: 0, y: 0, w: v.W, h: v.H }); nastavVb(id); } }
    function kresliPohled(id) {
      const q = pohled(id), el = prvek(id); if (!S.r) return;
      if (q.svg) {
        let g; try { g = q.svg(app.p, S.r); } catch (e) { g = { w: 100, h: 60, svg: '' }; S.chybaPohledu = e; console.error(e); }
        const v = vid[id], nove = !v || Math.abs(v.W - g.w) > 1e-6 || Math.abs(v.H - g.h) > 1e-6;
        el.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" font-family="Liberation Sans, Arial, sans-serif" preserveAspectRatio="xMidYMid meet">${g.svg}</svg>`;
        if (nove) vid[id] = { x: 0, y: 0, w: g.w, h: g.h, W: g.w, H: g.h };
        nastavVb(id);
      } else if (q.kresli) q.kresli(el, app.p, S.r);
    }
    function ukaz(id) {
      akt = id; for (const q of P) prvek(q.id).hidden = q.id !== id;
      document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === id)));
      $('tip2d').textContent = pohled(id).tip || (pohled(id).svg ? 'kolečko = zvětšit · tažení = posun' : ''); kresliPohled(id);
    }
    /** Bod myši v souřadnicích SVG pohledu. */
    S.bod = (id, e) => { const s = prvek(id).querySelector('svg'), m = s.getScreenCTM(); if (!m) return [0, 0]; const i = m.inverse(); return [e.clientX * i.a + e.clientY * i.c + i.e, e.clientX * i.b + e.clientY * i.d + i.f]; };
    for (const q of P) {
      const el = prvek(q.id); if (q.pripoj) q.pripoj(el, S);
      if (!q.svg) continue;
      const zvetsi = (k, X, Y) => { const v = vid[q.id]; if (!v) return; const w = Math.min(v.W * 3, Math.max(v.W / 40, v.w * k)), f = w / v.w; v.x = X - (X - v.x) * f; v.y = Y - (Y - v.y) * f; v.w = w; v.h *= f; nastavVb(q.id); };
      el.addEventListener('wheel', e => { e.preventDefault(); const [X, Y] = S.bod(q.id, e); zvetsi(Math.exp(e.deltaY * 0.0012), X, Y); }, { passive: false });
      const U = new Map(); let roz = 0;
      el.addEventListener('pointerdown', e => { if (e.defaultPrevented) return; try { el.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ } U.set(e.pointerId, [e.clientX, e.clientY]); roz = 0; });
      el.addEventListener('pointermove', e => {
        const a = U.get(e.pointerId), v = vid[q.id]; if (!a || !v) return;
        if (U.size === 1) { const s = el.querySelector('svg').getScreenCTM(); v.x -= (e.clientX - a[0]) / s.a; v.y -= (e.clientY - a[1]) / s.d; nastavVb(q.id); }
        U.set(e.pointerId, [e.clientX, e.clientY]);
        if (U.size === 2) { const [b, c] = [...U.values()], r = Math.hypot(b[0] - c[0], b[1] - c[1]); if (roz) { const [X, Y] = S.bod(q.id, { clientX: (b[0] + c[0]) / 2, clientY: (b[1] + c[1]) / 2 }); zvetsi(roz / r, X, Y); } roz = r; }
      });
      const pryc = e => { U.delete(e.pointerId); roz = 0; }; el.addEventListener('pointerup', pryc); el.addEventListener('pointercancel', pryc);
    }

    /* ---------- schéma → aplikace ---------- */
    const VYCHOZI = Object.assign({ nazev: '' }, cfg.vychozi), schema = { VYCHOZI, VYCTY: Object.assign({}, cfg.vycty), MEZE: cfg.meze || {} };
    for (const f of [...cfg.levy.oddily, ...cfg.pravy.oddily].flatMap(o => o.pole || [])) if (f.typ === 'vyber' && !schema.VYCTY[f.p]) schema.VYCTY[f.p] = f.moznosti.map(m => m[0]);
    if (D && !schema.VYCTY[D.p]) schema.VYCTY[D.p] = D.moznosti.map(m => m[0]);
    const app = G3D.aplikace({
      typ: cfg.typ, nazev: cfg.nazev, klic: cfg.klic, soubor: cfg.soubor, zive: true,
      normalizuj: q => { const r = G3D.normalizuj(q, schema); if (cfg.uprav) cfg.uprav(r.p); return r; }, vychozi: () => VYCHOZI, popis: cfg.popis,
      viditelnost: () => viditelnost(), prepocitej: () => prepocitej(), zpozdeni: cfg.zpozdeni || 60,
      png: () => png(), pohled: null, exportStl: () => (cfg.bezArchu ? cfg.ulozHlavni && cfg.ulozHlavni() : ulozPdf()), zkratky: Object.assign({ n: 'btnNahoda' }, cfg.zkratky), nahodny: cfg.nahodny, zmenaTematu: () => kresliPohled(akt),
    });
    S.app = app;
    function viditelnost() {
      const p = app.p;
      document.querySelectorAll('[data-kdyz]').forEach(e => { const f = kdyz[Number(e.dataset.kdyz)]; if (f) e.hidden = !f(p); });
      if (D) document.querySelectorAll('#dlazdice2d button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.hodnota === String(G3D.vezmi(p, D.p)))));
      for (const o of [...cfg.levy.oddily, ...cfg.pravy.oddily]) if (o.souhrn) TrubkyGui.souhrn('souhrn_' + o.id, tr(o.souhrn(p)), true);
    }
    function prepocitej() {
      let chyba = '';
      try { S.r = Object.assign({ archy: [], hlaseni: [], vysledky: [] }, cfg.sestav(app.p, S)); } catch (e) { console.error(e); chyba = 'Návrh nejde sestavit: ' + (e && e.message || e); S.r = { archy: [], hlaseni: [], vysledky: [], chyba }; }
      app.hlaseni(S.r.hlaseni, { chybaStavby: chyba, boxy: ['boxLevy', 'boxPravy'] });
      $('vVysledky').innerHTML = S.r.vysledky.map(v => app.dlazdice(...v)).join('') || app.dlazdice('Archů', String(S.r.archy.length));
      kresliPohled(akt); if (cfg.poPrepoctu) cfg.poPrepoctu(app.p, S.r);
    }
    S.kresli = () => kresliPohled(akt); S.ukaz = ukaz; S.prepocitej = prepocitej;
    if (D) document.querySelectorAll('#dlazdice2d button').forEach(b => b.addEventListener('click', () => { const m = D.moznosti.find(x => String(x[0]) === b.dataset.hodnota); app.zmen(q => { G3D.poloz(q, D.p, m[0]); if (D.po) D.po(q, m[0]); }); app.naplnFormular(); }));
    const klicePredvoleb = [...new Set((cfg.predvolby || []).flatMap(v => Object.keys(v.z)))];   // co některá předvolba mění, vrátí ostatní na výchozí
    for (const v of cfg.predvolby || []) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem'); b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis || '')}</span>`;
      b.addEventListener('click', () => { app.zmen(q => { for (const c of klicePredvoleb) G3D.poloz(q, c, G3D.kopie(c in v.z ? v.z[c] : G3D.vezmi(VYCHOZI, c))); }); app.naplnFormular(); }); $('seznamPredvoleb').appendChild(b);
    }
    for (const t of cfg.tlacitka || []) { const b = document.createElement('button'); b.type = 'button'; b.className = 'tl' + (t.hlavni ? ' hlavni' : ''); b.id = t.id; b.textContent = t.text; if (t.title) b.title = t.title; b.addEventListener('click', () => t.f(b)); $('platnoTl').prepend(b); }
    for (const t of cfg.exporty || []) { const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem'); if (t.id) b.id = t.id; b.innerHTML = `${esc(t.text)}${t.pozn ? ` <span class="pozn">${esc(t.pozn)}</span>` : ''}`; b.addEventListener('click', () => t.f()); $('dalsiExporty').appendChild(b); }

    /* ---------- výstup ---------- */
    let pismoSlib = null;
    S.pismo = () => pismoSlib || (pismoSlib = (async () => { try { if (!(window.FONTY_JS && window.FONTY_JS['LiberationSans-Regular.ttf'])) await G3D.nactiSkript('stitky_panely/fonty/LiberationSans-Regular.ttf.js'); return window.FONTY_JS['LiberationSans-Regular.ttf'] || null; } catch (e) { pismoSlib = null; return null; } })());
    const lze = () => { if (S.r && S.r.archy.length) return true; Dialog.chyba((S.r && S.r.chyba) || 'Není co uložit – návrh nemá žádný arch.'); return false; };
    async function ulozPdf() {
      if (!lze()) return;
      try { if (!window.jspdf) await G3D.nactiSkript('lib/jspdf.umd.min.js'); app.stahni(PAPIR.pdf(window.jspdf.jsPDF, S.r.archy, { pismo: await S.pismo() }).output('blob'), app.jmeno('.pdf'), 'application/pdf'); } catch (e) { console.error(e); Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
    }
    function svgSoubory(o, pripona) { if (lze()) S.r.archy.forEach((a, i) => app.stahni(PAPIR.svg(a, o), app.jmeno((S.r.archy.length > 1 ? '_' + (i + 1) : '') + pripona), 'image/svg+xml')); }
    async function png() {
      const a = S.r && S.r.archy[0]; if (!a) return null;
      const k = Math.min(300 / 25.4, 7000 / Math.max(a.w, a.h)), i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(PAPIR.svg(a, { papir: '#ffffff' })); await i.decode();
      const c = document.createElement('canvas'); c.width = Math.round(a.w * k); c.height = Math.round(a.h * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/png');
    }
    const klik = (id, f) => { const e = $(id); if (e) e.addEventListener('click', f); };
    const tiskni = () => { if (lze()) PAPIR.tiskni(S.r.archy, app.p.nazev || cfg.nazev); };
    klik('btnTisk', tiskni); klik('btnPdf', ulozPdf); klik('btnSvg', () => svgSoubory({ papir: '#ffffff' }, '.svg')); klik('btnSvgPlotr', () => svgSoubory({ vzhled: 'plotr', vrstvy: ['tisk', 'udoli', 'hora', 'rez'] }, '_plotr.svg'));
    klik('btnDxf', () => { if (lze()) app.stahni(PAPIR.dxf(S.r.archy), app.jmeno('.dxf'), 'application/dxf'); });
    klik('btnMoje', () => TrubkyGui.otevriZalozku('tvary')); klik('btnCele', () => { if (pohled(akt).cely) pohled(akt).cely(); else cely(akt); });
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p' && !cfg.bezArchu) { e.preventDefault(); tiskni(); return; }
      if (e.key === '0' && !e.ctrlKey && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) cely(akt);
    });
    document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.addEventListener('click', () => ukaz(b.dataset.rezim)));
    TrubkyGui.pripoj({ klic: cfg.klic + '_gui' });
    ukaz(akt);
    S.start = () => app.start();
    window.PAPIR_S = S;
    if (!cfg.rucniStart) S.start();
    return S;
  };
})();
