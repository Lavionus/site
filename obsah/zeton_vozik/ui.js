/* Žeton do nákupního vozíku – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro žeton zvláštní: druh (dlaždice), databáze mincí, viditelnost polí, souhrny, výsledky proti minci,
   pevnost, kalibrace s „Nejlépe sedí č.“ → Použít, Kontrola s „Opravit vše“, kusovník, výkres, export). Náhled = KNOF_NAHLED.
   Režimy náhledu: díly (s mincí pro srovnání), tisk (na podložce), kalibrace (vzorky). */
/* global I18N, ZETV, ZETV_STAVBA, ZETV_VYK, KNOF_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = ZETV.fmt, N = ZETV.NAZVY;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const tr = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  // věta po větě: překlad sedí jen na celou šablonu, ne na slepené věty
  const vety = (...a) => a.filter(Boolean).map(tr).join(' ');
  let p, o = null, wasm = null, model = null, chybaStavby = '', chybaJadra = '';
  const stavZobr = { rezim: 'dily', mince: true };
  const nejlepe = {};
  const nahled = KNOF_NAHLED.vytvorNahled($('platno'), { drzPohled: true });

  const app = G3D.aplikace({
    typ: 'zeton_vozik', nazev: 'Žeton do vozíku', klic: 'webapp_zeton_vozik', soubor: 'zeton',
    normalizuj: ZETV.normalizuj, vychozi: () => ZETV.predvolba('eur1_ocko'),
    ulozProjekt: ZETV.ulozProjekt, nactiProjekt: ZETV.nactiProjekt, popis: ZETV.popis,
    poNaplneni: q => {
      const m = ZETV.MINCE.find(x => x.id === q.mince.model && Math.abs(x.D - q.mince.D) < 0.005 && Math.abs(x.T - q.mince.T) < 0.005 && x.n === q.mince.n);
      $('f_db').value = m ? m.id : 'vlastni';
    },
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Žeton'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', n: 'tMince' },
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  const moznosti = (sel, obj) => { sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join(''); };
  moznosti($('f_material'), Object.fromEntries(Object.entries(ZETV.MATERIALY).map(([k, m]) => [k, m.nazev])));
  moznosti($('f_vb'), Object.fromEntries(Object.entries(ZETV.BARVY).map(([k, m]) => [k, m.nazev])));
  moznosti($('f_vbv'), Object.fromEntries(Object.entries(ZETV.BARVY).map(([k, m]) => [k, m.nazev])));
  moznosti($('f_mn'), Object.fromEntries(ZETV.VYCTY['mince.n'].map(n => [n, n ? `${n}-úhelník` : 'kruh'])));
  {
    const sk = {};
    for (const m of ZETV.MINCE) (sk[m.sk] = sk[m.sk] || []).push(m);
    $('f_db').innerHTML = Object.entries(sk).map(([s, a]) => `<optgroup label="${esc(tr(s))}">${a.map(m => `<option value="${m.id}">${esc(tr(m.nazev))} – Ø ${fmt(m.D, 2)} × ${fmt(m.T, 2)} mm${m.n ? ` (${m.n}-úhelník)` : ''}</option>`).join('')}</optgroup>`).join('')
      + `<option value="vlastni">${esc(tr('vlastní rozměr'))}</option>`;
    $('dbDatum').textContent = `typické rozměry ${ZETV.AKTUALIZACE} – ověřit měřením (posuvkou)`;
    $('f_kdm').innerHTML = `<option value="stejna">${esc(tr('stejná jako hlava'))}</option>` + ZETV.MINCE.map(m => `<option value="${m.id}">${esc(tr(m.nazev))} – Ø ${fmt(m.D, 2)} mm</option>`).join('');
  }
  $('f_db').addEventListener('change', e => {
    const m = ZETV.minceZDb(e.target.value);
    if (!m) return;
    app.zmen(q => { q.mince = m; });
    app.naplnFormular();
  });
  // Volba tvaru klíče mění jen rozměry klíče – vůli, hrany a zaoblení (třeba z kalibrace) nepřepisuje; celou předlohu háku
  // včetně vůle nastaví jen tlačítko „Rozměry podle předlohy“.
  function tvarKlice(q, tvar) {
    const drz = ZETV.kopie({ vule: q.vule, hrana: q.hrana, jazycek: q.jazycek });
    ZETV.tvarKlice(q, tvar);
    Object.assign(q, drz);
  }
  // název z předvolby („1 € s očkem“) by po změně druhu lhal – vlastní název uživatele zůstane
  const nazevPredvolby = q => { if (ZETV.PREDVOLBY.some(v => v.nazev === q.nazev)) q.nazev = 'Žeton do vozíku'; };
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    // klíč: rozměry zvoleného tvaru hned při volbě druhu (u háku podle předlohy – jinak by tvar předloze neodpovídal)
    app.zmen(q => {
      const byl = q.druh; q.druh = b.dataset.dlazdice;
      if (q.druh === byl) return;
      if (q.druh === 'klic') tvarKlice(q, q.klic.vyrez);
      nazevPredvolby(q);
    });
    app.naplnFormular();
    if (stavZobr.rezim === 'kalibrace') nastavRezim('dily');
    nahled.pohled('iso');
  }));
  // přepnutí na hák nastaví rozměry podle předlohy (jinak by zůstalo držadlo z jiného výřezu a tvar by předloze neodpovídal)
  document.querySelectorAll('#paletaVyrezu button').forEach(b => b.addEventListener('click', () => {
    const v = b.dataset.vyrez;
    if (v === app.p.klic.vyrez) return;
    app.zmen(q => { tvarKlice(q, v); nazevPredvolby(q); });
    app.naplnFormular();
  }));
  $('btnHakPredloha').addEventListener('click', () => { app.zmen(q => { ZETV.hakPodlePredlohy(q); }); app.naplnFormular(); });

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    o = ZETV.odvozene(p);
    const dr = p.druh, maJaz = !!o.jaz || dr === 'klic', vy = p.klic.vyrez;
    const ram = dr === 'klic' && vy !== 'hak';   // dutý rám: bez nápisu
    const vroubkyLze = !o.n && dr !== 'klic' && dr !== 'pouzdro';
    // zesílení: u karabinky jen když je silnější než žeton, jinak podle zaškrtnutí (kost ho nemá)
    const zesLze = dr === 'karabina' ? p.karabina.tl > o.Tz + 0.05 : p.jazycek.zesileni && dr !== 'pouzdro' && !(dr === 'klic' && vy === 'kost');
    document.querySelectorAll('[data-druh],[data-zamek],[data-obrys],[data-hrana],[data-vroubky],[data-vroubky-moznost],[data-jaz],[data-poloha],[data-zes],[data-symbol],[data-vlozka],[data-pro-vyrez],[data-zaobl],[data-ne-kost],[data-ne-ram]').forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.druh && !seznam(d.druh).includes(dr)) vid = false;
      if (d.zamek && !o.zamek) vid = false;
      if (d.obrys && d.obrys !== p.obrys.tvar) vid = false;
      if (d.hrana && p.hrana.druh === 'ostra') vid = false;
      if (d.vroubkyMoznost && !vroubkyLze) vid = false;
      if (d.vroubky && !(vroubkyLze && p.hrana.vroubky)) vid = false;
      if (d.jaz && !maJaz) vid = false;
      if (d.poloha && !(p.jazycek.poloha === d.poloha || dr === 'karabina')) vid = false;
      if (d.zes && !zesLze) vid = false;
      if (d.symbol && d.symbol !== p.text.symbol) vid = false;
      if (d.vlozka && (p.text.styl !== 'vlozka' || dr === 'pouzdro' || ram)) vid = false;
      if (d.zaobl && dr === 'klic' && vy !== 'kost') vid = false;   // klíč s hákem a kapka zaoblení přechodu nepoužívají
      if (d.neKost && dr === 'klic' && vy === 'kost') vid = false;
      if (d.neRam && ram) vid = false;
      if (d.proVyrez && !seznam(d.proVyrez).includes(p.klic.vyrez)) vid = false;
      el.hidden = !vid;
    });
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === dr)));
    document.querySelectorAll('#paletaVyrezu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.vyrez === p.klic.vyrez)));
    { const v = p.klic.vyrez;
      $('lKds').textContent = tr(v === 'kost' ? 'Šířka můstku' : 'Šířka držadla u hlavy');
      $('lKdk').textContent = tr(v === 'hak' ? 'Šířka na konci' : 'Šířka konce s okem');
      $('lKdl').textContent = tr(v === 'kost' ? 'Délka můstku' : v === 'hak' ? 'Délka držadla' : 'Délka za hlavou');
      $('lKhs').textContent = tr(v === 'hacek' ? 'Strana mezery' : 'Strana háku'); }
    $('lText').textContent = tr(dr === 'klic' ? 'Nápis na držadle' : dr === 'sada' ? 'Nápis (když chybí jméno)' : 'Nápis na líci');
    // mince a výsledné rozměry
    const m = p.mince, f2 = x => fmt(x, 2);
    const rozD = o.Dz - m.D, rozT = o.Tz - m.T;
    const tridaD = rozD > 1e-9 ? 'chyba-t' : rozD < -0.6 ? 'mez-t' : 'ok-t', tridaT = rozT > 1e-9 ? 'chyba-t' : rozT < -0.6 ? 'mez-t' : 'ok-t';
    $('vyslMince').innerHTML = o.zamek
      ? `<span>${esc(tr('žeton'))} Ø <b class="${tridaD}">${f2(o.Dz)}</b> mm (${rozD > 0 ? '+' : ''}${f2(rozD)})</span><span>${esc(tr('tloušťka'))} <b class="${tridaT}">${f2(o.Tz)}</b> mm (${rozT > 0 ? '+' : ''}${f2(rozT)})</span>`
        + (o.n ? `<span>${esc(tr('nejmenší šířka'))} <b>${f2(o.sirkaZ)}</b> mm</span>` : '')
      : `<span>${esc(tr('kapsa'))} Ø <b>${f2(2 * o.pz.rp)}</b> mm</span><span>${esc(tr('výška pouzdra'))} <b>${f2(o.pz.H)}</b> mm</span>`;
    const rozdil = `${f2(Math.abs(rozD))} mm ${rozD > 0 ? 'širší' : 'užší'}`, rozdilT = `${f2(Math.abs(rozT))} mm ${rozT > 0 ? 'silnější' : 'tenčí'}`;
    $('napMince').textContent = o.zamek
      ? vety(`Proti minci je průměr o ${rozdil} a tloušťka o ${rozdilT}.`, rozD > 0 || rozT > 0 ? 'POZOR – větší rozměr se v zámku zasekne.' : '', `${fmt(o.vrstev, 2)} vrstev po ${fmt(p.tisk.vrstva, 2)} mm.`)
      : tr(`Mince Ø ${f2(m.D)} × ${f2(m.T)} mm se zacvakne pod výstupky (drží o ${f2(o.pz.drzi)} mm na každé straně).`);
    if (o.jaz && dr !== 'karabina') $('napJazycek').textContent = vety(`Jazýček ${fmt(o.jaz.w, 1)} × ${fmt(o.jaz.L, 1)} mm, oko Ø ${fmt(p.jazycek.oko, 1)} mm, kolem oka ${fmt(o.jaz.material, 1)} mm materiálu.`, o.zes ? `Zesílení na ${fmt(o.zes.T, 1)} mm začíná ${fmt(p.jazycek.zesileniOd, 1)} mm za obvodem.` : '');
    else if (dr === 'karabina') $('napJazycek').textContent = tr(o.zes ? `Jazýček k rámu ${fmt(o.jaz.L, 1)} mm, karabinka ${fmt(o.vyska, 1)} mm silná od ${fmt(p.jazycek.zesileniOd, 1)} mm za obvodem (náběh 45°).`
      : `Jazýček k rámu ${fmt(o.jaz.L, 1)} mm, karabinka stejně silná jako žeton (${fmt(o.Tz, 2)} mm).`);
    else $('napJazycek').textContent = o.zes ? tr(`Držadlo se zesílí na ${fmt(o.zes.T, 1)} mm od ${fmt(p.jazycek.zesileniOd, 1)} mm za hlavou.`) : '';
    if (dr === 'klic') {
      const k = p.klic, kl = o.kl, strana = N.hakStrana[k.hakStrana];
      if (k.vyrez === 'hak') {
        const h = kl.hak;
        $('napKlic').textContent = vety(h.lze ? `Celá hlava Ø ${f2(o.Dz)} mm, hák ${strana} (křivka podle předlohy klíče na 1 €), hrot ${fmt(k.hakUhel, 0)}° od čela, hák zasahuje ${fmt(h.hloubka, 1)} mm napříč.`
          : `Celá hlava Ø ${f2(o.Dz)} mm, hrot ${fmt(k.hakUhel, 0)}° od čela – hák nevznikne.`,
        `Držadlo ${f2(k.drzadloS)} → ${f2(k.drzadloK)} mm, oko Ø ${fmt(k.oko, 1)} mm ${fmt(kl.xc, 2)} mm od středu hlavy.`,
        `Zámky se liší – kalibrační sada mění šířku krčku po ${fmt(k.krokKal, 2)} mm.`);
      } else if (k.vyrez === 'kost') {
        $('napKlic').textContent = vety(`Kroužky Ø ${f2(o.Dz)} mm a Ø ${f2(kl.D2)} mm (${kl.m2}), tloušťka ${f2(o.Tz)} mm (projde oběma zámky), stěna ${f2(k.stena)} mm, můstek ${f2(k.drzadloS)} × ${fmt(k.drzadloL, 1)} mm.`,
          kl.kanal >= 1.5 ? `Kanálek v můstku ${fmt(kl.kanal, 1)} mm.` : 'Můstek bez kanálku – kroužky mají samostatné otvory.',
          `Celkem ${fmt(kl.xk + o.R, 1)} mm. Kroužek klíčů se provlékne kterýmkoli kroužkem.`);
      } else {
        const tvar = N.vyrez[k.vyrez];
        $('napKlic').textContent = vety(`${tvar}: hlava Ø ${f2(o.Dz)} mm, stěna ${f2(k.stena)} mm, otvor ${fmt(kl.otvor, 1)} mm dlouhý, konec Ø ${fmt(k.drzadloK, 1)} mm s okem Ø ${fmt(k.oko, 1)} mm, celkem ${fmt(kl.xk + o.R, 1)} mm.`,
          k.vyrez === 'hacek' ? `Mezera ${f2(k.mezera)} mm v rameni ${strana}.` : '', `Kalibrační sada mění stěnu po ${fmt(k.krokKal, 2)} mm.`);
      }
    }
    if (dr === 'karabina') {
      const kb = o.kb;
      $('napKarabina').textContent = `Závora ${fmt(p.karabina.zavora, 1)} × ${fmt(kb.Lg, 1)} mm, otvor nad ní ${fmt(kb.otvor, 1)} mm, vnitřek ${fmt(kb.vnitrek, 1)} mm. Při otevření o ${fmt(kb.delta, 1)} mm se prohne s přetvořením ${fmt(kb.pretvoreni * 100, 1)} %.`;
    }
    if (dr === 'pouzdro') {
      const pz = o.pz;
      $('napPouzdro').textContent = `Kapsa Ø ${f2(2 * pz.rp)} mm, výstupky drží minci o ${f2(pz.drzi)} mm, římsa pod mincí ${fmt(pz.rimsa, 1)} mm. Oblouky ${fmt(pz.Lb, 1)} mm se prohnou o ${f2(pz.delta)} mm (přetvoření ${fmt(pz.pretvoreni * 100, 1)} %).`;
    }
    const r = ZETV.rozvrh(p, o, 'lice');
    $('napText').textContent = !r ? tr(dr === 'pouzdro' ? 'Pouzdro nemá plochu na nápis.' : 'Dutý rám nemá plochu na nápis – nastavuje se jen barva.')
      : vety(r.info.obsah ? `Nápis „${r.info.obsah}“ písmem ${fmt(r.info.vyska, 1)} mm.` : '', dr === 'klic' ? 'Nápis jde na držadlo.' : '',
        `Hloubka nejvýš ${fmt(o.Tz / 3, 2)} mm (třetina tloušťky).`, 'Velká písmena bez diakritiky a číslice.');
    kresliMinci();
  }
  /** Schéma: mince (čárkovaně) a žeton shora, vedle profil tloušťky (zvětšený). */
  function kresliMinci() {
    const sv = $('minceSchema'), m = p.mince, n = x => x.toFixed(1);
    const s = 56 / Math.max(m.D, o.zamek ? o.Dz : 2 * o.pz.Ro), cx = 46, cy = 36;
    const obrys = (D, nn) => (nn ? `<polygon points="${Array.from({ length: nn }, (_, i) => { const a = Math.PI / nn + 2 * Math.PI * i / nn; return n(cx + D / 2 * s * Math.cos(a)) + ',' + n(cy - D / 2 * s * Math.sin(a)); }).join(' ')}"` : `<circle cx="${cx}" cy="${cy}" r="${n(D / 2 * s)}"`);
    let h = `${obrys(o.zamek ? o.Dz : 2 * o.pz.Ro, o.zamek ? o.n : 0)} class="zet"/>${obrys(m.D, o.nM)} class="min"/>`;
    // profil: tloušťka zvětšená 6×
    const px = 110, pw = 170, kz = 6, zt = cy + 14;
    h += `<rect class="min" x="${px}" y="${n(zt - m.T * kz)}" width="${pw}" height="${n(m.T * kz)}"/>`;
    const tz = o.zamek ? o.Tz : o.pz.H;
    h += `<rect class="zet" x="${px + 6}" y="${n(zt - tz * kz)}" width="${pw - 12}" height="${n(tz * kz)}"/>`;
    h += `<text x="${px + pw / 2}" y="${n(zt - Math.max(m.T, tz) * kz - 4)}" text-anchor="middle">${esc(tr(o.zamek ? 'tloušťka (6× zvětšená)' : 'výška pouzdra (6× zvětšená)'))}</text>`;
    h += `<text x="${cx}" y="72" text-anchor="middle">${esc(tr('mince čárkovaně'))}</text><text x="${px + pw / 2}" y="72" text-anchor="middle">${fmt(m.T, 2)} → ${fmt(tz, 2)} mm</text>`;
    sv.innerHTML = h;
  }

  /* ---------- přepočet ---------- */
  let klicKal = '';
  function prepocitej() {
    p = app.p;
    // výběr „Nejlépe sedí č.“ patří k řadě hodnot – po změně mince, druhu nebo tvaru by ukazoval na jiné číslo
    const kk = [p.druh, p.mince.D, p.mince.T, p.klic.vyrez].join('|');
    if (kk !== klicKal) { klicKal = kk; for (const k of Object.keys(nejlepe)) delete nejlepe[k]; }
    $('souhrnOprav').innerHTML = ''; $('stavOprav').textContent = '';
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = ZETV.kontroly(p);
    o = ZETV.odvozene(p);
    model = null; chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    if (wasm) {
      try {
        model = ZETV.postav(wasm, p, { kalibrace: stavZobr.rezim === 'kalibrace' });
        H = H.concat(ZETV_STAVBA.kontrolyModelu(p, model));
      } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby: chyby ? '' : chybaStavby, boxy: ['boxMince', 'boxProvedeni'] });
    $('btnOpravitVse').disabled = !H.some(h => h.uroven !== 'info' && h.oprava);
    souhrny(); vypisVysledky(); vypisPevnost(); vypisKalibraci(); vypisTisk(); vypisKusovnik(); exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }

  /* ---------- souhrny a výsledky ---------- */
  function souhrny() {
    const m = p.mince;
    TrubkyGui.souhrn('sMince', `${ZETV.nazevMince(p)}`, true);
    TrubkyGui.souhrn('sVule', o.zamek ? `Ø ${fmt(p.vule.D, 2)} · T ${fmt(p.vule.T, 2)} mm` : tr(`sloní noha ${fmt(p.vule.slon, 2)} mm`), true);
    TrubkyGui.souhrn('sObrys', p.druh === 'pouzdro' ? tr(N.hrana[p.hrana.druh]) : (o.n ? `${o.n}-úhelník` : tr('kruh')) + ' · ' + tr(N.hrana[p.hrana.druh]) + (p.hrana.vroubky && !o.n ? ' · ' + tr('vroubky') : ''), true);
    TrubkyGui.souhrn('sJazycek', o.jaz ? `${fmt(o.jaz.w, 1)} × ${fmt(o.jaz.L, 1)} mm` + (o.zes ? ` · ${fmt(o.zes.T, 1)} mm` : '') : o.zes ? `${fmt(o.zes.T, 1)} mm` : '', true);
    TrubkyGui.souhrn('sKlic', p.klic.vyrez === 'hak' ? `${tr(N.vyrez.hak)} ${tr(N.hakStrana[p.klic.hakStrana])}, ${fmt(p.klic.drzadloS, 2)} → ${fmt(p.klic.drzadloK, 2)} mm` : `${tr(N.vyrez[p.klic.vyrez])}, ${tr('stěna')} ${fmt(p.klic.stena, 2)} mm`, true);
    TrubkyGui.souhrn('sKarabina', `${fmt(p.karabina.delka, 0)} × ${fmt(p.karabina.sirka, 0)} · ${tr('mezera')} ${fmt(p.karabina.mezera, 2)}`, true);
    TrubkyGui.souhrn('sPouzdro', `Ø ${fmt(m.D + p.pouzdro.vule, 2)} · ${tr('výstupek')} ${fmt(p.pouzdro.vystupek, 2)}`, true);
    TrubkyGui.souhrn('sSada', `${p.sada.pocet} × ${tr(N.podtyp[p.sada.podtyp])}`, true);
    const lic = ZETV.rozvrh(p, o, 'lice');
    TrubkyGui.souhrn('sText', tr(ZETV.BARVY[p.vzhled.barva].nazev) + (lic && lic.info.symbol !== 'zadny' ? ' · ' + tr(N.symbol[lic.info.symbol]) : '') + (lic && lic.info.obsah ? ` · „${lic.info.obsah}“` : ''), true);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  const cas = m => (m < 60 ? m + ' min' : fmt(m / 60, 1) + ' h');
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d'), m = p.mince;
    let h = box('Druh', N.druh[p.druh], ZETV.nazevMince(p));
    if (o.zamek) {
      h += box('Průměr žetonu', `${fmt(o.Dz, 2)} mm`, `mince ${fmt(m.D, 2)} mm, vůle ${fmt(p.vule.D, 2)}`, o.Dz > m.D ? 'chyba-t' : 'ok-t');
      h += box('Tloušťka v zámku', `${fmt(o.Tz, 2)} mm`, `mince ${fmt(m.T, 2)} mm, vůle ${fmt(p.vule.T, 2)}`, o.Tz > m.T ? 'chyba-t' : 'ok-t');
      if (o.n) h += box('Nejmenší šířka', `${fmt(o.sirkaZ, 2)} mm`, `${o.n}-úhelník, mince ${fmt(o.sirkaMince, 2)} mm`);
      h += box('Vrstvy', `${fmt(o.vrstev, 2)} ×`, `po ${fmt(p.tisk.vrstva, 2)} mm`, Math.abs(o.vrstev - Math.round(o.vrstev)) * p.tisk.vrstva > 0.012 ? 'mez-t' : 'ok-t');
    } else h += box('Kapsa', `Ø ${fmt(2 * o.pz.rp, 2)} mm`, [`výška pouzdra ${fmt(o.pz.H, 2)} mm`, `výstupky drží o ${fmt(o.pz.drzi, 2)} mm`].map(tr).join(', '));
    if (o.zes) h += box('Zesílení', `${fmt(o.zes.T, 2)} mm`, `od ${fmt(p.jazycek.zesileniOd, 1)} mm za obvodem, náběh 45°`);
    if (model) {
      const mat = ZETV.MATERIALY[p.tisk.material];
      const V = model.dily.reduce((s, d) => s + d.objem, 0) * p.tisk.kusu, od = ZETV.odhadSlicer(model.dily, p);
      const q = G3D.obal(model.dily[0].poz);
      h += box('Rozměry dílu', `${fmt(q[3] - q[0], 1)} × ${fmt(q[4] - q[1], 1)} × ${fmt(q[5] - q[2], 2)} mm`, model.dily.length > 1 ? esc(tr(model.dily[0].nazev)) + ` (+ ${model.dily.length - 1})` : 'v tiskové poloze');
      h += box('Objem', `${fmt(V / 1000, 2)} cm³`, `počet dílů: ${model.dily.length * p.tisk.kusu}`);
      h += box('Hmotnost', `${fmt(od.g, 1)} g`, `${mat.nazev}, výplň ${fmt(p.tisk.vypln, 0)} %`);
      h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
      h += box('Doba tisku', `≈ ${cas(od.minut)}`, 'hrubý odhad');
    } else h += box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', esc(chybaStavby));
    el.innerHTML = h;
    karta.innerHTML = `<div class="titul">${esc(tr(N.druh[p.druh]))}</div>`
      + (o.zamek ? `<span>${esc(tr('žeton'))}</span> <b>Ø ${fmt(o.Dz, 2)} × ${fmt(o.Tz, 2)}</b> mm<br>` : `<span>${esc(tr('kapsa'))}</span> <b>Ø ${fmt(2 * o.pz.rp, 2)}</b> mm<br>`)
      + `<span>${esc(tr('mince'))}</span> <b>Ø ${fmt(m.D, 2)} × ${fmt(m.T, 2)}</b> mm`;
    if (model) {
      const kont = model.dily.concat(model.kalibrace).map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx), r: G3D.rozborTisku(d, p.tisk.uhel) }));
      $('vSit').innerHTML = kont.map(({ d, k: s, r }) => {
        const dobra = s.uzavrena && (d.teles === 1 || d.vlozka);
        const zam = d.zamek && !d.vlozka ? `v zámku max ${fmt(ZETV_STAVBA.maxZVKruhu(d, p.mince.D), 2)} mm` : '';
        return box(d.nazev, dobra ? '✔ těsná síť' : '✖ netěsná', [`${s.trojuhelniku} trojúhelníků`, `převis ${fmt(r.previs, 1)} mm²`, zam].filter(Boolean).map(tr).join(' · '), dobra && r.previs < 1 ? 'ok-t' : 'chyba-t');
      }).join('') + box('Stavba', `${model.cas} ms`, 'manifold-3d');
    } else $('vSit').innerHTML = '';
  }
  function vypisPevnost() {
    const f = ZETV.fyzika(p), el = $('vPevnost');
    const tridaK = k => (k >= 2 ? 'ok-t' : k >= 1 ? 'mez-t' : 'chyba-t');
    let h = box('Síla', `${fmt(f.F, 0)} N`, `dovolené napětí ≈ ${fmt(f.dovolene, 0)} MPa (${ZETV.MATERIALY[p.tisk.material].nazev})`);
    for (const x of f.polozky) h += box(x.nazev, `${fmt(x.sigma, 1)} MPa`, `bezpečnost ${fmt(Math.min(x.k, 99), 1)}× · ${esc(tr(x.pozn))}`, tridaK(x.k));
    if (f.zavora) h += box('Závora – ohnutí', `${fmt(f.zavora.pretvoreni * 100, 2)} %`, `o ${fmt(f.zavora.delta, 1)} mm na délce ${fmt(f.zavora.Lg, 1)} mm, mez ≈ ${fmt(f.zavora.mez * 100, 1)} %`, f.zavora.pretvoreni < f.zavora.mez ? 'ok-t' : 'chyba-t');
    if (f.oblouky) h += box('Pružné oblouky', `${fmt(f.oblouky.pretvoreni * 100, 2)} %`, `o ${fmt(f.oblouky.delta, 2)} mm na délce ${fmt(f.oblouky.Lb, 1)} mm, mez ≈ ${fmt(f.oblouky.mez * 100, 1)} %`, f.oblouky.pretvoreni < f.oblouky.mez ? 'ok-t' : 'chyba-t');
    if (f.nejslabsi) h += box('Nejslabší místo', esc(tr(f.nejslabsi.nazev)), `bezpečnost ${fmt(Math.min(f.nejslabsi.k, 99), 1)}×`, tridaK(f.nejslabsi.k));
    if (!f.polozky.length && !f.zavora && !f.oblouky) h += box('Obyčejný žeton', 'bez namáhání', 'nic se netahá – jen tloušťka a průměr');
    h += box('Doporučení', '100 % výplň', '4 perimetry, PETG pro karabinku a pouzdro');
    el.innerHTML = h;
  }

  /* ---------- kalibrace ---------- */
  function vypisKalibraci() {
    const R = ZETV.kalibrace(p), el = $('kalRady');
    el.innerHTML = R.map(r => {
      const nej = nejlepe[r.id] || 0, akt = ZETV.vezmi(p, r.pole);
      const nove = nej ? fmt(r.prevod(r.hodnoty[nej - 1]), 2) : '', ted = fmt(akt, 2);
      const stav = tr(r.pole === 'klic.stena' ? `nyní stěna rámu ${ted} mm` : r.pole === 'klic.drzadloS' ? `nyní šířka krčku ${ted} mm` : `nyní vůle ${ted} mm`)
        + (nej ? ` → ${nove} mm` : '');
      return `<div class="kal-rada" data-rada="${r.id}"><h4>${esc(tr(r.nazev))}</h4><div class="napoveda">${esc(tr(r.navod))}</div>`
        + `<div class="hodnoty">${r.hodnoty.map((x, i) => `<span class="${nej === i + 1 ? 'vybrano' : ''}">${i + 1}: ${fmt(x, 2)}</span>`).join('')}<span>${esc(tr(r.jednotka))}</span></div>`
        + `<div class="radek"><label>${esc(tr('Nejlépe sedí č.'))} <select data-kalr="${r.id}" aria-label="${esc(tr('Nejlépe sedí'))} – ${esc(tr(r.nazev))}"><option value="0">–</option>${r.hodnoty.map((_, i) => `<option value="${i + 1}"${nej === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>`
        + `<button type="button" class="tl" data-kalp="${r.id}"${nej ? '' : ' disabled'}>✔ ${esc(tr('Použít'))}</button><span class="napoveda">${esc(stav)}</span></div></div>`;
    }).join('');
    el.querySelectorAll('[data-kalr]').forEach(s => s.addEventListener('change', () => { nejlepe[s.dataset.kalr] = Number(s.value); vypisKalibraci(); }));
    el.querySelectorAll('[data-kalp]').forEach(b => b.addEventListener('click', () => {
      const r = ZETV.kalibrace(app.p).find(x => x.id === b.dataset.kalp), i = nejlepe[r.id];
      if (!i) return;
      const h = r.prevod(r.hodnoty[i - 1]);
      app.zmen(q => ZETV.poloz(q, r.pole, h));
      app.naplnFormular();
      Dialog.info(r.pole === 'klic.stena' ? `Nastavena stěna rámu ${fmt(h, 2)} mm (vzorek č. ${i}). Vrátíte ji tlačítkem Zpět.` : r.pole === 'klic.drzadloS' ? `Nastavena šířka krčku ${fmt(h, 2)} mm (vzorek č. ${i}). Vrátíte ji tlačítkem Zpět.` : `Nastavena vůle ${fmt(h, 2)} mm (vzorek č. ${i}). Vrátíte ji tlačítkem Zpět.`);
    }));
  }

  function vypisTisk() {
    const mat = ZETV.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, 'PETG pružnější (karabinka, pouzdro), PLA tužší');
    if (model) {
      const pr = model.dily.map(d => G3D.rozborTisku(d, p.tisk.uhel)), prev = pr.reduce((s, x) => s + x.previs, 0), most = pr.reduce((s, x) => s + x.most, 0);
      h += box('Převisy', prev < 1 ? 'žádné' : `${fmt(prev, 0)} mm²`, most > 1 ? `mosty ${fmt(most, 0)} mm² (písmo na rubu)` : `nad ${fmt(p.tisk.uhel, 0)}° od svislice`, prev < 1 ? 'ok-t' : 'mez-t');
      h += box('Na podložce', fmt(ZETV_STAVBA.plochaNaPodlozce(model.dily[0]), 0) + ' mm²', 'celou spodní plochou');
    }
    if (o.zamek) h += box('Vrstvy', `${fmt(o.vrstev, 2)} × ${fmt(p.tisk.vrstva, 2)} mm`, 'tloušťka by měla být násobkem vrstvy');
    h += box('Doporučení', '100 % výplň', '4 perimetry, vrstva 0,2 mm, lícem nahoru');
    $('vTisk').innerHTML = h;
    $('napTisk').textContent = {
      obycejny: 'Žeton se tiskne naplocho lícem nahoru. Spodní hrana je sražená 45° – první vrstva se rozteče a průměr by jinak narostl.',
      ocko: 'Naplocho lícem nahoru, oko je svislá díra. Zesílený jazýček roste náběhem 45° až za zámkem – nic nepřevisá.',
      klic: 'Klíč naplocho, všechny otvory jsou svislé skrz – tiskne se bez podpor. Rámy z PETG, 100 % výplň; kalibrační sadu tiskněte stejně (číslo je na štítku za okem).',
      karabina: 'Naplocho z PETG: mezera závory leží v rovině podložky (svislé stěny). Po tisku závoru několikrát ohněte, ať se uvolní.',
      pouzdro: 'Naplocho dnem dolů: výstupky mají spodek i vršek 45°, pružné oblouky jsou oddělené svislou štěrbinou.',
      sada: 'Žetony vedle sebe s nastaveným rozestupem, každý se svým jménem. Vložky tiskněte jiným filamentem (výměna barvy).',
    }[p.druh];
  }
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = ZETV.kusovnik(p, model);
    $('kusovnik').innerHTML = `<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr</th><th>Pozn.</th></tr></thead><tbody>`
      + r.map(x => {
        let roz = '';
        if (x.d) { const b = G3D.obal(x.d.poz); roz = `${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 2)}`; }
        return `<tr class="${x.druh}"><td>${esc(tr(x.nazev))}</td><td class="c">${x.ks}</td><td class="c">${roz}</td><td>${esc(tr(x.pozn))}</td></tr>`;
      }).join('') + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl (rozměr v tiskové poloze), 🛒 = nakupovaný díl.</p>';
  }

  /* ---------- Kontrola: Opravit vše ---------- */
  $('btnOpravitVse').addEventListener('click', () => {
    $('stavOprav').textContent = tr('Opravuji…');
    setTimeout(() => {
      const R = ZETV.opravVse(app.p);
      if (R.kroky.length) { app.nahrad(R.p); }
      $('souhrnOprav').innerHTML = R.kroky.length
        ? `<div class="souhrn-oprav">${esc(tr('Provedené opravy (vrátíte je Zpět ↶)'))}:<ol>${R.kroky.map(k => `<li>${esc(tr(k.nalez))} → <b>${esc(tr(k.oprava.text))}</b></li>`).join('')}</ol>${R.zbyva.length ? `<div>${esc(tr('Zbývá bez automatické opravy'))}: ${R.zbyva.length}</div>` : ''}</div>`
        : `<div class="souhrn-oprav">${esc(tr('Nic k automatické opravě.'))}</div>`;
      $('stavOprav').textContent = tr(R.zbyva.length ? `zbývá ${R.zbyva.length}` : 'vše opraveno');
    }, 20);
  });

  /* ---------- náhled ---------- */
  const mezera = () => (app.p.druh === 'sada' ? app.p.sada.rozestup : 6);
  const kusy = () => ZETV.rozlozeni(model.dily, app.p.tisk.kusu, mezera(), 200);
  function zajistiKalibraci() {
    if (model && !model.kalibrace.length) {
      try { model.kalibrace = ZETV.postav(wasm, app.p, { kalibrace: true }).kalibrace; } catch (e) { Dialog.chyba('Kalibrační vzorky nelze sestavit: ' + (e && e.message || e)); return false; }
    }
    return !!model;
  }
  function zobraz(novyPohled) {
    document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim;
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(model.kalibrace.length ? G3D.tiskoveRozlozeni(model.kalibrace, 1, 6, 200) : null, { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else nahled.nastav(model.sestava.filter(d => !d.kontext || stavZobr.mince), { novyPohled });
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
  TrubkyGui.pripoj({ klic: 'webapp_zeton_vozik_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of ZETV.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = ZETV.predvolba(v.id), a = app.p;
        const mat = v.p.tisk && v.p.tisk.material;
        q.tisk = ZETV.kopie(a.tisk); if (mat) q.tisk.material = mat;
        q.pevnost = ZETV.kopie(a.pevnost);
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
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'zeton do voziku - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Žeton'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2) return;
    for (const d of model.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">${esc(tr('jen tento díl'))}</span>`;
      // poloha z rozložení všech dílů – vložka pak ve sliceru sedí přesně v těle
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(kusy().filter(x => x.jmeno === d.jmeno), 'zeton do voziku - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  function exportKalibrace() {
    if (!lzeExport() || !zajistiKalibraci()) return;
    app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.kalibrace, 1, 6, 200), 'zeton do voziku - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
  }
  $('btnKalibrace').addEventListener('click', exportKalibrace);
  $('btnKalibrace2').addEventListener('click', exportKalibrace);

  /* ---------- výkres ---------- */
  function vykresTed() {
    const d = new Date(), mat = ZETV.MATERIALY[app.p.tisk.material];
    let pohledy = [];
    if (wasm) { try { pohledy = ZETV.postav(wasm, app.p, { pohledy: true }).pohledy; } catch (e) { /* výkres bez pohledů */ } }
    const kus = model ? ZETV.kusovnik(app.p, model).sort((a, b) => (b.druh === 'nakup') - (a.druh === 'nakup')).map(x => [x.nazev, x.ks, x.pozn]) : [];   // nakupované napřed – při dlouhé sadě se nevejdou poslední
    const g = model ? ZETV.odhadSlicer(model.dily, Object.assign({}, app.p, { tisk: Object.assign({}, app.p.tisk, { kusu: 1 }) })).g : 0;
    return ZETV_VYK.vykres(app.p, ZETV.odvozene(app.p), { datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, pohledy, kusovnik: kus, hmotnost: g, material: mat.nazev });
  }
  function kresliVykres() { $('vykresNahled').innerHTML = ZETV_VYK.svg(vykresTed()); }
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
      const doc = ZETV_VYK.pdf(window.jspdf.jsPDF, vykresTed(), { pismo, nazev: app.p.nazev || 'Žeton do vozíku' });
      app.stahni(doc.output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => app.stahni(ZETV_VYK.svg(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml');
  $('btnVykresPdf').addEventListener('click', vykresPdf); $('btnVykresPdf2').addEventListener('click', vykresPdf);
  $('btnVykresSvg').addEventListener('click', vykresSvg); $('btnVykresSvg2').addEventListener('click', vykresSvg);
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && (stavZobr.rezim === 'tisk' || stavZobr.rezim === 'kalibrace')); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tMince', h => { stavZobr.mince = h; zobraz(false); }, true);
  app.prepinac('tTisk', h => {
    if (h) stavZobr.rezim = 'tisk';
    else if (stavZobr.rezim === 'tisk') stavZobr.rezim = 'dily';
    zobraz(true);
  });

  /* ---------- start ---------- */
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; prepocitej(); },
    },
  });
  window.ZETV_UI = { get p() { return app.p; }, get model() { return model; }, prepocitej, nahled, app, nastavRezim, vykresTed };
})();
