/* Křivítka: ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro křivítka zvláštní: druh, viditelnost polí, souhrny, výsledky, matematika s grafy křivosti, tisk, kusovník, výkres, laser, export).
   Režimy náhledu: sestava (díly v poloze kreslení + křivka na papíře), díly (vedle sebe), tisk (na podložce v tiskovém natočení). */
/* global KRIV, KRIV_KRIVKY, KRIV_VYKRES, KRIV_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = KRIV.fmt, N = KRIV.NAZVY, KR = KRIV_KRIVKY, VY = KRIV_VYKRES;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, P = null, wasm = null, model = null, chybaStavby = '', chybaJadra = '', klicModelu = '';
  const stavZobr = { rezim: 'sestava', krivka: true };
  const nahled = KRIV_NAHLED.vytvorNahled($('platno'));

  const app = G3D.aplikace({
    typ: 'krivitka', nazev: 'Křivítka', klic: 'webapp_krivitka', soubor: 'krivitko',
    normalizuj: KRIV.normalizuj, vychozi: () => KRIV.predvolba('parabola'),
    ulozProjekt: KRIV.ulozProjekt, nactiProjekt: KRIV.nactiProjekt, popis: KRIV.popis,
    vezmi: KRIV.vezmi, poloz: KRIV.poloz,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(),
    pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Křivítko'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', k: 'tKrivka' },
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  function moznosti(sel, obj) {
    const h = sel.value;
    sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
    if (h && obj[h] !== undefined) sel.value = h;
  }
  moznosti($('f_kt'), KR.TYPY);
  moznosti($('f_ks'), { vlevo: 'vlevo od křivky (ve směru růstu)', vpravo: 'vpravo od křivky (ve směru růstu)' });
  moznosti($('f_ft'), N.french);
  moznosti($('f_rs'), N.spoj);
  moznosti($('f_hh'), Object.fromEntries(Object.entries(KRIV.HROTY).map(([k, h]) => [k, h.prumer && k !== 'vlastni' ? `${h.nazev} – Ø ${fmt(h.prumer, 2)}` : h.nazev])));
  moznosti($('f_hpr'), N.profil);
  moznosti($('f_zt'), N.znacky);
  moznosti($('f_zp'), { vrchol: 'nula ve vrcholu', zacatek: 'nula na začátku' });
  moznosti($('f_material'), Object.fromEntries(Object.entries(KRIV.MATERIALY).map(([k, m]) => [k, m.nazev])));

  // druh = dlaždice: tvar z první předvolby druhu, hrot, profil, značky a tisk zůstávají
  const PRVNI = { krivka: 'parabola', french: 'french', elipsy: 'izometrie', kruznice: 'kruznice', kalibrace: 'kalibrace' };
  function prepniNa(id) {
    const q = KRIV.predvolba(id), pv = KRIV.PREDVOLBY.find(x => x.id === id);
    for (const k of KRIV.PRENOS) if (!(pv && pv.p[k])) q[k] = KRIV.kopie(app.p[k]);
    if (pv && pv.p.tisk) Object.assign(q.tisk, KRIV.kopie(app.p.tisk), pv.p.tisk);
    app.nahrad(KRIV.normalizuj(q).p);
  }
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.dlazdice !== app.p.druh) prepniNa(PRVNI[b.dataset.dlazdice]);
  }));

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    const zn = p.znacky.typ !== 'zadne';
    document.querySelectorAll('[data-druh],[data-kt],[data-vlastni],[data-zkoseni],[data-stupinek],[data-znacky],[data-razene],[data-otvor],[data-prolis]').forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.druh && !seznam(d.druh).includes(p.druh)) vid = false;
      if (d.kt && d.kt !== p.krivka.typ) vid = false;
      if (d.vlastni && p.hrana.hrot !== 'vlastni') vid = false;
      if (d.zkoseni && !KRIV.maZkoseni(p)) vid = false;
      if (d.stupinek && !KRIV.maStupinek(p)) vid = false;
      if (d.znacky && !zn) vid = false;
      if (d.razene && p.znacky.typ !== 'razene') vid = false;
      if (d.otvor && !p.zaves.otvor) vid = false;
      if (d.prolis && !p.uchyt.prolis) vid = false;
      if (el.dataset.oddil === 'deleni' && p.druh === 'kalibrace' && !p.kalibrace.spoj) vid = false;
      el.hidden = !vid;
    });
    P = KRIV.plan(p);
    const r = KRIV.polomerHrotu(p), h = KRIV.HROTY[p.hrana.hrot];
    $('napHrot').innerHTML = p.hrana.hrot === 'zadny' ? 'Hrana = přesná křivka (např. pro řezání nožem); čára tužky povede o poloměr hrotu vedle.'
      : `<span>Hrana se odsadí o r = ${fmt(r, 2)} mm – střed hrotu pojede po křivce.</span> `
        + (p.hrana.hrot === 'vlastni' ? '<span>Vlastní průměr – nejlépe změřený na kalibračním vzorku.</span>' : `<span>${esc(h.nazev)}: Ø ${fmt(h.prumer, 2)} mm – typické, ověřit měřením (${KRIV.AKTUALIZACE}).</span>`);
    const T = p.deska.tloustka;
    $('napProfil').textContent = p.hrana.profil === 'rovna' ? 'Svislá hrana přes celou tloušťku.'
      : `${KRIV.maZkoseni(p) ? `Zkosení ${fmt(Math.atan(p.hrana.vyska / p.hrana.zkoseni) * 180 / Math.PI, 0)}° od vodorovné, svislá část ${fmt(T - p.hrana.vyska - (KRIV.maStupinek(p) ? p.hrana.stupinek : 0), 1)} mm. ` : ''}`
        + `${KRIV.maStupinek(p) ? `Stupínek zvedá hranu ${fmt(p.hrana.stupinek, 1)} mm nad papír (45°, bez podpor).` : ''}`;
    if (P.druh === 'krivka' && !P.chyba) {
      $('napKrivka').innerHTML = `<span>Délka hrany ${fmt(P.A.L, 1)} mm, nejmenší poloměr křivosti ${Number.isFinite(P.A.rhoMin) ? fmt(P.A.rhoMin, 1) + ' mm' : '∞ (přímka)'}.</span> <span>${esc(KR.rovnice(p)[0] || '')}</span>`;
    } else $('napKrivka').textContent = P.chyba || '';
    if (p.druh === 'elipsy' && P.otvory) $('napElipsy').textContent = `Malá osa = velká × sin ${fmt(p.elipsy.uhel, 2)}° = ${fmt(Math.sin(p.elipsy.uhel * Math.PI / 180), 4)} × velká (${P.otvory.map(q => fmt(2 * q.b, 1)).join(', ')} mm).`;
    $('napDeleni').textContent = P.druh === 'krivka' && P.dily.length ? (P.dily.length > 1 ? `${P.dily.length} díly – řez kolmo na křivku, zámek uprostřed desky.` : 'Vejde se v celku – nedělí se.') : '';
  }

  /* ---------- přepočet ---------- */
  const klicGeometrie = q => JSON.stringify([q.druh, q.krivka, q[q.krivka.typ], q.deska, q.hrana, q.znacky, q.zaves, q.uchyt, q.deleni, q.french, q.elipsy, q.kruznice, q.sablona, q.kalibrace, q.laser, q.tisk.podlozkaX, q.tisk.podlozkaY]);
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = KRIV.kontroly(p);
    P = KRIV.plan(p);
    chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    const kl = klicGeometrie(p);
    if (kl !== klicModelu) model = null;
    if (wasm && !chyby) {
      try {
        if (!model) { model = KRIV.postav(wasm, p); klicModelu = kl; }
        H = H.concat(KRIV.kontrolyModelu(p, model));
      } catch (e) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (wasm) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit – opravte chybu v záložce Kontrola.'; }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxTvar', 'boxHrana'] });
    souhrny();
    vypisVysledky();
    vypisMatematiku();
    vypisTisk();
    vypisKusovnik();
    exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }
  function souhrny() {
    const r = KRIV.polomerHrotu(p);
    TrubkyGui.souhrn('sKrivka', KR.TYPY[p.krivka.typ], true);
    TrubkyGui.souhrn('sFrench', `${N.french[p.french.tvar]} · ${fmt(p.french.delka, 0)} mm`, true);
    TrubkyGui.souhrn('sElipsy', `${fmt(p.elipsy.uhel, 2)}°`, true);
    TrubkyGui.souhrn('sKruznice', `${P && P.otvory ? P.otvory.length : 0} ks`, true);
    TrubkyGui.souhrn('sSablona', `mezera ${fmt(p.sablona.mezera)}`, true);
    TrubkyGui.souhrn('sKalibrace', `${fmt(p.kalibrace.delka, 0)} × ${fmt(p.kalibrace.sirka, 0)}${p.kalibrace.spoj ? ' · spoj' : ''}`, true);
    TrubkyGui.souhrn('sDeska', p.druh === 'krivka' ? `${fmt(p.deska.sirka, 0)} × ${fmt(p.deska.tloustka, 1)} mm` : `${fmt(p.deska.tloustka, 1)} mm`, true);
    TrubkyGui.souhrn('sDeleni', P && P.dily && P.druh === 'krivka' ? `${P.dily.length} ${P.dily.length === 1 ? 'díl' : P.dily.length < 5 ? 'díly' : 'dílů'}` : N.spoj[p.deleni.spoj], P && P.dily && P.dily.length > 1);
    TrubkyGui.souhrn('sHrot', `r ${fmt(r, 2)} mm`, true);
    TrubkyGui.souhrn('sProfil', N.profil[p.hrana.profil].replace(/ \(.*\)/, ''), p.hrana.profil !== 'rovna');
    TrubkyGui.souhrn('sZnacky', N.znacky[p.znacky.typ], p.znacky.typ !== 'zadne');
    TrubkyGui.souhrn('sUchyt', [p.zaves.otvor ? `otvor Ø ${fmt(p.zaves.prumer, 0)}` : '', p.druh === 'krivka' && p.uchyt.prolis ? 'prolis' : ''].filter(Boolean).join(' + ') || 'bez', p.zaves.otvor || p.uchyt.prolis);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  function obalDilu(dily) {
    return dily.reduce((a, d) => { const x = G3D.obal(d.poz); return [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[3]), Math.max(a[3], x[4])]; }, [Infinity, Infinity, -Infinity, -Infinity]);
  }
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d');
    if (!model) { el.innerHTML = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', esc(chybaStavby)); karta.innerHTML = ''; $('vSit').innerHTML = ''; $('tabDily').innerHTML = ''; return; }
    const mat = KRIV.MATERIALY[p.tisk.material], dily = model.dily, r = KRIV.polomerHrotu(p);
    const V = dily.reduce((s, d) => s + d.objem, 0) * p.tisk.kusu;
    const od = G3D.odhadTisku(V, mat.hustota, { dilu: dily.length * p.tisk.kusu });
    const B = obalDilu(dily);
    let h = box('Dílů', `${dily.length * p.tisk.kusu}`, N.druh[p.druh]);
    h += box('Rozměr sestavy', `${fmt(B[2] - B[0], 0)} × ${fmt(B[3] - B[1], 0)}`, `mm · tloušťka ${fmt(p.deska.tloustka, 1)}`);
    if (P.druh === 'krivka') {
      h += box('Délka hrany', `${fmt(P.A.L, 1)} mm`, 'délka oblouku kreslené křivky');
      h += box('Min. poloměr křivosti', Number.isFinite(P.A.rhoMin) ? `${fmt(P.A.rhoMin, 1)} mm` : '∞', P.zaoblene.length ? 'ostřejší než hrot!' : `hrot r ${fmt(r, 2)} mm projede`, P.zaoblene.length ? 'mez-t' : 'ok-t');
    } else h += box('Kompenzace hrotu', `r ${fmt(r, 2)} mm`, KRIV.maZkoseni(p) ? 'se zkosením' : N.profil[p.hrana.profil]);
    h += box('Objem', `${fmt(V / 1000, 1)} cm³`, 'plné díly');
    h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, mat.nazev);
    h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
    h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad');
    el.innerHTML = h;
    $('tabDily').innerHTML = '<thead><tr><th>Díl</th><th class="c">Rozměr (mm)</th><th class="c">Na podložce</th><th class="c">Natočení</th><th class="c">Objem</th></tr></thead><tbody>'
      + dily.map(d => {
        const b = G3D.obal(d.poz), nat = d.spec.nat;
        return `<tr><td>${esc(d.nazev)}</td><td class="c">${fmt(b[3] - b[0], 0)} × ${fmt(b[4] - b[1], 0)}</td><td class="c ${nat.pomer <= 1 ? 'ok-t' : 'chyba-t'}">${fmt(nat.sx, 0)} × ${fmt(nat.sy, 0)}${nat.pomer <= 1 ? ' ✔' : ' ✖'}</td><td class="c">${fmt(d.uhelTisku * 180 / Math.PI, 0)}°</td><td class="c">${fmt(d.objem / 1000, 1)} cm³</td></tr>`;
      }).join('') + '</tbody>';
    const tit = { sestava: 'Sestava', dily: 'Díly', tisk: 'Díly k tisku' }[stavZobr.rezim];
    karta.innerHTML = `<div class="titul">${tit}</div><b>${dily.length}</b> ${dily.length === 1 ? 'díl' : dily.length < 5 ? 'díly' : 'dílů'} · r <b>${fmt(r, 2)}</b> mm`
      + (P.druh === 'krivka' ? `<br><i style="background:#1d4ed8"></i>${esc(KR.TYPY[p.krivka.typ])}<br>hrana <b>${fmt(P.A.L, 0)}</b> mm` : '');
    const kont = dily.map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx) }));
    $('vSit').innerHTML = kont.map(({ d, k: c }) => box('Síť', c.uzavrena && d.teles === 1 ? '✔ těsná' : '✖ netěsná', `<span>${esc(d.nazev)}</span> · <span>${c.trojuhelniku} trojúhelníků</span>`, c.uzavrena && d.teles === 1 ? 'ok-t' : 'chyba-t')).join('')
      + box('Stavba', `${model.cas} ms`, 'manifold-3d');
  }
  function vypisTisk() {
    const mat = KRIV.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, p.tisk.material === 'PLA' ? 'tuhé, rozměrově stálé' : p.tisk.material === 'PETG' ? 'houževnaté, méně křehké' : 'nutná komora');
    h += box('Poloha', 'naplocho', 'spodní plochou na podložce, bez podpor');
    if (model) {
      const k = kusy(), b = obalDilu(k), sx = b[2] - b[0], sy = b[3] - b[1], vejde = sx <= p.tisk.podlozkaX && sy <= p.tisk.podlozkaY;
      h += box('Na podložce', `${fmt(sx, 0)} × ${fmt(sy, 0)} mm`, vejde ? 'vejde se najednou' : `větší než ${fmt(p.tisk.podlozkaX, 0)} × ${fmt(p.tisk.podlozkaY, 0)} – tiskněte po dílech`, vejde ? 'ok-t' : 'mez-t');
    }
    const n = p.deska.tloustka / p.tisk.vrstva;
    h += box('Vrstvy', `${Math.round(n)}`, `deska ${fmt(p.deska.tloustka, 1)} mm po ${fmt(p.tisk.vrstva, 2)} mm`, Math.abs(n - Math.round(n)) > 0.05 ? 'mez-t' : '');
    if (P && P.druh === 'krivka' && P.dily.length > 1) h += box('Spoj', N.spoj[p.deleni.spoj], `vůle ${fmt(p.deleni.vule, 2)} mm na stranu`);
    $('vTisk').innerHTML = h;
  }

  /* ---------- matematika: rovnice, křivost, grafy ---------- */
  const grafy = new Map();
  function graf(id, nazev, body, vol) {
    grafy.set(id, { body, vol });
    return `<h3 class="graf-titul">${esc(nazev)}</h3><div class="graf-obal" data-graf="${id}">${VY.svgGraf(body, Object.assign({ nazev }, vol))}<div class="graf-tip" hidden></div></div>`;
  }
  function pripojGrafy() {
    document.querySelectorAll('[data-graf]').forEach(obal => {
      const g = grafy.get(obal.dataset.graf), svg = obal.querySelector('svg'), tip = obal.querySelector('.graf-tip');
      if (!g || !svg) return;
      const x0 = Number(svg.dataset.x0), x1 = Number(svg.dataset.x1), ml = Number(svg.dataset.ml), mr = Number(svg.dataset.mr), W = Number(svg.dataset.w);
      const kriz = svg.querySelector('.kriz'), bod = svg.querySelector('.bod'), rada = svg.querySelector('.rada');
      const ukaz = e => {
        const rb = svg.getBoundingClientRect(), vx = (e.clientX - rb.left) / rb.width * W;
        const x = x0 + (vx - ml) / (W - ml - mr) * (x1 - x0);
        let nej = g.body[0];
        for (const b of g.body) if (Math.abs(b.x - x) < Math.abs(nej.x - x)) nej = b;
        const X = ml + (nej.x - x0) / (x1 - x0 || 1) * (W - ml - mr);
        kriz.setAttribute('x1', X); kriz.setAttribute('x2', X); kriz.setAttribute('visibility', 'visible');
        let Y = null;
        try { const L = rada.getTotalLength(); let lo = 0, hi = L; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (rada.getPointAtLength(m).x < X) lo = m; else hi = m; } Y = rada.getPointAtLength(lo).y; } catch (er) { Y = null; }
        if (Y !== null) { bod.setAttribute('cx', X); bod.setAttribute('cy', Y); bod.setAttribute('visibility', 'visible'); }
        tip.hidden = false;
        tip.textContent = g.vol.tip(nej);
        const px = (X / W) * rb.width;
        tip.style.left = Math.min(rb.width - tip.offsetWidth - 4, Math.max(0, px + 10)) + 'px';
        tip.style.top = '4px';
      };
      const skryj = () => { kriz.setAttribute('visibility', 'hidden'); bod.setAttribute('visibility', 'hidden'); tip.hidden = true; };
      svg.addEventListener('pointermove', ukaz);
      svg.addEventListener('pointerdown', ukaz);
      svg.addEventListener('pointerleave', skryj);
    });
  }
  const rhoText = k => (Math.abs(k) > 1e-7 ? fmt(1 / Math.abs(k), 1) + ' mm' : '∞');
  function grafyKrivosti(A, sg, r, pref, nazev) {
    const data = [];
    const n = A.body.length, k = Math.max(1, Math.floor(n / 600));
    for (let i = 0; i < n; i += k) data.push({ s: A.s[i], k: A.kappa[i] * sg });
    const kb = data.map(d => ({ x: d.s, y: d.k, k: d.k }));
    const rhoMax = Math.min(1000, Math.max(60, 6 * (Number.isFinite(A.rhoMin) ? A.rhoMin : 100)));
    const rb = data.map(d => ({ x: d.s, y: Math.abs(d.k) > 1e-9 ? Math.min(rhoMax, 1 / Math.abs(d.k)) : rhoMax, k: d.k }));
    const kMax = Math.max(...kb.map(b => b.y)), mezK = r > 0 && kMax > 0.3 / r;
    let h = graf(pref + 'k', `Křivost κ(s) ${nazev}`, kb, { osaX: 's – délka oblouku (mm)', des: 3, mez: mezK ? 1 / r : undefined, mezText: mezK ? `κ = 1/r hrotu (${fmt(1 / r, 2)})` : '',
      tip: b => `s = ${fmt(b.x, 1)} mm · κ = ${fmt(b.k, 4)} 1/mm · ρ = ${rhoText(b.k)}` });
    h += graf(pref + 'r', `Poloměr křivosti ρ(s) ${nazev} (oříznuto na ${fmt(rhoMax, 0)} mm)`, rb, { osaX: 's – délka oblouku (mm)', des: 0, y0: 0, mez: r > 0 ? r : undefined, mezText: r > 0 ? `ρ = r hrotu (${fmt(r, 2)} mm)` : '',
      tip: b => `s = ${fmt(b.x, 1)} mm · ρ = ${rhoText(b.k)}${b.k > 0 ? ' (střed na straně desky)' : b.k < 0 ? ' (střed na straně hrotu)' : ''}` });
    return h;
  }
  function vypisMatematiku() {
    grafy.clear();
    const r = KRIV.polomerHrotu(p);
    $('mKalibrace').hidden = p.druh !== 'kalibrace';
    let rov = '', dl = '', gr = '', tab = '';
    if (P.chyba) { $('mRovnice').innerHTML = `<p class="napoveda chyba-t">${esc(P.chyba)}</p>`; $('vMatematika').innerHTML = ''; $('mGrafy').innerHTML = ''; $('tabMatematika').innerHTML = ''; return; }
    if (P.druh === 'krivka') {
      const A = P.A;
      rov = `<div class="rovnice">${KR.rovnice(p).map(esc).join('<br>')}</div>`;
      dl += box('Délka oblouku', `${fmt(A.L, 2)} mm`, `${A.body.length} vzorků po ${fmt(A.L / (A.body.length - 1), 2)} mm`);
      dl += box('Min. poloměr křivosti', Number.isFinite(A.rhoMin) ? `${fmt(A.rhoMin, 2)} mm` : '∞', `v s = ${fmt(A.s[A.iMin], 1)} mm`);
      dl += box('Max. křivost κ', `${fmt(A.kMax, 4)} 1/mm`, 'křivost = 1/ρ');
      dl += box('Inflexní body', String(A.inflexi), 'změna směru zakřivení');
      dl += box('Hrot r ' + fmt(r, 2), P.zaoblene.length ? `${P.zaoblene.length}× zaoblí` : 'projede', P.zaoblene.length ? 'ρ na straně desky < r' : 'ρ na straně desky ≥ r všude', P.zaoblene.length ? 'mez-t' : 'ok-t');
      dl += box('Offset hrany', A.zlomy.length || P.zaoblene.length ? 'oříznutý' : 'bez smyček', 'obálka disků o poloměru r – samoprotnutí odstraněna');
      dl += box('Šířka desky', `${fmt(P.wMin, 1)}–${fmt(p.deska.sirka, 0)} mm`, P.wMin < p.deska.sirka - 0.5 ? 'v oblouku zúžená' : 'stálá');
      if (A.protnuti.length) dl += box('Samoprotnutí', `${A.protnuti.length}×`, 'křivka kříží sama sebe', 'chyba-t');
      gr = grafyKrivosti(A, P.sg, r, 'g', '');
      gr += '<p class="napoveda">Kladná křivost = střed křivosti na straně desky (hrot jede po vypouklé hraně – nesmí být ostřejší než hrot), záporná = na straně hrotu (vydutá hrana, projede vždy). '
        + 'Kompenzace hrotu je obálka disků o poloměru r kolem křivky – kde by prostý offset udělal smyčku, obálka ji sama ořízne.</p>';
      const radky = P.zn.body.map(b => `<tr><td>${esc({ vrchol: 'vrchol', ohnisko: 'ohnisko', stred: 'střed', inflexe: 'inflexní bod' }[b.typ])}</td><td class="c">${fmt(b.x, 2)}</td><td class="c">${fmt(b.y, 2)}</td><td>${P.vDesce(b.x, b.y) || KR.nejblizsi(P.body, b.x, b.y).d < 0.3 ? 'na desce' : 'mimo desku (jen na výkresu)'}</td></tr>`);
      if (P.zn.primky.length) radky.push(`<tr><td>${P.zn.primky[0].typ === 'osa' ? 'osa' : 'asymptoty'}</td><td class="c" colspan="2">${P.zn.primky[0].typ === 'osa' ? 'x = 0' : `y = ±${fmt(p.hyperbola.b / p.hyperbola.a, 4)}·x`}</td><td>ražené na desce (mimo stupnici)</td></tr>`);
      tab = radky.length ? '<thead><tr><th>Význačný bod</th><th class="c">x (mm)</th><th class="c">y (mm)</th><th>Pozn.</th></tr></thead><tbody>' + radky.join('') + '</tbody>' : '';
    } else if (P.druh === 'french') {
      rov = '<p class="napoveda">Obrysy jsou hladké křivky ve vlastní parametrizaci: pás kolem logaritmické spirály r = q^(φ/2π) (Ohon), pás kolem klotoidy κ = s/A² (Esíčko) a hvězdicový obrys r(θ) = 1 + Σ aₖ·cos(kθ + φₖ) (Vlna). Celý obvod i okno jsou pracovní hrany.</p>';
      for (const d of P.dily) {
        dl += box(d.nazev, `${fmt(d.A.L, 0)} mm`, `obvod · nejmenší ρ ${fmt(d.A.rhoMin, 1)} mm · ${d.A.inflexi} inflexí`);
      }
      P.dily.forEach((d, j) => { gr += grafyKrivosti(d.A, 1, r, 'f' + j, `– ${d.nazev}`); });
      tab = '<thead><tr><th>Tvar</th><th class="c">Rozměr (mm)</th><th class="c">Obvod</th><th class="c">ρ min obrys</th><th class="c">ρ min okno</th></tr></thead><tbody>'
        + P.dily.map(d => `<tr><td>${esc(d.nazev)}</td><td class="c">${fmt(d.rozmer[0], 0)} × ${fmt(d.rozmer[1], 0)}</td><td class="c">${fmt(d.A.L, 0)}</td><td class="c">${fmt(d.A.rhoMin, 1)}</td><td class="c">${fmt(Math.min(...d.AO.map(a => a.rhoMin)), 1)}</td></tr>`).join('') + '</tbody>';
    } else if (P.druh === 'elipsy' || P.druh === 'kruznice') {
      const el = P.druh === 'elipsy';
      rov = `<div class="rovnice">${el ? `x²/a² + y²/b² = 1,  b = a·sin ${fmt(p.elipsy.uhel, 2)}°${Math.abs(p.elipsy.uhel - 35.26) < 0.05 ? ' (izometrie: sin 35,26° = 1/√3)' : ''}` : 'x² + y² = (D/2)²'}<br>otvor = křivka + r hrotu (${fmt(r, 2)} mm) dokola – pravý offset elipsy (rovnoběžná křivka), ne elipsa</div>`;
      dl += box('Otvorů', String(P.otvory.length), el ? 'elips' : 'kružnic');
      const o = P.obdelnik;
      dl += box('Šablona', `${fmt(o.x1 - o.x0, 0)} × ${fmt(o.y1 - o.y0, 0)} mm`, `tloušťka ${fmt(p.deska.tloustka, 1)}`);
      const obvod = (a, b) => Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b)));
      tab = `<thead><tr><th>${el ? 'Velká osa' : 'Průměr'}</th>${el ? '<th class="c">Malá osa</th>' : ''}<th class="c">Otvor (mm)</th>${el ? '<th class="c">ρ vrcholy</th>' : ''}<th class="c">Obvod čáry</th></tr></thead><tbody>`
        + P.otvory.map(q => `<tr><td>${fmt(q.D, 1)}</td>${el ? `<td class="c">${fmt(2 * q.b, 2)}</td>` : ''}<td class="c">${fmt(2 * (q.a + r), 2)}${el ? ` × ${fmt(2 * (q.b + r), 2)}` : ''}</td>${el ? `<td class="c">${fmt(q.b * q.b / q.a, 2)} / ${fmt(q.a * q.a / q.b, 1)}</td>` : ''}<td class="c">${fmt(obvod(q.a, q.b), 1)}</td></tr>`).join('') + '</tbody>';
    } else {
      rov = `<div class="rovnice">Hrany jsou od sebe D − 2r = ${fmt(p.kalibrace.sirka, 1)} − 2·${fmt(r, 2)} = ${fmt(p.kalibrace.sirka - 2 * r, 2)} mm; čáry podél nich mají být D = ${fmt(p.kalibrace.sirka, 1)} mm od sebe.<br>Naměříte-li L, je skutečný poloměr hrotu c = r + (L − D)/2.</div>`;
      dl += box('Šířka vzorku', `${fmt(p.kalibrace.sirka - 2 * r, 2)} mm`, 'změřte posuvkou – ověří tiskárnu');
      dl += box('Stupnice', '50 mm', 'rysky po 1 mm – ověří měřítko X/Y');
      vypisKalibraci();
    }
    $('mRovnice').innerHTML = rov; $('vMatematika').innerHTML = dl; $('mGrafy').innerHTML = gr; $('tabMatematika').innerHTML = tab;
    pripojGrafy();
  }
  function vypisKalibraci() {
    const L = G3D.ctiCislo($('kL').value), r = KRIV.polomerHrotu(app.p), D = app.p.kalibrace.sirka;
    if (!Number.isFinite(L) || L <= 0) { $('kVysledek').textContent = `Zadejte naměřenou vzdálenost os obou čar (jmenovitě ${fmt(D, 1)} mm).`; $('kPouzij').disabled = true; return; }
    const c = r + (L - D) / 2, ok = c >= 0 && c <= 2;
    $('kVysledek').innerHTML = ok ? `Skutečný poloměr hrotu u hrany c = ${fmt(c, 3)} mm → Ø <b>${fmt(2 * c, 2)} mm</b> (nastaveno Ø ${fmt(2 * r, 2)}).`
      : `<span class="chyba-t">Vyšlo c = ${fmt(c, 2)} mm – zkontrolujte měření (vzdálenost os čar, ne okrajů).</span>`;
    $('kPouzij').disabled = !ok;
    $('kPouzij').dataset.prumer = String(Math.round(2 * c * 100) / 100);
  }
  $('kL').addEventListener('input', vypisKalibraci);
  $('kPouzij').addEventListener('click', () => {
    const d = Number($('kPouzij').dataset.prumer);
    if (Number.isFinite(d)) app.zmen(q => { q.hrana.hrot = 'vlastni'; q.hrana.prumer = d; });
  });

  /* ---------- 3D náhled ---------- */
  const kusy = () => KRIV.rozlozeni(model.dily, app.p.tisk.kusu, app.p.tisk.podlozkaX);
  function cary() {
    if (!stavZobr.krivka || !model) return [];
    const out = [];
    for (const d of model.dily) for (const B of d.krivky) {
      const Q = VY.prorid(B, 0.4), body = [];
      for (const [x, y] of Q) body.push(x, y);
      out.push({ body, barva: '#1d4ed8', z: 0.03 });
    }
    return out;
  }
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    if (!model) { nahled.nastav(null); $('legPrevisy').hidden = true; return; }
    const r = stavZobr.rezim;
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'dily') nahled.nastav(G3D.tiskoveRozlozeni(model.dily.map(d => KRIV.natoc(d, d.uhelTisku || 0)), 1, 10, Math.max(260, p.tisk.podlozkaX)), { novyPohled });
    else nahled.nastav(model.dily.map(d => Object.assign({}, d)), { novyPohled, cary: cary() });
    $('legPrevisy').hidden = !(r === 'tisk' && nahled.stav.previsy);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
    if (model) vypisVysledky();
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_krivitka_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of KRIV.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => { prepniNa(v.id); nahled.pohled('iso'); });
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
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'krivitko - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Křivítko'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2) return;
    for (const d of model.dily) {
      for (const [pr, typ] of [['stl', 'model/stl'], ['3mf', 'model/3mf']]) {
        const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
        b.innerHTML = `⬇ ${pr.toUpperCase()} – ${esc(d.nazev)}<span class="pozn">jen tento díl</span>`;
        b.addEventListener('click', () => {
          const k = KRIV.rozlozeni([d], app.p.tisk.kusu, app.p.tisk.podlozkaX);
          app.stahni(pr === 'stl' ? KRAB.stlBinarni(k, 'krivitko - ' + d.jmeno) : KRAB.soubor3mf(k, d.nazev), app.jmeno('_' + d.jmeno + '.' + pr), typ);
        });
        el.appendChild(b);
      }
    }
  }
  $('btnKalibrace').addEventListener('click', () => {
    if (!wasm) { Dialog.chyba('Geometrické jádro se ještě načítá.'); return; }
    try {
      const q = KRIV.kopie(app.p); q.druh = 'kalibrace'; q.kalibrace.spoj = true;
      const m = KRIV.postav(wasm, KRIV.normalizuj(q).p);
      app.stahni(KRAB.stlBinarni(KRIV.rozlozeni(m.dily, 1, 220), 'krivitko - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
    } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); }
  });
  const dxf = () => { if (lzeExport()) app.stahni(VY.dxf(model, app.p), app.jmeno('_laser.dxf'), 'application/dxf'); };
  const laserSvg = () => { if (lzeExport()) app.stahni(VY.svgLaser(model, app.p), app.jmeno('_laser.svg'), 'image/svg+xml'); };
  for (const id of ['btnDxf', 'btnDxf2', 'btnDxf3']) $(id).addEventListener('click', dxf);
  for (const id of ['btnLaserSvg', 'btnLaserSvg2', 'btnLaserSvg3']) $(id).addEventListener('click', laserSvg);

  /* ---------- kusovník ---------- */
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = KRIV.kusovnik(p, model);
    $('kusovnik').innerHTML = '<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr (mm)</th><th class="c">Hmotnost</th><th>Pozn.</th></tr></thead><tbody>'
      + r.map(x => `<tr class="${x.druh}"><td>${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${esc(x.rozmer)}</td><td class="c">${x.g ? fmt(x.g, 1) + ' g' : ''}</td><td>${esc(x.pozn)}</td></tr>`).join('')
      + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl, 🛒 = nakupovaná položka. Každý díl jde stáhnout zvlášť (Soubor → STL / 3MF – díl).</p>';
  }

  /* ---------- výkres ---------- */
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
  const datum = () => { const d = new Date(); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`; };
  function kresliVykres() { $('vykresNahled').innerHTML = model ? VY.svgVykres(model, app.p, { datum: datum() }) : '<p class="napoveda">Výkres se ukáže po sestavení modelu.</p>'; }
  async function vykresPdf() {
    if (!lzeExport()) return;
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = VY.pdfVykres(window.jspdf.jsPDF, model, app.p, { pismo, nazev: app.p.nazev || 'Křivítko', datum: datum() });
      app.stahni(doc.output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => { if (lzeExport()) app.stahni(VY.svgVykres(model, app.p, { datum: datum() }), app.jmeno('_vykres.svg'), 'image/svg+xml'); };
  $('btnVykresPdf').addEventListener('click', vykresPdf); $('btnVykresPdf2').addEventListener('click', vykresPdf);
  $('btnVykresSvg').addEventListener('click', vykresSvg); $('btnVykresSvg2').addEventListener('click', vykresSvg);
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && stavZobr.rezim === 'tisk'); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tKrivka', h => { stavZobr.krivka = h; if (stavZobr.rezim === 'sestava') zobraz(false); }, true);
  app.prepinac('tTisk', h => {
    if (h) stavZobr.rezim = 'tisk';
    else if (stavZobr.rezim === 'tisk') stavZobr.rezim = 'sestava';
    zobraz(true);
    if (model) vypisVysledky();
  });

  /* ---------- start ---------- */
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; prepocitej(); },
    },
  });
  window.KRIV_UI = { get p() { return app.p; }, get model() { return model; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim };
})();
