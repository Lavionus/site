/* Ovládací hlavice – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro hlavice zvláštní: druh, viditelnost polí, souhrny, výsledky, mechanika, kusovník, výkres, export).
   Náhled = KNOF_NAHLED. Režimy: sestava (se šroubem / maticí), díly, tisk (díly na podložce), kalibrace. */
/* global OVH, OVH_MECH, OVH_VYK, KNOF_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = OVH.fmt, N = OVH.NAZVY;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, o = null, wasm = null, model = null, mech = null, chybaStavby = '', chybaJadra = '';
  const stavZobr = { rezim: 'sestava', kontext: true };
  const nahled = KNOF_NAHLED.vytvorNahled($('platno'));

  const app = G3D.aplikace({
    typ: 'ovladaci_hlavice', nazev: 'Ovládací hlavice', klic: 'webapp_ovladaci_hlavice', soubor: 'hlavice',
    normalizuj: OVH.normalizuj, vychozi: () => OVH.predvolba('hvezda_m8'),
    ulozProjekt: OVH.ulozProjekt, nactiProjekt: OVH.nactiProjekt, popis: OVH.popis,
    vezmi: OVH.vezmi, poloz: OVH.poloz,
    predNaplnenim: q => {
      moznosti($('f_pvl'), Object.fromEntries(OVH.VLOZENI[q.pouzdro.typ].map(v => [v, N.vlozeni[v]])));
      moznosti($('f_pvel'), Object.fromEntries((q.pouzdro.typ === 'vrat' ? Object.keys(OVH.VRATY) : OVH.VELIKOSTI).map(v => [v, v])));
    },
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Hlavice'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', c: 'tKontext' },
    diry: true,
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  function moznosti(sel, obj) {
    const h = sel.value;
    sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
    if (h && obj[h] !== undefined) sel.value = h;
  }
  moznosti($('f_vt'), N.vroubek);
  moznosti($('f_gt'), N.hrib);
  moznosti($('f_ptyp'), N.pouzdro);
  moznosti($('f_ppoj'), N.pojistka);
  const materialy = Object.fromEntries(Object.entries(OVH.MATERIALY).map(([k, m]) => [k, m.nazev]));
  moznosti($('f_material'), materialy); moznosti($('f_mmat'), materialy);
  // druh = dlaždice: tvar z první předvolby druhu, pouzdro, vůle, tisk a výpočty zůstávají
  const PRVNI = { hvezdice: 'hvezda_m8', vroubek: 'vroubek_m5_vlozka', tulipan: 'tulipan_m8', hrib: 'dlan_m10' };
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    const druh = b.dataset.dlazdice;
    if (druh === app.p.druh) return;
    const v = OVH.predvolba(PRVNI[druh]), q = OVH.kopie(app.p);
    for (const k of ['druh', 'telo', 'hvezdice', 'vroubek', 'tulipan', 'hrib', 'naboj', 'podlozka']) q[k] = v[k];
    q.tisk.poloha = 'auto';
    app.nahrad(OVH.normalizuj(q).p);
  }));

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    const pz = p.pouzdro, typ = pz.typ, hrib = p.druh === 'hrib';
    const sHloubkou = !pz.pruchozi && (typ === 'vlozka' || typ === 'zavit' || (typ === 'matice' && pz.vlozeni !== 'shora'));
    const sPruchozim = typ === 'vlozka' || typ === 'zavit' || (typ === 'matice' && pz.vlozeni !== 'shora');
    document.querySelectorAll('[data-druh],[data-nehrib],[data-neboule],[data-vroubek],[data-hrib],[data-podlozka],[data-miska],[data-krytka],[data-pricny],[data-pouzdro],[data-vic-vlozeni],[data-hloubka],[data-pruchozi],[data-odsazeni]').forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.druh && !seznam(d.druh).includes(p.druh)) vid = false;
      if (d.nehrib && hrib) vid = false;
      if (d.neboule && hrib && p.hrib.tvar === 'koule') vid = false;
      if (d.vroubek && !seznam(d.vroubek).includes(p.vroubek.typ)) vid = false;
      if (d.hrib && !seznam(d.hrib).includes(p.hrib.tvar)) vid = false;
      if (d.podlozka && !p.podlozka.pouzit) vid = false;
      if (d.miska && !p.miska.pouzit) vid = false;
      if (d.krytka && !(p.miska.pouzit && p.miska.krytka)) vid = false;
      if (d.pricny && !p.pricny.pouzit) vid = false;
      if (d.pouzdro && !seznam(d.pouzdro).includes(typ)) vid = false;
      if (d.vicVlozeni && OVH.VLOZENI[typ].length < 2) vid = false;
      if (d.hloubka && !sHloubkou) vid = false;
      if (d.pruchozi && !sPruchozim) vid = false;
      if (d.odsazeni && !['matice', 'hlava6', 'inbus', 'vrat'].includes(typ)) vid = false;
      el.hidden = !vid;
    });
    $('lVyska').textContent = hrib ? 'Výška hlavy' : 'Výška úchopu';
    $('nNaboj').textContent = hrib ? 'Krk' : 'Náboj';
    $('lOdsazeni').textContent = pz.vlozeni === 'zespodu' ? 'Zapuštění od čela' : pz.vlozeni === 'shora' ? 'Zapuštění pod vrch' : 'Dno pod kapsou (0 = auto)';
    $('lS').textContent = typ === 'inbus' || typ === 'vrat' ? 'Průměr hlavy' : 'Otvor klíče s';
    $('lM').textContent = typ === 'matice' ? 'Výška matice' : 'Výška hlavy';
    $('lVuleM').textContent = typ === 'matice' ? 'Matice' : 'Hlava šroubu';
    o = OVH.odvozene(p);
    const k = o.kapsa;
    $('napTelo').textContent = hrib
      ? (p.hrib.tvar === 'koule' ? `Koule Ø ${fmt(p.telo.prumer)} na krku – pod koulí kužel 45° (tiskne se dnem dolů bez podpor). Výška ${fmt(o.Ztop, 1)} mm.` : `Hlava: lem ${fmt(p.hrib.lem)} mm a klenba; pod hlavou kužel 45° ke krku. Celková výška ${fmt(o.Ztop, 1)} mm.`)
      : '';
    if (!hrib) $('napTelo').innerHTML = `<span>Celková výška ${fmt(o.Ztop, 1)} mm.</span> <span>${o.kuzel ? 'Kužel 45° pod úchopem umožní tisk dnem dolů.' : 'Rovný spodek – tiskne se vrchem dolů.'}</span>`;
    if (o.hv) $('napHvezdice').textContent = `Lalok na obvodu ${fmt(o.hv.spicka, 1)} mm, u kořene ${fmt(o.hv.koren, 1)} mm; dno výřezu R ${fmt(o.hv.rv, 2)} mm ve vzdálenosti ${fmt(o.R - o.hv.h, 1)} mm od osy.`;
    if (p.druh === 'vroubek') $('napVroubek').textContent = `Rozteč na obvodu ${fmt(2 * Math.PI * o.R / p.vroubek.pocet, 2)} mm.` + (p.vroubek.typ === 'krizovy' ? ' Křížové = dvě šroubovice proti sobě (diamanty).' : p.vroubek.typ === 'sikmy' ? ' Šikmé vroubky jsou šroubovice – při tisku bez podpor.' : '');
    if (hrib) $('napHrib').textContent = o.prohl ? `Prohlubně ve výšce ${fmt(o.prohl.z, 1)} mm, šířka ${fmt(o.prohl.sirka, 1)} mm; bez podpor do hloubky ${fmt(0.29 * o.prohl.rd, 1)} mm.` : 'Bez prohlubní – hladká hlava.';
    $('napPouzdro').textContent = {
      matice: { zespodu: 'Matice se zasune zespodu z dosedacího čela; při utažení se opře přímo o upínaný díl.', shora: 'Matice se vloží shora, tyč prochází zespodu – krytka otvor zakryje.',
        bok: 'Matice se zasune štěrbinou z boku (ve výřezu); strop štěrbiny se přemostí.', pauza: 'Matice je zachycená uvnitř: tisk se ve vypočtené výšce zastaví, matice se vloží a tisk pokračuje.' }[pz.vlozeni],
      hlava6: pz.vlozeni === 'pauza' ? 'Hlava je zachycená uvnitř (pauza tisku) – šroub nelze vyjmout.' : 'Šroub se šestihrannou hlavou se vloží shora; dno pod hlavou nese upínací sílu.',
      inbus: pz.vlozeni === 'pauza' ? 'Válcová hlava zachycená uvnitř pauzou tisku.' : 'Válcová hlava v kulaté kapse – proti protočení drtivá žebra, kolík v krytce (zapadne do inbusu), nebo lepidlo.',
      vrat: 'Vratový šroub: hlava v kulaté kapse, čtyřhran pod ní nedovolí protočení.',
      vlozka: 'Zatavovací vložka se zatlačí páječkou zespodu; otvor je o 1 mm hlubší kvůli roztavenému plastu.',
      zavit: 'Závit vytištěný přímo – pro občasné povolování; náběh 45° u ústí. Vůli vylaďte kalibračním vzorkem.',
    }[typ];
    $('napRozmery').textContent = k.tvar === 'hex' ? `Použito s ${fmt(k.s, 2)} × ${fmt(k.h, 2)} mm (${p.pouzdro.s > 0 || p.pouzdro.m > 0 ? 'vlastní' : typ === 'matice' ? 'ISO 4032' : 'ISO 4017'}).`
      : typ === 'inbus' || typ === 'vrat' ? `Použito hlava Ø ${fmt(k.s, 2)} × ${fmt(k.h, 2)} mm (${p.pouzdro.s > 0 || p.pouzdro.m > 0 ? 'vlastní' : typ === 'inbus' ? 'ISO 4762' : 'DIN 603, typické – ověřit'}).`
        : typ === 'vlozka' ? `Použito otvor Ø ${fmt(k.Dv0, 2)} × ${fmt(k.Lv0, 1)} mm (${p.pouzdro.vlozkaD > 0 || p.pouzdro.vlozkaL > 0 ? 'vlastní' : 'typické – ověřit u výrobce'}).`
          : `Závit ${k.vel} × ${fmt(k.P, 2)} (ISO hrubý).`;
  }

  /* ---------- přepočet ---------- */
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = OVH.kontroly(p);
    o = OVH.odvozene(p);
    model = null; chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    if (wasm && !chyby) {
      try {
        model = OVH.postav(wasm, p, { kalibrace: stavZobr.rezim === 'kalibrace', obrysy: true });
        o = model.o;
        H = H.concat(OVH.kontrolyModelu(p, model));
      } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (wasm) chybaStavby = 'Model nelze sestavit – opravte chybu v záložce Kontrola.';
    mech = OVH_MECH.spocitej(p, o);
    H = H.concat(mech.hlaseni);
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxTvar', 'boxPouzdro'] });
    souhrny();
    vypisVysledky();
    vypisMechaniku();
    vypisTisk();
    vypisKusovnik();
    exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }
  function souhrny() {
    const t = p.telo, k = o.kapsa;
    TrubkyGui.souhrn('sTelo', `Ø ${fmt(t.prumer)} × ${fmt(o.Ztop, 1)} mm`, true);
    TrubkyGui.souhrn('sHvezdice', `${p.hvezdice.laloku} laloků · výřez ${fmt(p.hvezdice.hloubka)}`, true);
    TrubkyGui.souhrn('sVroubek', `${p.vroubek.pocet} × ${N.vroubek[p.vroubek.typ]}`, true);
    TrubkyGui.souhrn('sTulipan', `${p.tulipan.laloku} laloky${p.tulipan.rozevreni > 0 ? ` · ${fmt(p.tulipan.rozevreni, 0)}°` : ''}`, true);
    TrubkyGui.souhrn('sHrib', `${N.hrib[p.hrib.tvar]}${p.hrib.prohlubni ? ` · ${p.hrib.prohlubni} prohlubní` : ''}`, true);
    TrubkyGui.souhrn('sNaboj', p.naboj.vyska > 0 || p.druh === 'hrib' ? `Ø ${fmt(p.naboj.prumer)} × ${fmt(p.naboj.vyska)}` : 'bez náboje', p.naboj.vyska > 0);
    const dop = [p.podlozka.pouzit ? `podložka Ø ${fmt(p.podlozka.prumer)}` : '', p.miska.pouzit ? (p.miska.krytka ? 'miska + krytka' : 'miska') : ''].filter(Boolean).join(' · ');
    TrubkyGui.souhrn('sDoplnky', dop || 'nic', !!dop);
    TrubkyGui.souhrn('sPouzdro', `${N.pouzdro[k.typ]} · ${k.vel}${OVH.VLOZENI[k.typ].length > 1 ? ' · ' + N.vlozeni[k.vlozeni] : ''}`, true);
    const vlastni = p.pouzdro.s > 0 || p.pouzdro.m > 0 || p.pouzdro.vlozkaD > 0 || p.pouzdro.vlozkaL > 0;
    TrubkyGui.souhrn('sRozmery', vlastni ? 'vlastní' : 'podle normy', vlastni);
    const v = p.vule;
    TrubkyGui.souhrn('sVule', k.tvar === 'zavit' ? `závit ${fmt(v.zavit, 2)}` : k.typ === 'vlozka' ? `vložka ${fmt(v.vlozka, 2)} · dřík ${fmt(v.sroub, 2)}` : `${fmt(v.matice, 2)} · dřík ${fmt(v.sroub, 2)}`, true);
    TrubkyGui.souhrn('sPricny', o.pricny ? `Ø ${fmt(2 * o.pricny.r, 1)} v ${fmt(o.pricny.z, 1)} mm` : 'bez', !!o.pricny);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  const tridaVyuziti = x => (x > 1 ? 'chyba-t' : x > 0.7 ? 'mez-t' : 'ok-t');
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d'), k = o.kapsa;
    // lícované rozměry z odvozených hodnot – i bez modelu
    const r = [];
    if (k.tvar === 'hex') { r.push([`Kapsa šestihranu ${k.vel}`, `s ${fmt(k.S, 2)}`, `${fmt(k.s, 2)} + vůle ${fmt(p.vule.matice, 2)}; přes rohy ${fmt(k.E, 2)}`]); r.push(['Hloubka kapsy', fmt(k.Hk, 2), `${k.typ === 'matice' ? 'matice' : 'hlava'} ${fmt(k.h, 2)} + vůle`]); }
    if (k.tvar === 'kruh' && k.typ !== 'vlozka') { r.push([`Kapsa hlavy ${k.vel}`, `Ø ${fmt(k.D, 2)}`, `hloubka ${fmt(k.Hk, 2)}`]); if (k.typ === 'vrat') r.push(['Čtyřhran', `${fmt(k.a, 2)} × ${fmt(k.a, 2)}`, `hloubka ${fmt(k.f, 2)}`]); }
    if (k.typ === 'vlozka') r.push([`Otvor vložky ${k.vel}`, `Ø ${fmt(k.D, 2)}`, `hloubka ${fmt(k.Lv, 1)} (vložka ${fmt(k.Lv0, 1)} + 1)`]);
    if (k.tvar === 'zavit') r.push([`Závit ${k.vel} × ${fmt(k.P, 2)}`, `Ø ${fmt(2 * k.rMaj, 2)} / ${fmt(2 * k.rMin, 2)}`, k.pruchozi ? 'průchozí' : `délka ${fmt(k.Lz, 1)}`]);
    else if (k.otvory.length) r.push(['Otvor dříku', `Ø ${fmt(k.dS, 2)}`, k.pruchozi ? 'průchozí' : `do ${fmt(Math.min(k.konec, o.Ztop), 1)} mm`]);
    if (k.pauza) r.push(['Pauza tisku', `${fmt(k.pauza.z, 2)} mm`, `před vrstvou č. ${k.pauza.vrstva}`]);
    if (o.miska) r.push(['Miska', `Ø ${fmt(2 * o.miska.r, 2)}`, `hloubka ${fmt(o.miska.h, 2)}`]);
    if (o.krytka) r.push(['Krytka', `Ø ${fmt(2 * o.krytka.r, 2)}`, o.krytka.kolik ? `kolík s ${fmt(o.krytka.kolik.s, 2)} × ${fmt(o.krytka.kolik.delka, 1)}` : `vůle ${fmt(p.vule.krytka, 2)}`]);
    if (o.pricny) r.push(['Příčný otvor', `Ø ${fmt(2 * o.pricny.r, 2)}`, `ve výšce ${fmt(o.pricny.z, 1)}`]);
    $('tabRozmery').innerHTML = '<tr><th>Lícovaný prvek</th><th class="c">Rozměr</th><th>Pozn.</th></tr>' + r.map(x => `<tr><td>${esc(x[0])}</td><td class="c">${x[1]}</td><td>${esc(x[2])}</td></tr>`).join('');
    if (!model) { el.innerHTML = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', chybaStavby); karta.innerHTML = ''; $('vSit').innerHTML = ''; return; }
    const mat = OVH.MATERIALY[p.tisk.material], dily = model.dily;
    const V = dily.reduce((s, d) => s + d.objem, 0) * p.tisk.kusu;
    const od = G3D.odhadTisku(V, mat.hustota, { dilu: dily.length * p.tisk.kusu });
    const b = G3D.obal(dily[0].poz);
    let h = box('Rozměry', `Ø ${fmt(2 * o.R, 1)} × ${fmt(b[5] - b[2], 1)} mm`, `${N.druh[p.druh]} hlavice`);
    h += box('Pouzdro', `${k.vel}`, `${N.pouzdro[k.typ]}${OVH.VLOZENI[k.typ].length > 1 ? ' · ' + N.vlozeni[k.vlozeni] : ''}`);
    h += box('Moment rukou', `${fmt(mech.M, 1)} N·m`, p.mech.moment > 0 ? 'zadaný' : { prsty: 'odhad – konečky prstů', ruka: 'odhad – celou rukou', dlan: 'odhad – dlaní' }[mech.uchop.druh]);
    h += box('Osová síla', `${fmt(mech.F, 0)} N`, `≈ ${fmt(mech.F / 9.81, 0)} kg · k ${fmt(p.mech.k, 2)}`, tridaVyuziti(mech.maxV));
    h += box('Objem', `${fmt(V / 1000, 1)} cm³`, p.tisk.kusu > 1 ? `${p.tisk.kusu} sady, plné díly` : 'plné díly');
    h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, `${mat.nazev}, plné díly`);
    h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
    h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad');
    h += box('Tisková poloha', o.poloha === 'vrch' ? 'vrchem dolů' : 'dnem dolů', p.tisk.poloha === 'auto' ? 'zvoleno automaticky' : 'zadáno ručně');
    el.innerHTML = h;
    const tit = { sestava: 'Sestava', dily: 'Díly', tisk: 'Díly k tisku', kalibrace: 'Kalibrační vzorek' }[stavZobr.rezim];
    karta.innerHTML = `<div class="titul">${tit}</div><b>Ø ${fmt(2 * o.R, 1)} × ${fmt(o.Ztop, 1)}</b> mm · ${N.druh[p.druh]}<br>${N.pouzdro[k.typ]} <b>${k.vel}</b><br>≈ <b>${fmt(mech.M, 1)}</b> N·m → <b>${fmt(mech.F / 1000, 2)}</b> kN`;
    const kont = model.dily.concat(model.kalibrace).map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx) }));
    $('vSit').innerHTML = kont.map(({ d, k: c }) => box('Síť', c.uzavrena && d.teles === 1 ? '✔ těsná' : '✖ netěsná', `<span>${esc(d.nazev)}</span> · <span>${c.trojuhelniku} trojúhelníků</span>`, c.uzavrena && d.teles === 1 ? 'ok-t' : 'chyba-t')).join('')
      + box('Stavba', `${model.cas} ms`, 'manifold-3d');
  }
  function vypisMechaniku() {
    const m = mech;
    let h = box('Moment', `${fmt(m.M, 2)} N·m`, p.mech.moment > 0 ? `zadaný · odhad rukou ${fmt(m.Mruka, 1)} N·m` : `odhad: ${fmt(m.uchop.F)} N na obvodu × ${fmt(m.uchop.f, 2)} (${m.uchop.popis})`);
    h += box('Osová síla šroubu', `${fmt(m.F, 0)} N`, `F = M / (k · d) = ${fmt(m.M * 1000, 0)} / (${fmt(p.mech.k, 2)} · ${fmt(o.kapsa.d)})`);
    h += box('Největší využití', `${fmt(m.maxV * 100, 0)} %`, `dovolené ${fmt(m.dov, 1)} MPa (${m.mat.nazev} / ${fmt(OVH_MECH.BEZPECNOST, 1)})`, tridaVyuziti(m.maxV));
    h += box('Doporučený tisk', `${m.perimetru} perimetrů`, (o.poloha === 'vrch' ? `výplň ${m.vypln} %, vrchem dolů` : `výplň ${m.vypln} %, dnem dolů`));
    $('vMech').innerHTML = h;
    $('tabMech').innerHTML = '<thead><tr><th>Namáhání</th><th class="c">Hodnota</th><th class="c">Mez</th><th class="c">Využití</th><th>Pozn.</th></tr></thead><tbody>'
      + m.radky.map(x => `<tr><td>${esc(x.nazev)}</td><td class="c">${fmt(x.hodnota, x.jedn === 'N' ? 0 : 1)} ${x.jedn}</td><td class="c">${fmt(x.mez, x.jedn === 'N' ? 0 : 1)} ${x.jedn}</td><td class="c ${tridaVyuziti(x.vyuziti)}">${fmt(x.vyuziti * 100, 0)} %</td><td>${esc(x.pozn)}</td></tr>`).join('') + '</tbody>';
    $('napMech').innerHTML = '<span>Síla ruky je odhad pro dospělého: konečky prstů ≈ 45 N, celou rukou ≈ 80 N, dlaní ≈ 110 N na obvodu; laloky přenesou víc díky tvarovému styku.</span> '
      + '<span>Pevnost tištěného plastu silně závisí na tisku – mez je pevnost / 2,5; přes vrstvy (střih závitu) je nižší.</span> '
      + '<span>Pro trvale utahované spoje volte PETG, ASA nebo PA; PLA pod trvalým tlakem teče.</span>';
  }
  function vypisTisk() {
    const mat = OVH.MATERIALY[p.tisk.material], k = o.kapsa;
    let h = box('Materiál', mat.nazev, p.tisk.material === 'PLA' ? 'pevné, ale pod trvalým tlakem teče' : p.tisk.material === 'PA' ? 'nejodolnější, sušit' : 'vhodný na upínací hlavice');
    h += box('Poloha', o.poloha === 'vrch' ? 'vrchem dolů' : 'dnem dolů', p.tisk.poloha === 'auto' ? 'automaticky' : 'ručně');
    if (k.pauza) h += box('Pauza tisku', `${fmt(k.pauza.z, 2)} mm`, `před vrstvou č. ${k.pauza.vrstva} – vložte ${k.typ === 'matice' ? 'matici' : 'šroub'}`, 'mez-t');
    if (k.stropy.some(s => s.dolu)) h += box('Strop kapsy', { mustkova: 'můstková vrstva', obetovana: 'obětovaná vrstva', zadny: 'bez úpravy' }[p.tisk.mostek], `vrstva ${fmt(p.tisk.vrstva, 2)} mm`);
    h += box('Doporučení', `${mech.perimetru} perimetrů`, `výplň ${mech.vypln} % · kolem pouzdra plně`);
    $('vTisk').innerHTML = h;
  }

  /* ---------- kusovník ---------- */
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = OVH.kusovnik(p, model);
    $('kusovnik').innerHTML = `<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr</th><th>Pozn.</th></tr></thead><tbody>`
      + r.map(x => {
        let roz = '';
        if (x.d) { const b = G3D.obal(x.d.poz); roz = `${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}`; }
        return `<tr class="${x.druh}"><td>${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${roz}</td><td>${esc(x.pozn)}</td></tr>`;
      }).join('') + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl, 🛒 = nakupovaný díl. Délku šroubu L zvolte podle upínaného dílu.</p>';
  }

  /* ---------- náhled ---------- */
  const kusy = () => G3D.tiskoveRozlozeni(model.dily, app.p.tisk.kusu, 6, 220);
  function zajistiKalibraci() {
    if (model && !model.kalibrace.length) {
      try { model = Object.assign(model, { kalibrace: OVH.postav(wasm, app.p, { kalibrace: true }).kalibrace }); } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); return false; }
    }
    return !!model;
  }
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim;
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(model.kalibrace.length ? G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 400) : null, { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else nahled.nastav(model.sestava.filter(d => !d.kontext || (r === 'sestava' && stavZobr.kontext)), { novyPohled });
    $('legPrevisy').hidden = !((r === 'tisk' || r === 'kalibrace') && nahled.stav.previsy);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if (r === 'kalibrace') zajistiKalibraci();
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
    if (model) vypisVysledky();
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_ovladaci_hlavice_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of OVH.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = OVH.predvolba(v.id);
        q.tisk = Object.assign(OVH.kopie(app.p.tisk), { poloha: 'auto' });
        q.vule = OVH.kopie(app.p.vule); q.mech = OVH.kopie(app.p.mech);
        app.nahrad(q);
        nahled.pohled('iso');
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
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'ovladaci hlavice - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Hlavice'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2) return;
    for (const d of model.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">jen tento díl</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni([d], app.p.tisk.kusu, 6, 220), 'ovladaci hlavice - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  function exportKalibrace() {
    if (!lzeExport() || !zajistiKalibraci()) return;
    app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 400), 'ovladaci hlavice - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
  }
  $('btnKalibrace').addEventListener('click', exportKalibrace);
  $('btnKalibrace2').addEventListener('click', exportKalibrace);

  /* ---------- výkres ---------- */
  function vykresTed() {
    const d = new Date(), mat = OVH.MATERIALY[app.p.tisk.material];
    const kus = model ? OVH.kusovnik(app.p, model).map(x => [x.nazev, x.ks, x.pozn]) : [];
    const g = model ? model.dily.reduce((s, x) => s + x.objem * mat.hustota / 1000, 0) : 0;
    return OVH_VYK.vykres(app.p, model ? model.o : OVH.odvozene(app.p), {
      datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, kusovnik: kus, hmotnost: g, material: mat.nazev, obrysy: model ? model.obrysy : null,
    });
  }
  function kresliVykres() { $('vykresNahled').innerHTML = OVH_VYK.svg(vykresTed()); }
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
  async function vykresPdf() {
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = OVH_VYK.pdf(window.jspdf.jsPDF, vykresTed(), { pismo, nazev: app.p.nazev || 'Hlavice' });
      app.stahni(doc.output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => app.stahni(OVH_VYK.svg(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml');
  $('btnVykresPdf').addEventListener('click', vykresPdf); $('btnVykresPdf2').addEventListener('click', vykresPdf);
  $('btnVykresSvg').addEventListener('click', vykresSvg); $('btnVykresSvg2').addEventListener('click', vykresSvg);
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && (stavZobr.rezim === 'tisk' || stavZobr.rezim === 'kalibrace')); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tKontext', h => { stavZobr.kontext = h; zobraz(false); }, true);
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
  window.OVH_UI = { get p() { return app.p; }, get model() { return model; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim };
})();
