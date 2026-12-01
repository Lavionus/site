/* Pantograf – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro pantograf zvláštní: viditelnost polí, souhrny, výsledky, kusovník, mechanika se simulací kreslení,
   výkres, export po dílech, posuvník úhlu ramen a přehrávání). Náhled = KARDAN_NAHLED (díly s maticemi, pohyb bez stavby).
   Režimy náhledu: sestava (na stole, úhel θ podle posuvníku), tisk (díly na podložce), kalibrace. */
/* global PANTO, PANTO_GEOM, PANTO_SIM, PANTO_VYK, PANTO_SAB, KARDAN_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const K = PANTO, GE = PANTO_GEOM, SI = PANTO_SIM, fmt = K.fmt, RAD = Math.PI / 180;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, wasm = null, model = null, klicModelu = '', chybaStavby = '', chybaJadra = '', o = null;
  const stavZobr = { rezim: 'sestava', theta: 90 };
  const sim = { kresli: false, vlastni: [], vysledek: null, smer: 'zvetsit', anim: 0, idx: 0, R: null, tahy: [] };
  const nahled = KARDAN_NAHLED.vytvorNahled($('platno'));

  const app = G3D.aplikace({
    typ: 'pantograf', nazev: 'Pantograf', klic: 'webapp_pantograf', soubor: 'pantograf',
    normalizuj: K.normalizuj, vychozi: () => K.predvolba('oboji'),
    ulozProjekt: K.ulozProjekt, nactiProjekt: K.nactiProjekt, popis: K.popis,
    vezmi: K.vezmi, poloz: K.poloz,
    predNaplnenim: q => moznostiPomeru(q),
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(dilyKTisku()), app.p.nazev || 'Pantograf'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka' },
    zmenaTematu: () => { prepocitej(); },
  });

  /* ---------- výběry ---------- */
  $('f_material').innerHTML = Object.entries(K.MATERIALY).map(([k, v]) => `<option value="${k}">${esc(v.nazev)}</option>`).join('');
  $('f_dp').innerHTML = K.PERA.map(x => `<option value="${x.id}">${esc(x.nazev)} · ${fmt(x.min, 1)}–${fmt(x.max, 1)} mm</option>`).join('') + '<option value="vlastni">– vlastní rozsah –</option>';
  $('f_dp').addEventListener('change', e => { const id = e.target.value; if (id === 'vlastni') { app.zmen(q => { q.drzak.pero = 'vlastni'; }); return; } app.zmen(q => K.nastavPero(q, id)); app.naplnFormular(); });
  $('f_tpv').innerHTML = '<option value="">– vlastní průměr –</option>' + K.TUHY.map(x => `<option value="${x.id}">${esc(x.nazev)}</option>`).join('');
  $('f_vm').innerHTML = Object.entries(K.VYROBA).map(([k, v]) => `<option value="${k}">${esc(v.nazev)}</option>`).join('');
  $('f_vm').addEventListener('change', e => { app.zmen(q => K.nastavMaterial(q, e.target.value)); app.naplnFormular(); });
  $('f_vpr').addEventListener('change', e => { if (e.target.value !== '') { app.zmen(q => K.nastavPrurez(q, Number(e.target.value))); app.naplnFormular(); } });
  $('f_tpv').addEventListener('change', e => { const t = K.TUHY.find(x => x.id === e.target.value); if (t) { app.zmen(q => { q.tuha.prumer = t.d; }); app.naplnFormular(); } e.target.value = ''; });
  /** Volby poměrů v selectech sestavení (podle aktuální řady). */
  function moznostiPomeru(q) {
    const k = K.ctiPomery(q.pomery).k, h = k.map(x => `<option value="${x}">1 : ${fmt(x, 3)}</option>`).join('');
    for (const id of ['f_sp', 'f_sA', 'f_sB', 'f_sC3', 'f_sC4']) if ($(id).dataset.h !== h) { $(id).innerHTML = h; $(id).dataset.h = h; }
  }
  document.querySelectorAll('#paletaRezimu button').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.dlazdice !== app.p.rezim) { app.zmen(q => { q.rezim = b.dataset.dlazdice; }); app.naplnFormular(); }
  }));
  $('f_smer').addEventListener('change', e => { sim.smer = e.target.value; zastavAnimaci(); zobraz(false); spustSim(); });

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    document.querySelectorAll('[data-format],[data-rucne],[data-kloub],[data-tuha],[data-nestejne]').forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.format && !seznam(d.format).includes(p.plocha.format)) vid = false;
      if (d.rucne && p.plocha.auto) vid = false;
      if (d.kloub && p.klouby.typ !== d.kloub) vid = false;
      if (d.tuha && p.rezim === 'zvetseni') vid = false;
      if (d.nestejne && p.sestaveni.stejne) vid = false;
      el.hidden = !vid;
    });
    // výroba bez tiskárny
    const vyr = p.vyroba.material !== 'tisk', mt = K.VYROBA[p.vyroba.material];
    document.querySelectorAll('[data-vyr],[data-tisk],[data-deska]').forEach(el => {
      el.hidden = (el.dataset.vyr && !vyr) || (el.dataset.tisk && vyr) || (el.dataset.deska && !(vyr && mt.deska)) || false;
    });
    $('f_vm').value = p.vyroba.material;
    if (vyr) {
      $('f_vpr').innerHTML = mt.prurezy.map(([s, tl], i) => `<option value="${i}">${s} × ${tl} mm</option>`).join('') + '<option value="">– vlastní průřez –</option>';
      const i = mt.prurezy.findIndex(([s, tl]) => Math.abs(s - p.ramena.sirka) < 1e-9 && Math.abs(tl - p.ramena.tloustka) < 1e-9);
      $('f_vpr').value = i >= 0 ? String(i) : '';
    }
    $('lPolotovar').textContent = mt.deska ? 'Délka desky' : 'Délka polotovaru';
    $('poleNp').hidden = vyr && p.vyroba.nozka === 'matice';
    $('lKotvaP').textContent = vyr ? 'Šířka destičky' : 'Průměr kotvy';
    $('lKotvaT').textContent = vyr ? 'Tloušťka destičky' : 'Výška podstavy';
    document.querySelector('[data-rezim="kalibrace"]').hidden = vyr;
    $('napVyroba').textContent = vyr
      ? `Ramena z materiálu ${mt.nazev} podle šablony 1:1 nebo výkresů (📐 Výkres, záložka 🛠 Výroba). Šířka a tloušťka se nastavily podle typického polotovaru – můžete je přepsat. Hustota ${fmt(mt.hustota, 2)} g/cm³ (typické – ověřit).`
      : 'Díly se tisknou na 3D tiskárně. Pro výrobu z překližky, lišty, hliníku nebo oceli zvolte jiný materiál – vzniknou šablony, výkresy a obrysy pro laser.';
    $('napVyrobaTab').textContent = vyr ? '' : 'Šablony, výkresy dílů, obrysy pro laser, kusovník spojovacího materiálu a nářezový plán jsou pro výrobu bez 3D tiskárny – zvolte vlevo Materiál ramen (překližka, lišta, hliník, ocel).';
    if (vyr) $('napDrzak').textContent = `Tužka prochází vrtaným otvorem Ø ${fmt(Math.round((p.drzak.max + 0.5) * 10) / 10, 1)} v rameni 2 a ve špalíku nalepeném na rameni; přitlačí ji křídlový šroub M4 z boku špalíku.`;
    $('poleSmer').hidden = p.rezim !== 'oboji';
    if (p.rezim === 'zvetseni') sim.smer = 'zvetsit'; else if (p.rezim === 'zmenseni') sim.smer = 'zmensit';
    $('f_smer').value = sim.smer;
    $('poleText').hidden = $('f_vzor').value !== 'text';
    $('f_dp').value = p.drzak.pero;
    $('lFormat').textContent = p.rezim === 'zvetseni' ? 'Formát kopie (u tužky)' : p.rezim === 'zmenseni' ? 'Formát předlohy (u hrotu na konci)' : 'List na konci ramene';
    $('napKlouby').textContent = vyr ? {
      sroub: `Šroub ${p.klouby.sroub} ISO 7380 s podložkami a pojistnou maticí DIN 985 (nylonová vložka) – dotáhnout jen do volného chodu. Otvory vrtat podle šablony.`,
      trubicka: `Šroub ${p.klouby.sroub} s distanční trubičkou přes obě ramena – matice se dotáhne na trubičku a ramena se točí volně bez vůle. Otvory na průměr trubičky.`,
      nyt: `Nýt s půlkulatou hlavou a podložkami – roznýtovat s papírovou vložkou mezi rameny a tu pak vytrhnout, aby kloub měl vůli. Jen pro kov.`,
    }[p.vyroba.spoj] : p.klouby.typ === 'zacvak'
      ? 'Tištěný čep se štěrbinou: ozuby se při zasunutí stlačí a zacvaknou pod spodním ramenem. Jde vytáhnout kleštěmi – při přestavení poměru se čepy přendávají.'
      : `Šroub ${p.klouby.sroub} s podložkami a pojistnou maticí (nedotahovat natěsno – rameno se musí volně otáčet). Pod nožkou je obyčejná matice zasunutá v nožce.`;
    $('napKotva').textContent = {
      sroub: 'Tři otvory se zahloubením pro vruty Ø 4 – kotvu přišroubujte k desce stolu nebo k podložce.',
      pripinacky: 'Čtyři otvory Ø 1,6 pro připínáčky nebo špendlíky do korkové či dřevěné desky.',
      prisavka: 'Tři klíčové otvory pro přísavky s hříbkem (typicky Ø 30–40 mm, hříbek Ø 10, krček Ø 6 – ověřit): hříbek prostrčte širší částí a zasuňte do drážky.',
      zavazi: 'Kroužek kolem čepu naplňte závažím (broky, matice, mince, olověná páska) – kotva drží vahou, stůl zůstane bez děr.',
    }[p.kotva.typ];
    if (vyr) { $('napHrot').textContent = `Hrot je šroub ${p.klouby.sroub} hlavou nahoru v otvorech C obou krátkých ramen; dole kloboučková matice DIN 1587 jako zaoblený hrot ve výšce nožek.${p.rezim !== 'zvetseni' ? ' Pro zmenšení se místo něj vloží trubička s tuhou.' : ''}`; return; }
    $('napHrot').textContent = p.rezim === 'zvetseni' ? 'Hrot se prostrčí otvory C obou krátkých ramen a pojistí sponkou v drážce pod ramenem 4. Knoflíkem obtahujete předlohu.'
      : `Pro zmenšení se do C místo hrotu dá dutý čep s tuhou Ø ${fmt(p.tuha.prumer, 2)} (tuha klouže vlastní vahou, gumička na knoflíku ji přidrží) a do držáku v P ukazovátko.`;
  }

  /* ---------- přepočet ---------- */
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaRezimu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.rezim)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = K.kontroly(p);
    o = K.odvozene(p);
    chybaStavby = chybaJadra;
    const kal = stavZobr.rezim === 'kalibrace' || p.tisk.kalibrace;
    const q = K.kopie(p); delete q.nazev; q.sestaveni.uhel = 0; q.sestaveni.loket = 0; delete q.mech;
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
    nastavPosuvnik();
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxRamena', 'boxKlouby'] });
    vypisVysledky();
    souhrny();
    vypisMechaniku();
    exportDilu();
    vypisVyrobu();
    if (!$('vykresObsah').closest('[hidden]')) kresliVykres();
  }
  /** Rozsah posuvníku θ: bez srážek pro sestavený poměr (souhlasné otvory), jinak meze z mechaniky. */
  function nastavPosuvnik() {
    const r = o.rozsahy.find(x => Math.abs(x.k - p.sestaveni.pomer) < 1e-9);
    const a = o.souhlas && r && r.ok ? r.th0 : p.mech.uhelMin, b = o.souhlas && r && r.ok ? r.th1 : p.mech.uhelMax;
    const el = $('rozsahUhel');
    el.min = String(a); el.max = String(b);
    stavZobr.theta = Math.min(b, Math.max(a, p.sestaveni.uhel));
    el.value = String(stavZobr.theta);
    popisUhlu();
  }
  function popisUhlu() {
    $('popUhel').textContent = `${fmt(stavZobr.theta, 1)}°`;
    $('rozsahUhel').setAttribute('aria-valuetext', `úhel ramen ${fmt(stavZobr.theta, 1)} stupňů`);
  }
  const N = K.NAZVY;
  function souhrny() {
    const k = o.k;
    TrubkyGui.souhrn('sPomery', k.length > 1 ? `${k.length} poměrů ${fmt(k[0], 2)}–${fmt(k[k.length - 1], 2)}` : `1 : ${fmt(k[0], 2)}`, true);
    TrubkyGui.souhrn('sPlocha', `${p.plocha.format === 'vlastni' ? `${fmt(o.list[0], 0)} × ${fmt(o.list[1], 0)}` : p.plocha.format} · L ${fmt(o.L, 0)} mm${p.plocha.auto ? ' (návrh)' : ''}`, true);
    TrubkyGui.souhrn('sRamena', `${fmt(p.ramena.sirka, 1)} × ${fmt(p.ramena.tloustka, 1)} · ${fmt(p.ramena.vyska, 1)} nad papírem`, true);
    if (o.vyr) {
      TrubkyGui.souhrn('sKlouby', `${p.klouby.sroub} · otvor Ø ${fmt(o.dh, 1)} · ${N.spoj[p.vyroba.spoj]}`, true);
      TrubkyGui.souhrn('sNozky', `${N.nozky[p.nozky.kde]} · ${N.nozka[p.vyroba.nozka]}`, true);
      TrubkyGui.souhrn('sKotva', `${N.kotva.sverka} · ${fmt(o.destA, 0)} × ${fmt(o.destL, 0)}`, true);
      TrubkyGui.souhrn('sHrot', `šroub ${p.klouby.sroub} + kloboučková matice`, true);
      TrubkyGui.souhrn('sDrzak', `otvor Ø ${fmt(o.dP, 1)} + tlačný šroub M4`, true);
    } else TrubkyGui.souhrn('sKlouby', p.klouby.typ === 'zacvak' ? `čep Ø ${fmt(p.klouby.cep, 1)} · vůle ${fmt(p.klouby.vule, 2)}` : `${p.klouby.sroub} · vůle ${fmt(p.klouby.vule, 2)}`, true);
    if (!o.vyr) {
      TrubkyGui.souhrn('sNozky', `${N.nozky[p.nozky.kde]} · Ø ${fmt(p.nozky.prumer, 0)}`, true);
      TrubkyGui.souhrn('sKotva', `${N.kotva[p.kotva.typ]} · Ø ${fmt(p.kotva.prumer, 0)}`, true);
      TrubkyGui.souhrn('sHrot', `Ø ${fmt(p.hrot.cep, 1)}${p.rezim !== 'zvetseni' ? ` · tuha ${fmt(p.tuha.prumer, 2)}` : ''}`, true);
    }
    TrubkyGui.souhrn('sVyroba', o.vyr ? `${o.mat.nazev} ${fmt(o.w, 0)} × ${fmt(o.t, 1)} · ${p.klouby.sroub}` : '3D tisk', o.vyr);
    if (!o.vyr) TrubkyGui.souhrn('sDrzak', `Ø ${fmt(p.drzak.min, 1)}–${fmt(p.drzak.max, 1)} mm`, true);
    const L = o.L, k0 = k[0], k1 = k[k.length - 1];
    $('napPomery').innerHTML = `Rozteče od začátku ramene: B a C (rameno 3) = L / k, A a C (rameno 4) = L − L / k; při L = ${fmt(L, 0)} mm je nejtěsnější dvojice otvorů ${k.length > 1 ? `${fmt(L / k[k.length - 2] - L / k1, 1)} mm` : '–'} od sebe (potřeba ≥ ${fmt(Math.max(o.dh, o.dC) + 1.2, 1)}). Poměr 1 : ${fmt(k0, 2)} až 1 : ${fmt(k1, 2)} – při zmenšení obráceně.`;
    $('napPlocha').innerHTML = p.plocha.auto
      ? (o.navrh.ok ? `Navržená délka ramen <b>${fmt(L, 0)} mm</b> – list ${fmt(o.list[0], 0)} × ${fmt(o.list[1], 0)} mm se vejde do dosahu pro všechny poměry, otvory se nepřekrývají (≥ ${fmt(o.Lroztec, 0)} mm).` : 'Plocha se nevejde ani s nejdelšími rameny – viz Kontrola.')
      : `Délka ramen je zadaná ručně – kontrola hlásí poměry, pro které se list nevejde do dosahu.`;
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  const dilyKTisku = () => (model ? model.tisk.concat(p.tisk.kalibrace ? model.kalibrace : []) : []);
  /** Kupované díly do kusovníku. */
  function navic() {
    if (o.vyr) return K.spojovaci(p, o).polozky.map(x => [x.oznaceni, x.kusu]);
    const out = [], noz = p.nozky.kde.split(''), S = o.S;
    if (!o.zac) {
      const bez = 3 - noz.length;
      const L1 = K.delkaSroubu(S.podlozka + 2 * o.t + o.g + S.podlozka + S.pojistna + 1), L2 = K.delkaSroubu(S.podlozka + 2 * o.t + o.g + 2 + S.m + 0.5);
      if (bez) out.push([`Šroub ${p.klouby.sroub} × ${L1} (ISO 7380 / ISO 4762) + 2 podložky + pojistná matice DIN 985`, bez]);
      if (noz.length) out.push([`Šroub ${p.klouby.sroub} × ${L2} + podložka + matice ISO 4032 (zasunutá v nožce)`, noz.length]);
    }
    if (p.kotva.typ === 'sroub') out.push(['Vrut do dřeva Ø 4 × 20 se zápustnou hlavou (kotva)', 3]);
    if (p.kotva.typ === 'pripinacky') out.push(['Připínáček / špendlík (kotva)', 4]);
    if (p.kotva.typ === 'prisavka') out.push(['Přísavka s hříbkem Ø 30–40 mm (typické – ověřit)', 3]);
    if (p.kotva.typ === 'zavazi') {
      const V = Math.PI * ((o.Rb - 2.4) ** 2 - (o.Rp + 2) ** 2) * Math.max(0, o.tb - 1.6) / 1000;
      out.push([`Závaží do kroužku ≈ ${fmt(V * 4.6, 0)} g ocelových broků (${fmt(V, 0)} cm³)`, 1]);
    }
    out.push([`Gumička na přítlak (držák${p.rezim !== 'zvetseni' ? ' a dutý čep' : ''})`, p.rezim !== 'zvetseni' ? 2 : 1]);
    if (p.rezim !== 'zvetseni') out.push([`Tuha Ø ${fmt(p.tuha.prumer, 2)} mm`, 1]);
    const spoju = [1, 2, 3, 4].reduce((s, j) => s + model.deleni[j].rezy.length, 0);
    if (spoju) out.push([`Lepidlo na spoje ramen (vteřinové / epoxid) – ${spoju} ${spoju < 5 ? 'spoje' : 'spojů'}`, 1]);
    return out;
  }
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d');
    if (!model) { el.innerHTML = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', chybaStavby); karta.innerHTML = ''; $('vSit').innerHTML = ''; $('kusovnik').innerHTML = ''; $('vKal').innerHTML = ''; return; }
    const mat = o.vyr ? o.mat : K.MATERIALY[p.tisk.material], dily = dilyKTisku(), V = dily.reduce((s, d) => s + d.objem, 0);
    const od = G3D.odhadTisku(V, mat.hustota, { dilu: dily.length });
    const r = o.rozsahy.find(x => Math.abs(x.k - p.sestaveni.pomer) < 1e-9);
    const vejdou = o.rozsahy.filter(x => x.ok && K.umisteni(o.list[0], o.list[1], x.r0, x.r1).ok).length;
    let nejv = 0, jm = '';
    for (const d of model.dily) { const b = G3D.obal(d.poz), s = Math.max(b[3] - b[0], b[4] - b[1]); if (s > nejv) { nejv = s; jm = d.nazev; } }
    let h = box('Délka ramen', `${fmt(o.L, 0)} mm`, p.plocha.auto ? 'navržená podle plochy a poměrů' : 'zadaná ručně');
    h += box('Poměry', o.k.length > 1 ? `1 : ${fmt(o.k[0], 2)} – ${fmt(o.k[o.k.length - 1], 2)}` : `1 : ${fmt(o.k[0], 2)}`, `${o.k.length} ${o.k.length === 1 ? 'otvor' : o.k.length < 5 ? 'otvory' : 'otvorů'} na rameni`);
    h += box('Pracovní plocha', `${vejdou} / ${o.k.length}`, `poměrů, kde se list ${fmt(o.list[0], 0)} × ${fmt(o.list[1], 0)} vejde do dosahu`, vejdou === o.k.length ? 'ok-t' : 'mez-t');
    if (r && r.ok) h += box('Dosah tužky', `${fmt(r.r0, 0)}–${fmt(r.r1, 0)} mm`, `od kotvy při 1 : ${fmt(r.k, 2)} · θ ${fmt(r.th0, 0)}–${fmt(r.th1, 0)}°`);
    if (o.vyr) {
      const nar = K.narez(p, o), sb = K.spojovaci(p, o);
      h += box('Díly k výrobě', `${dily.length}`, `4 ramena, kotevní destička, špalík · nejdelší ${fmt(nejv, 0)} mm`);
      h += box('Hmotnost', `${fmt(od.g, 0)} g`, `${mat.nazev} ${fmt(mat.hustota, 2)} g/cm³ · ${fmt(V / 1000, 1)} cm³, bez šroubů`);
      h += box('Polotovar', nar.chyba ? '✖' : (nar.desek ? `${nar.desek} ${nar.desek === 1 ? 'deska' : 'desky'}` : `${nar.kusy.length} ks`), nar.chyba || nar.popis, nar.chyba ? 'chyba-t' : '');
      h += box('Spojovací materiál', `${sb.polozky.reduce((s, x) => s + x.kusu, 0)} ks`, `šrouby ${p.klouby.sroub} × ${sb.L1} / ${sb.L2} · stoh ramen ${fmt(sb.stoh, 1)} mm`);
    } else {
      h += box('Díly k tisku', `${dily.length}`, `největší ${fmt(nejv, 0)} mm (${esc(jm.split(',')[0])}) · podložka ${fmt(p.tisk.podlozkaX, 0)} × ${fmt(p.tisk.podlozkaY, 0)}`);
      h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, `${mat.nazev}, plné díly`);
      h += box('Filament', `${fmt(od.metru, 1)} m`, `průměr 1,75 mm · ${fmt(V / 1000, 1)} cm³`);
      h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad, plné díly');
    }
    el.innerHTML = h;
    const radky = model.dily.concat(p.tisk.kalibrace ? model.kalibrace : []);
    $('kusovnik').innerHTML = `<table class="tabulka"><thead><tr><th>${o.vyr ? 'Díl k výrobě' : 'Díl k tisku'}</th><th class="c">Kusů</th><th class="c">Rozměr</th><th class="c">Objem</th></tr></thead><tbody>`
      + radky.map(d => { const b = G3D.obal(d.poz); return `<tr><td>${esc(d.nazev)}</td><td class="c">${d.kusu}</td><td class="c">${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}</td><td class="c">${fmt(d.objem / 1000, 2)} cm³</td></tr>`; }).join('')
      + navic().map(([t, n]) => `<tr><td colspan="3">+ ${esc(t)}</td><td class="c">${n} ks</td></tr>`).join('') + '</tbody></table>';
    const titul = { sestava: 'Sestava na stole', tisk: 'Díly k tisku', kalibrace: 'Kalibrační vzorek' }[stavZobr.rezim];
    karta.innerHTML = `<div class="titul">${titul}</div>${esc(N.rezim[p.rezim])} · 1 : ${fmt(p.sestaveni.pomer, 2)}<br>ramena <b>${fmt(o.L, 0)}</b> mm · <b>${dily.length}</b> dílů<br><b>${fmt(od.g, 0)}</b> g ${esc(mat.nazev)}`;
    $('vSit').innerHTML = model.dily.concat(model.kalibrace).map(d => { const k = KRAB.kontrolaSite(d.poz, d.idx), ok = k.uzavrena && d.teles === 1; return box('Síť – ' + esc(d.nazev), ok ? '✔ těsná' : '✖ chyba', `${k.trojuhelniku} trojúhelníků, objem ${fmt(d.objem / 1000, 2)} cm³`, ok ? 'ok-t' : 'chyba-t'); }).join('')
      + box('Stavba', `${model.cas} ms`, 'manifold-3d');
    const kr = p.tisk.krok;
    $('vKal').innerHTML = [1, 2, 3, 4, 5].map(i => box(`Otvor ${i}`, `vůle ${fmt(p.klouby.vule + (i - 3) * kr, 2)}`, `Ø ${fmt(o.dKloub + p.klouby.vule + (i - 3) * kr, 2)} mm`, i === 3 ? 'ok-t' : '')).join('');
  }

  /* ---------- výroba bez tiskárny ---------- */
  const nahStr = { i: 1 };
  function stranyNahledu() { return $('f_nahVykres').checked ? PANTO_SAB.vykresyDilu(app.p) : PANTO_SAB.stranky(app.p, app.p.vyroba.format); }
  function kresliNahledSablony() {
    const el = $('sablonaNahled');
    if (!o || !o.vyr) { el.innerHTML = ''; $('popStrana').textContent = ''; return; }
    if (el.closest('[hidden]')) return;
    const s = stranyNahledu();
    nahStr.i = Math.max(0, Math.min(nahStr.i, s.length - 1));
    el.innerHTML = PANTO_SAB.svgStrana(s[nahStr.i]);
    $('popStrana').textContent = `strana ${nahStr.i + 1} / ${s.length}`;
  }
  $('btnStrPred').addEventListener('click', () => { nahStr.i--; kresliNahledSablony(); });
  $('btnStrDal').addEventListener('click', () => { nahStr.i++; kresliNahledSablony(); });
  $('f_nahVykres').addEventListener('change', () => { nahStr.i = 0; kresliNahledSablony(); });
  document.querySelector('[data-zalozka="vyroba"]').addEventListener('click', () => setTimeout(kresliNahledSablony, 0));
  function vypisVyrobu() {
    const vyr = o && o.vyr;
    for (const id of ['vVyroba', 'tabSpoj', 'tabNarez', 'postup']) $(id).innerHTML = '';
    if (!vyr) { kresliNahledSablony(); return; }
    const sb = K.spojovaci(p, o), nar = K.narez(p, o), dily = PANTO_SAB.dilyPloche(p, o);
    const V = model ? model.dily.reduce((s, d) => s + d.objem, 0) : 0;
    let h = box('Materiál', esc(o.mat.nazev), `${fmt(o.w, 0)} × ${fmt(o.t, 1)} mm · ${fmt(o.mat.hustota, 2)} g/cm³ (typické – ověřit)`);
    h += box('Hmotnost dílů', model ? `${fmt(V / 1000 * o.mat.hustota, 0)} g` : '–', 'ramena, destička, špalík – bez šroubů');
    h += box('Otvory kloubů', `Ø ${fmt(o.dh, 1)}`, `${K.NAZVY.spoj[p.vyroba.spoj]} · tužka Ø ${fmt(o.dP, 1)}`);
    h += box('Šrouby', `${p.klouby.sroub} × ${sb.L1}`, `s nožkou / hrot × ${sb.L2} · kotva × ${sb.LO} · stoh ${fmt(sb.stoh, 1)} mm`);
    h += box('Nářez', nar.chyba ? '✖' : nar.desek ? `${nar.desek} × deska` : `${nar.kusy.length} × ${fmt(p.vyroba.polotovar, 0)} mm`, nar.chyba || nar.popis, nar.chyba ? 'chyba-t' : 'ok-t');
    h += box('Šablona', `${PANTO_SAB.stranky(p, p.vyroba.format).length} stran ${p.vyroba.format}`, 'tisk 100 %, kontrolní čtverec 100 mm');
    $('vVyroba').innerHTML = h;
    $('tabSpoj').innerHTML = '<thead><tr><th>Položka (DIN / ISO)</th><th>Kde</th><th class="c">Kusů</th></tr></thead><tbody>'
      + sb.polozky.map(x => `<tr><td>${esc(x.oznaceni)}<br><span class="napoveda">${esc(x.popis)}</span></td><td>${esc(x.kde)}</td><td class="c">${x.kusu}</td></tr>`).join('') + '</tbody>';
    $('tabNarez').innerHTML = nar.chyba ? `<tbody><tr><td class="chyba-t">${esc(nar.chyba)}</td></tr></tbody>`
      : `<thead><tr><th>${nar.desek ? 'Pruh' : 'Polotovar'}</th><th>Díly (délka mm)</th><th class="c">Zbytek</th></tr></thead><tbody>`
        + nar.kusy.map((b, i) => `<tr><td>${i + 1}</td><td>${b.dily.map(x => `rameno ${x.dil} (${fmt(x.delka, 1)})`).join(' + ')}</td><td class="c">${fmt(b.zbyva, 0)} mm</td></tr>`).join('')
        + `<tr><td colspan="3"><span class="napoveda">Prořez ${fmt(nar.prorez, 0)} mm. Kotevní destička ${fmt(o.destA, 0)} × ${fmt(o.destL, 0)} × ${fmt(o.tb, 1)} mm a špalík ${o.spalik.a} × ${o.spalik.a} × ${o.spalik.h} mm ze zbytku nebo zvlášť.</span></td></tr></tbody>`;
    $('postup').innerHTML = K.postup(p, o).map(x => `<li>${esc(x)}</li>`).join('');
    void dily;
    kresliNahledSablony();
  }
  async function sablonaPdf(vykresy) {
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const strany = vykresy ? PANTO_SAB.vykresyDilu(app.p) : PANTO_SAB.stranky(app.p, app.p.vyroba.format);
      const doc = PANTO_SAB.pdfStranky(window.jspdf.jsPDF, strany, { pismo, nazev: app.p.nazev || 'Pantograf' });
      app.stahni(doc.output('blob'), app.jmeno(vykresy ? '_vykresy_dilu.pdf' : `_sablona_${app.p.vyroba.format}.pdf`), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  for (const id of ['btnSablonaPdf', 'btnSablonaPdf2']) $(id).addEventListener('click', () => sablonaPdf(false));
  for (const id of ['btnVykresyPdf', 'btnVykresyPdf2']) $(id).addEventListener('click', () => sablonaPdf(true));
  for (const id of ['btnObrysySvg', 'btnObrysySvg2']) $(id).addEventListener('click', () => app.stahni(PANTO_SAB.svgObrysy(app.p), app.jmeno('_obrysy.svg'), 'image/svg+xml'));
  for (const id of ['btnObrysyDxf', 'btnObrysyDxf2']) $(id).addEventListener('click', () => app.stahni(PANTO_SAB.dxfObrysy(app.p), app.jmeno('_obrysy.dxf'), 'application/dxf'));

  /* ---------- mechanika a simulace ---------- */
  function vypisMechaniku() {
    const k = p.sestaveni.pomer, r = o.rozsahy.find(x => Math.abs(x.k - k) < 1e-9);
    const kl = K.kolinearita(p, o, o.sestav);
    let h = box('Kolinearita O–C–P', o.souhlas ? '✔ na přímce' : (kl.vzorku ? `odchylka ${fmt(kl.odchylka, 1)} mm` : 'nejde sestavit'), o.souhlas ? `odchylka ${fmt(kl.odchylka, 6)} mm · poměr ${fmt(kl.kmin, 4)}` : `poměr kolísá ${fmt(kl.kmin, 2)}–${fmt(kl.kmax, 2)}`, o.souhlas ? 'ok-t' : 'chyba-t');
    if (r && r.ok) {
      h += box('Úhel ramen θ', `${fmt(r.th0, 1)}–${fmt(r.th1, 1)}°`, 'bez srážek ramen, kotvy a nožek');
      h += box('Dosah konce ramene P', `${fmt(r.r0, 0)}–${fmt(r.r1, 0)} mm`, 'od středu kotvy');
      h += box('Dosah hrotu C', `${fmt(r.rC0, 0)}–${fmt(r.rC1, 0)} mm`, `= P / ${fmt(k, 2)}`);
      const u = K.umisteni(o.list[0], o.list[1], r.r0, r.r1);
      h += box('List na konci ramene', u.ok ? '✔ vejde se' : '✖ nevejde se', `${fmt(u.rad, 0)} × ${fmt(u.tan, 0)} mm od ${fmt(u.x0, 0)} mm, rezerva ${fmt(u.rezerva, 0)} mm`, u.ok ? 'ok-t' : 'mez-t');
      if (k > 1) h += box('Předloha a kopie', u.x0 + u.rad <= u.x0 * k + 1e-6 ? 'vedle sebe' : 'překrývají se', `bez překryvu od ${fmt(u.rad / (k - 1), 0)} mm od kotvy`);
    } else h += box('Úhel ramen θ', '✖ žádný', 'ramena se srazí v každé poloze', 'chyba-t');
    $('vMech').innerHTML = h;
    $('tabPomery').innerHTML = '<thead><tr><th>Poměr</th><th class="c">B, C r. 3</th><th class="c">A, C r. 4</th><th class="c">θ</th><th class="c">Dosah P</th><th class="c">Dosah C</th><th class="c">List</th></tr></thead><tbody>'
      + o.rozsahy.map(x => {
        const ok = x.ok && K.umisteni(o.list[0], o.list[1], x.r0, x.r1).ok;
        return `<tr><td>1 : ${fmt(x.k, 2)}</td><td class="c">${fmt(o.L / x.k, 1)}</td><td class="c">${fmt(o.L - o.L / x.k, 1)}</td><td class="c">${x.ok ? `${fmt(x.th0, 0)}–${fmt(x.th1, 0)}°` : '–'}</td>`
          + `<td class="c">${x.ok ? `${fmt(x.r0, 0)}–${fmt(x.r1, 0)}` : '–'}</td><td class="c">${x.ok ? `${fmt(x.rC0, 0)}–${fmt(x.rC1, 0)}` : '–'}</td><td class="c ${ok ? 'ok-t' : 'mez-t'}">${ok ? '✔' : '✖'}</td></tr>`;
      }).join('') + '</tbody>';
    spustSim();
  }
  /** Předloha v rámci listu u hrotu (zvětšení: list C, zmenšení: list P). */
  function predloha() {
    const id = $('f_vzor').value;
    if (id === 'vlastni') return sim.vlastni;
    return SI.vzor(id, sim.smer === 'zmensit' ? sim.R.P : sim.R.C, $('f_text').value);
  }
  function spustSim() {
    if (!o) return;
    zastavAnimaci();
    sim.R = SI.ramce(p, o, p.sestaveni.pomer);
    sim.tahy = predloha();
    sim.vysledek = SI.simuluj(p, o, o.sestav, sim.tahy, sim.smer, p.sestaveni.loket);
    sim.idx = sim.vysledek.snimky.length;
    kresliSim();
    const v = sim.vysledek, R = sim.smer === 'zmensit' ? sim.R.C : sim.R.P;
    $('vSim').innerHTML = box('Body předlohy', `${v.celkem - v.mimo} / ${v.celkem}`, v.mimo ? `${v.mimo} mimo dosah nebo se srážkou (červeně)` : 'celá předloha v dosahu', v.mimo ? 'mez-t' : 'ok-t')
      + box('Poměr kresby', v.pomer ? (v.pomer >= 1 ? `1 : ${fmt(v.pomer, 3)}` : `${fmt(1 / v.pomer, 3)} : 1`) : '–', 'změřený z úhlopříčky výsledku')
      + box('List s výsledkem', SI.popisRamce(R), sim.smer === 'zmensit' ? 'u hrotu C (tuha)' : 'na konci ramene P (tužka)');
  }
  const NS = 'http://www.w3.org/2000/svg';
  const n2 = x => (Math.round(x * 100) / 100).toString();
  const cara = t => t.map(([x, y]) => `${n2(x)},${n2(y)}`).join(' ');
  /** Mechanismus v poloze X jako SVG (souřadnice v mm, osa y nahoru – skupina je převrácená). */
  function mechSvg(X) {
    if (!X || !X.C) return '';
    const w = o.w, kon = o.konec, BAR = GE.BARVY;
    const tyc = (id, a, dir) => { const A = [a[0] + dir[0] * (kon[id][0] + w / 2), a[1] + dir[1] * (kon[id][0] + w / 2)], B = [a[0] + dir[0] * (kon[id][1] - w / 2), a[1] + dir[1] * (kon[id][1] - w / 2)]; return `<line class="tyc" x1="${n2(A[0])}" y1="${n2(A[1])}" x2="${n2(B[0])}" y2="${n2(B[1])}" stroke="${BAR[id]}" stroke-width="${n2(w)}"/>`; };
    let s = tyc(1, X.V, X.u) + tyc(4, X.B, X.u) + tyc(2, X.V, X.w) + tyc(3, X.A, X.w);
    s += `<line class="primka" x1="0" y1="0" x2="${n2(X.P[0])}" y2="${n2(X.P[1])}" vector-effect="non-scaling-stroke"/>`;
    for (const j of ['V', 'A', 'B']) s += `<circle class="kloub" cx="${n2(X[j][0])}" cy="${n2(X[j][1])}" r="${n2(o.dKloub * 0.8)}" vector-effect="non-scaling-stroke"/>`;
    s += `<circle class="kloub" cx="${n2(X.C[0])}" cy="${n2(X.C[1])}" r="${n2(o.Rk)}" vector-effect="non-scaling-stroke" style="fill:${BAR.hrot};fill-opacity:.55"/>`;
    s += `<circle class="kloub" cx="${n2(X.P[0])}" cy="${n2(X.P[1])}" r="${n2(o.Rcol)}" vector-effect="non-scaling-stroke" style="fill:${BAR.drzak};fill-opacity:.55"/>`;
    return s;
  }
  function kresliSim() {
    const el = $('simPlocha'), R = sim.R, rz = R.rozsah, k = p.sestaveni.pomer;
    // výřez: kotva, oba listy a mechanismus v polohách simulace (každý 8. snímek) s okrajem
    const bb = [-o.Rb, -o.Rb, o.Rb, o.Rb], roz = (x, y, r = 0) => { bb[0] = Math.min(bb[0], x - r); bb[1] = Math.min(bb[1], y - r); bb[2] = Math.max(bb[2], x + r); bb[3] = Math.max(bb[3], y + r); };
    for (const Q of [R.P, R.C]) { roz(Q.x0, Q.y0); roz(Q.x1, Q.y1); }
    const sn = sim.vysledek ? sim.vysledek.snimky : [];
    for (let i = 0; i < sn.length; i += 8) { const X = sn[i].X; if (X && X.C) for (const j of ['V', 'A', 'B', 'C', 'P']) roz(X[j][0], X[j][1], o.w); }
    const X0 = K.polohaTheta(o, o.sestav, stavZobr.theta * RAD, p.sestaveni.loket);
    if (X0.C) for (const j of ['V', 'A', 'B', 'C', 'P']) roz(X0[j][0], X0[j][1], o.w);
    const okr = 0.06 * Math.max(bb[2] - bb[0], bb[3] - bb[1]);
    const x0 = bb[0] - okr, x1 = bb[2] + okr, y0 = bb[1] - okr, y1 = bb[3] + okr;
    const kruhy = (a, b) => `M ${n2(b)} 0 A ${n2(b)} ${n2(b)} 0 1 0 ${n2(-b)} 0 A ${n2(b)} ${n2(b)} 0 1 0 ${n2(b)} 0 Z M ${n2(a)} 0 A ${n2(a)} ${n2(a)} 0 1 0 ${n2(-a)} 0 A ${n2(a)} ${n2(a)} 0 1 0 ${n2(a)} 0 Z`;
    const ob = Q => `<rect class="list" x="${n2(Q.x0)}" y="${n2(Q.y0)}" width="${n2(Q.x1 - Q.x0)}" height="${n2(Q.y1 - Q.y0)}" vector-effect="non-scaling-stroke"/>`;
    let g = '';
    if (rz.ok) g += `<path class="mez-p" fill-rule="evenodd" d="${kruhy(rz.r0, rz.r1)}" vector-effect="non-scaling-stroke"/><path class="mez-c" fill-rule="evenodd" d="${kruhy(rz.r0 / k, rz.r1 / k)}" vector-effect="non-scaling-stroke"/>`;
    g += ob(R.P) + ob(R.C);
    g += `<circle class="kotva" cx="0" cy="0" r="${n2(o.Rb)}" vector-effect="non-scaling-stroke"/>`;
    g += sim.tahy.map(t => `<polyline class="predloha" points="${cara(t)}" vector-effect="non-scaling-stroke"/>`).join('');
    g += '<g id="simVystup"></g><g id="simMimo"></g><g id="simMech"></g>';
    el.innerHTML = `<svg xmlns="${NS}" viewBox="${n2(x0)} ${n2(-y1)} ${n2(x1 - x0)} ${n2(y1 - y0)}" role="img" aria-label="Pantograf shora: dosah, listy, předloha a kresba"><g id="simSvet" transform="scale(1,-1)">${g}</g>`
      + `<text class="popis" x="${n2(x0 + okr * 0.4)}" y="${n2(-y1 + okr * 0.8)}" font-size="${n2((x1 - x0) * 0.022)}">1 : ${fmt(k, 2)} · ${sim.smer === 'zmensit' ? 'zmenšení' : 'zvětšení'}</text></svg>`;
    el.classList.toggle('kresli', sim.kresli);
    kresliPostup();
  }
  /** Výstup a mechanismus do snímku sim.idx. */
  function kresliPostup() {
    const v = sim.vysledek; if (!v) return;
    const gV = $('simVystup'), gM = $('simMimo'), gX = $('simMech'); if (!gV) return;
    const tahy = []; let akt = null;
    const mimo = [];
    for (let i = 0; i < Math.min(sim.idx, v.snimky.length); i++) {
      const s = v.snimky[i];
      if (s.ok) { if (!akt || (i && v.snimky[i - 1].tah !== s.tah)) { akt = []; tahy.push(akt); } akt.push(s.pero); }
      else { akt = null; if (mimo.length < 600) mimo.push(s.T); }
    }
    gV.innerHTML = tahy.filter(t => t.length > 1).map(t => `<polyline class="vystup" points="${cara(t)}" vector-effect="non-scaling-stroke"/>`).join('');
    const rr = (sim.R.rozsah.ok ? sim.R.rozsah.r1 : o.L) * 0.004;
    gM.innerHTML = mimo.map(T => `<circle class="mimo" cx="${n2(T[0])}" cy="${n2(T[1])}" r="${n2(rr)}"/>`).join('');
    const s = v.snimky[Math.min(sim.idx, v.snimky.length) - 1];
    const X = s && s.X && s.X.C ? s.X : K.polohaTheta(o, o.sestav, stavZobr.theta * RAD, p.sestaveni.loket);
    gX.innerHTML = mechSvg(X);
  }
  function zastavAnimaci() {
    if (sim.anim) cancelAnimationFrame(sim.anim);
    sim.anim = 0;
    for (const id of ['btnAnim', 'btnSimPrehrat']) { const b = $(id); b.setAttribute('aria-pressed', 'false'); }
    $('btnAnim').textContent = '▶'; $('btnSimPrehrat').textContent = '▶ Přehrát kreslení';
  }
  function prehraj() {
    if (sim.anim) { zastavAnimaci(); return; }
    if (!sim.vysledek || !sim.vysledek.snimky.length) spustSim();
    const v = sim.vysledek; if (!v.snimky.length) return;
    sim.idx = 0;
    for (const id of ['btnAnim', 'btnSimPrehrat']) $(id).setAttribute('aria-pressed', 'true');
    $('btnAnim').textContent = '⏸'; $('btnSimPrehrat').textContent = '⏸ Zastavit';
    const krokSn = Math.max(2, Math.round(v.snimky.length / 600));
    let posl = 0;
    const krok = t => {
      sim.anim = requestAnimationFrame(krok);
      if (t - posl < 33) return;
      posl = t;
      sim.idx = Math.min(v.snimky.length, sim.idx + krokSn);
      kresliPostup();
      const s = v.snimky[sim.idx - 1];
      if (s && s.X && s.X.C) pohni3d(s.X);
      if (sim.idx >= v.snimky.length) zastavAnimaci();
    };
    sim.anim = requestAnimationFrame(krok);
  }
  $('btnAnim').addEventListener('click', prehraj);
  $('btnSimPrehrat').addEventListener('click', prehraj);
  document.addEventListener('visibilitychange', () => { if (document.hidden) zastavAnimaci(); });
  $('f_vzor').addEventListener('change', () => { $('poleText').hidden = $('f_vzor').value !== 'text'; spustSim(); });
  $('f_text').addEventListener('change', () => spustSim());
  $('btnSmazat').addEventListener('click', () => { sim.vlastni = []; $('f_vzor').value = 'vlastni'; $('poleText').hidden = true; spustSim(); });
  $('btnKreslit').addEventListener('click', () => {
    sim.kresli = !sim.kresli;
    $('btnKreslit').setAttribute('aria-pressed', String(sim.kresli)); $('btnKreslit').classList.toggle('zapnuto', sim.kresli);
    if (sim.kresli && $('f_vzor').value !== 'vlastni') { sim.vlastni = []; $('f_vzor').value = 'vlastni'; $('poleText').hidden = true; spustSim(); }
    $('simPlocha').classList.toggle('kresli', sim.kresli);
  });
  /** Kreslení myší / prstem do simulace (souřadnice ve světě, mm). */
  let tah = null;
  const bodSvet = e => {
    const g = $('simSvet'); if (!g) return null;
    const m = g.getScreenCTM(); if (!m) return null;
    const pt = g.ownerSVGElement.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const q = pt.matrixTransform(m.inverse());
    return [q.x, q.y];
  };
  $('simPlocha').addEventListener('pointerdown', e => {
    if (!sim.kresli) return;
    const b = bodSvet(e); if (!b) return;
    e.preventDefault(); zastavAnimaci();
    tah = [b]; sim.vlastni.push(tah);
    $('simPlocha').setPointerCapture(e.pointerId);
  });
  $('simPlocha').addEventListener('pointermove', e => {
    if (!tah) return;
    const b = bodSvet(e); if (!b) return;
    const a = tah[tah.length - 1];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.8) return;
    tah.push(b);
    const g = $('simSvet');
    let pl = g.querySelector('polyline.kresleny');
    if (!pl) { pl = document.createElementNS(NS, 'polyline'); pl.setAttribute('class', 'predloha kresleny'); pl.setAttribute('vector-effect', 'non-scaling-stroke'); g.appendChild(pl); }
    pl.setAttribute('points', cara(tah));
  });
  const konecTahu = () => { if (!tah) return; if (tah.length < 2) sim.vlastni.pop(); tah = null; spustSim(); };
  $('simPlocha').addEventListener('pointerup', konecTahu);
  $('simPlocha').addEventListener('pointercancel', konecTahu);
  /** Import SVG: geometrické prvky navzorkované přes getPointAtLength, skoky = zvednutí hrotu; vepíše se do listu u hrotu. */
  $('btnSvgPredloha').addEventListener('click', () => $('souborSvg').click());
  $('souborSvg').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const text = await f.text();
      const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
      const koren = doc.documentElement;
      if (!koren || koren.nodeName.toLowerCase() !== 'svg') throw new Error('soubor není SVG');
      koren.querySelectorAll('script, foreignObject').forEach(x => x.remove());
      const obal = document.createElement('div');
      obal.style.cssText = 'position:absolute;left:-10000px;top:0;width:1000px;height:1000px;visibility:hidden';
      obal.appendChild(document.importNode(koren, true));
      document.body.appendChild(obal);
      const tahy = [];
      try {
        for (const el of obal.querySelectorAll('path, line, polyline, polygon, rect, circle, ellipse')) {
          if (typeof el.getTotalLength !== 'function') continue;
          const L = el.getTotalLength(); if (!(L > 0)) continue;
          const n = Math.min(3000, Math.max(8, Math.ceil(L / 0.5))), krok = L / n, m = el.getCTM();
          let akt = null, pred = null;
          for (let i = 0; i <= n; i++) {
            let q = el.getPointAtLength(i * krok);
            if (m) q = q.matrixTransform(m);
            const b = [q.x, -q.y];
            if (!pred || Math.hypot(b[0] - pred[0], b[1] - pred[1]) > 4 * krok * (m ? Math.hypot(m.a, m.b) : 1)) { akt = []; tahy.push(akt); }
            akt.push(b); pred = b;
          }
        }
      } finally { obal.remove(); }
      const ok = tahy.filter(t => t.length > 1);
      if (!ok.length) throw new Error('v SVG nejsou žádné čáry ani obrysy');
      sim.vlastni = SI.vepis(ok, sim.smer === 'zmensit' ? sim.R.P : sim.R.C, 0.85);
      $('f_vzor').value = 'vlastni'; $('poleText').hidden = true;
      spustSim();
    } catch (x) { Dialog.chyba('SVG se nepodařilo načíst: ' + (x && x.message || x)); }
  });
  function vysledekTahy() {
    const v = sim.vysledek; if (!v || !v.vystup.length) { Dialog.chyba('Simulace zatím nic nenakreslila – zvolte předlohu v dosahu hrotu.'); return null; }
    return { tahy: v.vystup, R: sim.smer === 'zmensit' ? sim.R.C : sim.R.P };
  }
  const vysledekSvg = () => { const r = vysledekTahy(); if (r) app.stahni(SI.svgTahu(r.tahy, r.R, `Pantograf 1 : ${fmt(p.sestaveni.pomer, 2)}`), app.jmeno('_kresba.svg'), 'image/svg+xml'); };
  async function vysledekPdf() {
    const r = vysledekTahy(); if (!r) return;
    try { if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.'); app.stahni(SI.pdfTahu(window.jspdf.jsPDF, r.tahy, r.R, app.p.nazev).output('blob'), app.jmeno('_kresba.pdf'), 'application/pdf'); }
    catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  for (const id of ['btnVysledekSvg', 'btnVysledekSvg2']) $(id).addEventListener('click', vysledekSvg);
  for (const id of ['btnVysledekPdf', 'btnVysledekPdf2']) $(id).addEventListener('click', vysledekPdf);

  /* ---------- 3D náhled ---------- */
  const smerSestavy = () => (p.rezim === 'zvetseni' ? 'zvetsit' : p.rezim === 'zmenseni' ? 'zmensit' : sim.smer);
  const polohaTed = () => K.polohaTheta(o, o.sestav, stavZobr.theta * RAD, p.sestaveni.loket);
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    $('rezUhel').hidden = stavZobr.rezim !== 'sestava';
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim, sirka = Math.max(p.tisk.podlozkaX, 200);
    if (r === 'tisk') nahled.nastav(G3D.tiskoveRozlozeni(dilyKTisku(), 1, 6, sirka), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(G3D.tiskoveRozlozeni(model.kalibrace, 1, 5, 160), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else {
      let X = polohaTed();
      if (!X.C) X = K.polohaTheta(o, K.zapojeniK(o, p.sestaveni.pomer), stavZobr.theta * RAD, p.sestaveni.loket);
      nahled.nastav(GE.sestava(model, p, X, smerSestavy()), { novyPohled });
    }
    $('legPrevisy').hidden = !((r === 'tisk' || r === 'kalibrace') && nahled.stav.previsy);
  }
  /** Jen nové polohy dílů (posuvník, přehrávání). */
  function pohni3d(X) {
    if (!model || stavZobr.rezim !== 'sestava' || !X || !X.C) return;
    nahled.pohni(GE.sestava(model, p, X, smerSestavy()).map(d => d.mat), false);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', predchozi = stavZobr.rezim;
    stavZobr.rezim = r;
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); if (!(r === 'kalibrace' && model && !model.kalibrace.length)) return; }
    if (r === 'kalibrace' && model && !model.kalibrace.length) { prepocitej(); return; }
    zobraz(predchozi !== r);
    if (model) vypisVysledky();
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));
  $('rozsahUhel').addEventListener('input', e => {
    stavZobr.theta = Number(e.target.value); popisUhlu();
    const X = polohaTed(); pohni3d(X);
    if (!sim.anim && $('simMech')) $('simMech').innerHTML = mechSvg(X);
  });
  $('rozsahUhel').addEventListener('change', e => { const v = Number(e.target.value); app.zmen(q => { q.sestaveni.uhel = v; }); });

  /* ---------- nabídky, export ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_pantograf_gui', pohled: j => nahled.pohled(j) });
  for (const v of K.PREDVOLBY) {
    const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
    b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
    b.addEventListener('click', () => {
      if (v.akce === 'kalibrace') { app.zmen(q => { q.tisk.kalibrace = true; }); app.naplnFormular(); nastavRezim('kalibrace'); TrubkyGui.otevriZalozku('tisk'); return; }
      const q = K.predvolba(v.id);
      q.tisk = K.kopie(app.p.tisk);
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
    if (druh === 'stl') app.stahni(KRAB.stlBinarni(kusy(dilyKTisku()), 'pantograf - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(dilyKTisku()), app.p.nazev || 'Pantograf'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  /** Díly zvlášť – každý jedinečný díl jednou (počet kusů v názvu). */
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model) return;
    for (const d of model.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">${d.kusu > 1 ? `tiskněte ${d.kusu}×` : 'jen tento díl'}</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(kusy([d]), 'pantograf - ' + d.jmeno), app.jmeno('_' + d.jmeno + (d.kusu > 1 ? `_${d.kusu}x` : '') + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  document.querySelectorAll('[data-export]').forEach(b => b.addEventListener('click', () => {
    if (!lzeExport()) return;
    const co = b.dataset.export;
    if (co === 'kalibrace') {
      if (!model.kalibrace.length) {
        try { model = GE.postav(wasm, app.p, { kalibrace: true }); klicModelu = ''; } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); return; }
      }
      app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.kalibrace, 1, 5, 200), 'pantograf - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
    } else if (co === 'sestava') {
      const d = GE.sestava(model, p, polohaTed(), smerSestavy()).filter(x => !x.nahled && !x.jenNahled).map(GE.presun);
      app.stahni(KRAB.stlBinarni(d, 'pantograf - sestava (vizualizace)'), app.jmeno('_sestava.stl'), 'model/stl');
    }
  }));

  /* ---------- výkres ---------- */
  function metaVykresu() {
    const q = app.p, d = new Date();
    const radky = [
      ['Režim', N.rezim[q.rezim]], ['Poměry 1 : k', o.k.map(x => fmt(x, 2)).join('; ')],
      ['Délka ramen V–O = V–P', `${fmt(o.L, 1)} mm`], ['Rameno šířka × tloušťka', `${fmt(o.w, 1)} × ${fmt(o.t, 1)} mm`],
      ['Výška nad papírem', `${fmt(o.h, 1)} mm`], ['Klouby', q.klouby.typ === 'zacvak' ? `čep Ø ${fmt(o.dKloub, 1)}, otvor Ø ${fmt(o.dh, 2)}` : `šroub ${q.klouby.sroub}, otvor Ø ${fmt(o.dh, 2)}`],
      ['Otvory C / O / P', `Ø ${fmt(o.dC, 2)} / ${fmt(o.dO, 2)} / ${fmt(o.dP, 2)}`], ['Kotva', `${N.kotva[q.kotva.typ]}, Ø ${fmt(q.kotva.prumer, 0)}`],
      ['Materiál', K.MATERIALY[q.tisk.material].nazev],
    ];
    const kus = model ? model.dily.map(x => [x.nazev, `${x.kusu} ks`]).concat(navic().map(([t, n]) => [t, `${n} ks`])) : [];
    return { radky, kusovnik: kus, nazev: q.nazev, datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, popis: K.popis(q) };
  }
  const vykresTed = () => PANTO_VYK.vykres(app.p, metaVykresu());
  function kresliVykres() { $('vykresObsah').innerHTML = PANTO_VYK.svg(vykresTed()); }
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
  async function pdf() {
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = PANTO_VYK.pdf(window.jspdf.jsPDF, vykresTed(), { pismo, nazev: app.p.nazev || 'Pantograf' });
      app.stahni(doc.output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const svgVykres = () => app.stahni(PANTO_VYK.svg(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml');
  $('btnVykres').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  for (const id of ['btnVykresSvg', 'btnVykresSvg2']) $(id).addEventListener('click', svgVykres);
  for (const id of ['btnVykresPdf', 'btnVykresPdf2']) $(id).addEventListener('click', pdf);
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => kresliVykres());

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
  window.PANTO_UI = { get p() { return app.p; }, get model() { return model; }, get o() { return o; }, sim, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim, stavZobr, spustSim, prehraj };
})();
