/* Volná místa – ⭐ Moje: oblíbené a přihlášky, skryté, uložená hledání, pruh „nové od minula“, záloha. Data drží moje.js. */
(function () {
  'use strict';
  const MO = window.PRACE_MOJE, J = window.PRACE_JADRO;
  const KLIC = 'webapp_prace_moje', KLIC_SOUHRN = 'webapp_prace_souhrn';
  const $ = id => document.getElementById(id);
  let app = null, moje = nacti(), aktivni = null;   // aktivni = id právě zobrazeného uloženého hledání

  function nacti() {
    try { return MO.ocisti(JSON.parse(localStorage.getItem(KLIC))); } catch (e) { return MO.prazdne(); }
  }
  function uloz() {
    try { localStorage.setItem(KLIC, JSON.stringify(moje)); }
    catch (e) { Dialog.chyba('Nepodařilo se uložit – úložiště prohlížeče je plné. Uvolníte ho v ⚙️ Nastavení.'); }
  }
  const nove = h => MO.noveVHledani(h, app.M, app.meta, moje, app.poprve, app.dnes);
  const urlHledani = () => J.doUrl(Object.assign({}, app.F, { jen: '' }));

  /* ---------- oblíbené ---------- */
  function snimek(m, d) {
    return { nazev: m.nazev || app.meta.isco[m.isco] || 'Bez názvu', firma: m.firma || '', misto: app.nazevMista(m), mzda: J.textMzdy(m), ref: (d && d.ref) || '' };
  }
  async function prepniOblibene(id) {
    const o = moje.oblibene[id];
    if (o) {
      if ((o.pozn || o.faze || o.termin) && !await Dialog.potvrd('Odebrat nabídku i s poznámkou a stavem přihlášky?')) return;
      delete moje.oblibene[id];
    } else {
      const m = app.M.find(x => x.id === id);
      if (!m) return;
      const d = await app.detail(id).catch(() => null);
      moje.oblibene[id] = { kdy: Date.now(), pozn: '', faze: '', termin: '', sn: snimek(m, d) };
    }
    uloz(); app.prepocti(true);
    if (app.vybrane === id) app.otevriDetail(id);
  }

  function pole(id) {
    const o = moje.oblibene[id], e = app.esc;
    return `<div class="moje-pole" data-oblibena="${id}">
      <select class="vstup" data-p="faze" aria-label="Stav">${MO.FAZE.map(([k, n]) => `<option value="${k}"${k === o.faze ? ' selected' : ''}>${n}</option>`).join('')}</select>
      <input type="date" class="vstup" data-p="termin" value="${o.termin}" aria-label="Termín (pohovor, uzávěrka)" title="Termín – pohovor, uzávěrka">
      <textarea class="vstup" data-p="pozn" rows="1" placeholder="Poznámka…" aria-label="Poznámka">${e(o.pozn)}</textarea></div>`;
  }
  function navazPole(el) {
    el.querySelectorAll('[data-oblibena] [data-p]').forEach(p => p.addEventListener('change', () => {
      const o = moje.oblibene[p.closest('[data-oblibena]').dataset.oblibena];
      if (!o) return;
      o[p.dataset.p] = p.value; moje = MO.ocisti(moje); uloz(); odznak();
    }));
  }

  function doDetailu(el, m) {
    const obl = moje.oblibene[m.id], skr = m.id in moje.skryte;
    el.innerHTML = `<button class="btn mini" data-m="obl">${obl ? '★ V oblíbených' : '☆ Do oblíbených'}</button>
      <button class="btn mini" data-m="skryt">${skr ? '👁 Znovu zobrazovat' : '🙈 Skrýt nabídku'}</button>
      ${m.firma ? '<button class="btn mini" data-m="firma">🙈 Skrýt celou firmu</button>' : ''}${obl ? pole(m.id) : ''}`;
    el.querySelector('[data-m=obl]').onclick = () => prepniOblibene(m.id);
    el.querySelector('[data-m=skryt]').onclick = () => {
      if (skr) delete moje.skryte[m.id]; else moje.skryte[m.id] = Date.now();
      uloz(); if (!skr) app.zavriDetail(); app.prepocti(true); if (skr) app.otevriDetail(m.id);
      Dialog.info(skr ? 'Nabídka se zase zobrazuje.' : 'Nabídka je skrytá. Vrátíte ji v ⭐ Moje.');
    };
    const f = el.querySelector('[data-m=firma]');
    if (f) f.onclick = async () => {
      if (!await Dialog.potvrd(`Skrýt všechny nabídky firmy ${m.firma}?`)) return;
      moje.firmy[J.klicFirmy(m)] = m.firma; uloz(); app.zavriDetail(); app.prepocti(true);
    };
    navazPole(el);
  }

  function okno() {
    const jsou = new Set(app.M.map(m => m.id)), e = app.esc;
    const z = Object.entries(moje.oblibene).sort((a, b) => MO.UZAVRENE.includes(a[1].faze) - MO.UZAVRENE.includes(b[1].faze) ||
      (a[1].termin || '9').localeCompare(b[1].termin || '9') || b[1].kdy - a[1].kdy);
    $('mojeSeznam').innerHTML = z.length ? z.map(([id, o]) => {
      const je = jsou.has(+id);
      return `<div class="moje-pol${je ? '' : ' pryc'}"><h4>${e(o.sn.nazev)}</h4>
        <div class="info">${e([o.sn.firma || 'Zaměstnavatel neuveden', o.sn.misto, o.sn.mzda, o.sn.ref && 'ref. ' + o.sn.ref].filter(Boolean).join(' · '))}${je ? '' : ' · <strong>už není v nabídce úřadu práce</strong>'}</div>
        ${pole(id)}<div style="margin-top:6px;display:flex;gap:6px">${je ? `<button class="btn mini" data-otevri="${id}">Otevřít</button>` : ''}<button class="btn mini" data-odeber="${id}">Odebrat</button></div></div>`;
    }).join('') : '<p class="prazdne">Zatím nic. Hvězdičkou ☆ u nabídky si ji uložíte sem, i s poznámkou a stavem přihlášky.</p>';
    navazPole($('mojeSeznam'));
    $('mojeSeznam').querySelectorAll('[data-otevri]').forEach(b => { b.onclick = () => { $('mojeOkno').close(); app.otevriDetail(+b.dataset.otevri); }; });
    $('mojeSeznam').querySelectorAll('[data-odeber]').forEach(b => { b.onclick = async () => { await prepniOblibene(+b.dataset.odeber); okno(); }; });
    if (!$('mojeOkno').open) $('mojeOkno').showModal();
  }

  /* ---------- uložená hledání ---------- */
  function otevriHledani(id) {
    const h = moje.hledani.find(x => x.id === id);
    if (!h) return;
    const n = nove(h).length;
    app.F = J.zUrl(h.url);
    if (app.F.razeni === 'nove' || n) app.F.razeni = 'nove';   // přibylé nahoře
    app.zavriNabidky(); app.zobraz('seznam');
    h.videno = Date.now(); aktivni = id; uloz();
    app.prepocti();
  }
  async function ulozHledani() {
    app.zavriNabidky();
    const url = urlHledani();
    if (!url) return Dialog.info('Nejdřív nastavte filtr nebo hledaný výraz.');
    if (moje.hledani.some(h => h.url === url)) return Dialog.info('Tohle hledání už máte uložené.');
    if (moje.hledani.length >= MO.MAX_HLEDANI) return Dialog.info('Uložit jde nejvýš ' + MO.MAX_HLEDANI + ' hledání. Některé nejdřív smažte.');
    const navrh = [...document.querySelectorAll('#aktivni .stitek')].slice(0, 3).map(s => s.textContent).join(', ') || 'Moje hledání';
    const nazev = await Dialog.zeptej('Název hledání:', navrh);
    if (nazev == null) return;
    moje.hledani.push({ id: 'h' + Date.now().toString(36), nazev: nazev.trim() || navrh, url, videno: Date.now() });
    moje = MO.ocisti(moje); uloz(); poPrepoctu();
    Dialog.info('Uloženo. Nové nabídky k tomuto hledání uvidíte nahoře a v ⭐ Moje.');
  }

  function nabidka() {
    const e = app.esc, el = $('nabMoje'), skr = Object.keys(moje.skryte).length, fir = Object.entries(moje.firmy);
    el.innerHTML = `<div class="titulek">Uložená hledání</div>
      ${moje.hledani.map(h => { const n = nove(h).length; return `<div class="hledani"><button class="tl" data-h="${h.id}" title="${e(h.nazev)}">🔎 ${e(h.nazev)}</button>${n ? `<span class="odznak" title="${MO.slovy(n)}">${J.kc(n)}</span>` : ''}<button class="tl" data-hx="${h.id}" title="Smazat hledání" aria-label="Smazat hledání ${e(h.nazev)}">✕</button></div>`; }).join('') || '<p>Nastavte filtry a uložte je. Stránka pak sama ukáže, co k nim přibylo.</p>'}
      <button class="tl" data-m="uloz">➕ Uložit současné hledání</button>
      <label class="radek" style="font-size:.82rem;padding:2px 6px"><input type="checkbox" data-m="hlidat"${moje.hlidat ? ' checked' : ''}> Hlídat i z úvodní stránky webu</label>
      <p>Úvodní stránka pak sama stáhne novou sadu (asi 18 MB denně) a nové nabídky k uloženým hledáním ukáže v sekci 📅 Dnes.</p>
      <hr><button class="tl" data-m="okno">⭐ Oblíbené a přihlášky (${Object.keys(moje.oblibene).length})</button>
      <button class="tl" data-m="jen">☰ Ukázat oblíbené v seznamu</button>
      ${skr || fir.length ? `<hr><div class="titulek">Skryté</div>${skr ? `<button class="tl" data-m="skryte">👁 Vrátit skryté nabídky (${skr})</button>` : ''}${fir.map(([k, n], i) => `<button class="tl" data-firma="${i}">👁 Vrátit firmu ${e(n)}</button>`).join('')}` : ''}
      <hr><div class="titulek">Záloha</div><div class="radek"><button class="btn mini" data-m="ven">⬇ Stáhnout</button><button class="btn mini" data-m="dovnitr">⬆ Načíst</button></div>
      <p>Oblíbené, poznámky a hledání jsou jen v tomto prohlížeči.</p>`;
    const na = (k, fn) => { const b = el.querySelector(`[data-m=${k}]`); if (b) b.onclick = fn; };
    el.querySelectorAll('[data-h]').forEach(b => { b.onclick = () => otevriHledani(b.dataset.h); });
    el.querySelectorAll('[data-hx]').forEach(b => { b.onclick = async () => {
      const h = moje.hledani.find(x => x.id === b.dataset.hx); app.zavriNabidky();
      if (!await Dialog.potvrd(`Smazat uložené hledání „${h.nazev}“?`)) return;
      moje.hledani = moje.hledani.filter(x => x !== h); uloz(); poPrepoctu();
    }; });
    na('uloz', ulozHledani);
    el.querySelector('[data-m=hlidat]').onchange = ev => { moje.hlidat = ev.target.checked; uloz(); };
    na('okno', () => { app.zavriNabidky(); okno(); });
    na('jen', () => { app.zavriNabidky(); app.F = J.novyFiltr({ domov: app.F.domov, jen: 'oblibene' }); app.zobraz('seznam'); app.prepocti(); });
    na('skryte', () => { moje.skryte = {}; uloz(); app.zavriNabidky(); app.prepocti(true); });
    el.querySelectorAll('[data-firma]').forEach(b => { b.onclick = () => { delete moje.firmy[fir[b.dataset.firma][0]]; uloz(); app.zavriNabidky(); app.prepocti(true); }; });
    na('ven', () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(moje, null, 1)], { type: 'application/json' }));
      a.download = 'volna-mista-moje.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    });
    na('dovnitr', () => { $('mojeSoubor').value = ''; $('mojeSoubor').click(); });
  }

  /* ---------- pruh s novinkami, odznaky, souhrn pro úvod ---------- */
  function odznak() {
    const n = moje.hledani.reduce((s, h) => s + nove(h).length, 0);
    $('mojeN').hidden = !n; $('mojeN').textContent = J.kc(n);
  }
  function poPrepoctu() {
    if (!app) return;
    // právě zobrazené uložené hledání je viděné; jakmile se filtr změní, přestává být „zobrazené“
    const h = moje.hledani.find(x => x.id === aktivni);
    if (h && h.url === J.doUrl(Object.assign({}, app.F, { jen: '', razeni: J.zUrl(h.url).razeni }))) {
      if (nove(h).length) { h.videno = Date.now(); uloz(); }
    } else aktivni = null;
    odznak();
    const vse = J.filtruj(app.M.filter(app.osobni.nove), J.novyFiltr(), app.meta, app.dnes, app.osobni).length;
    $('btnNove').setAttribute('aria-pressed', app.F.jen === 'nove');
    $('noveN').textContent = vse ? J.kc(vse) : '';
    const vHledanich = moje.hledani.map(x => [x, nove(x).length]).filter(x => x[1]), el = $('novinky');
    el.hidden = !vse || app.F.jen === 'nove' && !vHledanich.length;
    if (!el.hidden) {
      el.innerHTML = `<span class="volno">🆕 Od poslední návštěvy (${new Date(app.od).toLocaleDateString('cs-CZ')}): <strong>${MO.slovy(vse)}</strong></span>` +
        vHledanich.map(([x, n]) => `<button class="btn mini" data-h="${x.id}">🔎 ${app.esc(x.nazev)} <span class="odznak">${J.kc(n)}</span></button>`).join('') +
        (app.F.jen === 'nove' ? '' : '<button class="btn mini" data-n="ukaz">Zobrazit nové</button>') + '<button class="btn mini" data-n="videno">✓ Vše viděno</button>';
      el.querySelectorAll('[data-h]').forEach(b => { b.onclick = () => otevriHledani(b.dataset.h); });
      const u = el.querySelector('[data-n=ukaz]');
      if (u) u.onclick = prepniNove;
      el.querySelector('[data-n=videno]').onclick = () => { const t = Date.now(); moje.hledani.forEach(x => { x.videno = t; }); uloz(); app.vseVideno(); };
    }
    app.zapis(KLIC_SOUHRN, MO.souhrn(app.M, app.meta, moje, app.poprve, Date.now()));
  }
  function prepniNove() {
    if (app.F.jen === 'nove') app.F.jen = '';
    else app.F = J.novyFiltr({ domov: app.F.domov, okruh: 0, jen: 'nove' });   // všechny nové, bez starých filtrů
    app.zobraz('seznam'); app.prepocti();
  }

  function pripoj(a) {
    app = a;
    if (MO.uklid(moje, app.M)) uloz();
    $('btnNove').onclick = prepniNove;
    $('mojeZavrit').onclick = () => $('mojeOkno').close();
    $('mojeSoubor').onchange = async () => {
      const f = $('mojeSoubor').files[0];
      if (!f) return;
      try {
        const d = JSON.parse(await f.text());
        if (!d || d.v !== 1 || typeof d.oblibene !== 'object') throw new Error('není to záloha z Volných míst');
        moje = MO.sluc(moje, d); uloz(); app.zavriNabidky(); app.prepocti(true); Dialog.info('Záloha načtena, k současným datům přidána.');
      } catch (e) { Dialog.chyba('Soubor nejde načíst: ' + e.message); }
    };
    // změna v jiném okně – jinak by ji další uložení odsud přepsalo
    addEventListener('storage', e => { if (e.key === KLIC || e.key === null) { moje = nacti(); app.prepocti(true); } });
  }

  window.PRACE_MOJE_UI = { data: () => moje, pripoj, nabidka, doDetailu, prepniOblibene, poPrepoctu, novaData() { if (MO.uklid(moje, app.M)) uloz(); } };
})();
