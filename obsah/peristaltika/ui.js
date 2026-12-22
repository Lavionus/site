/* Peristaltické čerpadlo – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (dlaždice pohonu, výběr hadičky, schéma shora, průtok s grafem, kalibrace, montáž, výkres, animace rotoru).
   Náhled = PERI_NAHLED. Režimy: sestava, rozlozena, tisk, kalibrace. */
/* global I18N, PERI, PERI_STAVBA, PERI_VYK, PERI_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const K = PERI, $ = id => document.getElementById(id), fmt = K.fmt;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const tr = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  let p, o = null, q = null, wasm = null, model = null, chybaStavby = '', chybaJadra = '';
  const stavZobr = { rezim: 'sestava', kontext: true, toci: false, uhel: 0 };
  const nejlepe = {};
  const nahled = PERI_NAHLED.vytvorNahled($('platno'));

  const app = G3D.aplikace({
    typ: 'peristaltika', nazev: 'Peristaltické čerpadlo', klic: 'webapp_peristaltika', soubor: 'peristalticke_cerpadlo', diry: true,
    normalizuj: K.normalizuj, vychozi: () => K.predvolba('zaklad'),
    ulozProjekt: K.ulozProjekt, nactiProjekt: K.nactiProjekt, popis: K.popis,
    viditelnost: () => viditelnost(), prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Peristaltické čerpadlo'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', t: 'tKontext', o: 'btnToc' },
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  const moznosti = (id, obj) => { $(id).innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join(''); };
  moznosti('f_tisk_material', Object.fromEntries(Object.entries(K.MATERIALY).map(([k, m]) => [k, m.nazev])));
  moznosti('f_hadicka_hmota', Object.fromEntries(Object.entries(K.HMOTY).map(([k, m]) => [k, m.nazev])));
  moznosti('f_kladka_lozisko', Object.fromEntries(Object.entries(K.LOZISKA).map(([k, l]) => [k, `${k} (${l.d} × ${l.D} × ${l.B})`])));
  $('volbaHadicky').innerHTML = K.HADICKY.map(h => `<option value="${h.id}">${fmt(h.d, 1)} × ${fmt(h.d + 2 * h.s, 1)} mm</option>`).join('') + '<option value="vlastni">vlastní rozměr</option>';
  $('volbaHadicky').addEventListener('change', e => {
    const h = K.HADICKY.find(x => x.id === e.target.value);
    if (h) app.zmen(a => { a.hadicka.vnitrni = h.d; a.hadicka.stena = h.s; }); else $('f_hadicka_vnitrni').focus();
    app.naplnFormular();
  });
  // jiný materiál hadičky → jeho obvyklá tvrdost
  $('f_hadicka_hmota').addEventListener('change', () => setTimeout(() => {
    const s = K.HMOTY[app.p.hadicka.hmota].shore;
    if (s !== app.p.hadicka.shore) { app.zmen(a => { a.hadicka.shore = s; }); app.naplnFormular(); }
  }, 0));
  $('paletaPohonu').innerHTML = Object.entries(K.MOTORY).map(([k, m]) => `<button type="button" data-dlazdice="${k}" aria-pressed="false"><span>${esc(m.nazev)}</span><span>${esc(m.popis)}</span></button>`).join('');
  document.querySelectorAll('#paletaPohonu button').forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.dlazdice;
    app.zmen(a => { a.pohon = id; const m = K.motorZTabulky(id); if (m) a.motor = m; });
    app.naplnFormular();
    if (id === 'vlastni') { const d = document.querySelector('[data-oddil="motor"]'); if (d) d.open = true; $('f_motor_hridel').focus(); }
  }));

  const ukaz = (sel, h) => document.querySelectorAll(sel).forEach(el => { el.hidden = !h; });
  function viditelnost() {
    p = app.p; o = K.odvozene(p); q = K.prutok(p, o);
    const m = p.motor, k = p.kladka, krok = K.MOTORY[p.pohon].krok;
    ukaz('[data-motor]', !o.rucni); ukaz('[data-klicka]', o.rucni); ukaz('[data-krok-motor]', krok);
    ukaz('[data-tvar]', m.tvar === 'D'); ukaz('[data-sroubym]', m.vzor !== 'bez'); ukaz('[data-kruh]', m.vzor === 'kruh');
    ukaz('[data-loz]', k.druh !== 'tistena'); ukaz('[data-prum]', k.druh !== 'lozisko'); ukaz('[data-tist]', k.druh === 'tistena');
    ukaz('[data-plast]', k.druh === 'plast'); ukaz('[data-cep]', k.druh === 'tistena' || o.rucni);
    ukaz('[data-viko]', p.viko.druh !== 'zadne'); ukaz('[data-nozky]', o.nozky);
    document.querySelectorAll('#paletaPohonu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.pohon)));
    $('volbaHadicky').value = K.hadickaId(p.hadicka) || 'vlastni';
    $('nap_hadicka').textContent = `Vnější průměr ${fmt(o.D, 1)} mm. Zmáčknutá se roztáhne na šířku ${fmt(o.b, 1)} mm. ${tr(K.HMOTY[p.hadicka.hmota].nazev)}: ${tr(K.HMOTY[p.hadicka.hmota].pozn)}.`;
    if (!o.rucni) $('nap_motor').textContent = ['nema17', 'nema14', 'nema23'].includes(p.pohon) ? 'Příruba je normovaná, délka a ploška hřídele se liší – změřte je.' : 'Typické rozměry (12/2026) – výrobci se liší, změřte svůj motor.';
    else $('nap_klicka').textContent = `Rameno ${fmt(o.rameno, 0)} mm, na rukojeť je potřeba tlačit asi ${fmt(q.silaRuky, 0)} N. Rotor se točí na šroubu M6 pevně utaženém ve dně.`;
    $('nap_kladky').textContent = o.L ? `${o.N} × kladka Ø ${fmt(2 * o.r, 1)} mm, na každé ${o.nl} ${o.nl === 1 ? 'ložisko' : o.nl < 5 ? 'ložiska' : 'ložisek'}: šířka ${fmt(o.hr, 1)} mm (potřeba ${fmt(o.b, 1)} mm).`
      : `${o.N} × kladka Ø ${fmt(2 * o.r, 1)} × ${fmt(o.hr, 1)} mm (potřeba šířka ${fmt(o.b, 1)} mm).`;
    $('nap_draha').textContent = `Mezi kladkou a stěnou zůstane ${fmt(o.g, 2)} mm, dvě stěny hadičky mají ${fmt(2 * o.s, 1)} mm. Dráha ${fmt(o.A * 180 / Math.PI, 0)}°, kladky jsou od sebe ${fmt(360 / o.N, 0)}°.`;
    $('nap_skrin').textContent = `Skříň ${fmt(2 * o.X, 1)} × ${fmt(o.DD, 1)} × ${fmt(o.zb, 1)} mm, dno ${fmt(o.dno, 1)} mm.${o.stavak ? ' Drážkou vpředu se také utahuje stavěcí šroub rotoru.' : ''}`;
    $('nap_viko').textContent = o.viko === 'zadne' ? 'Bez víka může hadička vylézt nahoru.' : o.viko === 'plne' ? `Plné víko je vysoké ${fmt(o.tv, 1)} mm, aby se pod něj vešel rotor s maticemi.` : 'Okénkem je vidět rotor. Pro výměnu hadičky víko odšroubujte.';
    $('nap_uchyt').textContent = !o.priruba ? 'Čerpadlo drží jen na motoru.' : `Příruba má 4 otvory Ø ${fmt(o.usiD, 1)} mm s roztečí ${fmt(2 * o.usiX, 1)} × ${fmt(2 * (o.usiY - 6), 1)} mm.${o.rucni ? '' : ' Motor je pod ní, do desky je pro něj potřeba výřez.'}`;
    $('nap_rotor').textContent = `Osy kladek jsou ${fmt(o.Rc, 1)} mm od středu, mezi kladkami zbývá ${fmt(o.mezeraKladek, 1)} mm. Kotouče stahují šrouby kladek.`;
    kresliSchema();
  }

  /* ---------- schéma shora ---------- */
  function kresliSchema() {
    const n = x => x.toFixed(2), B = K.profilHadicky(o, stavZobr.uhel, { krok: 1.2, presah: 6 });
    const vne = B.map(b => b.P), dov = B.map(b => [b.P[0] + b.n[0] * b.h, b.P[1] + b.n[1] * b.h]);
    const cesta = b => b.map((v, i) => (i ? 'L' : 'M') + n(v[0]) + ' ' + n(-v[1])).join('');
    const x0 = -o.X - 4, y0 = -o.yb - 9, w = 2 * o.X + 8, h = 9 + o.DD + 6 + 1.0 * Math.max(3.2, w / 21) + 12;
    const sv = $('schema'); sv.setAttribute('viewBox', `${n(x0)} ${n(y0)} ${n(w)} ${n(h)}`);
    const pis = Math.max(3.2, w / 21);
    const T = (x, y, t, a = 'middle') => `<text x="${n(x)}" y="${n(y)}" text-anchor="${a}" style="font-size:${n(pis)}px">${esc(t)}</text>`;
    const c = Math.cos(o.beta), s = Math.sin(o.beta), kon = o.tF;
    const PP = (st, t, qq) => [st * (o.Rt * c - t * s - qq * c), -o.Rt * s - t * c + qq * s];
    const L0 = PP(-1, 0, 0), R0 = PP(1, 0, 0), vel = o.A > Math.PI ? 1 : 0;
    const prostor = `M${n(PP(-1, kon, 0)[0])} ${n(-PP(-1, kon, 0)[1])}L${n(L0[0])} ${n(-L0[1])}A${n(o.Rt)} ${n(o.Rt)} 0 ${vel} 1 ${n(R0[0])} ${n(-R0[1])}L${n(PP(1, kon, 0)[0])} ${n(-PP(1, kon, 0)[1])}`
      + `L${n(PP(1, kon, o.Wk)[0])} ${n(-PP(1, kon, o.Wk)[1])}L${n(PP(1, o.t0, o.Wk)[0])} ${n(-PP(1, o.t0, o.Wk)[1])}A${n(o.Rf)} ${n(o.Rf)} 0 0 1 ${n(PP(-1, o.t0, o.Wk)[0])} ${n(-PP(-1, o.t0, o.Wk)[1])}L${n(PP(-1, kon, o.Wk)[0])} ${n(-PP(-1, kon, o.Wk)[1])}Z`;
    const kl = K.kladkyV(o, stavZobr.uhel).map(([x, y]) => `<circle class="kladka" cx="${n(x)}" cy="${n(-y)}" r="${n(o.r)}"/>`).join('');
    const xk = o.Rh * c - o.tF * s, yk = -o.yf + 6 + pis;
    sv.innerHTML = `<rect class="skrin" x="${n(-o.X)}" y="${n(-o.yb)}" width="${n(2 * o.X)}" height="${n(o.DD)}" rx="5"/><path class="prostor" d="${prostor}"/>`
      + `<path class="had" d="${cesta(vne)}${cesta(dov.slice().reverse()).replace('M', 'L')}Z"/>${kl}<circle class="osa" r="${n(o.Rc)}"/>`
      + `<path class="kota" d="M0 0L${n(o.Rt * 0.707)} ${n(-o.Rt * 0.707)}"/>` + T(0, pis * 1.6, `R ${fmt(o.Rt, 1)}`)
      + `<path class="kota" d="M${n(-o.X)} ${n(-o.yb - 2.5)}H${n(o.X)}M${n(-o.X)} ${n(-o.yb - 4)}v3M${n(o.X)} ${n(-o.yb - 4)}v3"/>` + T(0, -o.yb - 3.6, `${fmt(2 * o.X, 1)} mm`)
      + T(-xk, yk + 1, tr('sání')) + T(xk, yk + 1, tr('výtlak'))
      + `<path class="kota" d="M${n(-xk)} ${n(yk + 8)}v${n(-5.5)}m-1.2 1.6l1.2 -1.6l1.2 1.6M${n(xk)} ${n(yk + 2.5)}v5.5m-1.2 -1.6l1.2 1.6l1.2 -1.6"/>`;
  }

  /* ---------- přepočet ---------- */
  function prepocitej() {
    p = app.p;
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = K.kontroly(p);
    o = K.odvozene(p); q = K.prutok(p, o);
    model = null; chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    if (wasm) {
      try { model = K.postav(wasm, p, { kalibrace: stavZobr.rezim === 'kalibrace' }); H = H.concat(PERI_STAVBA.kontrolyModelu(p, model)); }
      catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby: chyby ? '' : chybaStavby, boxy: ['boxHadicka', 'boxSkrin'] });
    $('btnOpravVse').hidden = !H.some(h => h.oprava && h.uroven !== 'info');
    souhrny(); vypisVysledky(); vypisPrutok(); vypisKalibraci(); vypisMontaz(); vypisTisk(); vypisKusovnik(); exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }
  $('btnOpravVse').addEventListener('click', () => {
    const r = K.opravVse(app.p);
    if (!r.kroky.length) { Dialog.info('Automaticky tu nejde nic opravit – upravte označená pole ručně.'); return; }
    app.nahrad(r.p);
    Dialog.info(`Opraveno: ${r.kroky.map(tr).join(', ')}.${r.zbyva.length ? ` ${tr('Zbývá zkontrolovat')}: ${r.zbyva.length}.` : ''}`);
  });

  /* ---------- souhrny, výsledky ---------- */
  const S = (id, t, z = true) => TrubkyGui.souhrn('s_' + id, t, z);
  function souhrny() {
    const m = p.motor;
    S('hadicka', `${K.nazevHadicky(p.hadicka)} · ${tr(K.HMOTY[p.hadicka.hmota].nazev)}`);
    S('motor', `${tr(K.MOTORY[p.pohon].nazev)} · Ø ${fmt(m.hridel, 2)} mm`); S('klicka', `${fmt(o.rameno || 0, 0)} mm`);
    S('kladky', `${o.N} × Ø ${fmt(2 * o.r, 1)} mm · ${tr(K.NAZVY.kladka[p.kladka.druh])}`);
    S('draha', `R ${fmt(o.Rt, 1)} mm · ${fmt(p.draha.prit, 0)} %`);
    S('skrin', `${fmt(2 * o.X, 0)} × ${fmt(o.DD, 0)} × ${fmt(o.zb, 0)} mm`); S('viko', tr(K.NAZVY.viko[o.viko]), o.viko !== 'zadne');
    S('uchyt', tr(K.NAZVY.uchyt[p.skrin.uchyt]), o.priruba); S('rotor', `Ø ${fmt(2 * o.Rd, 1)} mm`);
    S('vule', [!o.rucni && fmt(p.vule.hridel, 2), p.kladka.druh === 'plast' && fmt(p.vule.lozisko, 2), (o.rucni || !o.L) && fmt(p.vule.cep, 2)].filter(Boolean).join(' / ') + ' mm');
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  const cas = m => (m < 60 ? m + ' min' : fmt(m / 60, 1) + ' h');
  const cislo = x => (!Number.isFinite(x) ? '–' : fmt(x, x < 1 ? 3 : x < 100 ? 2 : 0));
  function vypisVysledky() {
    let h = box('Průtok', `${cislo(q.prutok)} ml/min`, `při ${fmt(p.vypocet.otacky, 1)} ot/min`);
    h += box('Objem na otáčku', `${cislo(q.ml)} ml`, q.kalibrovano ? 'podle vašeho měření' : 'výpočet, ověřte odměrkou');
    if (K.MOTORY[p.pohon].krok) h += box('Kroků na mililitr', cislo(q.krokuNaMl), `${fmt(q.krokuNaOt, 0)} kroků na otáčku`);
    h += box('Potřebný moment', `≈ ${fmt(q.M / 1000, 2)} N·m`, o.rucni ? `asi ${fmt(q.silaRuky, 0)} N na rukojeti` : `motor má ${fmt(p.motor.moment / 1000, 2)} N·m – hrubý odhad`, !o.rucni && q.podil > 0.6 ? 'mez-t' : '');
    h += box('Kladky', `${o.N} × Ø ${fmt(2 * o.r, 1)} mm`, `${K.NAZVY.kladka[p.kladka.druh]}, šířka ${fmt(o.hr, 1)} mm`);
    h += box('Mezera u kladky', `${fmt(o.g, 2)} mm`, `přitlačení ${fmt(p.draha.prit, 0)} %`);
    h += box('Rozměry čerpadla', `${fmt(o.W, 0)} × ${fmt(o.DD, 0)} × ${fmt(o.vyskaCelkem, 0)} mm`, o.rucni ? 'i s kličkou na výšku' : 'bez motoru');
    if (model) {
      const mat = K.MATERIALY[p.tisk.material], od = K.odhadSlicer(model.dily, p), V = model.dily.reduce((s, d) => s + d.objem * d.ks, 0) * p.tisk.sady;
      h += box('Objem plastu', `${fmt(V / 1000, 1)} cm³`, `dílů: ${od.kusu}`);
      h += box('Hmotnost', `${fmt(od.g, 0)} g`, `${mat.nazev}, výplň ${fmt(p.tisk.vypln, 0)} %`);
      h += box('Filament', `${fmt(od.metru, 1)} m`, 'průměr 1,75 mm'); h += box('Doba tisku', `≈ ${cas(od.minut)}`, 'hrubý odhad');
    } else h += box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', esc(chybaStavby));
    $('vVysledky').innerHTML = h;
    $('karta3d').innerHTML = `<div class="titul">${esc(tr(K.MOTORY[p.pohon].nazev))}</div><span>${esc(tr('hadička'))}</span> <b>${K.nazevHadicky(p.hadicka)}</b><br><span>${esc(tr('průtok'))}</span> <b>${cislo(q.prutok)}</b> ml/min · <b>${cislo(q.ml)}</b> ml/ot`;
    if (model) {
      const kont = model.dily.concat(model.kalibrace).map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx), r: G3D.rozborTisku(d, p.tisk.uhel) }));
      $('vSit').innerHTML = kont.map(({ d, k, r }) => box(d.nazev, k.uzavrena && d.teles === 1 ? '✔ těsná síť' : '✖ netěsná', `${k.trojuhelniku} trojúhelníků · převis ${fmt(r.previs, 1)} mm²`, k.uzavrena && d.teles === 1 && r.previs < 1 ? 'ok-t' : 'chyba-t')).join('') + box('Stavba', `${model.cas} ms`, 'manifold-3d');
    } else $('vSit').innerHTML = '';
  }

  /* ---------- průtok a pohon ---------- */
  function vypisPrutok() {
    const v = p.vypocet, krok = K.MOTORY[p.pohon].krok, rv = Math.max(...q.prubeh) / q.stredni * 100, rn = Math.min(...q.prubeh) / q.stredni * 100;
    let h = box('Průtok', `${cislo(q.prutok)} ml/min`, `${fmt(v.otacky, 1)} ot/min × ${cislo(q.ml)} ml`);
    h += box(`Pro ${fmt(v.prutok, 1)} ml/min`, `${cislo(q.otackyPro)} ot/min`, krok ? `${cislo(q.otackyPro * q.krokuNaOt / 60)} kroků za sekundu` : 'nastavit otáčky motoru', q.otackyPro > 200 ? 'chyba-t' : 'ok-t');
    h += box(`Dávka ${fmt(v.davka, 2)} ml`, `${cislo(q.davkaOt)} ot`, `${krok ? `${cislo(q.davkaKroku)} kroků, ` : ''}${cislo(q.davkaCas)} s`);
    h += box('Objem na otáčku', `${cislo(q.ml)} ml`, q.kalibrovano ? `změřeno (výpočet ${cislo(q.mlVypocet)} ml)` : `hadička ${cislo(q.Vteor / 1000)} ml − kladky ${cislo(o.N * q.Vkladky / 1000)} ml`);
    if (krok) h += box('Kroků na mililitr', cislo(q.krokuNaMl), `${fmt(q.krokuNaOt, 0)} mikrokroků na otáčku`);
    h += box('Pulzy', `${o.N} na otáčku`, `při ${fmt(v.otacky, 0)} ot/min ${fmt(o.N * v.otacky / 60, 1)} za sekundu, po ${cislo(q.ml / o.N)} ml`);
    h += box('Moment', `≈ ${fmt(q.M / 1000, 2)} N·m`, `z toho tlak kapaliny ${fmt(q.Mtlak / 600, 2)} N·m – hrubý odhad`, !o.rucni && q.podil > 0.6 ? 'mez-t' : '');
    h += box(o.rucni ? 'Síla na rukojeti' : 'Vytížení motoru', o.rucni ? `≈ ${fmt(q.silaRuky, 0)} N` : `≈ ${fmt(q.podil * 100, 0)} %`, o.rucni ? `rameno ${fmt(o.rameno, 0)} mm` : 'zdravé je do 60 %', !o.rucni && q.podil > 0.6 ? 'mez-t' : '');
    h += box('Tlak výtlaku', `${fmt(q.tlak * 10, 2)} bar`, `${fmt(v.vyska, 1)} m vodního sloupce`);
    $('vPrutok').innerHTML = h;
    // graf za jednu otáčku
    const M = q.prubeh.length, W = 560, x0 = 44, x1 = W - 10, y0 = 150, y1 = 14, ymx = Math.max(130, rv * 1.05), ymn = Math.min(0, rn * 1.05);
    const Y = y => y0 - (y - ymn) / (ymx - ymn) * (y0 - y1), X = a => x0 + a / 360 * (x1 - x0), pts = [];
    for (let i = 0; i <= 360; i += 1) pts.push(`${X(i).toFixed(1)},${Y(q.prubeh[Math.floor((i % (360 / o.N)) / (360 / o.N) * M)] / q.stredni * 100).toFixed(1)}`);
    let g = '';
    for (const y of [0, 50, 100]) g += `<line class="mr" x1="${x0}" x2="${x1}" y1="${Y(y).toFixed(1)}" y2="${Y(y).toFixed(1)}"/><text x="${x0 - 6}" y="${(Y(y) + 4).toFixed(1)}" text-anchor="end">${y} %</text>`;
    for (const a of [0, 90, 180, 270, 360]) g += `<text x="${X(a).toFixed(1)}" y="${y0 + 16}" text-anchor="${a === 360 ? 'end' : 'middle'}">${a}°</text>`;
    g += `<line class="pr" x1="${x0}" x2="${x1}" y1="${Y(100).toFixed(1)}" y2="${Y(100).toFixed(1)}"/><polyline class="kr" points="${pts.join(' ')}"/>`
      + `<text x="${(x0 + x1) / 2}" y="${y0 + 34}" text-anchor="middle">${esc(tr('natočení rotoru (100 % = průměrný průtok)'))}</text>`;
    $('graf').innerHTML = g;
    $('nap_graf').textContent = `Propad nastane pokaždé, když kladka hadičku pouští a ta se vrací do kulata: průtok na výstupu kolísá mezi ${fmt(rn, 0)} a ${fmt(rv, 0)} % průměru. Pružná hadička za čerpadlem pulzy ve skutečnosti zmírní.${q.zpet ? ' Na okamžik může kapalina i couvnout.' : ''}`;
    const ml = K.mlZMereni(v);
    $('nap_mereni').textContent = q.kalibrovano ? `Počítá se s naměřenými ${cislo(q.ml)} ml na otáčku${krok ? ` a ${cislo(q.krokuNaMl)} kroky na mililitr` : ''}.` : ml > 0 ? `Vychází ${cislo(ml)} ml na otáčku (výpočet ${cislo(q.mlVypocet)} ml).` : 'Zatím se počítá s vypočteným objemem.';
    $('btnMereni').disabled = !(ml > 0); $('btnMereniZrus').disabled = !q.kalibrovano;
  }
  $('btnMereni').addEventListener('click', () => { const ml = K.mlZMereni(app.p.vypocet); if (ml > 0) { app.zmen(a => { a.vypocet.mlNaOt = ml; }); app.naplnFormular(); } });
  $('btnMereniZrus').addEventListener('click', () => { app.zmen(a => { a.vypocet.mlNaOt = 0; }); app.naplnFormular(); });

  /* ---------- kalibrace ---------- */
  function vypisKalibraci() {
    const el = $('kalRady');
    el.innerHTML = K.kalibrace(p).map(r => {
      const nej = nejlepe[r.id] || 0, j = r.id === 'draha' ? '%' : 'mm', ted = fmt(K.vezmi(p, r.pole), 2);
      const stav = nej ? `nyní ${ted} ${j} → ${fmt(r.hodnoty[nej - 1], 2)} ${j}` : `nyní ${ted} ${j}`;
      return `<div class="kal-rada" data-rada="${r.id}"><h4>${esc(tr(r.nazev))}</h4><div class="napoveda">${esc(tr(r.navod))}</div>`
        + `<div class="hodnoty">${r.hodnoty.map((x, i) => `<span class="${nej === i + 1 ? 'vybrano' : ''}">${i + 1}: ${fmt(x, 2)}</span>`).join('')}<span>${esc(tr(r.jednotka))}</span></div>`
        + `<div class="radek"><label>${esc(tr('Nejlépe sedí č.'))} <select data-kalr="${r.id}" aria-label="${esc(tr('Nejlépe sedí'))} – ${esc(tr(r.nazev))}"><option value="0">–</option>${r.hodnoty.map((_, i) => `<option value="${i + 1}"${nej === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>`
        + `<button type="button" class="tl" data-kalp="${r.id}"${nej ? '' : ' disabled'}>✔ ${esc(tr('Použít'))}</button><span class="napoveda">${esc(stav)}</span></div></div>`;
    }).join('');
    el.querySelectorAll('[data-kalr]').forEach(s => s.addEventListener('change', () => { nejlepe[s.dataset.kalr] = Number(s.value); vypisKalibraci(); }));
    el.querySelectorAll('[data-kalp]').forEach(b => b.addEventListener('click', () => {
      const r = K.kalibrace(app.p).find(x => x.id === b.dataset.kalp), i = nejlepe[r.id];
      if (!i) return;
      nejlepe[r.id] = 0;
      app.zmen(a => K.poloz(a, r.pole, r.hodnoty[i - 1])); app.naplnFormular(); vypisKalibraci();
      Dialog.info(`Nastaveno ${fmt(r.hodnoty[i - 1], 2)} ${r.id === 'draha' ? '%' : 'mm'} (vzorek č. ${i}). Vrátíte to tlačítkem Zpět.`);
    }));
  }

  /* ---------- montáž, tisk, kusovník ---------- */
  function vypisMontaz() {
    const k = [];
    if (o.L) k.push(p.kladka.druh === 'plast' ? `Do každého pláště zamáčkněte ${o.nl} × ložisko ${p.kladka.lozisko}, od strany bez lemu.` : `Na každou osu patří ${o.nl} × ložisko ${p.kladka.lozisko} na sebe.`);
    else k.push('Otvory v tištěných kladkách namažte vazelínou, na šroubu se musí volně točit.');
    if (!o.rucni) k.push('Do kapsy v rotoru vložte matici M3 a zboku našroubujte stavěcí šroub, zatím jen kousek.');
    k.push(o.rucni ? `Zespodu rotoru prostrčte šrouby ${o.M} × ${o.Los} a nasaďte kladky. Kličku nasaďte až po víku.` : `Zespodu rotoru prostrčte šrouby ${o.M} × ${o.Los}, nasaďte kladky a horní kotouč a utáhněte samojistné matice. Kladky se mají dál lehce točit.`);
    if (!o.rucni) {
      if (o.otvoryM.length) k.push(`Motor přišroubujte ke dnu skříně zevnitř (${p.motor.sroub} × ${o.LmotorM}, hlavy se schovají). Později už se k nim nedostanete.`);
      k.push('Rotor nasaďte na hřídel tak, aby se nedotýkal dna, natočte stavěcí šroub k drážce vpředu a utáhněte ho skrz ni proti plošce hřídele.');
    } else {
      k.push(`Zespodu skříně prostrčte šroub M6 × ${o.LosaM6} a uvnitř ho pevně utáhněte maticí M6. Na něj nasaďte rotor.`);
    }
    k.push('Konec hadičky zatlačte do levého přívodu. Rotorem pomalu otáčejte a hadičku postupně vtlačujte shora mezi rotor a stěnu, kladky si ji přitáhnou. Druhý konec zatlačte do pravého přívodu.');
    if (o.tv) k.push(`Přišroubujte víko (4 × M3 × ${o.LvikoM3})${p.viko.spoj === 'vlozka' ? ', závitové vložky předtím zatavte do skříně' : ', šrouby si v plastu vyříznou závit – utahujte s citem'}.`);
    if (o.rucni) k.push('Nasaďte kličku na osy kladek, utáhněte jejich matice a nahoru na osu M6 dejte samojistnou matici tak, aby se rotor točil bez vůle. Rukojeť přišroubujte šroubem M5 × 40, matici jen lehce.');
    if (p.hadicka.zarazka) k.push('Na hadičku těsně před skříní nacvakněte zarážky.');
    if (o.nozky) k.push('Nožky přišroubujte k přírubě zezadu, vývody hadičky míří dolů.');
    $('montaz').innerHTML = `<h4>Složení</h4><ol class="postup">${k.map(x => `<li>${esc(x)}</li>`).join('')}</ol><h4 style="margin-top:10px">Výměna hadičky</h4><ol class="postup">`
      + ['Vypusťte hadičku a odpojte motor od napájení.', o.tv ? (o.rucni ? 'Sundejte kličku a pak víko.' : 'Odšroubujte víko.') : 'Uvolněte konce hadičky.', 'Vytáhněte konec hadičky z přívodu a otáčením rotoru ji vyveďte ven. Rotor zůstává na místě.', 'Novou hadičku vložte stejně jako při složení a pusťte naprázdno zkoušku, jestli nikde neteče.'].map(x => `<li>${esc(x)}</li>`).join('') + '</ol>';
  }
  function vypisTisk() {
    let h = box('Skříň na podložce', `${fmt(o.W, 0)} × ${fmt(o.DD, 0)} mm`, o.vejde ? `vejde se na ${fmt(p.tisk.podlozkaX, 0)} × ${fmt(p.tisk.podlozkaY, 0)} mm` : 'nevejde se – viz Kontrola', o.vejde ? 'ok-t' : 'chyba-t');
    if (model) {
      const pr = model.dily.map(d => G3D.rozborTisku(d, p.tisk.uhel)), prev = pr.reduce((s, x) => s + x.previs, 0);
      h += box('Převisy', prev < 1 ? 'žádné' : `${fmt(prev, 0)} mm²`, `nad ${fmt(p.tisk.uhel, 0)}° od svislice`, prev < 1 ? 'ok-t' : 'mez-t');
      h += box('Tištěných dílů', String(model.dily.reduce((s, d) => s + d.ks, 0) * p.tisk.sady), 'bez podpor');
    }
    $('vTisk').innerHTML = h;
  }
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    $('kusovnik').innerHTML = '<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th>Pozn.</th></tr></thead><tbody>'
      + K.kusovnik(p, model).map(x => `<tr class="${x.druh}"><td>${esc(x.nazev)}</td><td class="c">${x.ks}</td><td>${esc(x.pozn)}</td></tr>`).join('') + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl, 🛒 = nakupovaná položka.</p>';
  }

  /* ---------- náhled a animace ---------- */
  const vsechny = dily => dily.flatMap(d => Array.from({ length: d.ks || 1 }, (_, i) => (d.ks > 1 ? Object.assign({}, d, { nazev: `${d.nazev} ${i + 1}` }) : d)));
  const kusy = () => G3D.tiskoveRozlozeni(vsechny(model.dily), app.p.tisk.sady, 6, app.p.tisk.podlozkaX);
  function zajistiKalibraci() {
    if (model && !model.kalibrace.length) { try { model.kalibrace = K.postav(wasm, app.p, { kalibrace: true, kontext: false }).kalibrace; } catch (e) { Dialog.chyba('Kalibrační vzorky nelze sestavit: ' + (e && e.message || e)); return false; } }
    return !!model;
  }
  function zobraz(novyPohled) {
    const r = stavZobr.rezim;
    document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === r)));
    if (!model) { nahled.nastav(null); return; }
    nahled.stav.uhel = stavZobr.uhel; nahled.stav.vybuch = r === 'rozlozena' ? 1 : 0;
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(model.kalibrace.length ? G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 200) : null, { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else nahled.nastav(model.sestava.filter(d => !d.kontext || stavZobr.kontext), { novyPohled, hadicka: stavZobr.kontext ? u => K.hadickaSit(o, u) : null, barvaHadicky: K.BARVY.hadicka, stoj: o.nozky });
    $('legPrevisy').hidden = !((r === 'tisk' || r === 'kalibrace') && nahled.stav.previsy);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if (r === 'kalibrace') zajistiKalibraci();
    if (r !== 'sestava' && stavZobr.toci) toc(false);
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
  }
  document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));
  $('btnKalNahled').addEventListener('click', () => nastavRezim('kalibrace'));
  let casPred = 0;
  function snimek(t) {
    if (!stavZobr.toci) return;
    const dt = Math.min(0.06, (t - casPred) / 1000 || 0); casPred = t;
    // v náhledu nejvýš 20 ot/min, ať je pohyb vidět; po směru hodinových ručiček (sání vlevo)
    stavZobr.uhel = (stavZobr.uhel - dt * Math.min(20, app.p.vypocet.otacky) * 2 * Math.PI / 60) % (2 * Math.PI);
    nahled.natoc(stavZobr.uhel); kresliSchema();
    requestAnimationFrame(snimek);
  }
  function toc(h) {
    stavZobr.toci = h;
    $('btnToc').setAttribute('aria-pressed', String(h)); $('btnToc').textContent = h ? '⏸ Zastavit' : '▶ Točit';
    if (h) { if (stavZobr.rezim !== 'sestava') { nastavRezim('sestava'); } casPred = performance.now(); requestAnimationFrame(snimek); }
  }
  $('btnToc').addEventListener('click', () => toc(!stavZobr.toci));

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_peristaltika_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of K.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => { const n = K.predvolba(v.id); n.tisk = K.kopie(app.p.tisk); app.nahrad(n); zobraz(true); nahled.pohled('iso'); });
      $('seznamPredvoleb').appendChild(b);
    }
  }

  /* ---------- export ---------- */
  function lzeExport() { if (!model) { Dialog.chyba(chybaStavby || 'Geometrické jádro se ještě načítá.'); return false; } return true; }
  function exportVse(co) {
    if (!lzeExport()) return;
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'peristalticke cerpadlo - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Peristaltické čerpadlo'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model) return;
    for (const d of model.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">${d.ks > 1 ? `${d.ks} ks` : 'jen tento díl'}</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(vsechny([d]), app.p.tisk.sady, 6, app.p.tisk.podlozkaX), 'peristalticke cerpadlo - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  function exportKalibrace() {
    if (!lzeExport() || !zajistiKalibraci()) return;
    app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 200), 'peristalticke cerpadlo - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
  }
  $('btnKalibrace').addEventListener('click', exportKalibrace); $('btnKalibrace2').addEventListener('click', exportKalibrace);

  /* ---------- výkres ---------- */
  function vykresTed() {
    const d = new Date();
    let pohledy = [];
    if (wasm) { try { pohledy = K.postav(wasm, app.p, { pohledy: true }).pohledy; } catch (e) { /* výkres bez pohledů */ } }
    return PERI_VYK.vykres(app.p, K.odvozene(app.p), { datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, pohledy, kusovnik: model ? K.kusovnik(app.p, model).map(x => [x.nazev, x.ks]) : [],
      hmotnost: model ? K.odhadSlicer(model.dily, app.p).g : 0, material: K.MATERIALY[app.p.tisk.material].nazev });
  }
  function kresliVykres() { $('vykresNahled').innerHTML = PERI_VYK.svg(vykresTed()); }
  let pismoSlib = null;
  function nactiPismo() {
    const jm = 'LiberationSans-Regular.ttf';
    if (window.FONTY_JS && window.FONTY_JS[jm]) return Promise.resolve(window.FONTY_JS[jm]);
    if (!pismoSlib) pismoSlib = new Promise(ok => {
      const s = document.createElement('script'); s.src = 'stitky_panely/fonty/' + jm + '.js';
      s.onload = () => ok((window.FONTY_JS || {})[jm] || null); s.onerror = () => { pismoSlib = null; ok(null); };
      document.head.appendChild(s);
    });
    return pismoSlib;
  }
  async function vykresPdf() {
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      app.stahni(PERI_VYK.pdf(window.jspdf.jsPDF, vykresTed(), { pismo, nazev: app.p.nazev || 'Peristaltické čerpadlo' }).output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => app.stahni(PERI_VYK.svg(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml');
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
    if (h) { stavZobr.rezim = 'tisk'; if (stavZobr.toci) toc(false); }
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
  window.PERI_UI = { get p() { return app.p; }, get model() { return model; }, prepocitej, nahled, app, nastavRezim, toc, vykresTed, natoc: u => { stavZobr.uhel = u; nahled.natoc(u); kresliSchema(); } };
})();
