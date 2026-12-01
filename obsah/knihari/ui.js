/* Knihařské přípravky: ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro přípravky zvláštní: druh, viditelnost polí, souhrny, výsledky, výpočty hřbetu / nitě / lisu,
   kusovník, výkres a šablony 1:1, export). Režimy náhledu: sestava (poloha použití s knižním blokem), díly, tisk. */
/* global KNIH, KNIH_VYP, KNIH_SAB, KNIH_NAHLED, PANTO_SAB, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = KNIH.fmt, N = KNIH.NAZVY, V = KNIH_VYP;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, o = null, wasm = null, model = null, chybaStavby = '', chybaJadra = '', klicModelu = '';
  const stavZobr = { rezim: 'sestava' };
  const nahled = KNIH_NAHLED.vytvorNahled($('platno'));

  const app = G3D.aplikace({
    typ: 'knihari', nazev: 'Knihařské přípravky', klic: 'webapp_knihari', soubor: 'knihari',
    normalizuj: KNIH.normalizuj, vychozi: () => KNIH.predvolba('a5_kettle'),
    ulozProjekt: KNIH.ulozProjekt, nactiProjekt: KNIH.nactiProjekt, popis: KNIH.popis,
    vezmi: KNIH.vezmi, poloz: KNIH.poloz,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(),
    pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Knihařské přípravky'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', b: 'tBlok' },
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  function moznosti(sel, obj) {
    const h = sel.value;
    sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
    if (h && obj[h] !== undefined) sel.value = h;
  }
  const mapa = (obj, f) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, f(v, k)]));
  moznosti($('f_jv'), mapa(V.VZORY, v => v.nazev));
  moznosti($('f_jr2'), N.rada2);
  moznosti($('f_ls'), mapa(KNIH.SROUBY, s => s.nazev));
  moznosti($('f_lt'), N.tyci);
  moznosti($('f_ctv'), N.tvarKosti);
  moznosti($('f_bf'), mapa(V.FORMATY, f => f.nazev));
  moznosti($('f_bsk'), mapa(V.SKLADY, s => s.nazev));
  moznosti($('f_bpa'), mapa(V.PAPIRY, x => x.nazev));
  moznosti($('f_vz'), mapa(V.VAZBY, x => x.nazev));
  moznosti($('f_material'), mapa(KNIH.MATERIALY, m => m.nazev));

  // druh = dlaždice: kniha, vazba a tisk zůstávají, mění se jen přípravek
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    const druh = b.dataset.dlazdice;
    if (druh === app.p.druh) return;
    const q = KNIH.kopie(app.p);
    q.druh = druh;
    if (druh === 'japonska') q.blok.vazba = 'japonska';
    else if (druh === 'kolebka' && q.blok.vazba === 'japonska') q.blok.vazba = 'kettle';
    app.nahrad(KNIH.normalizuj(q).p);
    nahled.pohled('iso');
  }));

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    const vz = V.vzorJaponske(p.japonska);
    const pravidla = {
      druh: v => seznam(v).includes(p.druh), sablona: () => p.kolebka.sablona, vzor: v => p.japonska.vzor === v, rada2: () => vz.rada2 !== 'zadna',
      tisteny: () => p.lis.sroub === 'tisteny', rucne: () => !p.bigovani.auto, kapsa: () => p.rohy.kapsa, hrot: () => p.kost.tvar === 'hrot',
      format: v => p.blok.format === v, slozky: () => V.VAZBY[p.blok.vazba].slozky, gramaz: () => p.blok.papir !== 'vlastni', vazba: v => seznam(v).includes(p.blok.vazba),
    };
    const sel = Object.keys(pravidla).map(k => `[data-${k}]`).join(',');
    document.querySelectorAll(sel).forEach(el => {
      if (el.closest('#paletaDruhu')) return;
      let vid = true;
      for (const [k, f] of Object.entries(pravidla)) if (el.dataset[k] !== undefined && !f(el.dataset[k])) vid = false;
      el.hidden = !vid;
    });
    o = KNIH.odvozene(p);
    napovedy();
  }
  function napovedy() {
    const g = o.kolebka, k = p.kolebka;
    $('napKolebka').textContent = `Žlab ${fmt(g.w, 1)} mm nahoře, kolébka ${fmt(g.L, 0)} × ${fmt(g.B, 1)} × ${fmt(g.Hc, 1)} mm${g.odlehceni ? ', zespodu odlehčená' : ', plná'}. `
      + (k.sablona ? `Šablona ${fmt(o.H, 0)} × ${fmt(g.wb, 1)} × ${fmt(g.hr, 1)} mm, ${o.stanice.x.length} otvorů Ø ${fmt(g.dira, 2)}.` : 'Stanice si naměřte podle rysek na okraji (nula = hlava bloku).');
    const j = o.japonska;
    $('napJaponska').textContent = `${j.otvory.length} otvorů: ${j.otvory.map(q => `${fmt(q.x, 1)}/${fmt(q.y, 1)}`).join(' · ')} mm (od hlavy / od hřbetu). Šablona ${fmt(o.H + j.fd, 0)} × ${fmt(j.B + j.fd, 0)} mm.`;
    const l = o.lis;
    $('napLis').textContent = `Desky ${fmt(2 * l.Xp, 0)} × ${fmt(2 * l.Yp, 0)} mm, ${p.lis.tyci} ${p.lis.sroub === 'tisteny' ? `tištěné šrouby Ø ${fmt(l.d, 0)} × ${fmt(p.lis.zavitP, 1)}, délka ${fmt(l.delka, 0)}` : `tyče ${p.lis.sroub} × ${fmt(Math.ceil(l.delka / 10) * 10, 0)} mm`}. `
      + `Přítlak ≈ ${fmt(l.pritlak.F, 0)} N (${fmt(l.pritlak.kg, 0)} kg), průhyb desky ≈ ${fmt(l.pruhyb, 2)} mm – orientačně.`;
    const bg = o.bigovani;
    $('napBigovani').textContent = `Drážky ${bg.drazky.map(y => fmt(y, 1)).join(' · ')} mm od dorazu (hřbet ${fmt(bg.hrbet, 2)} mm). Doporučená šířka drážky pro karton ${fmt(p.bigovani.karton, 2)} mm ≈ ${fmt(bg.doporuceno, 2)} mm. Vodítko ${fmt(p.bigovani.delka, 0)} × ${fmt(bg.B + 4, 0)} mm.`;
    const kb = o.kalibrace;
    $('napKalibrace').textContent = `Otvory 1–5: Ø ${kb.otvory.map(d => fmt(d, 2)).join(' · ')} mm; drážky: ${kb.drazky.map(d => fmt(d, 2)).join(' · ') || '–'} mm (hloubka ${fmt(p.bigovani.hloubka, 1)}). Vyberte otvor, kterým šídlo projde lehce bez vůle, a drážku, ve které se karton zlomí ostře a nepopraská.`;
    const sl = o.slozky, h = o.hrbet, vaz = V.VAZBY[p.blok.vazba];
    $('napBlok').innerHTML = vaz.slozky
      ? `<span>${sl.pocet} složek po ${sl.stranSlozky} stranách</span> (<span>${p.blok.archu} ×</span> <span>${esc(V.SKLADY[p.blok.sklad].nazev)}</span>), <span>${sl.archu} archů celkem</span>${sl.prazdnych ? `, <span>${sl.prazdnych} prázdných stran</span>` : ''}.`
      : `<span>${h.listu} listů bez složek (japonská vazba).</span>`;
    $('napPapir').textContent = `List ${fmt(h.t, 3)} mm${p.blok.tloustka > 0 ? ' (zadáno)' : ` (${fmt(p.blok.gramaz, 0)} g/m² × objem ${fmt((V.PAPIRY[p.blok.papir] || {}).objem || 0, 2)} cm³/g – typické, ověřit mikrometrem)`}. Hřbet bloku ${fmt(h.blok, 1)} mm, s deskami ${fmt(h.obalka, 1)} mm.`;
    $('napVazba').textContent = `${o.stanice.x.length} ${p.blok.vazba === 'japonska' ? 'otvorů hlavní řady' : 'stanic'}: ${o.stanice.x.map(x => fmt(x, 1)).join(' · ')} mm od hlavy. Nit ≈ ${fmt(o.nit.mm / 1000, 2)} m (orientačně).`;
  }

  /* ---------- přepočet ---------- */
  const klicGeometrie = q => JSON.stringify([q.druh, q.blok, q.stanice, q.japonska, q.kolebka, q.lis, q.bigovani, q.uhelnik, q.rohy, q.kost, q.kalibrace]);
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = KNIH.kontroly(p);
    o = KNIH.odvozene(p);
    chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    const kl = klicGeometrie(p);
    if (kl !== klicModelu) model = null;
    if (wasm && !chyby) {
      try {
        if (!model) { model = KNIH.postav(wasm, p); klicModelu = kl; }
        model.o = o;
        H = H.concat(KNIH.kontrolyModelu(p, model));
      } catch (e) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (wasm) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit – opravte chybu v záložce Kontrola.'; }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxPripravek', 'boxKniha'] });
    souhrny();
    vypisVysledky();
    vypisVypocty();
    vypisTisk();
    vypisKusovnik();
    exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }
  function souhrny() {
    const S = TrubkyGui.souhrn, k = p.kolebka;
    S('sKolebka', `${fmt(k.uhel, 0)}° · ${fmt(o.kolebka.L, 0)} mm${k.sablona ? ' + šablona' : ''}`, true);
    S('sJaponska', `${V.VZORY[p.japonska.vzor].nazev.split(' (')[0]} · ${o.japonska.otvory.length} otvorů`, true);
    S('sLis', `${p.lis.tyci} × ${p.lis.sroub === 'tisteny' ? 'tištěný' : p.lis.sroub} · ${fmt(o.lis.pritlak.F, 0)} N`, true);
    S('sBigovani', `${o.bigovani.drazky.length} drážky · hřbet ${fmt(o.bigovani.hrbet, 1)}`, true);
    S('sUhelnik', `${fmt(p.uhelnik.a, 0)} × ${fmt(p.uhelnik.b, 0)}`, true);
    S('sRohy', o.rohy.seznam.map(r => 'R' + fmt(r, 1)).join(' '), true);
    S('sKost', `${fmt(p.kost.delka, 0)} × ${fmt(p.kost.sirka, 0)}`, true);
    S('sKalibrace', `Ø ${fmt(p.kalibrace.prumer, 2)} ± ${fmt(2 * p.kalibrace.krok, 2)}`, true);
    S('sBlok', `${p.blok.format === 'vlastni' ? `${fmt(o.rz.s, 0)} × ${fmt(o.rz.v, 0)}` : p.blok.format} · ${p.blok.strany} str.`, true);
    S('sPapir', `${fmt(o.hrbet.t, 3)} mm · hřbet ${fmt(o.hrbet.blok, 1)}`, true);
    S('sVazba', `${V.VAZBY[p.blok.vazba].nazev.split(' (')[0]} · ${o.stanice.x.length}`, true);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d');
    if (!model) { el.innerHTML = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', chybaStavby); karta.innerHTML = ''; $('vSit').innerHTML = ''; $('tabDily').innerHTML = ''; return; }
    const mat = KNIH.MATERIALY[p.tisk.material], dily = model.dily;
    const V0 = dily.reduce((s, d) => s + d.objem * d.ks, 0), kusu = dily.reduce((s, d) => s + d.ks, 0);
    const od = G3D.odhadTisku(V0, mat.hustota, { dilu: kusu });
    const d0 = dily[0], b0 = G3D.obal(d0.poz);
    let h = box('Kusů k tisku', `${kusu}`, dily.length > 1 ? `${dily.length} druhy dílů` : esc(d0.nazev));
    h += box('Hlavní díl', `${fmt(b0[3] - b0[0], 1)} × ${fmt(b0[4] - b0[1], 1)}`, `výška ${fmt(b0[5] - b0[2], 1)} mm`);
    if (p.druh === 'kolebka') h += box('Stanic', `${o.stanice.x.length}`, `úhel V ${fmt(p.kolebka.uhel, 0)}° · otvor Ø ${fmt(o.kolebka.dira, 2)}`);
    if (p.druh === 'japonska') h += box('Otvorů', `${o.japonska.otvory.length}`, `Ø ${fmt(p.japonska.otvor, 1)} · ${fmt(p.japonska.odHrbetu)} mm od hřbetu`);
    if (p.druh === 'lis') h += box('Přítlak', `${fmt(o.lis.pritlak.F, 0)} N`, `≈ ${fmt(o.lis.pritlak.kg, 0)} kg · ${fmt(o.lis.pritlak.tlak * 1000, 0)} kPa`);
    if (p.druh === 'bigovani') h += box('Drážky od dorazu', o.bigovani.drazky.map(y => fmt(y, 1)).join(' · '), `hřbet ${fmt(o.bigovani.hrbet, 2)} mm`);
    h += box('Hřbet bloku', `${fmt(o.hrbet.blok, 1)} mm`, `s deskami ${fmt(o.hrbet.obalka, 1)} mm`);
    h += box('Objem', `${fmt(V0 / 1000, 1)} cm³`, 'plné díly, celá sada');
    h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, mat.nazev);
    h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
    h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad');
    el.innerHTML = h;
    $('tabDily').innerHTML = '<thead><tr><th>Díl</th><th class="c">Kusů</th><th class="c">Rozměr (mm)</th><th class="c">Objem</th><th class="c">Hmotnost</th></tr></thead><tbody>'
      + dily.map(d => { const b = G3D.obal(KNIH.tiskovaPoloha(d).poz); return `<tr><td>${esc(d.nazev)}</td><td class="c">${d.ks}</td><td class="c">${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}</td><td class="c">${fmt(d.objem / 1000, 2)} cm³</td><td class="c">${fmt(d.objem * mat.hustota / 1000, 1)} g</td></tr>`; }).join('') + '</tbody>';
    const tit = { sestava: 'Sestava', dily: 'Díly', tisk: 'Díly k tisku' }[stavZobr.rezim];
    karta.innerHTML = `<div class="titul">${tit}</div><b>${kusu}</b> ks · ${esc(N.druh[p.druh])}<br>blok <b>${fmt(o.rz.s, 0)} × ${fmt(o.rz.v, 0)}</b> · hřbet <b>${fmt(o.hrbet.blok, 1)}</b> mm`
      + (p.druh === 'kolebka' || p.druh === 'japonska' ? `<br>${esc(V.VAZBY[p.blok.vazba].nazev.split(' (')[0])} · <b>${p.druh === 'japonska' ? o.japonska.otvory.length : o.stanice.x.length}</b> ${p.druh === 'japonska' ? 'otvorů' : 'stanic'}` : '')
      + (p.druh === 'lis' ? `<br>přítlak <b>${fmt(o.lis.pritlak.F, 0)}</b> N` : '');
    const kont = dily.map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx) }));
    $('vSit').innerHTML = kont.map(({ d, k: c }) => box('Síť', c.uzavrena && d.teles === 1 ? '✔ těsná' : '✖ netěsná', `<span>${esc(d.nazev)}</span> · <span>${c.trojuhelniku} trojúhelníků</span>`, c.uzavrena && d.teles === 1 ? 'ok-t' : 'chyba-t')).join('')
      + box('Stavba', `${model.cas} ms`, 'manifold-3d');
  }
  function vypisTisk() {
    const mat = KNIH.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, `E ≈ ${fmt(mat.E, 0)} MPa (průhyb lisu)`);
    const poloha = { kolebka: 'nohama dolů, V nahoru', japonska: 'deskou dolů, lemy nahoru', lis: 'přítlačnou plochou dolů', bigovani: 'naplocho', uhelnik: 'základnou dolů', rohy: 'deskou dolů, lemy nahoru', kost: 'naplocho, zkosením nahoru', kalibrace: 'naplocho' }[p.druh];
    h += box('Poloha', poloha, 'bez podpor');
    if (model) {
      const k = kusy(), b = k.reduce((a, d) => { const x = G3D.obal(d.poz); return [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[3]), Math.max(a[3], x[4])]; }, [Infinity, Infinity, -Infinity, -Infinity]);
      const sx = b[2] - b[0], sy = b[3] - b[1], vejde = sx <= p.tisk.podlozka && sy <= p.tisk.podlozka;
      h += box('Na podložce', `${fmt(sx, 0)} × ${fmt(sy, 0)} mm`, vejde ? 'vejde se najednou' : `větší než ${fmt(p.tisk.podlozka, 0)} – tiskněte po částech nebo natočené`, vejde ? 'ok-t' : 'mez-t');
      const rb = KNIH.rozborDilu(p, model), most = rb.reduce((s, x) => s + x.most, 0), previs = rb.reduce((s, x) => s + x.previs, 0);
      h += box('Převisy', previs > 3 ? `${fmt(previs, 0)} mm²` : 'žádné', most > 0.5 ? `stropy ${fmt(most, 0)} mm² (přemostí)` : `nad ${fmt(p.tisk.uhel)}° od svislice`, previs > 3 ? 'mez-t' : 'ok-t');
      const hmax = Math.max(...model.dily.map(d => G3D.obal(KNIH.tiskovaPoloha(d).poz)[5]));
      h += box('Vrstev', `${Math.ceil(hmax / p.tisk.vrstva)}`, `výška ${fmt(hmax, 1)} mm po ${fmt(p.tisk.vrstva, 2)}`);
    }
    $('vTisk').innerHTML = h;
  }

  /* ---------- výpočty ---------- */
  function vypisVypocty() {
    const h = o.hrbet, sl = o.slozky, vaz = V.VAZBY[p.blok.vazba], bl = p.blok;
    let t = box('Tloušťka listu', `${fmt(h.t, 3)} mm`, bl.tloustka > 0 ? 'zadáno' : `${fmt(bl.gramaz, 0)} g/m² × ${fmt((V.PAPIRY[bl.papir] || {}).objem || 0, 2)} cm³/g – typické, ověřit`);
    t += box('Listů', `${h.listu}`, vaz.slozky ? `${sl.stran} stran ve složkách` : `${bl.strany} stran`);
    if (vaz.slozky) t += box('Složek', `${sl.pocet}`, `<span>po ${sl.stranSlozky} stranách</span> · <span>archů ve složce: ${bl.archu}</span> · <span>${esc(V.SKLADY[bl.sklad].nazev)}</span>${sl.prazdnych ? ` · <span>${sl.prazdnych} prázdných</span>` : ''}`);
    t += box('Hřbet bloku', `${fmt(h.blok, 2)} mm`, `${h.listu} × ${fmt(h.t, 3)}${h.nabobtnani ? ` + nit ${sl.pocet} × ${fmt(bl.nit, 2)}` : ''}`);
    t += box('Hřbet s deskami', `${fmt(h.obalka, 2)} mm`, `+ 2 × ${fmt(bl.desky, 2)} mm (desky / obálka)`);
    if (vaz.slozky) t += box('Archů celkem', `${sl.archu}`, `${V.SKLADY[bl.sklad].nazev}`);
    $('vHrbet').innerHTML = t;
    const n = o.nit, st = o.stanice;
    let u = box(p.blok.vazba === 'japonska' ? 'Otvorů' : 'Stanic', `${p.blok.vazba === 'japonska' ? o.japonska.otvory.length : st.x.length}`, esc(vaz.nazev));
    u += box('Délka nitě', `${fmt(n.mm / 1000, 2)} m`, `orientačně: ${esc(n.rozpis)}, +2 × 10 cm na uzly, +10 % rezerva`, n.nastaveni ? 'mez-t' : '');
    $('vNit').innerHTML = u;
    const rad = p.blok.vazba === 'japonska'
      ? o.japonska.otvory.map((q, i) => [i + 1, q.x, q.y, { hlavni: 'hlavní řada', druha: '2. řada', roh: 'roh' }[q.typ]])
      : st.x.map((x, i) => [i + 1, x, null, { kettle: 'kettle stitch', steh: 'steh', pasek: 'u pásky', par: 'pár', skupina: 'skupina' }[st.typ[i]] || '']);
    $('tabStanice').innerHTML = `<thead><tr><th>Č.</th><th class="c">Od hlavy</th><th class="c">${p.blok.vazba === 'japonska' ? 'Od hřbetu' : 'Rozestup'}</th><th>Druh</th></tr></thead><tbody>`
      + rad.map((r, i) => `<tr><td>${r[0]}</td><td class="c">${fmt(r[1], 1)} mm</td><td class="c">${r[2] !== null ? fmt(r[2], 1) + ' mm' : i ? fmt(r[1] - rad[i - 1][1], 1) + ' mm' : '–'}</td><td>${esc(r[3])}</td></tr>`).join('') + '</tbody>';
    const l = o.lis, pr = l.pritlak;
    let w = box('Síla na tyč', `${fmt(pr.Ftyc, 0)} N`, `M / (K · d) = ${fmt(p.lis.moment, 1)} N·m / (${fmt(l.K, 2)} · ${fmt(l.d, 0)} mm)`);
    w += box('Přítlak celkem', `${fmt(pr.F, 0)} N`, `≈ ${fmt(pr.kg, 0)} kg · ${p.lis.tyci} tyče`);
    w += box('Tlak na blok', `${fmt(pr.tlak * 1000, 0)} kPa`, `na ${fmt(o.rz.s, 0)} × ${fmt(o.rz.v, 0)} mm`);
    w += box('Průhyb desky', `≈ ${fmt(l.pruhyb, 2)} mm`, `nosník přes rozteč ${fmt(l.rozpeti, 0)} mm, I = ${fmt(l.prurez.I / 1000, 1)} cm⁴ (${l.nz} žeber)`, l.pruhyb > 1 ? 'mez-t' : 'ok-t');
    $('vLis').innerHTML = w;
    $('tabPapiry').innerHTML = '<thead><tr><th>Papír (typické – ověřit, 12/2026)</th><th class="c">Objem</th><th class="c">Typická gramáž</th><th class="c">Tloušťka listu</th><th class="c">Při ' + fmt(bl.gramaz, 0) + ' g/m²</th></tr></thead><tbody>'
      + Object.entries(V.PAPIRY).filter(([k]) => k !== 'vlastni').map(([k, x]) => `<tr class="${k === bl.papir ? 'akt' : ''}"><td>${esc(x.nazev)}</td><td class="c">${fmt(x.objem, 2)} cm³/g</td><td class="c">${fmt(x.gramaz, 0)} g/m²</td><td class="c">${fmt(x.gramaz * x.objem / 1000, 3)} mm</td><td class="c">${fmt(bl.gramaz * x.objem / 1000, 3)} mm</td></tr>`).join('') + '</tbody>';
  }

  /* ---------- 3D náhled ---------- */
  const kusy = () => KNIH.kusy(model, app.p);
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim;
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'sestava') { const s = KNIH.sestava(p, model); nahled.nastav(s.dily, { novyPohled, boxy: s.boxy }); }
    else nahled.nastav(G3D.tiskoveRozlozeni(model.dily, 1, 10, Math.max(260, p.tisk.podlozka)), { novyPohled });
    $('legPrevisy').hidden = !(r === 'tisk' && nahled.stav.previsy);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
    if (model) vypisVysledky();
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_knihari_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of KNIH.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = KNIH.predvolba(v.id);
        q.tisk = KNIH.kopie(app.p.tisk);
        app.nahrad(KNIH.normalizuj(q).p);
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
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'knihari - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Knihařské přípravky'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || (model.dily.length < 2 && model.dily[0].ks < 2)) return;
    for (const d of model.dily) {
      for (const [pr, typ] of [['stl', 'model/stl'], ['3mf', 'model/3mf']]) {
        const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
        b.innerHTML = `<span>⬇ ${pr.toUpperCase()}</span>&nbsp;–&nbsp;<span>${esc(d.nazev)}</span><span class="pozn">1 kus</span>`;
        b.addEventListener('click', () => {
          const k = G3D.tiskoveRozlozeni([d], 1, 6, app.p.tisk.podlozka);
          app.stahni(pr === 'stl' ? KRAB.stlBinarni(k, 'knihari - ' + d.jmeno) : KRAB.soubor3mf(k, d.nazev), app.jmeno('_' + d.jmeno + '.' + pr), typ);
        });
        el.appendChild(b);
      }
    }
  }
  $('btnKalibrace').addEventListener('click', () => {
    if (!lzeExport()) return;
    try {
      const q = KNIH.kopie(app.p); q.druh = 'kalibrace';
      const m = KNIH.postav(wasm, q);
      app.stahni(KRAB.stlBinarni(KNIH.kusy(m, q), 'knihari - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
    } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); }
  });

  /* ---------- kusovník ---------- */
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = KNIH.kusovnik(p, model);
    $('kusovnik').innerHTML = '<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr (mm)</th><th class="c">Hmotnost / ks</th><th>Pozn.</th></tr></thead><tbody>'
      + r.map(x => `<tr class="${x.druh}"><td>${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${esc(x.rozmer || '')}</td><td class="c">${x.g ? fmt(x.g, 1) + ' g' : ''}</td><td>${esc(x.pozn || '')}</td></tr>`).join('')
      + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl, 🛒 = nakupovaná položka (rozměry typické – ověřit). Každý díl jde stáhnout zvlášť (Soubor → STL / 3MF – díl).</p>';
  }

  /* ---------- výkres a šablony ---------- */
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
  const sablonyDruhu = () => (app.p.druh === 'japonska' ? KNIH_SAB.stranyJaponske(app.p) : KNIH_SAB.stranyStanic(app.p));
  function kresliVykres() {
    $('vykresNahled').innerHTML = PANTO_SAB.svgStrana(KNIH_SAB.vykres(app.p));
    const s = app.p.druh === 'kolebka' || app.p.druh === 'japonska' ? sablonyDruhu() : [];
    $('sablonaNahled').hidden = !s.length;
    $('sablonaNahled').innerHTML = s.slice(1).map(x => PANTO_SAB.svgStrana(x)).join('');
  }
  async function pdf(strany, pripona, nazev) {
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = PANTO_SAB.pdfStranky(window.jspdf.jsPDF, strany, { pismo, nazev });
      app.stahni(doc.output('blob'), app.jmeno(pripona), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresPdf = () => pdf([KNIH_SAB.vykres(app.p)], '_vykres.pdf', app.p.nazev || 'Knihařské přípravky');
  const vykresSvg = () => app.stahni(PANTO_SAB.svgStrana(KNIH_SAB.vykres(app.p)), app.jmeno('_vykres.svg'), 'image/svg+xml');
  const sabStanic = () => pdf(KNIH_SAB.stranyStanic(app.p), '_sablona_stanic_1-1.pdf', 'Šablona stanic');
  const sabJaponske = () => pdf(KNIH_SAB.stranyJaponske(app.p), '_sablona_japonske_vazby_1-1.pdf', 'Šablona japonské vazby');
  $('btnVykresPdf').addEventListener('click', vykresPdf); $('btnVykresPdf2').addEventListener('click', vykresPdf);
  $('btnVykresSvg').addEventListener('click', vykresSvg); $('btnVykresSvg2').addEventListener('click', vykresSvg);
  $('btnSabStanic').addEventListener('click', sabStanic); $('btnSabStanic2').addEventListener('click', sabStanic);
  $('btnSabJaponske').addEventListener('click', sabJaponske); $('btnSabJaponske2').addEventListener('click', sabJaponske);
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && stavZobr.rezim === 'tisk'); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tBlok', h => nahled.prepni('blok', h), true);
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
  window.KNIH_UI = { get p() { return app.p; }, get model() { return model; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim };
})();
