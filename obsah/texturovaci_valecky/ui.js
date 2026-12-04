/* Texturovací válečky: ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro válečky zvláštní: druh, vzor a jeho parametry, obrázek, výsledky, výpočty pro hlínu,
   simulace otisku do plátu s odvalením a PNG, kusovník, výkres, exporty). */
/* global TVAL, TVAL_VZORY, TVAL_VYK, TVAL_NAHLED, PANTO_SAB, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const N = TVAL.NAZVY, fmt = TVAL.fmt, VZ = TVAL_VZORY;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, o = null, wasm = null, model = null, chybaStavby = '', chybaJadra = '', klicModelu = '', otisk = null;
  const stavZobr = { rezim: 'sestava' };
  const nahled = TVAL_NAHLED.vytvorNahled($('platno'));

  const app = G3D.aplikace({
    typ: 'texturovaci_valecky', nazev: 'Texturovací válečky', klic: 'webapp_texturovaci_valecky', soubor: 'texturovaci_valecek',
    normalizuj: TVAL.normalizuj, vychozi: () => TVAL.predvolba('rybikost'),
    ulozProjekt: TVAL.ulozProjekt, nactiProjekt: TVAL.nactiProjekt, popis: TVAL.popis,
    vezmi: TVAL.vezmi, poloz: TVAL.poloz, diry: true,
    predNaplnenim: q => poleVzoru(q),
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(),
    pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Texturovací váleček'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', n: 'tNavic' },
    cilPole: c => (c.startsWith('vzor.par.') ? document.querySelector(`[data-p="${c}"]`) : null),
    zmenaTematu: () => { nahled.barvy(css('--border-strong'), css('--border'), css('--text')); kresliVzor(); kresliOtisk(); },
  });

  /* ---------- nabídky formuláře ---------- */
  function moznosti(sel, obj) {
    const h = sel.value;
    sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
    if (h && obj[h] !== undefined) sel.value = h;
  }
  const mapa = (obj, f) => Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, f(v, k)]));
  $('f_vzor').innerHTML = `<optgroup label="Pro keramiku">${VZ.VLASTNI.map(v => `<option value="${v.id}">${esc(v.ikona + ' ' + v.nazev)}</option>`).join('')}</optgroup>`
    + `<optgroup label="Z knihovny povrchů">${VZ.SEZNAM().filter(v => !VZ.vlastni(v.id)).map(v => `<option value="${v.id}">${esc((v.ikona || '') + ' ' + v.nazev)}</option>`).join('')}</optgroup>`;
  moznosti($('f_vp'), N.pismo);
  moznosti($('f_rp'), N.polarita);
  moznosti($('f_kt'), N.kruzky);
  moznosti($('f_ot'), N.osa);
  moznosti($('f_ut'), N.rukojet);
  moznosti($('f_cu'), N.uchyt);
  moznosti($('f_material'), mapa(TVAL.MATERIALY, m => m.nazev));

  // vzor: vlastní obsluha (nový vzor = jeho výchozí parametry)
  $('f_vzor').addEventListener('change', e => {
    const id = e.target.value;
    if (id === app.p.vzor.id) return;
    app.zmen(q => { q.vzor.id = id; q.vzor.par = {}; });
    app.naplnFormular();
  });
  // parametry vzoru = pole data-p="vzor.par.<id>" (formulář je delegovaný – funguje i pro pole přidaná za běhu)
  let parVzoru = '';
  function poleVzoru(q) {
    const def = VZ.podleId(q.vzor.id);
    if (!def || parVzoru === def.id) return;
    parVzoru = def.id;
    $('vzorPar').innerHTML = def.parametry.map(x => {
      const cele = x.krok >= 1;
      return `<div class="pole"><label for="f_vp_${x.id}">${esc(x.nazev)}</label><input type="text" inputmode="${cele ? 'numeric' : 'decimal'}" id="f_vp_${x.id}" data-p="vzor.par.${x.id}" data-krok="${x.krok}" title="${fmt(x.min, 3)} – ${fmt(x.max, 3)}"></div>`;
    }).join('');
  }

  // druh = dlaždice: vzor, reliéf i tisk zůstávají
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    const druh = b.dataset.dlazdice;
    if (druh === app.p.druh) return;
    app.zmen(q => { q.druh = druh; });
    app.naplnFormular();
    nahled.pohled('iso');
  }));

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    const def = VZ.podleId(p.vzor.id) || {};
    const pravidla = {
      druh: v => seznam(v).includes(p.druh), text: () => !!def.text, netext: () => !def.text, obr: () => !!def.obrazek,
      kruzky: () => p.kruzky.typ === 'oba', osa: v => p.osa.typ === v, nekal: () => p.druh !== 'kalibrace',
    };
    const sel = Object.keys(pravidla).map(k => `[data-${k}]`).join(',');
    document.querySelectorAll(sel).forEach(el => {
      if (el.closest('#paletaDruhu')) return;
      let vid = true;
      for (const [k, f] of Object.entries(pravidla)) if (el.dataset[k] !== undefined && !f(el.dataset[k])) vid = false;
      el.hidden = !vid;
    });
    $('f_vzor').value = p.vzor.id;
    $('lDelka').textContent = p.druh === 'kolecko' ? 'Šířka kolečka' : p.druh === 'navlek' ? 'Délka návleku' : 'Délka';
    const plocha = p.druh === 'deska' || p.druh === 'kalibrace';
    $('btnOdval').hidden = plocha; $('rozsahOtisk').hidden = plocha;
  }

  /* ---------- obrázek → výšková mapa ---------- */
  $('btnObrazek').addEventListener('click', () => $('souborObr').click());
  $('souborObr').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const url = URL.createObjectURL(f);
      const img = await new Promise((ok, chyba) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => chyba(new Error('obrázek nejde přečíst')); i.src = url; });
      URL.revokeObjectURL(url);
      const k = Math.min(1, 160 / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.max(2, Math.round(img.naturalWidth * k)), h = Math.max(2, Math.round(img.naturalHeight * k));
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(img, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data, b = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) b[i] = Math.round(0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]);
      let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
      const ob = { w, h, d: btoa(s) };
      app.zmen(q => { if (q.vzor.id !== 'obrazek') { q.vzor.id = 'obrazek'; q.vzor.par = {}; } q.vzor.obrazek = ob; });
      app.naplnFormular();
    } catch (err) { Dialog.chyba('Obrázek nejde načíst: ' + (err && err.message || err)); }
  });

  /* ---------- přepočet ---------- */
  const klicGeometrie = q => JSON.stringify([q.druh, q.diry, q.vzor, q.relief, q.valec, q.kruzky, q.osa, q.rukojet, q.kolecko, q.navlek, q.deska, q.kalibrace, q.sit, q.tisk.uhel, q.tisk.pojistka, q.tisk.vyska]);
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    try { o = TVAL.odvozene(p); } catch (e) { o = null; }
    let H = o ? TVAL.kontroly(p, o) : [{ uroven: 'chyba', text: 'Parametry nejde spočítat.', pole: ['druh'] }];
    chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    const kl = klicGeometrie(p);
    if (kl !== klicModelu) { model = null; otisk = null; }
    if (wasm && !chyby && o) {
      try {
        if (!model) { model = TVAL.postav(wasm, p, { o }); klicModelu = kl; otisk = TVAL.otisk(model); }
        model.o = o;
        H = H.concat(TVAL.kontrolyModelu(p, model));
      } catch (e) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (wasm) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit – opravte chybu v záložce Kontrola.'; }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxVzor', 'boxValec'] });
    if (!o) return;
    souhrny();
    napovedy();
    kresliVzor();
    vypisVysledky();
    vypisVypocty();
    vypisTisk();
    vypisKusovnik();
    exportDilu();
    if (!$('otiskPlatno').closest('[hidden]')) kresliOtisk();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }
  const valcovy = () => TVAL.valcovy(p.druh);
  function souhrny() {
    const S = TrubkyGui.souhrn, def = o.vz.def;
    S('sVzor', p.druh === 'kalibrace' ? '' : `${def.nazev}${def.text ? ` „${p.vzor.text}“` : ''} · ${o.n}×`, true);
    S('sRelief', p.druh === 'kalibrace' ? `úkos ${fmt(p.relief.ukos, 0)}°` : `${fmt(p.relief.hloubka, 1)} mm · ${p.relief.polarita} · ${fmt(p.relief.ukos, 0)}°`, true);
    S('sValec', `Ø ${fmt(o.D, 1)} × ${fmt(o.L, 0)}`, true);
    S('sKruzky', o.kruzky ? `Ø ${fmt(2 * o.Rk, 1)} · plát ${fmt(o.plat, 1)}` : 'bez', o.kruzky);
    S('sOsa', p.osa.typ === 'tyc' ? `tyč Ø ${fmt(p.osa.d, 1)}` : `čepy Ø ${fmt(p.osa.d, 1)}`, true);
    S('sKolecko', `osa Ø ${fmt(p.kolecko.osaD, 1)} · ${p.kolecko.uchyt === 'sroub' ? 'šroub' : 'čep'}`, true);
    S('sNavlek', `Ø ${fmt(p.navlek.trubka, 1)} · ${o.segmentu} × ${fmt(o.Ls, 0)} mm`, true);
    S('sDeska', o.desW ? `${fmt(o.desW, 0)} × ${fmt(o.desL, 0)}` : '', true);
    S('sKalibrace', o.kal ? `${o.kal.hloubky.length} × ${o.kal.zebra.length} polí` : '', true);
  }
  function napovedy() {
    // každá věta zvlášť (vlastní textový uzel – překlad celých vět, žádné české vložky)
    $('napRelief').innerHTML = p.druh === 'kalibrace' ? '<span>Úkos platí pro boky žeber kalibračního vzorku.</span>'
      : `<span>${p.relief.polarita === 'pozitiv' ? 'Motiv na válečku vystupuje – v hlíně bude prohlubeň.' : 'Motiv je do válečku vyhloubený – v hlíně vystoupí.'}</span> `
        + `<span>${valcovy() && p.tisk.pojistka ? `Boky reliéfu nejméně ${fmt(p.relief.ukos, 0)}° od kolmice, spodní boky (tisk nastojato) ≤ ${fmt(p.tisk.uhel, 0)}° od svislice.` : `Boky reliéfu nejméně ${fmt(p.relief.ukos, 0)}° od kolmice.`}</span>`;
    if (valcovy()) {
      $('napValec').textContent = `Základ reliéfu Ø ${fmt(2 * o.Rb, 2)} mm, stěna pod reliéfem ${fmt(o.stena, 2)} mm, díra Ø ${fmt(2 * o.rb, 2)} mm. Vzor ${fmt(o.zb - o.za, 1)} mm podél osy.`;
      $('napKruzky').textContent = o.kruzky ? `Kroužky Ø ${fmt(2 * o.Rk, 2)} mm jedou po podložce: plát ${fmt(o.plat, 1)} mm, pod otiskem zbude ${fmt(o.podOtiskem, 1)} mm. Horní kroužek má pod sebou kužel 40° (tisk bez podpor).`
        : 'Bez kroužků určuje tloušťku plátu ruka – nebo použijte vodicí lišty.';
    }
    if (o.ruk) $('napOsa').textContent = o.ruk.cep ? `Čepy Ø ${fmt(p.osa.d, 1)}: hlava, ${fmt(o.ruk.Lr + 1, 0)} mm pro rukojeť a ${fmt(o.ruk.cep.Li, 0)} mm do válečku (otvor Ø ${fmt(2 * o.rb, 2)}). Rukojeť nasaďte na čep a ten zatlačte do válečku.`
      : `Tyč Ø ${fmt(p.osa.d, 1)} × ${fmt(Math.ceil(o.ruk.tycDelka / 5) * 5, 0)} mm, rukojeti s otvorem Ø ${fmt(2 * o.ruk.rbh, 2)} se volně točí, na koncích matice.`;
    if (o.vid) $('napKolecko').innerHTML = `<span>Vidlice ${fmt(-o.vid.xKonec + o.vid.a / 2, 0)} × ${fmt(o.vid.B, 1)} × ${fmt(o.vid.t, 1)} mm, drážka ${fmt(o.vid.g, 2)} mm, otvor pro osu Ø ${fmt(o.vid.dHole1, 2)} vodorovně.</span> `
      + (o.vid.dHole2 !== o.vid.dHole1 ? `<span>Ve druhém rameni Ø ${fmt(o.vid.dHole2, 2)} – čep drží na přesah.</span> ` : '')
      + `<span>${p.diry === 'kruh' ? 'Otvory jsou kruhové (strop převisá).' : 'Otvory jsou kapky se špičkou nahoru (tisk bez podpor).'}</span>`;
    if (p.druh === 'navlek') $('napNavlek').innerHTML = `<span>Návlek Ø ${fmt(o.D, 1)} (díra Ø ${fmt(2 * o.rb, 2)}), segmentů: ${o.segmentu}, délka ${fmt(o.Ls, 1)} mm.</span> `
      + (o.zamek ? `<span>Zámek: osazení ${fmt(o.hz, 0)} mm, zubů ${p.navlek.zuby} (jeden dvojitý – vzor navazuje jen v jedné poloze).</span> ` : '')
      + (p.navlek.zebra ? `<span>Přítlačných žeber: ${p.navlek.zebra}.</span>` : '');
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  function kresliVzor() {
    const c = $('vzorNahled'); if (!c || !o) return;
    const g = c.getContext('2d'), W = c.width, H = c.height, img = g.createImageData(W, H);
    const rgb = s => { g.fillStyle = s; const h = g.fillStyle; return h.startsWith('#') ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : [128, 128, 128]; };
    const a = rgb(css('--bg-input') || '#fff'), b = rgb(css('--accent') || '#36c');
    const pom = o.vz.pomer, S = 2 * Math.max(1, pom), f = o.vz.f, hod = new Float32Array(W * H);
    let mn = 1, mx = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = p.druh === 'kalibrace' ? 0 : f(((x + 0.5) / W * S) % 1, (((1 - (y + 0.5) / H) * S / pom) % 1 + 1) % 1);
      hod[y * W + x] = v; if (v < mn) mn = v; if (v > mx) mx = v;
    }
    const roz = mx - mn > 1e-3 ? mx - mn : 1;   // roztáhnout kontrast, ať je motiv vidět i u vzorů s malým rozptylem
    for (let i = 0; i < W * H; i++) {
      const v = (hod[i] - mn) / roz, k = 4 * i;
      for (let q = 0; q < 3; q++) img.data[k + q] = Math.round(a[q] + (b[q] - a[q]) * v);
      img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    $('vzorInfo').textContent = p.druh === 'kalibrace' ? '' : p.vzor.osa && o.zona > 0
      ? `dlaždice ${fmt(o.tileW, 1)} × ${fmt(o.tileH, 1)} mm · ${o.n}× po obvodu · ${o.m}× podél osy (motiv tak, jak bude v hlíně)`
      : `dlaždice ${fmt(o.tileW, 1)} × ${fmt(o.tileH, 1)} mm · ${o.n}× po obvodu (motiv tak, jak bude v hlíně)`;
    $('infoObr').textContent = p.vzor.obrazek ? `${p.vzor.obrazek.w} × ${p.vzor.obrazek.h} px` : 'žádný obrázek';
  }
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d');
    if (!model) { el.innerHTML = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', chybaStavby); karta.innerHTML = ''; $('vSit').innerHTML = ''; $('tabDily').innerHTML = ''; return; }
    const mat = TVAL.MATERIALY[p.tisk.material], dily = model.dily, m = model.mapa;
    const V0 = dily.reduce((s, d) => s + d.objem * (d.ks || 1), 0), kusu = dily.reduce((s, d) => s + (d.ks || 1), 0);
    const od = G3D.odhadTisku(V0, mat.hustota, { dilu: kusu });
    let h = '';
    if (valcovy()) {
      h += box(p.druh === 'navlek' ? 'Návlek' : p.druh === 'kolecko' ? 'Kolečko' : 'Váleček', `Ø ${fmt(o.D, 1)} × ${fmt(o.L, 0)}`, `základ Ø ${fmt(2 * o.Rb, 1)}, díra Ø ${fmt(2 * o.rb, 2)}`);
      h += box('Vzor po obvodu', `${o.n}×`, `dlaždice ${fmt(o.tileW, 2)} mm (${o.zmenaSirky >= 0 ? '+' : ''}${fmt(100 * o.zmenaSirky, 1)} %)`, Math.abs(o.zmenaSirky) > 0.1 ? 'mez-t' : 'ok-t');
      if (o.kruzky) h += box('Tloušťka plátu', `${fmt(o.plat, 1)} mm`, `kroužky Ø ${fmt(2 * o.Rk, 1)}`);
    } else if (p.druh === 'deska') h += box('Deska', `${fmt(o.desW, 0)} × ${fmt(o.desL, 0)}`, `tl. ${fmt(p.deska.tl, 1)} + reliéf, dlaždice ${fmt(o.tileW, 1)} mm`);
    else h += box('Kalibrace', `${o.kal.hloubky.length} × ${o.kal.zebra.length} polí`, `${fmt(o.kal.W, 0)} × ${fmt(o.kal.H, 0)} mm`);
    if (m && p.druh !== 'kalibrace') h += box('Reliéf', `${fmt(m.hmax, 2)} mm`, `z ${fmt(p.relief.hloubka, 2)} mm po úkosu ${fmt(p.relief.ukos, 0)}°`, m.hmax < 0.7 * p.relief.hloubka ? 'mez-t' : 'ok-t');
    h += box('Objem', `${fmt(V0 / 1000, 1)} cm³`, `${kusu} ${kusu === 1 ? 'díl' : kusu < 5 ? 'díly' : 'dílů'}`);
    h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, `${mat.nazev}, plný díl`);
    h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
    h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad');
    el.innerHTML = h;
    $('tabDily').innerHTML = '<thead><tr><th>Díl</th><th class="c">Kusů</th><th class="c">Rozměr (mm)</th><th class="c">Objem</th><th class="c">Hmotnost</th></tr></thead><tbody>'
      + dily.map(d => { const b = G3D.obal(TVAL.tiskovaPoloha(d).poz); return `<tr><td>${esc(d.nazev)}</td><td class="c">${d.ks || 1}</td><td class="c">${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}</td><td class="c">${fmt(d.objem / 1000, 2)} cm³</td><td class="c">${fmt(d.objem * mat.hustota / 1000, 1)} g</td></tr>`; }).join('') + '</tbody>';
    karta.innerHTML = `<div class="titul">${esc(N.druh[p.druh])}</div>`
      + (valcovy() ? `Ø <b>${fmt(o.D, 1)}</b> × <b>${fmt(o.L, 0)}</b> mm<br>` : '')
      + (p.druh !== 'kalibrace' ? `${esc(o.vz.def.nazev)} <b>${o.n}×</b> · hloubka <b>${fmt(p.relief.hloubka, 1)}</b>` : `${o.kal.hloubky.length} × ${o.kal.zebra.length} polí`);
    const kont = dily.map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx) }));
    $('vSit').innerHTML = kont.map(({ d, k: c }) => box('Síť', c.uzavrena && d.teles === 1 ? '✔ těsná' : '✖ netěsná', `<span>${esc(d.nazev)}</span> · <span>${c.trojuhelniku} trojúhelníků</span>`, c.uzavrena && d.teles === 1 ? 'ok-t' : 'chyba-t')).join('')
      + box('Stavba', `${model.cas} ms`, 'výšková mapa + manifold-3d');
  }
  function vypisVypocty() {
    let h = '';
    const s = p.hlina.smrsteni;
    if (valcovy()) {
      h += box('Obvod', `${fmt(o.C, 1)} mm`, `na vrcholech, základ ${fmt(Math.PI * 2 * o.Rb, 1)} mm`);
      h += box('Opakování po obvodu', `${o.n}×`, `dlaždice ${fmt(o.tileW, 2)} mm (zadáno ${fmt(o.sirkaZadana, 1)}, ${o.zmenaSirky >= 0 ? '+' : ''}${fmt(100 * o.zmenaSirky, 1)} %)`, Math.abs(o.zmenaSirky) > 0.1 ? 'mez-t' : 'ok-t');
      if (o.zona > 0) h += box('Podél osy', p.vzor.osa ? `${o.m}×` : `${fmt(o.m, 2)}×`, p.vzor.osa ? `výška dlaždice ${fmt(o.tileH, 2)} mm (${o.zmenaVysky >= 0 ? '+' : ''}${fmt(100 * o.zmenaVysky, 1)} %)` : `výška dlaždice ${fmt(o.tileH, 2)} mm, nenavazuje`);
      h += box('Otisk na otáčku', `${fmt(o.delkaOtacky, 1)} mm`, o.kruzky ? `po kroužcích Ø ${fmt(2 * o.Rk, 1)}` : 'po hlíně (střed reliéfu)');
      if (o.kruzky) {
        h += box('Prokluz vzoru', `${fmt(100 * o.prokluz, 1)} %`, 'kroužky po podložce – vzor se protáhne', o.prokluz > 0.06 ? 'mez-t' : 'ok-t');
        h += box('Tloušťka plátu', `${fmt(o.plat, 1)} mm`, `pod otiskem zbude ${fmt(o.podOtiskem, 1)} mm`, o.podOtiskem < 2 ? 'mez-t' : 'ok-t');
      }
    } else if (p.druh === 'deska') h += box('Deska = rozvin', `${fmt(o.desW, 0)} mm`, `válečku Ø ${fmt(o.D, 1)}, dlaždice ${fmt(o.tileW, 2)} mm`);
    if (p.druh !== 'kalibrace') {
      h += box('Hloubka otisku', `≈ ${fmt(p.relief.hloubka, 1)} mm`, `měkká hlína; kožovitá ≈ ${fmt(0.5 * p.relief.hloubka, 1)}–${fmt(0.7 * p.relief.hloubka, 1)} mm (orientačně)`);
      h += box(`Dlaždice po výpalu (−${fmt(s, 0)} %)`, `${fmt(o.po.tileW, 2)} mm`, `výška ${fmt(o.po.tileH, 2)} mm`);
      h += box('Hloubka po výpalu', `${fmt(o.po.h, 2)} mm`, 'smrštění typické – ověřit 12/2026');
      if (valcovy()) h += box('Otáčka po výpalu', `${fmt(o.po.delkaOtacky, 1)} mm`, o.kruzky ? `plát ${fmt(o.po.plat, 1)} mm` : '');
    } else h += box('Po výpalu', `× ${fmt(1 - s / 100, 2)}`, `hloubky ${o.kal.hloubky.map(x => fmt(x * (1 - s / 100), 2)).join(' · ')} mm`);
    $('vVypocty').innerHTML = h;
  }
  function vypisTisk() {
    const mat = TVAL.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, 'PETG – odolá vodě a vlhké hlíně');
    h += box('Poloha', valcovy() ? 'nastojato (osa svisle)' : 'naplocho, reliéf nahoru', 'bez podpor');
    if (model) {
      const k = kusy(), b = k.reduce((a, d) => { const x = G3D.obal(d.poz); return [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[3]), Math.max(a[3], x[4])]; }, [Infinity, Infinity, -Infinity, -Infinity]);
      const sx = b[2] - b[0], sy = b[3] - b[1], vejde = sx <= p.tisk.podlozka && sy <= p.tisk.podlozka;
      h += box('Na podložce', `${fmt(sx, 0)} × ${fmt(sy, 0)} mm`, vejde ? 'vejde se najednou' : `větší než ${fmt(p.tisk.podlozka, 0)} – tiskněte po dílech`, vejde ? 'ok-t' : 'mez-t');
      const rb = TVAL.rozborDilu(p, model), most = rb.reduce((s, x) => s + x.most, 0), previs = rb.reduce((s, x) => s + x.previs, 0);
      h += box('Převisy', previs > 3 ? `${fmt(previs, 0)} mm²` : 'žádné', most > 0.5 ? `stropy ${fmt(most, 0)} mm² (přemostí)` : `nad ${fmt(p.tisk.uhel)}° od svislice`, previs > 3 ? 'mez-t' : 'ok-t');
      const hmax = Math.max(...model.dily.map(d => G3D.obal(TVAL.tiskovaPoloha(d).poz)[5]));
      h += box('Vrstev', `${Math.ceil(hmax / p.tisk.vrstva)}`, `nejvyšší díl ${fmt(hmax, 1)} mm`, hmax > p.tisk.vyska ? 'mez-t' : '');
    }
    $('vTisk').innerHTML = h;
  }

  /* ---------- 3D náhled ---------- */
  const kusy = () => TVAL.kusy(model, app.p);
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    if (!model) { nahled.nastav(null); return; }
    if (stavZobr.rezim === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else { const s = TVAL.sestava(p, model); nahled.nastav(s.dily, { novyPohled, navic: s.navic }); }
    $('legPrevisy').hidden = !(stavZobr.rezim === 'tisk' && nahled.stav.previsy);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));

  /* ---------- simulace otisku ---------- */
  const anim = { t: 1, hraje: false, raf: 0, t0: 0 };
  /** Obraz otisku (ImageData): plát hlíny shora, válečkem odvalená část do t (0–1), u válečku 1¼ otáčky. */
  function obrazOtisku(t, rezim, meritko = 1) {
    if (!otisk) return null;
    const ot = otisk, valec = ot.valec, Wp = valec ? Math.round(ot.w * 1.25) : ot.w, Hp = ot.h, s = meritko;
    const W = Wp * s, H = Hp * s, img = new ImageData(W, H), d = img.data;
    const hl = Math.max(1e-6, ot.hloubka), hranice = t * Wp;
    const vyska = (x, y) => ot.data[Math.min(Hp - 1, Math.max(0, y)) * ot.w + ((x % ot.w) + ot.w) % ot.w];
    // světlo zleva shora, sklon v mm
    for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) {
      const x = Math.floor(X / s), y = Math.floor(Y / s), k = 4 * (Y * W + X);
      let r, g, b;
      if (valec && x > hranice) { r = 205; g = 160; b = 128; }    // neodvalený plát (hladký, vyšší)
      else {
        const v = vyska(x, y);
        if (rezim === 'vyska') { const q = Math.round(255 * v / hl); r = g = b = q; }
        else if (rezim === 'obrys') { const a = v > hl / 2, n = vyska(x + 1, y) > hl / 2, m = vyska(x, y + 1) > hl / 2; const c = a !== n || a !== m; r = c ? 60 : 236; g = c ? 40 : 222; b = c ? 30 : 206; }
        else {
          const gx = (vyska(x + 1, y) - vyska(x - 1, y)) / (2 * ot.mmX), gy = (vyska(x, y - 1) - vyska(x, y + 1)) / (2 * ot.mmY);
          const sv = Math.max(0, Math.min(1, 0.62 + 0.45 * (-gx * 0.7 + gy * 0.7) / Math.sqrt(1 + gx * gx + gy * gy) + 0.18 * (v / hl - 0.5)));
          r = 120 + 115 * sv; g = 78 + 100 * sv; b = 52 + 82 * sv;
        }
      }
      d[k] = r; d[k + 1] = g; d[k + 2] = b; d[k + 3] = 255;
    }
    return img;
  }
  function kresliOtisk() {
    const c = $('otiskPlatno');
    if (!otisk) { const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); $('napOtisk').textContent = model ? 'Otisk není k dispozici.' : 'Otisk se ukáže po sestavení modelu.'; return; }
    const img = obrazOtisku(anim.t, $('f_otZob').value, 1);
    c.width = img.width; c.height = img.height;
    const g = c.getContext('2d');
    g.putImageData(img, 0, 0);
    if (otisk.valec && anim.t < 1) {   // váleček nad plátem
      const x = anim.t * img.width, w = Math.max(4, o.D * 0.35 / otisk.mmX);
      g.fillStyle = css('--accent') || '#36c'; g.globalAlpha = 0.35; g.fillRect(x - w / 2, 0, w, img.height); g.globalAlpha = 1;
      g.strokeStyle = css('--accent') || '#36c'; g.lineWidth = 2; g.strokeRect(x - w / 2, 1, w, img.height - 2);
    }
    const sir = otisk.w * otisk.mmX, vys = otisk.h * otisk.mmY;
    $('napOtisk').textContent = otisk.valec
      ? `Plát shora, váleček se odvaluje zleva doprava (1¼ otáčky; jedna otáčka = ${fmt(o.C, 1)} mm po obvodu, po kroužcích ${fmt(o.delkaOtacky, 1)} mm). Pás vzoru ${fmt(vys, 1)} mm. Nápis a obrázek se čtou správně – na válečku jsou zrcadlově.`
      : `Otisk desky ${fmt(sir, 0)} × ${fmt(vys, 0)} mm (zrcadlově proti desce). Tmavší = hlouběji.`;
  }
  $('f_otZob').addEventListener('change', kresliOtisk);
  $('rozsahOtisk').addEventListener('input', e => { stopOtisk(); anim.t = Number(e.target.value); kresliOtisk(); });
  function stopOtisk() { anim.hraje = false; cancelAnimationFrame(anim.raf); $('btnOdval').setAttribute('aria-pressed', 'false'); $('btnOdval').textContent = '▶ Odvalit'; }
  function snimekOtisku(t) {
    if (!anim.hraje) return;
    anim.t = Math.min(1, (t - anim.t0) / 3500);
    $('rozsahOtisk').value = String(anim.t);
    kresliOtisk();
    if (anim.t >= 1) { stopOtisk(); return; }
    anim.raf = requestAnimationFrame(snimekOtisku);
  }
  $('btnOdval').addEventListener('click', () => {
    if (anim.hraje) { stopOtisk(); return; }
    if (!otisk) return;
    anim.hraje = true; anim.t0 = performance.now(); anim.t = 0;
    $('btnOdval').setAttribute('aria-pressed', 'true'); $('btnOdval').textContent = '⏸ Zastavit';
    anim.raf = requestAnimationFrame(snimekOtisku);
  });
  document.querySelector('[data-zalozka="otisk"]').addEventListener('click', () => setTimeout(kresliOtisk, 0));
  async function otiskPng() {
    if (!otisk) { Dialog.chyba(model ? 'Otisk není k dispozici.' : (chybaStavby || 'Model se ještě staví.')); return; }
    const img = obrazOtisku(1, $('f_otZob').value, otisk.w < 900 ? 2 : 1);
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    c.getContext('2d').putImageData(img, 0, 0);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
    app.stahni(blob, app.jmeno('_otisk.png'), 'image/png');
  }
  $('btnOtiskPng').addEventListener('click', otiskPng); $('btnOtiskPng2').addEventListener('click', otiskPng);

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_texturovaci_valecky_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of TVAL.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = TVAL.predvolba(v.id);
        q.tisk = TVAL.kopie(app.p.tisk); q.hlina = TVAL.kopie(app.p.hlina);
        app.nahrad(TVAL.normalizuj(q).p);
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
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'texturovaci valecek - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Texturovací váleček'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || (model.dily.length < 2 && (model.dily[0].ks || 1) < 2)) return;
    for (const d of model.dily) for (const [pr, typ] of [['stl', 'model/stl'], ['3mf', 'model/3mf']]) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `<span>⬇ ${pr.toUpperCase()}</span>&nbsp;–&nbsp;<span>${esc(d.nazev)}</span><span class="pozn">1 kus</span>`;
      b.addEventListener('click', () => {
        const k = G3D.tiskoveRozlozeni([d], 1, 6, app.p.tisk.podlozka);
        app.stahni(pr === 'stl' ? KRAB.stlBinarni(k, 'texturovaci valecek - ' + d.jmeno) : KRAB.soubor3mf(k, d.nazev), app.jmeno('_' + d.jmeno + '.' + pr), typ);
      });
      el.appendChild(b);
    }
  }
  $('btnKalibrace').addEventListener('click', () => {
    if (!wasm) { Dialog.chyba('Geometrické jádro se ještě načítá.'); return; }
    try {
      const q = TVAL.kopie(app.p); q.druh = 'kalibrace';
      const m = TVAL.postav(wasm, q);
      app.stahni(KRAB.stlBinarni(TVAL.kusy(m, q), 'texturovaci valecek - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
    } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); }
  });

  /* ---------- kusovník ---------- */
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = TVAL.kusovnik(p, model);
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
  const strana = () => TVAL_VYK.stranka(app.p, model, { datum: new Date().toLocaleDateString('cs-CZ') });
  function kresliVykres() { $('vykresNahled').innerHTML = model ? PANTO_SAB.svgStrana(strana()) : '<p class="napoveda">Výkres se ukáže po sestavení modelu.</p>'; }
  async function vykresPdf() {
    if (!lzeExport()) return;
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = PANTO_SAB.pdfStranky(window.jspdf.jsPDF, [strana()], { pismo, nazev: app.p.nazev || 'Texturovací váleček' });
      app.stahni(doc.output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => { if (lzeExport()) app.stahni(PANTO_SAB.svgStrana(strana()), app.jmeno('_vykres.svg'), 'image/svg+xml'); };
  for (const id of ['btnVykresPdf', 'btnVykresPdf2']) $(id).addEventListener('click', vykresPdf);
  for (const id of ['btnVykresSvg', 'btnVykresSvg2']) $(id).addEventListener('click', vykresSvg);
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && stavZobr.rezim === 'tisk'); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tNavic', h => nahled.prepni('navic', h), true);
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
  window.TVAL_UI = { get p() { return app.p; }, get model() { return model; }, get o() { return o; }, get otisk() { return otisk; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim, kresliOtisk, obrazOtisku };
})();
