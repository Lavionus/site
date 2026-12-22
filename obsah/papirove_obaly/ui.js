/* ============================================================
   papirove_obaly/ui.js – rozhraní generátoru papírových obalů: dlaždice druhů, pole parametrů,
   potisk (obrázky v IndexedDB), náhled rozvinu (SVG), 3D náhled, výsledky a kontrola,
   zpět/znovu, projekt JSON, sdílení #p=, uložené tvary, exporty PDF/SVG/DXF/PNG.
   ============================================================ */
(function () {
  'use strict';
  const J = window.PAPOBAL, DR = window.PAPOBAL_DRUHY, V = window.PAPOBAL_VYSTUP;
  const $ = (id) => document.getElementById(id);
  const T = (s, p) => (window.I18N && I18N.t) ? I18N.t(s, p) : V.dosad(s, p);
  const fmt = J.fmt;
  const KLIC_PROJEKT = 'webapp_papirove_obaly_projekt', KLIC_GUI = 'webapp_papirove_obaly_gui', KLIC_TVARY = 'webapp_papirove_obaly_tvary';
  const DB_NAZEV = 'webapp_papirove_obaly';

  /* ---------- stav ---------- */
  const ARCH0 = { format: 'A4', orientace: 'auto', okraj: 6, mezera: 3, kusu: 1, prekryv: 10, info: false, otaceni: true, sirka: 300, vyska: 400 };
  const CARY0 = { popisky: true, cisla: true, spadavka: 3, bezpecna: 3, perfRez: false, legenda: true };
  let stav = { P: DR.vychozi('tuck'), poDruzich: {}, arch: Object.assign({}, ARCH0), cary: Object.assign({}, CARY0) };
  const gui = (() => { try { return Object.assign({ r3d: true, vedle: true }, JSON.parse(localStorage.getItem(KLIC_GUI) || '{}')); } catch (e) { return { r3d: true, vedle: true }; } })();
  const ulozGui = () => { try { localStorage.setItem(KLIC_GUI, JSON.stringify(gui)); } catch (e) { /* plné úložiště */ } };
  const obrazky = {}; // id → { data, w, h, img }
  let model = null, sc = null, ops = [], rz = null, maPotisk = false;

  /* ---------- definice polí ---------- */
  const KVADR = [['D', 'Délka D'], ['S', 'Šířka Š'], ['V', 'Výška V']];
  const ROZMERY = {
    tuck: KVADR, okenko: KVADR, zamek: KVADR, vikodno: KVADR, gable: KVADR,
    pillow: [['D', 'Délka'], ['S', 'Šířka'], ['V', 'Výška (bachratost)']],
    hranol: [['n', 'Počet stěn', { int: true, min: 3, max: 12, jedn: '' }], ['S', 'Průměr mezi stěnami'], ['V', 'Výška']],
    pyramida: [['n', 'Počet stěn', { int: true, min: 3, max: 8, jedn: '' }], ['S', 'Průměr podstavy (vepsaný)'], ['V', 'Výška']],
    obalka: [['format', 'Formát', { volby: () => J.OBALKY.map(o => [o.id, o.nazev + ' – ' + o.w + ' × ' + o.h]).concat([['vlastni', 'vlastní']]), cela: true }],
      ['obW', 'Šířka', { kdy: (P) => P.format === 'vlastni' }], ['obH', 'Výška', { kdy: (P) => P.format === 'vlastni' }]],
    cd: [['obsah', 'Obsah', { volby: () => Object.entries(DR.OBSAHY_CD).map(([k, o]) => [k, o.nazev]), cela: true }],
      ['obW', 'Šířka obsahu', { kdy: (P) => P.obsah === 'vlastni' }], ['obH', 'Výška obsahu', { kdy: (P) => P.obsah === 'vlastni' }], ['vuleObsah', 'Vůle na stranu', { step: 0.5 }]],
    tubus: [['S', 'Vnitřní průměr'], ['V', 'Vnitřní výška']],
    taska: [['D', 'Šířka'], ['S', 'Hloubka (bok)'], ['V', 'Výška']],
    sacek: [['varianta', 'Provedení', { volby: () => [['plochy', 'plochý'], ['skladany', 's bočními záhyby']], cela: true }], ['D', 'Šířka'], ['S', 'Hloubka (bok)', { kdy: (P) => P.varianta === 'skladany' }], ['V', 'Výška']]
  };
  const TUCK = [['vicko', 'Víko', { volby: () => [['ste', 'rovné (STE) – víko i dno vzadu'], ['rte', 'obrácené (RTE) – dno vpředu']], cela: true }],
    ['zasuv', 'Zásuvná chlopeň (0 = auto)'], ['chlopen', 'Lepicí chlopeň (0 = auto)'], ['zamky', 'zámkové zářezy u zásuvné chlopně', { chk: true }], ['prst', 'výřez pro prst', { chk: true }],
    ['trhaci', 'trhací pásek (perforace)', { chk: true }], ['trhaciV', 'Pásek od horní hrany', { kdy: (P) => P.trhaci }]];
  const KONSTRUKCE = {
    tuck: TUCK, okenko: TUCK,
    zamek: [['dno', 'Dno', { volby: () => [['crash', 'automatické (crash-lock, předlepené)'], ['123', 'zásuvné 1-2-3 (snap lock)']], cela: true }], ['zasuv', 'Zásuvná chlopeň (0 = auto)'], ['chlopen', 'Lepicí chlopeň (0 = auto)'],
      ['zamky', 'zámkové zářezy u zásuvné chlopně', { chk: true }], ['prst', 'výřez pro prst', { chk: true }], ['trhaci', 'trhací pásek (perforace)', { chk: true }], ['trhaciV', 'Pásek od horní hrany', { kdy: (P) => P.trhaci }]],
    vikodno: [['vule', 'Vůle víka', { step: 0.1 }], ['hloubkaVika', 'Hloubka víka', { kdy: (P) => !P.teleskop }], ['teleskop', 'víko přes celou výšku (teleskop)', { chk: true }], ['prst', 'výřezy pro prsty v bocích dna', { chk: true }]],
    pillow: [['zakriveni', 'Zakřivení konců (×)', { step: 0.1, jedn: '' }], ['chlopen', 'Lepicí chlopeň (0 = auto)']],
    gable: [['dno', 'Dno', { volby: () => [['123', 'zásuvné 1-2-3'], ['crash', 'automatické (crash-lock)'], ['tuck', 'zásuvné víčko']], cela: true }], ['sklon', 'Sklon střechy', { jedn: '°' }], ['ucho', 'Výška ucha'], ['chlopen', 'Lepicí chlopeň (0 = auto)']],
    hranol: [['chlopen', 'Lepicí chlopeň (0 = auto)']],
    pyramida: [['chlopen', 'Lepicí chlopně (0 = auto)']],
    obalka: [['klopa', 'Zavírací chlopeň', { volby: () => [['trojuhelnik', 'trojúhelník'], ['rovna', 'rovná'], ['zaoblena', 'zaoblená']], cela: true }], ['lepiciPasek', 'lepicí pásek na chlopni', { chk: true }], ['okenkoDin', 'adresní okénko podle DIN 680', { chk: true }]],
    cd: [['okenkoCd', 'okénko v přední straně', { chk: true }]],
    tubus: [['vule', 'Vůle víčka (průměr)', { step: 0.1 }], ['hloubkaVika', 'Hloubka víčka'], ['zuby', 'Počet zoubků', { int: true, jedn: '' }], ['hloubkaZubu', 'Délka zoubků'], ['chlopen', 'Lepicí přesah (0 = auto)']],
    taska: [['lem', 'Přehnutý lem nahoře'], ['ucha', 'Ucha', { volby: () => [['otvory', 'výsekové otvory'], ['dirky', 'dírky na šňůrku'], ['zadne', 'bez uch']] }], ['chlopen', 'Lepicí chlopeň (0 = auto)']],
    sacek: [['horni', 'Horní okraj', { volby: () => [['zubaty', 'vroubkovaný'], ['rovny', 'rovný'], ['klopa', 'zavírací klopa']], cela: true }], ['lem', 'Přehnutý lem', { kdy: (P) => P.varianta === 'skladany' && P.horni === 'rovny' }], ['chlopen', 'Lepicí chlopeň (0 = auto)']]
  };
  const STENY_OKNA = [['predni', 'přední'], ['zadni', 'zadní'], ['bok_l', 'levý bok'], ['bok_p', 'pravý bok'], ['vicko', 'víko']];
  const OKNO = [['zap', 'okénko zapnuto', { chk: true }], ['stena', 'Stěna', { volby: () => stav.P.druh === 'vikodno' ? [['dno', 'víko (shora)']] : stav.P.druh === 'gable' ? STENY_OKNA.slice(0, 4) : STENY_OKNA }],
    ['tvar', 'Tvar', { volby: () => [['zaobleny', 'zaoblený obdélník'], ['obdelnik', 'obdélník'], ['oval', 'ovál'], ['kruh', 'kruh']] }],
    ['sirka', 'Šířka'], ['vyska', 'Výška', { kdy: (P) => P.okno.tvar !== 'kruh' }], ['polomer', 'Poloměr rohů', { kdy: (P) => P.okno.tvar === 'zaobleny' }],
    ['dx', 'Posun vpravo', { min: -500 }], ['dy', 'Posun nahoru', { min: -500 }], ['presah', 'Přesah fólie']];

  function vytvorPole(kontejner, seznam, objekt, onZmena) {
    kontejner.innerHTML = '';
    for (const [klic, popis, o0] of seznam) {
      const o = o0 || {};
      if (o.kdy && !o.kdy(stav.P)) continue;
      const box = document.createElement('div');
      box.className = 'pole' + (o.cela || o.chk ? ' cela' : '');
      const id = 'f_' + klic + '_' + kontejner.id;
      if (o.chk) {
        box.innerHTML = `<label class="chk"><input type="checkbox" id="${id}"> <span></span></label>`;
        box.querySelector('span').textContent = T(popis);
        const el = box.querySelector('input'); el.checked = !!objekt()[klic];
        el.addEventListener('change', () => { objekt()[klic] = el.checked; onZmena(klic); });
      } else if (o.volby) {
        box.innerHTML = `<label for="${id}"></label><select id="${id}"></select>`;
        box.querySelector('label').textContent = T(popis);
        const el = box.querySelector('select');
        for (const [v, n] of o.volby()) { const op = document.createElement('option'); op.value = v; op.textContent = T(n); el.appendChild(op); }
        el.value = objekt()[klic];
        el.addEventListener('change', () => { objekt()[klic] = el.value; onZmena(klic); });
      } else {
        const jedn = o.jedn == null ? 'mm' : o.jedn;
        box.innerHTML = `<label for="${id}"></label><div class="s-jedn"><input type="number" id="${id}" inputmode="decimal" step="${o.step || (o.int ? 1 : 0.5)}" min="${o.min == null ? 0 : o.min}"${o.max != null ? ` max="${o.max}"` : ''}>${jedn ? `<span>${jedn}</span>` : ''}</div>`;
        box.querySelector('label').textContent = T(popis);
        const el = box.querySelector('input'); el.value = objekt()[klic];
        el.addEventListener('input', () => { const v = parseFloat(String(el.value).replace(',', '.')); if (isFinite(v)) { objekt()[klic] = o.int ? Math.round(v) : v; onZmena(klic, true); } });
        el.addEventListener('change', () => onZmena(klic));
      }
      kontejner.appendChild(box);
    }
  }

  /* ---------- levý box ---------- */
  function vykresliTypy() {
    const box = $('typy'); box.innerHTML = '';
    for (const [k, d] of Object.entries(DR.DRUHY)) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.dlazdice = k; b.title = T(d.popis);
      b.setAttribute('aria-pressed', String(k === stav.P.druh));
      b.innerHTML = '<span aria-hidden="true"></span><span></span>';
      b.firstChild.textContent = d.ikona; b.lastChild.textContent = T(d.nazev);
      b.addEventListener('click', () => zmenDruh(k));
      box.appendChild(b);
    }
  }
  function zmenDruh(k) {
    if (k === stav.P.druh) return;
    stav.poDruzich[stav.P.druh] = stav.P;
    stav.P = stav.poDruzich[k] ? stav.poDruzich[k] : DR.vychozi(k);
    vykresliLevy(); zmena();
  }
  function vykresliLevy() {
    const P = stav.P, D = DR.DRUHY[P.druh];
    document.querySelectorAll('#typy button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === P.druh)));
    $('popisDruhu').textContent = T(D.popis);
    // předvolby
    const sel = $('predvolba'); sel.innerHTML = '';
    const op0 = document.createElement('option'); op0.value = ''; op0.textContent = T('Vyberte předvolbu…'); sel.appendChild(op0);
    (DR.PREDVOLBY[P.druh] || []).forEach(([n], i) => { const op = document.createElement('option'); op.value = String(i); op.textContent = T(n); sel.appendChild(op); });
    $('prepRozmer').hidden = !D.kvadr;
    document.querySelectorAll('#prepRozmer button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rozmer === (P.rozmer || 'vnitrni'))));
    vytvorPole($('poleRozmery'), ROZMERY[P.druh] || KVADR, () => stav.P, poleZmena);
    vytvorPole($('poleKonstrukce'), KONSTRUKCE[P.druh] || [], () => stav.P, poleZmena);
    $('oddOkno').hidden = !D.okno;
    if (D.okno) vytvorPole($('poleOkno'), OKNO, () => stav.P.okno, poleZmena);
    // materiál
    const ms = $('material');
    if (!ms.options.length) {
      for (const m of J.MATERIALY) { const op = document.createElement('option'); op.value = m.id; op.textContent = T(m.nazev) + ' – ' + fmt(m.t, 2) + ' mm'; ms.appendChild(op); }
      const op = document.createElement('option'); op.value = 'vlastni'; op.textContent = T('vlastní (zadat tloušťku a gramáž)'); ms.appendChild(op);
    }
    ms.value = J.MATERIALY.some(m => m.id === P.material) ? P.material : 'vlastni';
    $('g').value = P.g; $('t').value = P.t;
    $('napMaterial').textContent = T('Tloušťky jsou typické hodnoty (stav {d}) – ověřte mikrometrem nebo podle listu výrobce. Doporučeno pro tento druh: {a}–{b} g/m².', { d: J.MATERIALY_DATUM, a: D.gramaz[0], b: D.gramaz[1] });
    vykresliPotisk();
    souhrny();
  }
  // změna pole: rychlé psaní přepočítá model, „change“ případně překreslí pole (podmíněná pole)
  const PREKRESLIT = new Set(['format', 'obsah', 'varianta', 'horni', 'teleskop', 'trhaci', 'tvar', 'zap', 'dno']);
  function poleZmena(klic, psani) {
    if (!psani && PREKRESLIT.has(klic)) vykresliLevy();
    zmena(psani);
  }
  function souhrny() {
    const P = stav.P;
    const r = ROZMERY[P.druh] || KVADR;
    $('sRozmery').textContent = r.filter(([k, , o]) => !(o && (o.volby || (o.kdy && !o.kdy(P))))).map(([k]) => fmt(+P[k], 1)).join(' × ') + (r.some(([k]) => ['D', 'S', 'V'].includes(k)) ? ' mm' : '');
    const m = J.MATERIALY.find(x => x.id === P.material);
    $('sMaterial').textContent = (m ? m.g + ' g' : P.g + ' g') + ' · ' + fmt(P.t, 2) + ' mm';
    $('sOkno').textContent = P.okno && P.okno.zap ? fmt(P.okno.sirka) + (P.okno.tvar === 'kruh' ? '' : ' × ' + fmt(P.okno.vyska)) + ' mm' : T('vypnuto');
    $('sPotisk').textContent = (P.potisk.barva ? T('podklad') + ' + ' : '') + T('{n} položek', { n: P.potisk.polozky.length });
  }

  /* ---------- potisk ---------- */
  function vykresliPotisk() {
    const P = stav.P, box = $('polozky');
    $('podkladZap').checked = !!P.potisk.barva;
    if (P.potisk.barva) $('podkladBarva').value = P.potisk.barva;
    box.innerHTML = '';
    const skup = model ? DR.skupinyPotisku(model) : [];
    P.potisk.polozky.forEach((it, i) => {
      const el = document.createElement('div'); el.className = 'polozka';
      const hlava = document.createElement('div'); hlava.className = 'hlava';
      const ik = it.typ === 'text' ? '🔤' : it.typ === 'obrazek' ? '🖼' : '🎨';
      hlava.innerHTML = `<span aria-hidden="true">${ik}</span><span></span>`;
      hlava.children[1].textContent = it.typ === 'text' ? T('Text') : it.typ === 'obrazek' ? T('Obrázek') : T('Barva stěny');
      if (it.typ === 'obrazek' && obrazky[it.obr]) { const im = document.createElement('img'); im.src = obrazky[it.obr].data; im.alt = ''; hlava.appendChild(im); }
      const x = document.createElement('button'); x.className = 'x'; x.type = 'button'; x.textContent = '✕'; x.title = T('Odebrat položku'); x.setAttribute('aria-label', T('Odebrat položku'));
      x.addEventListener('click', () => { P.potisk.polozky.splice(i, 1); vykresliPotisk(); zmena(); });
      hlava.appendChild(x);
      el.appendChild(hlava);
      const mr = document.createElement('div'); mr.className = 'mrizka'; mr.id = 'pot' + i;
      el.appendChild(mr);
      const sez = [['skupStena', 'Stěna', { volby: () => skup.map(s => [s.dil + '|' + s.skup, s.nazev]), cela: true }]];
      if (it.typ === 'text') sez.push(['text', 'Text', { text: true }], ['vel', 'Velikost písma', { step: 0.5 }], ['pismo', 'Písmo', { volby: () => [['sans-serif', 'bezpatkové'], ['serif', 'patkové'], ['cursive', 'psací'], ['monospace', 'strojové']] }], ['barva', 'Barva', { barva: true }], ['tucne', 'tučně', { chk: true }]);
      if (it.typ === 'obrazek') sez.push(['sirka', 'Šířka obrázku', { kdy: () => !it.vyplnit }], ['vyplnit', 'vyplnit celou stěnu (i spadávku)', { chk: true }]);
      if (it.typ === 'barva') sez.push(['barva', 'Barva', { barva: true }]);
      if (it.typ !== 'barva') sez.push(['x', 'Posun vpravo', { min: -1000 }], ['y', 'Posun nahoru', { min: -1000 }], ['otoceni', 'Otočení', { volby: () => [['0', '0°'], ['90', '90° doprava'], ['180', '180°'], ['270', '90° doleva']] }]);
      const obj = () => Object.assign(it, { skupStena: it.dil + '|' + it.skup });
      vytvorPolePotisku(mr, sez, obj, (k) => {
        if (k === 'skupStena') { const [d, s] = it.skupStena.split('|'); it.dil = d; it.skup = s; }
        if (k === 'otoceni') it.otoceni = +it.otoceni;
        if (k === 'vyplnit') vykresliPotisk();
        zmena(k === 'text');
      });
      box.appendChild(el);
    });
    souhrny();
  }
  function vytvorPolePotisku(kontejner, seznam, objekt, onZmena) {
    // jako vytvorPole, navíc text (víceřádkový) a barva
    const zbytek = [];
    kontejner.innerHTML = '';
    for (const pol of seznam) {
      const [klic, popis, o] = pol;
      if (o && (o.text || o.barva)) {
        const box = document.createElement('div'); box.className = 'pole' + (o.text ? ' cela' : '');
        const id = 'p_' + klic + '_' + kontejner.id;
        box.innerHTML = o.text ? `<label for="${id}"></label><textarea id="${id}" rows="2"></textarea>` : `<label for="${id}"></label><input type="color" id="${id}" style="width:100%;height:30px;padding:0">`;
        box.querySelector('label').textContent = T(popis);
        const el = box.querySelector(o.text ? 'textarea' : 'input'); el.value = objekt()[klic] || (o.barva ? '#222222' : '');
        el.addEventListener('input', () => { objekt()[klic] = el.value; onZmena(klic); });
        kontejner.appendChild(box);
      } else {
        const tmp = document.createElement('div'); tmp.id = kontejner.id + '_' + klic;
        vytvorPole(tmp, [pol], objekt, onZmena);
        while (tmp.firstChild) kontejner.appendChild(tmp.firstChild);
      }
    }
    void zbytek;
  }
  function prvniSkupina() {
    const s = model ? DR.skupinyPotisku(model) : [];
    const pred = s.find(x => x.skup === 'predni') || s[0];
    return pred ? { dil: pred.dil, skup: pred.skup } : { dil: 'krabicka', skup: 'predni' };
  }
  function pridejPolozku(typ, extra) {
    const z = prvniSkupina();
    const it = Object.assign({ typ, dil: z.dil, skup: z.skup, x: 0, y: 0, otoceni: 0 }, typ === 'text' ? { text: T('Dárek'), vel: 10, barva: '#7a1f3d', pismo: 'serif', tucne: true } : {}, typ === 'barva' ? { barva: '#c8e1f2' } : {}, extra || {});
    stav.P.potisk.polozky.push(it);
    $('oddPotisk').open = true;
    vykresliPotisk(); zmena();
  }
  $('pridatText').addEventListener('click', () => pridejPolozku('text'));
  $('pridatBarvu').addEventListener('click', () => pridejPolozku('barva'));
  $('pridatObr').addEventListener('click', () => $('soubObr').click());
  $('soubObr').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const data = await zmensiObrazek(f, 2400);
      const id = 'o' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      await pridejObrazek(id, data);
      pridejPolozku('obrazek', { obr: id, sirka: 40 });
    } catch (err) { Dialog.chyba(T('Obrázek se nepodařilo načíst.')); }
  });
  $('podkladZap').addEventListener('change', (e) => { stav.P.potisk.barva = e.target.checked ? $('podkladBarva').value : ''; souhrny(); zmena(); });
  $('podkladBarva').addEventListener('input', (e) => { if ($('podkladZap').checked) { stav.P.potisk.barva = e.target.value; zmena(true); } });

  // obrázek: zmenšit na rozumnou velikost (localStorage/IndexedDB, PDF)
  function zmensiObrazek(soubor, max) {
    return new Promise((ok, ko) => {
      const r = new FileReader();
      r.onload = () => {
        const im = new Image();
        im.onload = () => {
          const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
          if (k >= 1 && soubor.size < 1.5e6) return ok(r.result);
          const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          ok(c.toDataURL(soubor.type === 'image/png' ? 'image/png' : 'image/jpeg', 0.9));
        };
        im.onerror = ko; im.src = r.result;
      };
      r.onerror = ko; r.readAsDataURL(soubor);
    });
  }
  function pridejObrazek(id, data, bezUlozeni) {
    return new Promise((ok, ko) => {
      const im = new Image();
      im.onload = () => { obrazky[id] = { data, w: im.naturalWidth, h: im.naturalHeight, img: im }; if (!bezUlozeni) idbUloz(id, data); ok(); };
      im.onerror = ko; im.src = data;
    });
  }
  /* IndexedDB pro obrázky */
  let dbSlib = null;
  function db() {
    if (dbSlib) return dbSlib;
    dbSlib = new Promise((ok, ko) => {
      try {
        const r = indexedDB.open(DB_NAZEV, 1);
        r.onupgradeneeded = () => r.result.createObjectStore('obrazky');
        r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
      } catch (e) { ko(e); }
    });
    return dbSlib;
  }
  async function idbUloz(id, data) { try { const d = await db(); d.transaction('obrazky', 'readwrite').objectStore('obrazky').put(data, id); } catch (e) { /* bez IndexedDB se obrázek neuloží */ } }
  async function idbNacti(id) { try { const d = await db(); return await new Promise((ok) => { const r = d.transaction('obrazky').objectStore('obrazky').get(id); r.onsuccess = () => ok(r.result || null); r.onerror = () => ok(null); }); } catch (e) { return null; } }
  async function nactiChybejiciObrazky(P) {
    let nove = false;
    for (const it of P.potisk.polozky) if (it.typ === 'obrazek' && it.obr && !obrazky[it.obr]) { const d = await idbNacti(it.obr); if (d) { await pridejObrazek(it.obr, d, true); nove = true; } }
    return nove;
  }
  const obrInfo = () => { const o = {}; for (const [k, v] of Object.entries(obrazky)) o[k] = { w: v.w, h: v.h, data: v.data }; return o; };

  /* ---------- přepočet a kreslení ---------- */
  let casovac = null;
  function zmena(psani) {
    souhrny();
    clearTimeout(casovac);
    casovac = setTimeout(() => { prepocet(); ulozHistorii(); ulozAuto(); }, psani ? 220 : 30);
  }
  function prepocet() {
    try { model = DR.sestav(stav.P); }
    catch (e) { console.error(e); Dialog.chyba(T('Rozvin se nepodařilo spočítat – zkuste jiné rozměry.')); return; }
    maPotisk = !!(stav.P.potisk.barva || stav.P.potisk.polozky.length);
    ops = maPotisk ? DR.potiskOps(model, obrInfo(), stav.cary.spadavka) : [];
    sc = V.scena(model, { popisky: stav.cary.popisky, cisla: stav.cary.cisla !== false, spadavka: stav.cary.spadavka, bezpecna: stav.cary.bezpecna, potisk: maPotisk, t: T });
    // výběr stěn potisku se mění s druhem
    const sk = DR.skupinyPotisku(model);
    for (const it of stav.P.potisk.polozky) if (!sk.some(s => s.dil === it.dil && s.skup === it.skup) && sk[0]) { const p = sk.find(s => s.skup === it.skup) || sk[0]; it.dil = p.dil; it.skup = p.skup; }
    if (document.querySelectorAll('#polozky .polozka').length !== stav.P.potisk.polozky.length || !$('polozky').dataset.druh || $('polozky').dataset.druh !== stav.P.druh) { $('polozky').dataset.druh = stav.P.druh; vykresliPotisk(); }
    kresli2d(true);
    textura3d();
    rz = null;
    vysledky();
    setTimeout(() => { rz = spocitejRozvrh(); vysledky(); if (archRezim) kresli2d(false); }, 0);
  }
  function spocitejRozvrh() {
    const a = stav.arch;
    return V.rozvrh(model, { format: a.format, orientace: a.orientace, okraj: a.okraj, sirka: a.sirka, vyska: a.vyska, mezera: a.mezera, kusu: a.kusu, prekryv: a.prekryv, spadavka: stav.cary.spadavka, potisk: maPotisk, otaceni: a.otaceni });
  }

  /* 2D náhled: SVG s posunem a zoomem přes viewBox */
  let vb = null, archRezim = false, posledniBox = null;
  function kresli2d(prizpusobit) {
    const pl = $('plocha2d');
    let svg;
    if (archRezim && rz) svg = V.svgArchy(model, sc, ops, rz, { obrazky: obrInfo(), okrajArchu: true });
    else svg = V.svgNahled(model, sc, ops, { obrazky: obrInfo() });
    const nap = pl.querySelector('.napoveda2d');
    pl.innerHTML = svg; pl.appendChild(nap);
    const el = pl.querySelector('svg'); el.removeAttribute('width'); el.removeAttribute('height');
    const vbAttr = el.getAttribute('viewBox').split(' ').map(Number);
    const klic = archRezim ? 'arch' + (rz ? rz.rezim + rz.stranky.length : '') : model.P.druh + ':' + Math.round(vbAttr[2]) + 'x' + Math.round(vbAttr[3]);
    if (!vb || (prizpusobit && klic !== posledniBox)) vb = { x: vbAttr[0], y: vbAttr[1], w: vbAttr[2], h: vbAttr[3] };
    posledniBox = klic;
    el.setAttribute('viewBox', [vb.x, vb.y, vb.w, vb.h].join(' '));
    el.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    legenda();
  }
  function fit2d() { const el = $('plocha2d').querySelector('svg'); if (!el) return; vb = null; posledniBox = null; kresli2d(true); }
  function zoom2d(f, cx, cy) {
    if (!vb) return;
    const el = $('plocha2d').querySelector('svg'), r = el.getBoundingClientRect();
    const k = Math.max(vb.w / r.width, vb.h / r.height);
    const ox = vb.x + (vb.w - r.width * k) / 2, oy = vb.y + (vb.h - r.height * k) / 2;
    const px = cx == null ? vb.x + vb.w / 2 : ox + (cx - r.left) * k, py = cy == null ? vb.y + vb.h / 2 : oy + (cy - r.top) * k;
    vb = { x: px - (px - vb.x) * f, y: py - (py - vb.y) * f, w: vb.w * f, h: vb.h * f };
    el.setAttribute('viewBox', [vb.x, vb.y, vb.w, vb.h].join(' '));
  }
  (function ovladani2d() {
    const pl = $('plocha2d'); let tah = null; const uk = new Map(); let pinch = null;
    pl.addEventListener('wheel', (e) => { e.preventDefault(); zoom2d(e.deltaY < 0 ? 1 / 1.15 : 1.15, e.clientX, e.clientY); }, { passive: false });
    pl.addEventListener('pointerdown', (e) => { uk.set(e.pointerId, [e.clientX, e.clientY]); pl.setPointerCapture(e.pointerId); if (uk.size === 2) { const [a, b] = [...uk.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); tah = null; return; } tah = { x: e.clientX, y: e.clientY }; pl.classList.add('tahne'); });
    pl.addEventListener('pointermove', (e) => {
      if (!uk.has(e.pointerId) || !vb) return; uk.set(e.pointerId, [e.clientX, e.clientY]);
      if (uk.size === 2 && pinch) { const [a, b] = [...uk.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom2d(pinch / d, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); pinch = d; return; }
      if (!tah) return;
      const el = pl.querySelector('svg'), r = el.getBoundingClientRect(), k = Math.max(vb.w / r.width, vb.h / r.height);
      vb.x -= (e.clientX - tah.x) * k; vb.y -= (e.clientY - tah.y) * k; tah = { x: e.clientX, y: e.clientY };
      el.setAttribute('viewBox', [vb.x, vb.y, vb.w, vb.h].join(' '));
    });
    const konec = (e) => { uk.delete(e.pointerId); if (uk.size < 2) pinch = null; tah = null; pl.classList.remove('tahne'); };
    pl.addEventListener('pointerup', konec); pl.addEventListener('pointercancel', konec);
  })();
  $('z2dFit').addEventListener('click', fit2d);
  $('z2dPlus').addEventListener('click', () => zoom2d(1 / 1.3));
  $('z2dMinus').addEventListener('click', () => zoom2d(1.3));
  $('z2dArch').addEventListener('click', () => {
    archRezim = !archRezim; $('z2dArch').setAttribute('aria-pressed', String(archRezim));
    if (archRezim && !rz) rz = spocitejRozvrh();
    vb = null; posledniBox = null; kresli2d(true);
  });
  function legenda() {
    const box = $('legenda'); box.hidden = !stav.cary.legenda;
    if (!stav.cary.legenda) return;
    const pritomne = new Set(sc.cary.map(c => c.v));
    box.innerHTML = '';
    for (const [k, Vr] of Object.entries(V.VRSTVY)) {
      if (k === 'POPIS' || !pritomne.has(k)) continue;
      const s = document.createElement('span');
      s.innerHTML = `<svg viewBox="0 0 28 6" aria-hidden="true"><line x1="1" y1="3" x2="27" y2="3" stroke="${Vr.barva}" stroke-width="2"${Vr.carky ? ` stroke-dasharray="${Vr.carky.map(x => x * 1.6).join(' ')}"` : ''}/></svg><span></span>`;
      s.lastChild.textContent = T(Vr.nazev);
      box.appendChild(s);
    }
  }

  /* kreslení operací potisku a čar na plátno (souřadnice kusu, ctx už má transformaci mm → px) */
  function kresliOps(ctx, opsy) {
    const cesta = (body) => { ctx.moveTo(body[0][0], body[0][1]); for (let i = 1; i < body.length; i++) ctx.lineTo(body[i][0], body[i][1]); ctx.closePath(); };
    for (const op of opsy) {
      ctx.save();
      if (op.typ === 'pozadi') {
        ctx.beginPath(); cesta(op.obrys); for (const h of op.diry) cesta(h);
        ctx.fillStyle = op.barva; ctx.fill('evenodd');
        if (op.spadavka > 0) { ctx.strokeStyle = op.barva; ctx.lineWidth = 2 * op.spadavka; ctx.lineJoin = 'round'; ctx.stroke(); }
        ctx.restore(); continue;
      }
      ctx.beginPath(); for (const c of op.clip) cesta(c); ctx.clip();
      if (op.typ === 'barva') { ctx.fillStyle = op.barva; ctx.fill(); }
      else if (op.typ === 'obrazek') { const o = obrazky[op.obr]; if (o && o.img) { ctx.transform(...op.m); ctx.drawImage(o.img, -op.w / 2, -op.h / 2, op.w, op.h); } }
      else if (op.typ === 'text') {
        ctx.transform(...op.m);
        ctx.font = (op.tucne ? 'bold ' : '') + op.vel + 'px ' + op.pismo;
        ctx.fillStyle = op.barva; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const r = op.text.split('\n'), lh = op.vel * 1.2;
        r.forEach((t, i) => ctx.fillText(t, 0, -(r.length - 1) * lh / 2 + i * lh));
      }
      ctx.restore();
    }
  }
  function kresliCary(ctx, scena) {
    for (const c of scena.cary) {
      const Vr = V.VRSTVY[c.v];
      ctx.strokeStyle = Vr.barva; ctx.lineWidth = c.srafa ? 0.08 : Vr.w; ctx.setLineDash(Vr.carky || []); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(c.b[0][0], c.b[0][1]); for (let i = 1; i < c.b.length; i++) ctx.lineTo(c.b[i][0], c.b[i][1]); if (c.z) ctx.closePath(); ctx.stroke();
    }
    ctx.setLineDash([]);
    for (const t of scena.texty) {
      ctx.save(); ctx.translate(t.x, t.y); ctx.rotate(t.uhel * Math.PI / 180);
      ctx.font = t.vel + 'px sans-serif'; ctx.fillStyle = V.VRSTVY.POPIS.barva; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(t.text, 0, 0); ctx.restore();
    }
  }

  /* ---------- 3D ---------- */
  const n3d = window.PAPOBAL_3D.vytvor($('c3d'));
  let texCanvas = null;
  function textura3d() {
    const m = J.MATERIALY.find(x => x.id === stav.P.material);
    const barva = m ? m.barva : '#f2efe8';
    let textura = null;
    if (maPotisk) {
      const b = stav.cary.spadavka, box = model.box;
      const k = Math.min(5, 2000 / Math.max(box.w + 2 * b, box.h + 2 * b));
      if (!texCanvas) texCanvas = document.createElement('canvas');
      texCanvas.width = Math.ceil((box.w + 2 * b) * k); texCanvas.height = Math.ceil((box.h + 2 * b) * k);
      const ctx = texCanvas.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = barva; ctx.fillRect(0, 0, texCanvas.width, texCanvas.height);
      ctx.setTransform(k, 0, 0, k, -(box.minx - b) * k, -(box.miny - b) * k);
      kresliOps(ctx, ops);
      textura = { canvas: texCanvas, k, x0: box.minx - b, y0: box.miny - b };
    }
    n3d.nastav({ model, textura, barvaVnejsi: barva, barvaVnitrni: ztmav(barva, 0.88), s: n3d.s });
    n3d.prekresli();
  }
  function ztmav(hex, f) { const c = [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * f)); return '#' + c.map(x => x.toString(16).padStart(2, '0')).join(''); }
  $('slozeni').addEventListener('input', (e) => { n3d.slozeni(+e.target.value / 1000); $('slozeniHod').textContent = Math.round(+e.target.value / 10) + ' %'; });
  let anim = null;
  function prehrat() {
    if (anim) { cancelAnimationFrame(anim); anim = null; }
    const t0 = performance.now(), dur = 3200;
    const krok = (t) => {
      const u = Math.min(1, (t - t0) / dur);
      n3d.slozeni(u); $('slozeni').value = String(Math.round(u * 1000)); $('slozeniHod').textContent = Math.round(u * 100) + ' %';
      if (u < 1) anim = requestAnimationFrame(krok); else anim = null;
    };
    anim = requestAnimationFrame(krok);
  }

  /* ---------- výsledky a kontrola ---------- */
  function vysledky() {
    if (!model) return;
    const P = model.P, tab = [];
    const radek = (a, b) => tab.push(`<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`);
    radek(T('Druh'), T(model.druh.nazev));
    if (model.druh.kvadr) radek(T('Vnitřní rozměr (obsah)'), fmt(P.D) + ' × ' + fmt(P.S) + ' × ' + fmt(P.V) + ' mm');
    if (model.vnejsi) radek(T('Vnější rozměr složeného obalu'), model.vnejsi.map(x => fmt(x)).join(' × ') + ' mm');
    radek(T('Rozvin (přířez)'), model.dily.map(z => fmt(z.geo.box.w) + ' × ' + fmt(z.geo.box.h)).join(' + ') + ' mm');
    radek(T('Plocha papíru / hmotnost 1 ks'), fmt(model.plochaMm2 / 100, 0) + ' cm² · ' + fmt(model.hmotnostG, 1) + ' g');
    radek(T('Délka řezu'), fmt(model.delky.rez / 1000, 2) + ' m');
    radek(T('Ohyby hora / údolí'), fmt(model.delky.hora / 1000, 2) + ' / ' + fmt(model.delky.udoli / 1000, 2) + ' m');
    if (model.delky.perf > 0) radek(T('Perforace'), fmt(model.delky.perf / 1000, 2) + ' m');
    if (model.delky.lepidlo > 0) radek(T('Lepená plocha'), fmt(model.delky.lepidlo / 100, 1) + ' cm²');
    const ok = model.dily.find(z => z.dil._okno);
    if (ok) radek(T('Fólie na okénko'), fmt(ok.dil._okno.folie[0]) + ' × ' + fmt(ok.dil._okno.folie[1]) + ' mm');
    radek(T('Materiál'), fmt(P.t, 2) + ' mm · ' + P.g + ' g/m²');
    if (rz) {
      const A = rz.arch, f = stav.arch.format === 'vlastni' ? T('vlastní') : stav.arch.format;
      radek(T('Arch'), f + ' ' + fmt(A.w) + ' × ' + fmt(A.h) + ' mm');
      if (rz.rezim === 'arch') {
        radek(T('Kusů na arch'), rz.naArch + (rz.vzor ? ' (' + T(rz.vzor) + ')' : ''));
        radek(T('Využití archu'), fmt(100 * rz.naArch * model.plochaMm2 / (A.w * A.h), 0) + ' %');
        radek(T('Listů PDF'), String(V.pocetStran(rz, { info: stav.arch.info })) + (stav.arch.kusu > 0 ? ' · ' + T('{n} ks', { n: rz.celkem }) : ''));
      } else if (rz.rezim === 'dily') radek(T('Listů PDF'), T('{n} (díly zvlášť, {k} ks)', { n: V.pocetStran(rz, { info: stav.arch.info }), k: rz.celkem }));
      else radek(T('Listů PDF'), T('{n} (dělení {nx} × {ny})', { n: V.pocetStran(rz, { info: stav.arch.info }), nx: rz.nx, ny: rz.ny }));
    } else radek(T('Kusů na arch'), '…');
    $('vysledky').innerHTML = tab.join('');
    $('poznVysledky').textContent = T('Hmotnost = plocha přířezu × gramáž. Délky řezu a ohybů jsou pro jeden kus (plotr, výsekový nůž).');
    // postup skládání a lepení (stejná čísla jsou na lepených plochách rozvinu)
    $('postup').innerHTML = V.radkyPostupu(model, sc, T).map(d => (d.nadpis ? `<li class="dil-nadpis"><b>${esc(d.nadpis)}</b></li>` : '') + d.kroky.map((r, i) => `<li><span class="zn">${i + 1}.</span><span>${esc(r)}</span></li>`).join('')).join('');
    // kontrola
    const k = model.kontroly.slice();
    if (rz) {
      if (rz.rezim === 'listy') k.push({ u: 'warn', t: T('Rozvin {w} × {h} mm se nevejde na arch – rozdělí se na {n} listů s překryvem. Větší arch (A3) to vyřeší bez lepení.', { w: fmt(model.sirka), h: fmt(model.vyska), n: rz.stranky.length }) });
      else if (rz.rezim === 'dily') k.push({ u: 'ok', t: T('Sada se nevejde na jeden arch, díly jsou proto rozložené zvlášť – celkem {n} listů, nic se nelepí z kousků.', { n: rz.stranky.length }) });
      else k.push({ u: 'ok', t: T('Vejde se na arch {f}: {n} ks na arch.', { f: stav.arch.format === 'vlastni' ? T('vlastní') : stav.arch.format, n: rz.naArch }) });
    }
    const chyb = k.filter(x => x.u === 'chyba').length, varo = k.filter(x => x.u === 'warn').length;
    if (!chyb && !varo) k.unshift({ u: 'ok', t: T('Bez chyb: obrys je uzavřený, chlopně se po složení nepřekrývají, rozměry sedí.') });
    const zn = { chyba: '✖', warn: '⚠', info: 'ℹ', ok: '✔' };
    const parametry = (p) => { if (!p) return undefined; const o = {}; for (const [kk, v] of Object.entries(p)) o[kk] = typeof v === 'string' && /[a-zá-ž]/i.test(v) ? T(v) : v; return o; };
    $('kontrola').innerHTML = k.map(x => `<li class="${x.u}"><span class="zn" aria-hidden="true">${zn[x.u] || '•'}</span><span>${esc(T(x.t, parametry(x.p)))}</span></li>`).join('');
    const od = $('odznak'); od.textContent = chyb ? String(chyb) : varo ? String(varo) : '✔'; od.className = 'odznak' + (chyb ? ' chyba' : varo ? ' warn' : '');
    od.title = chyb ? T('{n} chyb', { n: chyb }) : varo ? T('{n} upozornění', { n: varo }) : T('bez chyb');
    const o2 = $('odznak2d'); o2.hidden = !chyb && !varo; o2.textContent = od.textContent; o2.className = od.className; o2.title = od.title;
    $('mereni').innerHTML = model.mereni.length ? `<tr><td colspan="2"><b>${esc(T('Změřeno na složeném modelu'))}</b></td><td></td></tr>` + model.mereni.map(m => `<tr><td>${esc(T(m.nazev))}</td><td>${esc(T('cíl {c}', { c: fmt(m.cil, 2) }))}</td><td>${m.hodnota == null ? '?' : fmt(m.hodnota, 2)} mm ${m.ok ? '✔' : '✖'}</td></tr>`).join('') : '';
  }
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  /* ---------- historie, ukládání, sdílení ---------- */
  const snimek = () => JSON.stringify({ P: stav.P, poDruzich: stav.poDruzich, arch: stav.arch, cary: stav.cary });
  let historie = [], hi = -1;
  function ulozHistorii() {
    const s = snimek();
    if (historie[hi] === s) return;
    historie = historie.slice(0, hi + 1); historie.push(s); if (historie.length > 80) historie.shift(); hi = historie.length - 1;
    tlacitkaHistorie();
  }
  function tlacitkaHistorie() { $('btnZpet').disabled = hi <= 0; $('btnZnovu').disabled = hi >= historie.length - 1; }
  function aplikuj(o, bezHistorie) {
    if (!o) return;
    const P = DR.normalizuj(o.P || o);
    if (P.vnejsiZadane) { Object.assign(P, P.vnejsiZadane); delete P.vnejsiZadane; }
    stav.P = P;
    stav.poDruzich = o.poDruzich || {};
    stav.arch = Object.assign({}, ARCH0, o.arch || {});
    stav.cary = Object.assign({}, CARY0, o.cary || {});
    nastavNabidky();
    vykresliLevy();
    prepocet();
    if (!bezHistorie) ulozHistorii();
    ulozAuto();
    nactiChybejiciObrazky(stav.P).then(n => { if (n) { vykresliPotisk(); prepocet(); } });
  }
  function zpet() { if (hi > 0) { hi--; aplikuj(JSON.parse(historie[hi]), true); tlacitkaHistorie(); } }
  function znovu() { if (hi < historie.length - 1) { hi++; aplikuj(JSON.parse(historie[hi]), true); tlacitkaHistorie(); } }
  function ulozAuto() { try { localStorage.setItem(KLIC_PROJEKT, snimek()); } catch (e) { /* plné úložiště */ } }
  function stahni(obsah, jmeno, typ) {
    const blob = obsah instanceof Blob ? obsah : new Blob([obsah], { type: typ || 'application/octet-stream' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = jmeno;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function nazevSouboru(pripona) {
    const P = stav.P, D = DR.DRUHY[P.druh];
    const zaklad = (D.nazev + '_' + [P.D, P.S, P.V].map(x => Math.round(x)).join('x')).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.-]+/g, '_').toLowerCase();
    return zaklad + '.' + pripona;
  }
  function ulozitProjekt() {
    const pouzite = new Set(); for (const P of [stav.P, ...Object.values(stav.poDruzich)]) for (const it of (P.potisk ? P.potisk.polozky : [])) if (it.obr) pouzite.add(it.obr);
    const obr = {}; for (const id of pouzite) if (obrazky[id]) obr[id] = obrazky[id].data;
    stahni(JSON.stringify({ typ: 'papirove_obaly', verze: 1, ulozeno: new Date().toISOString(), stav: JSON.parse(snimek()), obrazky: obr }, null, 1), nazevSouboru('json'), 'application/json');
  }
  $('soubProjekt').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const o = JSON.parse(await f.text());
      if (o.typ !== 'papirove_obaly' || !o.stav) throw new Error('typ');
      for (const [id, data] of Object.entries(o.obrazky || {})) await pridejObrazek(id, data);
      aplikuj(o.stav);
      Dialog.info(T('Projekt načten.'));
    } catch (err) { Dialog.chyba(T('Soubor není projekt papírových obalů.')); }
  });
  const b64 = { do: (s) => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), z: (s) => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))) };
  async function sdilet() {
    const P = JSON.parse(JSON.stringify(stav.P));
    P.potisk.polozky = P.potisk.polozky.filter(it => it.typ !== 'obrazek');
    const url = location.href.split('#')[0] + '#p=' + b64.do(JSON.stringify({ P, arch: stav.arch, cary: stav.cary }));
    try { await navigator.clipboard.writeText(url); Dialog.info(T('Odkaz zkopírován do schránky (obrázky se do odkazu nevkládají).')); }
    catch (e) { await Dialog.zeptej(T('Odkaz na tento obal:'), url); }
  }

  /* ---------- exporty ---------- */
  let pismoSlib = null;
  function nactiPismo() {
    if (window.FONTY_JS && window.FONTY_JS['LiberationSans-Regular.ttf']) return Promise.resolve(window.FONTY_JS['LiberationSans-Regular.ttf']);
    if (pismoSlib) return pismoSlib;
    pismoSlib = new Promise((ok) => {
      const s = document.createElement('script'); s.src = 'stitky_panely/fonty/LiberationSans-Regular.ttf.js';
      s.onload = () => ok((window.FONTY_JS || {})['LiberationSans-Regular.ttf'] || null);
      s.onerror = () => { pismoSlib = null; ok(null); };
      document.head.appendChild(s);
    });
    return pismoSlib;
  }
  // potisk kusu jako průhledný PNG v natočení rot (pro PDF)
  function rastrPotisku(rot) {
    const b = stav.cary.spadavka, box = model.box, [w, h] = J.rozmerOtoceny(box, rot);
    const k = Math.min(10, 3200 / Math.max(w + 2 * b, h + 2 * b));
    const c = document.createElement('canvas'); c.width = Math.ceil((w + 2 * b) * k); c.height = Math.ceil((h + 2 * b) * k);
    const ctx = c.getContext('2d');
    const m = V.maticeKusu(box, { x: b, y: b, rot });
    ctx.setTransform(k * m[0], k * m[1], k * m[2], k * m[3], k * m[4], k * m[5]);
    kresliOps(ctx, ops);
    return { data: c.toDataURL('image/png'), format: 'PNG', x0: -b, y0: -b, w: c.width / k, h: c.height / k };
  }
  async function exportPdf() {
    if (!window.jspdf) { Dialog.chyba(T('Knihovna PDF se ještě nenačetla – zkuste to za chvíli.')); return; }
    const rozv = rz || spocitejRozvrh();
    const pismo = await nactiPismo();
    if (!pismo) Dialog.info(T('Písmo se nenačetlo – PDF bude bez diakritiky.'));
    let rastry = null;
    if (maPotisk) { rastry = {}; const roty = new Set(); for (const s of rozv.stranky) for (const k of V.kusyStrany(rozv, s)) roty.add(k.rot % 360); for (const r of roty) rastry[r] = rastrPotisku(r); }
    const doc = V.pdf(window.jspdf.jsPDF, model, sc, rozv, { pismo, rastry, info: stav.arch.info, t: T, format: stav.arch.format });
    stahni(doc.output('blob'), nazevSouboru('pdf'));
  }
  function exportSvg() {
    const rozv = rz || spocitejRozvrh();
    const s = rozv.rezim !== 'listy' ? V.svgArchy(model, sc, ops, rozv, { obrazky: obrInfo() }) : V.svgNahled(model, sc, ops, { obrazky: obrInfo() });
    stahni('<?xml version="1.0" encoding="UTF-8"?>\n' + s, nazevSouboru('svg'), 'image/svg+xml');
  }
  function exportPlotr() { const rozv = rz || spocitejRozvrh(); const n = rozv.rezim === 'dily' ? rozv.stranky.length : 1;
    for (let i = 0; i < n; i++) setTimeout(() => stahni(V.svgPlotr(model, sc, rozv, { perfJakoRez: stav.cary.perfRez, strana: i }), nazevSouboru('plotr' + (n > 1 ? i + 1 : '') + '.svg'), 'image/svg+xml'), i * 300); }
  function exportDxf() { const rozv = rz || spocitejRozvrh(); stahni(V.dxf(model, sc, rozv, {}), nazevSouboru('dxf'), 'application/dxf'); }
  function exportPng() {
    const b = maPotisk ? stav.cary.spadavka : 0, box = sc.box, m = 3;
    const k = Math.min(300 / 25.4, 7000 / Math.max(box.w + 2 * m, box.h + 2 * m));
    const c = document.createElement('canvas'); c.width = Math.ceil((box.w + 2 * m) * k); c.height = Math.ceil((box.h + 2 * m) * k);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.setTransform(k, 0, 0, k, -(box.minx - m) * k, -(box.miny - m) * k);
    if (maPotisk) kresliOps(ctx, ops);
    kresliCary(ctx, sc);
    void b;
    c.toBlob((bl) => { if (bl) stahni(bl, nazevSouboru('png')); else Dialog.chyba(T('PNG se nepodařilo vytvořit (příliš velký obrázek).')); }, 'image/png');
  }

  /* ---------- nabídky lišty (vzor prompty.html) ---------- */
  function zavriNabidky() {
    document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; });
    document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  }
  document.querySelectorAll('[data-nabidka]').forEach(b => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const n = $(b.dataset.nabidka), bylo = !n.hidden;
    zavriNabidky(); if (bylo) return;
    n.hidden = false; b.setAttribute('aria-expanded', 'true');
    const r = b.getBoundingClientRect();
    n.style.top = (r.bottom + 4) + 'px';
    n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
  }));
  const PRIKAZY = {
    zpet, znovu,
    vychozi: async () => { if (await Dialog.potvrd(T('Vrátit výchozí hodnoty druhu „{d}“? Potisk zůstane.', { d: T(DR.DRUHY[stav.P.druh].nazev) }))) { const pot = stav.P.potisk; stav.P = DR.vychozi(stav.P.druh); stav.P.potisk = pot; vykresliLevy(); zmena(); } },
    pdf: exportPdf, svg: exportSvg, plotr: exportPlotr, dxf: exportDxf, png: exportPng,
    ulozitProjekt, nacistProjekt: () => $('soubProjekt').click(), sdilet,
    tvary: () => { const d = $('oddTvary'); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    napoveda: () => { $('napoveda').hidden = false; $('napoveda').querySelector('.zavrit').focus(); },
    zavritNapovedu: () => { $('napoveda').hidden = true; },
    'pohled-sikmo': () => n3d.pohled('sikmo'), 'pohled-zepredu': () => n3d.pohled('zepredu'), 'pohled-shora': () => n3d.pohled('shora'), 'pohled-zboku': () => n3d.pohled('zboku'),
    prehrat
  };
  function prikaz(id) { zavriNabidky(); const p = PRIKAZY[id]; if (p) p(); }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-prikaz]');
    if (b && !b.disabled) { e.stopPropagation(); return prikaz(b.dataset.prikaz); }
    if (!e.target.closest('.nabidka')) zavriNabidky();
    if (e.target.id === 'napoveda') $('napoveda').hidden = true;
  });
  addEventListener('resize', zavriNabidky);
  document.addEventListener('keydown', (e) => {
    const vPoli = /INPUT|TEXTAREA|SELECT/.test(document.activeElement && document.activeElement.tagName);
    if (e.key === 'Escape') { zavriNabidky(); $('napoveda').hidden = true; return; }
    if (e.key === 'F1') { e.preventDefault(); prikaz('napoveda'); return; }
    if (e.ctrlKey || e.metaKey) {
      const k = e.key.toLowerCase();
      if (k === 's') { e.preventDefault(); ulozitProjekt(); }
      else if (k === 'z' && !vPoli) { e.preventDefault(); e.shiftKey ? znovu() : zpet(); }
      else if (k === 'y' && !vPoli) { e.preventDefault(); znovu(); }
      return;
    }
    if (!vPoli && e.key === '0') fit2d();
  });

  // pole v nabídkách Arch / Čáry / Zobrazit
  const NAB = [['a_format', 'arch', 'format', 'sel'], ['a_sirka', 'arch', 'sirka'], ['a_vyska', 'arch', 'vyska'], ['a_orientace', 'arch', 'orientace', 'sel'], ['a_okraj', 'arch', 'okraj'], ['a_mezera', 'arch', 'mezera'], ['a_kusu', 'arch', 'kusu'], ['a_otaceni', 'arch', 'otaceni', 'chk'], ['a_prekryv', 'arch', 'prekryv'], ['a_info', 'arch', 'info', 'chk'],
    ['c_popisky', 'cary', 'popisky', 'chk'], ['c_cisla', 'cary', 'cisla', 'chk'], ['c_spadavka', 'cary', 'spadavka'], ['c_bezpecna', 'cary', 'bezpecna'], ['c_perfRez', 'cary', 'perfRez', 'chk'], ['c_legenda', 'cary', 'legenda', 'chk']];
  function nastavNabidky() {
    for (const [id, sk, k, typ] of NAB) { const el = $(id); if (typ === 'chk') el.checked = !!stav[sk][k]; else el.value = stav[sk][k]; }
    $('a_vlastni').hidden = stav.arch.format !== 'vlastni';
    $('z_3d').checked = gui.r3d; $('z_vedle').checked = gui.vedle;
    rozvrzeni();
  }
  for (const [id, sk, k, typ] of NAB) {
    const el = $(id);
    el.addEventListener(typ === 'chk' || typ === 'sel' ? 'change' : 'input', () => {
      let v = typ === 'chk' ? el.checked : typ === 'sel' ? el.value : parseFloat(el.value);
      if (typ !== 'chk' && typ !== 'sel' && !isFinite(v)) return;
      if (k === 'kusu') v = Math.max(0, Math.round(v));
      stav[sk][k] = v;
      if (k === 'format') $('a_vlastni').hidden = v !== 'vlastni';
      zmena(typ !== 'chk' && typ !== 'sel');
    });
  }
  $('z_3d').addEventListener('change', (e) => { gui.r3d = e.target.checked; ulozGui(); rozvrzeni(); });
  $('z_vedle').addEventListener('change', (e) => { gui.vedle = e.target.checked; ulozGui(); rozvrzeni(); });
  function rozvrzeni() {
    $('karta3d').hidden = !gui.r3d;
    $('stred').style.gridTemplateColumns = gui.vedle && gui.r3d && innerWidth > 1300 ? '' : 'minmax(0,1fr)';
    $('karta2d').classList.toggle('siroka', !gui.r3d);
    n3d.prekresli();
  }
  addEventListener('resize', () => rozvrzeni());

  // levý box: přepínač vnitřní/vnější, předvolby, materiál
  document.querySelectorAll('#prepRozmer button').forEach(b => b.addEventListener('click', () => {
    if (stav.P.rozmer === b.dataset.rozmer) return;
    const t = stav.P.t, kv = DR.DRUHY[stav.P.druh].kv || 0, s = b.dataset.rozmer === 'vnejsi' ? 1 : -1;
    // přepočítat čísla, aby obal zůstal stejný
    stav.P.D = Math.round((stav.P.D + s * 2 * t) * 10) / 10; stav.P.S = Math.round((stav.P.S + s * 2 * t) * 10) / 10; stav.P.V = Math.round((stav.P.V + s * (kv + 1) * t) * 10) / 10;
    stav.P.rozmer = b.dataset.rozmer; vykresliLevy(); zmena();
  }));
  $('predvolba').addEventListener('change', (e) => {
    const i = e.target.value; if (i === '') return;
    const [, hodn] = DR.PREDVOLBY[stav.P.druh][+i];
    const pot = stav.P.potisk;
    stav.P = Object.assign(DR.vychozi(stav.P.druh), JSON.parse(JSON.stringify(hodn)));
    if (hodn.okno) stav.P.okno = Object.assign(DR.vychozi(stav.P.druh).okno, hodn.okno);
    stav.P.potisk = pot;
    $('sPredvolby').textContent = T(DR.PREDVOLBY[stav.P.druh][+i][0]);
    vykresliLevy(); $('predvolba').value = i; zmena();
  });
  $('material').addEventListener('change', (e) => {
    const m = J.MATERIALY.find(x => x.id === e.target.value);
    stav.P.material = e.target.value;
    if (m) { stav.P.t = m.t; stav.P.g = m.g; $('t').value = m.t; $('g').value = m.g; }
    zmena();
  });
  for (const id of ['t', 'g']) $(id).addEventListener('input', (e) => {
    const v = parseFloat(String(e.target.value).replace(',', '.')); if (!isFinite(v) || v <= 0) return;
    stav.P[id] = v; stav.P.material = 'vlastni'; $('material').value = 'vlastni'; zmena(true);
  });

  /* ---------- uložené tvary ---------- */
  if (window.Tvary) {
    Tvary.pripoj({
      klic: KLIC_TVARY, typ: 'papirove_obaly', nazev: T('Papírové obaly'), kontejner: $('tvary'),
      parametry: () => { const P = JSON.parse(JSON.stringify(stav.P)); return { P, arch: stav.arch, cary: stav.cary }; },
      pouzij: (p) => aplikuj(p),
      popis: (p) => { const P = p.P || {}, D = DR.DRUHY[P.druh]; return (D ? T(D.nazev) : '') + ' ' + [P.D, P.S, P.V].filter(x => x != null).map(x => fmt(+x)).join(' × ') + ' mm'; }
    });
  }

  /* ---------- start ---------- */
  vykresliTypy();
  let start = null;
  const h = location.hash.match(/[#&]p=([^&]+)/);
  if (h) { try { start = JSON.parse(b64.z(h[1])); } catch (e) { start = null; } }
  if (!start) { try { start = JSON.parse(localStorage.getItem(KLIC_PROJEKT) || 'null'); } catch (e) { start = null; } }
  if (start) aplikuj(start);
  else { nastavNabidky(); vykresliLevy(); prepocet(); ulozHistorii(); }
  window.PAPOBAL_UI = { get model() { return model; }, get rz() { return rz || spocitejRozvrh(); }, get stav() { return stav; }, aplikuj, prikaz, n3d, zmenDruh, pridejPolozku, pridejObrazek, sc: () => sc, ops: () => ops, exportPdfDoc: async () => { const rozv = rz || spocitejRozvrh(); return V.pdf(window.jspdf.jsPDF, model, sc, rozv, { pismo: await nactiPismo(), rastry: maPotisk ? { 0: rastrPotisku(0) } : null, info: stav.arch.info, t: T }); } };
})();
