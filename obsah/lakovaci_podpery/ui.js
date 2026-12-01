/* Lakovací podpěry: ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro podpěry zvláštní: druh, viditelnost polí, souhrny, výsledky, výpočty s grafem průhybu, kusovník, výkres, export).
   Režimy náhledu: sestava (díl na podpěrách / složený stojánek), díly (vedle sebe), tisk (sada na podložce). */
/* global LAKP, LAKP_VYP, LAKP_VYKRES, LAKP_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = LAKP.fmt, N = LAKP.NAZVY, V = LAKP_VYP;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, o = null, wasm = null, model = null, chybaStavby = '', chybaJadra = '', klicModelu = '';
  const stavZobr = { rezim: 'sestava' };
  const nahled = LAKP_NAHLED.vytvorNahled($('platno'));

  const app = G3D.aplikace({
    typ: 'lakovaci_podpery', nazev: 'Lakovací podpěry', klic: 'webapp_lakovaci_podpery', soubor: 'podpery',
    normalizuj: LAKP.normalizuj, vychozi: () => LAKP.predvolba('dvirka'),
    ulozProjekt: LAKP.ulozProjekt, nactiProjekt: LAKP.nactiProjekt, popis: LAKP.popis,
    vezmi: LAKP.vezmi, poloz: LAKP.poloz, diry: true,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(),
    pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Podpěry'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', d: 'tDeska' },
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  function moznosti(sel, obj) {
    const h = sel.value;
    sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
    if (h && obj[h] !== undefined) sel.value = h;
  }
  const mapa = (obj, f) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, f(v, k)]));
  moznosti($('f_ht'), N.tvarHrotu);
  moznosti($('f_pt'), N.tvarPodstavy);
  moznosti($('f_pp'), N.protiskluz);
  moznosti($('f_st'), N.tvarStohu);
  moznosti($('f_tt'), N.talir);
  moznosti($('f_tl'), mapa(LAKP.LOZISKA, (l, k) => `${k} (${l.d} × ${l.D} × ${l.B})`));
  moznosti($('f_fh'), N.horni);
  moznosti($('f_fm'), mapa(LAKP.MATICE, (m, k) => `${k} (klíč ${String(m.s).replace('.', ',')})`));
  moznosti($('f_ct'), N.hacek);
  moznosti($('f_co'), mapa(LAKP.OTVORY, x => x.nazev));
  moznosti($('f_lt'), N.listy);
  moznosti($('f_lc'), N.celoHrot);
  moznosti($('f_dm'), mapa(V.DESKY, d => d.nazev));
  moznosti($('f_rr2'), N.rezim);
  moznosti($('f_material'), mapa(LAKP.MATERIALY, m => m.nazev));

  // druh = dlaždice: tvar z první předvolby druhu, nastavení tisku zůstává
  const PRVNI = { hrot: 'dvirka', stoh: 'stoh', hreben: 'hreben', talir: 'talir', figurka: 'figurka', hacek: 'hacek_s', listy: 'lista', oboustranne: 'oboustranne', kalibrace: 'kalibrace' };
  const PRENOS = ['tisk'];
  const deskovy = d => d === 'hrot' || d === 'stoh';
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    const druh = b.dataset.dlazdice;
    if (druh === app.p.druh) return;
    const q = LAKP.predvolba(PRVNI[druh]);
    for (const k of PRENOS) q[k] = LAKP.kopie(app.p[k]);
    if (deskovy(druh) && deskovy(app.p.druh)) { q.deska = LAKP.kopie(app.p.deska); q.rozmisteni = LAKP.kopie(app.p.rozmisteni); }
    app.nahrad(LAKP.normalizuj(q).p);
    nahled.pohled('iso');
  }));

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    const pravidla = {
      druh: v => seznam(v).includes(p.druh), tvar: v => seznam(v).includes(p.hrot.tvar), protiskluz: () => p.podstava.protiskluz !== 'nic',
      talir: v => p.talir.typ === v, horni: v => seznam(v).includes(p.figurka.horni), stojan: () => p.figurka.stojan,
      hacek: v => p.hacek.tvar === v, otvor: v => p.hacek.otvor === v, listy: v => p.listy.typ === v, celo: v => p.listy.celoHrot === v,
      vlastni: () => p.deska.material === 'vlastni', rucne: () => p.rozmisteni.rezim === 'rucne',
      rucnisada: () => !(p.sada.auto && deskovy(p.druh)),
    };
    const sel = Object.keys(pravidla).map(k => `[data-${k}]`).join(',');
    document.querySelectorAll(sel).forEach(el => {
      if (el.closest('#paletaDruhu')) return;
      let vid = true;
      for (const [k, f] of Object.entries(pravidla)) if (el.dataset[k] !== undefined && !f(el.dataset[k])) vid = false;
      el.hidden = !vid;
    });
    o = LAKP.odvozene(p);
    napovedy();
  }
  function napovedy() {
    const h = p.hrot, D = o.deska;
    if (p.druh === 'hrot') {
      const k = h.tvar === 'kuzel' || h.tvar === 'jehla' ? LAKP.kuzelSpicky(h.tvar === 'jehla' ? h.jehlaD / 2 : h.D / 2, p.podstava.tl, h.vyska, h.spicka) : null;
      $('napHrot').innerHTML = (k ? `<span>Kužel ${fmt(2 * k.beta * 180 / Math.PI, 0)}° (polovina ${fmt(k.beta * 180 / Math.PI, 1)}° od svislice).</span> ` : '')
        + (h.tvar === 'hrebik' || h.tvar === 'vrut' ? '<span>Špičku tvoří hřebík / vrut – po otupení ho vyměníte.</span>' : `<span>Špička r ${fmt(h.spicka, 2)} mm – ostrost ověřte kalibračním vzorkem.</span>`);
    }
    const g = o.stoh;
    $('napStoh').textContent = `Stěna ${fmt(g.uhel, 1)}° od svislice (nejvýš 45°), kusy se vnoří s krokem ${fmt(g.dz, 2)} mm – stoh ${p.stoh.vStohu} ks je vysoký ${fmt(g.vyskaStohu, 0)} mm.`;
    const r = o.hreben;
    $('napHreben').textContent = `Štěrbina ${fmt(r.Wt, 1)} mm nahoře, ${fmt(r.Wb, 1)} mm dole; deska ${fmt(p.hreben.deska)} mm dosedne rohy ${fmt(r.zapust, 1)} mm pod horní hranou. Lišta ${fmt(r.delka, 0)} × ${fmt(p.hreben.sirka)} × ${fmt(r.vyska, 1)} mm.`;
    const t = o.talir;
    $('napTalir').textContent = p.talir.typ === 'lozisko'
      ? `Ložisko ${p.talir.lozisko}: ${t.lozisko.d} × ${t.lozisko.D} × ${t.lozisko.B} mm (ISO 15). Čep Ø ${fmt(t.cep, 2)}, kapsa Ø ${fmt(t.kapsa, 2)}, výška stojánku ${fmt(t.vyska, 1)} mm.`
      : `Čep Ø ${fmt(t.cep, 1)}, otvor v náboji Ø ${fmt(t.kapsa, 2)}; talíř klouže po kroužku kolem čepu (namažte voskem nebo silikonem). Výška ${fmt(t.vyska, 1)} mm.`;
    const c = o.hacek;
    $('napHacek').textContent = p.hacek.tvar === 'S' ? `Tiskne se naplocho. Vnitřní Ø nahoře ${fmt(p.hacek.horni)} mm (tyč, drát), dole ${fmt(p.hacek.dolni)} mm.`
      : `Osmiboký kolík přes rohy Ø ${fmt(2 * c.rp, 2)} mm, délka ${fmt(c.hloubka, 1)} mm – tiskne se naplocho bez podpor. Díl visí za otvor (${c.otvor.nazev || 'vlastní'}); rozměry otvorů jsou typické – ověřit měřením.`;
    const l = p.listy;
    $('napListy').textContent = l.typ === 'v' ? 'Kulatá nebo profilovaná lišta leží ve V jen na dvou čarách. Dvě podpěry dejte 0,2232 · L od konců (výkres).'
      : `Hrot se zapíchne do čela lišty – lakujete ze všech stran naráz. Stojánek se tiskne na boku${l.celoHrot === 'vrut' ? ', díra pro vrut je vodorovná (💧 kapka)' : ''}.`;
    $('napDeska').innerHTML = `<span>${esc(D.nazev)}: ${fmt(D.m, D.m < 1 ? 3 : 2)} kg${p.deska.hmotnost > 0 ? ' (zadáno)' : ` (hustota ${fmt(D.hustota, 0)} kg/m³)`}, E ${fmt(D.E, 0)} MPa.</span> <span>Hodnoty materiálů jsou typické – ověřit (${LAKP.AKTUALIZACE}).</span>`;
    const roz = o.roz;
    $('napRozmisteni').textContent = roz && roz.typ === 'mrizka' ? `${roz.nx} × ${roz.ny} = ${roz.body.length} podpěr, od krajů ${fmt(roz.ax, 0)} / ${fmt(roz.ay, 0)} mm, nejvíc ${fmt(roz.rozbor.Fmax, 1)} N na hrot, průhyb ≈ ${fmt(roz.rozbor.wMax, 3)} mm.` : '';
    const ks = LAKP.pocetKusu(p, roz);
    $('napSada').textContent = p.sada.auto && deskovy(p.druh) ? `Podle rozmístění: ${ks} ks.` : '';
  }

  /* ---------- přepočet ---------- */
  const klicGeometrie = q => JSON.stringify([q.druh, q.diry, q.hrot, q.kolik, q.podstava, q.stoh, q.hreben, q.talir, q.figurka, q.hacek, q.listy, q.oboustranne, q.kalibrace,
    q.druh === 'figurka' ? q.sada : 0]);
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = LAKP.kontroly(p);
    o = LAKP.odvozene(p);
    chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    const kl = klicGeometrie(p);
    if (kl !== klicModelu) model = null;
    if (wasm && !chyby) {
      try {
        if (!model) { model = LAKP.postav(wasm, p); klicModelu = kl; }
        model.o = o;
        model.dily.forEach((d, i) => { if (o.dily[i]) { d.ks = o.dily[i].ks; d.spec = o.dily[i]; d.nazev = o.dily[i].nazev; } });
        H = H.concat(LAKP.kontrolyModelu(p, model));
      } catch (e) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (wasm) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit – opravte chybu v záložce Kontrola.'; }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxPodpera', 'boxDil'] });
    souhrny();
    vypisVysledky();
    vypisVypocty();
    vypisTisk();
    vypisKusovnik();
    exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }
  function souhrny() {
    const h = p.hrot, S = TrubkyGui.souhrn;
    S('sHrot', `${N.tvarHrotu[h.tvar]} · ${fmt(h.vyska)} mm`, true);
    S('sKolik', h.tvar === 'vrut' ? `vrut Ø ${fmt(p.kolik.vrutD, 1)}` : `hřebík Ø ${fmt(p.kolik.prumer, 1)}`, true);
    S('sPodstava', `${p.podstava.tvar === 'kruh' ? 'Ø' : '□'} ${fmt(p.podstava.D)} × ${fmt(p.podstava.tl, 1)}${p.podstava.protiskluz !== 'nic' ? ' · protiskluz' : ''}`, true);
    S('sStoh', `${N.tvarStohu[p.stoh.tvar].split(' ')[0]} ${fmt(p.stoh.D)} × ${fmt(p.stoh.vyska)}`, true);
    S('sHreben', `${p.hreben.pocet} × ${fmt(p.hreben.deska)} mm`, true);
    S('sTalir', `Ø ${fmt(p.talir.D, 0)} · ${p.talir.typ === 'lozisko' ? p.talir.lozisko : 'čep'}`, true);
    S('sFigurka', `Ø ${fmt(p.figurka.D)} × ${fmt(p.figurka.vyska)} · ${N.horni[p.figurka.horni].split(' ')[0]}`, true);
    S('sHacek', p.hacek.tvar === 'S' ? `S ${fmt(p.hacek.horni)}/${fmt(p.hacek.dolni)}` : `kolík Ø ${fmt(o.hacek.otvor.D, 1)}`, true);
    S('sListy', N.listy[p.listy.typ], true);
    S('sOboustranne', `${p.oboustranne.ramen} body · R ${fmt(p.oboustranne.rozpeti, 0)}`, true);
    S('sKalibrace', `${o.spicky.seznam.length} hrotů`, true);
    S('sSada', `${LAKP.pocetKusu(p, o.roz)} ks${p.sada.auto && deskovy(p.druh) ? ' (auto)' : ''}`, true);
    S('sDeska', `${fmt(p.deska.L, 0)} × ${fmt(p.deska.B, 0)} × ${fmt(p.deska.t, 1)} · ${fmt(o.deska.m, 2)} kg`, true);
    S('sRozmisteni', o.roz ? `${o.roz.nx} × ${o.roz.ny}${p.rozmisteni.rezim === 'auto' ? ' auto' : ''}` : '', true);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  const g2 = F => `${fmt(F / V.g * 1000, 0)} g`;
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d');
    if (!model) { el.innerHTML = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', chybaStavby); karta.innerHTML = ''; $('vSit').innerHTML = ''; $('tabDily').innerHTML = ''; return; }
    const mat = LAKP.MATERIALY[p.tisk.material], dily = model.dily;
    const V0 = dily.reduce((s, d) => s + d.objem * d.ks, 0), kusu = dily.reduce((s, d) => s + d.ks, 0);
    const od = G3D.odhadTisku(V0, mat.hustota, { dilu: kusu });
    const d0 = dily[0], b0 = G3D.obal(d0.poz);
    let h = box('Kusů k tisku', `${kusu}`, dily.length > 1 ? `${dily.length} druhy dílů` : esc(d0.nazev));
    h += box('Rozměr dílu', `${fmt(b0[3] - b0[0], 1)} × ${fmt(b0[4] - b0[1], 1)}`, `výška ${fmt(b0[5] - b0[2], 1)} mm`);
    const spicka = p.druh === 'hrot' ? (p.hrot.tvar === 'hrebik' || p.hrot.tvar === 'vrut' ? null : p.hrot.spicka) : p.druh === 'stoh' ? p.stoh.spicka : p.druh === 'oboustranne' ? p.oboustranne.spicka : null;
    if (spicka !== null) h += box('Poloměr špičky', `r ${fmt(spicka, 2)} mm`, 'ověřit kalibračním vzorkem');
    if (o.roz) h += box('Na podpěru', `${fmt(o.roz.rozbor.Fmax, 1)} N`, `≈ ${g2(o.roz.rozbor.Fmax)} · ${o.roz.body.length} podpěr`);
    h += box('Objem', `${fmt(V0 / 1000, 1)} cm³`, 'plné díly, celá sada');
    h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, mat.nazev);
    h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
    h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad');
    el.innerHTML = h;
    $('tabDily').innerHTML = '<thead><tr><th>Díl</th><th class="c">Kusů</th><th class="c">Rozměr (mm)</th><th class="c">Objem</th><th class="c">Hmotnost</th></tr></thead><tbody>'
      + dily.map(d => { const b = G3D.obal(LAKP.tiskovaPoloha(d).poz); return `<tr><td>${esc(d.nazev)}</td><td class="c">${d.ks}</td><td class="c">${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}</td><td class="c">${fmt(d.objem / 1000, 2)} cm³</td><td class="c">${fmt(d.objem * mat.hustota / 1000, 1)} g</td></tr>`; }).join('') + '</tbody>';
    const tit = { sestava: 'Sestava', dily: 'Díly', tisk: 'Díly k tisku' }[stavZobr.rezim];
    const k = LAKP.kontaktDilu(p, o);
    karta.innerHTML = `<div class="titul">${tit}</div><b>${kusu}</b> ks · ${esc(N.druh[p.druh])}`
      + (o.roz ? `<br>díl <b>${fmt(o.deska.m, 2)}</b> kg na <b>${o.roz.body.length}</b> ${o.roz.typ === 'osa' ? 'podpěrách' : 'bodech'}<br>nejvíc <b>${fmt(o.roz.rozbor.Fmax, 1)}</b> N · průhyb <b>${fmt(o.roz.rozbor.wMax, 2)}</b> mm` : '')
      + (k ? `<br>stopa Ø ≈ <b>${fmt(k.stopa, 2)}</b> mm (orientačně)` : '');
    const kont = dily.map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx) }));
    $('vSit').innerHTML = kont.map(({ d, k: c }) => box('Síť', c.uzavrena && d.teles === 1 ? '✔ těsná' : '✖ netěsná', `<span>${esc(d.nazev)}</span> · <span>${c.trojuhelniku} trojúhelníků</span>`, c.uzavrena && d.teles === 1 ? 'ok-t' : 'chyba-t')).join('')
      + box('Stavba', `${model.cas} ms`, 'manifold-3d');
  }
  function vypisTisk() {
    const mat = LAKP.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, `měkne nad ~${mat.teplota} °C`);
    h += box('Poloha', p.druh === 'talir' ? 'talíř dnem nahoru' : p.druh === 'listy' && p.listy.typ === 'celo' ? 'na boku' : p.druh === 'hacek' ? 'naplocho' : 'hroty nahoru', 'bez podpor');
    if (model) {
      const k = kusy(), b = k.reduce((a, d) => { const x = G3D.obal(d.poz); return [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[3]), Math.max(a[3], x[4])]; }, [Infinity, Infinity, -Infinity, -Infinity]);
      const sx = b[2] - b[0], sy = b[3] - b[1], vejde = sx <= p.tisk.podlozka && sy <= p.tisk.podlozka;
      h += box('Na podložce', `${fmt(sx, 0)} × ${fmt(sy, 0)} mm`, vejde ? 'vejde se najednou' : `větší než ${fmt(p.tisk.podlozka, 0)} – tiskněte po částech`, vejde ? 'ok-t' : 'mez-t');
      const rb = LAKP.rozborDilu(p, model), most = rb.reduce((s, x) => s + x.most, 0), previs = rb.reduce((s, x) => s + x.previs, 0);
      h += box('Převisy', previs > 3 ? `${fmt(previs, 0)} mm²` : 'žádné', most > 0.5 ? `stropy ${fmt(most, 0)} mm² (přemostí)` : `nad ${fmt(p.tisk.uhel)}° od svislice`, previs > 3 ? 'mez-t' : 'ok-t');
      const hmax = Math.max(...model.dily.map(d => G3D.obal(LAKP.tiskovaPoloha(d).poz)[5]));
      h += box('Vrstev', `${Math.ceil(hmax / p.tisk.vrstva)}`, `výška ${fmt(hmax, 1)} mm po ${fmt(p.tisk.vrstva, 2)}`);
    }
    $('vTisk').innerHTML = h;
  }

  /* ---------- výpočty ---------- */
  function graf(x, w, podpery, titul, popisX) {
    const W = 600, Hh = 170, ml = 52, mr = 12, mt = 12, mb = 26;
    const L = x[x.length - 1] || 1, wmin = Math.min(0, ...w), wmax = Math.max(0, ...w), rozsah = Math.max(1e-9, wmax - wmin);
    const X = v => ml + (W - ml - mr) * v / L, Y = v => mt + (Hh - mt - mb) * (v - wmin) / rozsah;
    let s = `<p class="graf-titul">${esc(titul)}</p><svg class="graf" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc(titul)}">`;
    for (let i = 0; i <= 4; i++) { const v = wmin + rozsah * i / 4; s += `<line class="mrizka-g" x1="${ml}" x2="${W - mr}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}"/><text class="osa" x="${ml - 4}" y="${(Y(v) + 4).toFixed(1)}" text-anchor="end">${fmt(v * 1000, 0)} µm</text>`; }
    s += `<line class="nula" x1="${ml}" x2="${W - mr}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}"/>`;
    s += `<polyline class="rada" points="${x.map((v, i) => `${X(v).toFixed(1)},${Y(w[i]).toFixed(1)}`).join(' ')}"/>`;
    for (const q of podpery) s += `<path class="podpera" d="M${X(q).toFixed(1)} ${Y(0).toFixed(1)}l-6 10h12z"/>`;
    s += `<text class="osa" x="${ml}" y="${Hh - 6}">0</text><text class="osa" x="${W - mr}" y="${Hh - 6}" text-anchor="end">${fmt(L, 0)} mm ${esc(popisX)}</text>`;
    return s + '</svg>';
  }
  function vypisVypocty() {
    const roz = o.roz, D = o.deska, el = $('vVypocty');
    let h = '';
    if (roz) {
      const r = roz.rozbor;
      h += box('Díl', `${fmt(D.m, D.m < 1 ? 3 : 2)} kg`, `tíha ${fmt(D.W, 1)} N · ${esc(D.nazev)}`);
      h += box('Podpěr', roz.typ === 'mrizka' ? `${roz.nx} × ${roz.ny} = ${roz.body.length}` : `${roz.body.length}`, roz.typ === 'mrizka' ? `od krajů ${fmt(roz.ax, 0)} / ${fmt(roz.ay, 0)} mm` : roz.typ === 'osa' ? `0,2232 · L = ${fmt(roz.ax, 0)} mm od konců` : 'body trojnožky');
      h += box('Na podpěru (nejvíc)', `${fmt(r.Fmax, 1)} N`, `≈ ${g2(r.Fmax)}${r.Fmin !== undefined && roz.body.length > 1 ? ` · nejméně ${fmt(r.Fmin, 1)} N` : ''}`, r.Fmax > p.rozmisteni.maxSila && roz.typ === 'mrizka' ? 'mez-t' : '');
      h += box('Průhyb (orientačně)', `${fmt(r.wMax, 3)} mm`, roz.typ === 'mrizka' ? `limit ${fmt(p.rozmisteni.limit, 2)} mm` : 'mezi podpěrami', roz.typ === 'mrizka' && r.wMax > p.rozmisteni.limit ? 'mez-t' : 'ok-t');
      const k = LAKP.kontaktDilu(p, o);
      if (k) {
        h += box('Tlak na špičce', `${fmt(k.p0, 0)} MPa`, `Hertz, r ${fmt(k.r, 2)} · průměrný ${fmt(k.pPlochy, 1)} MPa`);
        h += box('Stopa v povrchu', `Ø ${fmt(k.stopa, 2)} mm`, `${k.plast ? 'trvalý otisk' : 'pružný dotyk'} · tvrdost ${fmt(D.tvrdost, 0)} MPa`, k.riziko === 'vysoke' ? 'chyba-t' : k.riziko === 'stredni' ? 'mez-t' : 'ok-t');
        h += box('Riziko otisku', { nizke: 'nízké', stredni: 'střední', vysoke: 'vysoké' }[k.riziko], 'orientačně – na čerstvém laku stopa vždy', k.riziko === 'vysoke' ? 'chyba-t' : k.riziko === 'stredni' ? 'mez-t' : 'ok-t');
        h += box('Otupení špičky', k.otupeni ? `Ø ${fmt(k.otupeni, 2)} mm` : 'ne', k.kovovy ? 'kovová špička' : `${esc(LAKP.MATERIALY[p.tisk.material].nazev)} – plastická deformace`);
      }
    } else h += box('Díl', 'bez desky', 'rozmístění se počítá u podpěr pod dílem');
    el.innerHTML = h;
    // graf průhybu
    let gr = '';
    if (roz && roz.rozbor.bx) gr += graf(roz.rozbor.bx.x, roz.rozbor.bx.w, roz.typ === 'body' ? [...new Set(roz.body.map(b => b.x))] : roz.xs, 'Průhyb podél délky L (dolů kladně)', 'délka L');
    if (roz && roz.rozbor.by && roz.rozbor.by.x && roz.rozbor.by.x.length > 2) gr += graf(roz.rozbor.by.x, roz.rozbor.by.w, roz.typ === 'body' ? [...new Set(roz.body.map(b => b.y))] : roz.ys, 'Průhyb podél šířky B', 'šířka B');
    $('grafPruhybu').innerHTML = gr;
    // tabulka bodů podepření (2 podpěry podél L)
    if (roz && roz.typ !== 'body') {
      const EI = p.druh === 'hreben' ? D.E * D.t * D.B ** 3 / 12 : D.E * D.B * D.t ** 3 / 12, q = D.W / D.L;
      const radky = Object.values(V.BODY).map(b => ({ nazev: b.nazev, popis: b.popis, a: b.a })).concat([{ nazev: 'na koncích', popis: 'prostě uložený nosník (5qL⁴/384EI)', a: 0 }, { nazev: 'L/4 od konců', popis: 'pro srovnání', a: 0.25 }]);
      $('tabBody').innerHTML = '<thead><tr><th>Dvě řady podél L</th><th class="c">Od konce</th><th class="c">Rozpětí</th><th class="c">Průhyb uprostřed</th><th class="c">Průhyb konců</th><th>K čemu</th></tr></thead><tbody>'
        + radky.map(rw => {
          const f = V.vzorecDvePodpery(D.L, EI, q, rw.a * D.L), akt = roz.nx === 2 && Math.abs(roz.xs[0] - rw.a * D.L) < 0.5;
          return `<tr class="${akt ? 'akt' : ''}"><td>${esc(rw.nazev)}</td><td class="c">${fmt(rw.a, 4)} · L = ${fmt(rw.a * D.L, 0)}</td><td class="c">${fmt(D.L * (1 - 2 * rw.a), 0)}</td><td class="c">${fmt(f.stred * 1000, 1)} µm</td><td class="c">${fmt(f.konec * 1000, 1)} µm</td><td>${esc(rw.popis)}</td></tr>`;
        }).join('') + '</tbody>';
    } else $('tabBody').innerHTML = '';
    if (roz && roz.body.length) {
      $('tabPodpery').innerHTML = '<thead><tr><th>Podpěra</th><th class="c">x (podél L)</th><th class="c">y (podél B)</th><th class="c">Síla</th><th class="c">≈ hmotnost</th></tr></thead><tbody>'
        + roz.body.slice(0, 40).map((b, i) => `<tr><td>${i + 1}</td><td class="c">${fmt(b.x, 1)}</td><td class="c">${fmt(b.y, 1)}</td><td class="c">${fmt(b.F, 2)} N</td><td class="c">${g2(b.F)}</td></tr>`).join('')
        + (roz.body.length > 40 ? `<tr><td colspan="5" class="nic">… a dalších ${roz.body.length - 40}</td></tr>` : '') + '</tbody>';
    } else $('tabPodpery').innerHTML = '';
    $('vVypoctyDil').innerHTML = vypoctyDilu();
  }
  function vypoctyDilu() {
    let h = '';
    const st = (r, vys, popis) => { const s = V.stabilita(r, vys), s2 = V.stabilita(r, vys, 0.8);
      return box('Stabilita', `${fmt(100 * s.pomer, 0)} %`, `${popis}: převrhne ji vodorovná síla nad ${fmt(100 * s.pomer, 0)} % svislé (náklon ${fmt(s.uhel, 0)}°) · ${s.klouze ? 'na stole dřív sklouzne' : 'na stole se dřív převrhne'}${s2.klouze ? '' : ', na pryži převrhne'}`, s.pomer < 0.45 ? 'mez-t' : 'ok-t'); };
    switch (p.druh) {
      case 'hrot': {
        const h0 = p.hrot;
        h += box('Zdvih nad stolem', `${fmt(h0.vyska)} mm`, 'mezera pro stékající barvu');
        h += st(Math.max(p.podstava.D, h0.D) / 2, h0.vyska, 'podpěra');
        break;
      }
      case 'stoh': {
        const g = o.stoh;
        h += box('Krok stohu', `${fmt(g.dz, 2)} mm`, `(stěna + vůle) / tan ${fmt(g.uhel, 1)}°`);
        h += box('Stoh', `${fmt(g.vyskaStohu, 0)} mm`, `${p.stoh.vStohu} kusů v sobě`);
        h += box('Úhel stěny', `${fmt(g.uhel, 1)}°`, 'od svislice, nejvýš 45° (dutina)', g.uhel > 45 ? 'chyba-t' : 'ok-t');
        h += st(g.rameno, p.stoh.vyska, 'podpěra');
        break;
      }
      case 'hreben': {
        const g = o.hreben, D = o.deska;
        h += box('Štěrbina', `${fmt(g.Wt, 1)} / ${fmt(g.Wb, 1)} mm`, 'nahoře / dole');
        h += box('Deska dosedne', `${fmt(g.zapust, 1)} mm`, 'pod horní hranou, jen rohy');
        h += box('Náklon desky', `± ${fmt(g.naklon, 1)}°`, 'než se opře o horní hranu');
        h += box('Na jednu štěrbinu', `${fmt(D.W / 2, 1)} N`, 'deska na dvou lištách');
        break;
      }
      case 'talir': {
        const g = o.talir, Rv = Math.min(p.talir.podstavaD, p.talir.D) / 2 - 5;
        h += box('Výška stojánku', `${fmt(g.vyska, 1)} mm`, 'po horní plochu talíře');
        h += box('Čep / kapsa', `Ø ${fmt(g.cep, 2)} / ${fmt(g.kapsa, 2)}`, p.talir.typ === 'lozisko' ? `ložisko ${p.talir.lozisko}` : 'kluzné uložení');
        if (p.talir.venec) h += box('Náklon talíře', `${fmt(Math.atan(0.8 / Rv) * 180 / Math.PI, 2)}°`, 'než dosedne na opěrný věnec');
        break;
      }
      case 'figurka': {
        const f = p.figurka;
        h += box('Rukojeť', `Ø ${fmt(f.D)} × ${fmt(f.vyska)}`, `hlava Ø ${fmt(Math.max(f.D, f.hlavaD))}`);
        if (f.stojan) h += st((Math.ceil(Math.sqrt(LAKP.pocetKusu(p))) * (f.D + 8.8) + 4) / 2, f.vyska + 4 - f.hloubka, 'stojan s rukojetí');
        break;
      }
      case 'hacek': {
        const k = p.hacek, g = o.hacek, mat = LAKP.MATERIALY[p.tisk.material], u = LAKP.unosnostHacku(p, o), na = o.deska.m / Math.max(1, LAKP.pocetKusu(p));
        h += box('Únosnost oblouku', `≈ ${fmt(u.oblouk, 1)} kg`, `zakřivený prut ${fmt(k.sirka)} × ${fmt(k.tl)}, ${mat.nazev} ${mat.sigma} MPa – orientačně`);
        if (k.tvar === 'otvor') h += box('Únosnost kolíku', `≈ ${fmt(u.kolik, 1)} kg`, `ohyb kolíku Ø ${fmt(2 * g.ap, 1)} (síla uprostřed)`);
        h += box('Na jeden háček', `${fmt(na, 2)} kg`, `díl ${fmt(o.deska.m, 2)} kg / ${LAKP.pocetKusu(p)} háčky`, na > u.kg ? 'chyba-t' : 'ok-t');
        break;
      }
      case 'listy': {
        const l = p.listy;
        if (l.typ === 'v') { const zc = l.vyska - l.hloubkaV + (o.deska.t / 2) / Math.sin(l.uhelV / 2 * Math.PI / 180); h += box('Osa lišty Ø ' + fmt(o.deska.t), `${fmt(zc, 1)} mm`, 'nad stolem (kulatá lišta)'); h += st(Math.max(l.patka, l.sirka) / 2, l.vyska, 'V podpěra'); }
        else h += st(l.tl / 2, l.vyska, 'stojánek do strany');
        break;
      }
      case 'oboustranne': {
        const b = p.oboustranne, rv = b.rozpeti * Math.cos(Math.PI / b.ramen);
        h += box('Vepsaná kružnice', `r ${fmt(rv, 0)} mm`, 'těžiště dílu musí ležet uvnitř – jinak se překlopí');
        h += box('Na hrot', `${fmt(o.deska.W / b.ramen, 1)} N`, `≈ ${g2(o.deska.W / b.ramen)}`);
        break;
      }
      default: h += box('Hroty', o.spicky.seznam.map(x => fmt(x, 2)).join(' · '), 'poloměry zleva doprava (mm)');
    }
    return h;
  }

  /* ---------- 3D náhled ---------- */
  const kusy = () => LAKP.kusy(model, app.p);
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim;
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'sestava') { const s = LAKP.sestava(p, model); nahled.nastav(s.dily, { novyPohled, boxy: s.boxy }); }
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
  TrubkyGui.pripoj({ klic: 'webapp_lakovaci_podpery_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of LAKP.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = LAKP.predvolba(v.id);
        for (const k of PRENOS) q[k] = LAKP.kopie(app.p[k]);
        app.nahrad(LAKP.normalizuj(q).p);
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
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'lakovaci podpery - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Podpěry'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model) return;
    for (const d of model.dily) {
      if (model.dily.length < 2 && d.ks < 2) break;
      for (const [pr, typ] of [['stl', 'model/stl'], ['3mf', 'model/3mf']]) {
        const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
        b.innerHTML = `<span>⬇ ${pr.toUpperCase()}</span>&nbsp;–&nbsp;<span>${esc(d.nazev)}</span><span class="pozn">1 kus</span>`;
        b.addEventListener('click', () => {
          const k = G3D.tiskoveRozlozeni([d], 1, 6, app.p.tisk.podlozka);
          app.stahni(pr === 'stl' ? KRAB.stlBinarni(k, 'lakovaci podpery - ' + d.jmeno) : KRAB.soubor3mf(k, d.nazev), app.jmeno('_' + d.jmeno + '.' + pr), typ);
        });
        el.appendChild(b);
      }
    }
  }
  $('btnKalibrace').addEventListener('click', () => {
    if (!lzeExport()) return;
    try {
      const q = LAKP.kopie(app.p); q.druh = 'kalibrace'; q.sada.kusu = 1;
      const m = LAKP.postav(wasm, q);
      app.stahni(KRAB.stlBinarni(LAKP.kusy(m, q), 'lakovaci podpery - kalibrace hrotu'), app.jmeno('_kalibrace_hrotu.stl'), 'model/stl');
    } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); }
  });

  /* ---------- kusovník ---------- */
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = LAKP.kusovnik(p, model);
    $('kusovnik').innerHTML = '<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr (mm)</th><th class="c">Hmotnost / ks</th><th>Pozn.</th></tr></thead><tbody>'
      + r.map(x => `<tr class="${x.druh}"><td>${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${esc(x.rozmer || '')}</td><td class="c">${x.g ? fmt(x.g, 1) + ' g' : ''}</td><td>${esc(x.pozn || '')}</td></tr>`).join('')
      + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl, 🛒 = nakupovaná položka (rozměry typické – ověřit). Každý díl jde stáhnout zvlášť (Soubor → STL / 3MF – díl).</p>';
  }

  /* ---------- výkres ---------- */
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
  const datum = () => { const d = new Date(); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`; };
  const volbyVykresu = () => ({ nazev: app.p.nazev || 'Lakovací podpěry', datum: datum() });
  function kresliVykres() { $('vykresNahled').innerHTML = model ? LAKP_VYKRES.svgVykres(app.p, model, volbyVykresu()) : '<p class="napoveda">Výkres se ukáže po sestavení modelu.</p>'; }
  async function vykresPdf() {
    if (!lzeExport()) return;
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = LAKP_VYKRES.pdfVykres(window.jspdf.jsPDF, app.p, model, Object.assign(volbyVykresu(), { pismo }));
      app.stahni(doc.output('blob'), app.jmeno('_rozmisteni.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = mm => { if (lzeExport()) app.stahni(LAKP_VYKRES.svgVykres(app.p, model, Object.assign(volbyVykresu(), { mm })), app.jmeno(mm ? '_sablona_1-1.svg' : '_rozmisteni.svg'), 'image/svg+xml'); };
  $('btnVykresPdf').addEventListener('click', vykresPdf); $('btnVykresPdf2').addEventListener('click', vykresPdf);
  $('btnVykresSvg').addEventListener('click', () => vykresSvg(false)); $('btnVykresSvg2').addEventListener('click', () => vykresSvg(false));
  $('btnVykresSvg11').addEventListener('click', () => vykresSvg(true)); $('btnVykresSvg112').addEventListener('click', () => vykresSvg(true));
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && stavZobr.rezim === 'tisk'); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tDeska', h => nahled.prepni('deska', h), true);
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
  window.LAKP_UI = { get p() { return app.p; }, get model() { return model; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim };
})();
