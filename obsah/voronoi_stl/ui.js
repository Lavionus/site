/* Voronoi síť – ovládání stránky nad gen3d/aplikace.js.
   Výpočet běží ve voronoi_stl/worker.js (když worker nejde, v hlavním vlákně); počítá se vždy jen poslední zadání.
   Načtený soubor se drží v paměti a v IndexedDB webapp_voronoi_stl (jen poslední), v nastavení je jen „zdroj: soubor“. */
/* global VORO, VOROP, KNOF_NAHLED, KRAB, G3D, Dialog, TrubkyGui, I18N, POVRCH */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), fmt = VORO.fmt, esc = G3D.esc;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const tr = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const MAX_SOUBOR = 200e6;
  let model = null, chyba = '', soubor = null, idSouboru = 0, zakladni = null, zakladniKlic = '', puvodni = false, novyPohled = true, obsluhaBezi = false;
  const nahled = KNOF_NAHLED.vytvorNahled($('platno'), { drzPohled: true });
  $('f_material').innerHTML = Object.entries(VORO.MATERIALY).map(([k, m]) => `<option value="${k}">${esc(m.nazev)}</option>`).join('');

  const app = G3D.aplikace({
    typ: 'voronoi_stl', nazev: 'Voronoi síť', klic: 'webapp_voronoi_stl', soubor: 'voronoi',
    normalizuj: VORO.normalizuj, vychozi: () => VORO.VYCHOZI, popis: VORO.popis, hlasitOriznuti: true,
    viditelnost: () => viditelnost(), prepocitej: () => prepocitej(), zpozdeni: 150,
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportuj('stl'),
    doModelare: async () => (await lze() ? { data: KRAB.soubor3mf([kus()], app.p.nazev || 'Voronoi síť'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', p: 'tPrevisy', l: 'tPravitka', o: 'tPuvodni', n: 'btnJinak' },
    zmenaTematu: () => zobraz(),
  });

  /* ---------- načtený soubor (poslední zůstává v IndexedDB) ---------- */
  const DB = 'webapp_voronoi_stl';
  function db(rezim, f) {
    return new Promise((ok, zle) => {
      const o = indexedDB.open(DB, 1);
      o.onupgradeneeded = () => o.result.createObjectStore('model');
      o.onerror = () => zle(o.error);
      o.onsuccess = () => { const d = o.result, t = d.transaction('model', rezim), r = f(t.objectStore('model')); t.oncomplete = () => { d.close(); ok(r.result); }; t.onerror = () => { d.close(); zle(t.error); }; };
    });
  }
  async function rozeber(nazev, buf) {
    if (typeof POVRCH === 'undefined') await G3D.nactiSkript('povrch3d/jadro.js');
    const poz = await window.POVRCH.nactiSoubor(nazev, buf);
    if (!poz || poz.length < 9) throw new Error('V souboru nejsou žádné trojúhelníky.');
    return { nazev, poz: poz instanceof Float32Array ? poz : new Float32Array(poz) };
  }
  async function nactiModel(f) {
    if (!f) return;
    if (!/\.(stl|obj|3mf)$/i.test(f.name)) { Dialog.chyba('Podporované formáty jsou STL, OBJ a 3MF.'); return; }
    if (f.size > MAX_SOUBOR) { Dialog.chyba('Soubor je větší než 200 MB – nejdřív model zjednodušte.'); return; }
    stav('Čtu model…');
    try {
      const buf = await f.arrayBuffer(), s = await rozeber(f.name, buf);
      const P = VOROP.priprav(s.poz, {}), r = VOROP.rozbor(P);
      if (!(r.plocha > 0)) throw new Error('Model nemá žádnou plochu.');
      s.rozmery = [r.obal[3] - r.obal[0], r.obal[4] - r.obal[1], r.obal[5]]; s.troj = r.trojuhelniku;
      soubor = s; idSouboru++; zakladni = null; novyPohled = true;
      app.zmen(q => { q.zdroj = 'soubor'; q.vstup = G3D.kopie(VORO.VYCHOZI.vstup); q.rezDole = 0; q.rezNahore = 0; Object.assign(q, VORO.navrhSite(r.plocha)); });
      app.naplnFormular(); app.prepocitej();
      db('readwrite', x => x.put({ nazev: f.name, buf }, 'posledni')).catch(() => { /* bez úložiště – model platí do zavření stránky */ });
    } catch (e) { stav(chyba); Dialog.chyba('Model se nepodařilo načíst: ' + (e && e.message || e)); }
  }
  async function obnovModel() {
    try {
      const z = await db('readonly', x => x.get('posledni'));
      if (!z || soubor) return;
      const s = await rozeber(z.nazev, z.buf), P = VOROP.priprav(s.poz, {}), b = VOROP.obal(P);
      s.rozmery = [b[3] - b[0], b[4] - b[1], b[5]]; s.troj = P.length / 9;
      if (soubor) return;
      soubor = s; idSouboru++;
    } catch (e) { /* bez úložiště nebo poškozený záznam */ }
  }
  const vyberSoubor = () => $('souborModel').click();
  $('btnModel').addEventListener('click', vyberSoubor); $('btnModel2').addEventListener('click', vyberSoubor);
  $('souborModel').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; nactiModel(f); });
  const kont = $('canvas-container');
  for (const u of ['dragenter', 'dragover']) document.addEventListener(u, e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); kont.classList.add('pretazeni'); } });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) kont.classList.remove('pretazeni'); });
  document.addEventListener('drop', e => { kont.classList.remove('pretazeni'); if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); nactiModel(e.dataTransfer.files[0]); } });

  /* ---------- formulář ---------- */
  document.querySelectorAll('#paletaZdroje button').forEach(b => b.addEventListener('click', () => {
    const z = b.dataset.zdroj;
    if (z === 'soubor' && !soubor) { vyberSoubor(); return; }
    if (z === app.p.zdroj) { if (z === 'soubor') vyberSoubor(); return; }
    novyPohled = true;
    app.zmen(q => { q.zdroj = z; }); app.naplnFormular();
  }));
  document.querySelectorAll('#paletaRezimu button').forEach(b => b.addEventListener('click', () => {
    app.zmen(q => { q.rezim = b.dataset.druh; if (q.rezim === 'relief') for (const k of ['dole', 'nahore']) if (q[k] === 'otevrene') q[k] = 'plne'; }); app.naplnFormular();
  }));
  $('btnJinak').addEventListener('click', () => { app.zmen(q => { q.seed = (q.seed + 1) % 1000000; }, 'seed'); app.naplnFormular(); });
  for (const v of VORO.PREDVOLBY) {
    const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
    b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
    b.addEventListener('click', () => { app.zmen(q => Object.assign(q, v.z)); app.naplnFormular(); });
    $('seznamPredvoleb').appendChild(b);
  }
  function viditelnost() {
    const p = app.p, vl = p.zdroj === 'soubor';
    document.querySelectorAll('#paletaZdroje button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.zdroj === p.zdroj)));
    document.querySelectorAll('#paletaRezimu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.druh === p.rezim)));
    document.querySelectorAll('[data-jen]').forEach(e => { e.hidden = (e.dataset.jen === 'soubor') !== vl; });
    document.querySelectorAll('[data-rez]').forEach(e => { e.hidden = e.dataset.rez !== p.rezim; });
    for (const id of ['f_kd', 'f_kn']) { const o = $(id).querySelector('[value="otevrene"]'); o.disabled = o.hidden = p.rezim === 'relief' && $(id).value !== 'otevrene'; }
    $('f_kpd').disabled = p.dole === 'vzor'; $('f_kpn').disabled = p.nahore === 'vzor';
    $('kartaSouboru').innerHTML = soubor ? `<b data-i18n="ne">${esc(soubor.nazev)}</b><br>${soubor.rozmery.map(x => fmt(x, 1)).join(' × ')} · ${soubor.troj.toLocaleString('cs-CZ')} ${esc(tr('trojúhelníků'))}` : esc(tr('Zatím není načtený žádný model.'));
    $('napKonce').textContent = p.rezim === 'skorepina' ? 'Otevřený konec má vždy pevný okraj aspoň v šířce žebra.' : p.rezim === 'sit' ? 'Plný konec přidá rovnou desku, otevřený jen tyčku po obvodu.' : 'Plný konec zůstane bez vzoru.';
    $('napZebra').textContent = p.rezim === 'skorepina' ? 'Tloušťka jde od povrchu dovnitř, vnější rozměr modelu zůstává.' : p.rezim === 'sit' ? 'Tyčky mají kruhový průřez o zadané šířce.' : 'Vzor se zapustí dovnitř, vnější rozměr modelu zůstává.';
    TrubkyGui.souhrn('sModel', vl ? (soubor ? soubor.nazev : tr('bez souboru')) : `${fmt(p.tvar.sirka, 0)} × ${fmt(p.tvar.vyska, 0)} mm`, true);
    const K = { plne: 'plný', otevrene: 'otevřený', vzor: 'se vzorem' };
    TrubkyGui.souhrn('sKonce', `${tr(K[p.dole])} / ${tr(K[p.nahore])}`, true);
    TrubkyGui.souhrn('sBunky', `${fmt(p.bunka, 1)} mm`, true);
    TrubkyGui.souhrn('sZebra', `${fmt(p.sirka, 1)} × ${fmt(p.rezim === 'relief' ? p.hloubka : p.rezim === 'sit' ? p.sirka : p.tloustka, 1)} mm`, true);
    TrubkyGui.souhrn('sTisk', `${VORO.MATERIALY[p.tisk.material].nazev}${p.tisk.jemne ? ' · ' + tr('jemná síť') : ''}`, true);
  }

  /* ---------- výpočet ---------- */
  let worker = null, bezi = null, ceka = null, cislo = 0, predano = '', bezWorkeru = false;
  const pametHlavni = {};
  function stav(t, zle) { const e = $('stav3d'); e.textContent = t || ''; e.classList.toggle('chyba', !!zle); }
  function prubeh(x) { $('pocita').hidden = x == null; if (x != null) $('pocita').firstElementChild.style.width = Math.round(x * 100) + '%'; }
  function zahodWorker() { if (worker) worker.terminate(); worker = null; predano = ''; bezi = null; }
  function vstup() {
    const p = app.p, k = VORO.klicModelu(p, idSouboru);
    if (k !== zakladniKlic || !zakladni) {
      const surove = p.zdroj === 'soubor' ? soubor.poz : VOROP.tvar(p.zdroj, p.tvar.sirka, p.tvar.vyska);
      let P = VOROP.priprav(surove, p.zdroj === 'soubor' ? { nahoru: p.vstup.nahoru, vyska: p.vstup.vyska } : {});
      if (p.zdroj === 'soubor' && !p.vstup.vyska && p.vstup.jednotky !== 1) P = P.map(x => x * p.vstup.jednotky);
      zakladni = P; zakladniKlic = k;
    }
    return { P: zakladni, k };
  }
  function prepocitej() {
    const p = app.p;
    if (p.zdroj === 'soubor' && !soubor) {
      if (!obsluhaBezi) return;   // při startu se poslední soubor teprve čte z úložiště
      zahodWorker(); ceka = null; prubeh(null); model = null; chyba = 'Vyberte soubor s modelem (STL, OBJ, 3MF) nebo hotový tvar.';
      hotovo(); return;
    }
    let v;
    try { v = vstup(); } catch (e) { model = null; chyba = e.message; hotovo(); return; }
    ceka = { id: ++cislo, P: v.P, k: v.k, q: VORO.vstupVypoctu(p) };
    if (bezi && Date.now() - bezi.od > 1500) zahodWorker();   // dlouhý výpočet už zastaralého zadání nedopočítávat
    spust();
  }
  function spust() {
    if (bezi || !ceka) return;
    const z = ceka; ceka = null; bezi = { id: z.id, od: Date.now(), z };
    prubeh(0.01); stav('Počítám…');
    if (bezWorkeru) { setTimeout(() => vHlavnim(z), 30); return; }
    if (!worker) {
      try { worker = new Worker('voronoi_stl/worker.js'); } catch (e) { bezWorkeru = true; vHlavnim(z); return; }
      const tento = worker;
      worker.onmessage = e => { if (tento === worker) zprava(e.data); };
      worker.onerror = () => { if (tento !== worker) return; const b = bezi; zahodWorker(); bezWorkeru = true; if (b) { bezi = b; vHlavnim(b.z); } };
    }
    const zprav = { id: z.id, klicModelu: z.k, q: z.q };
    if (predano !== z.k) { zprav.poz = z.P; predano = z.k; }
    worker.postMessage(zprav);
  }
  async function vHlavnim(z) {
    try { const w = await app.manifold(); zprava({ id: z.id, r: VOROP.postav(w, z.P, z.q, { pamet: pametHlavni }) }); }
    catch (e) { zprava({ id: z.id, chyba: e && e.message || String(e) }); }
  }
  function zprava(d) {
    if (!bezi || d.id !== bezi.id) return;
    if (d.postup != null) { prubeh(d.postup); stav(d.text); return; }
    bezi = null;
    if (ceka) { spust(); return; }
    prubeh(null);
    model = d.r || null; chyba = d.chyba || '';
    hotovo();
  }
  const rozmeryVstupu = () => { if (!zakladni) return null; const b = VOROP.obal(zakladni); return [b[3] - b[0], b[4] - b[1], b[5]]; };
  function hotovo() {
    stav(chyba, !!chyba);
    zobraz();
    app.hlaseni(VORO.kontroly(app.p, model, rozmeryVstupu()), { chybaStavby: chyba, boxy: ['boxModel', 'boxSit'] });
    vypis();
    const c = cekatele; cekatele = []; c.forEach(f => f());
  }
  const kus = () => ({ poz: model.poz, idx: model.idx, nazev: 'Voronoi síť', jmeno: 'voronoi', barva: '#4F86D9', objem: model.objem });
  function zobraz() {
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'), 0.5);
    const dily = [];
    if (model) dily.push(kus());
    if (puvodni && zakladni) {
      const z = model ? model.z0 : 0, P = Float32Array.from(zakladni);
      if (z) for (let i = 2; i < P.length; i += 3) P[i] -= z;
      const I = new Uint32Array(P.length / 3); for (let i = 0; i < I.length; i++) I[i] = i;
      dily.push({ poz: P, idx: I, barva: '#E0A040', kryti: 0.22, duch: true });
    }
    nahled.nastav(dily.length ? dily : null, { tisk: true, novyPohled, uhel: app.p.tisk.uhel });
    if (dily.length) novyPohled = false;
    $('legPrevisy').hidden = !nahled.stav.previsy;
  }
  function vypis() {
    const p = app.p, D = G3D.dlazdice, el = $('vVysledky');
    if (!model) { el.innerHTML = D('Model', '–', esc(tr(chyba || 'Počítám…'))); $('karta3d').innerHTML = ''; return; }
    const b = VOROP.obal(model.poz), od = VORO.odhad(p, model), S = KRAB.kontrolaSite(model.poz, model.idx), pr = G3D.rozborTisku(model, p.tisk.uhel);
    const roz = `${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)} mm`, cas = od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h';
    el.innerHTML = D('Rozměry', roz, 'šířka × hloubka × výška')
      + D('Buněk', String(model.bunek), p.rezim === 'sit' ? 'uvnitř modelu' : 'po celém povrchu')
      + D('Hmotnost', `≈ ${fmt(od.g, 0)} g`, `${esc(od.material)}, ${fmt(od.metru, 1)} m filamentu`)
      + D('Materiálu', `${fmt(100 * model.objem / Math.max(1e-9, model.vstup.objem), 0)} %`, `objemu plného modelu, ${fmt(model.objem / 1000, 1)} cm³`)
      + D('Doba tisku', `≈ ${cas}`, 'hrubý odhad')
      + D('Převisy', `${fmt(pr.previs / 100, 1)} cm²`, `strmější než ${fmt(p.tisk.uhel, 0)}° od svislice`)
      + D('Síť', S.uzavrena ? '✔ uzavřená' : '✖ neuzavřená', `${(model.idx.length / 3).toLocaleString('cs-CZ')} trojúhelníků, krok ${fmt(model.krok, 2)} mm`, S.uzavrena ? 'ok-t' : 'chyba-t')
      + D('Výpočet', `${fmt(model.cas / 1000, 1)} s`, `kusů: ${model.kusu}`);
    $('karta3d').innerHTML = `<b>${roz}</b><br>≈ <b>${fmt(od.g, 0)}</b> g · ${esc(tr('buněk'))} <b>${model.bunek}</b>`;
  }

  /* ---------- export ---------- */
  let cekatele = [];
  /** Export klepnutý během výpočtu počká na hotovou síť. */
  async function lze() {
    if (bezi || ceka) { stav('Počítám… soubor se uloží hned potom.'); await new Promise(f => cekatele.push(f)); }
    if (!model) { Dialog.chyba(chyba || 'Geometrické jádro se ještě načítá.'); return false; }
    return true;
  }
  async function exportuj(co) {
    if (!await lze()) return;
    if (co === 'stl') app.stahni(KRAB.stlBinarni([kus()], 'voronoi'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf([kus()], app.p.nazev || 'Voronoi síť'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportuj('stl'));
  $('btn3mf').addEventListener('click', () => exportuj('3mf'));

  TrubkyGui.pripoj({ klic: 'webapp_voronoi_stl_gui', pohled: j => nahled.pohled(j) });
  app.prepinac('tRez', h => nahled.prepni('rez', h));
  app.prepinac('tHrany', h => nahled.prepni('hrany', h), true);
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !h; }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tPuvodni', h => { puvodni = h; if (model) zobraz(); });

  /* ---------- start ---------- */
  (async () => {
    await app.start();
    if (app.p.zdroj === 'soubor') stav('Čtu poslední model…');
    await obnovModel();
    obsluhaBezi = true;
    viditelnost();
    if (app.p.zdroj === 'soubor') prepocitej();
  })();
  window.VORO_UI = { get p() { return app.p; }, get model() { return model; }, get pracuje() { return !!(bezi || ceka); }, get chyba() { return chyba; }, app, nahled, nactiModel };
})();
