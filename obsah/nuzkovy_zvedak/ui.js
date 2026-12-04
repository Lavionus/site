/* Nůžkové zvedáky – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro zvedáky zvláštní: viditelnost polí, souhrny, výsledky, kusovník, mechanika s grafy, simulace zdvihu
   s bočním pohledem, výroba a šablony, výkres, export po dílech, posuvník polohy a přehrávání).
   Náhled = KARDAN_NAHLED (díly s maticemi, pohyb bez stavby geometrie). Režimy náhledu: sestava, tisk, kalibrace. */
/* global NUZKY, NUZKY_GEOM, NUZKY_VYK, PANTO_SAB, KARDAN_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const K = NUZKY, GE = NUZKY_GEOM, VY = NUZKY_VYK, fmt = K.fmt, RAD = Math.PI / 180;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, wasm = null, model = null, klicModelu = '', chybaStavby = '', chybaJadra = '', o = null;
  const stavZobr = { rezim: 'sestava', poloha: 0.5, anim: 0, smer: 1 };
  const nahled = KARDAN_NAHLED.vytvorNahled($('platno'));

  const app = G3D.aplikace({
    typ: 'nuzkovy_zvedak', nazev: 'Nůžkový zvedák', klic: 'webapp_nuzkovy_zvedak', soubor: 'nuzkovy_zvedak', diry: true,
    normalizuj: K.normalizuj, vychozi: () => K.predvolba('stolek'),
    ulozProjekt: K.ulozProjekt, nactiProjekt: K.nactiProjekt, popis: K.popis,
    vezmi: K.vezmi, poloz: K.poloz,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(dilyKTisku()), app.p.nazev || 'Nůžkový zvedák'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka' },
    zmenaTematu: () => { prepocitej(); },
  });

  /* ---------- výběry ---------- */
  $('f_material').innerHTML = Object.entries(K.MATERIALY).map(([k, v]) => `<option value="${k}">${esc(v.nazev)}</option>`).join('');
  $('f_vm').innerHTML = Object.entries(K.VYROBA).map(([k, v]) => `<option value="${k}">${esc(v.nazev)}</option>`).join('');
  $('f_vm').addEventListener('change', e => { app.zmen(q => K.nastavMaterial(q, e.target.value)); app.naplnFormular(); });
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.dlazdice === app.p.druh) return;
    const q = K.predvolba(b.dataset.dlazdice);
    q.tisk = K.kopie(app.p.tisk); q.diry = app.p.diry;
    app.nahrad(q);
    nahled.pohled('iso');
  }));

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    const d = p.druh, vyr = p.vyroba.material !== 'tisk', desky = d === 'stolek' || d === 'rameno';
    document.querySelectorAll('[data-desky],[data-stolek],[data-nekal],[data-nepar],[data-rucne],[data-kloub],[data-tisk],[data-pohon],[data-tisteny]').forEach(el => {
      const ds = el.dataset;
      let vid = true;
      if (ds.desky && !desky) vid = false;
      if (ds.stolek && d !== 'stolek') vid = false;
      if (ds.nekal && d === 'kalibrace') vid = false;
      if (ds.nepar && d === 'par') vid = false;
      if (ds.rucne && p.zdvih.auto) vid = false;
      if (ds.kloub && (vyr ? 'sroub' : p.klouby.typ) !== ds.kloub) vid = false;
      if (ds.tisk && vyr) vid = false;
      if (ds.pohon && !seznam(ds.pohon).includes(p.pohon.typ)) vid = false;
      if (ds.tisteny && !(p.pohon.typ === 'sroub' && p.pohon.tyc === 'tisteny')) vid = false;
      el.hidden = !vid;
    });
    $('f_vm').value = p.vyroba.material;
    const rameno = d === 'rameno';
    $('lHmin').textContent = rameno ? 'Výsuv složeno' : d === 'par' ? 'Výška nůžek složeno' : 'Výška složeno';
    $('lHmax').textContent = rameno ? 'Výsuv rozloženo' : d === 'par' ? 'Výška nůžek rozloženo' : 'Výška rozloženo';
    $('nZdvih').textContent = rameno ? 'Výsuv a články' : 'Zdvih a články';
    $('nPlosina').textContent = rameno ? 'Úchyty na koncích' : 'Plošina a podstava';
    $('lPs').textContent = rameno ? 'Šířka úchytu' : 'Šířka plošiny';
    $('lPd').textContent = rameno ? 'Délka úchytu' : 'Délka plošiny';
    $('lM').textContent = rameno ? 'Osová síla na konci' : 'Náklad';
    $('napZdvih').textContent = rameno
      ? 'Výsuv = vzdálenost líce nástěnného úchytu od líce koncové desky. Kluzné konce jezdí ve svislých drážkách vidlic.'
      : d === 'par' ? 'Výška nůžek = vzdálenost spodních a horních kloubů (bez desek). Koncové otvory připojte k vlastní konstrukci.'
        : 'Výška = od stolu po horní plochu plošiny (desky + osy kloubů + nůžky).';
    $('napPlosina').textContent = rameno
      ? 'Nástěnný úchyt a koncová deska mají vidlice – stěny po obou stranách nůžek s pevným otvorem a drážkou.'
      : 'Plošina je horní deska; spodní deska je delší o ložisko pohonu. Stěny s otvorem a drážkou stojí vně obou nůžek.';
    $('napVyroba').textContent = vyr
      ? `Ramena a desky z materiálu ${K.VYROBA[p.vyroba.material].nazev} podle šablony 1:1 (záložka 🛠 Výroba). Klouby jsou šrouby; ostatní drobné díly můžete vytisknout.`
      : 'Díly se tisknou na 3D tiskárně. Pro výrobu ramen a desek z překližky nebo hliníku zvolte jiný materiál – vznikne šablona 1:1.';
    $('napKlouby').textContent = vyr ? `Šrouby ${p.klouby.sroub} s podložkami a pojistnou maticí DIN 985 – otvory vrtat podle šablony.`
      : p.klouby.typ === 'cep' ? 'Tištěný čep se štěrbinou: ozuby se stlačí a zacvaknou za posledním dílem. Příčné osy jdou skrz obě nůžky.'
        : `Šroub ${p.klouby.sroub} s podložkami a pojistnou maticí – dotáhnout jen do volného chodu. Příčné osy jsou šroub nebo závitová tyč přes obě nůžky.`;
    $('napVedeni').textContent = { drazka: 'Čep klouže přímo v drážce stěny – nejjednodušší, nejvíc tření.', kolecko: 'Kolečko jede po desce (dole) a pod plošinou (nahoře); drážka jen vede, nenese.', kluzak: 'Kluzák (blok s otvorem) jezdí v drážce a rozloží tlak – méně opotřebení stěny.' }[p.ulozeni.vedeni];
    $('napPohon').textContent = {
      sroub: p.pohon.tyc === 'tisteny' ? 'Tištěná tyč s přírubou a šestihranem pro kliku, tištěná matice v nosiči – mazat. Únosnost je menší než u ocelové tyče.' : `Ocelová závitová tyč ${p.pohon.tyc} (DIN 976), matice zasunutá v nosiči, ložisko na spodní desce s maticemi z obou stran, klika s maticí.`,
      paka: 'Táhlo se posouvá rukou; zuby na horní hraně a západka v ložisku drží výšku. Zvednutím ouška západky se plošina spustí.',
      pruzina: 'Pružina nebo plynová vzpěra mezi ložiskem a nosičem nadlehčí náklad – Mechanika spočítá potřebnou sílu. Výšku drží táhlo se západkou.',
    }[p.pohon.typ];
    $('napZatizeni').textContent = rameno ? 'Síla podél výsuvu (tlak na konci) – pro výpočet síly na kluzné konce a napětí ramen.' : 'Hmotnost nákladu na plošině; vlastní hmotnost plošiny a ramen se přičte.';
  }

  /* ---------- přepočet ---------- */
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = K.kontroly(p);
    o = K.odvozene(p);
    chybaStavby = chybaJadra;
    const kal = stavZobr.rezim === 'kalibrace' || p.tisk.kalibrace;
    const q = K.kopie(p); delete q.nazev; delete q.sestaveni; delete q.mech.rezerva;
    const klic = JSON.stringify(q) + kal;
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
    if (!stavZobr.anim) stavZobr.poloha = p.sestaveni.poloha;
    nastavPosuvniky();
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxNuzky', 'boxKlouby'] });
    vypisVysledky();
    souhrny();
    vypisMechaniku();
    kresliSim();
    exportDilu();
    vypisVyrobu();
    if (!$('vykresObsah').closest('[hidden]')) kresliVykres();
  }
  const thTed = () => K.thetaZPolohy(o, stavZobr.poloha);
  function nastavPosuvniky() {
    const v = String(Math.round(stavZobr.poloha * 1000));
    $('rozsahPoloha').value = v; $('simPoloha').value = v;
    popisPolohy();
  }
  function popisPolohy() {
    if (!o) return;
    const th = thTed(), h = K.vyskaZUhlu(o, th);
    const t = p.druh === 'rameno' ? `výsuv ${fmt(h, 0)} mm · θ ${fmt(th / RAD, 1)}°` : `h ${fmt(h, 0)} mm · θ ${fmt(th / RAD, 1)}°`;
    $('popPoloha').textContent = t; $('simPopis').textContent = `${t} · x ${fmt(o.L * Math.cos(th), 1)} mm`;   // t se přeloží vnořeným vzorem
    for (const id of ['rozsahPoloha', 'simPoloha']) $(id).setAttribute('aria-valuetext', `${t}`);
  }
  const N = K.NAZVY;
  function souhrny() {
    const kal = p.druh === 'kalibrace';
    TrubkyGui.souhrn('sZdvih', kal ? '' : `${fmt(p.zdvih.min, 0)}–${fmt(p.zdvih.max, 0)} mm · ${p.clanky}× · L ${fmt(o.L, 0)}${p.zdvih.auto ? ' (návrh)' : ''}`, true);
    TrubkyGui.souhrn('sRamena', `${fmt(o.w, 1)} × ${fmt(o.t, 1)} · ${o.pocetRamen} ks`, true);
    if (o.desky) TrubkyGui.souhrn('sPlosina', `${fmt(o.horni.D, 0)} × ${fmt(o.horni.Lx, 0)}${o.druh === 'stolek' ? ` · rozteč ${fmt(o.b, 0)}` : ''}`, true);
    TrubkyGui.souhrn('sVyroba', o.vyr ? `${o.mat.nazev}` : '3D tisk', o.vyr);
    TrubkyGui.souhrn('sKlouby', o.zac ? `čep Ø ${fmt(o.d, 1)} · otvor Ø ${fmt(o.dh, 2)}` : `${p.klouby.sroub} · otvor Ø ${fmt(o.dh, 2)}`, true);
    if (o.desky) TrubkyGui.souhrn('sVedeni', `${N.vedeni[o.vedeni]} · drážka ${fmt(o.drazka.delka, 1)} mm`, true);
    if (o.pohon) TrubkyGui.souhrn('sPohon', o.pohon === 'sroub' ? `${o.tyc.tisteny ? `tištěná Ø ${fmt(o.tyc.d, 0)} × ${fmt(o.tyc.P, 1)}` : p.pohon.tyc} · ${fmt(o.otacek, 1)} ot.` : N.pohon[o.pohon], true);
    TrubkyGui.souhrn('sZatizeni', `${fmt(p.zatizeni.hmotnost, 1)} kg`, true);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  const dilyKTisku = () => (model ? model.tisk.filter(d => !d.vyroba).concat(p.tisk.kalibrace && p.druh !== 'kalibrace' ? model.kalibrace : []) : []);
  /** Kupované díly do kusovníku. */
  const navic = () => K.spojovaci(p, o).map(x => [x.oznaceni, x.kusu]).filter(x => x[1] > 0);
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d');
    if (!model) { el.innerHTML = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', chybaStavby); karta.innerHTML = ''; $('vSit').innerHTML = ''; $('kusovnik').innerHTML = ''; $('vKal').innerHTML = ''; return; }
    const mat = K.MATERIALY[p.tisk.material], dily = dilyKTisku(), V = dily.reduce((s, d) => s + d.objem, 0);
    const od = G3D.odhadTisku(V, mat.hustota, { dilu: dily.length });
    let h = '';
    if (p.druh !== 'kalibrace') {
      h += box(o.druh === 'rameno' ? 'Výsuv' : 'Zdvih', `${fmt(p.zdvih.min, 0)}–${fmt(p.zdvih.max, 0)} mm`, `${o.n} ${o.n === 1 ? 'článek' : o.n < 5 ? 'články' : 'článků'} · θ ${fmt(o.thMin / RAD, 1)}–${fmt(o.thMax / RAD, 1)}°`);
      h += box('Ramena', `${o.pocetRamen} × ${fmt(o.L, 1)} mm`, `${fmt(o.w, 1)} × ${fmt(o.t, 1)} mm, otvory Ø ${fmt(o.dh, 2)}${p.zdvih.auto ? ' · délka navržená' : ''}`);
      h += box('Posuv kluzného konce', `${fmt(o.posuv, 1)} mm`, `x ${fmt(o.xMin, 1)}–${fmt(o.xMax, 1)} mm${o.desky ? ` · drážka ${fmt(o.drazka.delka, 1)} mm` : ''}`);
      if (o.druh !== 'par') {
        const f0 = K.sila(p, o, o.thMin);
        h += box('Síla na pohon (dole)', `${fmt(f0.F, 0)} N`, `největší ve spodní poloze · nahoře ${fmt(K.sila(p, o, o.thMax).F, 0)} N`, f0.F > 300 ? 'mez-t' : '');
      }
      if (o.pohon === 'sroub') h += box('Klika', `${fmt(o.otacek, 1)} otáček`, `na celý zdvih · stoupání ${fmt(o.tyc.P, 2)} mm`);
    }
    h += box('Díly k tisku', `${dily.length}`, `${model.dily.filter(d => !d.vyroba).length} různých · podložka ${fmt(p.tisk.podlozkaX, 0)} × ${fmt(p.tisk.podlozkaY, 0)}`);
    h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, `${mat.nazev}, plné díly`);
    h += box('Filament', `${fmt(od.metru, 1)} m`, `průměr 1,75 mm · ${fmt(V / 1000, 1)} cm³`);
    h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad, plné díly');
    if (o.vyr) { const Vv = model.dily.filter(d => d.vyroba).reduce((s, d) => s + d.objem * d.kusu, 0); h += box('Díly z materiálu', `${fmt(Vv / 1000 * o.mat.hustota, 0)} g`, `${o.mat.nazev} – ramena a desky (bez šroubů)`); }
    el.innerHTML = h;
    const radky = model.dily.concat(p.tisk.kalibrace && p.druh !== 'kalibrace' ? model.kalibrace : []);
    $('kusovnik').innerHTML = `<table class="tabulka"><thead><tr><th>Díl</th><th class="c">Kusů</th><th class="c">Rozměr</th><th class="c">Objem</th></tr></thead><tbody>`
      + radky.map(d => { const b = G3D.obal(d.poz); return `<tr><td>${esc(d.nazev)}${d.vyroba ? ` <span class="napoveda">(${esc(o.mat.nazev)})</span>` : ''}</td><td class="c">${d.kusu}</td><td class="c">${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}</td><td class="c">${fmt(d.objem / 1000, 2)} cm³</td></tr>`; }).join('')
      + navic().map(([t, n]) => `<tr><td colspan="3">+ ${esc(t)}</td><td class="c">${n} ks</td></tr>`).join('') + '</tbody></table>';
    const titul = { sestava: 'Sestava', tisk: 'Díly k tisku', kalibrace: 'Kalibrační vzorek' }[stavZobr.rezim];
    karta.innerHTML = `<div class="titul">${titul}</div>${esc(N.druh[p.druh])}${p.druh !== 'kalibrace' ? `<br>${fmt(p.zdvih.min, 0)}–${fmt(p.zdvih.max, 0)} mm · <b>${o.n}</b>×` : ''}<br><b>${dily.length}</b> dílů · <b>${fmt(od.g, 0)}</b> g ${esc(mat.nazev)}`;
    $('vSit').innerHTML = model.dily.concat(model.kalibrace).map(d => { const k = KRAB.kontrolaSite(d.poz, d.idx), ok = k.uzavrena && d.teles === 1; return box('Síť – ' + esc(d.nazev), ok ? '✔ těsná' : '✖ chyba', `${k.trojuhelniku} trojúhelníků, objem ${fmt(d.objem / 1000, 2)} cm³`, ok ? 'ok-t' : 'chyba-t'); }).join('')
      + box('Stavba', `${model.cas} ms`, 'manifold-3d');
    const kr = p.tisk.krok;
    $('vKal').innerHTML = [1, 2, 3, 4, 5].map(i => box(`Vzorek ${i}`, `otvor ${fmt(o.v + (i - 3) * kr, 2)}`, `Ø ${fmt(o.d + o.v + (i - 3) * kr, 2)} · drážka +${fmt(Math.max(0, o.vD + (i - 3) * kr), 2)}`, i === 3 ? 'ok-t' : '')).join('');
  }

  /* ---------- mechanika ---------- */
  function graf(data, osaX, rady, opt = {}) {
    const W = 300, H = 150, l = 40, r = 8, t = 8, b = 24;
    const xs = data.map(d => d[osaX]), x0 = Math.min(...xs), x1 = Math.max(...xs);
    const ys = rady.flatMap(q => data.map(d => d[q.k]).filter(Number.isFinite)), y0 = opt.y0 !== undefined ? opt.y0 : Math.min(0, ...ys), y1 = Math.max(...ys) * 1.05 || 1;
    const X = x => l + (x - x0) / ((x1 - x0) || 1) * (W - l - r), Y = y => H - b - (y - y0) / ((y1 - y0) || 1) * (H - t - b);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.popis || '')}">`;
    for (let i = 0; i <= 4; i++) { const yy = y0 + (y1 - y0) * i / 4; s += `<line class="mrizka-g" x1="${l}" x2="${W - r}" y1="${Y(yy)}" y2="${Y(yy)}"/><text class="popis-osy" x="${l - 4}" y="${Y(yy) + 3}" text-anchor="end">${fmt(yy, yy < 10 ? 1 : 0)}</text>`; }
    for (let i = 0; i <= 4; i++) { const xx = x0 + (x1 - x0) * i / 4; s += `<text class="popis-osy" x="${X(xx)}" y="${H - 8}" text-anchor="middle">${fmt(xx, 0)}</text>`; }
    s += `<line class="osa" x1="${l}" x2="${W - r}" y1="${H - b}" y2="${H - b}"/><line class="osa" x1="${l}" x2="${l}" y1="${t}" y2="${H - b}"/>`;
    rady.forEach((q, i) => { s += `<polyline class="${i ? 'cara2' : 'cara'}" points="${data.filter(d => Number.isFinite(d[q.k])).map(d => `${X(d[osaX]).toFixed(1)},${Y(d[q.k]).toFixed(1)}`).join(' ')}"/>`; });
    if (opt.max) { const m = data.reduce((a, d) => (d[rady[0].k] > a[rady[0].k] ? d : a), data[0]); s += `<circle class="bod maxbod" cx="${X(m[osaX])}" cy="${Y(m[rady[0].k])}" r="4"/>`; }
    if (opt.ted !== undefined) s += `<line class="ted" x1="${X(opt.ted)}" x2="${X(opt.ted)}" y1="${t}" y2="${H - b}"/>`;
    s += `<text class="popis-osy" x="${W - r}" y="${H - b - 4}" text-anchor="end">${esc(opt.xpopis || '')}</text></svg>`;
    return `<div class="graf"><h3>${esc(opt.nadpis)}</h3>${s}<div class="legenda">${rady.map((q, i) => `<span><i class="${i ? 'l2' : ''}"></i>${esc(q.nazev)}</span>`).join('')}</div></div>`;
  }
  function vypisMechaniku() {
    if (p.druh === 'kalibrace') { $('vMech').innerHTML = box('Mechanika', '–', 'pro kalibrační vzorek se nepočítá'); $('grafy').innerHTML = ''; $('tabPrubeh').innerHTML = ''; return; }
    const kol = o.kolize, f0 = K.sila(p, o, o.thMin), f1 = K.sila(p, o, o.thMax), ra = K.rameno(p, o, o.thMin), stb = K.stabilita(p, o, o.thMax);
    let h = box('Úhel ramen θ', `${fmt(o.thMin / RAD, 1)}–${fmt(o.thMax / RAD, 1)}°`, kol.ok ? `bez srážek ${fmt(kol.min, 1)}–${fmt(kol.max, 1)}°` : 'srážka v každé poloze', kol.ok && o.thMin / RAD >= kol.min - 1e-6 && o.thMax / RAD <= kol.max + 1e-6 ? 'ok-t' : 'chyba-t');
    h += box('Výška z posuvu', `h(x) = ${fmt(o.h0, 1)} + ${o.n}·√(${fmt(o.L, 1)}² − x²)`, `x ${fmt(o.xMin, 1)}–${fmt(o.xMax, 1)} mm, posuv ${fmt(o.posuv, 1)} mm`);
    h += box('Převod dh/dx', `${fmt(o.n / Math.tan(o.thMin), 1)} → ${fmt(o.n / Math.tan(o.thMax), 2)}`, 'dole – nahoře (mm výšky na mm posuvu)');
    if (o.druh !== 'par') {
      h += box('Síla na pohon', `${fmt(f0.F, 0)} N`, `ve spodní poloze (bez tření ${fmt(f0.ideal, 0)} N) · nahoře ${fmt(f1.F, 0)} N · W = ${fmt(o.W, 1)} N`, f0.F > 300 ? 'mez-t' : '');
      if (o.pohon === 'sroub') {
        const m0 = K.moment(p, o, f0.F), m1 = K.moment(p, o, f1.F);
        h += box('Moment na tyči', `${fmt(m0.zdvih, 2)} N·m`, `dole · nahoře ${fmt(m1.zdvih, 2)} N·m · spouštění ${fmt(m0.spust, 2)} N·m`);
        h += box('Síla na klice', `${fmt(m0.ruka, 1)} N`, `rameno ${fmt(p.pohon.klika, 0)} mm · účinnost ${fmt(m0.ucinnost * 100, 0)} %`, m0.ruka > 60 ? 'mez-t' : '');
        h += box('Otáčky na zdvih', `${fmt(o.otacek, 1)}`, `stoupání ${fmt(o.tyc.P, 2)} mm`);
        h += box('Samosvornost', m0.samosvorny ? '✔ drží' : '✖ prokluzuje', `λ ${fmt(m0.lam, 2)}° ${m0.samosvorny ? '<' : '>'} ρ′ ${fmt(m0.rho, 1)}° (μ ${fmt(p.pohon.treni, 2)})`, m0.samosvorny ? 'ok-t' : 'chyba-t');
      }
      if (o.pohon === 'paka' || o.pohon === 'pruzina') h += box('Krok aretace', `${fmt(o.n * p.pohon.zub * Math.tan(o.thMax), 1)}–${fmt(o.n * p.pohon.zub / Math.tan(o.thMin), 1)} mm`, `výšky na zub ${fmt(p.pohon.zub, 1)} mm (nahoře – dole)`);
      if (o.pohon === 'pruzina') { const pr = K.pruzina(p, o); h += box('Pružina / vzpěra', `${fmt(pr.Fdole, 0)} → ${fmt(pr.Fnahore, 0)} N`, `dole → nahoře · plynová vzpěra ≈ ${fmt(pr.vzpera, 0)} N, zdvih ${fmt(pr.zdvih, 0)} mm`); }
      h += box('Napětí ramen', `${fmt(ra.sigma, 1)} MPa`, `orientačně, dole · dovolené ${fmt(ra.dov, 0)} MPa (${o.mat.nazev})`, ra.sigma > ra.dov ? 'chyba-t' : 'ok-t');
      h += box('Průhyb ramene', `${fmt(ra.delta, 2)} mm`, `konec ramene · E ${fmt(o.mat.E, 0)} MPa`);
      h += box('Čep kluzného kloubu', `${fmt(ra.Fcep, 0)} N`, `smyk ${fmt(ra.tau, 1)} MPa (dovol. ${fmt(ra.tauDov, 0)})`, ra.tau > ra.tauDov ? 'chyba-t' : '');
      if (o.druh === 'stolek') h += box('Klopení nahoře', `${fmt(stb.Fmin, 1)} N`, `boční síla v těžišti nákladu (${fmt(stb.hc, 0)} mm) · náklon ${fmt(stb.uhelKlopeni, 0)}°`, stb.uhelKlopeni < 10 ? 'mez-t' : '');
    }
    $('vMech').innerHTML = h;
    const data = K.prubeh(p, o, 60), ted = o.L * Math.cos(thTed());
    let g = '';
    if (o.druh !== 'par') g += graf(data, 'x', [{ k: 'F', nazev: 'síla F (N)' }, { k: 'Fideal', nazev: 'bez tření' }], { nadpis: 'Síla na pohon přes celý zdvih – maximum dole', xpopis: 'x (mm)', max: true, ted, popis: 'Graf síly na pohon' });
    g += graf(data, 'x', [{ k: 'h', nazev: o.druh === 'rameno' ? 'výsuv (mm)' : 'výška h (mm)' }], { nadpis: o.druh === 'rameno' ? 'Výsuv podle posuvu x' : 'Výška podle posuvu x', xpopis: 'x (mm)', ted, popis: 'Graf výšky' });
    g += graf(data, 'x', [{ k: 'th', nazev: 'θ (°)' }], { nadpis: 'Úhel ramen podle posuvu x', xpopis: 'x (mm)', ted, popis: 'Graf úhlu' });
    if (o.pohon === 'sroub') g += graf(data, 'x', [{ k: 'T', nazev: 'moment (N·m)' }], { nadpis: 'Moment na závitové tyči', xpopis: 'x (mm)', max: true, ted, popis: 'Graf momentu' });
    $('grafy').innerHTML = g;
    const vyb = data.filter((d, i) => i % 6 === 0);
    $('tabPrubeh').innerHTML = `<thead><tr><th class="c">Poloha</th><th class="c">x</th><th class="c">θ</th><th class="c">${o.druh === 'rameno' ? 'Výsuv' : 'h'}</th>${o.druh !== 'par' ? '<th class="c">F</th>' : ''}${o.pohon === 'sroub' ? '<th class="c">M</th>' : ''}</tr></thead><tbody>`
      + vyb.map(d => `<tr><td class="c">${fmt(d.f * 100, 0)} %</td><td class="c">${fmt(d.x, 1)}</td><td class="c">${fmt(d.th, 1)}°</td><td class="c">${fmt(d.h, 1)}</td>${o.druh !== 'par' ? `<td class="c">${fmt(d.F, 0)} N</td>` : ''}${o.pohon === 'sroub' ? `<td class="c">${fmt(d.T, 2)} N·m</td>` : ''}</tr>`).join('') + '</tbody>';
  }

  /* ---------- simulace (boční pohled) ---------- */
  function kresliSim() {
    if (!o || p.druh === 'kalibrace') { $('bokSvg').innerHTML = ''; $('vSim').innerHTML = ''; return; }
    if ($('bokSvg').closest('[hidden]') && !stavZobr.anim) return;
    const th = thTed();
    $('bokSvg').innerHTML = VY.bokSvg(p, o, th);
    const f = K.sila(p, o, th), kol = K.kolize(o, th);
    $('vSim').innerHTML = box(o.druh === 'rameno' ? 'Výsuv' : 'Výška', `${fmt(K.vyskaZUhlu(o, th), 1)} mm`, `θ ${fmt(th / RAD, 1)}° · x ${fmt(o.L * Math.cos(th), 1)} mm`)
      + (o.druh !== 'par' ? box('Síla na pohon', `${fmt(f.F, 0)} N`, o.pohon === 'sroub' ? `moment ${fmt(K.moment(p, o, f.F).zdvih, 2)} N·m` : 'v této poloze') : '')
      + box('Srážky', kol.length ? `✖ ${kol.length}` : '✔ žádné', kol.length ? esc(kol[0].text) : 'v této poloze', kol.length ? 'chyba-t' : 'ok-t');
  }
  document.querySelector('[data-zalozka="simulace"]').addEventListener('click', () => setTimeout(kresliSim, 0));
  document.querySelector('[data-zalozka="mechanika"]').addEventListener('click', () => setTimeout(vypisMechaniku, 0));
  function nastavPolohu(f, ulozit) {
    stavZobr.poloha = Math.max(0, Math.min(1, f));
    nastavPosuvniky();
    pohni3d();
    kresliSim();
    if (ulozit) app.zmen(q => { q.sestaveni.poloha = Math.round(stavZobr.poloha * 1000) / 1000; });
  }
  for (const id of ['rozsahPoloha', 'simPoloha']) {
    $(id).addEventListener('input', e => { zastavAnimaci(); nastavPolohu(Number(e.target.value) / 1000, false); });
    $(id).addEventListener('change', e => nastavPolohu(Number(e.target.value) / 1000, true));
  }
  function zastavAnimaci() {
    if (stavZobr.anim) cancelAnimationFrame(stavZobr.anim);
    stavZobr.anim = 0;
    for (const id of ['btnAnim', 'btnSimPrehrat']) $(id).setAttribute('aria-pressed', 'false');
    $('btnAnim').textContent = '▶'; $('btnSimPrehrat').textContent = '▶ Přehrát zdvih';
  }
  function prehraj() {
    if (stavZobr.anim) { zastavAnimaci(); return; }
    if (stavZobr.rezim !== 'sestava') nastavRezim('sestava');
    for (const id of ['btnAnim', 'btnSimPrehrat']) $(id).setAttribute('aria-pressed', 'true');
    $('btnAnim').textContent = '⏸'; $('btnSimPrehrat').textContent = '⏸ Zastavit';
    let posl = 0;
    const krok = t => {
      stavZobr.anim = requestAnimationFrame(krok);
      if (t - posl < 33) return;
      const dt = posl ? Math.min(0.1, (t - posl) / 1000) : 0.033; posl = t;
      let f = stavZobr.poloha + stavZobr.smer * dt / 3;
      if (f >= 1) { f = 1; stavZobr.smer = -1; } else if (f <= 0) { f = 0; stavZobr.smer = 1; }
      nastavPolohu(f, false);
    };
    stavZobr.anim = requestAnimationFrame(krok);
  }
  $('btnAnim').addEventListener('click', prehraj);
  $('btnSimPrehrat').addEventListener('click', prehraj);
  document.addEventListener('visibilitychange', () => { if (document.hidden) zastavAnimaci(); });

  /* ---------- 3D náhled ---------- */
  function zobraz(novyPohled) {
    p = app.p;
    if (!o) o = K.odvozene(p);
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    $('rezPoloha').hidden = stavZobr.rezim !== 'sestava' || p.druh === 'kalibrace';
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim, sirka = Math.max(p.tisk.podlozkaX, 200);
    if (r === 'tisk') nahled.nastav(G3D.tiskoveRozlozeni(dilyKTisku(), 1, 6, sirka), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(G3D.tiskoveRozlozeni(p.druh === 'kalibrace' ? model.dily : model.kalibrace, 1, 6, 160), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else nahled.nastav(GE.sestava(model, p, thTed()), { novyPohled });
    $('legPrevisy').hidden = !((r === 'tisk' || r === 'kalibrace') && nahled.stav.previsy);
  }
  function pohni3d() {
    if (!model || stavZobr.rezim !== 'sestava' || p.druh === 'kalibrace') return;
    nahled.pohni(GE.sestava(model, p, thTed()).map(d => d.mat), false);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', predchozi = stavZobr.rezim;
    stavZobr.rezim = r;
    if (r !== 'sestava') zastavAnimaci();
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); if (!(r === 'kalibrace' && model && !model.kalibrace.length)) return; }
    if (r === 'kalibrace' && model && !model.kalibrace.length && p.druh !== 'kalibrace') { prepocitej(); return; }
    zobraz(predchozi !== r);
    if (model) vypisVysledky();
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));

  /* ---------- výroba ---------- */
  const nahStr = { i: 0 };
  const strany = () => VY.sablony(app.p, app.p.vyroba.format);
  function kresliNahledSablony() {
    const el = $('sablonaNahled');
    if (el.closest('[hidden]')) return;
    if (!o || p.druh === 'kalibrace') { el.innerHTML = ''; $('popStrana').textContent = ''; return; }
    const s = strany();
    nahStr.i = Math.max(0, Math.min(nahStr.i, s.length - 1));
    el.innerHTML = PANTO_SAB.svgStrana(s[nahStr.i]);
    $('popStrana').textContent = `strana ${nahStr.i + 1} / ${s.length}`;
  }
  $('btnStrPred').addEventListener('click', () => { nahStr.i--; kresliNahledSablony(); });
  $('btnStrDal').addEventListener('click', () => { nahStr.i++; kresliNahledSablony(); });
  document.querySelector('[data-zalozka="vyroba"]').addEventListener('click', () => setTimeout(kresliNahledSablony, 0));
  function postup() {
    if (p.druh === 'kalibrace') return ['Vytiskněte destičku s otvory, stěnu s drážkami a zkušební čep (kluzák).', 'Najděte otvor, ve kterém se čep (šroub) točí volně bez viklání, a drážku, ve které čep nebo kluzák lehce jezdí.', 'Číslo 1–5 odpovídá vůli −2 až +2 kroky – přepište Vůli otvoru a Vůli drážky.'];
    const k = [];
    if (o.vyr) k.push('Vytiskněte šablonu 1:1 (změřte kontrolní čtverec), nalepte na materiál, vyvrtejte otvory a vyřízněte obrysy a drážky.');
    else k.push('Vytiskněte kalibrační vzorek a nastavte vůli otvoru a drážky; pak vytiskněte všechny díly (záložka Tisk).');
    k.push(o.zac ? 'Spojte ramena do nůžek: v každém článku kříž (střední otvory), články na koncích k sobě – vnější rameno (vrstva 0) vždy z vnější strany. Čepy zacvakněte zvenku.'
      : 'Spojte ramena do nůžek: v každém článku kříž (střední otvory), články na koncích k sobě – vnější rameno (vrstva 0) vždy z vnější strany. Šrouby dotáhněte jen do volného chodu.');
    if (o.desky) {
      k.push(o.druh === 'stolek' ? 'Spodní pevný kloub: příčná osa skrz stěnu, vnější rameno a trubku mezi nůžkami.' : 'Spodní pevný kloub: příčná osa skrz stěnu, vnější rameno a rozpěrku.');
      k.push({ kolecko: 'Kluzný kloub: osa v drážce s kolečky, kolečko mezi stěnou a vnitřním ramenem.', kluzak: 'Kluzný kloub: osa přes kluzáky v drážkách stěn, rozpěrka mezi stěnou a vnitřním ramenem.', drazka: 'Kluzný kloub: osa v drážce, rozpěrka mezi stěnou a vnitřním ramenem.' }[o.vedeni]);
      if (o.pohon === 'sroub') k.push(o.tyc.tisteny ? 'Tištěnou matici zasuňte do nosiče, tyč prostrčte ložiskem zevnitř (příruba uvnitř), našroubujte do matice a nasaďte kliku na šestihran.' : `Matici M${o.tyc.d} zasuňte do kapsy nosiče, tyč prostrčte ložiskem a nosičem, u ložiska podložky a matice z obou stran (zakontrovat), na konec kliku s maticí.`);
      if (o.pohon === 'paka' || o.pohon === 'pruzina') k.push('Táhlo připevněte šroubem M3 v nosiči, prostrčte kanálem ložiska a západku nasaďte na šroub M3 nad kanálem – zub padne do hřebínku.');
      k.push(o.druh === 'rameno' ? 'Koncovou desku nasaďte stejně (pevný kloub a drážka na stejné straně jako dole) a vyzkoušejte celý výsuv – nic nesmí drhnout ani narážet.' : 'Horní desku nasaďte stejně (pevný kloub vlevo, drážka vpravo) a vyzkoušejte celý zdvih – nic nesmí drhnout ani narážet.');
      if (o.druh === 'rameno') k.push('Nástěnný úchyt přišroubujte vruty s hmoždinkami; kluzné konce jezdí ve svislých drážkách.');
    }
    k.push('Klouby a drážky namažte (silikon, PTFE) – plast na plast nemažte olejem s rozpouštědly.');
    return k;
  }
  function vypisVyrobu() {
    $('napVyrobaTab').textContent = o.vyr ? `Ramena a desky z materiálu ${o.mat.nazev} podle šablony 1:1; otvory Ø ${fmt(o.dh, 1)} vrtat podle středů.`
      : 'Šablona 1:1 slouží i pro výrobu ramen a desek bez 3D tiskárny (překližka, hliník – zvolte vlevo Materiál a výroba). Kusovník spojovacího materiálu platí pro obojí.';
    const sp = K.spojovaci(p, o);
    $('tabSpoj').innerHTML = sp.length ? '<thead><tr><th>Položka</th><th>Kde</th><th class="c">Kusů</th></tr></thead><tbody>'
      + sp.map(x => `<tr><td>${esc(x.oznaceni)}</td><td>${esc(x.popis)}</td><td class="c">${x.kusu || '–'}</td></tr>`).join('') + '</tbody>' : '<tbody><tr><td>Bez spojovacího materiálu.</td></tr></tbody>';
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
  async function pdfStran(str, pripona) {
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = PANTO_SAB.pdfStranky(window.jspdf.jsPDF, str, { pismo, nazev: app.p.nazev || 'Nůžkový zvedák' });
      app.stahni(doc.output('blob'), app.jmeno(pripona), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  for (const id of ['btnSablonaPdf', 'btnSablonaPdf2']) $(id).addEventListener('click', () => { if (app.p.druh === 'kalibrace') { Dialog.info('Kalibrační vzorek nemá šablonu.'); return; } pdfStran(strany(), `_sablona_${app.p.vyroba.format}.pdf`); });
  for (const id of ['btnSablonaSvg', 'btnSablonaSvg2']) $(id).addEventListener('click', () => { if (app.p.druh === 'kalibrace') return; const s = strany(); app.stahni(PANTO_SAB.svgStrana(s[Math.max(0, Math.min(nahStr.i, s.length - 1))]), app.jmeno(`_sablona_${nahStr.i + 1}.svg`), 'image/svg+xml'); });

  /* ---------- výkres ---------- */
  function metaVykresu() {
    const q = app.p, d = new Date();
    const radky = [
      ['Druh', N.druh[q.druh]], ['Zdvih / výsuv', `${fmt(q.zdvih.min, 0)}–${fmt(q.zdvih.max, 0)} mm`], ['Články', String(q.clanky)],
      ['Ramena L × š × t', `${fmt(o.L, 1)} × ${fmt(o.w, 1)} × ${fmt(o.t, 1)} mm`], ['Úhel θ', `${fmt(o.thMin / RAD, 1)}–${fmt(o.thMax / RAD, 1)}°`], ['Posuv x', `${fmt(o.xMin, 1)}–${fmt(o.xMax, 1)} mm`],
      ['Otvory kloubů', `Ø ${fmt(o.dh, 2)} (${o.zac ? `čep Ø ${fmt(o.d, 1)}` : q.klouby.sroub})`],
    ];
    if (o.desky) radky.push(['Vedení', N.vedeni[o.vedeni]], ['Drážka', `${fmt(o.drazka.delka, 1)} × ${fmt(o.hDrazky, 2)} mm`]);
    if (o.pohon) radky.push(['Pohon', o.pohon === 'sroub' ? `${o.tyc.tisteny ? `tištěná Ø ${fmt(o.tyc.d, 0)}` : q.pohon.tyc}, ${fmt(o.otacek, 1)} ot.` : N.pohon[o.pohon]]);
    radky.push(['Materiál', o.vyr ? o.mat.nazev : K.MATERIALY[q.tisk.material].nazev]);
    const kus = model ? model.dily.map(x => [x.nazev, `${x.kusu} ks`]).concat(navic().map(([t, n]) => [t, `${n} ks`])) : [];
    return { radky, kusovnik: kus, nazev: q.nazev, datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, popis: K.popis(q) };
  }
  const vykresTed = () => VY.vykres(app.p, metaVykresu());
  function kresliVykres() { $('vykresObsah').innerHTML = p.druh === 'kalibrace' ? '' : PANTO_SAB.svgStrana(vykresTed()); }
  const svgVykres = () => { if (app.p.druh !== 'kalibrace') app.stahni(PANTO_SAB.svgStrana(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml'); };
  $('btnVykres').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  for (const id of ['btnVykresSvg', 'btnVykresSvg2']) $(id).addEventListener('click', svgVykres);
  for (const id of ['btnVykresPdf', 'btnVykresPdf2']) $(id).addEventListener('click', () => { if (app.p.druh !== 'kalibrace') pdfStran([vykresTed()], '_vykres.pdf'); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => kresliVykres());

  /* ---------- nabídky, export ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_nuzkovy_zvedak_gui', pohled: j => nahled.pohled(j) });
  for (const v of K.PREDVOLBY) {
    const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
    b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
    b.addEventListener('click', () => {
      const q = K.predvolba(v.id);
      q.tisk = K.kopie(app.p.tisk); q.diry = app.p.diry;
      app.nahrad(q);
      nahled.pohled('iso');
    });
    $(v.skupina === 'druh' ? 'seznamDruhu' : 'seznamPredvoleb').appendChild(b);
  }
  function lzeExport() {
    if (!model) { Dialog.chyba(chybaStavby || 'Geometrické jádro se ještě načítá.'); return false; }
    return true;
  }
  const kusy = dily => G3D.tiskoveRozlozeni(dily, 1, 6, Math.max(p.tisk.podlozkaX, 200));
  function exportVse(druh) {
    if (!lzeExport()) return;
    const d = dilyKTisku();
    if (!d.length) { Dialog.info('Všechny díly jsou z materiálu (překližka / hliník) – použijte šablonu 1:1.'); return; }
    if (druh === 'stl') app.stahni(KRAB.stlBinarni(kusy(d), 'nuzkovy zvedak - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(d), app.p.nazev || 'Nůžkový zvedák'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  /** Díly zvlášť – každý jedinečný díl jednou (počet kusů v názvu). */
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model) return;
    for (const d of model.dily) {
      if (d.vyroba) continue;
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">${d.kusu > 1 ? `tiskněte ${d.kusu}×` : 'jen tento díl'}</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(kusy([d]), 'nuzkovy zvedak - ' + d.jmeno), app.jmeno('_' + d.jmeno + (d.kusu > 1 ? `_${d.kusu}x` : '') + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  document.querySelectorAll('[data-export]').forEach(b => b.addEventListener('click', () => {
    if (!lzeExport()) return;
    const co = b.dataset.export;
    if (co === 'kalibrace') {
      let kal = p.druh === 'kalibrace' ? model.dily : model.kalibrace;
      if (!kal.length) {
        try { model = GE.postav(wasm, app.p, { kalibrace: true }); klicModelu = ''; kal = model.kalibrace; } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); return; }
      }
      app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(kal, 1, 6, 200), 'nuzkovy zvedak - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
    } else if (co === 'sestava') {
      const d = GE.sestava(model, p, thTed()).filter(x => !x.nahled).map(GE.presun);
      app.stahni(KRAB.stlBinarni(d, 'nuzkovy zvedak - sestava (vizualizace)'), app.jmeno('_sestava.stl'), 'model/stl');
    }
  }));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && (stavZobr.rezim === 'tisk' || stavZobr.rezim === 'kalibrace')); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tTisk', h => {
    if (h) { stavZobr.rezim = 'tisk'; zastavAnimaci(); }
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
  window.NUZKY_UI = { get p() { return app.p; }, get model() { return model; }, get o() { return o; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim, stavZobr, prehraj, nastavPolohu };
})();
