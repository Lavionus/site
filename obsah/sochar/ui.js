/* ============================================================
   sochar/ui.js – ovládání Sochařské dílny: nabídky, štětce, panel, ukazatel (myš/pero/dotyk), klávesy.
   Stav stránky je v SCH.app (pro testy: SCH.app.sit, SCH.app.zob, SCH.app.hist…).
   ============================================================ */
(function () {
  'use strict';
  const SCH = globalThis.SCH;
  const $ = id => document.getElementById(id);
  const KLIC = 'webapp_sochar_nastaveni';

  /* ---------- nastavení ---------- */
  const VYCHOZI = {
    stetec: 'kreslit', polomerPx: 60, roztec: 0.15, tlak: true, obratit: false,
    matcap: 'hlina', drat: false, mrizka: true, rovina: false, zrcKurzor: true, panel: true,
    sym: { x: true, y: false, z: false }, radialne: 0, mapa: false, stetce: {},
    dyn: { zap: false, rezim: 'rel', detail: 0.15, mm: 0.5 },
    barva: [196, 74, 58], nedavne: [], mat: { rezim: 'matcap', drsnost: 0.6, kov: 0 }, pozadi: 'motiv',
    alfa: { druh: null, rezim: 'vzor', meritko: 1, sila: 1 }, rezimTahu: 'souvisly', lina: 0, tlakVelikost: false,
    oblibene: ['kreslit', 'hlina', 'vyhladit', 'uchopit', 'ryha', 'maska'],
    dil: { id: 'oko', velikost: 10, natoceni: 0, zapustit: 0.15 },      // nástroj Vložit díl (ui_doplnky.js)
  };
  let nast;
  try { nast = Object.assign({}, VYCHOZI, JSON.parse(localStorage.getItem(KLIC) || '{}')); } catch (e) { nast = Object.assign({}, VYCHOZI); }
  nast.sym = Object.assign({}, VYCHOZI.sym, nast.sym); nast.stetce = nast.stetce || {};
  nast.dyn = Object.assign({}, VYCHOZI.dyn, nast.dyn);
  nast.mat = Object.assign({}, VYCHOZI.mat, nast.mat);
  nast.alfa = Object.assign({}, VYCHOZI.alfa, nast.alfa);
  nast.dil = Object.assign({}, VYCHOZI.dil, nast.dil);
  if (!(SCH.dily && SCH.dily.DILY[nast.dil.id])) nast.dil.id = 'oko';
  // staré / neznámé hodnoty z uloženého nastavení nesmí shodit start
  for (const [id, n] of Object.entries(nast.stetce)) if (!SCH.STETCE[id] || (n && n.krivka && !SCH.KRIVKY[n.krivka])) delete nast.stetce[id];
  if (nast.alfa.druh && nast.alfa.druh !== 'vlastni' && !(SCH.alfy && SCH.alfy.DRUHY[nast.alfa.druh])) nast.alfa.druh = null;
  nast.oblibene = (nast.oblibene || []).filter(id => SCH.STETCE[id]);
  if (!Array.isArray(nast.barva) || nast.barva.length !== 3) nast.barva = VYCHOZI.barva.slice();
  if (!Array.isArray(nast.nedavne)) nast.nedavne = [];
  if (!Array.isArray(nast.oblibene)) nast.oblibene = VYCHOZI.oblibene.slice();
  if (!SCH.STETCE[nast.stetec] && nast.stetec !== 'teleso' && nast.stetec !== 'dil') nast.stetec = 'kreslit';
  if (!SCH.MATCAPY[nast.matcap]) nast.matcap = 'hlina';
  // na úzké obrazovce panel zpočátku skrytý – jen pro toto zobrazení, do nastavení se to neukládá
  let casUlozeni = 0;
  function uloz() { clearTimeout(casUlozeni); casUlozeni = setTimeout(() => { try { localStorage.setItem(KLIC, JSON.stringify(nast)); } catch (e) { /* plné úložiště */ } }, 300); }
  const nastStetce = id => {
    const v = SCH.STETCE[id].vychozi;
    return nast.stetce[id] = Object.assign({ sila: v.sila, krivka: v.krivka }, nast.stetce[id]);
  };

  /* ---------- stav ---------- */
  const app = SCH.app = { sit: null, bvh: null, hist: new SCH.Historie(300), zob: null, tah: null, nast, pripraveno: false,
    telesa: [], aktivni: 0 };     // telesa: [{id, nazev, sit, bvh, kvalita0, zrcStred, zrcOsy, viditelne}] – app.sit/bvh = aktivní
  let zob;
  try { zob = app.zob = new SCH.Zobrazeni($('platno')); } catch (e) {
    const m = document.createElement('div'); m.className = 'bez-webgl';
    m.textContent = 'Sochařská dílna potřebuje WebGL (3D grafiku), a ten tenhle prohlížeč nebo počítač teď nenabízí. Zkuste jiný prohlížeč, zapněte hardwarovou akceleraci, nebo aktualizujte ovladač grafiky.';
    $('vyhled').appendChild(m);
    throw e;
  }
  // rámec zrcadlení: aktivni sdílí objekt s nastavením (přepínače X/Y/Z), střed patří k soše
  const zrc = app.zrc = new SCH.Zrcadlo({ aktivni: nast.sym, radialne: nast.radialne || 0 });
  const osaZrc = () => nast.sym.x ? 0 : nast.sym.y ? 1 : nast.sym.z ? 2 : 0;

  /* ---------- tělesa ---------- */
  let dalsiId = 1;
  const aktivniT = () => app.telesa[app.aktivni];
  function ulozRamec() { const t = aktivniT(); if (t) { t.zrcStred = zrc.stred.slice(); t.zrcOsy = zrc.osy.map(a => a.slice()); t.kvalita0 = app.kvalita0; } }
  function noveTeleso(sit, nazev, ramec) {
    return { id: dalsiId++, nazev: nazev || `Těleso ${dalsiId - 1}`, sit, bvh: new SCH.Bvh(sit), kvalita0: 0, viditelne: true,
      zrcStred: ramec ? ramec.stred.slice() : [0, 0, 0], zrcOsy: ramec ? ramec.osy.map(a => a.slice()) : [[1, 0, 0], [0, 1, 0], [0, 0, 1]] };
  }
  /** Aktivuje těleso i (bez záznamu do historie). */
  function prepniTeleso(i, tise) {
    if (!app.telesa[i]) return;
    const jine = i !== app.aktivni;
    if (app.telesa[app.aktivni]) ulozRamec();       // rámec aktuálního tělesa (i po „rovinu do středu“) se uloží
    app.aktivni = i;
    const t = aktivniT(); t.viditelne = true;
    app.sit = t.sit; app.bvh = t.bvh; app.kvalita0 = t.kvalita0 || t.bvh.kvalita();
    if (jine) { zrc.stred = t.zrcStred.slice(); zrc.osy = t.zrcOsy.map(a => a.slice()); }
    app.hist.kontext = t.id;
    zob.navazSit(t.sit); zob.nastavMatcap(nast.matcap);
    zob.nastavOstatni(app.telesa.filter((x, j) => j !== i && x.viditelne));
    obnovRovinu(); obnovStav(); obnovMapu();
    if (app.priZmeneTeles) app.priZmeneTeles();
    if (!tise && app.telesa.length > 1) hlaska(`Aktivní těleso: ${t.nazev}`, 1200);
  }
  /** Nahradí celou scénu (nová socha, otevřený projekt). */
  function nastavTelesa(seznam, aktivni = 0, vycentrovat = true) {
    for (const t of seznam) if (!t.sit.vt) t.sit.sousednosti();   // snímky historie jsou bez sousedností
    app.telesa = seznam; app.aktivni = -1;
    prepniTeleso(Math.min(aktivni, seznam.length - 1), true);
    if (vycentrovat) zob.vycentruj();
    zob.obnovMrizku();
  }
  /** Snímek scény pro historii (kopie sítí). */
  function snimekSceny() {
    ulozRamec();
    const telesa = app.telesa.map(t => ({ id: t.id, nazev: t.nazev, sit: t.sit.kopie(true), zrcStred: t.zrcStred.slice(), zrcOsy: t.zrcOsy.map(a => a.slice()), viditelne: t.viditelne }));
    return { telesa, aktivni: app.aktivni, bajtu: telesa.reduce((x, t) => x + t.sit.nV * 28 + t.sit.nT * 12, 0) };
  }
  app.hist.vymenScenu = stav => {
    const ted = snimekSceny();
    nastavTelesa(stav.telesa.map(t => Object.assign(t, { bvh: new SCH.Bvh(t.sit) })), stav.aktivni, false);
    return ted;
  };
  /** Doplněk kroku historie: rámec zrcadla aktivního tělesa, s projekt=true i odkaz na Moje sochy. */
  function stavDoplnku(sProjektem) {
    const d = { stred: zrc.stred.slice(), osy: zrc.osy.map(a => a.slice()) };
    if (sProjektem) d.projekt = app.projekt || null;
    return d;
  }
  app.hist.vymenDoplnek = stav => {
    const ted = stavDoplnku('projekt' in stav);
    zrc.stred = stav.stred.slice(); zrc.osy = stav.osy.map(a => a.slice()); ulozRamec(); obnovRovinu();
    if ('projekt' in stav && app.nastavProjekt) app.nastavProjekt(stav.projekt);
    return ted;
  };
  /** Změna scény s krokem historie: f() upraví app.telesa; vrátí, co vrátí f. */
  function zmenaSceny(popis, f) {
    pripravSit();
    const pred = snimekSceny(), r = f();
    app.hist.zaznamenejScenu(popis, pred);
    return r;
  }
  zob.obalSceny = () => {
    const o = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (const t of app.telesa) if (t.viditelne || t === aktivniT()) { const b = t.sit.obal(); for (let j = 0; j < 3; j++) { o.min[j] = Math.min(o.min[j], b.min[j]); o.max[j] = Math.max(o.max[j], b.max[j]); } }
    return isFinite(o.min[0]) ? o : app.sit.obal();
  };
  Object.assign(app, { prepniTeleso, nastavTelesa, noveTeleso, snimekSceny, zmenaSceny, aktivniT });

  /** Nová síť aktivního tělesa (operace, Zpět přes snímek). */
  function novaSit(sit, popis, vycentrovat = true) {
    if (!app.telesa.length) { app.telesa = [noveTeleso(sit, 'Socha')]; app.aktivni = 0; }
    const t = aktivniT();
    t.sit = sit; t.bvh = new SCH.Bvh(sit); t.kvalita0 = t.bvh.kvalita();
    if (vycentrovat) { zrc.stred = [0, 0, 0]; zrc.osy = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; }
    prepniTeleso(app.aktivni, true);
    if (vycentrovat) zob.vycentruj();
    if (popis) hlaska(popis);
  }

  /* ---------- hlášky a stav ---------- */
  let casHlasky = 0, hlaskaPrubehu = false;
  function hlaska(text, ms = 1800) {
    const h = $('hlaska'); h.textContent = text; h.hidden = false;
    hlaskaPrubehu = ms >= 60000;        // „Počítám…“ apod. – skryje se po dokončení (skryjPrubeh)
    clearTimeout(casHlasky); casHlasky = setTimeout(() => { h.hidden = true; hlaskaPrubehu = false; }, ms);
  }
  function skryjPrubeh() { if (hlaskaPrubehu) { clearTimeout(casHlasky); $('hlaska').hidden = true; hlaskaPrubehu = false; } }
  app.skryjPrubeh = skryjPrubeh;
  const cislo = n => n.toLocaleString('cs-CZ');
  function obnovStav() {
    const s = app.sit; if (!s) return;
    const o = s.obal(), r = j => (o.max[j] - o.min[j]).toFixed(1).replace('.', ',');
    $('sTroj').textContent = `${cislo(s.zivych())} trojúhelníků`;
    $('sRozmer').textContent = `šířka ${r(0)} × výška ${r(1)} × hloubka ${r(2)} mm`;
    const osy = ['x', 'y', 'z'].filter(k => nast.sym[k]).map(k => k.toUpperCase());
    if (zrc.radialne > 1) osy.push(`radiálně ${zrc.radialne}×`);
    $('sSym').textContent = osy.length ? `zrcadlení ${osy.join(' + ')}` : 'bez zrcadlení';
    $('btnZpet').disabled = !app.hist.lzeZpet(); $('btnZnovu').disabled = !app.hist.lzeZnovu();
  }
  app.hist.priZmene = () => { obnovStav(); if (app.hist.kroky.length) { $('uvod').hidden = true; app.neulozeno = true; } };
  setInterval(() => { $('sFps').textContent = zob.fps > 1 ? `${zob.fps} snímků/s` : ''; }, 500);

  /* ---------- štětce (levá lišta) ---------- */
  function vykresliStetce() {
    const nav = $('stetce'); nav.innerHTML = '';
    for (const [id, st] of Object.entries(SCH.STETCE)) {
      if (id === 'uchopit' || id === 'maska') nav.appendChild(document.createElement('hr'));
      const b = document.createElement('button');
      b.dataset.stetec = id; b.title = `${st.nazev} (${st.klavesa}) – ${st.popis}`;
      b.setAttribute('aria-pressed', id === nast.stetec);
      b.innerHTML = `<span class="ikona" aria-hidden="true">${st.ikona}</span><span class="jm">${st.nazev}</span><span class="kl">${st.klavesa}</span>`;
      b.onclick = () => vyberStetec(id);
      nav.appendChild(b);
    }
    nav.appendChild(document.createElement('hr'));
    const b = document.createElement('button');
    b.dataset.stetec = 'teleso'; b.title = 'Přesunout těleso (Q) – tah posouvá, Shift otáčí, Ctrl mění velikost';
    b.setAttribute('aria-pressed', nast.stetec === 'teleso');
    b.innerHTML = '<span class="ikona" aria-hidden="true">✥</span><span class="jm">Přesunout</span><span class="kl">Q</span>';
    b.onclick = () => vyberStetec('teleso');
    nav.appendChild(b);
    const d = document.createElement('button');
    d.dataset.stetec = 'dil'; d.title = 'Vložit díl (J) – oko, ucho, nos, zub, roh… klikem na sochu, se zrcadlením i protějšek';
    d.setAttribute('aria-pressed', nast.stetec === 'dil');
    d.innerHTML = '<span class="ikona" aria-hidden="true">🧩</span><span class="jm">Vložit díl</span><span class="kl">J</span>';
    d.onclick = () => vyberStetec('dil');
    nav.appendChild(d);
  }
  function vyberStetec(id) {
    if (!SCH.STETCE[id] && id !== 'teleso' && id !== 'dil') return;
    nast.stetec = id; uloz();
    document.querySelectorAll('#stetce button').forEach(b => b.setAttribute('aria-pressed', b.dataset.stetec === id));
    obnovPanel();
  }

  /* ---------- panel ---------- */
  function panelStetce(ano) { $('detAlfa').hidden = !ano || (SCH.STETCE[nast.stetec] && SCH.STETCE[nast.stetec].typ === 'uchop'); for (const id of ['iPolomer', 'iSila', 'iKrivka', 'btnSmer']) { const el = $(id).closest('.radek'); if (el) el.hidden = !ano; } }
  function obnovPanel() {
    panelStetce(nast.stetec !== 'teleso' && nast.stetec !== 'dil');
    $('pDil').hidden = nast.stetec !== 'dil';
    if (nast.stetec === 'dil') {
      $('pBarva').hidden = true; $('pDyn').hidden = true; $('detAlfa').hidden = true;
      $('pStetec').textContent = '🧩 Vložit díl';
      $('pPopis').textContent = 'Klikněte na sochu – díl se přisadí po povrchu (velikost, natočení a zapuštění níže). Natočení „nahoru“ jde podle obrazovky.';
      if (app.obnovDily) app.obnovDily();
      return;
    }
    if (nast.stetec === 'teleso') {
      $('pBarva').hidden = true; $('pDyn').hidden = true; $('detAlfa').hidden = true;
      $('pStetec').textContent = '✥ Přesunout těleso';
      $('pPopis').textContent = 'Táhněte těleso: posun v rovině obrazovky, Shift = otáčení, Ctrl = zvětšení/zmenšení. Rámec zrcadlení se pohne s ním.';
      return;
    }
    const st = SCH.STETCE[nast.stetec], n = nastStetce(nast.stetec);
    $('pStetec').textContent = `${st.ikona} ${st.nazev}`;
    $('pPopis').textContent = st.popis;
    $('iPolomer').value = nast.polomerPx; $('oPolomer').textContent = `${nast.polomerPx} px`;
    $('iSila').value = n.sila; $('oSila').textContent = Math.round(n.sila * 100) + ' %';
    $('iKrivka').value = n.krivka; kresliKrivku(n.krivka);
    $('iRoztec').value = nast.roztec; $('oRoztec').textContent = Math.round(nast.roztec * 100) + ' %';
    $('iTlak').checked = nast.tlak; $('iTlakVel').checked = nast.tlakVelikost;
    $('iRezimTahu').value = nast.rezimTahu; $('iLina').value = nast.lina; $('oLina').textContent = nast.lina ? Math.round(nast.lina * 100) + ' %' : 'vyp.';
    obnovAlfu();
    $('btnSmer').setAttribute('aria-pressed', nast.obratit);
    obnovDyn(); obnovBarvy();
  }

  /* ---------- barva ---------- */
  const PALETA = ['#ffffff', '#e8d4b8', '#d9a066', '#c44a3a', '#8a2b22', '#e6b422', '#5c8a3a', '#2f6d4f',
                  '#3a6fb0', '#1f3b66', '#7a4fa0', '#e58fb0', '#8c8c8c', '#4a4a4a', '#1a1a1a', '#6b4a2f'];
  const naHex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
  const zHex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  function obnovBarvy() {
    $('pBarva').hidden = nast.stetec !== 'barva';
    const h = naHex(nast.barva);
    $('iBarva').value = h;
    $('paleta').innerHTML = PALETA.map(p => `<button style="background:${p}" data-barva="${p}" aria-pressed="${p === h}" title="${p}" aria-label="Barva ${p}"></button>`).join('');
    $('nedavne').innerHTML = nast.nedavne.map(p => `<button style="background:${p}" data-barva="${p}" aria-pressed="${p === h}" title="Naposledy: ${p}" aria-label="Naposledy ${p}"></button>`).join('');
    $('btnKapatko').setAttribute('aria-pressed', !!app.kapatko);
  }
  function nastavBarvu(c) { nast.barva = c.slice(); uloz(); obnovBarvy(); }
  function zapamatujBarvu() {
    const h = naHex(nast.barva); nast.nedavne = [h, ...nast.nedavne.filter(x => x !== h)].slice(0, 8); uloz(); obnovBarvy();
  }
  $('iBarva').oninput = e => nastavBarvu(zHex(e.target.value));
  for (const id of ['paleta', 'nedavne']) $(id).addEventListener('click', e => { const b = e.target.closest('[data-barva]'); if (b) nastavBarvu(zHex(b.dataset.barva)); });
  function prepniKapatko(ano = !app.kapatko) {
    app.kapatko = ano; $('platno').classList.toggle('kapatko', ano); obnovBarvy();
    if (ano) hlaska('Kapátko: klikněte na sochu – převezmete její barvu', 2000);
  }
  $('btnKapatko').onclick = () => prepniKapatko();
  function operaceBarvy(popis, f) {
    pripravSit();
    const s = app.sit, vse = new Int32Array(s.nV); for (let i = 0; i < s.nV; i++) vse[i] = i;
    app.hist.zacni(s, popis); app.hist.zaznamenej(s, 'barva', vse, s.nV);
    f(s); app.hist.konec(); zob.obnovVrcholy(null, { barva: true }); hlaska(popis);
  }
  app.nastavBarvu = nastavBarvu;

  /* ---------- materiál a pozadí ---------- */
  function obnovMaterial() {
    zob.nastavMaterial(nast.mat);
    nastavPrep('mnPbr', nast.mat.rezim === 'pbr'); $('pbrVolby').hidden = nast.mat.rezim !== 'pbr';
    $('iDrsnost').value = nast.mat.drsnost; $('iKov').value = nast.mat.kov;
    const v = $('vyhled'); v.className = 'vyhled' + (nast.pozadi !== 'motiv' ? ' pozadi-' + nast.pozadi : '');
    document.querySelectorAll('#volbyPozadi [data-prikaz]').forEach(b => b.setAttribute('aria-pressed', b.dataset.prikaz === 'pozadi-' + nast.pozadi));
  }
  $('iDrsnost').oninput = e => { nast.mat.drsnost = +e.target.value; uloz(); zob.nastavMaterial({ drsnost: nast.mat.drsnost }); };
  $('iKov').oninput = e => { nast.mat.kov = +e.target.value; uloz(); zob.nastavMaterial({ kov: nast.mat.kov }); };
  function obnovDyn() {
    const d = nast.dyn;
    $('pDyn').hidden = !d.zap; $('pDynRel').hidden = d.rezim !== 'rel'; $('pDynMm').hidden = d.rezim !== 'mm';
    $('iDetail').value = d.detail; $('oDetail').textContent = `${Math.round(d.detail * 100)} % štětce`;
    $('iDetailMm').value = d.mm;
    $('btnDyn').setAttribute('aria-pressed', d.zap); nastavPrep('mnDyn', d.zap);
    nastavPrep('mnDynRel', d.rezim === 'rel'); nastavPrep('mnDynMm', d.rezim === 'mm');
  }
  $('iDetail').oninput = e => { nast.dyn.detail = +e.target.value; $('oDetail').textContent = `${Math.round(nast.dyn.detail * 100)} % štětce`; uloz(); };
  $('iDetailMm').onchange = e => { const v = parseFloat(String(e.target.value).replace(',', '.')); if (v > 0.02) { nast.dyn.mm = v; uloz(); } obnovDyn(); };
  function nastavDyn(zm) {
    Object.assign(nast.dyn, zm); uloz(); obnovDyn();
    if ('zap' in zm) hlaska(nast.dyn.zap ? 'Dynamická topologie zapnuta – síť se pod štětcem zjemňuje' : 'Dynamická topologie vypnuta', 1600);
  }

  /** Úklid po dynamické topologii (mrtvé trojúhelníky pryč, nové BVH) – před operacemi a v klidu. */
  let casUklidu = 0;
  function pripravSit() {
    clearTimeout(casUklidu);
    if (app.tah) return;
    if (SCH.topologie.uklid(app.sit, app.bvh)) { app.kvalita0 = app.bvh.kvalita(); zob.obnovTopologii(); obnovStav(); }
  }
  function naplanujUklid() { clearTimeout(casUklidu); casUklidu = setTimeout(pripravSit, 1500); }
  app.pripravSit = pripravSit;
  function kresliKrivku(id) {
    const c = $('cKrivka'), g = c.getContext('2d'), f = SCH.KRIVKY[id].f, w = c.width, h = c.height;
    const cs = getComputedStyle(document.documentElement);
    g.clearRect(0, 0, w, h);
    g.beginPath();
    for (let x = 0; x <= w; x++) {
      const t = Math.abs(x / w * 2 - 1), y = h - 4 - f(t) * (h - 8);
      if (x) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.lineTo(w, h); g.lineTo(0, h); g.closePath();
    g.fillStyle = (cs.getPropertyValue('--accent-soft') || '#88a').trim(); g.fill();
    g.strokeStyle = (cs.getPropertyValue('--accent') || '#36c').trim(); g.lineWidth = 2; g.stroke();
  }
  // barvy náhledu křivky jsou z CSS proměnných → po přepnutí světlého/tmavého motivu překreslit
  new MutationObserver(() => { if (SCH.STETCE[nast.stetec]) kresliKrivku(nastStetce(nast.stetec).krivka); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
  for (const [id, k] of Object.entries(SCH.KRIVKY)) { const o = document.createElement('option'); o.value = id; o.textContent = k.nazev; $('iKrivka').appendChild(o); }
  $('iPolomer').oninput = e => { nast.polomerPx = +e.target.value; $('oPolomer').textContent = `${nast.polomerPx} px`; uloz(); kurzorZnovu(); };
  $('iSila').oninput = e => { nastStetce(nast.stetec).sila = +e.target.value; $('oSila').textContent = Math.round(e.target.value * 100) + ' %'; uloz(); };
  $('iKrivka').onchange = e => { nastStetce(nast.stetec).krivka = e.target.value; kresliKrivku(e.target.value); uloz(); };
  $('iRoztec').oninput = e => { nast.roztec = +e.target.value; $('oRoztec').textContent = Math.round(nast.roztec * 100) + ' %'; uloz(); };
  $('iTlak').onchange = e => { nast.tlak = e.target.checked; uloz(); };
  $('iTlakVel').onchange = e => { nast.tlakVelikost = e.target.checked; uloz(); };
  $('iRezimTahu').onchange = e => { nast.rezimTahu = e.target.value; uloz(); };
  $('iLina').oninput = e => { nast.lina = +e.target.value; uloz(); obnovPanel(); };

  /* ---------- alfa razítka ---------- */
  const alfyCache = {};
  let vlastniAlfa = null;
  const alfa = id => id === 'vlastni' ? vlastniAlfa : (alfyCache[id] || (alfyCache[id] = SCH.alfy.vyrob(id, 256)));
  function nahledAlfy(a, c) {
    const g = c.getContext('2d'), im = g.createImageData(c.width, c.height);
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const v = Math.round(SCH.alfy.vzorek(Object.assign({}, a, { rezim: 'vzor' }), (x + 0.5) / c.width, (y + 0.5) / c.height) * 255), o = (y * c.width + x) * 4;
      im.data[o] = im.data[o + 1] = im.data[o + 2] = v; im.data[o + 3] = 255;
    }
    g.putImageData(im, 0, 0);
  }
  function vykresliAlfy() {
    const box = $('alfy'); box.innerHTML = '';
    const tl = (id, nazev, obsah) => { const b = document.createElement('button'); b.dataset.alfa = id; b.title = nazev; b.append(obsah, nazev); box.appendChild(b); return b; };
    const nic = document.createElement('span'); nic.className = 'zadna'; nic.textContent = '○'; tl('', 'Žádné', nic);
    for (const [id, d] of Object.entries(SCH.alfy.DRUHY)) { const c = document.createElement('canvas'); c.width = c.height = 40; nahledAlfy(alfa(id), c); tl(id, d.nazev, c); }
    if (vlastniAlfa) { const c = document.createElement('canvas'); c.width = c.height = 40; nahledAlfy(vlastniAlfa, c); tl('vlastni', 'Vlastní', c); }
    const z = document.createElement('span'); z.className = 'zadna'; z.textContent = '📂'; tl('soubor', 'Obrázek…', z);
    obnovAlfu();
  }
  function obnovAlfu() {
    const a = nast.alfa;
    document.querySelectorAll('#alfy [data-alfa]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.alfa || null) === (a.druh || null) || (!a.druh && !b.dataset.alfa)));
    $('iAlfaRezim').value = a.rezim; $('rMeritko').hidden = a.rezim !== 'vzor';
    $('iMeritko').value = a.meritko; $('oMeritko').textContent = `${String(+a.meritko.toFixed(2)).replace('.', ',')}× štětce`;
    $('iAlfaSila').value = a.sila; $('oAlfaSila').textContent = Math.round(a.sila * 100) + ' %';
    $('oAlfa').textContent = a.druh ? '· ' + (a.druh === 'vlastni' ? 'vlastní' : SCH.alfy.DRUHY[a.druh].nazev) : '';
  }
  $('alfy').addEventListener('click', e => {
    const b = e.target.closest('[data-alfa]'); if (!b) return;
    if (b.dataset.alfa === 'soubor') { $('alfaSoubor').value = ''; return $('alfaSoubor').click(); }
    const id = b.dataset.alfa || null;
    nast.alfa.druh = id; if (id && id !== 'vlastni') nast.alfa.rezim = SCH.alfy.DRUHY[id].rezim;
    uloz(); obnovAlfu();
  });
  $('alfaSoubor').onchange = () => {
    const f = $('alfaSoubor').files[0]; if (!f) return;
    const img = new Image(), url = URL.createObjectURL(f);
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
      const k = Math.min(256 / img.width, 256 / img.height); g.drawImage(img, (256 - img.width * k) / 2, (256 - img.height * k) / 2, img.width * k, img.height * k);
      vlastniAlfa = SCH.alfy.zObrazku(g.getImageData(0, 0, 256, 256), 256);
      URL.revokeObjectURL(url);
      nast.alfa.druh = 'vlastni'; nast.alfa.rezim = 'razitko'; uloz(); vykresliAlfy();
      hlaska('Vlastní razítko: světlá místa navrší, tmavá nechají', 2200);
    };
    img.onerror = () => Dialog.chyba('Obrázek nejde načíst.');
    img.src = url;
  };
  $('iAlfaRezim').onchange = e => { nast.alfa.rezim = e.target.value; uloz(); obnovAlfu(); };
  $('iMeritko').oninput = e => { nast.alfa.meritko = +e.target.value; uloz(); obnovAlfu(); };
  $('iAlfaSila').oninput = e => { nast.alfa.sila = +e.target.value; uloz(); obnovAlfu(); };
  if (nast.alfa.druh === 'vlastni') nast.alfa.druh = null;     // vlastní obrázek se neukládá
  /** Alfa pro tah (nebo null). */
  function alfaTahu(polomer) {
    const a = nast.alfa; if (!a.druh) return null;
    const z = alfa(a.druh); if (!z) return null;
    return Object.assign({}, z, { rezim: a.rezim, meritko: a.meritko * polomer, sila: a.sila });
  }
  $('btnSmer').onclick = () => { nast.obratit = !nast.obratit; uloz(); obnovPanel(); };
  function nastavPanel(ano, ulozit = true) {
    if (ulozit) { nast.panel = ano; uloz(); }
    $('panel').classList.toggle('skryty', !ano); $('btnPanel').setAttribute('aria-pressed', ano);
    zob.priVelikosti();
  }

  /* ---------- symetrie ---------- */
  function nastavSym(osa, ano) {
    nast.sym[osa] = ano; uloz();
    $('btnSym' + osa.toUpperCase()).setAttribute('aria-pressed', ano);
    nastavPrep('mnSym' + osa.toUpperCase(), ano);
    obnovRovinu(); obnovStav(); obnovMapu(); kurzorZnovu();
    hlaska(`Zrcadlení podle osy ${osa.toUpperCase()} ${ano ? 'zapnuto' : 'vypnuto'}`, 1200);
  }
  function obnovRovinu() {
    zob.nastavRovinu(nast.rovina && (nast.sym.x || nast.sym.y || nast.sym.z), osaZrc(), zrc.stred, zrc.osy);
  }
  const RADIALNE = [0, 3, 4, 5, 6, 8, 12];
  function vykresliRadialne() {
    $('volbyRadialne').innerHTML = RADIALNE.map(n => `<button class="tl" data-prikaz="radialne-${n}" aria-pressed="${n === (zrc.radialne || 0)}">${n ? n + '×' : 'vyp.'}</button>`).join('');
  }
  function nastavRadialne(n) {
    zrc.radialne = nast.radialne = n; uloz(); vykresliRadialne(); obnovStav(); kurzorZnovu();
    hlaska(n ? `Radiálně ${n}× kolem svislé osy` : 'Radiální zrcadlení vypnuto', 1400);
  }

  /* ---------- operace zrcadlení ---------- */
  function vymenSit(nova, popis, doplnek) {
    app.hist.zacni(app.sit, popis); app.hist.zaznamenejSit(app.sit);
    if (doplnek) app.hist.zaznamenejDoplnek(doplnek);
    app.hist.konec();
    novaSit(nova, null, false);
    hlaska(popis);
  }
  function symetrizuj(osa, zdroj) {
    pripravSit();
    const s = app.sit, k0 = s.kontrola();
    const nova = SCH.zrcadlo.symetrizuj(s, zrc, osa, zdroj);
    const k = nova.kontrola();
    if (!nova.nT || (k0.uzavrena && !k.uzavrena)) return Dialog.chyba('Symetrizovat se nepovedlo – rovina sochu neprotíná, nebo je síť v rovině poškozená.');
    vymenSit(nova, 'Symetrizovat');
  }
  function srovnat(sila) {
    pripravSit();
    const s = app.sit, vse = new Int32Array(s.nV); for (let i = 0; i < s.nV; i++) vse[i] = i;
    app.hist.zacni(s, 'Srovnat nesouměrnost'); app.hist.zaznamenej(s, 'poz', vse, s.nV);
    const d = SCH.zrcadlo.srovnejSoumernost(s, app.bvh, zrc, osaZrc(), sila, true);
    app.hist.konec();
    s.normaly(); app.bvh.postav(); app.kvalita0 = app.bvh.kvalita();
    zob.obnovVrcholy(null); obnovStav(); obnovMapu();
    hlaska(d.length ? 'Nesouměrnost srovnána' + (s.maska.subarray(0, s.nV).some(m => m > 0) ? ' (zamaskovaná místa zůstala)' : '') : 'Není co srovnat');
  }
  function zrcadliMasku() {
    pripravSit();
    const s = app.sit, vse = new Int32Array(s.nV); for (let i = 0; i < s.nV; i++) vse[i] = i;
    app.hist.zacni(s, 'Zrcadlit masku'); app.hist.zaznamenej(s, 'maska', vse, s.nV);
    SCH.zrcadlo.zrcadliAtribut(s, app.bvh, zrc, osaZrc(), 'maska', 1);
    app.hist.konec(); zob.obnovVrcholy(null, { maska: true }); hlaska('Maska zrcadlena');
  }
  function prevrat() {
    pripravSit();
    const s = app.sit;
    app.hist.zacni(s, 'Převrátit'); app.hist.zaznamenejSit(s); app.hist.konec();
    SCH.zrcadlo.prevrat(s, zrc, osaZrc());
    app.bvh.postav(); zob.obnovTopologii(); obnovStav(); obnovMapu(); hlaska('Socha převrácena zrcadlově');
  }

  /* ---------- mapa nesouměrnosti ---------- */
  let casMapy = 0;
  /**
   * Mapa nesouměrnosti. dotcene (Set vrcholů posledního tahu) → přepočet jen v okolí tahu a jeho zrcadlového
   * protějšku (velké sítě: 1 s → desítky ms); stupnice zůstane. Bez dotcene celý přepočet.
   */
  let mapaStav = null;      // {sit, verze, nV, d, meze, B}
  app.mapaStav = () => mapaStav;
  function obarviMapu(d, meze, B, i) {
    const NEU = [233, 233, 230], KL = [208, 51, 43], ZAP = [47, 95, 208];
    const t = Math.max(-1, Math.min(1, (d[i] || 0) / meze)), c = t >= 0 ? KL : ZAP, u = Math.abs(t);
    for (let k = 0; k < 3; k++) B[i * 3 + k] = Math.round(NEU[k] + (c[k] - NEU[k]) * u);
  }
  function obnovMapu(dotcene) {
    clearTimeout(casMapy);
    if (app.tah) return;            // během tahu (dyntopo přidává vrcholy) ne – přepočítá se v konecTahu
    if (app.mapaVlastni) {          // jiná barevná mapa (převisy) – počítá ji ui_telesa.js
      $('legenda').hidden = true;
      casMapy = setTimeout(() => { if (app.mapaVlastni) zob.nastavMapu(app.mapaVlastni(app.sit)); }, 30);
      return;
    }
    $('legenda').hidden = !nast.mapa;
    if (!nast.mapa) { mapaStav = null; if (zob.mapa) zob.nastavMapu(null); return; }
    casMapy = setTimeout(() => {
      const s = app.sit, M = mapaStav;
      if (dotcene && dotcene.size && M && M.sit === s && M.nV === s.nV && M.verze === s.verze && dotcene.size < s.nV * 0.3) {
        // okolí tahu: koule kolem obalu dotčených vrcholů + její zrcadlový obraz
        const P = s.poz, mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
        for (const i of dotcene) for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
        const c = [0, 1, 2].map(k => (mn[k] + mx[k]) / 2), r = Math.hypot(mx[0] - mn[0], mx[1] - mn[1], mx[2] - mn[2]) / 2 + M.meze * 2 + 1;
        const osa = osaZrc(), vr = new Set();
        for (const cc of [c, zrc.zrcadli(c, osa)]) { const n = app.bvh.koule(cc, r); for (let j = 0; j < n; j++) vr.add(app.bvh.vysl[j]); }
        const d1 = SCH.zrcadlo.nesoumernostVrcholu(s, app.bvh, zrc, osa, vr);
        for (const [i, v] of d1) { M.d[i] = v; obarviMapu(M.d, M.meze, M.B, i); }
        zob.nastavMapu(M.B);
        let max = 0; for (const v of M.d) if (Number.isFinite(v) && Math.abs(v) > max) max = Math.abs(v);
        app.maxNesoumernost = max;
        return;
      }
      const d = SCH.zrcadlo.nesoumernost(s, app.bvh, zrc, osaZrc());
      const abs = Array.from(d, Math.abs).filter(Number.isFinite).sort((a, b) => a - b);
      const meze = Math.max(0.1, abs[Math.floor(abs.length * 0.99)] || 0);
      const B = new Uint8Array(s.nV * 3);
      for (let i = 0; i < s.nV; i++) obarviMapu(d, meze, B, i);
      zob.nastavMapu(B);
      mapaStav = { sit: s, verze: s.verze, nV: s.nV, d, meze, B };
      const mm = meze.toFixed(meze < 1 ? 2 : 1).replace('.', ',');
      $('legMin').textContent = `−${mm} mm`; $('legMax').textContent = `+${mm} mm`;
      app.maxNesoumernost = abs[abs.length - 1] || 0;
    }, 30);
  }

  /* ---------- nabídky ---------- */
  function zavriNabidky() {
    document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; });
    document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  }
  document.querySelectorAll('[data-nabidka]').forEach(b => {
    b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', b.dataset.nabidka);
    b.addEventListener('click', e => {
      e.stopPropagation();
      const n = $(b.dataset.nabidka), bylo = !n.hidden;
      zavriNabidky(); if (bylo) return;
      n.hidden = false; b.setAttribute('aria-expanded', 'true');
      const r = b.getBoundingClientRect();
      n.style.top = (r.bottom + 4) + 'px';
      n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
      // z klávesnice (Enter/mezerník: detail 0) fokus na první položku – šipky pak chodí po nabídce
      if (e.detail === 0) { const p = n.querySelector('button:not([disabled]), select'); if (p) p.focus(); }
    });
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-prikaz]');
    if (b && !b.disabled) { e.stopPropagation(); zavriNabidky(); return prikaz(b.dataset.prikaz); }
    if (!e.target.closest('.nabidka')) zavriNabidky();
  });
  addEventListener('resize', zavriNabidky);

  function vykresliMatcapy() {
    const box = $('seznamMatcapu'); box.innerHTML = '';
    for (const [id, m] of Object.entries(SCH.MATCAPY)) {
      const b = document.createElement('button');
      b.dataset.matcap = id; b.setAttribute('aria-pressed', id === nast.matcap); b.title = m.nazev;
      const img = document.createElement('img'); img.alt = ''; img.src = SCH.vyrobMatcap(m, 64).toDataURL();
      b.append(img, m.nazev);
      b.onclick = e => { e.stopPropagation(); nast.matcap = id; uloz(); zob.nastavMatcap(id); box.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.matcap === id)); };
      box.appendChild(b);
    }
  }
  function nastavPrep(id, hodnota) { const b = $(id); if (b) b.setAttribute('aria-pressed', hodnota); }

  /* ---------- příkazy ---------- */
  const PRIKAZY = {
    zpet: () => vratit(false), znovu: () => vratit(true),
    symX: () => nastavSym('x', !nast.sym.x), symY: () => nastavSym('y', !nast.sym.y), symZ: () => nastavSym('z', !nast.sym.z),
    panel: () => nastavPanel($('panel').classList.contains('skryty')),
    napoveda: () => { vyplnKlavesy(); const d = $('dlgNapoveda'); d.showModal(); const h = d.querySelector('h2'); h.tabIndex = -1; h.focus(); d.scrollTop = 0; },
    novaKoule: () => nova(() => SCH.prim.koule(25, 0.5), 'Koule ⌀ 50 mm'),
    novaKrychle: () => nova(() => SCH.prim.krychle(44, 6, 0.55), 'Zaoblená krychle 44 mm'),
    novyValec: () => nova(() => SCH.prim.valec(18, 60, 5, 0.55), 'Válec ⌀ 36 × 60 mm'),
    novyTorus: () => nova(() => SCH.prim.torus(24, 10, 0.55), 'Torus ⌀ 68 mm'),
    novaDeska: () => nova(() => SCH.prim.deska(80, 60, 10, 0.55), 'Deska 80 × 60 × 10 mm'),
    stredSochy: () => { const o = app.sit.obal(); zrc.stred = [0, 1, 2].map(j => (o.min[j] + o.max[j]) / 2); ulozRamec(); obnovRovinu(); obnovMapu(); hlaska('Rovina zrcadlení ve středu tělesa'); },
    stredNula: () => { zrc.stred = [0, 0, 0]; ulozRamec(); obnovRovinu(); obnovMapu(); hlaska('Rovina zrcadlení v počátku'); },
    mapa: () => { if (!nast.mapa && app.mapaVlastni) prikaz('previsy'); nast.mapa = !nast.mapa; uloz(); nastavPrep('mnMapa', nast.mapa); obnovMapu(); if (nast.mapa) hlaska('Mapa nesouměrnosti: červená vystupuje víc než protějšek, modrá méně', 2600); },
    'srovnat-50': () => srovnat(0.5), 'srovnat-100': () => srovnat(1),
    zrcadliMasku: () => zrcadliMasku(), prevrat: () => prevrat(),
    'stetec-maska': () => vyberStetec('maska'), 'stetec-barva': () => vyberStetec('barva'),
    vyplnTeleso: () => operaceBarvy('Vyplnit těleso barvou', s => SCH.barva.vyplnBarvou(s, nast.barva, false)),
    vyplnMasku: () => SCH.maska.maNecoZamaskovane(app.sit) ? operaceBarvy('Obarvit masku', s => SCH.barva.vyplnBarvou(s, nast.barva, true)) : Dialog.info('Nejdřív štětcem Maska (M) označte místa, která se mají obarvit.'),
    smazBarvy: () => operaceBarvy('Smazat barvy', s => s.barva.fill(255, 0, s.nV * 3)),
    zrcadliBarvu: () => operaceBarvy('Zrcadlit barvu', s => SCH.zrcadlo.zrcadliAtribut(s, app.bvh, zrc, osaZrc(), 'barva', 1)),
    pbr: () => { nast.mat.rezim = nast.mat.rezim === 'pbr' ? 'matcap' : 'pbr'; uloz(); obnovMaterial(); },
    kapatko: () => prepniKapatko(),
    'stetec-teleso': () => vyberStetec('teleso'), pruvodce: () => spustPruvodce(), rychle: () => otevriRychle(),
    generator: () => { $('uvod').hidden = true; if (SCH.uiGenerator) SCH.uiGenerator.otevri(); },
    maskaInvert: () => operaceMasky('Invertovat masku', SCH.maska.invertuj),
    maskaVycistit: () => operaceMasky('Vyčistit masku', SCH.maska.vycisti),
    maskaRozmaz: () => operaceMasky('Rozmazat masku', s => SCH.maska.rozmaz(s, 2)),
    maskaZostri: () => operaceMasky('Zostřit masku', SCH.maska.zostri),
    maskaVytahni: () => vytahniMasku(),
    dyntopo: () => nastavDyn({ zap: !nast.dyn.zap }),
    dynRel: () => nastavDyn({ rezim: 'rel', zap: true }), dynMm: () => nastavDyn({ rezim: 'mm', zap: true }),
    zjemniVse: () => zjemniVse(), remesh: () => remeshDialog(), deleni: () => deleniDialog(), zjednodus: () => zjednodusDialog(),
    uklid: () => { pripravSit(); const k = app.sit.kontrola(); hlaska(`Síť uklizena: ${cislo(app.sit.nT)} trojúhelníků, ${k.uzavrena ? 'uzavřená' : 'NEuzavřená!'}`); },
    exportStl: () => pripravSit() || stahni(new Blob([SCH.soubory.stl(app.sit)], { type: 'model/stl' }), 'socha.stl'),
    exportObj: () => pripravSit() || stahni(new Blob([SCH.soubory.obj(app.sit)], { type: 'text/plain' }), 'socha.obj'),
    snimek: () => { zob._aktualizujKameru(); zob.r.render(zob.scena, zob.kamera); $('platno').toBlob(b => stahni(b, 'socha.png')); },
    velikost: () => zmenVelikost(),
    drat: () => { nast.drat = !nast.drat; uloz(); zob.nastavDrat(nast.drat); nastavPrep('mnDrat', nast.drat); },
    mrizka: () => { nast.mrizka = !nast.mrizka; uloz(); zob.ukazMrizku = nast.mrizka; zob.obnovMrizku(); nastavPrep('mnMrizka', nast.mrizka); },
    rovina: () => { nast.rovina = !nast.rovina; uloz(); obnovRovinu(); nastavPrep('mnRovina', nast.rovina); },
    zrcKurzor: () => { nast.zrcKurzor = !nast.zrcKurzor; uloz(); nastavPrep('mnZrcKurzor', nast.zrcKurzor); kurzorZnovu(); },
    vycentruj: () => zob.vycentruj(),
  };
  for (const p of ['zepredu', 'zboku', 'shora', 'zezadu', 'iso']) PRIKAZY['pohled-' + p] = () => zob.pohled(p);
  for (const n of RADIALNE) PRIKAZY['radialne-' + n] = () => nastavRadialne(n);
  for (const p of ['motiv', 'tmave', 'sede', 'svetle', 'modre']) PRIKAZY['pozadi-' + p] = () => { nast.pozadi = p; uloz(); obnovMaterial(); };
  for (const [o, z] of [[0, 1], [0, -1], [1, 1], [2, 1]]) PRIKAZY[`symetrizuj-${o}-${z}`] = () => symetrizuj(o, z);
  const BEZPECNE = /^(pohled-|pozadi-|vycentruj|drat|mrizka|napoveda|panel|pbr|rychle|pruvodce|zrcKurzor|rovina|exportPly|exportGlb|exportStl|export3mf|exportObj|snimek|mojeSochy)/;
  function prikaz(id) {
    const f = PRIKAZY[id]; if (!f) return;
    if (app.operace && !BEZPECNE.test(id)) return hlaska('Počkejte – ještě se počítá.', 1400);
    // během tahu / přesunu by operace uzavřela rozdělaný krok historie (Zpět by vrátilo jen část tahu)
    if ((app.tah || presun || app.nataz) && !BEZPECNE.test(id)) return;
    f();
  }
  app.prikaz = prikaz;
  app.pridejPrikazy = o => Object.assign(PRIKAZY, o);
  Object.assign(app, { zmenVelikostNa, stahni, operaceSite, nastavPrep, obnovStav, obnovMapu, obnovRovinu, pripravSit, uloz, cislo, cisloZ: t => parseFloat(String(t).replace(',', '.').replace(/\s/g, '')) });

  function operaceMasky(popis, f) {
    pripravSit();
    const s = app.sit, vse = new Int32Array(s.nV); for (let i = 0; i < s.nV; i++) vse[i] = i;
    app.hist.zacni(s, popis); app.hist.zaznamenej(s, 'maska', vse, s.nV);
    f(s); app.hist.konec();
    zob.obnovVrcholy(null, { maska: true }); hlaska(popis);
  }
  async function vytahniMasku() {
    pripravSit();
    if (!SCH.maska.maNecoZamaskovane(app.sit)) return Dialog.info('Nejdřív štětcem Maska (M) označte místo, ze kterého má vzniknout deska.');
    const t = await Dialog.zeptej('Tloušťka desky v mm (brnění, oblečení, šupina):', '1,5');
    if (t === null) return;
    const tl = parseFloat(String(t).replace(',', '.'));
    if (!(tl > 0.05 && tl < 100)) return Dialog.chyba('Zadejte tloušťku v mm (0,05 až 100).');
    const r = SCH.maska.vytahni(app.sit, tl, 0.5);
    if (!r) return Dialog.info('Zamaskované místo je příliš malé – maska musí pokrýt celé trojúhelníky (aspoň napůl).');
    SCH.maska.vycisti(r.sit);
    vymenSit(r.sit, `Deska ${String(tl).replace('.', ',')} mm vytažena z masky`);
  }

  /* ---------- těžké operace se sítí: ve workeru (s průběhem), jinak v hlavním vlákně ---------- */
  let worker = null;
  // úlohy workeru: každá má číslo, odpovědi se párují podle něj (dřív se onmessage přepisoval → výsledky se prohodily)
  let cisloUlohy = 0;
  const ulohy = new Map();
  function pripravWorker() {
    if (worker) return worker;
    try { worker = new Worker('sochar/worker.js'); } catch (e) { return worker = null; }
    worker.onmessage = e => {
      const m = e.data, u = ulohy.get(m.id); if (!u) return;
      if (m.prubeh !== undefined) { hlaska(`Počítám… ${Math.round(m.prubeh * 100)} %`, 60000); return; }
      ulohy.delete(m.id);
      if (m.chyba) return u.chyba(new Error(m.chyba));
      const n = SCH.Sit.zPoli(m.hotovo.poz, m.hotovo.tri); n.barva.set(m.hotovo.barva); n.maska.set(m.hotovo.maska);
      if (m.hotovo.info) Object.assign(n, m.hotovo.info);
      u.hotovo(n);
    };
    worker.onerror = e => {         // worker nejde načíst / spadl: rozdělané úlohy dopočítat v hlavním vlákně
      e.preventDefault(); worker.terminate(); worker = null;
      for (const [id, u] of ulohy) { ulohy.delete(id); try { u.hotovo(u.vMiste()); } catch (x) { u.chyba(x); } }
    };
    return worker;
  }
  /** Těžká operace (ve workeru, jinak v hlavním vlákně). sit = vstupní síť (výchozí aktivní). */
  function spustOperaci(op, param, sit) {
    const bezSite = op === 'generuj' || op === 'podstavec';
    const s = sit || app.sit, data = bezSite ? null : { poz: s.poz.slice(0, s.nV * 3), tri: s.tri.slice(0, s.nT * 3), barva: s.barva.slice(0, s.nV * 3), maska: s.maska.slice(0, s.nV) };
    const vMistě = () => {
      if (op === 'generuj') return SCH.generator.generuj(param.druh, param.p, param.semeno, param.hustota);
      if (op === 'podstavec') return SCH.podstavec.vyrob(param.p, param.h);
      const k = s.kopie();
      if (op === 'remesh') return SCH.remesh.remesh(k, param.h);
      if (op === 'deleni') return SCH.remesh.deleni(k, param.hladce);
      if (op === 'zjednodus') return SCH.remesh.zjednodus(k, param.cil);
      if (op === 'duta') return SCH.tisk.duta(k, param.t, param.d, param.h);
      return SCH.topologie.zjemniVse(k, param.L, 4);
    };
    return new Promise((hotovo, chyba) => {
      const w = pripravWorker();
      if (!w) { setTimeout(() => { try { hotovo(vMistě()); } catch (e) { chyba(e); } }, 30); return; }
      const id = ++cisloUlohy;
      ulohy.set(id, { hotovo, chyba, vMiste: vMistě });
      w.postMessage({ id, op, data, param }, data ? [data.poz.buffer, data.tri.buffer, data.barva.buffer, data.maska.buffer] : []);
    });
  }
  /** Zámek dlouhé operace: blokuje plátno, Zpět, přepínání těles a příkazy, které mění sochu. */
  async function sZamkem(f) {
    if (app.operace) { hlaska('Počkejte – ještě se počítá předchozí operace.', 1600); return; }
    app.operace = true; document.body.classList.add('pocita');
    try { return await f(); } finally { app.operace = false; document.body.classList.remove('pocita'); }
  }
  app.spustOperaci = spustOperaci; app.sZamkem = sZamkem;
  /** Nahradí síť aktivního tělesa krokem historie; vycentrovat = nová socha (rámec zrcadla do počátku,
      s odkazem na projekt v kroku → Zpět vrátí i rámec a odkaz na Moje sochy). */
  app.vymenSit = (n, popis, vycentrovat) => {
    const dopl = vycentrovat ? stavDoplnku(true) : null;
    if (vycentrovat) { zrc.stred = [0, 0, 0]; zrc.osy = [[1, 0, 0], [0, 1, 0], [0, 0, 1]]; }
    vymenSit(n, popis, dopl); if (vycentrovat) { zob.vycentruj(); obnovRovinu(); }
  };
  app.hlaska = hlaska;
  async function operaceSite(op, param, popis) {
    return sZamkem(async () => {
      hlaska('Počítám…', 60000);
      const t = aktivniT();           // výsledek patří tomuto tělesu, i kdyby se mezitím přepnulo
      try {
        const n = await spustOperaci(op, param, t.sit);
        const i = app.telesa.indexOf(t);
        if (i < 0) return hlaska('Těleso mezitím zmizelo – výsledek se zahodil.');
        const k = n.nT ? n.kontrola() : null;
        if (!k || !k.uzavrena) return Dialog.chyba('Výsledek není uzavřená síť – operace se nepoužila.' + (op === 'remesh' || op === 'duta' ? ' Zkuste menší voxel / tenčí krok.' : ''));
        // remesh tenkých částí (tenčích než voxel) je rozdrobí → výrazný úbytek objemu ohlásit
        if (op === 'remesh') {
          skryjPrubeh();
          const V0 = Math.abs(t.sit.objem()), V1 = Math.abs(k.objem);
          if (V0 > 0 && V1 < V0 * 0.85 && !(await Dialog.potvrd(`Po přesíťování zbylo jen ${Math.round(V1 / V0 * 100)} % objemu – tenké části (tenčí než voxel ${String(param.h).replace('.', ',')} mm) se rozpadly nebo zmizely. Použít výsledek i tak? (Lepší je menší voxel.)`, { ok: 'Použít', zrus: 'Zahodit' }))) return;
          if (app.telesa.indexOf(t) < 0) return hlaska('Těleso mezitím zmizelo – výsledek se zahodil.');
        }
        if (i !== app.aktivni) prepniTeleso(i, true);
        const dut = op === 'duta' && n.dutiny !== undefined ? (n.dutiny ? ` · dutin ${n.dutiny}, odtokových otvorů ${n.otvoru}` : ' · dutina nevznikla (socha je na tu stěnu moc tenká)') : '';
        vymenSit(n, `${popis}: ${cislo(n.nT)} trojúhelníků${dut}`);
        if (op === 'duta' && param.d > 0 && n.dutiny > n.otvoru) Dialog.info(`Do ${n.dutiny - n.otvoru} z ${n.dutiny} dutin se odtokový otvor nevešel (úzké místo) – pro tisk z pryskyřice tam otvor dovrtejte, jinak v dutině zůstane tekutá pryskyřice.`);
      } catch (e) { Dialog.chyba('Operace selhala: ' + e.message); }
      finally { skryjPrubeh(); }
    });
  }
  const cisloZ = t => parseFloat(String(t).replace(',', '.').replace(/\s/g, ''));
  async function remeshDialog() {
    pripravSit();
    const L0 = app.sit.delkaHran();
    const t = await Dialog.zeptej(`Velikost voxelu v mm (= délka hrany nové sítě; teď průměrně ${L0.toFixed(2).replace('.', ',')} mm). Menší = víc detailu:`, L0.toFixed(2).replace('.', ','));
    if (t === null) return;
    const h = cisloZ(t); if (!(h > 0.02)) return Dialog.chyba('Zadejte velikost voxelu v mm.');
    const body = SCH.remesh.velikostMrizky(app.sit, h);
    if (body > 6e7) return Dialog.chyba(`Mřížka by měla ${cislo(Math.round(body / 1e6))} milionů bodů – zvolte větší voxel.`);
    if (body > 2e7 && !(await Dialog.potvrd(`Mřížka bude mít ${cislo(Math.round(body / 1e6))} milionů bodů – výpočet potrvá déle a vezme hodně paměti. Pokračovat?`))) return;
    operaceSite('remesh', { h }, `Voxelový remesh ${String(h).replace('.', ',')} mm`);
  }
  async function deleniDialog() {
    pripravSit();
    const n = app.sit.nT * 4;
    if (n > 3e6) return Dialog.chyba(`Vyšlo by ${cislo(n)} trojúhelníků – to je na prohlížeč moc.`);
    if (n > 1.2e6 && !(await Dialog.potvrd(`Vyjde ${cislo(n)} trojúhelníků – sochání může být pomalejší. Pokračovat?`))) return;
    operaceSite('deleni', { hladce: true }, 'Zjemněno dělením');
  }
  async function zjednodusDialog() {
    pripravSit();
    const n = app.sit.nT;
    const t = await Dialog.zeptej(`Cílový počet trojúhelníků (teď ${cislo(n)}). Tvar se zachová, ubude detail na rovných místech:`, String(Math.round(n / 2)));
    if (t === null) return;
    const cil = Math.round(cisloZ(t)); if (!(cil >= 20 && cil < n)) return Dialog.chyba(`Zadejte číslo mezi 20 a ${cislo(n - 1)}.`);
    operaceSite('zjednodus', { cil }, 'Zjednodušeno');
  }

  async function zjemniVse() {
    pripravSit();
    const L0 = app.sit.delkaHran();
    const t = await Dialog.zeptej(`Délka hrany v mm (teď průměrně ${L0.toFixed(2).replace('.', ',')} mm; menší = jemnější a víc trojúhelníků):`, (L0).toFixed(2).replace('.', ','));
    if (t === null) return;
    const L = parseFloat(String(t).replace(',', '.'));
    if (!(L > 0.02)) return Dialog.chyba('Zadejte délku hrany v mm.');
    const o = app.sit.obal(), plocha = (o.max[0] - o.min[0]) * (o.max[1] - o.min[1]) * 2 + (o.max[1] - o.min[1]) * (o.max[2] - o.min[2]) * 2 + (o.max[0] - o.min[0]) * (o.max[2] - o.min[2]) * 2;
    const odhad = plocha / (L * L * 0.433) * 0.6;
    if (odhad > 1.5e6 && !(await Dialog.potvrd(`Vyjde asi ${cislo(Math.round(odhad))} trojúhelníků – to může být pomalé. Pokračovat?`))) return;
    operaceSite('zjemniVse', { L }, `Přesíťováno na hranu ${String(L).replace('.', ',')} mm`);
  }

  async function nova(vyrob, popis) {
    if (app.neulozeno && !(await Dialog.potvrd('Začít novou sochu? Rozpracovaná socha se zahodí – nejdřív ji můžete uložit do Moje sochy (Ctrl+S).', { ok: 'Nová socha', zrus: 'Zrušit' }))) return;
    hlaska('Připravuji hlínu…', 4000);
    await new Promise(r => setTimeout(r, 20));
    app.hist.vycisti();
    nastavTelesa([noveTeleso(vyrob(), 'Socha')]);
    if (app.nastavProjekt) app.nastavProjekt(null);
    app.generovano = null; app.neulozeno = false;
    if (popis) hlaska(popis);
  }

  function stahni(blob, jmeno) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = jmeno;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    hlaska(`Uloženo: ${jmeno}`);
  }

  async function zmenVelikost() {
    pripravSit();
    const s = app.sit, o = s.obal(), v = o.max[1] - o.min[1];
    const t = await Dialog.zeptej(`Výška ${app.telesa.length > 1 ? 'aktivního tělesa' : 'sochy'} v mm (šířka a hloubka se změní ve stejném poměru):`, v.toFixed(1).replace('.', ','));
    if (t === null) return;
    const nova = parseFloat(String(t).replace(',', '.'));
    if (!(nova > 0.5 && nova < 5000)) return Dialog.chyba('Zadejte výšku v mm (0,5 až 5000).');
    zmenVelikostNa(nova, false);
  }
  /** Nová výška v mm: aktivní těleso, nebo (vse) všechna viditelná tělesa kolem společné podstavy. */
  function zmenVelikostNa(nova, vse) {
    pripravSit();
    if (vse && app.telesa.length > 1) {
      const o = zob.obalSceny(), k = nova / (o.max[1] - o.min[1]), cx = (o.min[0] + o.max[0]) / 2, cz = (o.min[2] + o.max[2]) / 2, y0 = o.min[1];
      const sk = p => [cx + (p[0] - cx) * k, y0 + (p[1] - y0) * k, cz + (p[2] - cz) * k];
      const tel = app.telesa.filter(t => t.viditelne || t === aktivniT());
      zmenaSceny('Velikost (všechna tělesa)', () => {
        for (const t of tel) {
          const P = t.sit.poz; for (let i = 0; i < t.sit.nV; i++) { const q = sk([P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]); P[i * 3] = q[0]; P[i * 3 + 1] = q[1]; P[i * 3 + 2] = q[2]; }
          t.zrcStred = sk(t.zrcStred); t.bvh.postav(); t.kvalita0 = t.bvh.kvalita();
        }
      });
      nastavTelesa(app.telesa, app.aktivni, true);
      obnovStav(); obnovRovinu(); obnovMapu();
      return;
    }
    const s = app.sit, o = s.obal(), v = o.max[1] - o.min[1];
    const k = nova / v, cx = (o.min[0] + o.max[0]) / 2, cz = (o.min[2] + o.max[2]) / 2, P = s.poz;
    const vsechny = new Int32Array(s.nV); for (let i = 0; i < s.nV; i++) vsechny[i] = i;
    app.hist.zacni(s, 'Velikost'); app.hist.zaznamenej(s, 'poz', vsechny, s.nV); app.hist.zaznamenejDoplnek(stavDoplnku());
    for (let i = 0; i < s.nV; i++) { P[i * 3] = cx + (P[i * 3] - cx) * k; P[i * 3 + 1] = o.min[1] + (P[i * 3 + 1] - o.min[1]) * k; P[i * 3 + 2] = cz + (P[i * 3 + 2] - cz) * k; }
    app.hist.konec();
    zrc.stred = [cx + (zrc.stred[0] - cx) * k, o.min[1] + (zrc.stred[1] - o.min[1]) * k, cz + (zrc.stred[2] - cz) * k]; ulozRamec();
    app.bvh.postav(); app.kvalita0 = app.bvh.kvalita();
    zob.obnovVrcholy(null); zob.obnovMrizku(); zob.vycentruj(); obnovStav(); obnovRovinu();
  }

  function vratit(dopredu) {
    if (app.tah || app.operace || presun || app.nataz) return;
    const krok = app.hist.kroky[dopredu ? app.hist.pozice : app.hist.pozice - 1];
    if (krok && krok.kontext != null && krok.kontext !== (aktivniT() && aktivniT().id)) {
      const i = app.telesa.findIndex(t => t.id === krok.kontext); if (i >= 0) prepniTeleso(i, true);
    }
    const r = dopredu ? app.hist.znovu(app.sit) : app.hist.zpet(app.sit);
    if (!r) return;
    if (r.scena) { /* scéna už obnovená v hist.vymenScenu */ }
    else if (r.sit) { r.sit.sousednosti(); r.sit.normaly(); novaSit(r.sit, null, false); }
    else {
      const nor = SCH.poZmeneVrcholu(app.sit, app.bvh, r.vrcholy);
      zob.obnovVrcholy(nor, { poz: true, maska: true, barva: true });
      if (r.vrcholy.length > app.sit.nV * 0.5) { app.bvh.postav(); app.kvalita0 = app.bvh.kvalita(); }
    }
    obnovStav(); obnovMapu();
    hlaska(`${dopredu ? '↷ Znovu' : '↶ Zpět'}: ${r.popis}`, 1000);
  }

  /* ---------- ukazatel: sochání a kamera ---------- */
  const platno = $('platno');
  const ukazatele = new Map();   // pointerId → {x, y}
  let rezim = null;              // 'tah' | 'orbit' | 'pan' | 'dva'
  let posl = null, dva = null, posledniKurzor = null;

  function zasah(cx, cy) {
    const p = zob.paprsek(cx, cy), z = app.bvh.paprsek(p.o, p.d);
    if (!z) return null;
    const n = [0, 0, 0]; app.sit.normalaT(z.tri, n); const d = Math.hypot(n[0], n[1], n[2]) || 1;
    z.normala = [n[0] / d, n[1] / d, n[2] / d];
    return z;
  }

  /** Zásah do jiného viditelného tělesa → {i, z} (nejbližší). */
  function zasahJinych(cx, cy) {
    const p = zob.paprsek(cx, cy); let nej = null;
    app.telesa.forEach((t, i) => {
      if (i === app.aktivni || !t.viditelne) return;
      const z = t.bvh.paprsek(p.o, p.d); if (z && (!nej || z.t < nej.z.t)) nej = { i, z };
    });
    return nej;
  }

  function kurzor(cx, cy) {
    posledniKurzor = [cx, cy];
    const z = rezim === 'orbit' || rezim === 'pan' || rezim === 'dva' ? null : zasah(cx, cy);
    if (!z) { zob.nastavKurzory([]); return null; }
    const r = app.tah ? app.tah.n.polomer : nast.stetec === 'dil' ? nast.dil.velikost / 2 : nast.polomerPx * zob.mmNaPixel(z.bod);
    const seznam = [{ bod: z.bod, normala: z.normala, r }];
    if (nast.zrcKurzor) {
      const mapy = zrc.transformace();
      for (let i = 1; i < mapy.length && seznam.length < 8; i++) seznam.push({ bod: zrc.bod(z.bod, mapy[i]), normala: zrc.vektor(z.normala, mapy[i]), r });
    }
    zob.nastavKurzory(seznam);
    return z;
  }
  function kurzorZnovu() { if (posledniKurzor) kurzor(posledniKurzor[0], posledniKurzor[1]); }

  /** Průsečík paprsku z obrazovky s rovinou kolmou na pohled procházející bodem. */
  function bodNaRovine(cx, cy, bod) {
    const p = zob.paprsek(cx, cy), n = new THREE.Vector3(); zob.kamera.getWorldDirection(n);
    const den = p.d[0] * n.x + p.d[1] * n.y + p.d[2] * n.z; if (Math.abs(den) < 1e-9) return null;
    const t = ((bod[0] - p.o[0]) * n.x + (bod[1] - p.o[1]) * n.y + (bod[2] - p.o[2]) * n.z) / den;
    return [p.o[0] + p.d[0] * t, p.o[1] + p.d[1] * t, p.o[2] + p.d[2] * t];
  }

  function zacniTah(e, z) {
    const id = e.shiftKey ? 'vyhladit' : nast.stetec, n = nastStetce(id), st = SCH.STETCE[id];
    const smer = (e.ctrlKey || e.metaKey ? -1 : 1) * (nast.obratit ? -1 : 1);
    clearTimeout(casUklidu);
    const dyn = nast.dyn.zap ? (nast.dyn.rezim === 'mm' ? { mm: nast.dyn.mm } : { detail: nast.dyn.detail }) : null;
    if (dyn && zob.mapa) zob.nastavMapu(null);      // mapa má barvy jen pro dosavadní vrcholy
    const polomer = nast.polomerPx * zob.mmNaPixel(z.bod), typ = st.typ || 'razitko';
    // razítko natažením: tah se vytvoří až při puštění (velikost a směr z tažení)
    if (typ === 'razitko' && nast.rezimTahu === 'nataz') {
      app.nataz = { e: { shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey }, id, z, start: [e.clientX, e.clientY], polomer: 0, smer: null };
      return;
    }
    app.tah = new SCH.Tah(app.sit, app.bvh, app.hist, {
      stetec: id, polomer, sila: n.sila, krivka: n.krivka,
      smer, zrcadlo: zrc, roztec: nast.rezimTahu === 'tecky' ? 1.05 : nast.roztec, dyntopo: dyn, barva: nast.barva, alfa: alfaTahu(polomer),
    });
    const t = app.tah;
    t.typ = typ; t.start = [e.clientX, e.clientY]; t.bodStart = z.bod.slice(); t.stred = z.bod.slice();
    posl = [e.clientX, e.clientY]; lina = [e.clientX, e.clientY];
    if (t.typ === 'uchop') t.uchop(z.bod);
    else if (t.typ === 'razitko') t.bod(z.bod, tlak(e), velTlaku(e));
    odesliDavku();
  }
  const tlak = e => (e.pointerType === 'pen' && nast.tlak && e.pressure > 0) ? Math.min(1, e.pressure * 1.6) : 1;
  const velTlaku = e => (e.pointerType === 'pen' && nast.tlakVelikost && e.pressure > 0) ? Math.max(0.15, Math.min(1, e.pressure * 1.5)) : 1;
  let lina = null;      // bod „líné myši“ (štětec jde za ukazatelem na provázku)

  /** Razítko natažením: velikost = vzdálenost tažení, směr = směr tažení. */
  function pokracujNataz(e) {
    const N = app.nataz, d = Math.hypot(e.clientX - N.start[0], e.clientY - N.start[1]);
    N.polomer = Math.max(4, d) * zob.mmNaPixel(N.z.bod);
    const p = bodNaRovine(e.clientX, e.clientY, N.z.bod);
    if (p && d > 3) { const v = [p[0] - N.z.bod[0], p[1] - N.z.bod[1], p[2] - N.z.bod[2]], l = Math.hypot(...v) || 1; N.smer = v.map(x => x / l); }
    zob.nastavKurzory([{ bod: N.z.bod, normala: N.z.normala, r: N.polomer, barva: 0x88ccff }]);
  }
  function konecNataz() {
    const N = app.nataz; app.nataz = null; if (!N || N.polomer <= 0) return;
    const st = SCH.STETCE[N.id], n = nastStetce(N.id), smer = (N.e.ctrlKey || N.e.metaKey ? -1 : 1) * (nast.obratit ? -1 : 1);
    const t = new SCH.Tah(app.sit, app.bvh, app.hist, { stetec: N.id, polomer: N.polomer, sila: n.sila, krivka: n.krivka, smer, zrcadlo: zrc, barva: nast.barva, alfa: alfaTahu(N.polomer) });
    if (N.smer) t.smerTahu = N.smer;
    t.razitko(N.z.bod, 1);
    app.tah = t; t.typ = 'razitko'; odesliDavku(); konecTahu();
  }

  function pokracujTah(e) {
    const t = app.tah;
    if (t.typ === 'uchop') {
      const dx = e.clientX - t.start[0];
      if (t.n.stetec === 'uchopit') { const p = bodNaRovine(e.clientX, e.clientY, t.bodStart); if (p) { t.pohni({ posun: [p[0] - t.bodStart[0], p[1] - t.bodStart[1], p[2] - t.bodStart[2]] }); t.stred = p; } }
      else if (t.n.stetec === 'zkroutit') { const o = new THREE.Vector3(); zob.kamera.getWorldDirection(o); t.pohni({ uhel: -dx * 0.012, osa: [-o.x, -o.y, -o.z] }); }
      else t.pohni({ meritko: Math.exp(dx * 0.006) });
      odesliDavku(); kurzorTahu(); return;
    }
    if (t.typ === 'tahni') {
      const p = bodNaRovine(e.clientX, e.clientY, t.stred); if (!p) return;
      const d = [p[0] - t.stred[0], p[1] - t.stred[1], p[2] - t.stred[2]], L = Math.hypot(d[0], d[1], d[2]);
      const n = Math.max(1, Math.ceil(L / (t.n.polomer * 0.2)));
      for (let i = 0; i < n; i++) {
        const k = [d[0] / n, d[1] / n, d[2] / n];
        t.razitko(t.stred, tlak(e), k);
        t.stred = [t.stred[0] + k[0], t.stred[1] + k[1], t.stred[2] + k[2]];
      }
      odesliDavku(); kurzorTahu(); return;
    }
    const udalosti = e.getCoalescedEvents ? e.getCoalescedEvents() : [e], L = nast.lina * 90;
    for (const u0 of (udalosti.length ? udalosti : [e])) {
      let u = u0;
      if (L > 0) {        // líná myš: cíl se posune, jen když ukazatel natáhne „provázek“ délky L
        const ld = Math.hypot(u0.clientX - lina[0], u0.clientY - lina[1]);
        if (ld <= L) continue;
        lina = [u0.clientX - (u0.clientX - lina[0]) / ld * L, u0.clientY - (u0.clientY - lina[1]) / ld * L];
        u = { clientX: lina[0], clientY: lina[1], pointerType: u0.pointerType, pressure: u0.pressure };
      }
      const dx = u.clientX - posl[0], dy = u.clientY - posl[1], d = Math.hypot(dx, dy);
      const krok = Math.max(2, nast.polomerPx * nast.roztec * 0.5), n = Math.max(1, Math.ceil(d / krok));
      for (let i = 1; i <= n; i++) {
        const x = posl[0] + dx * i / n, y = posl[1] + dy * i / n, z = zasah(x, y);
        if (z) t.bod(z.bod, tlak(u), velTlaku(u));
      }
      posl = [u.clientX, u.clientY];
    }
    odesliDavku();
    kurzor(e.clientX, e.clientY);
  }
  function odesliDavku() {
    const t = app.tah; if (!t) return;
    if (t.topoNeodeslano) {
      if (t.prestavba) zob.obnovTopologii(); else zob.obnovTopologiiCast(t.davkaTri, t.davka);   // přečíslováno → vše
      t.topoNeodeslano = false; t.prestavba = false; t.davka = []; t.davkaTri = []; return;
    }
    if (!t.davka.length) return;
    zob.obnovVrcholy(t.davka, t.davkaAtr === 'maska' ? { maska: true } : t.davkaAtr === 'barva' ? { barva: true } : { poz: true }); t.davka = [];
  }
  /** Kurzor u uchopovacích štětců jde s rukou, ne po povrchu. */
  function kurzorTahu() {
    const t = app.tah, n = new THREE.Vector3(); zob.kamera.getWorldDirection(n);
    const nn = [-n.x, -n.y, -n.z], sez = [{ bod: t.stred, normala: nn, r: t.n.polomer }];
    if (nast.zrcKurzor) { const mapy = zrc.transformace(); for (let i = 1; i < mapy.length && sez.length < 8; i++) sez.push({ bod: zrc.bod(t.stred, mapy[i]), normala: zrc.vektor(nn, mapy[i]), r: t.n.polomer }); }
    zob.nastavKurzory(sez);
  }
  function konecTahu() {
    const t = app.tah; if (!t) return;
    odesliDavku(); t.konec(); app.tah = null;
    if (t.n.stetec === 'barva' && t.n.smer > 0) zapamatujBarvu();
    if (t.topoZmena) { zob.obnovTopologii(); naplanujUklid(); }
    else if (app.bvh.kvalita() > app.kvalita0 * 1.6) { app.bvh.postav(); app.kvalita0 = app.bvh.kvalita(); }
    obnovStav(); obnovMapu(t.topoZmena || t.n.stetec === 'maska' || t.n.stetec === 'barva' ? undefined : t.zmenene);
  }

  /* ---------- nástroj ✥ Přesunout těleso: tah = posun v rovině pohledu, Shift = otáčení, Ctrl = velikost ---------- */
  let presun = null;
  function zacniPresun(e, z) {
    pripravSit();
    const s = app.sit, o = s.obal();
    presun = { start: [e.clientX, e.clientY], bod: z.bod.slice(), poz: s.poz.slice(0, s.nV * 3), nor: s.nor.slice(0, s.nV * 3),
      stred: [0, 1, 2].map(j => (o.min[j] + o.max[j]) / 2), zrcStred: zrc.stred.slice(), zrcOsy: zrc.osy.map(a => a.slice()), zmena: false };
    zob.nastavKurzory([]);
  }
  function pokracujPresun(e) {
    const P = presun; if (!P) return;
    const s = app.sit, dx = e.clientX - P.start[0], dy = e.clientY - P.start[1];
    let M = [1, 0, 0, 0, 1, 0, 0, 0, 1], posun = [0, 0, 0];
    if (e.shiftKey) {
      const k = zob.kamera, prava = new THREE.Vector3().setFromMatrixColumn(k.matrixWorld, 0);
      const Ry = SCH.zrcadlo.rotaceMatice([0, 1, 0], dx * 0.01), Rx = SCH.zrcadlo.rotaceMatice([prava.x, prava.y, prava.z], dy * 0.01);
      M = [0, 1, 2].flatMap(r => [0, 1, 2].map(c => Rx[r * 3] * Ry[c] + Rx[r * 3 + 1] * Ry[3 + c] + Rx[r * 3 + 2] * Ry[6 + c]));
    } else if (e.ctrlKey || e.metaKey) { const f = Math.exp(dx * 0.005); M = [f, 0, 0, 0, f, 0, 0, 0, f]; }
    else { const p = bodNaRovine(e.clientX, e.clientY, P.bod); if (p) posun = [p[0] - P.bod[0], p[1] - P.bod[1], p[2] - P.bod[2]]; }
    if (!P.zmena) {       // krok historie až při prvním pohybu: polohy vrcholů aktivního tělesa + rámec zrcadla
      const vse = new Int32Array(s.nV); for (let i = 0; i < s.nV; i++) vse[i] = i;
      app.hist.zacni(s, 'Přesunout těleso'); app.hist.zaznamenej(s, 'poz', vse, s.nV); app.hist.zaznamenejDoplnek(stavDoplnku());
    }
    const c = P.stred, X = (v, i) => [v[i] - c[0], v[i + 1] - c[1], v[i + 2] - c[2]];
    for (let i = 0; i < s.nV; i++) {
      const q = X(P.poz, i * 3);
      for (let r = 0; r < 3; r++) s.poz[i * 3 + r] = c[r] + M[r * 3] * q[0] + M[r * 3 + 1] * q[1] + M[r * 3 + 2] * q[2] + posun[r];
      const n = [P.nor[i * 3], P.nor[i * 3 + 1], P.nor[i * 3 + 2]];
      for (let r = 0; r < 3; r++) s.nor[i * 3 + r] = M[r * 3] * n[0] + M[r * 3 + 1] * n[1] + M[r * 3 + 2] * n[2];
    }
    if (e.ctrlKey || e.metaKey) s.normaly();
    // rámec zrcadlení jde s tělesem
    const q = X(P.zrcStred, 0);
    zrc.stred = [0, 1, 2].map(r => c[r] + M[r * 3] * q[0] + M[r * 3 + 1] * q[1] + M[r * 3 + 2] * q[2] + posun[r]);
    zrc.osy = P.zrcOsy.map(a => [0, 1, 2].map(r => M[r * 3] * a[0] + M[r * 3 + 1] * a[1] + M[r * 3 + 2] * a[2]));
    if (!e.shiftKey) zrc.osy = P.zrcOsy.map(a => a.slice());
    P.zmena = true;
    zob.obnovVrcholy(null); obnovRovinu();
  }
  function konecPresunu() {
    const P = presun; presun = null; if (!P || !P.zmena) return;
    app.bvh.postav(); app.kvalita0 = app.bvh.kvalita(); ulozRamec();
    app.hist.konec();
    zob.obnovMrizku(); obnovStav(); obnovMapu();
  }

  platno.addEventListener('contextmenu', e => e.preventDefault());
  /** Začátek práce levým tlačítkem / prstem / perem na bodě (x, y). */
  function zacniPrimarni(e) {
    let z = zasah(e.clientX, e.clientY);
    const jine = zasahJinych(e.clientX, e.clientY);
    if (app.kapatko && jine && (!z || jine.z.t < z.t)) {       // kapátko: barva z jiného tělesa bez jeho aktivace
      nastavBarvu(SCH.barva.barvaVBode(app.telesa[jine.i].sit, jine.z.tri, jine.z.bod)); prepniKapatko(false); rezim = 'hotovo'; return;
    }
    if (jine && (!z || jine.z.t < z.t)) { prepniTeleso(jine.i); z = zasah(e.clientX, e.clientY); }
    if (z && app.kapatko) { nastavBarvu(SCH.barva.barvaVBode(app.sit, z.tri, z.bod)); prepniKapatko(false); hlaska(`Barva ${naHex(nast.barva)} převzata`, 1200); rezim = 'hotovo'; return; }
    if (z && nast.stetec === 'dil') { rezim = 'hotovo'; if (app.vlozDil) app.vlozDil(z); return; }
    if (z && nast.stetec === 'teleso') { rezim = 'teleso'; zacniPresun(e, z); }
    else if (z) { rezim = 'tah'; zacniTah(e, z); }
    else rezim = e.shiftKey ? 'pan' : 'orbit';
    if (rezim === 'orbit' || rezim === 'pan') { platno.classList.add('otaceni'); zob.nastavKurzory([]); }
  }
  /** Pero: gumovací konec (tlačítko 5 / buttons & 32) = obrácený směr. */
  const sGumou = e => (e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32))) ? Object.assign({}, { clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType, pressure: e.pressure, shiftKey: e.shiftKey, altKey: e.altKey, metaKey: e.metaKey, ctrlKey: true }) : e;

  // gesta: více prstů → kamera; ťuknutí dvěma = Zpět, třemi = Znovu
  let gesto = null, cekaDotyk = null, casPera = -1e9;
  // pero: dlaň (dotyk) během psaní perem nebo krátce po něm se ignoruje – jinak by ukončila tah a otáčela kamerou
  const dlan = e => e.pointerType === 'touch' && ([...ukazatele.values()].some(u => u.pero) || performance.now() - casPera < 500);
  platno.addEventListener('pointerdown', e => {
    if (e.pointerType === 'pen') casPera = performance.now();
    if (dlan(e)) return;
    platno.focus({ preventScroll: true });
    zavriNabidky(); zavriRychle();
    platno.setPointerCapture(e.pointerId);
    ukazatele.set(e.pointerId, { x: e.clientX, y: e.clientY, pero: e.pointerType === 'pen' });
    if (ukazatele.size >= 2) {           // další prst: zrušit čekající dotyk / ukončit tah, kamera prsty
      if (cekaDotyk) cekaDotyk = null;
      else if (rezim === 'tah') { if (app.nataz) app.nataz = null; else konecTahu(); }
      else if (rezim === 'teleso') konecPresunu();
      rezim = 'dva'; dva = null; zob.nastavKurzory([]);
      if (!gesto || gesto.konec) gesto = { cas: performance.now(), max: 0, pohyb: 0 };
      gesto.max = Math.max(gesto.max, ukazatele.size);
      return;
    }
    gesto = null;
    posl = [e.clientX, e.clientY];
    if (e.button === 1 || (e.button === 2 && e.shiftKey)) rezim = 'pan';
    else if (e.button === 2 || (e.button === 0 && e.altKey)) rezim = 'orbit';
    else if (e.pointerType === 'touch') { cekaDotyk = { e: { clientX: e.clientX, clientY: e.clientY, pointerType: 'touch', pressure: e.pressure, shiftKey: false, ctrlKey: false, altKey: false }, cas: performance.now() }; rezim = 'ceka'; }
    else if (e.button === 0 || e.button === 5) zacniPrimarni(sGumou(e));
    if (rezim === 'orbit' || rezim === 'pan') { platno.classList.add('otaceni'); zob.nastavKurzory([]); }
  });
  platno.addEventListener('pointermove', e => {
    if (e.pointerType === 'pen') casPera = performance.now();
    if (!ukazatele.has(e.pointerId) && e.pointerType === 'touch') return;      // ignorovaná dlaň
    if (ukazatele.has(e.pointerId)) ukazatele.set(e.pointerId, { x: e.clientX, y: e.clientY, pero: e.pointerType === 'pen' });
    if (rezim === 'ceka' && cekaDotyk) {         // prst: tah začne až po malém pohybu (druhý prst ho stihne zrušit)
      const c = cekaDotyk.e;
      if (Math.hypot(e.clientX - c.clientX, e.clientY - c.clientY) < 7 && performance.now() - cekaDotyk.cas < 120) return;
      cekaDotyk = null; zacniPrimarni(c);
      if (rezim !== 'tah' && rezim !== 'teleso') return;
    }
    if (rezim === 'tah' && app.nataz) return pokracujNataz(e);
    if (rezim === 'tah' && app.tah) return pokracujTah(sGumou(e));
    if (rezim === 'teleso') return pokracujPresun(e);
    if (rezim === 'orbit') { zob.orbit(e.clientX - posl[0], e.clientY - posl[1]); posl = [e.clientX, e.clientY]; return; }
    if (rezim === 'pan') { zob.pan(e.clientX - posl[0], e.clientY - posl[1]); posl = [e.clientX, e.clientY]; return; }
    if (rezim === 'dva' && ukazatele.size >= 2) {
      const b = [...ukazatele.values()], stred = [b.reduce((x, q) => x + q.x, 0) / b.length, b.reduce((x, q) => x + q.y, 0) / b.length];
      const vz = Math.hypot(b[0].x - b[1].x, b[0].y - b[1].y);
      if (dva && dva.n === b.length) {
        const dx = stred[0] - dva.stred[0], dy = stred[1] - dva.stred[1];
        if (gesto) gesto.pohyb += Math.hypot(dx, dy) + Math.abs(vz - dva.vz);
        if (b.length >= 3) zob.pan(dx, dy);                 // tři prsty: posun
        else {
          zob.orbit(dx, dy);                                 // dva prsty: otáčení + přiblížení
          if (vz > 10 && dva.vz > 10) zob.zoom(dva.vz / vz, null);
        }
      }
      dva = { stred, vz, n: b.length };
      return;
    }
    if (!rezim && e.pointerType !== 'touch') kurzor(e.clientX, e.clientY);
  });
  function pust(e) {
    ukazatele.delete(e.pointerId);
    if (rezim === 'ceka' && cekaDotyk) { const c = cekaDotyk.e; cekaDotyk = null; zacniPrimarni(c); }   // ťuknutí prstem = jedno razítko
    if (rezim === 'tah') { if (app.nataz) konecNataz(); else konecTahu(); }
    if (rezim === 'teleso') konecPresunu();
    if (ukazatele.size === 0) {
      if (rezim === 'dva' && gesto && !gesto.konec && gesto.pohyb < 14 && performance.now() - gesto.cas < 350) {
        gesto.konec = true; vratit(gesto.max >= 3);
      }
      rezim = null; platno.classList.remove('otaceni');
    } else if (rezim === 'dva' && ukazatele.size === 1) { dva = null; }
  }
  platno.addEventListener('pointerup', e => { if (ukazatele.has(e.pointerId)) pust(e); });
  // zrušený ukazatel (systémové gesto, dlaň): čekající dotyk se zahodí bez razítka, rozdělaný tah se jen ukončí
  function zrus(e) {
    if (!ukazatele.has(e.pointerId)) return;
    if (rezim === 'ceka') { cekaDotyk = null; rezim = null; }
    pust(e);
  }
  platno.addEventListener('pointercancel', zrus);
  platno.addEventListener('lostpointercapture', zrus);
  let nadPlatnem = false;
  platno.addEventListener('pointerenter', () => { nadPlatnem = true; });
  platno.addEventListener('pointerleave', () => { nadPlatnem = false; if (!rezim) { zob.nastavKurzory([]); posledniKurzor = null; } });
  platno.addEventListener('wheel', e => {
    e.preventDefault();
    const z = zasah(e.clientX, e.clientY);
    zob.zoom(Math.pow(1.0015, e.deltaY * (e.deltaMode === 1 ? 30 : 1)), z ? z.bod : null);
    setTimeout(kurzorZnovu, 0);
  }, { passive: false });

  /* ---------- rychlé menu štětců (mezerník): oblíbené, všechny štětce s hvězdičkou, poloměr a síla ---------- */
  function vykresliRychle() {
    const r = $('rychle'), vse = Object.entries(SCH.STETCE), n = nastStetce(nast.stetec in SCH.STETCE ? nast.stetec : 'kreslit');
    r.innerHTML = `<div class="titulek">Oblíbené</div><div class="obl">${nast.oblibene.filter(id => SCH.STETCE[id]).map(id => `<button data-ry="${id}" aria-pressed="${id === nast.stetec}"><span class="ik">${SCH.STETCE[id].ikona}</span>${SCH.STETCE[id].nazev}</button>`).join('') || '<span class="pozn">Přidejte hvězdičkou ☆</span>'}</div>
      <div class="titulek">Všechny štětce</div><div class="vse">${vse.map(([id, st]) => `<div><button class="st" data-ry="${id}" aria-pressed="${id === nast.stetec}">${st.ikona} ${st.nazev}</button><button class="hv" data-hv="${id}" aria-pressed="${nast.oblibene.includes(id)}" title="Oblíbený" aria-label="Oblíbený ${st.nazev}">${nast.oblibene.includes(id) ? '★' : '☆'}</button></div>`).join('')}</div>
      <label>Poloměr <input type="range" data-ryp="polomer" min="5" max="300" step="1" value="${nast.polomerPx}"></label>
      <label>Síla <input type="range" data-ryp="sila" min="0.02" max="1" step="0.01" value="${n.sila}"></label>`;
  }
  function otevriRychle(x, y) {
    const r = $('rychle'), v = $('vyhled').getBoundingClientRect();
    vykresliRychle(); r.hidden = false;
    const w = r.offsetWidth, h = r.offsetHeight;
    r.style.left = Math.max(8, Math.min((x ?? v.left + v.width / 2) - v.left - w / 2, v.width - w - 8)) + 'px';
    r.style.top = Math.max(8, Math.min((y ?? v.top + v.height / 2) - v.top - h / 2, v.height - h - 8)) + 'px';
  }
  function zavriRychle() { $('rychle').hidden = true; }
  $('rychle').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    e.stopPropagation();
    if (b.dataset.ry) { vyberStetec(b.dataset.ry); zavriRychle(); }
    else if (b.dataset.hv) { const id = b.dataset.hv; nast.oblibene = nast.oblibene.includes(id) ? nast.oblibene.filter(x => x !== id) : [...nast.oblibene, id]; uloz(); vykresliRychle(); }
  });
  $('rychle').addEventListener('input', e => {
    const p = e.target.dataset.ryp; if (!p) return;
    if (p === 'polomer') nast.polomerPx = +e.target.value; else nastStetce(nast.stetec in SCH.STETCE ? nast.stetec : 'kreslit').sila = +e.target.value;
    uloz(); obnovPanel(); kurzorZnovu();
  });
  app.otevriRychle = otevriRychle;

  /* ---------- průvodce (první návštěva; pod WebDriverem ne) ---------- */
  const KROKY = [
    ['#vyhled', 'Táhněte myší, perem nebo prstem po soše – hlína se nabírá. Mimo sochu se kamera otáčí, kolečkem přiblížíte.'],
    ['#stetce', 'Štětce: Kreslit, Hlína, Vyhladit (nebo Shift), Uchopit… Ctrl obrátí směr. Mezerník otevře rychlé menu s oblíbenými.'],
    ['#btnSymX', 'Zrcadlení X je zapnuté – co vytvarujete vlevo, objeví se i vpravo. Ideální na obličeje.'],
    ['[data-prikaz="generator"]', 'Generátor připraví hlavu, bustu, tvora nebo kámen jako rozdělanou hlínu – stačí dosochat.'],
    ['[data-nabidka="nabSoubor"]', 'Uložení do Moje sochy (Ctrl+S), export STL / 3MF pro tisk a předání do Modeláře najdete v nabídce Soubor. Nápověda je pod F1.'],
  ];
  let krokPr = -1;
  function ukazKrok() {
    document.querySelectorAll('.zvyrazneno').forEach(x => x.classList.remove('zvyrazneno'));
    if (krokPr < 0 || krokPr >= KROKY.length) { $('pruvodce').hidden = true; krokPr = -1; try { localStorage.setItem('webapp_sochar_pruvodce', '1'); } catch (e) { /* */ } return; }
    const [sel, text] = KROKY[krokPr], el = document.querySelector(sel), p = $('pruvodce');
    $('pruvodceText').textContent = text; $('pruvodceKrok').textContent = `${krokPr + 1} / ${KROKY.length}`;
    $('pruvodceDalsi').textContent = krokPr === KROKY.length - 1 ? 'Hotovo' : 'Další';
    p.hidden = false;
    const r = el ? el.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0, bottom: innerHeight / 2, right: innerWidth / 2 };
    if (el && sel !== '#vyhled') { el.classList.add('zvyrazneno'); try { el.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) { /* */ } }
    $('hlaska').hidden = true;
    const w = p.offsetWidth, h = p.offsetHeight;
    let x = sel === '#vyhled' ? r.left + r.width / 2 - w / 2 : sel === '#stetce' ? r.right + 10 : r.left, y = sel === '#vyhled' ? r.top + r.height * 0.15 : sel === '#stetce' ? r.top + 40 : r.bottom + 10;
    p.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px'; p.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
  }
  function spustPruvodce() { $('dlgNapoveda').close(); $('uvod').hidden = true; krokPr = 0; ukazKrok(); }
  $('pruvodceDalsi').onclick = () => { krokPr++; ukazKrok(); if (krokPr < 0 && !app.hist.kroky.length) $('uvod').hidden = false; };
  $('pruvodcePreskocit').onclick = () => { krokPr = KROKY.length; ukazKrok(); if (!app.hist.kroky.length) $('uvod').hidden = false; };

  /* ---------- přístupnost: popisky tlačítek jen s ikonou, ohlašování hlášek ---------- */
  function popisky(koren = document) {
    for (const b of koren.querySelectorAll('button[title]:not([aria-label])')) if (!b.textContent.replace(/[^\p{L}\p{N}]/gu, '').trim()) b.setAttribute('aria-label', b.title);
  }
  $('hlaska').setAttribute('role', 'status'); $('hlaska').setAttribute('aria-live', 'polite');
  popisky(); new MutationObserver(m => m.forEach(x => x.addedNodes.forEach(n => n.nodeType === 1 && popisky(n.parentNode || n)))).observe(document.body, { childList: true, subtree: true });

  /* ---------- klávesy ---------- */
  const KLAVESY = [
    ['Ctrl+Z / Ctrl+Y', 'Zpět / Znovu'], ['[ ]', 'menší / větší štětec'], ['Shift+[ ]', 'slabší / silnější štětec'],
    ['X', 'zrcadlení podle osy X'], ['N', 'mapa nesouměrnosti'], ['W', 'drátěný model'],
    ['Ctrl+I', 'invertovat masku'], ['Alt+M', 'vyčistit masku'], ['Ctrl+D', 'dynamická topologie'],
    ['Mezerník', 'rychlé menu štětců (oblíbené ☆, poloměr, síla)'], ['Q', 'přesouvat těleso (Shift otáčí, Ctrl mění velikost)'], ['J', 'vložit díl (oko, ucho, nos, roh…)'], ['E', 'kapátko – převzít barvu ze sochy'], ['Ctrl+O / Ctrl+S', 'otevřít soubor / uložit do Moje sochy'],
    ['1 2 3 4 5', 'pohled zepředu, zboku, shora, zezadu, šikmo'], ['Home', 'celá socha'], ['F1', 'nápověda'],
  ];
  function vyplnKlavesy() {
    const tb = $('tabKlaves'); if (tb.childElementCount) return;
    const r = [...Object.values(SCH.STETCE).map(s => [s.klavesa, `štětec ${s.nazev}`]), ...KLAVESY];
    tb.innerHTML = r.map(([k, t]) => `<tr><td><kbd>${k}</kbd></td><td>${t}</td></tr>`).join('');
  }
  addEventListener('keyup', e => { if (e.code === 'Space' && !$('rychle').hidden && !$('rychle').contains(document.activeElement)) zavriRychle(); });
  addEventListener('keydown', e => {
    // textová pole a dialogy si klávesy nechají; posuvník, zaškrtávátko a výběr barvy zkratky neblokují
    if (e.target.closest && e.target.closest('input:not([type=range]):not([type=checkbox]):not([type=color]):not([type=radio]), select, textarea, dialog[open]')) return;
    if (e.key === 'Escape') { zavriRychle(); const n = document.querySelector('.nabidka:not([hidden])'); zavriNabidky(); if (n) { const b = document.querySelector(`[data-nabidka="${n.id}"]`); if (b) b.focus(); } return; }
    const ae = document.activeElement;
    const naPlose = !ae || ae === document.body || ae === $('platno') ||
      (nadPlatnem && !(ae.closest && ae.closest('.nabidka, #rychle, #panel')));      // ukazatel nad sochou, fokus zůstal na tlačítku lišty
    if (e.code === 'Space' && !naPlose) return;
    if (e.code === 'Space' && !e.repeat && !e.ctrlKey && !e.altKey) {
      e.preventDefault();                       // jinak by mezerník „zmáčkl“ naposledy použité tlačítko (Zpět, generátor…)
      if (ae && ae !== document.body && ae !== $('platno') && ae.blur) ae.blur();
      return posledniKurzor ? otevriRychle(posledniKurzor[0], posledniKurzor[1]) : otevriRychle();
    }
    // šipky v otevřené nabídce: pohyb mezi položkami
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && ae && ae.closest && ae.closest('.nabidka')) {
      const pol = [...ae.closest('.nabidka').querySelectorAll('button:not([disabled]), select')].filter(x => x.offsetParent);
      const i = pol.indexOf(ae); if (pol.length) { e.preventDefault(); pol[(i + (e.key === 'ArrowDown' ? 1 : -1) + pol.length) % pol.length].focus(); }
      return;
    }
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && e.code === 'KeyZ') { e.preventDefault(); return vratit(e.shiftKey); }
    if (ctrl && e.code === 'KeyY') { e.preventDefault(); return vratit(true); }
    if (e.key === 'F1') { e.preventDefault(); return prikaz('napoveda'); }
    if (ctrl && e.code === 'KeyI') { e.preventDefault(); return prikaz('maskaInvert'); }
    if (ctrl && e.code === 'KeyD') { e.preventDefault(); return prikaz('dyntopo'); }
    if (ctrl && e.code === 'KeyO') { e.preventDefault(); return prikaz('otevrit'); }
    if (ctrl && e.code === 'KeyS') { e.preventDefault(); return prikaz('ulozitMoje'); }
    if (e.altKey && !ctrl && e.code === 'KeyM') { e.preventDefault(); return prikaz('maskaVycistit'); }
    if (ctrl || e.altKey) return;
    if (e.code === 'BracketLeft' || e.code === 'BracketRight') {
      const k = e.code === 'BracketRight' ? 1.12 : 1 / 1.12;
      if (e.shiftKey && !SCH.STETCE[nast.stetec]) return;
      if (e.shiftKey) { const n = nastStetce(nast.stetec); n.sila = Math.max(0.02, Math.min(1, +(n.sila * k).toFixed(3))); hlaska(`Síla ${Math.round(n.sila * 100)} %`, 700); }
      else { nast.polomerPx = Math.max(5, Math.min(300, Math.round(nast.polomerPx * k))); hlaska(`Poloměr ${nast.polomerPx} px`, 700); }
      uloz(); obnovPanel(); kurzorZnovu(); return;
    }
    if (e.shiftKey) return;
    for (const [id, st] of Object.entries(SCH.STETCE)) if (e.code === 'Key' + st.klavesa) return vyberStetec(id);
    if (e.code === 'KeyQ') return vyberStetec('teleso');
    if (e.code === 'KeyJ') return vyberStetec('dil');
    if (e.code === 'KeyE') return prepniKapatko();
    const m = { KeyX: 'symX', KeyN: 'mapa', KeyW: 'drat', Digit1: 'pohled-zepredu', Digit2: 'pohled-zboku', Digit3: 'pohled-shora', Digit4: 'pohled-zezadu', Digit5: 'pohled-iso', Home: 'vycentruj', Numpad1: 'pohled-zepredu', Numpad3: 'pohled-zboku', Numpad7: 'pohled-shora' }[e.code];
    if (m) { e.preventDefault(); prikaz(m); }
  });

  /* ---------- start ---------- */
  vykresliStetce(); vykresliMatcapy(); vykresliAlfy(); obnovPanel();
  nastavPanel(innerWidth < 700 ? false : nast.panel, false);
  ['x', 'y', 'z'].forEach(o => $('btnSym' + o.toUpperCase()).setAttribute('aria-pressed', nast.sym[o]));
  ['X', 'Y', 'Z'].forEach(o => nastavPrep('mnSym' + o, nast.sym[o.toLowerCase()]));
  nastavPrep('mnMapa', nast.mapa); vykresliRadialne();
  nastavPrep('mnDrat', nast.drat); nastavPrep('mnMrizka', nast.mrizka); nastavPrep('mnRovina', nast.rovina); nastavPrep('mnZrcKurzor', nast.zrcKurzor);
  zob.ukazMrizku = nast.mrizka; zob.nastavDrat(nast.drat); obnovMaterial();
  zob.pohled('zepredu'); zob.pitch = 0.12;
  nastavTelesa([noveTeleso(SCH.prim.koule(25, 0.5), 'Socha')]);
  zob.nastavDrat(nast.drat);
  $('sNapoveda').textContent = 'Táhněte po soše · mimo sochu otáčení · kolečko přiblížení · F1 nápověda';
  $('uvod').hidden = false;
  $('uvodZavrit').onclick = () => { $('uvod').hidden = true; };
  let prvni = false; try { prvni = !localStorage.getItem('webapp_sochar_pruvodce'); } catch (e) { /* */ }
  if (prvni && !navigator.webdriver) setTimeout(() => { if (!app.hist.kroky.length && !document.querySelector('dialog[open]')) spustPruvodce(); }, 700);
  new ResizeObserver(() => zob.priVelikosti()).observe($('vyhled'));
  app.pripraveno = true;
})();
