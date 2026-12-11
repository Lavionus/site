/* Vymačkávač tuby – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro vymačkávač zvláštní: druh a tvar (dlaždice), databáze tub, viditelnost polí, souhrny, výsledky,
   úspora a síly, kalibrace s „Nejlépe sedí č.“ → Použít, kusovník, výkres, export). Náhled = KNOF_NAHLED.
   Režimy náhledu: sestava (díly s tubou), díly, tisk (na podložce), kalibrace (vzorky). */
/* global I18N, VYTU, VYTU_STAVBA, VYTU_VYK, KNOF_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = VYTU.fmt, N = VYTU.NAZVY;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const tr = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  let p, o = null, wasm = null, model = null, chybaStavby = '', chybaJadra = '';
  const stavZobr = { rezim: 'sestava', kontext: true };
  const nejlepe = {};   // vybraná čísla kalibrace podle řady (jen v prohlížeči)
  const nahled = KNOF_NAHLED.vytvorNahled($('platno'), { drzPohled: true });

  const app = G3D.aplikace({
    typ: 'vymackavac_tuby', nazev: 'Vymačkávač tuby', klic: 'webapp_vymackavac_tuby', soubor: 'vymackavac',
    normalizuj: VYTU.normalizuj, vychozi: () => VYTU.predvolba('pasta75'),
    ulozProjekt: VYTU.ulozProjekt, nactiProjekt: VYTU.nactiProjekt, popis: VYTU.popis,
    poNaplneni: q => {
      const t = VYTU.TUBY.find(x => x.id === q.tuba.model && Math.abs(x.W - q.tuba.sirka) < 0.01 && Math.abs(x.t - q.tuba.tloustka) < 0.01);
      $('f_db').value = t ? t.id : 'vlastni';
    },
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Vymačkávač'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', t: 'tKontext' },
    diry: true,
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  const moznosti = (sel, obj) => { sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join(''); };
  moznosti($('f_material'), Object.fromEntries(Object.entries(VYTU.MATERIALY).map(([k, m]) => [k, m.nazev])));
  moznosti($('f_tm'), Object.fromEntries(Object.entries(VYTU.MATERIALY_TUBY).map(([k, m]) => [k, m.nazev])));
  moznosti($('f_vb'), Object.fromEntries(Object.entries(VYTU.BARVY).map(([k, m]) => [k, m.nazev])));
  {
    const sk = {};
    for (const t of VYTU.TUBY) (sk[t.sk] = sk[t.sk] || []).push(t);
    $('f_db').innerHTML = Object.entries(sk).map(([s, a]) => `<optgroup label="${esc(tr(s))}">${a.map(t => `<option value="${t.id}">${esc(tr(t.nazev))} – ${fmt(t.W, 0)} × ${fmt(t.t, 2)} mm</option>`).join('')}</optgroup>`).join('')
      + '<option value="vlastni">vlastní rozměry</option>';
    $('dbDatum').textContent = `typické rozměry ${VYTU.AKTUALIZACE} – ověřit měřením`;
  }
  $('f_db').addEventListener('change', e => {
    const t = VYTU.tubaZDb(e.target.value);
    if (!t) return;
    app.zmen(q => { q.tuba = t; const m = VYTU.MATERIALY_TUBY[t.material]; q.sterbina.vule = m.vule; q.lis.vule = m.vuleLis; });
    app.naplnFormular();
  });
  // druh (dlaždice) a tvar spony
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    app.zmen(q => { q.druh = b.dataset.dlazdice; });
    app.naplnFormular();
    if (stavZobr.rezim === 'kalibrace') nastavRezim('sestava');
    nahled.pohled('iso');
  }));
  document.querySelectorAll('#paletaTvaru button').forEach(b => b.addEventListener('click', () => { app.zmen(q => { q.spona.tvar = b.dataset.tvar; }); app.naplnFormular(); }));

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    o = VYTU.odvozene(p);
    const dr = p.druh;
    document.querySelectorAll('[data-druh],[data-doplnek],[data-osa],[data-klika],[data-text],[data-tvar-p],[data-hrany],[data-hrany-dole]').forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.druh && !seznam(d.druh).includes(dr)) vid = false;
      if (d.doplnek && d.doplnek !== p.spona.doplnek) vid = false;
      if (d.osa && d.osa !== p.lis.osa) vid = false;
      if (d.klika && !o.ls.klika) vid = false;
      if (d.text && !p.text.pouzit) vid = false;
      if (d.tvarP && !seznam(d.tvarP).includes(p.spona.tvar)) vid = false;
      if (d.hrany && p.hrany.druh === 'zadne') vid = false;
      if (d.hranyDole && p.hrany.spodni !== 'vlastni') vid = false;
      el.hidden = !vid;
    });
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === dr)));
    document.querySelectorAll('#paletaTvaru button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tvar === p.spona.tvar)));
    const tb = p.tuba, mt = VYTU.MATERIALY_TUBY[tb.material];
    $('napTuba').textContent = `${mt.nazev}: ${mt.pruzeni}. Doporučená vůle štěrbiny ${fmt(mt.vule, 1)} mm, lisu ${fmt(mt.vuleLis, 2)} mm.`;
    $('napSterbina').textContent = dr === 'klic'
      ? `Vidlice klíče ${fmt(o.Ls, 1)} × ${fmt(o.gk, 2)} mm – projde i zális (${fmt(tb.tloustkaZalisu, 2)} mm).`
      : `Štěrbina ${fmt(o.Ls, 1)} × ${fmt(o.g, 2)} mm (tuba ${fmt(tb.tloustka, 2)} + vůle ${fmt(p.sterbina.vule, 2)}); rty sražené 45° – tuba se neprořízne.`;
    $('napDrzak').textContent = `Lůžko ${fmt(o.dr.s + 2 * p.drzak.vule, 2)} mm, vstup ${fmt(o.dr.e, 2)} mm – čep přes vrcholy ${fmt(2 * o.dr.Rp, 2)} mm zaklapne o ${fmt(p.drzak.presah, 2)} mm. Plná role Ø ${fmt(2 * o.role.rMax, 0)} mm.`;
    $('napLis').textContent = p.lis.osa === 'tistena' ? `Mezera mezi válečky ${fmt(o.ls.gl, 2)} mm, díry os Ø ${fmt(2 * o.ls.rh, 2)} mm, osa šestihran ${fmt(p.lis.osaS, 1)} mm.`
      : `Mezera mezi válečky ${fmt(o.ls.gl, 2)} mm, díry os Ø ${fmt(2 * o.ls.rh, 2)} mm, šroub nebo hřebík ${fmt(o.ls.dOsy, 1)} × ${fmt(o.ls.sroubL, 0)} mm.`;
    const tx = VYTU.textPro(p);
    const mi = fmt(Math.max(0, tx.mista), 0), mv = fmt(tx.maxVyska, 1);
    $('napText').textContent = !p.text.pouzit ? ''
      : dr === 'spona' ? `Na horní ploše čelisti – místo ${mi} mm, písmo nejvýš ${mv} mm. Velká písmena bez diakritiky a číslice.`
        : dr === 'lis' ? `Na základně před válečky – místo ${mi} mm, písmo nejvýš ${mv} mm. Velká písmena bez diakritiky a číslice.`
          : `Na rukojeti klíče – místo ${mi} mm, písmo nejvýš ${mv} mm. Velká písmena bez diakritiky a číslice.`;
    kresliTubu();
  }
  /** Schéma: tuba naplocho (šířka × tloušťka) a štěrbina kolem ní, zvětšená tloušťka. */
  function kresliTubu() {
    const sv = $('tubaSchema'), W = p.tuba.sirka, L = p.druh === 'lis' ? o.ls.Lv : o.Ls;
    const g = p.druh === 'lis' ? o.ls.gl : p.druh === 'klic' ? o.gk : o.g, t = p.tuba.tloustka;
    const sx = 260 / Math.max(L, W), sy = 20;   // tloušťku zvětšit, jinak by nebyla vidět
    const cx = 150, cy = 30, n = x => x.toFixed(1);
    const popis = p.druh === 'lis' ? `válečky ${fmt(L, 1)} mm, mezera ${fmt(g, 2)} mm · tuba ${fmt(W, 1)} × ${fmt(t, 2)} mm (tloušťka zvětšená)`
      : `štěrbina ${fmt(L, 1)} × ${fmt(g, 2)} mm · tuba ${fmt(W, 1)} × ${fmt(t, 2)} mm (tloušťka zvětšená)`;
    sv.innerHTML = `<rect class="sterb" x="${n(cx - L * sx / 2)}" y="${n(cy - g * sy / 2)}" width="${n(L * sx)}" height="${n(g * sy)}" rx="2"/>`
      + `<rect class="tel" x="${n(cx - W * sx / 2)}" y="${n(cy - t * sy / 2)}" width="${n(W * sx)}" height="${n(t * sy)}" rx="${n(t * sy / 2)}"/>`
      + `<text x="${cx}" y="62" text-anchor="middle">${esc(tr(popis))}</text>`;
  }

  /* ---------- přepočet ---------- */
  function prepocitej() {
    p = app.p;
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = VYTU.kontroly(p);
    o = VYTU.odvozene(p);
    model = null; chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    if (wasm) {
      try {
        model = VYTU.postav(wasm, p, { kalibrace: stavZobr.rezim === 'kalibrace' });
        H = H.concat(VYTU_STAVBA.kontrolyModelu(p, model));
      } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby: chyby ? '' : chybaStavby, boxy: ['boxTuba', 'boxProvedeni'] });
    souhrny(); vypisVysledky(); vypisUsporu(); vypisKalibraci(); vypisTisk(); vypisKusovnik(); exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }

  /* ---------- souhrny a výsledky ---------- */
  function souhrny() {
    const tb = p.tuba, t = VYTU.TUBY.find(x => x.id === tb.model);
    TrubkyGui.souhrn('sTuba', `${t && Math.abs(t.W - tb.sirka) < 0.01 ? `${t.ml} ml · ` : ''}${fmt(tb.sirka, 0)} × ${fmt(tb.tloustka, 2)} mm`, true);
    TrubkyGui.souhrn('sSterbina', p.druh === 'klic' ? `${fmt(o.gk, 2)} mm` : `${fmt(o.Ls, 0)} × ${fmt(o.g, 2)} mm`, true);
    TrubkyGui.souhrn('sSpona', [tr(N.tvar[p.spona.tvar]), tr(N.vstup[p.spona.vstup]), p.spona.doplnek !== 'zadny' ? tr(N.doplnek[p.spona.doplnek]) : ''].filter(Boolean).join(' · '), true);
    TrubkyGui.souhrn('sKlic', `${tr(N.rukojet[p.klic.rukojet])} · Ø ${fmt(p.klic.d, 1)} mm`, true);
    TrubkyGui.souhrn('sDrzak', `ramena ${fmt(p.drzak.rameno, 0)} mm · šestihran ${fmt(p.drzak.sestihran, 1)}`, true);
    TrubkyGui.souhrn('sLis', `Ø ${fmt(p.lis.valecD, 0)} · ${tr('mezera')} ${fmt(o.ls.gl, 2)} mm` + (o.ls.klika ? ' · ' + tr('klika') : ''), true);
    const hs = p.hrany.spodni, hz = p.hrany.druh === 'zadne';
    TrubkyGui.souhrn('sHrany', tr(N.hrany[p.hrany.druh]) + (hz ? '' : ` ${fmt(p.hrany.r, 1)} mm`)
      + (hs === 'stejna' ? (hz ? '' : ' · ' + tr('obě strany')) : hs === 'vlastni' && p.hrany.dole > 0.05 ? ` · ${tr('dole')} ${fmt(p.hrany.dole, 1)} mm` : ` · ${tr('dole ostrá')}`), !hz || hs === 'vlastni');
    TrubkyGui.souhrn('sText', tr(VYTU.BARVY[p.vzhled.barva].nazev) + (p.text.pouzit && p.text.obsah ? ` · „${VYTU.textPro(p).obsah}“` : ''), p.text.pouzit);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  const cas = m => (m < 60 ? m + ' min' : fmt(m / 60, 1) + ' h');
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d'), tb = p.tuba;
    let h = box('Druh', N.druh[p.druh], `${fmt(tb.sirka, 1)} × ${fmt(tb.tloustka, 2)} mm naplocho`);
    if (p.druh === 'spona' || p.druh === 'drzak') h += box('Štěrbina', `${fmt(o.Ls, 1)} × ${fmt(o.g, 2)} mm`, `tuba ${fmt(tb.tloustka, 2)} + vůle ${fmt(p.sterbina.vule, 2)} mm`);
    if (p.druh === 'klic' || p.druh === 'drzak') h += box(p.druh === 'klic' ? 'Vidlice' : 'Okénko klíče', `${fmt(o.Ls, 1)} × ${fmt(o.gk, 2)} mm`, `projde zális ${fmt(tb.tloustkaZalisu, 2)} mm`);
    if (p.druh === 'klic' || p.druh === 'drzak') h += box('Plná role', `Ø ${fmt(2 * o.role.rMax, 0)} mm`, `asi ${fmt(o.role.otacek, 1)} otáček`);
    if (p.druh === 'drzak') h += box('Zaklapnutí', `${fmt(p.drzak.presah, 2)} mm`, `čep ${fmt(2 * o.dr.Rp, 2)} přes vrcholy, vstup ${fmt(o.dr.e, 2)} mm`);
    if (p.druh === 'lis') h += box('Mezera válečků', `${fmt(o.ls.gl, 2)} mm`, `válečky Ø ${fmt(p.lis.valecD, 1)} × ${fmt(o.ls.Lv, 1)} mm`);
    if (model) {
      const mat = VYTU.MATERIALY[p.tisk.material];
      const V = model.dily.reduce((s, d) => s + d.objem, 0) * p.tisk.kusu, od = VYTU.odhadSlicer(model.dily, p);
      const b = model.dily.map(d => G3D.obal(d.poz)).map(q => `${fmt(q[3] - q[0], 0)} × ${fmt(q[4] - q[1], 0)} × ${fmt(q[5] - q[2], 0)}`);
      h += box('Rozměry dílů', b[0] + ' mm', model.dily.length > 1 ? esc(tr(model.dily[0].nazev)) + ` (+ ${model.dily.length - 1})` : 'v tiskové poloze');
      h += box('Objem', `${fmt(V / 1000, 1)} cm³`, `počet dílů: ${model.dily.length * p.tisk.kusu}`);
      h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, `${mat.nazev}, výplň ${fmt(p.tisk.vypln, 0)} % · plný ${fmt(od.gPlny, 0)} g`);
      h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
      h += box('Doba tisku', `≈ ${cas(od.minut)}`, 'hrubý odhad');
    } else h += box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', esc(chybaStavby));
    el.innerHTML = h;
    const r1 = p.druh === 'lis' ? `<span>mezera</span> <b>${fmt(o.ls.gl, 2)}</b> mm` : `<span>štěrbina</span> <b>${fmt(o.Ls, 1)} × ${fmt(p.druh === 'klic' ? o.gk : o.g, 2)}</b> mm`;
    karta.innerHTML = `<div class="titul">${esc(N.druh[p.druh])}</div>${r1}<br><span>tuba</span> <b>${fmt(tb.sirka, 0)} × ${fmt(tb.tloustka, 2)}</b> mm`;
    if (model) {
      const kont = model.dily.concat(model.kalibrace).map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx), r: G3D.rozborTisku(d, p.tisk.uhel) }));
      $('vSit').innerHTML = kont.map(({ d, k: s, r }) => box(d.nazev, s.uzavrena && d.teles === 1 ? '✔ těsná síť' : '✖ netěsná', `${s.trojuhelniku} trojúhelníků · převis ${fmt(r.previs, 1)} mm² · na podložce ${fmt(VYTU_STAVBA.plochaNaPodlozce(d), 0)} mm²`, s.uzavrena && d.teles === 1 && r.previs < 1 ? 'ok-t' : 'chyba-t')).join('')
        + box('Stavba', `${model.cas} ms`, 'manifold-3d');
    } else $('vSit').innerHTML = '';
  }
  function vypisUsporu() {
    const f = VYTU.fyzika(p), el = $('vUspora');
    let h = box('Zbytek po ruce', `${fmt(f.zbRuka * 100, 0)} %`, `≈ ${fmt(f.Vruka / 1000, 1)} ml (vrstva ${fmt(p.usetri.rucne, 1)} mm)`);
    h += box('Zbytek s vymačkávačem', `${fmt(f.zbZar * 100, 0)} %`, `≈ ${fmt(f.Vzar / 1000, 1)} ml (vrstva ${fmt(f.vrstva, 2)} mm + rameno ${fmt(f.Vhlava / 1000, 1)} ml)`, 'ok-t');
    h += box('Ušetří na tubě', `${fmt(f.mlUspora, 1)} ml`, `≈ ${fmt(f.kcTuba, 1)} Kč`);
    h += box('Ušetří za rok', `≈ ${fmt(f.kcRok, 0)} Kč`, `${fmt(p.usetri.rocne, 0)} tub ročně`);
    if (f.Fzac !== undefined) {
      h += box('Síla na rukojeti', `${fmt(f.Fzac, 1)}–${fmt(f.Fkon, 1)} N`, `rameno ${fmt(f.rameno, 0)} mm, poloměr role od ${fmt(o.role.r0, 1)} do ${fmt(f.rMax, 1)} mm`);
      h += box('Moment', `${fmt(f.Mzac * 1000, 0)}–${fmt(f.Mkon * 1000, 0)} N·mm`, `asi ${fmt(f.otacek, 1)} otáček na celou tubu`);
    } else if (f.posuv !== undefined) {
      h += box('Posuv na otáčku', `${fmt(f.posuv, 0)} mm`, `${fmt(f.otacek, 1)} otáček na celou tubu`);
      h += f.prevod ? box('Převod kliky', `${fmt(f.prevod, 1)} : 1`, `na knoflíku ≈ ${fmt(f.Fklika, 1)} N`) : box('Bez kliky', `${fmt(f.Fprsty, 0)} N`, 'na obvodu válečku (prsty)');
    } else h += box('Posun spony', `≈ ${fmt(f.Fposun, 0)} N`, 'táhnete tubu, nebo tlačíte sponu');
    el.innerHTML = h;
  }

  /* ---------- kalibrace ---------- */
  function vypisKalibraci() {
    const R = VYTU.kalibrace(p), el = $('kalRady');
    el.innerHTML = R.map(r => {
      const nej = nejlepe[r.id] || 0;
      const akt = VYTU.vezmi(p, r.pole);
      const presah = r.pole === 'drzak.presah', nove = nej ? fmt(r.prevod(r.hodnoty[nej - 1]), 2) : '', ted = fmt(akt, 2);
      const stav = presah ? (nej ? `nyní přesah ${ted} mm → ${nove} mm` : `nyní přesah ${ted} mm`) : (nej ? `nyní vůle ${ted} mm → ${nove} mm` : `nyní vůle ${ted} mm`);
      return `<div class="kal-rada" data-rada="${r.id}"><h4>${esc(tr(r.nazev))}</h4><div class="napoveda">${esc(tr(r.navod))}</div>`
        + `<div class="hodnoty">${r.hodnoty.map((x, i) => `<span class="${nej === i + 1 ? 'vybrano' : ''}">${i + 1}: ${fmt(x, 2)}</span>`).join('')}<span>${esc(tr(r.jednotka))}</span></div>`
        + `<div class="radek"><label>${esc(tr('Nejlépe sedí č.'))} <select data-kalr="${r.id}" aria-label="${esc(tr('Nejlépe sedí'))} – ${esc(tr(r.nazev))}"><option value="0">–</option>${r.hodnoty.map((_, i) => `<option value="${i + 1}"${nej === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>`
        + `<button type="button" class="tl" data-kalp="${r.id}"${nej ? '' : ' disabled'}>✔ ${esc(tr('Použít'))}</button><span class="napoveda">${esc(tr(stav))}</span></div></div>`;
    }).join('');
    el.querySelectorAll('[data-kalr]').forEach(s => s.addEventListener('change', () => { nejlepe[s.dataset.kalr] = Number(s.value); vypisKalibraci(); }));
    el.querySelectorAll('[data-kalp]').forEach(b => b.addEventListener('click', () => {
      const r = VYTU.kalibrace(app.p).find(x => x.id === b.dataset.kalp), i = nejlepe[r.id];
      if (!i) return;
      const h = r.prevod(r.hodnoty[i - 1]);
      app.zmen(q => VYTU.poloz(q, r.pole, h));
      app.naplnFormular();
      Dialog.info(r.pole === 'drzak.presah' ? `Nastaven přesah vstupu ${fmt(h, 2)} mm (vzorek č. ${i}). Vrátíte ho tlačítkem Zpět.` : `Nastavena vůle ${fmt(h, 2)} mm (vzorek č. ${i}). Vrátíte ji tlačítkem Zpět.`);
    }));
  }

  function vypisTisk() {
    const mat = VYTU.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, 'PETG pevnější a pružnější, PLA tužší');
    if (model) {
      const pr = model.dily.map(d => G3D.rozborTisku(d, p.tisk.uhel)), prev = pr.reduce((s, x) => s + x.previs, 0), most = pr.reduce((s, x) => s + x.most, 0);
      h += box('Převisy', prev < 1 ? 'žádné' : `${fmt(prev, 0)} mm²`, most > 1 ? `nad ${fmt(p.tisk.uhel, 0)}° od svislice, mosty ${fmt(most, 0)} mm²` : `nad ${fmt(p.tisk.uhel, 0)}° od svislice`, prev < 1 ? 'ok-t' : 'mez-t');
      h += box('Na podložce', model.dily.map(d => fmt(VYTU_STAVBA.plochaNaPodlozce(d), 0)).join(' / ') + ' mm²', 'každý díl leží plochou');
    }
    h += box('Doporučení', '3 perimetry', 'výplň 20–30 %, vrstva 0,2 mm');
    $('vTisk').innerHTML = h;
    $('napTisk').textContent = {
      spona: 'Spona se tiskne naplocho – štěrbina je svislá, rty sražené 45° nahoře i dole, nic nepřevisá. Úzká štěrbina chce přesnou první vrstvu (sloní noha ji zúží).',
      klic: 'Klíč se tiskne nastojato: rukojeť dole jako široká základna, vidlice otevřená nahoru. Přechod z rukojeti do tyče je kužel.',
      drzak: 'Klíč nastojato (čepy a tyč spojené kužely 45°, okénko se stříškou), držák nastojato: deska se štěrbinou na podložce, ramena svisle, lůžka šestihranu otevřená nahoru – horní šikminy mají 30° od svislice.',
      lis: 'Rám jako jeden díl nastojato (základna dole, díry os vodorovně jako kapka), válečky nastojato, šestihranné osy naležato na ploše, klika a pojistky naplocho.',
    }[p.druh];
  }
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = VYTU.kusovnik(p, model);
    $('kusovnik').innerHTML = `<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr</th><th>Pozn.</th></tr></thead><tbody>`
      + r.map(x => {
        let roz = '';
        if (x.d) { const b = G3D.obal(x.d.poz); roz = `${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}`; }
        return `<tr class="${x.druh}"><td>${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${roz}</td><td>${esc(x.pozn)}</td></tr>`;
      }).join('') + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl (rozměr v tiskové poloze), 🛒 = nakupovaný díl.</p>';
  }

  /* ---------- náhled ---------- */
  const kusy = () => G3D.tiskoveRozlozeni(model.dily, app.p.tisk.kusu, 6, 200);
  function zajistiKalibraci() {
    if (model && !model.kalibrace.length) {
      try { model.kalibrace = VYTU.postav(wasm, app.p, { kalibrace: true }).kalibrace; } catch (e) { Dialog.chyba('Kalibrační vzorky nelze sestavit: ' + (e && e.message || e)); return false; }
    }
    return !!model;
  }
  function zobraz(novyPohled) {
    document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim;
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(model.kalibrace.length ? G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 200) : null, { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'dily') nahled.nastav(model.sestava.filter(d => !d.kontext), { novyPohled });
    else nahled.nastav(model.sestava.filter(d => !d.kontext || stavZobr.kontext), { novyPohled });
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
  TrubkyGui.pripoj({ klic: 'webapp_vymackavac_tuby_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of VYTU.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = VYTU.predvolba(v.id), a = app.p;
        // tisk a úspora zůstávají uživatelovy (sada spon si počet sad nastaví sama)
        const kusu = v.p.tisk && v.p.tisk.kusu;
        q.tisk = VYTU.kopie(a.tisk); if (kusu) q.tisk.kusu = kusu;
        q.usetri = VYTU.kopie(a.usetri); q.diry = a.diry;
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
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'vymackavac tuby - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Vymačkávač'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2) return;
    for (const d of model.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">jen tento díl</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni([d], app.p.tisk.kusu, 6, 200), 'vymackavac tuby - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  function exportKalibrace() {
    if (!lzeExport() || !zajistiKalibraci()) return;
    app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 200), 'vymackavac tuby - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
  }
  $('btnKalibrace').addEventListener('click', exportKalibrace);
  $('btnKalibrace2').addEventListener('click', exportKalibrace);

  /* ---------- výkres ---------- */
  function vykresTed() {
    const d = new Date(), mat = VYTU.MATERIALY[app.p.tisk.material];
    let pohledy = [];
    if (wasm) { try { pohledy = VYTU.postav(wasm, app.p, { pohledy: true }).pohledy; } catch (e) { /* výkres bez pohledů */ } }
    const kus = model ? VYTU.kusovnik(app.p, model).map(x => [x.nazev, x.ks, x.pozn]) : [];
    const g = model ? VYTU.odhadSlicer(model.dily, Object.assign({}, app.p, { tisk: Object.assign({}, app.p.tisk, { kusu: 1 }) })).g : 0;
    return VYTU_VYK.vykres(app.p, VYTU.odvozene(app.p), { datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, pohledy, kusovnik: kus, hmotnost: g, material: mat.nazev });
  }
  function kresliVykres() { $('vykresNahled').innerHTML = VYTU_VYK.svg(vykresTed()); }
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
      const doc = VYTU_VYK.pdf(window.jspdf.jsPDF, vykresTed(), { pismo, nazev: app.p.nazev || 'Vymačkávač tuby' });
      app.stahni(doc.output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => app.stahni(VYTU_VYK.svg(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml');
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
  });

  /* ---------- start ---------- */
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; prepocitej(); },
    },
  });
  window.VYTU_UI = { get p() { return app.p; }, get model() { return model; }, prepocitej, nahled, app, nastavRezim, vykresTed };
})();
