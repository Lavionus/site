/* Rádlo na těsto – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (druh a břit = dlaždice, stopa řezu, výsledky, kalibrace „Nejlépe sedí č.“ → Použít, kusovník, výkres, export).
   Režimy náhledu: sestava (díly s těstem), díly, tisk (na podložce), kalibrace (vzorky). */
/* global I18N, RADLO, RADLO_STAVBA, VYTU_VYK, KNOF_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), K = RADLO, fmt = K.fmt, N = K.NAZVY, DILO = 'Rádlo na těsto';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const tr = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  let p, o = null, wasm = null, model = null, chybaStavby = '', chybaJadra = '';
  const stavZobr = { rezim: 'sestava', kontext: true }, nejlepe = {}, radaVyberu = {};
  const nahled = KNOF_NAHLED.vytvorNahled($('platno'), { drzPohled: true });

  const app = G3D.aplikace({
    typ: 'radlo', nazev: DILO, klic: 'webapp_radlo', soubor: 'radlo',
    normalizuj: K.normalizuj, vychozi: () => K.predvolba('vlnka'), ulozProjekt: K.ulozProjekt, nactiProjekt: K.nactiProjekt, popis: K.popis,
    viditelnost: () => viditelnost(), prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j), exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || DILO), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', t: 'tKontext' },
    diry: true, hlasitOriznuti: true, zmenaTematu: () => prepocitej(),
  });

  /* ---------- formulář ---------- */
  const moznosti = (id, obj, f = x => x) => { $(id).innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${esc(f(v))}</option>`).join(''); };
  moznosti('f_td', K.TESTA, x => x.nazev); moznosti('f_material', K.MATERIALY, x => x.nazev); moznosti('f_vb', K.BARVY, x => x.nazev); moznosti('f_ot', N.osa);
  $('f_td').addEventListener('change', e => { const d = e.target.value; app.zmen(q => { q.testo.druh = d; if (d !== 'vlastni') q.testo.tl = K.TESTA[d].tl; }); app.naplnFormular(); });
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    app.zmen(q => { q.druh = b.dataset.dlazdice; }); app.naplnFormular();
    if (stavZobr.rezim === 'kalibrace') nastavRezim('sestava');
    nahled.pohled('iso');
  }));
  document.querySelectorAll('#paletaBritu button').forEach(b => b.addEventListener('click', () => { app.zmen(q => { q.ostri.typ = b.dataset.brit; }); app.naplnFormular(); }));

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p; o = K.odvozene(p);
    $('f_td').value = p.testo.druh;
    document.querySelectorAll('[data-druh],[data-zatav],[data-typ-b],[data-osa],[data-oko],[data-text],[data-hrany],[data-hrany-dole]').forEach(el => {
      const d = el.dataset;
      el.hidden = !!((d.druh && !seznam(d.druh).includes(p.druh)) || (d.zatav && (d.zatav === 'ano') !== p.zatav.pouzit) || (d.typB && !seznam(d.typB).includes(p.ostri.typ))
        || (d.osa && d.osa !== p.osa.typ) || (d.oko && !p.rukojet.oko) || (d.text && (!p.text.pouzit || p.druh === 'kruzitko'))
        || (d.hrany && p.hrany.druh === 'zadne') || (d.hranyDole && p.hrany.spodni !== 'vlastni'));
    });
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    document.querySelectorAll('#paletaBritu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.brit === p.ostri.typ)));
    const k = o.k;
    $('napBrit').textContent = k.vln ? `Na obvod vyjde ${k.vln}× po ${fmt(k.lambda, 2)} mm.` : 'Rovný řez.';
    $('napKruz').textContent = `Průměry: ${o.c.prumery.map(x => fmt(x, 0)).join(', ')} mm. Nejmenší možný je ${o.c.dminMin} mm, nejmenší krok ${o.c.krokMin} mm.`;
    kresliStopu();
  }
  /** Stopa řezu v těstě (60 mm délky, 5 jednotek = 1 mm). */
  function kresliStopu() {
    const k = o.k, S = 5, y0 = 23, L = 60, b = [];
    let d = '';
    if (k.typ === 'perforace') for (let x = 1; x < L; x += k.lambda) d += `M${x * S} ${y0}H${Math.min(L, x + k.lambda - p.ostri.mustek) * S}`;
    else {
      for (let x = 0; x <= L + 0.01; x += 0.25) {
        const f = k.H ? (x / k.lambda) % 1 : 0, h = k.typ === 'vlnka' ? 0.5 * Math.cos(2 * Math.PI * f) : k.typ === 'cikcak' ? 2 * Math.abs(f - 0.5) - 0.5 : 0;
        b.push(`${(x * S).toFixed(1)} ${(y0 + h * k.H * S).toFixed(1)}`);
      }
      d = 'M' + b.join('L');
    }
    let kr = '';
    if (k.zatav) for (const s of [-1, 1]) { const a = Math.min(20, (k.H / 2 + k.nuz + 0.5) * S), c = Math.min(22, a + k.c * S); kr += `M0 ${y0 + s * a}H300M0 ${y0 + s * c}H300`; }
    $('stopa').innerHTML = (kr ? `<path class="krouzek" d="${kr}"/>` : '') + `<path d="${d}"/>`;
  }

  /* ---------- přepočet ---------- */
  function prepocitej() {
    p = app.p; o = K.odvozene(p);
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = K.kontroly(p);
    model = null; chybaStavby = chybaJadra;
    if (wasm) {
      try { model = K.postav(wasm, p, { kalibrace: stavZobr.rezim === 'kalibrace' }); H = H.concat(RADLO_STAVBA.kontrolyModelu(p, model)); }
      catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxKolo', 'boxProvedeni'] });
    souhrny(); vypisVysledky(); vypisKalibraci(); vypisTisk(); vypisKusovnik(); exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }
  function souhrny() {
    const s = (id, t, z = true) => TrubkyGui.souhrn(id, t, z), k = o.k;
    s('sTesto', `${tr(K.TESTA[p.testo.druh].nazev)} · ${fmt(p.testo.tl)} mm`);
    s('sBrit', tr(N.typ[k.typ]) + (k.H ? ` ${fmt(k.H)} × ${fmt(k.lambda)} mm` : '') + (k.zatav ? ' · ' + tr('zatavení') : ''));
    s('sKolo', `Ø ${fmt(p.kolo.d)} · ${o.sr ? o.sr.nazev : `${tr('čep')} Ø ${fmt(p.osa.d)}`}`);
    s('sPasky', `${p.pasky.pocet} × ${fmt(p.pasky.sirka)} mm`);
    s('sKruz', `Ø ${K.rozsahPrumeru(o)} mm`);
    s('sRukojet', `${tr(N.rukojet[p.rukojet.tvar])} · ${fmt(p.rukojet.delka, 0)} mm`);
    s('sHrany', tr({ zaobleni: 'zaoblené', srazeni: 'sražené 45°', zadne: 'ostré' }[p.hrany.druh]) + (p.hrany.druh === 'zadne' ? '' : ` ${fmt(p.hrany.r)} mm`), p.hrany.druh !== 'zadne');
    s('sText', tr(K.BARVY[p.vzhled.barva].nazev) + (p.text.pouzit && p.text.obsah && p.druh !== 'kruzitko' ? ` · „${K.textPro(p).obsah}“` : ''), p.text.pouzit);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d), cas = m => (m < 60 ? m + ' min' : fmt(m / 60, 1) + ' h');
  function vypisVysledky() {
    const k = o.k;
    let h = box('Druh', N.druh[p.druh], `kolečko Ø ${fmt(p.kolo.d)} mm`);
    h += box('Řez', N.typ[k.typ], k.H ? `${k.vln} vln po ${fmt(k.lambda, 2)} mm` : k.hPerf ? `řez ${fmt(k.lambda - p.ostri.mustek)} mm, můstek ${fmt(p.ostri.mustek)} mm` : `břit ${fmt(k.e, 2)} mm`);
    h += box('Jedna otáčka', `${fmt(Math.PI * p.kolo.d / 10)} cm`, 'délka řezu');
    if (p.druh === 'pasky') h += box('Jedno přejetí', `počet pásků: ${o.v.n - 1}`, `celkem ${fmt((o.v.n - 1) * o.v.P)} mm`);
    if (p.druh === 'kruzitko') h += box('Kolečka', `${K.rozsahPrumeru(o)} mm`, `počet průměrů: ${o.c.prumery.length}`) + box('Rameno nad těstem', `${fmt(o.c.hs)} mm`, `těsto ${fmt(p.testo.tl)} mm`);
    else h += box('Vidlice nad stolem', `${fmt(k.R - o.v.dosah)} mm`, `těsto ${fmt(p.testo.tl)} mm`, k.R - o.v.dosah < p.testo.tl + 1 ? 'chyba-t' : '');
    h += box('Osa', o.sr ? `${o.sr.nazev} × ${o.sroubL} mm` : `Ø ${fmt(o.d)} × ${fmt(o.cepL)} mm`, N.osa[p.osa.typ]);
    if (model) {
      const od = K.odhadSlicer(model.dily, p), nej = model.dily.map(d => G3D.obal(d.poz)).sort((a, b) => (b[3] - b[0]) - (a[3] - a[0]))[0];
      h += box('Nejdelší díl', `${fmt(nej[3] - nej[0], 0)} × ${fmt(nej[4] - nej[1], 0)} × ${fmt(nej[5] - nej[2], 0)} mm`, `počet dílů: ${model.dily.length * p.tisk.kusu}`);
      h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, `${K.MATERIALY[p.tisk.material].nazev}, výplň ${fmt(p.tisk.vypln, 0)} %`) + box('Filament', `${fmt(od.metru, 1)} m`, 'průměr 1,75 mm') + box('Doba tisku', `≈ ${cas(od.minut)}`, 'hrubý odhad');
    } else h += box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', esc(chybaStavby));
    $('vVysledky').innerHTML = h;
    $('karta3d').innerHTML = `<div class="titul">${esc(N.druh[p.druh])}</div>` + (p.druh === 'kruzitko' ? `<span>Ø</span> <b>${K.rozsahPrumeru(o)}</b> mm` : p.druh === 'pasky' ? `<b>${o.v.n - 1} × ${fmt(o.v.P)}</b> mm` : `<span>Ø</span> <b>${fmt(p.kolo.d)}</b> mm`);
    $('vSit').innerHTML = model ? model.dily.filter((d, i, a) => !d.skupina || a.findIndex(x => x.skupina === d.skupina) === i).concat(model.kalibrace).map(d => {
      const s = KRAB.kontrolaSite(d.poz, d.idx), r = G3D.rozborTisku(d, p.tisk.uhel), dob = s.uzavrena && d.teles === 1;
      return box(d.nazev, dob ? '✔ těsná síť' : '✖ netěsná', `${s.trojuhelniku} trojúhelníků · převis ${fmt(r.previs, 1)} mm²`, dob && r.previs < 1 ? 'ok-t' : 'chyba-t');
    }).join('') : '';
  }

  /* ---------- kalibrace ---------- */
  function vypisKalibraci() {
    const el = $('kalRady');
    el.innerHTML = K.kalibrace(p).map(r => {
      const otisk = r.hodnoty.join('/');
      if (nejlepe[r.id] && radaVyberu[r.id] !== otisk) delete nejlepe[r.id];   // vůle se mezitím změnila – číslo patřilo jiným vzorkům
      radaVyberu[r.id] = otisk;
      const nej = nejlepe[r.id] || 0, ted = fmt(K.vezmi(p, r.pole), 2), stav = nej ? `nyní vůle ${ted} mm → ${fmt(r.hodnoty[nej - 1], 2)} mm` : `nyní vůle ${ted} mm`;
      return `<div class="kal-rada" data-rada="${r.id}"><h4>${esc(tr(r.nazev))}</h4><div class="napoveda">${esc(tr(r.navod))}</div>`
        + `<div class="hodnoty">${r.hodnoty.map((x, i) => `<span class="${nej === i + 1 ? 'vybrano' : ''}">${i + 1}: ${fmt(x, 2)}</span>`).join('')}<span>${esc(tr(r.jednotka))}</span></div>`
        + `<div class="radek"><label>${esc(tr('Nejlépe sedí č.'))} <select data-kalr="${r.id}"><option value="0">–</option>${r.hodnoty.map((_, i) => `<option value="${i + 1}"${nej === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>`
        + `<button type="button" class="tl" data-kalp="${r.id}"${nej ? '' : ' disabled'}>✔ ${esc(tr('Použít'))}</button><span class="napoveda">${esc(tr(stav))}</span></div></div>`;
    }).join('');
    el.querySelectorAll('[data-kalr]').forEach(s => s.addEventListener('change', () => { nejlepe[s.dataset.kalr] = Number(s.value); vypisKalibraci(); }));
    el.querySelectorAll('[data-kalp]').forEach(b => b.addEventListener('click', () => {
      const r = K.kalibrace(app.p).find(x => x.id === b.dataset.kalp), i = nejlepe[r.id];
      if (!i) return;
      const h = r.hodnoty[i - 1];
      delete nejlepe[r.id];   // řada se posune kolem nové hodnoty, číslo vzorku by už neplatilo
      app.zmen(q => K.poloz(q, r.pole, h)); app.naplnFormular(); vypisKalibraci();
      Dialog.info(`Nastavena vůle ${fmt(h, 2)} mm (vzorek č. ${i}). Vrátíte ji tlačítkem Zpět.`);
    }));
  }
  function vypisTisk() {
    let h = box('Materiál', K.MATERIALY[p.tisk.material].nazev, 'pro břit a čep raději PETG nebo PP');
    if (model) { const pr = model.dily.reduce((s, d) => s + G3D.rozborTisku(d, p.tisk.uhel).previs, 0); h += box('Převisy', pr < 1 ? 'žádné' : `${fmt(pr, 0)} mm²`, `nad ${fmt(p.tisk.uhel, 0)}° od svislice`, pr < 1 ? 'ok-t' : 'mez-t'); }
    $('vTisk').innerHTML = h + box('Doporučení', '4 perimetry', 'výplň 30 %, bez podpor');
  }
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    $('kusovnik').innerHTML = '<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr</th><th>Pozn.</th></tr></thead><tbody>'
      + K.kusovnik(p, model).map(x => { const b = x.d && G3D.obal(x.d.poz); return `<tr class="${x.druh}"><td>${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${b ? [0, 1, 2].map(i => fmt(b[i + 3] - b[i], 1)).join(' × ') : ''}</td><td>${esc(x.pozn)}</td></tr>`; }).join('')
      + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl (rozměr v tiskové poloze), 🛒 = nakupovaný díl.</p>';
  }

  /* ---------- náhled ---------- */
  const kusy = () => G3D.tiskoveRozlozeni(model.dily, app.p.tisk.kusu, 6, 220);
  function zajistiKalibraci() {
    if (model && !model.kalibrace.length) {
      try { model.kalibrace = K.postav(wasm, app.p, { kalibrace: true }).kalibrace; } catch (e) { Dialog.chyba('Kalibrační vzorky nelze sestavit: ' + (e && e.message || e)); return false; }
    }
    return !!model;
  }
  function zobraz(novyPohled) {
    document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim;
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(model.kalibrace.length ? G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 200) : null, { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else nahled.nastav(model.sestava.filter(d => !d.kontext || (r === 'sestava' && stavZobr.kontext)), { novyPohled });
    $('legPrevisy').hidden = !((r === 'tisk' || r === 'kalibrace') && nahled.stav.previsy);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if (r === 'kalibrace') zajistiKalibraci();
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
  }
  document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));
  $('btnKalNahled').addEventListener('click', () => nastavRezim('kalibrace'));

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_radlo_gui', pohled: j => nahled.pohled(j) });
  let skup = '';
  for (const v of K.PREDVOLBY) {
    if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
    const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
    b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
    b.addEventListener('click', () => { const q = K.predvolba(v.id); q.tisk = K.kopie(app.p.tisk); q.diry = app.p.diry; app.nahrad(q); if (stavZobr.rezim === 'kalibrace') nastavRezim('sestava'); nahled.pohled('iso'); });
    $('seznamPredvoleb').appendChild(b);
  }

  /* ---------- export ---------- */
  function lzeExport() { if (!model) Dialog.chyba(chybaStavby || 'Geometrické jádro se ještě načítá.'); return !!model; }
  function exportVse(co) {
    if (!lzeExport()) return;
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'radlo na testo'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || DILO), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl')); $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model) return;
    model.dily.forEach((d, i, a) => {
      if (d.skupina && a.findIndex(x => x.skupina === d.skupina) !== i) return;
      const ks = d.skupina ? a.filter(x => x.skupina === d.skupina).length : 1;
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.skupina || d.nazev)}<span class="pozn">${ks > 1 ? `všech ${ks} ks` : 'jen tento díl'}</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni([d], ks * app.p.tisk.kusu, 6, 220), 'radlo - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl'));
      el.appendChild(b);
    });
  }
  function exportKalibrace() { if (lzeExport() && zajistiKalibraci()) app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 200), 'radlo - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl'); }
  $('btnKalibrace').addEventListener('click', exportKalibrace); $('btnKalibrace2').addEventListener('click', exportKalibrace);

  /* ---------- výkres (společný s vymackavac_tuby/vykres.js) ---------- */
  function vykresTed() {
    const d = new Date(), q = app.p, oo = K.odvozene(q);
    let pohledy = [];
    if (wasm) { try { pohledy = K.postav(wasm, q, { pohledy: true }).pohledy; } catch (e) { /* výkres bez pohledů */ } }
    const jeden = Object.assign({}, q, { tisk: Object.assign({}, q.tisk, { kusu: 1 }) });
    return VYTU_VYK.vykres(q, oo, {
      dilo: DILO, druh: N.druh[q.druh], rozmery: K.rozmery(q, oo), poznamka: 'Tiskem neověřeno – vůle vyzkoušejte kalibračními vzorky.',
      datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, pohledy, material: K.MATERIALY[q.tisk.material].nazev,
      kusovnik: model ? K.kusovnik(jeden, model).map(x => [x.nazev, x.ks, x.pozn]) : [], hmotnost: model ? K.odhadSlicer(model.dily, jeden).g : 0,
    });
  }
  const kresliVykres = () => { $('vykresNahled').innerHTML = VYTU_VYK.svg(vykresTed()); };
  let pismoSlib = null;
  const PISMO = 'LiberationSans-Regular.ttf';
  function nactiPismo() {
    if (window.FONTY_JS && window.FONTY_JS[PISMO]) return Promise.resolve(window.FONTY_JS[PISMO]);
    return pismoSlib || (pismoSlib = new Promise(hotovo => {
      const s = document.createElement('script'); s.src = 'stitky_panely/fonty/' + PISMO + '.js';
      s.onload = () => hotovo((window.FONTY_JS || {})[PISMO] || null); s.onerror = () => { pismoSlib = null; hotovo(null); };
      document.head.appendChild(s);
    }));
  }
  async function vykresPdf() {
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      app.stahni(VYTU_VYK.pdf(window.jspdf.jsPDF, vykresTed(), { pismo, nazev: app.p.nazev || DILO, tvurce: DILO }).output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => app.stahni(VYTU_VYK.svg(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml');
  for (const [id, f] of [['btnVykresPdf', vykresPdf], ['btnVykresPdf2', vykresPdf], ['btnVykresSvg', vykresSvg], ['btnVykresSvg2', vykresSvg]]) $(id).addEventListener('click', f);
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && /tisk|kalibrace/.test(stavZobr.rezim)); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tKontext', h => { stavZobr.kontext = h; zobraz(false); }, true);
  app.prepinac('tTisk', h => { if (h) stavZobr.rezim = 'tisk'; else if (stavZobr.rezim === 'tisk') stavZobr.rezim = 'sestava'; zobraz(true); });

  app.start({ manifold: {
    ok: w => { wasm = w; prepocitej(); },
    chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; prepocitej(); },
  } });
  window.RADLO_UI = { get p() { return app.p; }, get model() { return model; }, nahled, app, nastavRezim };
})();
