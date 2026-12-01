/* Sliceform generátor – ovládání stránky nad gen3d/aplikace.js:
   model (ukázka / STL / OBJ v IndexedDB), výpočet ve workeru, 3D sestava ↔ řezný plán, výběr dílu v obou,
   výsledky, kusovník, návod, exporty (SVG, DXF, PDF, PNG, STL, 3MF). */
/* global SLF, SLF_VYSTUP, SLF_MODELY, SLF_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const S = SLF, VY = SLF_VYSTUP, fmt = S.fmt, esc = G3D.esc;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const nahled = SLF_NAHLED.vytvor($('platno'));
  let vysl = null, chybaStavby = '', rezim = 'sestava', vybrany = null, infoModelu = null, sitInfo = null;
  let soubor = null;          // vlastní model {jmeno, data: ArrayBuffer}
  let nactenyZdroj = '';      // co je načtené ve výpočtu (ukázka nebo soubor)
  let planZastaraly = true;
  const NAZVY_SAD = { A: 'sada A – drážky shora', B: 'sada B – drážky zdola', S: 'páteř – drážky zdola', R: 'radiální pláty', P: 'prstence', N: 'náboje', V: 'vrstvy' };

  /* ---------- IndexedDB: vlastní model ---------- */
  const IDB = {
    db: null,
    otevri() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((ok, chyba) => {
        let r;
        try { r = indexedDB.open('webapp_sliceform', 1); } catch (e) { chyba(e); return; }
        r.onupgradeneeded = () => r.result.createObjectStore('modely');
        r.onsuccess = () => { this.db = r.result; ok(this.db); };
        r.onerror = () => chyba(r.error);
      });
    },
    async uloz(z) { const db = await this.otevri(); return new Promise((ok, ch) => { const t = db.transaction('modely', 'readwrite'); t.objectStore('modely').put(z, 'aktualni'); t.oncomplete = () => ok(); t.onerror = () => ch(t.error); }); },
    async nacti() { const db = await this.otevri(); return new Promise((ok, ch) => { const t = db.transaction('modely', 'readonly'), r = t.objectStore('modely').get('aktualni'); r.onsuccess = () => ok(r.result || null); r.onerror = () => ch(r.error); }); },
  };

  /* ---------- výpočet: worker, nebo v hlavním vlákně (file://) ---------- */
  const pocitadlo = (() => {
    let w = null, citac = 0;
    const cekaji = new Map();
    try { if (location.protocol !== 'file:' && window.Worker) w = new Worker('sliceform/worker.js'); } catch (e) { w = null; }
    if (w) {
      w.onmessage = e => { const z = e.data, c = cekaji.get(z.id); if (!c) return; cekaji.delete(z.id); if (z.typ === 'chyba') c.chyba(new Error(z.text)); else c.ok(z); };
      w.onerror = e => { for (const c of cekaji.values()) c.chyba(new Error(e.message || 'chyba workeru')); cekaji.clear(); };
    }
    const posli = z => new Promise((ok, chyba) => { z.id = ++citac; cekaji.set(z.id, { ok, chyba }); w.postMessage(z); });
    // náhrada bez workeru
    let zaklad = null, prip = null, klic = '';
    return {
      async model(zdroj, data, jmeno) {
        if (w) return (await posli({ typ: 'model', zdroj, data, jmeno })).info;
        if (zdroj === 'soubor' && !window.PAPERCRAFT) await G3D.nactiSkript('papercraft/jadro.js');
        zaklad = zdroj === 'soubor' ? SLF_MODELY.nactiSoubor(data, jmeno) : SLF_MODELY.ukazka(zdroj); klic = '';
        return Object.assign(SLF_MODELY.rozborSite(zaklad), { nazev: zaklad.nazev, otoceno: zaklad.otoceno || 0 });
      },
      async vypocet(p) {
        if (w) return posli({ typ: 'vypocet', p });
        const m = p.model, k = JSON.stringify([m.velikost, m.rozmer, m.rotX, m.rotY, m.rotZ]);
        const nova = k !== klic;
        if (nova) { prip = SLF_MODELY.priprav(zaklad, m); klic = k; }
        return { v: S.vypocet(prip, p), sit: nova ? { poz: prip.poz, idx: prip.idx, box: prip.box, objem: SLF_MODELY.objem(prip) } : null };
      },
    };
  })();

  /* ---------- aplikace gen3d ---------- */
  const b64 = buf => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
  const zB64 = t => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
  const app = G3D.aplikace({
    typ: 'sliceform', nazev: 'Sliceform', klic: 'webapp_sliceform', soubor: 'sliceform', zive: true,
    normalizuj: S.normalizuj, vychozi: () => S.normalizuj({}).p, popis: S.popis,
    ulozProjekt: q => S.ulozProjekt(q, q.model.zdroj === 'soubor' && soubor && soubor.data.byteLength < 25e6 ? { jmeno: soubor.jmeno, data: b64(soubor.data) } : null),
    nactiProjekt: text => {
      const r = S.nactiProjekt(text);
      if (r.model && r.model.data) {
        soubor = { jmeno: r.model.jmeno || 'model.stl', data: zB64(r.model.data) };
        nactenyZdroj = '';
        IDB.uloz({ jmeno: soubor.jmeno, data: soubor.data, cas: Date.now() }).catch(() => {});
      }
      return { p: r.p, hlaseni: r.hlaseni };
    },
    predNaplnenim: () => naplnVyber(),
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(), zpozdeni: 180,
    png: () => nahled.png(), pohled: j => pohledUI(j),
    exportStl: () => exportSestavy('stl'),
    doModelare: () => (nahled.pocet ? { data: KRAB.soubor3mf(nahled.dilyExport(), app.p.nazev || 'Sliceform'), pripona: '.3mf' } : null),
    zkratky: { m: 'tTisk', h: 'tHrany', o: 'tModel', r: 'tRez', l: 'tPravitka' },
    zmenaTematu: () => { barvyTematu(); },
  });

  /* ---------- formulář ---------- */
  let vyberyNaplneny = false;
  function naplnVyber() {
    if (vyberyNaplneny) return;
    vyberyNaplneny = true;
    $('f_mat').innerHTML = Object.entries(S.MATERIALY).map(([k, m]) => `<option value="${k}">${esc(m.nazev)}</option>`).join('');
    $('f_fmt').innerHTML = Object.entries(S.FORMATY).map(([k, f]) => `<option value="${k}">${esc(f.nazev)}</option>`).join('');
    $('datumMat').textContent = `typické ${S.DATUM_MATERIALU} – ověřit měřením`;
  }
  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    const p = app.p;
    document.querySelectorAll('[data-druh]').forEach(el => { el.hidden = !seznam(el.dataset.druh).includes(p.druh); });
    document.querySelectorAll('[data-rezim]').forEach(el => { if (el.closest('.rezimy')) return; el.hidden = el.dataset.rezim !== p.mrizka.rezim; });
    document.querySelectorAll('[data-prezim]').forEach(el => { el.hidden = el.dataset.prezim !== p.pater.rezim; });
    document.querySelectorAll('[data-spoj]').forEach(el => { el.hidden = el.dataset.spoj !== p.radial.spoj; });
    document.querySelectorAll('[data-pspoj]').forEach(el => { el.hidden = el.dataset.pspoj !== p.pater.spoj; });
    document.querySelectorAll('[data-laser]').forEach(el => { el.hidden = p.mat.rezani !== 'laser'; });
    document.querySelectorAll('[data-gramaz]').forEach(el => { el.hidden = (p.mat.gramaz > 0) !== (el.dataset.gramaz === '1'); });
    document.querySelectorAll('[data-vlastni]').forEach(el => { el.hidden = p.plan.format !== 'vlastni'; });
    document.querySelectorAll('[data-mustek]').forEach(el => { el.hidden = p.drazky.ostruvky !== 'mustek'; });
    document.querySelectorAll('#paletaDruhu [data-dlazdice], #seznamDruhu [data-druh-pv]').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.dlazdice || b.dataset.druhPv) === p.druh)));
    $('lPrstence').textContent = p.radial.spoj === 'sloupek' ? 'Nábojů' : 'Prstenců';
    $('lPocetPater').textContent = p.pater.spoj === 'tyce' ? 'Tyčí' : 'Páteří';
    $('f_zdroj').value = p.model.zdroj;
    $('f_mat').value = p.mat.druh;
    const m = S.MATERIALY[p.mat.druh];
    $('napMat').textContent = p.mat.druh === 'vlastni' ? 'Zadejte změřenou tloušťku, vůli a u laseru šířku řezu (zkušební řez).'
      : `${m.nazev}: jmenovitě ${fmt(m.tl, 2)} mm, vůle ${fmt(m.vule, 2)} mm${m.rezani === 'laser' ? `, kerf ${fmt(m.kerf, 2)} mm` : ''} – typické hodnoty (${S.DATUM_MATERIALU}), skutečnou tloušťku změřte posuvkou.`;
  }
  // druh: dlaždice + předvolby
  document.querySelectorAll('#paletaDruhu [data-dlazdice]').forEach(b => b.addEventListener('click', () => app.zmen(q => { q.druh = b.dataset.dlazdice; })));
  $('seznamDruhu').innerHTML = Object.entries(S.DRUHY).map(([k, d]) => `<button class="pol" role="menuitemradio" data-druh-pv="${k}" aria-pressed="false">${d.znak} ${esc(d.nazev)}</button>`).join('');
  $('seznamDruhu').addEventListener('click', e => { const b = e.target.closest('[data-druh-pv]'); if (b) app.zmen(q => { q.druh = b.dataset.druhPv; }); });
  $('seznamPredvoleb').innerHTML = Object.entries(S.PREDVOLBY).map(([k, d]) => `<button class="pol" role="menuitem" data-pv="${k}">${esc(d.nazev)}</button>`).join('');
  $('seznamPredvoleb').addEventListener('click', e => { const b = e.target.closest('[data-pv]'); if (b) app.nahrad(S.predvolba(b.dataset.pv, app.p)); });
  // materiál: s výběrem se nastaví typická tloušťka, vůle, kerf a nejmenší materiál
  $('f_mat').addEventListener('change', e => {
    const id = e.target.value;
    app.zmen(q => { Object.assign(q.mat, S.materialZmeny(id)); q.drazky.minMat = S.MATERIALY[id].minMat; });
    app.naplnFormular();
  });
  // model
  $('f_zdroj').addEventListener('change', e => {
    const z = e.target.value;
    if (z === 'soubor' && !soubor) { e.target.value = app.p.model.zdroj; $('souborModelu').click(); return; }
    app.zmen(q => { q.model.zdroj = z; });
  });
  document.querySelectorAll('[data-rot]').forEach(b => b.addEventListener('click', () => app.zmen(q => { const k = b.dataset.rot; q.model[k] = ((q.model[k] + 90) % 360 + 360) % 360; })));
  for (const id of ['btnModel', 'btnModel2']) $(id).addEventListener('click', () => $('souborModelu').click());
  $('souborModelu').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await nactiModel(f); });
  addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.items || []].some(i => i.kind === 'file')) e.preventDefault(); });
  addEventListener('drop', async e => {
    const f = e.dataTransfer && e.dataTransfer.files[0];
    if (!f) return;
    e.preventDefault();
    if (/\.json$/i.test(f.name)) { try { const r = app.nactiProjekt(await f.text()); app.nahrad(r.p); Dialog.info('Projekt načten.'); } catch (err) { Dialog.chyba(err.message); } return; }
    await nactiModel(f);
  });
  async function nactiModel(f) {
    if (!/\.(stl|obj)$/i.test(f.name)) { Dialog.chyba('Podporované jsou soubory STL (binární i textové) a OBJ.'); return; }
    if (f.size > 200e6) { Dialog.chyba(`Soubor má ${fmt(f.size / 1e6, 0)} MB – největší povolená velikost je 200 MB.`); return; }
    const data = await f.arrayBuffer();
    soubor = { jmeno: f.name, data };
    nactenyZdroj = '';
    try { await IDB.uloz({ jmeno: f.name, data, cas: Date.now() }); } catch (e) { /* bez IndexedDB (soukromé okno) – model jen do zavření stránky */ }
    const jm = f.name.replace(/\.[^.]+$/, '');
    app.zmen(q => { q.model.zdroj = 'soubor'; q.model.soubor = f.name; if (!q.nazev) q.nazev = jm; });
    app.naplnFormular();
    if (nactenyZdroj === '') prepocitej();   // stejný zdroj „soubor“ – zmen() nic nezměnilo, přesto načíst
  }

  function pohledUI(j) { if (rezim === 'plan') $('tTisk').click(); nahled.pohled(j); }

  /* ---------- přepočet ---------- */
  let bezi = false, cekajici = false, novyPohled = false;
  async function prepocitej() {
    if (bezi) { cekajici = true; return; }
    bezi = true;
    const st = $('stav3d');
    try {
      do {
        cekajici = false;
        const p = app.p;
        if (p.model.zdroj === 'soubor' && !soubor) break;   // vlastní model se teprve načítá z IndexedDB
        const zdroj = p.model.zdroj === 'soubor' ? 'soubor:' + (soubor ? soubor.jmeno + soubor.data.byteLength : '') : p.model.zdroj;
        if (zdroj !== nactenyZdroj) {
          st.textContent = p.model.zdroj === 'soubor' ? 'Načítám model…' : 'Počítám model…'; st.classList.remove('chyba');
          infoModelu = await pocitadlo.model(p.model.zdroj === 'soubor' ? 'soubor' : p.model.zdroj, p.model.zdroj === 'soubor' ? soubor.data : null, soubor && soubor.jmeno);
          nactenyZdroj = zdroj;
        }
        const casovac = setTimeout(() => { st.textContent = 'Počítám pláty…'; st.classList.remove('chyba'); }, 250);
        const r = await pocitadlo.vypocet(app.p);
        clearTimeout(casovac);
        if (cekajici) continue;
        vysl = r.v;
        novyPohled = !!r.sit && !!sitInfo;   // jiný model / velikost / otočení → pohled znovu na celý model
        if (r.sit) sitInfo = r.sit;
        chybaStavby = '';
      } while (cekajici);
    } catch (e) {
      chybaStavby = 'Pláty nejde spočítat: ' + (e && e.message || e);
      vysl = null;
    }
    bezi = false;
    st.textContent = chybaStavby; st.classList.toggle('chyba', !!chybaStavby);
    zobraz();
  }
  function zobraz() {
    barvyTematu(true);
    nahled.nastav(vysl, sitInfo, { novyPohled });
    novyPohled = false;
    if (vybrany && (!vysl || !vysl.dily.some(d => d.id === vybrany))) vybrany = null;
    planZastaraly = true;
    if (rezim === 'plan') vykresliPlan();
    app.hlaseni(vysl ? vysl.hlaseni : [], { chybaStavby, boxy: ['boxPlaty', 'boxMaterial'] });
    vypisVysledky(); vypisKusovnik(); vypisNavod(); souhrny(); legenda();
    nahled.postup(Number($('rozsahSestaveni').value) / 100);
    popisSestaveni();
    vyber(vybrany);
    vypocetu++;
  }
  let vypocetu = 0;
  // pro testy a ladění
  window.SLF_UI = { get vysl() { return vysl; }, get vypocetu() { return vypocetu; }, get vybrany() { return vybrany; }, vyber, get rezim() { return rezim; } };
  function barvyTematu(bezPrekresleni) {
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    if (!bezPrekresleni) nahled.prekresli();
  }

  /* ---------- výsledky ---------- */
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  function vypisVysledky() {
    const el = $('vVysledky');
    if (!vysl) { el.innerHTML = box('Pláty', chybaStavby ? 'nelze spočítat' : 'počítám…', esc(chybaStavby)); return; }
    const s = vysl.stat, o = vysl.o, p = vysl.p;
    const sady = Object.entries(s.sady).map(([k, n]) => `${k} ${n}`).join(' · ');
    const cas = s.casS / 60;
    el.innerHTML = [
      box('Plátů / dílů', `${s.platu} / ${s.dilu}`, `${sady}${s.dilu > s.platu ? ' · některé pláty z víc kusů' : ''}`),
      box('Rozměry sestavy', `${fmt(s.rozmery[0], 0)} × ${fmt(s.rozmery[1], 0)} × ${fmt(s.rozmery[2], 0)} mm`, 'šířka × hloubka × výška'),
      box('Drážka', `${fmt(o.w, 2)} mm`, `${fmt(o.t, 2)} + vůle ${fmt(p.mat.vule, 2)}${o.kerf ? ` · v souboru ${fmt(o.wk, 2)} (kerf ${fmt(o.kerf, 2)})` : ''}`),
      box('Spoje', String(s.pruseciku), p.druh === 'vrstvy' ? `${vysl.koliky.length} kolíků` : `${s.drazek} drážek${vysl.tyce.length ? ` · ${vysl.tyce.length} tyče` : ''}`),
      box('Materiál', `${fmt(s.plocha / 1e6, 3)} m²`, `${s.desek} ${s.desek === 1 ? 'deska' : s.desek < 5 ? 'desky' : 'desek'} ${esc(vysl.arch.nazev)} · využití ${fmt(s.vyuziti * 100, 0)} %`, s.vyuziti < 0.25 && s.desek > 1 ? 'mez-t' : ''),
      box('Hmotnost', `${fmt(s.hmotnost, s.hmotnost < 10 ? 1 : 0)} g`, p.mat.gramaz > 0 ? `${fmt(p.mat.gramaz, 0)} g/m²` : `${fmt(p.mat.hustota, 0)} kg/m³`),
      box('Délka řezu', `${fmt(s.rez / 1000, 2)} m`, `gravír ${fmt(s.gravir / 1000, 2)} m · ${s.smycek} obrysů`),
      box(p.mat.rezani === 'laser' ? 'Čas laseru' : 'Odhad řezání', p.mat.rezani === 'rucne' ? `${fmt(s.rez / 1000 * 6, 0)} min` : cas < 60 ? `${fmt(cas, 0)} min` : `${fmt(cas / 60, 1)} h`,
        p.mat.rezani === 'rucne' ? 'ručně asi 6 min na metr řezu' : `řez ${fmt(p.laser.rychlost, 0)} mm/s · gravír ${fmt(p.laser.gravir, 0)} mm/s`),
      infoModelu ? box('Model', `${(infoModelu.trojuhelniku || 0).toLocaleString('cs-CZ')} △`, `${infoModelu.uzavrena ? 'uzavřená síť' : 'NEuzavřená síť'}${sitInfo ? ` · objem ${fmt(sitInfo.objem / 1000, 0)} cm³` : ''} · výpočet ${vysl.ms} ms`, infoModelu.uzavrena ? '' : 'mez-t') : '',
    ].join('');
    $('infoModel').textContent = infoModelu ? `${infoModelu.nazev || ''}: ${(infoModelu.trojuhelniku || 0).toLocaleString('cs-CZ')} trojúhelníků, ${infoModelu.uzavrena ? 'uzavřená' : 'neuzavřená'} síť${infoModelu.otoceno ? `, ${infoModelu.otoceno} stěn otočeno` : ''}.` : '';
  }
  function vypisKusovnik() {
    if (!vysl) { $('kusovnik').innerHTML = ''; $('kusovnikNavic').innerHTML = ''; return; }
    const k = S.kusovnik(vysl);
    $('kusovnik').innerHTML = `<table class="tabulka" id="tabKusy"><thead><tr><th>Díl</th><th>Sada</th><th class="c">Rozměr</th><th class="c">Plocha</th><th class="c">Drážek</th><th class="c">Deska</th></tr></thead><tbody>`
      + k.radky.map(r => `<tr data-id="${esc(r.id)}"${r.id === vybrany ? ' class="vybrany"' : ''}><td><b>${esc(r.id)}</b></td><td>${esc(NAZVY_SAD[r.sada] || r.sada)}</td><td class="c">${fmt(r.w, 0)} × ${fmt(r.h, 0)} mm</td><td class="c">${fmt(r.plocha / 100, 1)} cm²</td><td class="c">${r.drazek}</td><td class="c">${r.deska || '–'}</td></tr>`).join('')
      + '</tbody></table>';
    $('kusovnikNavic').innerHTML = k.navic.length ? `<table class="tabulka"><thead><tr><th>Další díly</th><th class="c">Ks</th><th class="c">Délka</th></tr></thead><tbody>${k.navic.map(n => `<tr><td>${esc(n.nazev)}</td><td class="c">${n.ks}</td><td class="c">${esc(n.rozmer)}</td></tr>`).join('')}</tbody></table>` : '';
  }
  $('kusovnik').addEventListener('click', e => { const tr = e.target.closest('tr[data-id]'); if (tr) vyber(tr.dataset.id === vybrany ? null : tr.dataset.id); });
  function vypisNavod() {
    $('navod').innerHTML = vysl ? vysl.navod.map(k => `<h3>${esc(k.nadpis)}</h3><ol>${k.kroky.map(x => `<li>${esc(x)}</li>`).join('')}</ol>`).join('') : '';
  }
  function souhrny() {
    const p = app.p, o = S.odvozene(p), v = vysl;
    const zdroj = p.model.zdroj === 'soubor' ? (p.model.soubor || 'vlastní model') : SLF_MODELY.UKAZKY[p.model.zdroj].nazev;
    TrubkyGui.souhrn('sModel', `${zdroj} · ${fmt(p.model.velikost, 0)} mm${p.model.rotX || p.model.rotY || p.model.rotZ ? ` · ↻ ${fmt(p.model.rotX, 0)}/${fmt(p.model.rotY, 0)}/${fmt(p.model.rotZ, 0)}°` : ''}`, true);
    const n = s => (v ? v.platy.filter(x => x.sada === s && x.K && x.K.length).length : '–');
    TrubkyGui.souhrn('sMrizka', `A ${n('A')} × B ${n('B')} · odsazení ${fmt(p.mrizka.okraj, 0)} mm`, true);
    TrubkyGui.souhrn('sRadial', `${p.radial.n} plátů · ${p.radial.prstence} ${p.radial.spoj === 'sloupek' ? 'nábojů na sloupku Ø ' + fmt(p.radial.tyc, 0) : 'prstenců'}`, true);
    TrubkyGui.souhrn('sPater', `${n('A')} žeber · ${p.pater.spoj === 'tyce' ? `${p.pater.pocet} ${p.pater.pocet === 1 ? 'tyč' : 'tyče'} Ø ${fmt(p.pater.tyc, 0)}` : `${p.pater.pocet} ${p.pater.pocet === 1 ? 'páteř' : 'páteře'}`}`, true);
    TrubkyGui.souhrn('sVrstvy', `${n('V')} vrstev × ${fmt(o.t, 2)} mm · ${p.vrstvy.koliky} kolíky Ø ${fmt(p.vrstvy.kolik, 1)}`, true);
    TrubkyGui.souhrn('sDrazky', `drážka ${fmt(o.w, 2)} mm${o.kerf ? ` (v souboru ${fmt(o.wk, 2)})` : ''} · ústí ${fmt(p.drazky.usti, 1)}`, true);
    TrubkyGui.souhrn('sMat', `${S.MATERIALY[p.mat.druh].nazev.replace(/ \d.*$/, '')} ${fmt(o.t, 2)} mm · ${{ laser: 'laser', plotr: 'plotr', rucne: 'ručně' }[p.mat.rezani]}`, true);
    const a = S.rozmerArchu(p);
    TrubkyGui.souhrn('sPlan', `${a.nazev}${v && v.rozmisteni ? ` · ${v.rozmisteni.desky.length} ${v.rozmisteni.desky.length === 1 ? 'deska' : v.rozmisteni.desky.length < 5 ? 'desky' : 'desek'}` : ''}`, true);
    TrubkyGui.souhrn('sLaser', v ? `≈ ${fmt(v.stat.casS / 60, 0)} min` : '', !!v);
  }
  function legenda() {
    const el = $('legendaSad');
    if (!vysl || rezim === 'plan') { el.innerHTML = ''; return; }
    const sady = Object.keys(vysl.stat.sady);
    el.innerHTML = sady.map(k => `<span><i style="background:#${(SLF_NAHLED.BARVY[k] || 0x888888).toString(16).padStart(6, '0')}"></i>${esc(NAZVY_SAD[k] || k)}</span>`).join('');
  }

  /* ---------- výběr dílu ---------- */
  function vyber(id) {
    vybrany = id || null;
    nahled.vyber(vybrany);
    document.querySelectorAll('#plan .dil').forEach(g => g.classList.toggle('vybrany', g.dataset.id === vybrany));
    document.querySelectorAll('#tabKusy tr[data-id]').forEach(tr => tr.classList.toggle('vybrany', tr.dataset.id === vybrany));
    const k = $('karta3d');
    const d = vysl && vybrany && vysl.dily.find(x => x.id === vybrany);
    if (!d) { k.innerHTML = ''; return; }
    const r = S.kusovnik(vysl).radky.find(x => x.id === d.id);
    const prot = d.drazky.filter(x => x.stav === 'ok').map(x => x.protikus);
    k.innerHTML = `<button class="zavrit" type="button" aria-label="Zrušit výběr" data-zrusit="1">✕</button><div class="titul">${esc(NAZVY_SAD[d.sada] || d.sada)}</div>`
      + `<b>${esc(d.id)}</b> · ${fmt(r.w, 0)} × ${fmt(r.h, 0)} mm · ${fmt(d.plocha / 100, 1)} cm²<br>`
      + `${d.drazky.length} drážek${prot.length ? ` (protikusy ${esc(prot.join(', '))})` : ''}${d.otvory.length ? ` · ${d.otvory.length} otvory` : ''}<br>`
      + `${r.deska ? `deska ${r.deska}` : 'nezařazen na desku'} · obvod ${fmt(d.obvod, 0)} mm`;
  }
  $('karta3d').addEventListener('click', e => { if (e.target.closest('[data-zrusit]')) vyber(null); });
  nahled.onVyber = id => vyber(id === vybrany ? null : id);

  /* ---------- řezný plán ---------- */
  let zoom = 1;
  function vykresliPlan() {
    const el = $('plan');
    planZastaraly = false;
    if (!vysl || !vysl.rozmisteni) { el.innerHTML = `<p class="napoveda">${esc(chybaStavby || 'Řezný plán se počítá…')}</p>`; return; }
    const Rz = vysl.rozmisteni, a = vysl.arch, n = Rz.desky.length;
    const hl = `<div class="plan-hlava"><span><b>${n}</b> ${n === 1 ? 'deska' : n < 5 ? 'desky' : 'desek'} ${esc(a.nazev)} mm · ${vysl.dily.length} dílů · využití ${fmt(vysl.stat.vyuziti * 100, 0)} %${Rz.nezarazeno.length ? ` · <b class="chyba-t">nevejde se: ${esc(Rz.nezarazeno.join(', '))}</b>` : ''}</span>`
      + `<span class="plan-zoom"><label for="zoomPlanu" style="margin:0">Zvětšení</label><input type="range" id="zoomPlanu" min="0.4" max="4" step="0.1" value="${zoom}"></span>`
      + `<button type="button" class="tl" data-plan="svg">⬇ SVG</button><button type="button" class="tl" data-plan="pdf">⬇ PDF 1:1</button></div>`;
    const desky = Rz.desky.map((d, i) => `<div class="deska-obal" style="--sirka-desky:${Math.round(a.w * 2.2)}px"><div class="popis-desky"><span>Deska ${i + 1}/${n} · ${d.dily.length} dílů</span>`
      + `<button type="button" class="tl" data-svg-desky="${i}">⬇ SVG desky ${i + 1}</button></div>${VY.svgDesky(vysl, i)}</div>`).join('');
    el.innerHTML = hl + desky;
    el.style.setProperty('--zoom', zoom);
    el.querySelector('.plan-hlava').style.setProperty('--sirka-desky', Math.round(a.w * 2.2) + 'px');
    vyber(vybrany);
  }
  $('plan').addEventListener('input', e => { if (e.target.id === 'zoomPlanu') { zoom = Number(e.target.value); $('plan').style.setProperty('--zoom', zoom); } });
  $('plan').addEventListener('click', e => {
    const g = e.target.closest('.dil');
    if (g) { vyber(g.dataset.id === vybrany ? null : g.dataset.id); return; }
    const b = e.target.closest('[data-svg-desky]');
    if (b) { stahniSvgDesky(Number(b.dataset.svgDesky)); return; }
    const pl = e.target.closest('[data-plan]');
    if (pl) { if (pl.dataset.plan === 'svg') $('btnSvg').click(); else $('btnPdf').click(); }
  });
  function nastavRezim(r) {
    rezim = r;
    document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === r)));
    $('plan').hidden = r !== 'plan';
    $('rezAnim').hidden = r === 'plan';
    $('canvas-container').classList.toggle('planem', r === 'plan');
    document.querySelector('.nahled-tip').hidden = r === 'plan';
    if (r === 'plan' && planZastaraly) vykresliPlan();
    legenda();
  }
  app.prepinac('tTisk', h => nastavRezim(h ? 'plan' : 'sestava'));
  document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.addEventListener('click', () => { if ((b.dataset.rezim === 'plan') !== (rezim === 'plan')) $('tTisk').click(); }));
  app.prepinac('tHrany', h => nahled.prepni('hrany', h), true);
  app.prepinac('tModel', h => nahled.prepni('model', h), true);
  app.prepinac('tRez', h => nahled.prepni('rez', h));
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);

  /* ---------- animace skládání ---------- */
  function popisSestaveni() {
    const f = Number($('rozsahSestaveni').value) / 100, n = nahled.pocet;
    $('popSestaveni').textContent = f >= 1 ? 'hotovo' : `${Math.min(n, Math.floor(f * n + 1e-9))}/${n}`;
  }
  $('rozsahSestaveni').addEventListener('input', e => { zastavAnim(); nahled.postup(Number(e.target.value) / 100); popisSestaveni(); });
  let anim = null;
  function zastavAnim() { if (anim) { cancelAnimationFrame(anim.id); anim = null; $('btnAnim').setAttribute('aria-pressed', 'false'); $('btnAnim').textContent = '▶'; } }
  $('btnAnim').addEventListener('click', () => {
    if (anim) { zastavAnim(); return; }
    if (rezim === 'plan') $('tTisk').click();
    const n = Math.max(1, nahled.pocet), delka = Math.min(30000, 700 * n + 600);
    const r = $('rozsahSestaveni');
    const start = performance.now() - (Number(r.value) >= 100 ? 0 : Number(r.value) / 100 * delka);
    anim = { id: 0 };
    $('btnAnim').setAttribute('aria-pressed', 'true'); $('btnAnim').textContent = '⏸';
    const krok = t => {
      const f = Math.min(1, (t - start) / delka);
      r.value = String(f * 100); nahled.postup(f); popisSestaveni();
      if (f < 1 && anim) anim.id = requestAnimationFrame(krok); else zastavAnim();
    };
    anim.id = requestAnimationFrame(krok);
  });

  /* ---------- exporty ---------- */
  const lzeExport = () => { if (!vysl || !vysl.rozmisteni || !vysl.rozmisteni.desky.length) { Dialog.chyba(chybaStavby || 'Řezný plán ještě není spočítaný.'); return false; } return true; };
  function stahniSvgDesky(i) { app.stahni(VY.svgDesky(vysl, i, { vrstvy: true }), app.jmeno(`_deska${i + 1}.svg`), 'image/svg+xml'); }
  $('btnSvg').addEventListener('click', () => {
    if (!lzeExport()) return;
    const n = vysl.rozmisteni.desky.length;
    if (n === 1) { stahniSvgDesky(0); return; }
    const pol = vysl.rozmisteni.desky.map((_, i) => ({ name: app.jmeno(`_deska${i + 1}.svg`), data: VY.svgDesky(vysl, i, { vrstvy: true }) }));
    app.stahni(KRAB.zip(pol), app.jmeno('_svg.zip'), 'application/zip');
  });
  $('btnDxf').addEventListener('click', () => { if (lzeExport()) app.stahni(VY.dxf(vysl), app.jmeno('.dxf'), 'application/dxf'); });
  let pismo = null;
  function nactiPismo() {
    if (window.FONTY_JS && window.FONTY_JS['LiberationSans-Regular.ttf']) return Promise.resolve(window.FONTY_JS['LiberationSans-Regular.ttf']);
    if (!pismo) pismo = G3D.nactiSkript('stitky_panely/fonty/LiberationSans-Regular.ttf.js').then(() => (window.FONTY_JS || {})['LiberationSans-Regular.ttf'] || null).catch(() => { pismo = null; return null; });
    return pismo;
  }
  async function exportPdf(strana) {
    if (!lzeExport()) return;
    try {
      if (!window.jspdf) await G3D.nactiSkript('lib/jspdf.umd.min.js');
      const f = await nactiPismo();
      const doc = VY.pdf(window.jspdf.jsPDF, vysl, { strana, navod: true, pismo: f });
      app.stahni(doc.output('blob'), app.jmeno(strana === 'deska' ? '.pdf' : `_${strana}.pdf`), 'application/pdf');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  $('btnPdf').addEventListener('click', () => exportPdf('deska'));
  $('btnPdfA4').addEventListener('click', () => exportPdf('A4'));
  $('btnPlanPng').addEventListener('click', async () => {
    if (!lzeExport()) return;
    const a = vysl.arch, n = vysl.rozmisteni.desky.length, k = Math.min(4, 2400 / Math.max(a.w, a.h)), mez = 24;
    const c = document.createElement('canvas'); c.width = Math.round(a.w * k); c.height = Math.round(n * a.h * k + (n - 1) * mez);
    const g = c.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < n; i++) {
      const url = URL.createObjectURL(new Blob([VY.svgDesky(vysl, i)], { type: 'image/svg+xml' }));
      await new Promise(ok => { const im = new Image(); im.onload = () => { g.drawImage(im, 0, i * (a.h * k + mez), a.w * k, a.h * k); URL.revokeObjectURL(url); ok(); }; im.onerror = () => ok(); im.src = url; });
    }
    c.toBlob(b => app.stahni(b, app.jmeno('_plan.png'), 'image/png'), 'image/png');
  });
  function exportSestavy(druh) {
    if (!nahled.pocet) { Dialog.chyba(chybaStavby || 'Sestava ještě není spočítaná.'); return; }
    const dily = nahled.dilyExport();
    if (druh === 'stl') app.stahni(KRAB.stlBinarni(dily, 'sliceform - sestava plátů'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(dily, app.p.nazev || 'Sliceform'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportSestavy('stl'));
  $('btn3mf').addEventListener('click', () => exportSestavy('3mf'));

  /* ---------- start ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_sliceform_gui', pohled: j => pohledUI(j), zmenaVelikosti: () => nahled.prekresli() });
  (async () => {
    // vlastní model z IndexedDB (sdílený odkaz model neobsahuje → ukázka)
    try { const z = await IDB.nacti(); if (z && z.data) soubor = { jmeno: z.jmeno, data: z.data }; } catch (e) { /* bez IndexedDB */ }
    const r = await app.start();
    if (app.p.model.zdroj === 'soubor' && !soubor) {
      app.zmen(q => { q.model.zdroj = 'koule'; });
      app.naplnFormular();
      setTimeout(() => Dialog.info(r.zOdkazu ? 'Sdílený návrh používá vlastní model, který odkaz neobsahuje – zobrazena ukázka koule. Načtěte model (Soubor → Načíst model).' : 'Uložený vlastní model už v prohlížeči není – zobrazena ukázka koule.'), 400);
    }
  })();
})();
