/* Štukové šablony: ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro šablony zvláštní: druh, editor prvků profilu, 2D profil s úpravami myší a kreslením, import SVG/DXF,
   výsledky, spotřeba hmoty, tisk, šablony 1:1 a obrysy DXF, kusovník, výkres, animace tažení, exporty). */
/* global STUK, STUK_PROFIL, STUK_VYK, STUK_NAHLED, PANTO_SAB, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const PR = STUK_PROFIL, VY = STUK_VYK, N = STUK.NAZVY, fmt = STUK.fmt;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, o = null, wasm = null, model = null, sest = null, chybaStavby = '', chybaJadra = '', klicModelu = '', vybrany = -1;
  const stavZobr = { rezim: 'sestava' };
  const nahled = STUK_NAHLED.vytvorNahled($('platno'));

  const app = G3D.aplikace({
    typ: 'stukove_sablony', nazev: 'Štukové šablony', klic: 'webapp_stukove_sablony', soubor: 'stukova_sablona',
    normalizuj: STUK.normalizuj, vychozi: () => STUK.predvolba('korunni'),
    ulozProjekt: STUK.ulozProjekt, nactiProjekt: STUK.nactiProjekt, popis: STUK.popis,
    vezmi: STUK.vezmi, poloz: STUK.poloz, diry: true,
    predNaplnenim: q => seznamPrvku(q),
    poNaplneni: () => { if (o) $('f_vyska').value = String(Math.round(o.pr.U * 100) / 100).replace('.', ','); },
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(),
    pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Štuková šablona'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', o: 'tOkoli' },
    cilPole: c => (c.startsWith('profil.prvky.') ? document.querySelector(`[data-p="${c}"]`) || document.querySelector(`[data-typprvku="${c.split('.')[2]}"]`) : null),
    zmenaTematu: () => { nahled.barvy(css('--border-strong'), css('--border'), css('--text')); },
  });

  /* ---------- nabídky formuláře ---------- */
  function moznosti(sel, obj) {
    const h = sel.value;
    sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
    if (h && obj[h] !== undefined) sel.value = h;
  }
  const mapa = (obj, f) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, f(v, k)]));
  moznosti($('f_podklad'), N.podklad);
  moznosti($('f_mat'), N.material);
  moznosti($('f_format'), N.format);
  moznosti($('f_material'), mapa(STUK.MATERIALY, m => m.nazev));
  moznosti($('f_hmota'), mapa(STUK.HMOTY, m => m.nazev));
  moznosti($('f_predloha'), mapa(PR.PREDLOHY, x => x.nazev));
  for (const op of $('f_predloha').options) op.title = PR.PREDLOHY[op.value].popis;
  moznosti($('f_novy'), mapa(PR.TYPY, x => x.nazev));
  $('f_novy').value = 'vlys';

  // hmota: volba přepíše typické hodnoty (jinak by změna jen přejmenovala hmotu)
  $('f_hmota').addEventListener('change', e => {
    const id = e.target.value, h = STUK.HMOTY[id];
    if (!h) return;
    app.zmen(q => { q.hmota.druh = id; if (id !== 'vlastni') { q.hmota.spotreba = h.spotreba; q.hmota.hustota = h.hustota; q.hmota.vrstva = h.vrstva; } });
    app.naplnFormular();
  });

  // druh = dlaždice: profil i tisk zůstávají
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    const druh = b.dataset.dlazdice;
    if (druh === app.p.druh) return;
    app.zmen(q => { q.druh = druh; });
    app.naplnFormular();
    nahled.pohled(vychoziPohled());
  }));
  /** Výchozí pohled sestavy: rozeta zespodu (visí pod stropem), pokosnice z otevřené strany, jinak izometrie. */
  const vychoziPohled = () => (stavZobr.rezim === 'tisk' ? 'iso' : app.p.druh === 'rotacni' ? { azimut: -1.2, elevace: -0.5 } : app.p.druh === 'pokos' ? { azimut: 1.95, elevace: 0.6 } : 'iso');

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    const pravidla = {
      druh: v => seznam(v).includes(p.druh), nekal: () => p.druh !== 'kalibrace', nerot: () => p.druh !== 'rotacni',
      plech: () => p.sablona.material === 'plech', tisk: () => p.sablona.material !== 'plech',
    };
    const sel = Object.keys(pravidla).map(k => `[data-${k}]`).join(',');
    document.querySelectorAll(sel).forEach(el => {
      if (el.closest('#paletaDruhu')) return;
      let vid = true;
      for (const [k, f] of Object.entries(pravidla)) if (el.dataset[k] !== undefined && !f(el.dataset[k])) vid = false;
      el.hidden = !vid;
    });
    $('lDole').textContent = p.druh === 'rotacni' ? 'Pod profilem (k ose)' : 'Pod profilem';
    $('rezPoloha').hidden = !(p.druh === 'linearni' || p.druh === 'rotacni') || stavZobr.rezim === 'tisk';
    $('btnAnim').title = p.druh === 'rotacni' ? 'Přehrát otáčení šablony kolem čepu' : 'Přehrát tažení – sáně jedou po lati';
  }

  /* ---------- editor prvků ---------- */
  let podpis = '';
  function seznamPrvku(q) {
    const pp = q.profil.prvky;
    const novy = pp.map(x => x.typ + (x.typ === 'body' ? x.body.length : '')).join(',') + '|' + vybrany;
    if (novy === podpis) return;
    podpis = novy;
    const volby = Object.entries(PR.TYPY).map(([k, v]) => `<option value="${k}">${esc(v.nazev)}</option>`).join('');
    $('seznamPrvku').innerHTML = pp.map((x, i) => {
      const T = PR.TYPY[x.typ];
      const pole = x.typ === 'body' ? `<span class="body-info">Bodů: ${x.body.length} – upravte myší v záložce ✏️ Profil</span>`
        : ['p', 'v', 'd'].map(k => (T.pole.includes(k)
          ? `<span class="pp"><input type="text" inputmode="decimal" data-p="profil.prvky.${i}.${k}" data-krok="${k === 'v' ? 1 : 0.5}" aria-label="${esc(`Prvek ${i + 1}: ${k === 'p' ? 'předsazení p' : k === 'v' ? 'výška v' : 'vypouklost d'}`)}" title="${k === 'p' ? 'předsazení p (+ ven, − zpět ke stěně)' : k === 'v' ? 'výška v podél podkladu' : 'vypouklost / hloubka d'}"><i aria-hidden="true">${k}</i></span>`
          : '<span></span>')).join('');
      return `<div class="prvek${i === vybrany ? ' vybrany' : ''}" role="listitem" data-i="${i}"><span class="c">${i + 1}</span>`
        + `<select data-typprvku="${i}" aria-label="${esc(`Prvek ${i + 1}: druh`)}" title="${esc(T.popis)}">${volby}</select>${pole}`
        + `<span class="akce"><button type="button" data-akce="nahoru" title="Posunout dolů v profilu (dřív)" aria-label="Posunout výš v seznamu">↑</button><button type="button" data-akce="dolu" title="Posunout dál v profilu" aria-label="Posunout níž v seznamu">↓</button><button type="button" data-akce="kopie" title="Zdvojit prvek" aria-label="Zdvojit prvek">⎘</button><button type="button" data-akce="smaz" title="Smazat prvek" aria-label="Smazat prvek">✕</button></span></div>`;
    }).join('') || '<p class="napoveda">Profil je prázdný – použijte předlohu, přidejte prvek nebo kreslete myší.</p>';
    pp.forEach((x, i) => { const s = document.querySelector(`[data-typprvku="${i}"]`); if (s) s.value = x.typ; });
  }
  $('seznamPrvku').addEventListener('change', e => {
    const s = e.target.closest('[data-typprvku]');
    if (!s) return;
    const i = Number(s.dataset.typprvku), typ = s.value;
    app.zmen(q => {
      const x = q.profil.prvky[i];
      if (!x || x.typ === typ) return;
      if (typ === 'body') q.profil.prvky[i] = { typ: 'body', body: PR.bodyPrvku(x, [0, 0]).map(b => [Math.round(b[0] * 100) / 100, Math.round(b[1] * 100) / 100]) };
      else {
        const d = PR.posunPrvku(x), T = PR.TYPY[typ];
        q.profil.prvky[i] = Object.assign({ typ }, T.vych, x.typ === 'body' ? { p: d[0], v: Math.max(0, d[1]) } : { p: x.p, v: x.v });
      }
    });
    app.naplnFormular();
  });
  $('seznamPrvku').addEventListener('click', e => {
    const b = e.target.closest('[data-akce]'), r = e.target.closest('.prvek');
    if (!r) return;
    const i = Number(r.dataset.i);
    if (!b) { vyber(i); return; }
    const a = b.dataset.akce;
    app.zmen(q => {
      const P = q.profil.prvky;
      if (a === 'smaz') P.splice(i, 1);
      else if (a === 'kopie') P.splice(i + 1, 0, JSON.parse(JSON.stringify(P[i])));
      else if (a === 'nahoru' && i > 0) [P[i - 1], P[i]] = [P[i], P[i - 1]];
      else if (a === 'dolu' && i < P.length - 1) [P[i + 1], P[i]] = [P[i], P[i + 1]];
    });
    vybrany = a === 'smaz' ? -1 : a === 'nahoru' ? Math.max(0, i - 1) : a === 'dolu' ? Math.min(app.p.profil.prvky.length - 1, i + 1) : a === 'kopie' ? i + 1 : i;
    podpis = '';
    app.naplnFormular();
  });
  $('seznamPrvku').addEventListener('focusin', e => { const r = e.target.closest('.prvek'); if (r && Number(r.dataset.i) !== vybrany) vyber(Number(r.dataset.i)); });
  function vyber(i) {
    vybrany = i;
    document.querySelectorAll('#seznamPrvku .prvek').forEach(r => r.classList.toggle('vybrany', Number(r.dataset.i) === i));
    podpis = podpis.replace(/\|.*$/, '|' + i);
    kresliProfil();
  }
  $('btnPridat').addEventListener('click', () => {
    const typ = $('f_novy').value, kam = vybrany >= 0 && vybrany < app.p.profil.prvky.length ? vybrany + 1 : app.p.profil.prvky.length;
    if (app.p.profil.prvky.length >= PR.MAX_PRVKU) { Dialog.chyba(`Profil má nejvýš ${PR.MAX_PRVKU} prvků.`); return; }
    app.zmen(q => { q.profil.prvky.splice(kam, 0, PR.novyPrvek(typ)); });
    vybrany = kam; podpis = '';
    app.naplnFormular();
  });
  $('btnPredloha').addEventListener('click', () => {
    const id = $('f_predloha').value, x = PR.PREDLOHY[id];
    if (!x) return;
    app.zmen(q => { q.profil = { podklad: x.podklad, prvky: JSON.parse(JSON.stringify(x.prvky)) }; if (id === 'rozeta' && q.druh === 'linearni') q.druh = 'rotacni'; });
    vybrany = -1; podpis = '';
    app.naplnFormular();
  });
  $('f_vyska').addEventListener('change', e => {
    const h = G3D.ctiCislo(e.target.value), U = o ? o.pr.U : 0;
    if (!Number.isFinite(h) || h <= 0 || U <= 0) { e.target.classList.add('spatne'); return; }
    e.target.classList.remove('spatne');
    const k = Math.min(20, Math.max(0.05, h / U));
    app.zmen(q => { q.profil.prvky = PR.skaluj(q.profil.prvky, k); });
    podpis = ''; app.naplnFormular();
  });

  /* ---------- import SVG / DXF ---------- */
  $('btnImport').addEventListener('click', () => $('souborProfilu').click());
  $('souborProfilu').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const text = await f.text();
      const dxf = /\.dxf$/i.test(f.name) || /^\s*0\s*\r?\n\s*SECTION/.test(text);
      const r = dxf ? PR.ctiDxf(text) : PR.ctiSvg(text);
      const imp = PR.zImportu(r.cary, $('f_impStrana').value);
      app.zmen(q => { q.profil.prvky = imp.prvky; });
      vybrany = -1; podpis = '';
      app.naplnFormular();
      Dialog.info(`Profil načten z ${dxf ? 'DXF' : 'SVG'}: ${imp.info.bodu} bodů, výška ${fmt(imp.info.vyska, 1)} mm, vyložení ${fmt(imp.info.vylozeni, 1)} mm. `
        + (imp.info.zavrena ? 'Uzavřený obrys – úsek na podkladu vynechán. ' : '') + `Měřítko souboru ${fmt(r.meritko, 4)} mm na jednotku – zkontrolujte rozměry; když nesedí, upravte výšku profilu.`);
    } catch (err) { Dialog.chyba('Profil nejde načíst: ' + (err && err.message || err)); }
  });

  /* ---------- 2D profil: úpravy myší a kreslení ---------- */
  let rezim2d = 'upravy', tah = null, nahledP = null;
  document.querySelectorAll('[data-rezim2d]').forEach(b => b.addEventListener('click', () => {
    rezim2d = b.dataset.rezim2d;
    document.querySelectorAll('[data-rezim2d]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    $('profil2d').classList.toggle('kreslit', rezim2d === 'kreslit');
  }));
  const krok2d = () => Number($('f_krok2d').value) || 1;
  const prichyt = x => Math.round(x / krok2d()) * krok2d();
  function bodSvg(e) {
    const svg = $('profil2d').querySelector('svg');
    if (!svg || !svg.getScreenCTM()) return null;
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const q = pt.matrixTransform(svg.getScreenCTM().inverse());
    return [q.x, -q.y];
  }
  function kresliProfil(q) {
    const el = $('profil2d');
    if (!el || el.closest('[hidden]')) return;
    const pp = q || app.p, oo = q ? STUK.odvozene(q) : o;
    if (!oo) return;
    const ozb = model && model.o ? Object.assign({}, oo, { obrysDesky: model.o.obrysDesky }) : oo;
    el.innerHTML = VY.svgProfil(pp, ozb, model, { vybrany, deska: !q });
  }
  $('profil2d').addEventListener('pointerdown', e => {
    const c = e.target.closest('circle[data-i]');
    const b = bodSvg(e);
    if (!b) return;
    if (rezim2d === 'kreslit') {
      e.preventDefault();
      const xy = [prichyt(b[0]), prichyt(b[1])];
      if (app.p.profil.prvky.length >= PR.MAX_PRVKU) return;
      app.zmen(q => {
        const P = q.profil.prvky, r = STUK.odvozene(q).pr, posl = P[P.length - 1];
        if (posl && posl.typ === 'body') { const z = r.zacatky[P.length - 1]; posl.body.push([xy[0] - z[0], xy[1] - z[1]]); }
        else { const z = P.length ? r.konce[P.length - 1] : [0, 0]; P.push({ typ: 'body', body: [[xy[0] - z[0], xy[1] - z[1]]] }); }
      });
      vybrany = app.p.profil.prvky.length - 1; podpis = '';
      app.naplnFormular();
      return;
    }
    if (!c) return;
    const i = Number(c.dataset.i), j = c.dataset.j !== undefined ? Number(c.dataset.j) : -1;
    if (e.altKey && j >= 0 && app.p.profil.prvky[i].typ === 'body') {   // Alt+klik smaže bod
      app.zmen(q => { const x = q.profil.prvky[i]; x.body.splice(j, 1); if (!x.body.length) q.profil.prvky.splice(i, 1); });
      podpis = ''; app.naplnFormular(); return;
    }
    e.preventDefault();
    vyber(i);
    tah = { i, j, start: o.pr.zacatky[i], id: e.pointerId };
    nahledP = JSON.parse(JSON.stringify(app.p));
    $('profil2d').setPointerCapture(e.pointerId);
  });
  $('profil2d').addEventListener('pointermove', e => {
    if (!tah || e.pointerId !== tah.id) return;
    const b = bodSvg(e); if (!b) return;
    const x = prichyt(b[0]) - tah.start[0], y = prichyt(b[1]) - tah.start[1];
    const q = nahledP.profil.prvky[tah.i];
    if (q.typ === 'body') q.body[tah.j >= 0 ? tah.j : q.body.length - 1] = [Math.round(x * 100) / 100, Math.round(y * 100) / 100];
    else { q.p = Math.round(x * 100) / 100; q.v = Math.max(0, Math.round(y * 100) / 100); }
    nahledP = STUK.normalizuj(nahledP).p;
    kresliProfil(nahledP);
  });
  const konecTahu = e => {
    if (!tah || e.pointerId !== tah.id) return;
    tah = null;
    if (nahledP) { const q = nahledP; nahledP = null; app.zmen(x => { x.profil = q.profil; }); podpis = ''; app.naplnFormular(); }
  };
  $('profil2d').addEventListener('pointerup', konecTahu);
  $('profil2d').addEventListener('pointercancel', konecTahu);
  $('btnUbratBod').addEventListener('click', () => {
    const P = app.p.profil.prvky, posl = P[P.length - 1];
    if (!posl) return;
    app.zmen(q => { const x = q.profil.prvky[q.profil.prvky.length - 1]; if (x.typ === 'body' && x.body.length > 1) x.body.pop(); else q.profil.prvky.pop(); });
    podpis = ''; app.naplnFormular();
  });
  $('btnNaBody').addEventListener('click', () => { app.zmen(q => { q.profil.prvky = PR.naBody(q.profil.prvky); }); vybrany = 0; podpis = ''; app.naplnFormular(); });
  $('btnNarovnat').addEventListener('click', () => {
    if (!o || !o.pr.podriznuti.mista.length) { Dialog.info('Profil není podříznutý.'); return; }
    const jenBody = o.pr.podriznuti.mista.every(m => m.prvek >= 0 && app.p.profil.prvky[m.prvek].typ === 'body');
    app.zmen(q => {
      if (!jenBody) q.profil.prvky = PR.naBody(q.profil.prvky);
      const r = STUK.odvozene(q).pr, pod = q.druh === 'rotacni' ? 'stena' : q.profil.podklad;
      q.profil.prvky.forEach((x, i) => { if (x.typ === 'body') x.body = PR.narovnej(x.body, r.zacatky[i], pod); });
    });
    podpis = ''; app.naplnFormular();
    if (!jenBody) Dialog.info('Prvky s podříznutím nejdou narovnat parametry – profil byl převeden na body a narovnán (zpět: Ctrl+Z).');
  });
  document.querySelector('[data-zalozka="profil"]').addEventListener('click', () => setTimeout(() => kresliProfil(), 0));

  /* ---------- přepočet ---------- */
  const klicGeometrie = q => JSON.stringify([q.druh, q.diry, q.profil, q.sablona, q.sane, q.rotace, q.pokos, q.meric, q.kalibrace, q.nazev, q.tisk.vrstva]);
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    try { o = STUK.odvozene(p); } catch (e) { o = null; }
    let H = o ? STUK.kontroly(p, o) : [{ uroven: 'chyba', text: 'Parametry nejde spočítat.', pole: ['druh'] }];
    chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    const kl = klicGeometrie(p);
    if (kl !== klicModelu) { model = null; sest = null; }
    if (wasm && !chyby && o) {
      try {
        if (!model) { model = STUK.postav(wasm, p, { o }); klicModelu = kl; sest = STUK.sestava(p, model, wasm); }
        H = H.concat(STUK.kontrolyModelu(p, model));
      } catch (e) { model = null; sest = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (wasm) { model = null; sest = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit – opravte chybu v záložce Kontrola.'; }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxProfil', 'boxSablona'] });
    if (!o) return;
    $('f_vyska').value = document.activeElement === $('f_vyska') ? $('f_vyska').value : String(Math.round(o.pr.U * 100) / 100).replace('.', ',');
    souhrny();
    napovedy();
    vypisVysledky();
    vypisSpotreba();
    vypisTisk();
    vypisKusovnik();
    exportDilu();
    kresliProfil();
    if (!$('sablonaNahled').closest('[hidden]')) kresliSablonu();
    if (!$('vykresObsah').closest('[hidden]')) kresliVykres();
  }
  function souhrny() {
    const S = TrubkyGui.souhrn, pr = o.pr, s = p.sablona;
    S('sProfil', `${fmt(pr.U, 0)} × ${fmt(pr.xmax, 0)} mm · ${p.profil.prvky.length} prvků`, true);
    S('sSablona', s.material === 'plech' ? `vůle ${fmt(s.vule, 2)} · plech ${fmt(s.plech, 1)}` : `vůle ${fmt(s.vule, 2)} · úkos ${fmt(s.ukos, 0)}°`, true);
    S('sSane', o.Ls ? `${fmt(o.Ls, 0)} × ${fmt(o.Xs, 0)} · lať ${fmt(p.sane.latSirka, 0)}` : '', true);
    S('sRotace', o.rot ? `R ${fmt(o.R0, 0)}–${fmt(o.R0 + pr.U, 0)} · čep Ø ${fmt(p.rotace.cep, 1)}` : '', true);
    S('sPokos', `roh ${fmt(o.gama, 0)}° · řez ${fmt(o.uhelRezu, 1)}°`, true);
    S('sMeric', `tl. ${fmt(p.meric.tl, 1)} · vůle ${fmt(p.meric.vule, 2)}`, true);
    S('sKalibrace', `krok ${fmt(p.kalibrace.krok, 2)} mm`, true);
  }
  function napovedy() {
    const pr = o.pr, s = p.sablona;
    $('napProfil').innerHTML = '<span>Prvky se řetězí zdola od podkladu: p = předsazení (+ ven, − zpět), v = výška podél podkladu, d = vypouklost oblounku / hloubka skocie.</span> '
      + `<span>Plocha průřezu ${fmt(pr.A, 0)} mm², rozvinutá délka ${fmt(pr.rozvinuta, 1)} mm.</span> `
      + (pr.podriznuti.mista.length ? `<b class="chyba-t">POZOR, podříznutí ${fmt(pr.podriznuti.hloubka, 2)} mm.</b>` : '<span class="ok-t">Tažitelný.</span>');
    $('napSablona').textContent = o.plech
      ? `Plechový břit ${fmt(s.plech, 1)} mm se přišroubuje na tištěnou nosnou desku (${o.diry.length} vruty), deska je o ${fmt(s.odsazeni, 1)} mm menší, aby se hmota otírala jen o plech. Plech vystřihněte podle šablony 1:1.`
      : `Deska ${fmt(o.X1, 0)} × ${fmt(o.Ye - o.Y0, 0)} × ${fmt(s.tl, 1)} mm, břit ${fmt(s.brit, 1)} mm na čele, úkos ${fmt(s.ukos, 0)}° na zadní straně (šířka ${fmt(o.wb, 1)} mm). Tiskne se čelem dolů – úkos je nahoře.`;
    if (o.Ls) $('napSane').innerHTML = `<span>Sáně ${fmt(o.Ls, 0)} × ${fmt(o.Xs, 0)} × ${fmt(o.ts, 1)} mm jezdí po lati ${fmt(p.sane.latSirka, 0)} × ${fmt(p.sane.latVyska, 0)} mm těsně pod lištou.</span> `
      + `<span>Drážky pro desku ${fmt(o.slotY, 2)} mm, čepy desky ${o.cepy.length}× ${fmt(o.wt, 0)} mm, vzpěry: ${o.vzpery.length}.</span>${o.madlo ? ' <span>Madlo za deskou.</span>' : ''}`;
    if (o.rot) $('napRotace').innerHTML = `<span>Rameno vede ${fmt(o.X1 - o.armW, 0)}–${fmt(o.X1, 0)} mm pod stropem (mimo hmotu), pouzdro čepu v ose: díra Ø ${fmt(2 * o.rc, 2)} mm.</span> `
      + `<span>${p.diry === 'kruh' ? 'Díra je kruhová – strop převisá.' : 'Díra je kapka – tisk bez podpor.'}</span> <span>Čep dlouhý ${fmt(o.delkaCepu, 0)} mm, rozeta Ø ${fmt(o.vyp.prumer, 0)} mm.</span>`;
    $('napPokos').innerHTML = `<span>${pr.kout ? 'Lišta leží v korytě obráceně – stropní plochou na dně, stěnovou u zadní stěny.' : 'Lišta leží v korytě zády na dně.'}</span> `
      + `<span>Drážky pro pilu pod ${fmt(o.uhelRezu, 1)}° na obě strany a 90°.</span> <span>Měrka pokosu je profil protažený ${fmt(o.kPokos, 3)}× ve vyložení – přiložte ji k řezu.</span>`;
    $('napKalibrace').textContent = `Zářezy (1–5 teček) mají vůli ${[0, 1, 2, 3, 4].map(i => fmt(s.vule + (i - 2) * p.kalibrace.krok, 2)).join(' · ')} mm k zkušební destičce R 8, drážky ${[0, 1, 2, 3, 4].map(i => fmt(o.slotY + (i - 2) * p.kalibrace.krok, 2)).join(' · ')} mm pro desku saní. Vyberte nejtěsnější, která jde, a hodnotu přepište.`;
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d'), pr = o.pr, v = o.vyp;
    let h = '';
    if (p.druh !== 'kalibrace') {
      h += box('Profil', `${fmt(pr.U, 1)} × ${fmt(pr.xmax, 1)} mm`, pr.kout ? `${p.profil.prvky.length} prvků · kout` : o.rot ? `${p.profil.prvky.length} prvků · rotační` : `${p.profil.prvky.length} prvků · na rovině`);
      h += box('Plocha průřezu', `${fmt(pr.A, 0)} mm²`, `${fmt(v.litruNaMetr, 3)} l na metr`);
      h += box('Tažitelnost', pr.podriznuti.mista.length ? `podříznutí ${fmt(pr.podriznuti.hloubka, 2)} mm` : 'bez podříznutí', pr.kout ? 'sejmutí úhlopříčně od rohu' : 'sejmutí kolmo od podkladu', pr.podriznuti.mista.length ? 'chyba-t' : 'ok-t');
    }
    if (!model) { el.innerHTML = h + box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', chybaStavby); karta.innerHTML = ''; $('vSit').innerHTML = ''; $('tabDily').innerHTML = ''; return; }
    const mat = STUK.MATERIALY[p.tisk.material], dily = model.dily;
    const V0 = dily.reduce((s, d) => s + d.objem * (d.ks || 1), 0), kusu = dily.reduce((s, d) => s + (d.ks || 1), 0);
    const od = G3D.odhadTisku(V0, mat.hustota, { dilu: kusu });
    if (p.druh === 'linearni' || o.rot) h += box('Deska šablony', `${fmt(o.X1, 0)} × ${fmt(o.Ye - (o.rot ? o.Ya : o.Y0), 0)}`, `tl. ${fmt(p.sablona.tl, 1)}, vůle břitu ${fmt(p.sablona.vule, 2)}`);
    if (p.druh === 'pokos' && o.pokosnice) h += box('Pokosnice', `${fmt(o.pokosnice.L, 0)} × ${fmt(o.pokosnice.B, 0)}`, `koryto ${fmt(o.pokosnice.sirka, 1)} mm, řez ${fmt(o.uhelRezu, 1)}°`);
    h += box('Objem', `${fmt(V0 / 1000, 1)} cm³`, `dílů: ${kusu}`);
    h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, `${mat.nazev}, plný díl`);
    h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
    h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad');
    el.innerHTML = h;
    $('tabDily').innerHTML = '<thead><tr><th>Díl</th><th class="c">Kusů</th><th class="c">Rozměr (mm)</th><th class="c">Objem</th><th class="c">Hmotnost</th></tr></thead><tbody>'
      + dily.map(d => { const b = G3D.obal(STUK.tiskovaPoloha(d).poz); return `<tr><td>${esc(d.nazev)}</td><td class="c">${d.ks || 1}</td><td class="c">${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}</td><td class="c">${fmt(d.objem / 1000, 2)} cm³</td><td class="c">${fmt(d.objem * mat.hustota / 1000, 1)} g</td></tr>`; }).join('') + '</tbody>';
    karta.innerHTML = `<div class="titul">${esc(N.druh[p.druh])}</div>`
      + (p.druh !== 'kalibrace' ? `profil <b>${fmt(pr.U, 0)}</b> × <b>${fmt(pr.xmax, 0)}</b> mm<br>${fmt(pr.A, 0)} mm² · <b>${fmt(v.kgNaMetr, 2)}</b> kg/m` : `vůle ${fmt(o.kal ? o.kal.vule[0] : 0, 2)}–${fmt(o.kal ? o.kal.vule[4] : 0, 2)} mm`);
    const kont = dily.map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx) }));
    $('vSit').innerHTML = kont.map(({ d, k: c }) => box('Síť', c.uzavrena && d.teles === 1 ? '✔ těsná' : '✖ netěsná', `<span>${esc(d.nazev)}</span> · <span>${c.trojuhelniku} trojúhelníků</span>`, c.uzavrena && d.teles === 1 ? 'ok-t' : 'chyba-t')).join('')
      + box('Stavba', `${model.cas} ms`, 'manifold-3d');
  }
  function vypisSpotreba() {
    const v = o.vyp, hm = STUK.HMOTY[p.hmota.druh], pr = o.pr;
    if (p.druh === 'kalibrace' || pr.A <= 0) { $('vSpotreba').innerHTML = box('Spotřeba', '–', 'kalibrace nemá profil'); $('napSpotreba').textContent = ''; return; }
    let h = '';
    h += box('Průřez', `${fmt(v.A, 0)} mm²`, `= ${fmt(v.litruNaMetr, 3)} l hmoty na běžný metr`);
    h += box('Suchá směs na metr', `${fmt(v.kgNaMetr, 2)} kg/m`, `${fmt(p.hmota.spotreba, 2)} kg/l + ${fmt(p.hmota.prorez, 0)} % ztráty`);
    h += box(o.rot ? 'Délka (obvod těžiště)' : 'Délka lišty', `${fmt(v.delka, 2)} m`, o.rot ? `těžiště průřezu na R ${fmt(v.rTeziste, 1)} mm (Pappus)` : 'zadaná');
    h += box('Hmota celkem', `${fmt(v.objem, v.objem < 10 ? 2 : 1)} l`, `suché směsi ≈ ${fmt(v.kg, v.kg < 10 ? 1 : 0)} kg`);
    h += box('Nejsilnější místo', `${fmt(v.tmax, 1)} mm`, pr.kout ? 'k bližší ze stěny / stropu' : 'kolmo od podkladu');
    h += box('Vrstvy', `${v.vrstvy}×`, `po ≤ ${fmt(p.hmota.vrstva, 0)} mm · tahů ≈ ${v.tahu} (orientačně)`, v.vrstvy > 4 ? 'mez-t' : '');
    h += box('Rozvinutá délka', `${fmt(pr.rozvinuta, 1)} mm`, `povrch ${fmt(v.povrchNaMetr, 3)} m²/m – nátěr, obklad`);
    h += box('Povrch celkem', `${fmt(v.povrch, 2)} m²`, o.rot ? 'rotační plocha (Pappus)' : `na ${fmt(v.delka, 1)} m`);
    h += box('Hmotnost lišty', `${fmt(v.hmotnostNaMetr, 2)} kg/m`, `${fmt(p.hmota.hustota, 2)} kg/dm³ hotové hmoty`, v.hmotnostNaMetr > 8 ? 'mez-t' : 'ok-t');
    h += box('Hmotnost celkem', `${fmt(v.hmotnost, v.hmotnost < 10 ? 1 : 0)} kg`, o.rot ? 'celá rozeta / římsa' : 'zatížení stěny / stropu');
    $('vSpotreba').innerHTML = h;
    $('napSpotreba').innerHTML = `<b>${esc(hm.nazev)}</b> – <span>${esc(hm.pozn)}</span>. <span>${o.rot ? 'Objem = plocha průřezu × obvod těžiště průřezu (Pappus).' : 'Objem = plocha průřezu × délka.'}</span> `
      + `<span>Suchá směs = objem × spotřeba × (1 + ztráty).</span> <span>Hodnoty hmot jsou typické – ověřte podle technického listu (${STUK.AKTUALIZACE}).</span>`;
  }
  function vypisTisk() {
    const mat = STUK.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, mat.pozn, p.tisk.material === 'PLA' ? 'mez-t' : '');
    h += box('Poloha', p.druh === 'linearni' || o.rot ? 'deska čelem dolů' : 'naplocho', 'úkos břitu nahoře, bez podpor');
    if (model) {
      const k = kusy(), b = k.reduce((a, d) => { const x = G3D.obal(d.poz); return [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[3]), Math.max(a[3], x[4])]; }, [Infinity, Infinity, -Infinity, -Infinity]);
      const sx = b[2] - b[0], sy = b[3] - b[1], X = Math.max(p.tisk.podlozkaX, p.tisk.podlozkaY), Y = Math.min(p.tisk.podlozkaX, p.tisk.podlozkaY);
      const vejde = Math.max(sx, sy) <= X && Math.min(sx, sy) <= Y;
      h += box('Na podložce', `${fmt(sx, 0)} × ${fmt(sy, 0)} mm`, vejde ? 'vejde se najednou' : 'větší než podložka – tiskněte po dílech', vejde ? 'ok-t' : 'mez-t');
      const rb = STUK.rozborDilu(p, model), most = rb.reduce((s, x) => s + x.most, 0), previs = rb.reduce((s, x) => s + x.previs, 0);
      h += box('Převisy', previs > 3 ? `${fmt(previs, 0)} mm²` : 'žádné', most > 2 ? `stropy ${fmt(most, 0)} mm² (přemostí)` : `nad ${fmt(p.tisk.uhel)}° od svislice`, previs > 3 ? 'mez-t' : 'ok-t');
      const hmax = Math.max(...model.dily.map(d => G3D.obal(STUK.tiskovaPoloha(d).poz)[5]));
      h += box('Vrstev', `${Math.ceil(hmax / p.tisk.vrstva)}`, `nejvyšší díl ${fmt(hmax, 1)} mm`);
    }
    $('vTisk').innerHTML = h;
    $('napTisk').innerHTML = '<span>Deska šablony se tiskne čelem (břitem) dolů – úkos 30–45° je nahoře a nepotřebuje podpory; sáně horní plochou dolů (vodítko míří nahoru), vzpěry a madlo naplocho, čep rotační šablony nastojato.</span> '
      + '<span>Doporučeno PETG nebo ASA, 3–4 perimetry, 40 % výplně; desku 100 % kvůli tuhosti břitu.</span> '
      + `<span>Popisek s vůlí je vyrytý do zadní plochy desky.</span> <span>Materiály a odolnost typické – ověřit (${STUK.AKTUALIZACE}).</span>`;
  }

  /* ---------- 3D náhled ---------- */
  const kusy = () => STUK.kusy(model, app.p);
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    if (!model) { nahled.nastav(null); return; }
    if (stavZobr.rezim === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else {
      if (!sest) sest = STUK.sestava(p, model, wasm);
      nahled.nastav(sest.dily, { novyPohled, navic: sest.navic, animace: sest.animace, pohled: vychoziPohled() });
      if (sest.animace && !anim.hraje && novyPohled) { anim.t = sest.animace.vychozi; $('rozsahPoloha').value = String(Math.round(anim.t * 1000)); }
      nahled.animuj(anim.t);
    }
    popisPolohy();
    $('rezPoloha').hidden = !(p.druh === 'linearni' || p.druh === 'rotacni') || stavZobr.rezim === 'tisk';
    $('legPrevisy').hidden = !(stavZobr.rezim === 'tisk' && nahled.stav.previsy);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));

  /* ---------- animace tažení ---------- */
  const anim = { t: 0.55, hraje: false, raf: 0, t0: 0, smer: 1 };
  function popisPolohy() {
    const a = sest && sest.animace;
    $('popPoloha').textContent = !a ? '' : a.typ === 'posun' ? `${fmt(anim.t * a.L, 0)} mm` : `${fmt(anim.t * 360, 0)}°`;
  }
  $('rozsahPoloha').addEventListener('input', e => { stopAnim(); anim.t = Number(e.target.value) / 1000; nahled.animuj(anim.t); popisPolohy(); });
  function stopAnim() { anim.hraje = false; cancelAnimationFrame(anim.raf); $('btnAnim').setAttribute('aria-pressed', 'false'); $('btnAnim').textContent = '▶'; }
  function snimek(t) {
    if (!anim.hraje) return;
    const dt = Math.min(0.1, (t - anim.t0) / 1000); anim.t0 = t;
    anim.t += anim.smer * dt / 5;
    if (anim.t >= 1) { anim.t = 1; anim.smer = -1; } else if (anim.t <= 0) { anim.t = 0; anim.smer = 1; }
    $('rozsahPoloha').value = String(Math.round(anim.t * 1000));
    nahled.animuj(anim.t); popisPolohy();
    anim.raf = requestAnimationFrame(snimek);
  }
  $('btnAnim').addEventListener('click', () => {
    if (anim.hraje) { stopAnim(); return; }
    if (stavZobr.rezim === 'tisk') nastavRezim('sestava');
    anim.hraje = true; anim.t0 = performance.now(); if (anim.t >= 1) { anim.t = 0; anim.smer = 1; }
    $('btnAnim').setAttribute('aria-pressed', 'true'); $('btnAnim').textContent = '⏸';
    anim.raf = requestAnimationFrame(snimek);
  });

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_stukove_sablony_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of STUK.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-nadpis'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = STUK.predvolba(v.id);
        q.tisk = STUK.kopie(app.p.tisk);
        if (!v.p.hmota) q.hmota = Object.assign(STUK.kopie(app.p.hmota), { delka: q.hmota.delka });
        vybrany = -1; podpis = '';
        app.nahrad(STUK.normalizuj(q).p);
        nahled.pohled(vychoziPohled());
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
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'stukove sablony - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Štuková šablona'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || (model.dily.length < 2 && (model.dily[0].ks || 1) < 2)) return;
    for (const d of model.dily) for (const [pr, typ] of [['stl', 'model/stl'], ['3mf', 'model/3mf']]) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `<span>⬇ ${pr.toUpperCase()}</span>&nbsp;–&nbsp;<span>${esc(d.nazev)}</span><span class="pozn">${d.ks > 1 ? `${d.ks} kusy` : '1 kus'}</span>`;
      b.addEventListener('click', () => {
        const k = G3D.tiskoveRozlozeni([d], d.ks || 1, app.p.tisk.mezera, Math.max(app.p.tisk.podlozkaX, app.p.tisk.podlozkaY));
        app.stahni(pr === 'stl' ? KRAB.stlBinarni(k, 'stukove sablony - ' + d.jmeno) : KRAB.soubor3mf(k, d.nazev), app.jmeno('_' + d.jmeno + '.' + pr), typ);
      });
      el.appendChild(b);
    }
  }
  $('btnKalibrace').addEventListener('click', () => {
    if (!wasm) { Dialog.chyba('Geometrické jádro se ještě načítá.'); return; }
    try {
      const q = STUK.kopie(app.p); q.druh = 'kalibrace';
      const m = STUK.postav(wasm, q);
      app.stahni(KRAB.stlBinarni(STUK.kusy(m, q), 'stukove sablony - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
    } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); }
  });

  /* ---------- kusovník ---------- */
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = STUK.kusovnik(p, model), zn = { tisk: '🖨', nakup: '🛒', hmota: '🧱' };
    $('kusovnik').innerHTML = '<table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr</th><th class="c">Hmotnost / ks</th><th>Pozn.</th></tr></thead><tbody>'
      + r.map(x => `<tr><td>${zn[x.druh] || ''} ${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${esc(x.rozmer || '')}</td><td class="c">${x.g ? fmt(x.g, 1) + ' g' : ''}</td><td>${esc(x.pozn || '')}</td></tr>`).join('')
      + `</tbody></table><p class="napoveda">🖨 = tištěný díl, 🛒 = nakupovaná položka, 🧱 = hmota na tažení (typické – ověřit ${STUK.AKTUALIZACE}). Každý díl jde stáhnout zvlášť (Soubor → STL / 3MF – díl).</p>`;
  }

  /* ---------- výroba: šablona 1:1, obrysy ---------- */
  const nahStr = { i: 0 };
  const strany = () => VY.sablony(app.p, model.o, model, app.p.vyroba.format);
  function kresliSablonu() {
    const el = $('sablonaNahled');
    if (!model) { el.innerHTML = '<p class="napoveda">Šablona se ukáže po sestavení modelu.</p>'; return; }
    const s = strany();
    nahStr.i = Math.max(0, Math.min(nahStr.i, s.length - 1));
    el.innerHTML = PANTO_SAB.svgStrana(s[nahStr.i]);
    $('popStrana').textContent = `strana ${nahStr.i + 1} / ${s.length}`;
    $('napVyrobaTab').textContent = model.obrysy.length
      ? `Šablona 1:1 (${p.vyroba.format}, stran: ${s.length}) s kontrolním čtvercem 100 mm. Velké díly jsou na víc listů s přesahem 20 mm a lícovacími křížky. Obrysy DXF / SVG jsou pro laser, plotr nebo CNC (vrstvy REZ, VRTANI, POPIS).`
      : 'Kalibrační vzorek nemá šablonu k výřezu – vytiskněte ho.';
    const kroky = postup();
    $('postup').innerHTML = kroky.map(k => `<li>${esc(k)}</li>`).join('');
  }
  function postup() {
    const pr = o.pr;
    if (p.druh === 'linearni') return [
      `Přibijte lať ${fmt(p.sane.latSirka, 0)} × ${fmt(p.sane.latVyska, 0)} mm vodorovně ${fmt(p.sablona.dole + o.ts, 0)} mm pod spodní hranu budoucí lišty; zkontrolujte vodováhou.`,
      'Desku šablony nasaďte čepy do drážek saní, vzpěry a madlo do jejich drážek, slepte (nebo sešroubujte).',
    ].concat(o.vyp.tmax > 30 ? ['Silná místa vylehčete pletivem nebo hřebíky s drátem.'] : [], [
      `Podklad navlhčete, nahoďte jádro po vrstvách ≤ ${fmt(p.hmota.vrstva, 0)} mm.`,
      'Šablonu přitlačte ke stěně i k lati a táhněte plynule jedním směrem; přebytek před břitem stírejte.',
      `Po ${o.vyp.vrstvy} vrstvách dotáhněte jemnou hmotou (štuk) – 2 až 3 tahy, mezi nimi hranu šablony umyjte.`,
      'Konce u rohů dotvořte ručně, pokosy kontrolujte měrkou pokosu (druh Rohy a pokosy).',
    ]);
    if (p.druh === 'rotacni') return [
      `Do stropu v ose upevněte čep (příruba se 3 vruty) nebo hřebík Ø ${fmt(p.rotace.cep, 0)} mm.`,
      'Rameno šablony nasaďte pouzdrem na čep, zkuste otočit naprázdno – břit nesmí drhnout o strop.',
      `Nahazujte hmotu po vrstvách ≤ ${fmt(p.hmota.vrstva, 0)} mm a otáčejte šablonou stále stejným směrem.`,
      'Dotáhněte jemnou hmotou, šablonu sundejte z čepu a otvor uprostřed zatřete.',
    ];
    if (p.druh === 'pokos') return [
      pr.kout ? 'Lištu vložte do koryta obráceně – plochou ke stropu na dno, plochou ke stěně k zadní stěně.' : 'Lištu vložte do koryta zády na dno.',
      `Řez veďte drážkou pod ${fmt(o.uhelRezu, 1)}° jemnou pilkou; pro protější kus použijte druhou šikmou drážku.`,
      'Řez zkontrolujte měrkou pokosu (negativ protaženého profilu) a spoj dotvořte štukem.',
    ];
    if (p.druh === 'kontrola') return ['Negativ přiložte k liště kolmo k podkladu – mezera všude stejná = profil sedí.', 'Pozitivem zkontrolujte břit nové šablony nebo odlitek.', 'Opravu staré římsy dotáhněte ručně a znovu přiložte měrku.'];
    return ['Vytiskněte hřebínek a zkušební destičku stejným nastavením jako šablonu.', 'Destičku zkoušejte v zářezech 1–5 (podle teček), desku v drážkách – vyberte nejtěsnější, která jde.', 'Hodnoty zapište do Vůle břitu a Vůle drážek saní.'];
  }
  $('btnStrPred').addEventListener('click', () => { nahStr.i = Math.max(0, nahStr.i - 1); kresliSablonu(); });
  $('btnStrDal').addEventListener('click', () => { nahStr.i++; kresliSablonu(); });
  document.querySelector('[data-zalozka="vyroba"]').addEventListener('click', () => setTimeout(kresliSablonu, 0));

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
  async function pdfStran(str, pripona) {
    if (!lzeExport()) return;
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = PANTO_SAB.pdfStranky(window.jspdf.jsPDF, str, { pismo, nazev: app.p.nazev || 'Štuková šablona' });
      app.stahni(doc.output('blob'), app.jmeno(pripona), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const sablonaPdf = () => { if (lzeExport()) { if (!model.obrysy.length) { Dialog.info('Kalibrační vzorek nemá šablonu k výřezu – vytiskněte ho.'); return; } pdfStran(strany(), `_sablona_${app.p.vyroba.format}.pdf`); } };
  const sablonaSvg = () => { if (lzeExport()) { const s = strany(); const i = Math.max(0, Math.min(nahStr.i, s.length - 1)); app.stahni(PANTO_SAB.svgStrana(s[i]), app.jmeno(`_sablona_${i + 1}.svg`), 'image/svg+xml'); } };
  const obrysyDxf = () => { if (lzeExport()) { if (!model.obrysy.length) { Dialog.info('Tento druh nemá ploché díly k výřezu.'); return; } app.stahni(VY.dxfObrysy(model), app.jmeno('_obrysy.dxf'), 'application/dxf'); } };
  for (const id of ['btnSablonaPdf', 'btnSablonaPdf2']) $(id).addEventListener('click', sablonaPdf);
  for (const id of ['btnSablonaSvg', 'btnSablonaSvg2']) $(id).addEventListener('click', sablonaSvg);
  for (const id of ['btnObrysyDxf', 'btnObrysyDxf2']) $(id).addEventListener('click', obrysyDxf);
  $('btnObrysySvg').addEventListener('click', () => { if (lzeExport()) app.stahni(VY.svgObrysy(model), app.jmeno('_obrysy.svg'), 'image/svg+xml'); });
  $('btnProfilDxf').addEventListener('click', () => { if (o) app.stahni(VY.dxfProfil(o), app.jmeno('_profil.dxf'), 'application/dxf'); });
  $('btnProfilSvg').addEventListener('click', () => { if (o) app.stahni(VY.svgProfilSoubor(o), app.jmeno('_profil.svg'), 'image/svg+xml'); });

  /* ---------- výkres ---------- */
  const vykresTed = () => VY.vykres(app.p, model ? Object.assign({}, o, { obrysDesky: model.o.obrysDesky }) : o, model, { datum: new Date().toLocaleDateString('cs-CZ') });
  function kresliVykres() { $('vykresObsah').innerHTML = o && p.druh !== 'kalibrace' ? PANTO_SAB.svgStrana(vykresTed()) : '<p class="napoveda">Kalibrační vzorek nemá výkres profilu.</p>'; }
  const vykresSvg = () => { if (o && app.p.druh !== 'kalibrace') app.stahni(PANTO_SAB.svgStrana(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml'); };
  const vykresPdf = () => { if (app.p.druh !== 'kalibrace') pdfStran([vykresTed()], '_vykres.pdf'); };
  for (const id of ['btnVykresPdf', 'btnVykresPdf2']) $(id).addEventListener('click', vykresPdf);
  for (const id of ['btnVykresSvg', 'btnVykresSvg2']) $(id).addEventListener('click', vykresSvg);
  $('btnVykres').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && stavZobr.rezim === 'tisk'); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tOkoli', h => nahled.prepni('okoli', h), true);
  app.prepinac('tTisk', h => {
    if (h) { stavZobr.rezim = 'tisk'; stopAnim(); }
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
  window.STUK_UI = { get p() { return app.p; }, get model() { return model; }, get o() { return o; }, get sest() { return sest; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim, kresliProfil, anim };
})();
