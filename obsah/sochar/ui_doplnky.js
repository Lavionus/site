/* ============================================================
   sochar/ui_doplnky.js – pomůcky a doplňky (fáze D): referenční obrázky, knihovna dílů (nástroj Vložit díl),
   podstavec s nápisem, měřítka figurek. Stav stránky je v SCH.app (ui.js), úložiště přes app.dbOp/dbZapis.
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH, app = SCH.app, zob = app.zob, $ = id => document.getElementById(id);
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const cz = (v, d = 1) => String(+(+v).toFixed(d)).replace('.', ',');

  /* =========================================================
     1) Referenční obrázky – deska za sochou, jen z dané strany (zobrazeni.js nastavReferenci)
     ========================================================= */
  const STRANY = [['zepredu', 'Zepředu', '1'], ['zboku', 'Z boku', '2'], ['shora', 'Shora', '3']];
  const REF_KLIC = 'reference';
  const ref = {};            // strana → {blob, obraz, vyska, posun:[u,v], pruhl, zrcadlit, pres}
  let refStrana = null;

  function nactiObrazek(blob) {
    return new Promise((ok, chyba) => {
      const url = URL.createObjectURL(blob), img = new Image();
      img.onload = () => ok(img); img.onerror = () => { URL.revokeObjectURL(url); chyba(new Error('obrázek nejde načíst')); };
      img.src = url;
    });
  }
  /** Velký obrázek zmenšit (GPU paměť, úložiště) – nejdelší strana 2048 px. */
  async function zmensi(img) {
    const n = Math.max(img.naturalWidth, img.naturalHeight), k = Math.min(1, 2048 / n);
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
    return { blob, obraz: c };
  }
  function pouzijRef(strana) {
    const r = ref[strana];
    zob.nastavReferenci(strana, r && r.obraz ? { obraz: r.obraz, vyska: r.vyska, posun: r.posun, pruhl: r.pruhl, zrcadlit: r.zrcadlit, pres: r.pres } : null);
  }
  let casRef = 0;
  function ulozRef() {
    clearTimeout(casRef);
    casRef = setTimeout(async () => {
      const data = {};
      for (const [s, r] of Object.entries(ref)) if (r && r.blob) data[s] = { blob: r.blob, vyska: r.vyska, posun: r.posun, pruhl: r.pruhl, zrcadlit: r.zrcadlit, pres: r.pres };
      try { await app.dbZapis([['stav', REF_KLIC, data]]); }
      catch (e) { app.hlaska('Referenční obrázky se nepodařilo uložit (' + (e && e.name === 'QuotaExceededError' ? 'v prohlížeči došlo místo' : (e && e.message || e)) + ').', 3500); }
    }, 300);
  }
  async function nactiRef() {
    let data = null;
    try { data = await app.dbOp('stav', 'readonly', st => st.get(REF_KLIC)); } catch (e) { return; }
    if (!data) return;
    for (const [s, r] of Object.entries(data)) {
      if (!STRANY.some(x => x[0] === s) || !r || !r.blob) continue;
      try { ref[s] = Object.assign({ posun: [0, 0], pruhl: 0.5, vyska: 0 }, r, { obraz: await nactiObrazek(r.blob) }); pouzijRef(s); }
      catch (e) { /* poškozený obrázek – vynechat */ }
    }
  }
  function vykresliRef() {
    const o = zob.obalSceny(), vel = Math.round(Math.max(o.max[0] - o.min[0], o.max[1] - o.min[1], o.max[2] - o.min[2]) * 1.5) || 100;
    $('refRadky').innerHTML = STRANY.map(([s, nazev, kl]) => {
      const r = ref[s];
      if (!r) return `<div class="ref-radek" data-strana="${s}"><b>${nazev} <kbd>${kl}</kbd></b>
        <span class="pozn">bez obrázku</span><button class="tl" data-ref="vybrat">📂 Obrázek…</button></div>`;
      return `<div class="ref-radek" data-strana="${s}"><b>${nazev} <kbd>${kl}</kbd></b>
        <img src="${r.obraz.toDataURL ? r.obraz.toDataURL('image/jpeg', 0.6) : r.obraz.src}" alt="">
        <div class="ref-volby">
          <label>Výška <input type="number" class="tl" data-ref="vyska" min="1" step="1" value="${r.vyska > 0 ? Math.round(r.vyska) : ''}" placeholder="jako socha"> mm</label>
          <label>Posun ↔ <input type="range" data-ref="u" min="${-vel}" max="${vel}" step="0.5" value="${r.posun[0]}"></label>
          <label>Posun ↕ <input type="range" data-ref="v" min="${-vel}" max="${vel}" step="0.5" value="${r.posun[1]}"></label>
          <label>Viditelnost <input type="range" data-ref="pruhl" min="0.1" max="1" step="0.05" value="${r.pruhl}"></label>
          <label class="zaskrt"><input type="checkbox" data-ref="zrcadlit" ${r.zrcadlit ? 'checked' : ''}> zrcadlit</label>
          <label class="zaskrt"><input type="checkbox" data-ref="pres" ${r.pres ? 'checked' : ''}> přes sochu (ne za ní)</label>
        </div>
        <div class="ref-tl"><button class="tl" data-ref="pohled">👁 Pohled</button><button class="tl" data-ref="vybrat">📂 Jiný…</button><button class="tl" data-ref="smazat" title="Odebrat obrázek">✕</button></div></div>`;
    }).join('');
  }
  $('refRadky').addEventListener('click', e => {
    const b = e.target.closest('button[data-ref]'); if (!b) return;
    const s = b.closest('[data-strana]').dataset.strana, a = b.dataset.ref;
    if (a === 'vybrat') { refStrana = s; $('refSoubor').value = ''; $('refSoubor').click(); }
    else if (a === 'smazat') { delete ref[s]; pouzijRef(s); ulozRef(); vykresliRef(); }
    else if (a === 'pohled') { app.prikaz('pohled-' + s); zob.vycentruj(); }
  });
  $('refRadky').addEventListener('input', e => {
    const el = e.target, a = el.dataset.ref; if (!a) return;
    const s = el.closest('[data-strana]').dataset.strana, r = ref[s]; if (!r) return;
    if (a === 'vyska') r.vyska = Math.max(0, app.cisloZ(el.value) || 0);
    else if (a === 'u') r.posun = [+el.value, r.posun[1]];
    else if (a === 'v') r.posun = [r.posun[0], +el.value];
    else if (a === 'pruhl') r.pruhl = +el.value;
    else if (a === 'zrcadlit' || a === 'pres') r[a] = el.checked;
    pouzijRef(s); ulozRef();
  });
  /** Obrázek (soubor/blob) jako referenci strany – i pro testy. */
  async function nastavReferenci(strana, f) {
    const img = await nactiObrazek(f), { blob, obraz } = await zmensi(img);
    URL.revokeObjectURL(img.src);
    const stare = ref[strana];
    ref[strana] = { blob, obraz, vyska: stare ? stare.vyska : 0, posun: stare ? stare.posun : [0, 0], pruhl: stare ? stare.pruhl : 0.5, zrcadlit: false, pres: false };
    pouzijRef(strana); ulozRef(); vykresliRef();
    app.prikaz('pohled-' + strana);
  }
  $('refSoubor').onchange = async () => {
    const f = $('refSoubor').files[0]; if (!f || !refStrana) return;
    try { await nastavReferenci(refStrana, f); app.hlaska('Referenční obrázek: výšku a posun doladíte v okně, viditelnost podle pohledu', 2600); }
    catch (e) { Dialog.chyba('Obrázek nejde načíst: ' + e.message); }
  };
  $('refZavrit').onclick = () => $('dlgReference').close();
  // nemodální okno v rohu – socha zůstane vidět a ovladatelná, posun a výška se ladí naživo
  function otevriReference() { vykresliRef(); if (!$('dlgReference').open) $('dlgReference').show(); }
  $('dlgReference').addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); $('dlgReference').close(); } });

  /* =========================================================
     2) Knihovna dílů – nástroj 🧩 Vložit díl (jadro/dily.js)
     ========================================================= */
  const D = SCH.dily, nd = app.nast.dil, cacheDilu = new Map();
  let semenoKamene = (Date.now() % 100000) | 0;
  function obnovDily() {
    $('dily').innerHTML = Object.entries(D.DILY).map(([id, d]) =>
      `<button data-dil="${id}" aria-pressed="${id === nd.id}" title="${esc(d.popis)}"><span class="ik" aria-hidden="true">${d.ikona}</span>${esc(d.nazev)}</button>`).join('');
    $('iDilVel').value = nd.velikost; $('oDilVel').textContent = cz(nd.velikost) + ' mm';
    $('iDilNat').value = nd.natoceni; $('oDilNat').textContent = Math.round(nd.natoceni) + '°';
    $('iDilZap').value = nd.zapustit; $('oDilZap').textContent = Math.round(nd.zapustit * 100) + ' %';
  }
  app.obnovDily = obnovDily;
  $('dily').addEventListener('click', e => { const b = e.target.closest('[data-dil]'); if (!b) return; nd.id = b.dataset.dil; app.uloz(); obnovDily(); });
  $('iDilVel').oninput = e => { nd.velikost = +e.target.value; app.uloz(); obnovDily(); };
  $('iDilNat').oninput = e => { nd.natoceni = +e.target.value; app.uloz(); obnovDily(); };
  $('iDilZap').oninput = e => { nd.zapustit = +e.target.value; app.uloz(); obnovDily(); };

  /** Klik nástrojem na sochu: díl po normále v bodě zásahu (+ zrcadlové protějšky) jako nová tělesa. */
  function vlozDil(z) {
    const d = D.DILY[nd.id]; if (!d) return;
    const s = nd.velikost, sem = nd.id === 'kaminek' ? ++semenoKamene : 1, klic = `${nd.id}|${s}|${sem}`;
    let lok = cacheDilu.get(klic);
    if (!lok) { lok = D.vyrob(nd.id, s, sem, 56); if (nd.id !== 'kaminek') { cacheDilu.set(klic, lok); if (cacheDilu.size > 24) cacheDilu.delete(cacheDilu.keys().next().value); } }
    if (!lok.nT) return app.hlaska('Díl se nepodařilo vyrobit.');
    const nah = new THREE.Vector3().setFromMatrixColumn(zob.kamera.matrixWorld, 1);
    const r = D.ramec(z.normala, [nah.x, nah.y, nah.z], nd.natoceni * Math.PI / 180);
    const prvni = D.umisti(lok, z.bod, r, nd.zapustit * s), site = [prvni];
    // zrcadlové protějšky (jen když bod neleží na rovině zrcadla – nos uprostřed obličeje se nezdvojí)
    const mapy = app.zrc.transformace();
    for (let i = 1; i < mapy.length; i++) {
      const q = app.zrc.bod(z.bod, mapy[i]);
      if (Math.hypot(q[0] - z.bod[0], q[1] - z.bod[1], q[2] - z.bod[2]) < 0.3 * s) continue;
      site.push(D.zobraz(prvni, app.zrc, mapy[i]));
    }
    const ramec = { stred: app.zrc.stred, osy: app.zrc.osy }, aktivni = app.aktivni;
    const nove = site.map((x, i) => app.noveTeleso(x, i ? `${d.nazev} ${i + 1}` : d.nazev, ramec));
    app.zmenaSceny(`Vložit díl: ${d.nazev}`, () => { app.telesa.push(...nove); });
    app.nastavTelesa(app.telesa, aktivni, false);
    app.hlaska(`${d.ikona} ${d.nazev}${nove.length > 1 ? ` ×${nove.length} (zrcadlení)` : ''} – napojení na sochu: Tělesa → Sloučit viditelná`, 2200);
  }
  app.vlozDil = vlozDil;

  /* =========================================================
     3) Podstavec s nápisem (jadro/podstavec.js, výpočet ve workeru)
     ========================================================= */
  /** Nápis → 2D vzdálenostní pole (px) z písma na plátně. */
  function poleTextu(text, pismo) {
    const px = 96, pad = 10, c = document.createElement('canvas'), g = c.getContext('2d');
    const font = `bold ${px}px ${pismo === 'serif' ? 'Georgia, "Times New Roman", serif' : 'Arial, Helvetica, sans-serif'}`;
    g.font = font;
    const m = g.measureText(text), asc = Math.ceil(m.actualBoundingBoxAscent || px * 0.78), desc = Math.ceil(m.actualBoundingBoxDescent || px * 0.22);
    c.width = Math.ceil(Math.max(m.width, (m.actualBoundingBoxLeft || 0) + (m.actualBoundingBoxRight || 0))) + 2 * pad; c.height = asc + desc + 2 * pad;
    g.font = font; g.fillStyle = '#000'; g.textBaseline = 'alphabetic'; g.fillText(text, pad + (m.actualBoundingBoxLeft || 0), pad + asc);
    const d = g.getImageData(0, 0, c.width, c.height).data, maska = new Uint8Array(c.width * c.height);
    for (let i = 0; i < maska.length; i++) maska[i] = d[i * 4 + 3] > 127 ? 1 : 0;
    return { pole: SCH.podstavec.poleZMasky(maska, c.width, c.height), w: c.width, h: c.height, vyskaPx: asc + desc, sirkaPx: c.width - 2 * pad };
  }
  function obnovFormPodstavce() {
    const t = $('podTvar').value;
    $('podHloubkaRadek').hidden = t !== 'kvadr';
    $('podSirkaPopis').textContent = t === 'kvadr' ? 'Šířka' : 'Průměr';
  }
  $('podTvar').onchange = obnovFormPodstavce;
  function otevriPodstavec() {
    app.pripravSit();
    const o = zob.obalSceny(), w = o.max[0] - o.min[0], dd = o.max[2] - o.min[2];
    $('podSirka').value = Math.round(Math.max(w, dd) * 1.15 + 8);
    $('podHloubka').value = Math.round(dd * 1.15 + 8);
    $('podVyska').value = Math.max(4, Math.round(Math.max(w, dd) * 0.16));
    if (!$('podZaobleni').value) $('podZaobleni').value = '1,5'.replace(',', '.');
    $('podVyskaTextu').value = Math.max(3, Math.min(12, Math.round(+$('podVyska').value * 0.55)));
    if (!$('podHloubkaTextu').value) $('podHloubkaTextu').value = 0.8;
    obnovFormPodstavce();
    $('dlgPodstavec').returnValue = '';
    $('dlgPodstavec').showModal();
  }
  $('dlgPodstavec').addEventListener('close', () => { if ($('dlgPodstavec').returnValue === 'ano') vytvorPodstavec(); });
  async function vytvorPodstavec() {
    const cis = id => app.cisloZ($(id).value);
    const tvar = $('podTvar').value, sirka = cis('podSirka'), hloubka = cis('podHloubka'), vyska = cis('podVyska');
    if (!(sirka >= 5 && vyska >= 1 && (tvar !== 'kvadr' || hloubka >= 5))) return Dialog.chyba('Zadejte rozměry podstavce v mm (šířka aspoň 5, výška aspoň 1).');
    const o = zob.obalSceny(), text = $('podText').value.trim(), hT = Math.max(0.2, cis('podHloubkaTextu') || 0.8);
    let vT = Math.max(1, cis('podVyskaTextu') || 5), pole = null;
    if (text) {
      pole = poleTextu(text, $('podPismo').value);
      // nápis se musí vejít na přední stranu (u válce po obvodu asi na polovinu)
      const R = sirka / 2, misto = tvar === 'kvadr' ? sirka * 0.9 : tvar === 'osmiuhelnik' ? 2 * R * Math.tan(Math.PI / 8) * 0.95 : Math.PI * R * 0.8;
      let mm = vT / pole.vyskaPx;
      if (pole.sirkaPx * mm > misto) { mm = misto / pole.sirkaPx; app.hlaska(`Nápis zmenšen na výšku ${cz(pole.vyskaPx * mm)} mm, aby se vešel na přední stranu`, 3000); }
      if (pole.vyskaPx * mm > vyska * 0.9) mm = vyska * 0.9 / pole.vyskaPx;
      vT = pole.vyskaPx * mm; pole.mmNaPx = mm;
    }
    const p = { tvar, sirka, hloubka, vyska, zaobleni: Math.max(0, cis('podZaobleni') || 0), stred: [(o.min[0] + o.max[0]) / 2, (o.min[2] + o.max[2]) / 2],
      vrch: o.min[1] + Math.min(1, vyska * 0.2), text: pole ? { pole: pole.pole, w: pole.w, h: pole.h, mmNaPx: pole.mmNaPx } : null,
      hloubkaTextu: hT, vystouply: $('podVystouply').value === '1', semeno: Date.now() % 100000 };
    // krok mřížky: ~9 buněk na výšku písma (vrcholy se promítnou na přesný tvar), ale ne víc než ~220 přes podstavec
    const ext = Math.max(sirka, tvar === 'kvadr' ? hloubka : sirka);
    const h = Math.max(ext / 220, Math.min(ext / 120, text ? vT / 9 : Infinity, vyska / 6));
    await app.sZamkem(async () => {
      app.hlaska('Počítám podstavec…', 60000);
      try {
        const sit = await app.spustOperaci('podstavec', { p, h });
        if (!sit.nT || !sit.kontrola().uzavrena) throw new Error('výsledek není uzavřená síť');
        const t = app.noveTeleso(sit, text ? `Podstavec „${text.slice(0, 20)}“` : 'Podstavec', { stred: app.zrc.stred, osy: app.zrc.osy }), aktivni = app.aktivni;
        app.zmenaSceny('Podstavec', () => { app.telesa.push(t); });
        app.nastavTelesa(app.telesa, aktivni, false);
        zob.vycentruj();
        app.hlaska(`Podstavec přidán (${app.cislo(sit.nT)} trojúhelníků) – se sochou ho spojí Tělesa → Sloučit`, 2600);
      } catch (e) { app.skryjPrubeh(); Dialog.chyba('Podstavec se nepodařilo vytvořit: ' + e.message); }
    });
  }

  /* =========================================================
     4) Výška a měřítko (figurky, modelářská měřítka)
     ========================================================= */
  const MERITKA = [['', 'vlastní výška v mm'], ['60', 'figurka 28 mm (≈ 1:60)'], ['54', 'figurka 32 mm (≈ 1:54)'], ['32', 'figurka 54 mm (≈ 1:32)'], ['24', 'figurka 75 mm (≈ 1:24)'],
    ['72', '1:72'], ['48', '1:48'], ['35', '1:35'], ['24', '1:24'], ['12', '1:12'], ['10', '1:10'], ['6', '1:6'], ['4', '1:4'], ['2', '1:2'], ['1', '1:1 (skutečná velikost)']];
  // skutečné rozměry k parametru „velikost“ generátoru (mm): hlava = výška hlavy, postava = výška, ruka/chodidlo = délka
  const SKUTECNE = { hlava: 230, busta: 230, maska: 230, postava: 1750, ruka: 190, chodidlo: 260, zvire: { kocka: 100, pes: 220, kun: 600, medved: 350, kralik: 90 } };
  const PREDLOHY = [['postava', 'dospělá postava', 175], ['dite', 'dítě', 120], ['hlava', 'hlava s krkem', 32], ['busta', 'busta (hlava a ramena)', 60], ['ruka', 'ruka', 19], ['kocka', 'kočka (sedící)', 30], ['kun', 'kůň (v kohoutku)', 160], ['drak', 'drak / fantasy (vlastní)', 300]];
  let velVyska0 = 0;
  function skutecnaZGeneratoru() {
    const g = app.generovano; if (!g || !g.p || !g.p.velikost) return null;
    let ref = SKUTECNE[g.druh]; if (ref && typeof ref === 'object') ref = ref[g.p.styl];
    if (!ref) return null;
    const o = app.sit.obal();
    return { cm: (o.max[1] - o.min[1]) * ref / g.p.velikost / 10, nazev: g.druh };
  }
  function otevriVelikost() {
    app.pripravSit();
    const vice = app.telesa.length > 1, o = app.sit.obal();
    velVyska0 = o.max[1] - o.min[1];
    $('velRozsahRadek').hidden = !vice; $('velRozsah').value = 'aktivni';
    $('velMeritko').innerHTML = MERITKA.map(([v, n], i) => `<option value="${i}">${esc(n)}</option>`).join('');
    const z = skutecnaZGeneratoru();
    $('velPredloha').innerHTML = (z ? `<option value="gen" data-cm="${z.cm.toFixed(1)}">podle generátoru (${cz(z.cm)} cm)</option>` : '') +
      PREDLOHY.map(([id, n, cm]) => `<option value="${id}" data-cm="${cm}">${esc(n)} – ${cm} cm</option>`).join('') + '<option value="" data-cm="">vlastní…</option>';
    $('velSkutecna').value = z ? z.cm.toFixed(1) : 175;
    $('velVyska').value = velVyska0.toFixed(1);
    $('velMeritko').value = '0';
    obnovVelikost();
    $('dlgVelikost').returnValue = '';
    $('dlgVelikost').showModal();
  }
  function obnovVelikost(zdroj) {
    const i = +$('velMeritko').value, m = MERITKA[i] && MERITKA[i][0];
    $('velPredlohaRadek').hidden = !m; $('velSkutecnaRadek').hidden = !m;
    if (m && zdroj !== 'vyska') $('velVyska').value = (app.cisloZ($('velSkutecna').value) * 10 / +m).toFixed(1);
    const v = app.cisloZ($('velVyska').value), sk = app.cisloZ($('velSkutecna').value);
    let info = '';
    if (v > 0) {
      const mer = m ? +m : (sk > 0 ? sk * 10 / v : 0);
      if (mer > 0) info = `1 mm na modelu = ${cz(mer / 10, 2)} cm ve skutečnosti; tryska 0,4 mm odpovídá ${cz(0.4 * mer / 10, 1)} cm. `;
      if (v < 15) info += 'Malá figurka: jemné detaily (prsty, oči) tiskněte z pryskyřice, FDM je nevykreslí.';
      else if (v < 40) info += 'Detaily pod 0,5 mm (na modelu) FDM tiskárna nevykreslí – zvýrazněte je.';
    }
    $('velInfo').textContent = info;
  }
  $('velMeritko').onchange = () => obnovVelikost();
  $('velPredloha').onchange = () => { const o = $('velPredloha').selectedOptions[0]; if (o && o.dataset.cm) $('velSkutecna').value = o.dataset.cm; obnovVelikost(); };
  $('velSkutecna').oninput = () => obnovVelikost();
  $('velVyska').oninput = () => { $('velMeritko').value = '0'; obnovVelikost('vyska'); };
  $('dlgVelikost').addEventListener('close', () => {
    if ($('dlgVelikost').returnValue !== 'ano') return;
    const v = app.cisloZ($('velVyska').value);
    if (!(v > 0.5 && v < 5000)) return Dialog.chyba('Zadejte výšku v mm (0,5 až 5000).');
    const vse = $('velRozsah').value === 'vse';
    app.zmenVelikostNa(v, vse);
    const i = +$('velMeritko').value;
    app.hlaska(`Výška ${vse ? 'sochy' : 'tělesa'} ${cz(v)} mm${MERITKA[i][0] ? ` (${MERITKA[i][1]})` : ''}`, 2200);
  });

  app.pridejPrikazy({ reference: () => otevriReference(), podstavec: () => otevriPodstavec(), velikost: () => otevriVelikost() });
  if (app.nast.stetec === 'dil') obnovDily();
  nactiRef();
  SCH.uiDoplnky = { ref, nastavReferenci };
})();
