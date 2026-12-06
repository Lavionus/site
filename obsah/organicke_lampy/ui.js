/* Organické lampy – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro lampy zvláštní: zdroj a tvar jako dlaždice, viditelnost polí, souhrny, výsledky, elektrika,
   stabilita, tisk, kusovník, výkres, export). Náhled = ORL_NAHLED (rozsvícení S). Režimy: sestava, díly, tisk, kalibrace. */
/* global ORL, ORL_STAVBA, ORL_EL, ORL_VYK, ORL_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = ORL.fmt, N = ORL.NAZVY;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, wasm = null, model = null, el = null, st = null, tep = null, chybaStavby = '', chybaJadra = '';
  const stavZobr = { rezim: 'sestava', svit: true };
  const nahled = ORL_NAHLED.vytvor($('platno'));

  const app = G3D.aplikace({
    typ: 'organicke_lampy', nazev: 'Organické lampy', klic: 'webapp_organicke_lampy', soubor: 'lampa',
    normalizuj: ORL.normalizuj, vychozi: () => ORL.pouzijKalibraci(ORL.predvolba('plamen'), kalUlozena()),
    ulozProjekt: ORL.ulozProjekt, nactiProjekt: ORL.nactiProjekt, popis: ORL.popis,
    predNaplnenim: q => { moznosti($('f_typ'), Object.fromEntries(ORL.typyDruhu(q.zdroj.druh))); kresliOtvory(q); },
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(), zpozdeni: 40,
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Lampa'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', s: 'tSvit', c: 'tCisla' },
    diry: true,
    nahodny: q => { const x = ORL.kopie(q); x.tvar.seed = 1 + Math.floor(Math.random() * 99998); x.tvar.variace = Math.max(0.2, x.tvar.variace); return x; },
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  function moznosti(sel, obj) {
    const h = sel.value;
    sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
    if (h && obj[h] !== undefined) sel.value = h;
  }
  const jmena = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.nazev || v]));
  moznosti($('f_barvaSv'), N.barvaSvetla); moznosti($('f_ved'), N.vedeni); moznosti($('f_pruchod'), N.pruchod);
  moznosti($('f_pt'), N.prurez); moznosti($('f_pt2'), N.prurez2); moznosti($('f_po'), N.orientace);
  moznosti($('f_bt'), N.podstava); moznosti($('f_zpl'), jmena(ORL.PLNIVA)); moznosti($('f_zlit'), N.lit);
  moznosti($('f_vy'), jmena(ORL.VYPINACE)); moznosti($('f_st'), jmena(ORL.STMIVACE));
  moznosti($('f_vetr'), N.vetraniRozlozeni); moznosti($('f_vett'), N.vetraniTvar); moznosti($('f_veto'), N.vetraniOdvod); moznosti($('f_vetp'), N.vetraniPrivod);
  moznosti($('f_nap'), N.napajeni); moznosti($('f_zt'), N.zarezTah);
  moznosti($('f_vu'), N.upevneni); moznosti($('f_vn'), N.nozicky); moznosti($('f_ozn'), N.oznaceni); moznosti($('f_stab'), N.stabilizace);
  moznosti($('f_mat'), jmena(ORL.MATERIALY)); moznosti($('f_bar'), jmena(ORL.BARVY));
  moznosti($('f_del'), N.deleni); moznosti($('f_spoj'), N.spoj);
  $('datumDb').textContent = `typické hodnoty ${ORL.DATUM_DB} – ověřit`;
  // typ zdroje: převezme rozměry z databáze
  $('f_typ').addEventListener('change', e => { const v = e.target.value; app.zmen(q => { ORL.nastavTyp(q, q.zdroj.druh, v); if (q.zdroj.druh === 'neon') orientaceProZdroj(q); }); app.naplnFormular(); });
  /** Průměr průřezu aspoň takový, aby se do něj vešla drážka zdroje (po přepnutí zdroje / tvaru). */
  function zajistiPrumer(q) {
    const dr = ORL.drazka(q), potreba = Math.ceil(Math.max((dr.sirka || dr.sirkaNa || 4) + 4.5, (dr.hloubka || 0) * 2 + 3.4));
    if (q.prurez.prumer < potreba) q.prurez.prumer = potreba;
  }
  /** Orientace drážky podle zdroje: pásek a Neon Flex s horním ohybem naplocho (podle ohybu), Neon Flex s bočním ohybem do boku. */
  function orientaceProZdroj(q) {
    const nej = ORL.nejlepsiOrientace(q.zdroj);
    if (q.zdroj.druh === 'neon') q.prurez.orientace = nej;
    else if (q.zdroj.druh === 'pasek' && q.prurez.orientace === 'bok') q.prurez.orientace = nej;
  }
  // dlaždice zdroje světla
  document.querySelectorAll('#paletaZdroju button').forEach(b => b.addEventListener('click', () => {
    const druh = b.dataset.dlazdice;
    if (druh === app.p.zdroj.druh) return;
    app.zmen(q => {
      ORL.nastavTyp(q, druh, Object.keys(ORL.SVETLA[druh])[0]);
      orientaceProZdroj(q);   // pásek se ohýbá jen naplocho, Neon Flex podle typu ohybu
      zajistiPrumer(q);
    });
    app.naplnFormular();
  }));
  // dlaždice tvaru: převezme tvar, průřez a podstavu z předvolby tvaru, zdroj světla zůstane
  document.querySelectorAll('#paletaTvaru button').forEach(b => b.addEventListener('click', () => {
    const druh = b.dataset.tvar;
    if (druh === app.p.tvar.druh) return;
    const v = ORL.predvolba(druh), q = ORL.kopie(app.p);
    q.tvar = v.tvar; q.prurez = v.prurez; q.podstava = v.podstava; q.jazyky = [];
    // orientace drážky podle zdroje: pásek naplocho k ohybu, Neon Flex podle typu ohybu
    orientaceProZdroj(q);
    q.tisk.maxDilu = v.tisk.maxDilu;
    zajistiPrumer(q);
    app.nahrad(ORL.normalizuj(q).p);
    nahled.pohled('iso');
  }));
  $('btnSeed').addEventListener('click', () => { app.zmen(q => { q.tvar.seed = 1 + Math.floor(Math.random() * 99998); }); app.naplnFormular(); });

  /* ---------- vlastní otvory na ovládání (seznam) ---------- */
  const volby = o => Object.entries(o).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('');
  function kresliOtvory(q) {
    const sez = q.elektro.otvory, el = $('seznamOtvoru');
    if (el.dataset.pocet === String(sez.length)) return;
    el.dataset.pocet = String(sez.length);
    const pole = (i, k, lab, jedn, extra = '', tit = '') => `<div class="pole"${extra}><label for="o${i}${k}">${lab}</label><input type="text" inputmode="decimal" class="mm" id="o${i}${k}" data-p="elektro.otvory.${i}.${k}"${tit ? ` title="${tit}"` : ''}><span class="jedn">${jedn}</span></div>`;
    el.innerHTML = sez.map((o, i) => `<div class="otvor" data-otvor="${i}"><div class="otvor-hlava"><b>Otvor ${i + 1}</b><button type="button" class="tl" data-smaz="${i}" title="Odebrat otvor">✕</button></div><div class="mrizka">
      <div class="pole"><label for="o${i}tvar">Tvar</label><select id="o${i}tvar" data-p="elektro.otvory.${i}.tvar" data-typ="text">${volby(N.tvarOtvoru)}</select></div>
      <div class="pole"><label for="o${i}misto">Umístění</label><select id="o${i}misto" data-p="elektro.otvory.${i}.misto" data-typ="text">${volby(N.mistoOtvoru)}</select></div>
      ${pole(i, 'sirka', 'Šířka / Ø', 'mm')}${pole(i, 'vyska', 'Výška', 'mm', ' data-ot-nekruh="1"', 'U D-profilu výška přes plochu')}${pole(i, 'zaobleni', 'Zaoblení', 'mm', ' data-ot-tvar="obdz"')}
      ${pole(i, 'uhel', 'Úhel po obvodu', '°', '', '0° = osa +x, 180° = vpředu (naproti USB-C)')}${pole(i, 'z', 'Výška středu', 'mm', ' data-ot-misto="bok"', '0 = uprostřed stěny')}${pole(i, 'vzdalenost', 'Od středu', 'mm', ' data-ot-misto="vrch"', '0 = automaticky volné místo')}
      ${pole(i, 'stena', 'Stěna u otvoru', 'mm', '', 'Zeslabení pro panelovou montáž (0 = plná stěna)')}${pole(i, 'maticeD', 'Matice Ø', 'mm', '', 'Osazení zevnitř pro panelovou matici (0 = bez)')}${pole(i, 'maticeT', 'Osazení hl.', 'mm')}
    </div></div>`).join('');
  }
  $('btnPridatOtvor').addEventListener('click', () => {
    app.zmen(q => { if (q.elektro.otvory.length < ORL.MAX_OTVORU) q.elektro.otvory.push(Object.assign({}, ORL.OTVOR, { uhel: 180 + 30 * q.elektro.otvory.length })); });
    app.naplnFormular();
  });
  $('seznamOtvoru').addEventListener('click', e => {
    const b = e.target.closest('[data-smaz]'); if (!b) return;
    const i = Number(b.dataset.smaz);
    app.zmen(q => { q.elektro.otvory.splice(i, 1); });
    app.naplnFormular();
  });
  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    // každá věta ve vlastním <span> – i18n překládá celé textové uzly, zřetězené věty by zůstaly česky
    const vety = (...a) => a.filter(Boolean).map(x => `<span>${esc(x)}</span>`).join(' ');
    const z = p.zdroj, t = p.tvar, liteDno = p.zavazi.pouzit && ORL.PLNIVA[p.zavazi.plnivo].lite && p.zavazi.lit === 'dno';
    document.querySelectorAll('[data-otvor]').forEach(k => {
      const o = p.elektro.otvory[Number(k.dataset.otvor)]; if (!o) return;
      k.querySelectorAll('[data-ot-misto]').forEach(e => { e.hidden = e.dataset.otMisto !== o.misto; });
      k.querySelectorAll('[data-ot-tvar]').forEach(e => { e.hidden = e.dataset.otTvar !== o.tvar; });
      k.querySelectorAll('[data-ot-nekruh]').forEach(e => { e.hidden = o.tvar === 'kruh'; });
    });
    document.querySelectorAll('[data-zdroj],[data-nezdroj],[data-zamek],[data-tunel],[data-tamzpet],[data-drat],[data-tvar]:not(button),[data-plochy],[data-rgb],[data-podstava],[data-zavazi],[data-lite],[data-difuzor],[data-usb],[data-vyp],[data-stm],[data-srouby],[data-nozicky],[data-netunel],[data-nepodstava],[data-zarez],[data-jedenkus],[data-vetrani],[data-vetvl],[data-vetbok],[data-vetviko],[data-vetsitka],[data-oznaceni],[data-stab]').forEach(e => {
      const d = e.dataset;
      let vid = true;
      if (d.zdroj && !seznam(d.zdroj).includes(z.druh)) vid = false;
      if (d.nezdroj && seznam(d.nezdroj).includes(z.druh)) vid = false;
      if (d.zamek && !z.zamek) vid = false;
      if (d.tunel && !z.tunel) vid = false;
      if (d.netunel && z.druh === 'filament' && z.tunel) vid = false;
      if (d.nepodstava && seznam(d.nepodstava).includes(p.podstava.tvar)) vid = false;
      if (d.tamzpet && z.vedeni !== 'tamzpet') vid = false;
      if (d.drat && p.elektro.pruchod !== 'drat') vid = false;
      if (d.tvar && !seznam(d.tvar).includes(t.druh)) vid = false;
      if (d.plochy && !['elipsa', 'kapka', 'list'].includes(p.prurez.tvar) && !['elipsa', 'kapka', 'list'].includes(p.prurez.tvar2)) vid = false;
      if (d.rgb && z.barva !== 'rgb') vid = false;
      if (d.podstava && !seznam(d.podstava).includes(p.podstava.tvar)) vid = false;
      if (d.zavazi && !p.zavazi.pouzit) vid = false;
      if (d.lite && !(p.zavazi.pouzit && ORL.PLNIVA[p.zavazi.plnivo].lite)) vid = false;
      if (d.difuzor && !ORL.maDifuzor(p)) vid = false;
      if (d.usb && !p.elektro.usb) vid = false;
      if (d.zarez && p.elektro.napajeni !== 'zarez') vid = false;
      if (d.jedenkus && p.elektro.pruchod !== 'pasek') vid = false;
      if (d.vetrani && !p.vetrani.pouzit) vid = false;
      if (d.vetvl && p.vetrani.rozlozeni !== 'vlastni') vid = false;
      if (d.vetbok && p.vetrani.rozlozeni !== 'bok') vid = false;
      if (d.vetviko && ORL.vetraniEf(p.vetrani).privod !== 'viko') vid = false;
      if (d.vetsitka && !(ORL.vetraniEf(p.vetrani).odvod === 'vrch' || ORL.vetraniEf(p.vetrani).privod === 'viko')) vid = false;   // síťka jen nahoře a ve víčku
      if (d.vyp && !seznam(d.vyp).includes(p.elektro.vypinac)) vid = false;
      if (d.stm && !seznam(d.stm).includes(p.elektro.stmivac)) vid = false;
      if (d.srouby && (p.viko.upevneni !== 'srouby' || liteDno)) vid = false;   // výplň jako dno: malé víčko bez šroubů
      if (d.nozicky && p.viko.nozicky === 'zadne') vid = false;
      if (d.oznaceni && p.oznaceni.styl === 'vypnute') vid = false;
      if (d.stab && p.tisk.stabilizace === 'zadna') vid = false;
      e.hidden = !vid;
    });
    if (z.druh === 'filament' && z.tunel) { const d = $('f_zamek').closest('.zaskrt'); if (d) d.hidden = true; }
    $('napVetrani').innerHTML = !p.vetrani.pouzit ? 'Elektronika a pásek v podstavě hřejí – záložka Elektrika ukáže odhad teploty a doporučí plochu otvorů.'
      : p.vetrani.rozlozeni === 'bok' ? 'Obě řady v boku: přívod co nejníž nad víčkem, odvod co nejvýš pod stropem (komín = rozestup řad), volitelně přesazené po obvodu. Nožičky nejsou potřeba. S komorou závaží vedou otvory průduchy skrz komoru až za přepážku.'
      : vety(ORL.vetraniEf(p.vetrani).odvod === 'vrch' ? 'Odvod horní plochou kolem pat (do vnitřku přepážky, nikdy do výplně); se šikmými lamelami míří otvory ke středu lampy, takže zvenku není vidět dovnitř.'
        : 'Odvod horní částí boku; šikmé lamely stoupají dovnitř, shora není vidět světlo. S komorou závaží vedou otvory průduchy skrz komoru až za přepážku.',
      { viko: 'Přívod víčkem – podstava musí stát na nožičkách.', bok: 'Přívod spodkem boku – nožičky nejsou potřeba.', zadny: 'Bez přívodu vzduch jen pomalu vyměňuje odvod.' }[ORL.vetraniEf(p.vetrani).privod]);
    $('lUhel').textContent = p.elektro.usb ? 'Směr konektoru' : p.elektro.napajeni === 'zarez' ? 'Směr zářezu' : 'Směr ovládání';
    $('lOtacky').textContent = { vlna: 'Půlvln', plamen: 'Stočení jazyků' }[t.druh] || 'Otáčky';
    $('jOtacky').textContent = t.druh === 'vlna' ? 'ks' : 'ot.';
    $('lVetve').textContent = { dna: 'Příček na otáčku', liana: 'Úponků', strom: 'Větví v rozvětvení', vlna: 'Stuh', plamen: 'Jazyků', kapka: 'Smyček', vlastni: 'Kopií kolem osy' }[t.druh] || 'Větve';
    $('lRoz').textContent = t.druh === 'kapka' ? 'Oblost vrcholu' : 'Rozevření nahoře';
    $('lSirka').textContent = t.druh === 'uzel' || t.druh === 'lissajous' ? 'Velikost smyčky' : t.druh === 'strom' ? 'Šířka koruny' : 'Šířka';
    $('nDrazka').textContent = z.druh === 'retez' ? 'Žebra a úchytky' : z.druh === 'filament' && z.tunel ? 'Tunel' : 'Drážka';
    const db = ORL.SVETLA[z.druh][z.typ] || {};
    $('napZdroj').innerHTML = vety({
      pasek: `Pásek se ohýbá jen naplocho (min. R ${fmt(z.rmin, 0)} mm), do boku téměř vůbec – kontrola hlídá křivost trasy. Stříhá se po ${fmt(z.krok, 0)} mm.`,
      filament: `Vlákno ${fmt(z.delka, 0)} mm, ${fmt(z.napeti, 1)} V / ${fmt(z.proud, 0)} mA, + na jednom konci a − na druhém (${fmt(z.konce, 0)} mm nesvítí). Ohne se na R ${fmt(z.rmin, 0)} mm všemi směry.`,
      neon: `Neon Flex ${fmt(z.sirka, 0)} × ${fmt(z.vyska, 0)} mm, ${z.ohyb === 'bok' ? 'ohyb do boku (drážka do boku = binormála)' : 'ohyb naplocho'} na R ${fmt(z.rmin, 0)} mm, druhým směrem jen R ${fmt(z.rminJiny, 0)} mm.`,
      retez: `Drátek Ø ${fmt(z.drat, 1)} mm s LED po ${fmt(z.roztec, 0)} mm se zatlačí mezi dvě žebra; po ${fmt(z.uchytky, 0)} mm jsou vyšší úchytky.`,
    }[z.druh], db.nazev && z.typ !== 'vlastni' ? '' : 'Vlastní rozměry – ověřte měřením.');
    const dr = ORL.drazka(p);
    let tz = '';
    if (z.vedeni === 'tamzpet') {
      const sp = ORL.cesty(p); ORL.dokonciCesty(sp, p);
      const c = sp.cesty.find(x => x.otocka);
      tz = c ? `Tam a zpět: drážky na obou stranách, otočka přes hlavu R ${fmt(c.rHead, 1)} mm – zdroj se ohne na R ${fmt(c.rOtocky, 1)} mm (min. ${fmt(c.rOtockyMin, 1)} mm).` : 'Tam a zpět: drážky na obou stranách (tvar nemá volnou špičku – dva souběžné úseky).';
    }
    $('napDrazka').innerHTML = vety(dr.typ === 'zebra' ? `Štěrbina ${fmt(dr.sterbina, 2)} mm mezi žebry ${fmt(dr.zebro, 1)} mm, úchytky ${fmt(dr.hUchytky, 1)} mm vysoké.`
      : dr.typ === 'tunel' ? `Tunel Ø ${fmt(2 * dr.rt, 2)} mm, průzor ${fmt(dr.pruzor, 2)} mm, nad tunelem ${fmt(dr.zap, 1)} mm.`
        : dr.zamek ? `Drážka ${fmt(dr.sirka, 2)} × ${fmt(dr.hloubka, 2)} mm, otvor ${fmt(dr.otvor, 2)} mm (okraje přečnívají ${fmt(dr.lipE, 2)} mm na stranu – zdroj zacvakne).`   // celé věty – vnořená šablona se nedá přeložit
          : `Drážka ${fmt(dr.sirka, 2)} × ${fmt(dr.hloubka, 2)} mm.`, tz);
    $('napTvar').textContent = {
      spirala: 'Šroubovice vyrůstá ze středu podstavy. Do ~40° od svislice (otáčky × šířka / výška) se tiskne vcelku bez podpor.',
      dna: 'Dva prameny se šikmými příčkami (≥ 50° od vodorovné – tisk bez podpor).',
      liana: 'Stonek se zvlní podle semínka, úponky odbočují na straně proti drážce.',
      strom: 'Kmen se v každém patře rozvětví; větve rostou šikmo vzhůru (do 34° od svislice) a koruna se vejde do zadané šířky.',
      vlna: 'Stuha se vlní v jedné rovině – plochý průřez a drážka do boku; zkroucení ji natočí.',
      uzel: 'Torusový uzel (p, q nesoudělná) stojí na dvou nožkách; prameny se v kříženích samy rozestoupí. Tiskne se obvykle s podporami.',
      lissajous: 'Lissajousův obrazec p : q rozestoupený do hloubky, na dvou nožkách. Tiskne se obvykle s podporami.',
      plamen: 'Jazyky vyrůstají ze středu, rozevřou se a stáčí se k vrcholu.',
      kapka: 'Smyčka ve tvaru kapky (vnořené pro více smyček) – světlo dovnitř. Leží v rovině, takže jde tisknout i jako dvě půlky.',
    }[t.druh];
    $('napPrurez').textContent = p.prurez.orientace === 'bok' ? 'Drážka do boku sleduje binormálu – trasa se v ní ohýbá jen do boku drážky (Neon Flex side bend).' : `Drážka míří ${N.orientace[p.prurez.orientace]}, zúžení ${fmt(p.prurez.zuzeni, 2)} × k vrcholu.`;
    $('napNapajeni').textContent = p.elektro.pruchod === 'pasek'
      ? 'U pat je štěrbina podle zdroje (drážka na ni navazuje bez kroucení, vstup sražený); zdroj se pod hrdlem ohne naplocho a vede volně dutinou podstavy od napájení přes všechny jazyky zpět (doporučená trasa na výkresu), přístupný zespodu.'
      : 'U pat je kulatý otvor pro vodiče.';
    $('napPodstava').innerHTML = vety(`Tiskne se vzhůru nohama; čepy pat zajedou ${fmt(p.podstava.zakotveni, 0)} mm do hrdel v D-profilu (natočení dané drážkou).`,
      p.podstava.tvar === 'korenovy' ? 'Kořeny stromu: podstava je kmen (průměr = kmen, hrana se nezaobluje), kořenová pata s kořeny je samostatný díl – tiskne se dnem na podložce bez podpor (každé místo má jen jednu výšku), nasune se shora na kmen a přilepí; horní plochy obou dílů lícují.' : '');
    {
      const pl = ORL.PLNIVA[p.zavazi.plnivo];
      $('napLiti').innerHTML = !pl.lite ? '' : vety({
        otevrena: 'Podstava je ztracené bednění: postavte ji dnem vzhůru, utěsněte štěrbiny, chodby a otvory (páska, plastelína), nalijte výplň do komory po okraj přepážky, uhlaďte, nechte zrát, pak víčko.',
        vicko: 'Víčko se přišroubuje (zaklapávací lem by se zalil) a výplň se nalije plnicím otvorem (Ø 12 mm), vzduch uniká menším odvzdušněním. Lampa leží vzhůru nohama.',
        dno: 'Bez víčka nad komorou: výplň je zároveň dnem, malé víčko kryje jen elektroniku uprostřed. Lít na fólii na rovné podložce.',
      }[p.zavazi.lit], `Hustota ${String(pl.hustota).replace('.', ',')} g/cm³ (typická – ověřit), ${pl.zrani}.`);
    }
  }

  /* ---------- editor vlastní trasy: dva pohledy (zepředu x–výška, z boku y–výška), tažení bodů, import SVG ---------- */
  const ET = { vybrany: -1, tah: null, body: null };
  const etPohledy = [{ id: 'etZpredu', osa: 0 }, { id: 'etZboku', osa: 1 }];
  const etMapa = cv => { const w = cv.clientWidth, h = cv.clientHeight, m = 12; return { w, h, x: v => m + (v + 1.5) / 3 * (w - 2 * m), y: v => h - m - v / 1.2 * (h - 2 * m), vx: X => (X - m) / (w - 2 * m) * 3 - 1.5, vy: Y => (h - m - Y) / (h - 2 * m) * 1.2 }; };
  function kresliEditor() {
    if (!p || p.tvar.druh !== 'vlastni') return;
    const B = ET.body || p.tvar.body, K0 = ORL.krivkaBodu(B);
    if (ET.vybrany >= B.length) ET.vybrany = -1;   // po Zpět / načtení projektu může mít trasa méně bodů
    for (const pv of etPohledy) {
      const cv = $(pv.id); if (!cv || !cv.clientWidth) continue;
      const dpr = window.devicePixelRatio || 1, W = Math.round(cv.clientWidth * dpr), H2 = Math.round(cv.clientHeight * dpr);
      if (cv.width !== W || cv.height !== H2) { cv.width = W; cv.height = H2; }
      const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cv.clientWidth, cv.clientHeight);
      const M = etMapa(cv);
      g.strokeStyle = css('--border'); g.lineWidth = 1; g.setLineDash([3, 3]);
      g.beginPath(); g.moveTo(M.x(0), M.y(0)); g.lineTo(M.x(0), M.y(1.2)); for (const hh of [0.5, 1]) { g.moveTo(M.x(-1.5), M.y(hh)); g.lineTo(M.x(1.5), M.y(hh)); } g.stroke(); g.setLineDash([]);
      g.fillStyle = css('--border-strong'); g.fillRect(M.x(-1), M.y(0), M.x(1) - M.x(-1), 4);   // podstava
      g.strokeStyle = css('--accent') || '#3b82f6'; g.lineWidth = 2; g.beginPath();
      K0.forEach((q, i) => { const X = M.x(q[pv.osa]), Y = M.y(q[2]); if (i) g.lineTo(X, Y); else g.moveTo(X, Y); }); g.stroke();
      B.forEach((q, i) => {
        g.beginPath(); g.arc(M.x(q[pv.osa]), M.y(q[2]), i === ET.vybrany ? 6 : 4.5, 0, 2 * Math.PI);
        g.fillStyle = i === 0 ? css('--text-muted') : i === ET.vybrany ? css('--text') : css('--bg-panel'); g.fill();
        g.strokeStyle = css('--text'); g.lineWidth = 1.5; g.stroke();
      });
    }
    $('etOdebrat').disabled = !(ET.vybrany > 0 && B.length > 3);
  }
  for (const pv of etPohledy) {
    const cv = $(pv.id); if (!cv) continue;
    const bod = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    cv.addEventListener('pointerdown', e => {
      const B = p.tvar.body, M = etMapa(cv), [X, Y] = bod(e);
      let nej = -1, d = 14;
      B.forEach((q, i) => { const dd = Math.hypot(M.x(q[pv.osa]) - X, M.y(q[2]) - Y); if (dd < d) { d = dd; nej = i; } });
      ET.vybrany = nej;
      if (nej > 0) { ET.tah = { pv, i: nej }; ET.body = B.map(q => q.slice()); cv.setPointerCapture(e.pointerId); }
      kresliEditor();
    });
    cv.addEventListener('pointermove', e => {
      if (!ET.tah || ET.tah.pv !== pv) return;
      const M = etMapa(cv), [X, Y] = bod(e), q = ET.body[ET.tah.i];
      q[pv.osa] = Math.round(Math.min(1.5, Math.max(-1.5, M.vx(X))) * 100) / 100; q[2] = Math.round(Math.min(1.2, Math.max(0, M.vy(Y))) * 100) / 100;
      kresliEditor();
    });
    const pust = () => { if (!ET.tah) return; const B = ET.body; ET.tah = null; ET.body = null; app.zmen(q => { q.tvar.body = B; }); };
    cv.addEventListener('pointerup', pust); cv.addEventListener('pointercancel', pust);
    cv.addEventListener('dblclick', e => {
      const M = etMapa(cv), [X, Y] = bod(e), B = p.tvar.body.map(q => q.slice());
      const nove = [0, 0, Math.min(1.2, Math.max(0, M.vy(Y)))]; nove[pv.osa] = Math.min(1.5, Math.max(-1.5, M.vx(X)));
      if (B.length >= 24) return;
      // vložit do úseku, ke kterému je bod nejblíž (v tomto pohledu)
      let kam = B.length, d = Infinity;
      for (let i = 0; i < B.length - 1; i++) { const a = [M.x(B[i][pv.osa]), M.y(B[i][2])], b = [M.x(B[i + 1][pv.osa]), M.y(B[i + 1][2])], ab = [b[0] - a[0], b[1] - a[1]], l2 = ab[0] ** 2 + ab[1] ** 2 || 1, t2 = Math.max(0, Math.min(1, ((X - a[0]) * ab[0] + (Y - a[1]) * ab[1]) / l2)), dd = Math.hypot(a[0] + ab[0] * t2 - X, a[1] + ab[1] * t2 - Y); if (dd < d) { d = dd; kam = i + 1; } }
      if (kam < B.length) nove[1 - pv.osa] = (B[kam - 1][1 - pv.osa] + B[kam][1 - pv.osa]) / 2;
      B.splice(kam, 0, nove.map(x => Math.round(x * 100) / 100)); ET.vybrany = kam;
      app.zmen(q => { q.tvar.body = B; });
    });
  }
  $('etPridat').addEventListener('click', () => {
    const B = p.tvar.body.map(q => q.slice()); if (B.length >= 24) return;
    const i = ET.vybrany >= 0 && ET.vybrany < B.length - 1 ? ET.vybrany : B.length - 2;
    B.splice(i + 1, 0, B[i].map((x, k) => Math.round((x + B[i + 1][k]) / 2 * 100) / 100)); ET.vybrany = i + 1;
    app.zmen(q => { q.tvar.body = B; });
  });
  $('etOdebrat').addEventListener('click', () => {
    const B = p.tvar.body.map(q => q.slice()); if (!(ET.vybrany > 0 && B.length > 3)) return;
    B.splice(ET.vybrany, 1); ET.vybrany = -1;
    app.zmen(q => { q.tvar.body = B; });
  });
  /** Body trasy z SVG: první path / polyline / polygon / line, vzorkování po délce, dolní konec = pata. */
  function bodyZeSvg(text) {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    if (doc.querySelector('parsererror')) throw new Error('Soubor není platné SVG.');
    // první viditelná křivka (ne ořezová cesta, maska, symbol… – SVG z PDF / Illustratoru je mívají první)
    const el = [...doc.querySelectorAll('path, polyline, polygon, line')].find(e => !e.closest('defs, clipPath, mask, symbol, marker, pattern'));
    if (!el) throw new Error('V SVG není žádná křivka (path, polyline, polygon, line).');
    const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden'); svg.setAttribute('aria-hidden', 'true');
    // kopie ve jmenném prostoru SVG (soubor bez xmlns by dal obyčejné prvky bez getTotalLength); transformace prvku i předků se použije
    const kopie = document.createElementNS(ns, el.localName);
    for (const a of el.attributes) if (a.localName !== 'transform' && a.localName !== 'style' && a.localName !== 'class') kopie.setAttribute(a.localName, a.value);
    svg.appendChild(kopie); document.body.appendChild(svg);
    const M = [1, 0, 0, 1, 0, 0];   // a b c d e f – součin transformací od kořene k prvku
    const nasob = (A, B2) => [A[0] * B2[0] + A[2] * B2[1], A[1] * B2[0] + A[3] * B2[1], A[0] * B2[2] + A[2] * B2[3], A[1] * B2[2] + A[3] * B2[3], A[0] * B2[4] + A[2] * B2[5] + A[4], A[1] * B2[4] + A[3] * B2[5] + A[5]];
    for (const x of [...(function* () { for (let q = el; q && q.getAttribute; q = q.parentNode) yield q; })()].reverse()) {
      const t = x.getAttribute('transform'); if (!t) continue;
      const g = document.createElementNS(ns, 'g'); g.setAttribute('transform', t); svg.appendChild(g);
      const c = g.transform.baseVal.consolidate(); g.remove();
      if (c) { const m = c.matrix; M.splice(0, 6, ...nasob(M, [m.a, m.b, m.c, m.d, m.e, m.f])); }
    }
    try {
      if (typeof kopie.getTotalLength !== 'function') throw new Error('Křivku v SVG nejde změřit.');
      const L = kopie.getTotalLength(); if (!(L > 0)) throw new Error('Křivka v SVG má nulovou délku.');
      let P = Array.from({ length: 201 }, (_, i) => { const q = kopie.getPointAtLength(L * i / 200); return [M[0] * q.x + M[2] * q.y + M[4], M[1] * q.x + M[3] * q.y + M[5]]; });
      if (P[0][1] < P[P.length - 1][1]) P.reverse();   // pata = dolní konec (v SVG roste y dolů)
      const ys = P.map(q => q[1]), vyska = Math.max(...ys) - Math.min(...ys) || 1, x0 = P[0][0], y0 = P[0][1];
      const sirka = Math.max(1e-6, ...P.map(q => Math.abs(q[0] - x0))), mer = Math.max(vyska, sirka / 1.5);
      const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
      const n = 12, B = [];
      for (let k = 0; k < n; k++) { const s = D[D.length - 1] * k / (n - 1); let i = D.findIndex(d => d >= s); i = Math.max(1, i); const f = (s - D[i - 1]) / ((D[i] - D[i - 1]) || 1), x = P[i - 1][0] + (P[i][0] - P[i - 1][0]) * f, y = P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f; B.push([Math.round((x - x0) / mer * 100) / 100, 0, Math.round(Math.max(0, (y0 - y) / mer) * 100) / 100]); }
      return B;
    } finally { svg.remove(); }
  }
  $('etSvg').addEventListener('click', () => $('etSvgSoubor').click());
  $('etSvgSoubor').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    try { const B = bodyZeSvg(await f.text()); app.zmen(q => { q.tvar.body = B; }); }
    catch (err) { Dialog.chyba('SVG nelze použít: ' + (err && err.message || err)); }
  });
  // plátna se kreslí i po zviditelnění (mobil: panel se rozbalí později) – ResizeObserver hlídá velikost
  if (typeof ResizeObserver !== 'undefined') { const ro = new ResizeObserver(() => kresliEditor()); etPohledy.forEach(pv => $(pv.id) && ro.observe($(pv.id))); }
  else window.addEventListener('resize', () => kresliEditor());

  /* ---------- jednotlivé jazyky: tabulka podle hlavních tras ---------- */
  function kresliJazyky(sit) {
    const hl = sit.cesty.filter(c => c.druh === 'hlavni'), tab = $('tabJazyky'), J = p.jazyky || [];
    const geom = p.tvar.druh !== 'dna' && p.tvar.druh !== 'strom', svetloLze = p.tvar.druh !== 'strom';   // kmen stromu svítí vždy (vede vodiče větví)
    const klic = hl.map(c => c.jmeno).join('|') + geom + svetloLze;
    const hodn = (i, k) => (J[i] ? J[i][k] : ORL.JAZYK[k]);
    if (tab.dataset.klic !== klic) {
      tab.dataset.klic = klic;
      const vstup = (i, k, stitek) => `<input type="text" inputmode="decimal" class="mm" data-jazyk="${i}" data-k="${k}" aria-label="${stitek}"${!geom && k !== 'zkrouceni' ? ' disabled' : ''}>`;
      tab.innerHTML = `<thead><tr><th>Jazyk</th><th class="c">Výška ×</th><th class="c" title="Natočení jazyka kolem paty (°)">Natoč. °</th><th class="c" title="Zkroucení drážky navíc (otáčky)">Zkr. ot.</th><th class="c">Svítí</th></tr></thead><tbody>`
        + hl.map((c, i) => `<tr><td>${esc(c.jmeno)}</td><td class="c">${vstup(i, 'vyska', `Výška jazyka – ${esc(c.jmeno)}`)}</td><td class="c">${vstup(i, 'natoceni', `Natočení jazyka – ${esc(c.jmeno)}`)}</td><td class="c">${vstup(i, 'zkrouceni', `Zkroucení drážky – ${esc(c.jmeno)}`)}</td><td class="c"><input type="checkbox" data-jazyk="${i}" data-k="svetlo" aria-label="Svítí – ${esc(c.jmeno)}"${svetloLze ? '' : ' disabled'}></td></tr>`).join('') + '</tbody>';
    }
    tab.querySelectorAll('[data-jazyk]').forEach(e => {
      if (e === document.activeElement) return;
      const v = hodn(Number(e.dataset.jazyk), e.dataset.k);
      if (e.type === 'checkbox') e.checked = v !== false; else e.value = fmt(v, e.dataset.k === 'vyska' ? 2 : e.dataset.k === 'zkrouceni' ? 2 : 0);
    });
    const zmen = J.slice(0, hl.length).filter(j => j && ((geom && (j.vyska !== 1 || j.natoceni)) || j.zkrouceni || (svetloLze && !j.svetlo))).length;
    TrubkyGui.souhrn('sJazyky', zmen ? `upraveno ${zmen} z ${hl.length}` : `${hl.length} beze změn`, true);
  }
  $('tabJazyky').addEventListener('change', e => {
    const el2 = e.target.closest('[data-jazyk]'); if (!el2) return;
    const i = Number(el2.dataset.jazyk), k = el2.dataset.k;
    let v;
    if (k === 'svetlo') v = el2.checked;
    else { v = Number(String(el2.value).replace(',', '.')); if (!Number.isFinite(v)) { kresliJazyky(ORL.cesty(p)); return; } const m = ORL.MEZE_JAZYKU[k]; v = Math.min(m[1], Math.max(m[0], v)); }
    app.zmen(q => { q.jazyky = (q.jazyky || []).map(j => Object.assign({}, j)); while (q.jazyky.length <= i) q.jazyky.push(Object.assign({}, ORL.JAZYK)); q.jazyky[i][k] = v; });
    // hodnota oříznutá na mez (nebo beze změny) – pole ukáže skutečnou hodnotu
    if (document.activeElement === el2) el2.blur();
    kresliJazyky(ORL.cesty(app.p));
  });
  $('btnJazykyVychozi').addEventListener('click', () => app.zmen(q => { q.jazyky = []; }));

  /* ---------- stavba ve Web Workeru (průběh, zrušení); když worker nejde (file:// ve Firefoxu…), staví hlavní vlákno ---------- */
  // cekajici = poslední zadání, které přišlo během stavby (sloučení: rozpracovaná stavba se dokončí, pak se staví jen to poslední)
  let worker = null, workerNejde = false, uloha = 0, stavi = false, posledniKlic = '', cekajici = null, poStavbe = null;
  /** Klíč geometrie projektu (ceny, název, cena filamentu, průtok a počet kusů model nemění). */
  const klicProjektu = q => JSON.stringify(Object.assign({}, q, { ceny: 0, nazev: 0, kalibrace: 0, tisk: Object.assign({}, q.tisk, { cenaKg: 0, prutok: 0, kusu: 0, krokKalibrace: 0 }) }));
  /** Klíč kalibrační sady (model lampy + vybrané vzorky + krok) – sada se přestaví, jen když se změní. */
  const klicKalibrace = q => JSON.stringify([klicProjektu(q), q.kalibrace.vzorky, q.tisk.krokKalibrace]);
  function noveWorker() {
    if (workerNejde || typeof Worker === 'undefined') return null;
    try {
      const wk = new Worker('organicke_lampy/worker.js');
      wk.onerror = e => {
        if (e.preventDefault) e.preventDefault();
        if (wk !== worker) return;
        workerNejde = true; worker = null; cekajici = null;
        const bezela = stavi; stavi = false; uloha++;
        if (bezela) prepocitej();   // rozpracovanou stavbu dokončí hlavní vlákno
      };
      return wk;
    } catch (e) { workerNejde = true; return null; }
  }
  function stavba(p, volby, hotovo) {
    if (!worker) worker = noveWorker();
    if (!worker) {
      // záloha: v hlavním vlákně
      stavi = false;
      try { hotovo(ORL_STAVBA.postav(wasm, p, volby)); } catch (e) { hotovo(null, 'Model nelze sestavit: ' + (e && e.message || e)); }
      return;
    }
    if (stavi) { cekajici = { p, volby, hotovo }; return; }
    const id = ++uloha;
    stavi = true;
    prubehStavby('model', 0);
    worker.onmessage = e => {
      const d = e.data;
      if (d.pripraven || d.id !== id) return;
      if (d.prubeh) { if (!cekajici) prubehStavby(d.prubeh[0], d.prubeh[1]); return; }
      stavi = false;
      if (d.chybaJadra) {
        // manifold se ve workeru nenačetl – dál se staví v hlavním vlákně (tam jádro běží)
        workerNejde = true; worker.terminate(); worker = null;
        const c = cekajici || { p, volby, hotovo }; cekajici = null;
        stavba(c.p, c.volby, c.hotovo);
        return;
      }
      if (cekajici) { const c = cekajici; cekajici = null; stavba(c.p, c.volby, c.hotovo); return; }   // výsledek zastaral
      if (d.chyba) hotovo(null, 'Model nelze sestavit: ' + d.chyba);
      else hotovo(d.model);
    };
    worker.postMessage({ id, p: JSON.parse(JSON.stringify(p)), volby });
  }
  // stav stavby: text a tlačítko Zrušit / Postavit se nevytvářejí znovu při každé zprávě o průběhu (fokus klávesnice zůstane)
  let stavText = null, stavTl = null;
  function stavStavby(text, tl) {
    const s3 = $('stav3d');
    if (!text && !tl) { s3.textContent = ''; stavText = null; return; }   // prázdný stav se skryje (.stav3d:empty)
    if (!stavText || !s3.contains(stavText)) {
      s3.textContent = '';
      stavText = document.createElement('span');
      stavTl = document.createElement('button'); stavTl.type = 'button';
      stavTl.addEventListener('click', () => { if (stavTl.dataset.akce === 'zrusit') zrusStavbu(); else prepocitej(); });
      s3.append(stavText, ' ', stavTl);
    }
    s3.classList.remove('chyba');
    stavText.textContent = text;
    stavTl.hidden = !tl;
    if (tl) { stavTl.dataset.akce = tl; stavTl.id = tl === 'zrusit' ? 'btnZrusStavbu' : 'btnZnovuStavbu'; stavTl.textContent = tl === 'zrusit' ? 'Zrušit' : 'Postavit'; }
  }
  function prubehStavby(text, podil) { stavStavby(`Počítám model: ${text}… ${Math.round(podil * 100)} %`, 'zrusit'); }
  function zrusStavbu() {
    if (!stavi) return;
    if (worker) worker.terminate();
    worker = null; stavi = false; uloha++; cekajici = null; poStavbe = null;
    stavStavby('Stavba zrušena – model neodpovídá parametrům.', 'postavit');
  }

  /* ---------- přepočet ---------- */
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaZdroju button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.zdroj.druh)));
    document.querySelectorAll('#paletaTvaru button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tvar === p.tvar.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    kresliEditor();
    const sit = ORL.cesty(p);
    kresliJazyky(sit);
    const H = ORL.kontroly(p, sit);
    const dr = ORL.dokonciCesty(sit, p);
    const chyby = H.some(h => h.uroven === 'chyba');
    if (wasm && !chyby) {
      // změna jen cen / názvu (ne geometrie) → model se nestaví znovu
      const klic = klicProjektu(p);
      if (model && klic === posledniKlic) {
        // návrat k parametrům hotového modelu (Zpět během stavby): rozpracovaná stavba je zbytečná
        if (stavi) { if (worker) worker.terminate(); worker = null; stavi = false; uloha++; cekajici = null; }
        if (stavZobr.rezim === 'kalibrace') zajistiKalibraci();
        dokonci(model, H, sit, dr, null); return;
      }
      const pp = p;
      stavba(p, { kalibrace: stavZobr.rezim === 'kalibrace' }, (m, chyba) => {
        if (pp !== app.p) return;   // mezitím se projekt změnil – výsledek patří ke starému
        if (m) { m.o.sit = sit; m.o.dr = dr; posledniKlic = klic; if (m.kalibrace && m.kalibrace.length) m.kalKlic = klicKalibrace(pp); } else posledniKlic = '';
        dokonci(m, H, sit, dr, chyba || null);
      });
      return;
    }
    posledniKlic = '';
    if (stavi) { if (worker) worker.terminate(); worker = null; stavi = false; uloha++; cekajici = null; }
    dokonci(null, H, sit, dr, wasm ? 'Model nelze sestavit – opravte chybu v záložce Kontrola.' : chybaJadra);
  }
  function dokonci(m, H0, sit, dr, chyba) {
    model = m; st = null; chybaStavby = chyba;
    let H = H0;
    if (model) {
      try { H = H.concat(ORL_STAVBA.kontrolyModelu(p, model, KRAB)); } catch (e) { chybaStavby = 'Kontrola modelu selhala: ' + (e && e.message || e); }
    }
    el = ORL_EL.elektrika(p, model ? model.o.sit : sit, model ? model.o.dr : dr, model ? model.o.rozvrzeni.kanal : null);
    H = H.concat(el.hlaseni);
    if (model) { st = ORL_EL.stabilita(p, model); H = H.concat(st.hlaseni); }
    tep = model ? ORL_EL.teplo(p, model, el) : null;
    if (tep) H = H.concat(tep.hlaseni);
    if (model && (stavZobr.rezim === 'kalibrace' || !$('kalibraceTelo').hidden) && model.kalKlic !== klicKalibrace(p)) zajistiKalibraci();   // režim / záložka během stavby, jiný výběr vzorků
    stavStavby(wasm || chybaJadra ? (chybaStavby || '') : 'Načítám geometrické jádro…', null);
    $('stav3d').classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    // chyba z Kontroly už je v hlášení – „Model nelze sestavit“ by ji v odznaku započetla podruhé
    app.hlaseni(H, { chybaStavby: H0.some(h => h.uroven === 'chyba') ? '' : chybaStavby, boxy: ['boxSvetlo', 'boxStojan'] });
    souhrny(dr);
    vypisVysledky();
    vypisElektriku();
    vypisStabilitu();
    vypisTisk();
    vypisKusovnik();
    vypisKalibraci();
    exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
    if (poStavbe && !stavi) { const a = poStavbe; poStavbe = null; if (model && posledniKlic === klicProjektu(app.p)) a(); }   // odložený export
    requestAnimationFrame(kresliEditor);
  }
  function souhrny(dr) {
    const z = p.zdroj, db = ORL.SVETLA[z.druh][z.typ] || {};
    TrubkyGui.souhrn('sZdroj', z.typ === 'vlastni' ? 'vlastní' : (db.nazev || '').replace(/,.*$/, ''), true);
    TrubkyGui.souhrn('sDrazka', (dr.typ === 'zebra' ? `štěrbina ${fmt(dr.sterbina, 2)}` : dr.typ === 'tunel' ? `tunel Ø ${fmt(2 * dr.rt, 1)}` : `${fmt(dr.sirka, 1)} × ${fmt(dr.hloubka, 1)}${dr.zamek ? ' · zacvaknutí' : ''}`) + (z.vedeni === 'tamzpet' ? ' · tam a zpět' : ''), true);
    TrubkyGui.souhrn('sSvetlo', `${z.barva === 'rgb' ? z.rgb : N.barvaSvetla[z.barva].split(' – ')[0]} · ${fmt(z.jas, 0)} %`, true);
    TrubkyGui.souhrn('sTvar', `${N.tvar[p.tvar.druh]} · ${fmt(p.tvar.vyska, 0)} mm`, true);
    TrubkyGui.souhrn('sPrurez', `Ø ${fmt(p.prurez.prumer)} → ${fmt(p.prurez.prumer * p.prurez.zuzeni, 1)} · ${N.orientace[p.prurez.orientace]}`, true);
    TrubkyGui.souhrn('sPodstava', `${N.podstava[p.podstava.tvar]} Ø ${fmt(p.podstava.prumer, 0)} × ${fmt(p.podstava.vyska, 0)}`, true);
    const zv = model && model.o.zavazi.objem > 0 ? `≈ ${fmt(model.o.zavazi.objem / 1000 * ORL.PLNIVA[p.zavazi.plnivo].hustota, 0)} g` : p.zavazi.pouzit ? '–' : 'bez';
    TrubkyGui.souhrn('sZavazi', zv, p.zavazi.pouzit);
    TrubkyGui.souhrn('sVetrani', p.vetrani.pouzit ? `${N.vetraniTvar[p.vetrani.tvar]}${model && model.o.rozvrzeni.vetrani ? ` · ${fmt((model.o.rozvrzeni.vetrani.Aodvod) / 100, 1)} cm²` : ''}` : 'vypnuto', p.vetrani.pouzit);
    TrubkyGui.souhrn('sNapajeni', [p.elektro.usb ? 'USB-C' : p.elektro.napajeni === 'zarez' ? 'zářez na kabel' : '', p.elektro.vypinac !== 'zadny' ? 'vypínač' : '', p.elektro.stmivac !== 'zadny' ? 'stmívač' : ''].filter(Boolean).join(' · ') || 'nic', true);
    TrubkyGui.souhrn('sViko', `${N.upevneni[p.viko.upevneni]}${p.viko.nozicky !== 'zadne' ? ` · ${nNozicek(p.viko.nozicku)}` : ''}`, true);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  /** Český tvar podle počtu (1 / 2–4 / 5+) – celé šablony, ať je i18n přeloží jako vzory. */
  const tvar = (n, t1, t2, t5) => (n === 1 ? t1 : n >= 2 && n <= 4 ? t2 : t5);
  const nDilu = n => tvar(n, `${n} díl`, `${n} díly`, `${n} dílů`), nVlaken = n => tvar(n, `${n} vlákno`, `${n} vlákna`, `${n} vláken`);
  const nTeles = n => tvar(n, `${n} těleso`, `${n} tělesa`, `${n} těles`), nNozicek = n => tvar(n, `${n} nožička`, `${n} nožičky`, `${n} nožiček`);
  const obal = d => { const b = G3D.obal(d.poz); return [b[3] - b[0], b[4] - b[1], b[5] - b[2]]; };
  function vypisVysledky() {
    const v = $('vVysledky'), karta = $('karta3d');
    let h = '';
    if (model) {
      const all = model.sestava.map(d => G3D.obal(d.poz)), B = all.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5])]);
      const mat = ORL.MATERIALY[p.tisk.material], V = model.dily.reduce((s, d) => s + d.objem, 0) * p.tisk.kusu;
      const g = model.dily.reduce((s, d) => s + ORL_EL.hmotnostDilu(d.objem, d.plocha || 0, mat.hustota, p.tisk.vypln), 0) * p.tisk.kusu;
      const od = G3D.odhadTisku(V, mat.hustota, { dilu: model.dily.length * p.tisk.kusu });
      const nk = ORL_EL.naklady(p, model, ORL_EL.kusovnik(p, model, el));   // čas tisku stejně jako v kusovníku (podle průtoku)
      h += box('Rozměry lampy', `${fmt(B[3] - B[0], 0)} × ${fmt(B[4] - B[1], 0)} × ${fmt(B[5] - B[2], 0)} mm`, `${N.tvar[p.tvar.druh]} na podstavě ${N.podstava[p.podstava.tvar]}`);
      h += box('Světlo', `${fmt(el.delka / 1000, 2)} m`, `${N.zdroj[p.zdroj.druh]}${el.kusu !== undefined ? ` · ${nVlaken(el.kusu)}` : el.led !== undefined ? ` · ${el.led} LED` : ''}`);
      h += box('Příkon', `${fmt(el.prikon, 1)} W`, `≈ ${fmt(el.lm, 0)} lm · ${el.zdroj.nazev}`);
      h += box('Stabilita', st ? `${fmt(st.uhel, 1)}°` : '–', 'náklon do převrhnutí', st ? (st.uhel < 6 ? 'chyba-t' : st.uhel < 11 ? 'mez-t' : 'ok-t') : '');
      h += box('Tisk', nDilu(model.dily.length), `${N.deleni[model.o.deleni.strategie]}${model.o.deleni.podpory ? ' · s podporami' : ''}`);
      h += box('Objem', `${fmt(V / 1000, 0)} cm³`, 'plné díly');
      h += box('Hmotnost', `${fmt(g, 0)} g`, `${mat.nazev}, výplň ${fmt(p.tisk.vypln, 0)} %`);
      h += box('Filament', `${fmt(od.metru * g / Math.max(1, od.g), 1)} m`, 'průměr 1,75 mm');
      h += box('Doba tisku', `≈ ${fmt(nk.hodin, 1)} h`, `průtok ${fmt(p.tisk.prutok, 0)} mm³/s – hrubý odhad`);
      karta.innerHTML = `<div class="titul">${{ sestava: 'Sestava', dily: 'Díly těla', tisk: 'Díly k tisku', kalibrace: 'Kalibrační vzorky' }[stavZobr.rezim]}</div><b>${fmt(B[5] - B[2], 0)}</b> mm vysoká · ${esc(N.tvar[p.tvar.druh])}<br>${esc(N.zdroj[p.zdroj.druh])} <b>${fmt(el.delka / 1000, 2)}</b> m · <b>${fmt(el.prikon, 1)}</b> W`;
      $('vSit').innerHTML = model.dily.map(d => { const k = KRAB.kontrolaSite(d.poz, d.idx); const ok = k.uzavrena && (d.teles === 1 || d.druh === 'kolik'); return box('Síť', ok ? '✔ těsná' : k.uzavrena ? nTeles(d.teles) : '✖ netěsná', `<span>${esc(d.nazev)}</span> · <span>${k.trojuhelniku} troj.</span>`, ok ? 'ok-t' : k.uzavrena ? 'mez-t' : 'chyba-t'); }).join('') + box('Stavba', `${model.cas} ms`, 'manifold-3d');
    } else {
      h = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', esc(chybaStavby));
      karta.innerHTML = ''; $('vSit').innerHTML = '';
    }
    v.innerHTML = h;
  }
  function vypisElektriku() {
    const e = el, z = p.zdroj;
    let h = box('Napájení', e.zdroj ? esc(e.zdroj.nazev) : '–', `${fmt(e.zdroj ? e.zdroj.U : z.napeti, 0)} V`);
    h += box('Příkon', `${fmt(e.prikon, 2)} W`, `${fmt(e.proud, 2)} A ze zdroje${z.jas < 100 ? ` · jas ${fmt(z.jas, 0)} %` : ''}`);
    h += box('Délka světla', `${fmt(e.delka, 0)} mm`, z.druh === 'pasek' || z.druh === 'neon' ? `zdroj ${fmt(e.delkaZdroje || 0, 0)} mm (krok ${fmt(z.krok, 0)})` : z.druh === 'filament' ? `${e.kusu} × ${fmt(z.delka, 0)} mm` : `${e.led} LED, řetěz ${e.retezDelka ? fmt(e.retezDelka / 1000, 0) + ' m' : '?'}`);
    h += box('Světelný tok', `≈ ${fmt(e.lm, 0)} lm`, `${fmt(e.svitivost, 0)} lm/m${e.difuzor ? ` · za difuzorem (× ${fmt(e.difuzor.propustnost, 2)})` : ''}`);
    if (e.teplota) h += box('Oteplení v drážce', `≈ ${fmt(e.teplota.T, 0)} °C`, `${fmt(e.teplota.q, 1)} W/m · ${esc(e.teplota.material)} do ${fmt(e.teplota.tmax, 0)} °C`, e.teplota.T > e.teplota.tmax + 10 ? 'chyba-t' : e.teplota.T > e.teplota.tmax - 5 ? 'mez-t' : 'ok-t');
    if (e.odpor) h += box('Předřadný odpor', `${fmt(e.odpor.E12, 1)} Ω`, `na vlákno z 5 V · ${fmt(e.odpor.P, 2)} W → rezistor ${fmt(e.odpor.Pdoporuc, 2)} W`);
    if (e.ubytekPasku !== undefined) h += box('Úbytek v pásku', `${fmt(e.ubytekPasku, 2)} V`, e.jedenKus ? 'celý pásek, napájení z obou konců' : e.obaKonce ? 'nejdelší úsek, napájení z obou konců' : 'nejdelší úsek, napájení z jednoho konce');
    h += box('Úbytek na vodičích', `${fmt(e.ubytekKabelu || 0, 2)} V`, `${fmt(p.elektro.kabel, 1)} m + uvnitř, ${fmt(p.elektro.prurez, 2)} mm²`);
    if (e.osvetleni) h += box('Osvětlení stolu', `≈ ${fmt(e.osvetleni.E30, 0)} lx`, `30 cm od lampy (50 cm: ${fmt(e.osvetleni.E50, 0)} lx) · hrubý odhad bez odrazů; ke čtení ~300–500 lx`);
    if (e.adresovatelne) h += box('Adresovatelné LED', `${e.adresovatelne.led} LED`, `plná bílá ${fmt(e.adresovatelne.Imax, 2)} A · limit ve WLED ${fmt(e.adresovatelne.limit * 1000, 0)} mA${e.adresovatelne.obaKonce ? ' · napájet z obou konců' : ''}`);
    if (e.adresovatelne && e.adresovatelne.vPodstave) h += box('LED v podstavě', `${e.adresovatelne.vPodstave} LED`, `indexy ${e.adresovatelne.rozsahy.map(r => (r[0] === r[1] ? `${r[0]}` : `${r[0]}–${r[1]}`)).join(', ')} · ve WLED vypnout segmentem`);
    if (tep && tep.T0 !== undefined) {
      const ok2 = T => (T > tep.Tmez ? 'chyba-t' : T > tep.Tmez - 8 ? 'mez-t' : 'ok-t');
      h += box('Ztráty v podstavě', `${fmt(tep.P, 2)} W`, tep.slozky.length ? tep.slozky.map(q => `<span>${esc(q.nazev)}</span> ${fmt(q.W, 2)} W`).join(' · ') : 'jen vodiče');
      h += box('Vzduch v podstavě', `≈ ${fmt(tep.T0, 0)} °C`, `bez větrání · prostup stěnou h = 6 W/m²K, ${fmt(tep.S * 1e4, 0)} cm²`, ok2(tep.T0));
      if (tep.Talt !== null && tep.Talt !== undefined) h += box('Horní plocha + víčko', `≈ ${fmt(tep.Talt, 0)} °C`, 'stejné otvory, komín přes celou výšku podstavy – pro srovnání');
      if (tep.Tv !== null) h += box('S větráním', `≈ ${fmt(tep.Tv, 0)} °C`, `komín ${fmt(tep.H * 1000, 0)} mm, přívod ${fmt(tep.Aprivod, 1)} cm², odvod ${fmt(tep.Aodvod, 1)} cm²`, ok2(tep.Tv));
      if (tep.Adop) h += box('Doporučené větrání', `${fmt(tep.Adop, 1)} cm²`, `přívod i odvod, aby vzduch nepřesáhl ${fmt(tep.Tmez, 0)} °C`);
    }
    if (e.jedenKus) {
      const k = e.jedenKus;
      const poradi = model.o.rozvrzeni.kanal.poradi.map(q => q.jmeno).join(' → ');
      h += box('Zdroj v jednom kuse', `${fmt(k.nakup || k.L, 0)} mm`, k.prebytek > 0.5 ? `k nákupu, potřeba ${fmt(k.L, 0)} mm – zaokrouhleno nahoru na krok · ${poradi}` : `k nákupu · ${poradi}`);
      h += box('Svítí viditelně', `${fmt(k.viditelne, 0)} mm`, 'v drážkách jazyků');
      h += box('V podstavě', `${fmt(k.napjato, 0)} mm`, `napjatá trasa dutinou a průchody · svítí dovnitř${k.prikonPodstava ? ` (${fmt(k.prikonPodstava, 2)} W)` : ''}`);
      h += box('Rezervy', `${fmt(k.rezervy, 0)} mm`, `prohnutí ${fmt(p.zdroj.rezervaDutina, 0)} % + ${fmt(p.zdroj.rezervaPruchod, 0)} mm na průchod + 2 × ${fmt(p.zdroj.rezervaKonce, 0)} mm konce`);
    }
    $('vElektrika').innerHTML = h;
    const sl = z.druh === 'filament' ? '<th class="c">Vláken</th><th class="c">Nesvítí</th>' : z.druh === 'retez' ? '<th class="c">LED</th>' : '<th class="c">Zdroj</th><th class="c">Zbytek</th>';
    $('tabUseky').innerHTML = `<thead><tr><th>Úsek</th><th class="c">Délka drážky</th>${sl}</tr></thead><tbody>` + e.useky.map(u => `<tr><td>${esc(u.jmeno)}</td><td class="c">${fmt(u.L, 0)} mm</td>${z.druh === 'filament' ? `<td class="c">${u.kusu}</td><td class="c">${fmt(u.zbytek, 0)} mm</td>` : z.druh === 'retez' ? `<td class="c">${Math.floor(u.L / z.roztec)}</td>` : `<td class="c">${fmt(u.kusDelka, 0)} mm</td><td class="c">${fmt(u.zbytek, 0)} mm</td>`}</tr>`).join('') + '</tbody>';
    $('napElektrika').innerHTML = '<span>Hodnoty jsou orientační: příkon a světelný tok podle typických listů (' + ORL.DATUM_DB + '), oteplení je hrubý odhad pro zdroj v plastové drážce – ověřte teploměrem po 30 min svícení.</span> '
      + (z.druh === 'filament' ? '<span>Vlákna 3 V se nesmí připojit přímo na 5 V – každé má svůj předřadný odpor (nebo zdroj konstantního proudu).</span> ' : '')
      + (el.zdroj && /^usbpd/.test(el.zdroj.id) ? `<span>USB-C PD spouštěč (trigger) si od nabíječky vyžádá ${fmt(el.zdroj.U, 0)} V – nabíječka musí PD ${fmt(el.zdroj.U, 0)} V umět.</span> ` : '')
      + (z.barva !== 'rgb' ? '<span>Pro čtení a věrné barvy volte zdroj s CRI ≥ 90 (údaj výrobce); teplota barvy ovlivní jen náhled, ne výpočet.</span> ' : '')
      + '<span>Teplo v podstavě je hrubý odhad: bez větrání ΔT = P / (h · S), s větráním komínovým tahem Q = Cd · A · √(2 · g · H · ΔT / T) (Cd = 0,6) – ověřte teploměrem.</span> '
      + (e.adresovatelne ? '<span>Adresovatelný pásek: DIN (data) z ovladače přes 330 Ω, 1000 µF na napájení u pásku, zem ovladače i pásku spojit. 3,3 V data z ESP32 většinou stačí, při blikání převodník úrovně 74AHCT125.</span>' : '');
  }
  function vypisStabilitu() {
    if (!st) { $('vStabilita').innerHTML = box('Stabilita', 'čeká na model', ''); $('tabHmot').innerHTML = ''; return; }
    const vys = model.sestava.reduce((m, d) => Math.max(m, G3D.obal(d.poz)[5]), 0);
    let h = box('Převrhne se při náklonu', `${fmt(st.uhel, 1)}°`, st.d >= 0 ? `těžiště ${fmt(st.d, 0)} mm od okraje opory` : 'těžiště mimo oporu', st.uhel < 6 ? 'chyba-t' : st.uhel < 11 ? 'mez-t' : 'ok-t');
    h += box('Hmotnost celkem', `${fmt(st.M, 0)} g`, 'tištěné díly + závaží');
    h += box('Těžiště', `${fmt(st.C[2], 0)} mm`, `nad stolem · posun ${fmt(Math.hypot(st.C[0], st.C[1]), 0)} mm od středu`);
    h += box('Závaží', model.o.zavazi.objem ? `${fmt(model.o.zavazi.objem / 1000 * st.plnivo.hustota, 0)} g` : '–', model.o.zavazi.objem ? `${fmt(model.o.zavazi.objem / 1000, 0)} cm³ · ${esc(st.plnivo.nazev)}` : 'bez komory');
    const vl = ORL_EL.vyplnLita(p, model.o);
    if (vl) {
      h += box('Výplň k lití', `${fmt(vl.litru, 2)} l`, `${esc(vl.nazev)} · ≈ ${fmt(vl.kg, 2)} kg`);
      h += box(vl.pryskyrice ? 'Směs' : 'Suchá směs + voda', vl.pryskyrice ? `${fmt(vl.sucha, 2)} kg` : `${fmt(vl.sucha, 2)} kg + ${fmt(vl.voda, 2)} l`, `zrání: ${esc(vl.zrani)}`);
      h += box('Tlak čerstvé výplně', `${fmt(vl.tlak / 1000, 2)} kPa`, `napětí ve stěně ${fmt(vl.napeti, 2)} MPa · ${esc(vl.hydratace)}`, vl.napeti > 4 ? 'mez-t' : 'ok-t');
    }
    h += box('Výška / šířka', `${fmt(vys / p.podstava.prumer, 1)} ×`, `${fmt(vys, 0)} mm / Ø ${fmt(p.podstava.prumer, 0)} mm`);
    if (st.potreba) h += box('Na 15° potřeba', `${fmt(st.potreba, 0)} g`, 'závaží v komoře');
    $('vStabilita').innerHTML = h;
    $('tabHmot').innerHTML = '<thead><tr><th>Část</th><th class="c">Hmotnost</th><th class="c">Těžiště z</th></tr></thead><tbody>' + st.prvky.map(q => `<tr><td>${esc(q.nazev)}</td><td class="c">${fmt(q.m, 0)} g</td><td class="c">${fmt(q.C[2], 0)} mm</td></tr>`).join('') + '</tbody>';
  }
  function vypisTisk() {
    if (!model) { $('vTisk').innerHTML = ''; $('tabDily').innerHTML = ''; $('napTisk').textContent = ''; return; }
    const d = model.o.deleni, mat = ORL.MATERIALY[p.tisk.material];
    let h = box('Dělení těla', N.deleni[d.strategie], d.zadano === 'auto' ? 'zvoleno automaticky' : 'zadáno ručně');
    h += box('Dílů těla', String(d.dilu), d.podpory ? 's podporami' : 'bez podpor', d.podpory ? 'mez-t' : 'ok-t');
    h += box('Materiál', mat.nazev, mat.pozn);
    h += box('Převisy vcelku', `${fmt(d.previsVcelku.plocha, 0)} mm²`, `${fmt(d.previsVcelku.podil * 100, 1)} % povrchu nastojato`);
    // stabilizace: štíhlost nejštíhlejšího jazyka a kostra (můstky, stožáry, materiál navíc)
    const sb = model.o.stabilizace;
    if (sb && sb.metriky && sb.metriky.length) {
      const m = sb.metriky.reduce((a, b) => (b.pomer > a.pomer ? b : a));
      h += box('Štíhlost jazyka', `${fmt(m.pomer, 1)} : 1`, `výška ${fmt(m.vyska, 0)} mm na čepu ${fmt(m.zakladna, 1)} mm (mez ${ORL_STAB.MEZ_STIHLOSTI})`, m.pomer > ORL_STAB.MEZ_STIHLOSTI ? 'mez-t' : 'ok-t');
      if (sb.objemKostry) {
        const g = sb.objemKostry / 1000 * mat.hustota;
        h += box('Stabilizace', N.stabilizace[sb.druh], `vzpěr mezi jazyky ${sb.pricek || 0}, stožárů ${sb.stozaru}, ramen ${sb.ramen}, vzpěr od podložky ${sb.vzper}, +${fmt(g, 0)} g`);
      } else h += box('Stabilizace', N.stabilizace[sb.druh] || N.stabilizace.zadna, sb.mimo ? 'díly z řezů jsou krátké' : sb.podpory ? 'tvar se tiskne s podporami sliceru' : sb.zadano === 'auto' ? 'jazyky nejsou štíhlé' : 'vypnuto');
    }
    $('vTisk').innerHTML = h;
    $('tabDily').innerHTML = '<thead><tr><th>Díl</th><th class="c">Rozměr v tisku</th><th class="c">Objem</th><th class="c">Převisy</th></tr></thead><tbody>' + model.dily.map(x => {
      let poz = x.poz;
      if (x.otocit) { poz = new Float32Array(x.poz); for (let i = 0; i < poz.length; i += 3) { poz[i + 1] = -poz[i + 1]; poz[i + 2] = -poz[i + 2]; } }
      const r = obal({ poz }), pv = ORL_STAVBA.previsy(poz, x.idx, p.tisk.uhel);
      return `<tr><td>${esc(x.nazev)}</td><td class="c">${fmt(r[0], 0)} × ${fmt(r[1], 0)} × ${fmt(r[2], 0)}</td><td class="c">${fmt(x.objem / 1000, 1)} cm³</td><td class="c">${fmt(pv.plocha, 0)} mm²</td></tr>`;
    }).join('') + '</tbody>';
    $('napTisk').innerHTML = `<span>Tělo ${d.strategie === 'useky' ? 'stojí každým úsekem na řezu' : d.strategie === 'rovina' ? 'leží půlkami řezem na podložce' : 'stojí na čepu paty'}, podstava vzhůru nohama (strop na podložce), víčko naplocho.</span> `
      + '<span>Převisy do ~150 mm² jsou spodky oblouků a úchytek – tisknou se bez podpor. Doporučeno 3 perimetry, výplň 10–20 %, PETG nebo ASA (pásek hřeje).</span> '
      + (model.o.stabilizace && model.o.stabilizace.objemKostry ? '<span><b>Kostra stabilizace</b> (v náhledu modře; všechny výztuhy stoupají šikmo, tisknou se bez podpor) se po tisku odlomí: kleštěmi u krčku, místa začistěte nožem. Ve sliceru límec 5–8 mm, vnější perimetry 25–30 mm/s, zrychlení 500–800 mm/s².</span> ' : '')
      + '<span><b>Lícování:</b> nejdřív vytiskněte kalibrační vzorky (záložka 🎯 Kalibrace) – lišty s vůlí a přesahem drážky, oblouk, patu s hrdlem a kolík; nejlepší čísla tam nastavíte tlačítkem Použít.</span>';
  }
  function vypisKusovnik() {
    const r = ORL_EL.kusovnik(p, model, el), n = ORL_EL.naklady(p, model, r);
    // překreslení nesmí ztratit fokus klávesnice (Tab z jedné ceny do další spustí přepočet)
    const ae = document.activeElement, fokus = ae && $('kusovnik').contains(ae) ? (ae.dataset.cena !== undefined ? `[data-cena="${ae.dataset.cena}"]` : ae.id ? '#' + ae.id : null) : null;
    const kc = x => `${fmt(x, 0)} Kč`;
    $('kusovnik').innerHTML = '<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th>Pozn.</th><th class="c" id="kusCena">Cena za kus</th></tr></thead><tbody>'
      + r.map((x, i) => {
        const t = x.druh === 'tisk' ? n.tisk.find(y => y.nazev === x.nazev) : null;
        const cena = x.druh === 'tisk' ? (t ? `${kc(t.cena)}<br><small>${fmt(t.g, 0)} g · ${fmt(t.hodin, 1)} h</small>` : '')
          : `<input type="text" inputmode="decimal" class="mm cena" data-cena="${i}" value="${p.ceny[x.nazev] !== undefined ? fmt(p.ceny[x.nazev], 0) : ''}" placeholder="Kč/ks" aria-labelledby="kusCena kusN${i}">`;   // popisek = sloupec + název položky (i18n přeloží oba texty)
        return `<tr class="${x.druh}"><td id="kusN${i}">${esc(x.nazev)}</td><td class="c">${x.ks}</td><td>${esc(x.pozn)}</td><td class="c">${cena}</td></tr>`;
      }).join('') + `</tbody><tfoot><tr><th colspan="3">Tisk ${fmt(n.g, 0)} g, ≈ ${fmt(n.hodin, 1)} h · nákup ${n.zadano}/${n.polozek} cen zadáno</th><th class="c">${kc(n.celkem)}</th></tr></tfoot></table></div>`
      + `<div class="mrizka"><div class="pole"><label for="f_cenaKg">Filament</label><input type="text" inputmode="decimal" class="mm" id="f_cenaKg" data-p="tisk.cenaKg" value="${fmt(p.tisk.cenaKg, 0)}"><span class="jedn">Kč/kg</span></div>`
      + `<div class="pole"><label for="f_prutok">Průtok tisku</label><input type="text" inputmode="decimal" class="mm" id="f_prutok" data-p="tisk.prutok" value="${fmt(p.tisk.prutok, 0)}" title="Objem plastu za sekundu – podle tiskárny (typicky 8–15 mm³/s), ověřit sliceru"><span class="jedn">mm³/s</span></div></div>`
      + `<p class="napoveda">🖨 = tištěný díl, 🛒 = nakupovaný díl. Rozměry nakupovaných dílů jsou typické – ověřte měřením. Ceny nákupu zapište sami za kus (násobí se počtem kusů a lamp, uloží se s projektem); čas tisku je hrubý odhad z objemu a průtoku – přesný dá slicer.</p>`
      + `<p class="napoveda"><b>Nářadí:</b> ${n.naradi.map(x => `<span>${esc(x)}</span>`).join(', ')}.</p>`;
    $('kusovnik').querySelectorAll('[data-cena]').forEach(e => e.addEventListener('change', () => {
      const nazev = r[Number(e.dataset.cena)].nazev, v = Number(String(e.value).replace(',', '.').replace(/\s|Kč/g, ''));
      app.zmen(q => { q.ceny = Object.assign({}, q.ceny); if (e.value.trim() === '' || !Number.isFinite(v)) delete q.ceny[nazev]; else q.ceny[nazev] = Math.max(0, v); });
    }));
    if (fokus) { const e = $('kusovnik').querySelector(fokus); if (e) e.focus({ preventScroll: true }); }
  }

  /* ---------- kalibrace: výběr vzorků, spotřeba, výsledek (Nejlépe sedí č. + Použít), uložení, návod ---------- */
  const KAL_KLIC = 'webapp_organicke_lampy_kalibrace';
  function kalUlozena() { try { return JSON.parse(localStorage.getItem(KAL_KLIC) || 'null'); } catch (e) { return null; } }
  const VZORKY_KAL = [['drazka', 'Lišta vůle drážky'], ['presah', 'Lišta přesahu (P)'], ['ohyb', 'Oblouk drážky'], ['pata', 'Pata a hrdlo'], ['otocka', 'Hlava otočky'], ['kolik', 'Kolík'], ['difuzor', 'Krytky difuzoru'], ['zarez', 'Zářez na kabel'], ['otvory', 'Vlastní otvory']];
  let kalPosledni = '';
  function vypisKalibraci() {
    if (!p) return;
    const dr = ORL.drazka(p), vz = p.kalibrace.vzorky, rady = ORL.radyKalibrace(p), mat = ORL.MATERIALY[p.tisk.material];
    // vzorky, které mají u této lampy smysl
    const lze = { drazka: true, presah: dr.zamek, ohyb: p.zdroj.druh !== 'retez', pata: true, otocka: p.zdroj.vedeni === 'tamzpet', kolik: p.tisk.spoj !== 'lepidlo', difuzor: dr.difuzor && dr.typ === 'U', zarez: p.elektro.napajeni === 'zarez', otvory: p.elektro.otvory.length > 0 };
    const dily = model && model.kalKlic === klicKalibrace(p) ? model.kalibrace : null;
    const klic = JSON.stringify([vz, lze, rady, p.kalibrace.nejlepsi, dily && dily.map(d => d.objem), p.tisk.material, p.tisk.vypln, p.tisk.prutok]);
    if (klic === kalPosledni) return;
    kalPosledni = klic;
    const ae = document.activeElement, fokus = ae && $('kalibraceTelo').contains(ae) ? (ae.dataset.kalv ? `[data-kalv="${ae.dataset.kalv}"]` : ae.dataset.kalr ? `[data-kalr="${ae.dataset.kalr}"]` : ae.id ? '#' + ae.id : null) : null;
    $('kalVzorky').innerHTML = VZORKY_KAL.filter(([id]) => lze[id]).map(([id, n]) => `<label><input type="checkbox" data-kalv="${id}"${vz[id] ? ' checked' : ''}> ${esc(n)}</label>`).join('');
    // spotřeba vybraných vzorků (stejný odhad jako kusovník: stěny plné, uvnitř výplň; čas z průtoku)
    if (dily) {
      let g = 0, h = 0;
      const radky = dily.map(d => {
        const gg = ORL_EL.hmotnostDilu(d.objem, d.plocha || 0, mat.hustota, p.tisk.vypln), stena = Math.min(d.objem, (d.plocha || 0) * 1.2), ve = stena + Math.max(0, d.objem - stena) * p.tisk.vypln / 100, min = ve / p.tisk.prutok / 60 * 1.35;
        g += gg; h += min;
        return `<tr><td>${esc(d.nazev)}</td><td class="c">${fmt(gg, 1)} g</td><td class="c">${fmt(min, 0)} min</td></tr>`;
      });
      $('vKalibrace').innerHTML = box('Kalibrační sada', `${fmt(g, 1)} g`, `${dily.length} ${tvar(dily.length, 'díl', 'díly', 'dílů')} · ${mat.nazev}`) + box('Doba tisku', `≈ ${fmt(h, 0)} min`, `průtok ${fmt(p.tisk.prutok, 0)} mm³/s – hrubý odhad`);
      $('tabKalibrace').innerHTML = '<thead><tr><th>Vzorek</th><th class="c">Hmotnost</th><th class="c">Tisk</th></tr></thead><tbody>' + radky.join('') + '</tbody>';
    } else { $('vKalibrace').innerHTML = box('Kalibrační sada', '–', model ? 'počítám…' : 'čeká na model'); $('tabKalibrace').innerHTML = ''; }
    // řady: hodnoty pod čísly, Nejlépe sedí č., Použít
    $('kalRady').innerHTML = rady.length ? rady.map(r => {
      const nej = p.kalibrace.nejlepsi[r.id] || 0;
      return `<div class="kal-rada"><b>${esc(r.nazev)}</b><span class="hodnoty"><span>${esc(r.vzorek)}</span>: ${r.hodnoty.map((x, i) => `<span>${i + 1}: ${fmt(x, 2)} ${r.jedn}</span>`).join(' · ')}</span>`
        + `<label>Nejlépe sedí č. <select data-kalr="${r.id}" aria-label="Nejlépe sedí – ${esc(r.nazev)}"><option value="0">–</option>${r.hodnoty.map((x, i) => `<option value="${i + 1}"${nej === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>`
        + `<button type="button" class="tl" data-kalpouzit="${r.id}"${nej ? '' : ' disabled'}>Použít</button></div>`;
    }).join('') : '<p class="napoveda">Vyberte vzorky výše.</p>';
    const ul = kalUlozena();
    $('kalUlozeno').textContent = ul ? `Uložená kalibrace z ${ul.datum || '?'} se použije u nových lamp (Výchozí hodnoty, Předvolby).` : 'Kalibrace zatím není uložená – po vyzkoušení vzorků ji uložte jako výchozí pro další lampy.';
    $('btnKalNacist').disabled = !ul;
    $('kalNavod').innerHTML = ORL.navodKalibrace(p).map(n => `<section><b>${esc(n.nazev)}</b>${n.coto ? `<span><span>Co to je</span>: <span>${esc(n.coto)}</span></span><br>` : ''}<span><span>Zkuste</span>: <span>${esc(n.zkuste)}</span></span><br><span><span>Správně</span>: <span>${esc(n.spravne)}</span></span><ul>${n.upravy.map(u => `<li>${esc(u)}</li>`).join('')}</ul></section>`).join('');
    if (fokus) { const e = $('kalibraceTelo').querySelector(fokus); if (e) e.focus({ preventScroll: true }); }
  }
  $('kalVzorky').addEventListener('change', e => {
    const c = e.target.closest('[data-kalv]'); if (!c) return;
    app.zmen(q => { q.kalibrace = ORL.kopie(q.kalibrace); q.kalibrace.vzorky[c.dataset.kalv] = c.checked; });
  });
  $('kalRady').addEventListener('change', e => {
    const c = e.target.closest('[data-kalr]'); if (!c) return;
    app.zmen(q => { q.kalibrace = ORL.kopie(q.kalibrace); const n = Number(c.value); if (n) q.kalibrace.nejlepsi[c.dataset.kalr] = n; else delete q.kalibrace.nejlepsi[c.dataset.kalr]; });
  });
  // Použít: nastaví pole lampy na hodnotu zvoleného čísla (jeden krok Zpět); řada se pak přepočítá kolem nové hodnoty (č. prostřední = nastavená)
  $('kalRady').addEventListener('click', e => {
    const b = e.target.closest('[data-kalpouzit]'); if (!b) return;
    const r = ORL.radyKalibrace(app.p).find(x => x.id === b.dataset.kalpouzit), n = app.p.kalibrace.nejlepsi[b.dataset.kalpouzit];
    if (!r || !n) return;
    app.zmen(q => { ORL.poloz(q, r.pole, r.hodnoty[n - 1]); q.kalibrace = ORL.kopie(q.kalibrace); q.kalibrace.nejlepsi[r.id] = Math.ceil(r.hodnoty.length / 2); });
    app.naplnFormular();
  });
  $('btnKalUlozit').addEventListener('click', async () => {
    const ul = kalUlozena() || {}, q = app.p, d = new Date();
    // jiné hodnoty než uložené → zeptat se (výchozí pro nové lampy se nemá přepsat omylem, např. z cizího projektu)
    const st0 = ul.zdroje && ul.zdroje[q.zdroj.druh], zmeny = [];
    if (st0 && Number.isFinite(st0.vule) && Math.abs(st0.vule - q.zdroj.vule) > 1e-9) zmeny.push('vule');
    if (st0 && Number.isFinite(st0.presah) && Math.abs(st0.presah - q.zdroj.presah) > 1e-9) zmeny.push('presah');
    if (Number.isFinite(ul.vuleSpoje) && Math.abs(ul.vuleSpoje - q.tisk.vuleSpoje) > 1e-9) zmeny.push('vuleSpoje');
    if (Number.isFinite(ul.difuzorVule) && Math.abs(ul.difuzorVule - q.difuzor.vule) > 1e-9) zmeny.push('difuzorVule');
    // jedna pevná věta s čísly (i18n přeloží celou šablonu; poskládané části by v angličtině zůstaly česky)
    if (zmeny.length && !(await Dialog.potvrd(`Přepsat uloženou kalibraci z ${ul.datum || '?'}? Uloží se vůle drážky ${fmt(q.zdroj.vule, 2)} mm, přesah okrajů ${fmt(q.zdroj.presah, 2)} mm, vůle spoje ${fmt(q.tisk.vuleSpoje, 2)} mm a vůle difuzoru ${fmt(q.difuzor.vule, 2)} mm.`))) return;
    ul.zdroje = Object.assign({}, ul.zdroje, { [q.zdroj.druh]: { vule: q.zdroj.vule, presah: q.zdroj.presah } });
    ul.vuleSpoje = q.tisk.vuleSpoje; ul.difuzorVule = q.difuzor.vule; ul.datum = `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
    try { localStorage.setItem(KAL_KLIC, JSON.stringify(ul)); } catch (e) { Dialog.chyba('Kalibraci nelze uložit: ' + (e && e.message || e)); return; }
    kalPosledni = ''; vypisKalibraci();
  });
  document.querySelector('[data-zalozka="kalibrace"]').addEventListener('click', () => setTimeout(() => { if (zajistiKalibraci()) { kalPosledni = ''; vypisKalibraci(); } }, 0));
  $('btnKalNacist').addEventListener('click', () => { const ul = kalUlozena(); if (!ul) return; app.nahrad(ORL.pouzijKalibraci(ORL.kopie(app.p), ul)); });

  /* ---------- náhled ---------- */
  const kusy = () => {
    // rozložení jen otočí (vzhůru nohama) a posune – štítky dílu (čísla pat, hrdel, spojů) se posunou stejně jako první vrchol
    const vstup = model.dily, out = G3D.tiskoveRozlozeni(vstup, app.p.tisk.kusu, 8, app.p.tisk.podlozkaX);
    out.forEach((d, i) => {
      const z = vstup[i % vstup.length];
      if (!z.stitky || !z.stitky.length) { d.stitky = []; return; }
      const sg = z.otocit ? -1 : 1, t = [d.poz[0] - z.poz[0], d.poz[1] - sg * z.poz[1], d.poz[2] - sg * z.poz[2]];
      d.stitky = z.stitky.map(q => ({ txt: q.txt, druh: q.druh, P: [q.P[0] + t[0], sg * q.P[1] + t[1], sg * q.P[2] + t[2]] }));
    });
    return out;
  };
  function zajistiKalibraci() {
    if (model && model.kalKlic !== klicKalibrace(app.p)) {
      try { model.kalibrace = ORL_STAVBA.jenKalibrace(wasm, app.p, model); model.kalKlic = klicKalibrace(app.p); } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); return false; }
    }
    return !!model;
  }
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    const r = stavZobr.rezim, svit = stavZobr.svit && r === 'sestava' && !!model;
    $('canvas-container').classList.toggle('svit', svit);
    if (!model) { nahled.nastav(null); $('legPrevisy').hidden = true; return; }
    const st = model.stitky || {};
    if (r === 'tisk') { const k2 = kusy(); nahled.nastav(k2, { tisk: true, novyPohled, uhel: p.tisk.uhel, stitky: k2.flatMap(d => d.stitky || []) }); }
    else if (r === 'kalibrace') nahled.nastav(model.kalibrace.length ? G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 400) : null, { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'dily') nahled.nastav(model.sestavaDily, { novyPohled, stitky: st.dily });
    else nahled.nastav(model.sestava, { novyPohled, svit, svetla: model.svetla, jas: p.zdroj.jas, stitky: st.sestava });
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
  TrubkyGui.pripoj({ klic: 'webapp_organicke_lampy_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of ORL.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = ORL.pouzijKalibraci(ORL.predvolba(v.id), kalUlozena()), pv = v.p;
        // tisk a elektronika uživatele zůstanou (kromě dělení a počtu dílů) – ale co předvolba sama nastavuje
        // (ESP32 u RGB, dotykový spínač u pařezu, materiál…), to se převezme; ceny a volba děr zůstanou
        q.tisk = Object.assign(ORL.kopie(app.p.tisk), { deleni: q.tisk.deleni, maxDilu: q.tisk.maxDilu }, ORL.kopie(pv.tisk || {}));
        q.elektro = Object.assign(ORL.kopie(app.p.elektro), { zdroj: 'auto' }, ORL.kopie(pv.elektro || {})); q.viko = ORL.kopie(app.p.viko);
        q.ceny = ORL.kopie(app.p.ceny || {}); q.diry = app.p.diry;
        app.nahrad(q);
        nahled.pohled('iso');
      });
      $('seznamPredvoleb').appendChild(b);
    }
  }

  /* ---------- export ---------- */
  /** Export jen z modelu, který patří k zobrazeným parametrům (ne starší model během stavby nebo po zrušení).
      Během stavby se export (akce) odloží a provede po dostavění. */
  function lzeExport(akce) {
    if (model && posledniKlic === klicProjektu(app.p)) return true;
    if (stavi && akce) { poStavbe = akce; stavStavby('Počítám model – export proběhne po dostavění…', 'zrusit'); return false; }
    if (stavi) { Dialog.chyba('Model se ještě počítá – po dostavění export zopakujte.'); return false; }
    if (!model) { Dialog.chyba(chybaStavby || 'Geometrické jádro se ještě načítá.'); return false; }
    Dialog.chyba('Model neodpovídá parametrům (stavba byla zrušena) – nejdřív ho postavte.'); return false;
  }
  function exportVse(co) {
    if (!lzeExport(() => exportVse(co))) return;
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'organicke lampy - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Lampa'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  const exportSestavy = () => { if (lzeExport(exportSestavy)) app.stahni(KRAB.stlBinarni(model.sestava, 'organicke lampy - sestava'), app.jmeno('_sestava.stl'), 'model/stl'); };
  $('btnSestava').addEventListener('click', exportSestavy);
  const exportDilu1 = i => { if (!lzeExport(() => exportDilu1(i))) return; const d = model.dily[i]; if (d) app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni([d], app.p.tisk.kusu, 8, app.p.tisk.podlozkaX), 'organicke lampy - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl'); };
  function exportDilu() {
    const e = $('exportDilu'); e.innerHTML = '';
    if (!model) return;
    for (const d of model.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">jen tento díl</span>`;
      const i = model.dily.indexOf(d);
      b.addEventListener('click', () => exportDilu1(i));
      e.appendChild(b);
    }
    // se stabilizací i jazyky bez kostry (jako dosud – např. pro tisk se slicerovými podporami)
    if (model.dilyBezStabilizace) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem'); b.id = 'btnBezStab';
      b.innerHTML = `⬇ STL – tělo bez stabilizace<span class="pozn">jazyky zvlášť, bez výztuh</span>`;
      b.addEventListener('click', exportBezStab);
      e.appendChild(b);
    }
  }
  function exportBezStab() {
    if (!lzeExport(exportBezStab) || !model.dilyBezStabilizace) return;
    app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.dilyBezStabilizace, app.p.tisk.kusu, 8, app.p.tisk.podlozkaX), 'organicke lampy - telo bez stabilizace'), app.jmeno('_telo_bez_stabilizace.stl'), 'model/stl');
  }
  function exportKalibrace() {
    if (!lzeExport(exportKalibrace) || !zajistiKalibraci()) return;
    app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 400), 'organicke lampy - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
  }
  $('btnKalibrace').addEventListener('click', exportKalibrace);
  $('btnKalibrace2').addEventListener('click', exportKalibrace);

  /* ---------- výkres ---------- */
  function vykresTed() {
    const d = new Date();
    return ORL_VYK.vykres(app.p, model, el, { datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, stabilita: st, kusovnik: ORL_EL.kusovnik(app.p, model, el) });
  }
  function kresliVykres() { $('vykresNahled').innerHTML = vykresTed().listy.map(l => ORL_VYK.svg(l)).join(''); }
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
      // obrázky k návodu: sestava a rozložené díly z náhledu (PNG), pak zpět na zobrazený režim
      const obrazky = [];
      if (model) {
        const o = nahled.scena.ovl, kam = { azimut: o.azimut, elevace: o.elevace, vzd: o.vzd, cil: o.cil.clone() };
        try {
          // čísla jazyků v obrázcích návodu vždy (stejná jako na výkresu a ve značkách na dílech)
          const st = model.stitky || {};
          nahled.nastav(model.sestava, { novyPohled: true, stitky: st.sestava, stitkyVzdy: true }); obrazky.push({ png: nahled.png(), popis: 'Sestava' });
          nahled.nastav(model.sestavaDily, { novyPohled: true, stitky: st.dily, stitkyVzdy: true }); obrazky.push({ png: nahled.png(), popis: 'Díly (rozložené)' });
        } catch (e) { /* bez obrázků */ } finally {
          zobraz(false);   // zpět na zobrazený režim s pohledem, jaký měl uživatel
          Object.assign(o, { azimut: kam.azimut, elevace: kam.elevace, vzd: kam.vzd }); o.cil.copy(kam.cil); nahled.prekresli();
        }
      }
      const doc = ORL_VYK.pdf(window.jspdf.jsPDF, vykresTed(), { pismo, nazev: app.p.nazev || 'Lampa', obrazky });
      app.stahni(doc.output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => { const v = vykresTed(); v.listy.forEach((l, i) => app.stahni(ORL_VYK.svg(l), app.jmeno(v.listy.length > 1 ? `_vykres_${i + 1}.svg` : '_vykres.svg'), 'image/svg+xml')); };
  $('btnVykresPdf').addEventListener('click', vykresPdf); $('btnVykresPdf2').addEventListener('click', vykresPdf);
  $('btnVykresSvg').addEventListener('click', vykresSvg); $('btnVykresSvg2').addEventListener('click', vykresSvg);
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && (stavZobr.rezim === 'tisk' || stavZobr.rezim === 'kalibrace')); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tCisla', h => nahled.prepni('cisla', h), true);
  app.prepinac('tSvit', h => { stavZobr.svit = h; if (h && stavZobr.rezim !== 'sestava') { stavZobr.rezim = 'sestava'; if ($('tTisk').getAttribute('aria-pressed') === 'true') { $('tTisk').click(); return; } } zobraz(false); }, true);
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
  window.ORL_UI = { get p() { return app.p; }, get model() { return model; }, get stavi() { return stavi; }, get aktualni() { return !!model && !stavi && posledniKlic === klicProjektu(app.p); }, get worker() { return !!worker && !workerNejde; }, zrusStavbu, bodyZeSvg, get el() { return el; }, get st() { return st; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim };
})();
