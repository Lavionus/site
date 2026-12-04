/* Vykrajovátka – ovládání stránky nad společným zapojením gen3d/aplikace.js:
   tady jen to, co je pro vykrajovátka zvláštní (galerie, text a obrázek z plátna, posuvníky, půdorys, výsledky).
   Stav = plochý projekt CC.VYCHOZI (+ vlastni), stejný jako dřív ve „vykrajovatko_nastaveni“ a v uložených tvarech. */
/* global CC, CC_SKLAD, CC_NAHLED, KRAB, G3D, Dialog, TrubkyGui, Tvary, THREE, PANTO_SAB, I18N */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const css = (n, z) => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || z;
  const fmt = G3D.fmt;
  let vys = null, sbirka = null, obrazekPlatno = null, zpravyVlastni = [], na2d = false;
  // režim Skládané tvary: výsledek sady, manifold (načte se až při prvním přepnutí), pohled náhledu (díly / sestava)
  let vysS = null, klicS = '', wasm = null, chybaW = '', nacitamW = false, pohledS = 'dily', tiskS = null;
  const sklad = () => app.p.rezim === 'sklad';
  const stavZobr = { tisk: true };
  const nahled = CC_NAHLED.vytvorNahled($('platno'));

  // dřívější uložené nastavení (klíč bez předpony webapp_) převezme projekt gen3d
  try {
    if (!localStorage.getItem('webapp_vykrajovatko_projekt')) {
      const s = localStorage.getItem('vykrajovatko_nastaveni');
      if (s) localStorage.setItem('webapp_vykrajovatko_projekt', s);
    }
  } catch (e) { /* bez úložiště */ }
  // Tvary.pripoj volá aplikace – obal si podrží sbírku kvůli jménu souboru (aktivní uložený tvar)
  const puvPripoj = typeof Tvary !== 'undefined' && Tvary.pripoj;
  if (puvPripoj) Tvary.pripoj = c => (sbirka = puvPripoj.call(Tvary, c));

  const app = G3D.aplikace({
    typ: 'vykrajovatko', nazev: 'Vykrajovátko', klic: 'webapp_vykrajovatko', soubor: 'vykrajovatko',
    normalizuj: CC.normalizuj, vychozi: () => G3D.kopie(CC.VYCHOZI), popis: CC.popis,
    viditelnost: () => viditelnost(),
    poNaplneni: q => vyplnVlastni(q),
    prepocitej: () => naplanuj(),
    png: () => (na2d ? $('obrys-plocha').toDataURL('image/png') : nahled.png()),
    soubor: q => (q.rezim === 'sklad' ? 'vykrajovatka_' + q.sklad.druh : 'vykrajovatko'),
    pohled: j => pohled(j),
    exportStl: () => exportuj('stl'),
    doModelare: () => (lzeExport() ? { data: soubor3mf(), pripona: '.3mf' } : null),
    nahodny: q => {
      if (q.rezim === 'sklad') {
        const P = CC_SKLAD.PREDVOLBY, v = P[Math.floor(Math.random() * P.length)];
        return predvolbaSkladu(G3D.kopie(q), v);
      }
      const t = CC.KATALOG.filter(x => x.id !== 'text' && x.id !== 'image' && x.id !== q.shapeType);
      const n = Object.assign(G3D.kopie(q), { shapeType: t[Math.floor(Math.random() * t.length)].id });
      if (n.lockAspect) n.length = CC.delkaPodlePomeru(n);
      return n;
    },
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', g: 'tMrizka' },
    zmenaTematu: () => { naplanuj(); nakresliNahledy(); },
  });
  if (puvPripoj) Tvary.pripoj = puvPripoj;

  /* ---------- galerie a nabídka tvarů (z jednoho katalogu) ---------- */
  function postavNabidku() {
    const sel = $('shapeType'), gal = $('galerie');
    let skupina = null, optg = null;
    for (const t of CC.KATALOG) {
      if (t.skupina !== skupina) {
        skupina = t.skupina;
        optg = document.createElement('optgroup'); optg.label = skupina; sel.appendChild(optg);
        const h = document.createElement('div'); h.className = 'galerie-skupina'; h.textContent = skupina; gal.appendChild(h);
      }
      const o = document.createElement('option'); o.value = t.id; o.textContent = t.nazev; optg.appendChild(o);
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.tvar = t.id; b.title = t.nazev;
      b.setAttribute('role', 'option'); b.setAttribute('aria-selected', 'false');
      const c = document.createElement('canvas'); c.width = 80; c.height = 80;
      const popis = document.createElement('span'); popis.textContent = t.nazev.replace(/^\S+\s/, '');
      b.append(c, popis);
      b.addEventListener('click', () => zmenTvar(t.id));
      gal.appendChild(b);
    }
    $('galerieInfo').textContent = CC.KATALOG.length + ' tvarů';
  }
  function nakresliNahled(platno, body, znak) {
    const ctx = platno.getContext('2d');
    ctx.clearRect(0, 0, platno.width, platno.height);
    if (!body) {
      ctx.fillStyle = css('--text-muted', '#b0b0b0'); ctx.font = '40px ' + css('--font', 'sans-serif');
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(znak || '?', platno.width / 2, platno.height / 2 + 2);
      return;
    }
    const r = CC.rozsah(body);
    const mer = Math.min((platno.width - 12) / (r.sirka || 1), (platno.height - 12) / (r.vyska || 1));
    const cx = (r.x0 + r.x1) / 2, cy = (r.y0 + r.y1) / 2;
    ctx.beginPath();
    body.forEach((p, i) => { const x = platno.width / 2 + (p.x - cx) * mer, y = platno.height / 2 - (p.y - cy) * mer; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
    ctx.closePath();
    ctx.fillStyle = css('--accent-soft', 'rgba(106,166,253,.15)'); ctx.fill();
    ctx.strokeStyle = css('--accent', '#6aa6fd'); ctx.lineWidth = 3; ctx.stroke();
  }
  const nahledyObrysu = new Map();
  // náhledy galerie se kreslí až po prvním modelu a hrubší mřížkou, ať padesát obrysů nezdrží start
  function nakresliNahledy() {
    const v = Object.assign({}, CC.VYCHOZI, { resolution: 90, nahled: true });
    for (const b of $('galerie').querySelectorAll('button')) {
      const id = b.dataset.tvar, platno = b.querySelector('canvas');
      if (id === 'text' || id === 'image') { nakresliNahled(platno, null, id === 'text' ? '🔤' : '🖼'); continue; }
      if (!nahledyObrysu.has(id)) {
        let obrys = null;
        try { const z = CC.PREDLOHY[id](v); if (z && z.length > 2) obrys = CC.prevzorkuj(CC.sjednotSmer(CC.normalizujObrys(z)), 120); } catch (e) { obrys = null; }
        nahledyObrysu.set(id, obrys);
      }
      nakresliNahled(platno, nahledyObrysu.get(id), '?');
    }
  }

  /* ---------- vlastní předlohy: text a obrázek (plátno prohlížeče) ---------- */
  // Text se vykreslí na plátno, obtáhne se (aby se písmena slepila) a z vybarvených pixelů se obkrouží obrys.
  function obrysZTextu(text, pismo, ztucneni) {
    const platno = document.createElement('canvas');
    const ctx = platno.getContext('2d');
    ctx.font = pismo;
    const m = ctx.measureText(text || 'A');
    const velikost = parseFloat((pismo.match(/(\d+(?:\.\d+)?)px/) || [])[1] || '200');
    const tah = velikost * ztucneni / 100;
    const okraj = Math.ceil(velikost * 0.35 + tah + 8);
    platno.width = Math.max(32, Math.ceil(m.width) + okraj * 2);
    platno.height = Math.ceil(velikost * 1.6) + okraj * 2;
    const c2 = platno.getContext('2d');
    c2.font = pismo; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.lineJoin = 'round'; c2.lineCap = 'round';
    c2.fillStyle = '#000'; c2.strokeStyle = '#000';
    const x = platno.width / 2, y = platno.height / 2;
    if (tah > 0) { c2.lineWidth = tah; c2.strokeText(text, x, y); }
    c2.fillText(text, x, y);
    return obrysZPlatna(platno, 60, false, true);
  }
  // Z plátna udělá masku: je-li obrázek průhledný, rozhoduje průhlednost, jinak jas.
  function obrysZPlatna(platno, prah, obratit, dlePruhlednosti) {
    const max = 420;
    const mer = Math.min(1, max / Math.max(platno.width, platno.height));
    const w = Math.max(8, Math.round(platno.width * mer)), h = Math.max(8, Math.round(platno.height * mer));
    const pom = document.createElement('canvas'); pom.width = w; pom.height = h;
    const ctx = pom.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(platno, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    let pruhledne = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 200) pruhledne++;
    const dleAlfy = dlePruhlednosti || pruhledne > w * h * 0.04;
    const maska = new Uint8Array(w * h), mez = prah / 100 * 255;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      let uvnitr;
      if (dleAlfy) uvnitr = data[i + 3] >= mez;
      else uvnitr = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2] <= 255 - mez;
      if (obratit) uvnitr = !uvnitr;
      maska[p] = uvnitr ? 1 : 0;
    }
    // okraj se vynuluje, aby pozadí nikdy nebylo „tvar“
    for (let x = 0; x < w; x++) { maska[x] = 0; maska[(h - 1) * w + x] = 0; }
    for (let y = 0; y < h; y++) { maska[y * w] = 0; maska[y * w + w - 1] = 0; }
    return CC.obrysZMasky(maska, w, h);
  }
  function nactiObrazek(soubor) {
    return new Promise((splnit, zamitnout) => {
      const url = URL.createObjectURL(soubor), img = new Image();
      img.onload = () => {
        const w = img.naturalWidth || img.width || 512, h = img.naturalHeight || img.height || 512;
        const platno = document.createElement('canvas'); platno.width = w; platno.height = h;
        platno.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url); splnit(platno);
      };
      img.onerror = () => { URL.revokeObjectURL(url); zamitnout(new Error('obrázek se nepodařilo načíst')); };
      img.src = url;
    });
  }
  /** Do projektu q dá obrys z textu (q.vlastni), zprávy si nechá pro kontrolu. */
  function obnovText(q) {
    const v = obrysZTextu(q.textValue || 'A', q.textFont, q.textFat);
    if (!v) { delete q.vlastni; zpravyVlastni = [{ uroven: 'chyba', text: 'Z textu se nepodařilo získat obrys — zkuste jiný znak nebo větší ztučnění.', pole: ['textFat'] }]; return; }
    q.vlastni = CC.vlastniZBodu('text', v.body);
    zpravyVlastni = v.pocetPloch > 1 ? [{ uroven: 'varovani', text: `Text se rozpadá na ${v.pocetPloch} oddělené kusy — použije se jen největší. Zvyšte ztučnění obrysu.`, pole: ['textFat'] }] : [];
  }
  function obnovObrazek(q) {
    if (!obrazekPlatno) { zpravyVlastni = q.vlastni && q.vlastni.typ === 'image' ? [] : [{ uroven: 'chyba', text: 'Vyberte soubor s obrázkem.', pole: [] }]; return; }
    const v = obrysZPlatna(obrazekPlatno, q.imgThreshold, q.imgInvert, false);
    if (!v) { delete q.vlastni; zpravyVlastni = [{ uroven: 'chyba', text: 'Z obrázku se nepodařilo získat obrys — zkuste posunout práh nebo zapnout obrácení.', pole: [] }]; return; }
    q.vlastni = CC.vlastniZBodu('image', v.body);
    zpravyVlastni = v.pocetPloch > 3 ? [{ uroven: 'varovani', text: `Obrázek má ${v.pocetPloch} oddělených ploch — použije se jen ta největší.`, pole: [] }] : [];
  }

  /* ---------- formulář: pole mimo [data-p] (posuvníky živě, poměr stran, text, obrázek) ---------- */
  const POMER = new Set(['shapeType', 'textValue', 'textFont', 'textFat', 'width', 'length', 'lockAspect']);
  /** Změna jednoho klíče projektu včetně odvozených věcí; slouceni = tažení se slije do jednoho kroku zpět. */
  function nastav(k, h, slouceni) {
    app.zmen(q => {
      q[k] = h;
      if (k === 'bgColor') q.bgAuto = false;
      if (q.shapeType === 'text' && (k === 'shapeType' || k === 'textValue' || k === 'textFont' || k === 'textFat')) obnovText(q);
      if (q.shapeType === 'image' && (k === 'shapeType' || k === 'imgThreshold' || k === 'imgInvert')) obnovObrazek(q);
      if (q.lockAspect && POMER.has(k)) { if (k === 'length') q.width = CC.sirkaPodlePomeru(q); else q.length = CC.delkaPodlePomeru(q); }
    }, slouceni);
    app.naplnFormular();
  }
  function zmenTvar(id) { if (id !== app.p.shapeType || id === 'text') nastav('shapeType', id); }
  const POPISKY = { scalePercent: 'scaleValue', opacity: 'opacityValue' };
  const casovace = {};
  document.querySelectorAll('[data-r]').forEach(el => {
    const k = el.dataset.r, pomale = k === 'textFat' || k === 'imgThreshold';   // obrys z plátna – jako dřív s malým zpožděním
    el.addEventListener('input', () => {
      popisek(k, +el.value);
      clearTimeout(casovace[k]);
      if (pomale) casovace[k] = setTimeout(() => nastav(k, +el.value, k), k === 'textFat' ? 180 : 120);
      else nastav(k, +el.value, k);
    });
  });
  function popisek(k, x) {
    const s = $(POPISKY[k] || k + 'Value'); if (!s) return;
    s.textContent = k === 'cornerRadius' ? x.toFixed(1) : k === 'opacity' ? x + ' %' : String(x);
  }
  document.querySelectorAll('[data-pp]').forEach(el => {
    const k = el.dataset.pp;
    if (k === 'textValue') return;
    if (el.type === 'checkbox') el.addEventListener('change', () => nastav(k, el.checked));
    else if (el.type === 'color') el.addEventListener('input', () => { nahled.s.scena.background = new THREE.Color(el.value); nahled.prekresli(); clearTimeout(casovace.bg); casovace.bg = setTimeout(() => nastav(k, el.value, k), 150); });
    else if (el.tagName === 'SELECT') el.addEventListener('change', () => (k === 'shapeType' ? zmenTvar(el.value) : nastav(k, el.value)));
    else el.addEventListener('change', () => {   // šířka, délka
      const x = G3D.ctiCislo(el.value);
      if (!Number.isFinite(x)) { el.classList.add('spatne'); return; }
      el.classList.remove('spatne'); nastav(k, x);
    });
  });
  $('textValue').addEventListener('input', () => { clearTimeout(casovace.text); casovace.text = setTimeout(() => nastav('textValue', $('textValue').value, 'textValue'), 180); });
  // barva objektu a průhlednost hned při tažení (bez přestavby sítě)
  $('objectColorPicker').addEventListener('input', () => { if (!sklad()) nahled.vzhled(0, $('objectColorPicker').value); });
  $('imageFile').addEventListener('change', async e => {
    const soubor = e.target.files && e.target.files[0];
    if (!soubor) return;
    try {
      obrazekPlatno = await nactiObrazek(soubor);
      nastav('shapeType', 'image');
    } catch (chyba) { Dialog.chyba('Obrázek se nepodařilo načíst: ' + chyba.message); }
  });

  /** Pole mimo [data-p] podle projektu (po načtení, zpět, předvolbě…). */
  function vyplnVlastni(q) {
    $('shapeType').value = q.shapeType;
    $('textFont').value = q.textFont;
    if ($('textValue').value !== q.textValue) $('textValue').value = q.textValue;
    $('imgInvert').checked = q.imgInvert;
    $('lockAspect').checked = q.lockAspect;
    $('bgColorPicker').value = q.bgColor;
    for (const k of ['width', 'length']) if (document.activeElement !== $(k) || $(k).value === '') $(k).value = String(q[k]).replace('.', ',');
    document.querySelectorAll('[data-r]').forEach(el => { el.value = q[el.dataset.r]; popisek(el.dataset.r, q[el.dataset.r]); });
    $('tHrany').setAttribute('aria-pressed', String(q.showEdges));
    $('tMrizka').setAttribute('aria-pressed', String(q.showGrid));
    $('testo').value = q.sklad.testo;
  }
  function viditelnost() {
    const q = app.p;
    const jeS = q.rezim === 'sklad';
    document.querySelectorAll('[data-rezim]').forEach(el => { el.hidden = (el.dataset.rezim === 'sklad') !== jeS; });
    document.querySelectorAll('[data-druh]').forEach(el => { el.hidden = el.dataset.druh !== q.sklad.druh; });
    $('typy').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.typRezim ? !jeS : jeS && b.dataset.typDruh === q.sklad.druh)));
    $('tabSestava').hidden = !jeS;
    $('karta3d').hidden = na2d && jeS;
    if (!jeS && $('tabSestava').getAttribute('aria-selected') === 'true') prepniNahled('3d');
    const otevrena = document.querySelector('.zalozky [aria-selected="true"]');
    if (otevrena && otevrena.hidden) TrubkyGui.otevriZalozku('vysledky');
    $('zasDiluPole').hidden = q.sklad.zasMotiv === 'sobik';
    $('formaPole').style.opacity = q.sklad.forma ? '1' : '.45';
    $('formaJamek').disabled = $('formaHloubka').disabled = !q.sklad.forma;
    $('kvetListu').disabled = !q.sklad.kvetListy;
    const mapa = { star: 'starOptions', polygon: 'polygonOptions', flower: 'flowerOptions', snowflake: 'snowOptions', tree: 'treeOptions', text: 'textOptions', image: 'imageOptions' };
    document.querySelectorAll('.shape-options').forEach(e => e.classList.toggle('active', e.id === mapa[q.shapeType]));
    $('galerie').querySelectorAll('button').forEach(b => {
      const vybrany = b.dataset.tvar === q.shapeType;
      if (vybrany && b.getAttribute('aria-selected') !== 'true') b.scrollIntoView({ block: 'nearest' });
      b.setAttribute('aria-selected', String(vybrany));
    });
    $('collarFields').style.opacity = q.collarOn ? '1' : '.45';
    $('collarHeight').disabled = $('collarWidth').disabled = $('collarFillet').disabled = !q.collarOn;
    $('filletFields').style.opacity = q.collarOn ? '1' : '.45';
    $('collarFilletRadius').disabled = !q.collarOn || !q.collarFillet;
    $('collarFilletRadius').closest('.form-group').style.opacity = q.collarOn && q.collarFillet ? '1' : '.45';
  }
  // hrany a mřížka jsou součástí projektu (jako dřív), proto přes zmen
  $('tHrany').addEventListener('click', () => nastav('showEdges', !app.p.showEdges));
  $('tMrizka').addEventListener('click', () => nastav('showGrid', !app.p.showGrid));

  /* ---------- přepočet ---------- */
  let planovano = false;
  function naplanuj() {
    if (planovano) return;
    planovano = true;
    requestAnimationFrame(() => { planovano = false; prepocitej(); });
  }
  function projektKVypoctu() {
    let q = app.p;
    // písmeno bez uloženého obrysu (např. starý odkaz) – obrys se dopočítá, do historie nejde
    if (q.shapeType === 'text' && !(q.vlastni && q.vlastni.typ === 'text')) { q = G3D.kopie(q); obnovText(q); }
    return q;
  }
  function prepocitej(novyPohled) {
    if (sklad()) { prepocitejSklad(novyPohled); return; }
    $('animPanel').hidden = true;
    const q = projektKVypoctu();
    if (q.shapeType !== 'text' && q.shapeType !== 'image') zpravyVlastni = [];
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    vys = CC.vypocet(q);
    const H = zpravyVlastni.concat(vys.H);
    const chyba = vys.chyba || '';
    const st = $('stav3d');
    st.textContent = chyba; st.classList.toggle('chyba', !!chyba);
    nahled.prepni('hrany', q.showEdges);
    nahled.stav.mrizka = q.showGrid;
    zobrazModel(novyPohled);
    app.hlaseni(chyba && vys.polePlochy ? H.concat([{ uroven: 'info', text: 'Upravte: ' + vys.polePlochy.map(c => ({ wallThickness: 'tloušťku stěny', collarWidth: 'šířku límce' }[c])).join(', '), pole: vys.polePlochy }]) : H,
      { chybaStavby: chyba, boxy: ['boxTvar', 'boxKonstrukce'] });
    vypisVysledky(q);
    souhrny(q);
    vykresliPudorys();
  }
  /** Ostřím dolů (jak se vykrajuje): otočení o 180° kolem osy X, zase na Z = 0. */
  function preklop(poz, vyska) {
    const P = new Float32Array(poz.length);
    for (let i = 0; i < P.length; i += 3) { P[i] = poz[i]; P[i + 1] = -poz[i + 1]; P[i + 2] = vyska - poz[i + 2]; }
    return P;
  }
  function zobrazModel(novyPohled) {
    if (!vys || !vys.poz) { nahled.nastav(null); return; }
    const q = app.p;
    const poz = stavZobr.tisk ? vys.poz : preklop(vys.poz, vys.v.height);
    nahled.nastav([{ poz, idx: vys.idx, barva: q.objectColor, kryti: q.opacity / 100 }],
      { tisk: stavZobr.tisk, uhel: 45, pozadi: q.bgAuto ? null : q.bgColor, novyPohled });
    $('legPrevisy').hidden = !(stavZobr.tisk && nahled.stav.previsy);
  }
  const box = G3D.dlazdice, mm = x => x.toFixed(1).replace('.', ',');
  function vypisVysledky(q) {
    const el = $('vVysledky');
    if (!vys || !vys.poz) {
      el.innerHTML = box('Model', 'nelze sestavit', vys && vys.chyba);
      for (const id of ['dimensionsInfo', 'wallInfo', 'volumeInfo', 'triInfo']) $(id).textContent = '';
      $('infoShape').textContent = CC.NAZVY[q.shapeType] || ''; $('vSit').innerHTML = '';
      return;
    }
    const r = vys.rozsah, rz = vys.rozsahRezu, o = vys.o, v = vys.v;
    const odh = G3D.odhadTisku(vys.objem, CC.HUSTOTA_PLA * 1000);
    $('infoShape').textContent = CC.NAZVY[q.shapeType] || '';
    $('dimensionsInfo').textContent = `řez ${mm(rz.sirka)} × ${mm(rz.vyska)} mm, výška ${mm(v.height)} mm` + (o.limec ? ` (s límcem ${mm(r.sirka)} × ${mm(r.vyska)})` : '');
    $('wallInfo').textContent = `stěna ${mm(v.wallThickness)} mm · ostří ${mm(v.bladeThickness)} mm`;
    $('volumeInfo').textContent = `≈ ${mm(vys.gramu)} g PLA`;
    $('triInfo').textContent = `${vys.troj.toLocaleString('cs-CZ')} trojúhelníků`;
    let h = box('Řez cukroví', `${fmt(rz.sirka)} × ${fmt(rz.vyska)} mm`, 'vnější obrys stěny');
    h += box('Celkem', `${fmt(r.sirka)} × ${fmt(r.vyska)} × ${fmt(v.height)} mm`, o.limec ? 's límcem, š × d × v' : 'bez límce, š × d × v');
    h += box('Stěna / ostří', `${fmt(v.wallThickness, 2)} / ${fmt(v.bladeThickness, 2)} mm`, `ostří ${fmt(v.bladeHeight)} mm vysoko` + (o.limec ? `, límec ${fmt(v.collarWidth)} × ${fmt(v.collarHeight)} mm` : ''));
    h += box('Objem', `${fmt(vys.objem / 1000, 2)} cm³`, 'plný díl');
    h += box('Hmotnost', `${fmt(odh.g, 1)} g`, 'PLA 1,24 g/cm³');
    h += box('Filament', `${fmt(odh.metru, 2)} m`, 'průměr 1,75 mm');
    h += box('Doba tisku', `≈ ${odh.minut < 60 ? odh.minut + ' min' : fmt(odh.minut / 60, 1) + ' h'}`, 'hrubý odhad, vrstva 0,2 mm');
    el.innerHTML = h;
    const s = CC.svar(vys.poz, vys.idx), k = KRAB.kontrolaSite(s.poz, s.idx);
    $('vSit').innerHTML = box('Síť', k.uzavrena ? '✔ těsná' : '✖ netěsná', `${vys.troj} trojúhelníků, ${k.teles} těleso`, k.uzavrena && k.teles === 1 ? 'ok-t' : 'chyba-t');
  }
  function souhrny(q) {
    TrubkyGui.souhrn('sTvar', (CC.NAZVY[q.shapeType] || '').replace(/^\S+\s/, '') + (q.shapeRotate ? ` · ${q.shapeRotate}°` : '') + (q.mirrorShape ? ' · zrcadlo' : ''), true);
    const k = q.scalePercent / 100;
    TrubkyGui.souhrn('sRozmery', `${fmt(q.width * k)} × ${fmt(q.length * k)} × ${fmt(q.height)} mm`, true);
    TrubkyGui.souhrn('sKonstrukce', `stěna ${fmt(q.wallThickness, 2)} · ostří ${fmt(q.bladeThickness, 2)}${q.collarOn ? ' · límec' : ''}`, true);
    TrubkyGui.souhrn('sVzhled', q.opacity < 100 ? `průhlednost ${q.opacity} %` : '', q.opacity < 100 || !q.bgAuto);
  }

  /* ---------- půdorys (2D) ---------- */
  function vykresliPudorys() {
    const platno = $('obrys-plocha');
    if (na2d && sklad()) { kresliPudorysSkladu(platno); return; }
    if (!na2d || !vys || !vys.o) return;
    const sirkaCss = platno.clientWidth || 400, vyskaCss = platno.clientHeight || 400;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    platno.width = Math.max(1, Math.round(sirkaCss * dpr)); platno.height = Math.max(1, Math.round(vyskaCss * dpr));
    const ctx = platno.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = css('--bg-deep', '#121212'); ctx.fillRect(0, 0, sirkaCss, vyskaCss);
    const o = vys.o, vse = [o.limec, o.zaklad, o.vnitrni].filter(Boolean);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const c of vse) for (const p of c) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    const mer = Math.min(sirkaCss / (x1 - x0 + 16), (vyskaCss - 40) / (y1 - y0 + 16));
    const cx = sirkaCss / 2 - (x0 + x1) / 2 * mer, cy = vyskaCss / 2 + 10 + (y0 + y1) / 2 * mer;
    // mřížka po 10 mm
    ctx.strokeStyle = css('--border', '#404040'); ctx.lineWidth = 1; ctx.beginPath();
    for (let x = Math.ceil((x0 - 10) / 10) * 10; x <= x1 + 10; x += 10) { const px = cx + x * mer; ctx.moveTo(px, 0); ctx.lineTo(px, vyskaCss); }
    for (let y = Math.ceil((y0 - 10) / 10) * 10; y <= y1 + 10; y += 10) { const py = cy - y * mer; ctx.moveTo(0, py); ctx.lineTo(sirkaCss, py); }
    ctx.stroke();
    const cesta = (c, barva, sirka, dash) => {
      ctx.save(); ctx.setLineDash(dash || []); ctx.strokeStyle = barva; ctx.lineWidth = sirka; ctx.beginPath();
      c.forEach((p, i) => { const px = cx + p.x * mer, py = cy - p.y * mer; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
      ctx.closePath(); ctx.stroke(); ctx.restore();
    };
    if (o.limec) cesta(o.limec, css('--text-faint', '#888'), 1.5, [6, 4]);
    cesta(o.zaklad, css('--accent', '#6aa6fd'), 2.5);
    if (o.vnitrni) cesta(o.vnitrni, css('--danger', '#e05d5d'), 1.8, [5, 3]);
    // legenda dole (nahoře je přepínač náhledu a karta)
    ctx.fillStyle = css('--text-muted', '#b0b0b0'); ctx.font = '13px ' + css('--font', 'sans-serif');
    ctx.fillText('— vnější obrys   – – vnitřní líc stěny   ⋯ límec   ▫ čtverec mřížky 10 mm', 12, vyskaCss - 30);
  }
  /** Náhled: '3d' (model / díly sady), '2d' (půdorys), 'sestava' (složení z těsta – jen sada). */
  function prepniNahled(co) {
    if (co === true) co = '2d'; else if (co === false) co = '3d';
    const dvaD = co === '2d', sest = co === 'sestava' && sklad();
    na2d = dvaD;
    $('tab3d').setAttribute('aria-selected', String(co === '3d')); $('tab2d').setAttribute('aria-selected', String(dvaD));
    $('tabSestava').setAttribute('aria-selected', String(sest));
    $('obrys-plocha').hidden = !dvaD;
    $('karta3d').hidden = dvaD && sklad();   // půdorys sady zabírá celou plochu
    if (sklad() && !dvaD) {
      const novy = sest ? 'sestava' : 'dily';
      if (novy !== pohledS) { pohledS = novy; zastavAnimaci(); zobrazSklad(true); }
    }
    $('animPanel').hidden = !(sklad() && !dvaD && pohledS === 'sestava');
    if (dvaD) vykresliPudorys(); else nahled.prekresli();
  }
  $('tab3d').addEventListener('click', () => prepniNahled('3d'));
  $('tab2d').addEventListener('click', () => prepniNahled('2d'));
  $('tabSestava').addEventListener('click', () => prepniNahled('sestava'));
  new ResizeObserver(() => vykresliPudorys()).observe($('canvas-container'));
  function pohled(j) { if (na2d) prepniNahled('3d'); nahled.pohled(j); }

  /* ---------- nabídky, export ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_vykrajovatko_gui', pohled: j => pohled(j) });
  const PREDVOLBY = [
    { nazev: '🍪 Drobné linecké', popis: '40 mm, stěna 1 mm', s: { width: 40, height: 12, wallThickness: 1, bladeThickness: 0.5, bladeHeight: 2, scalePercent: 100 } },
    { nazev: '🍪 Běžné cukroví', popis: '60 mm, výška 15', s: { width: 60, height: 15, wallThickness: 1.2, bladeThickness: 0.6, bladeHeight: 2, scalePercent: 100 } },
    { nazev: '🧍 Perník', popis: '90 mm, výška 20', s: { width: 90, height: 20, wallThickness: 1.4, bladeThickness: 0.6, bladeHeight: 3, scalePercent: 100 } },
    { nazev: '🎂 Velké na dort', popis: '120 mm, výška 25', s: { width: 120, height: 25, wallThickness: 1.6, bladeThickness: 0.8, bladeHeight: 3, scalePercent: 100 } },
  ];
  for (const v of PREDVOLBY) {
    const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
    b.innerHTML = `${v.nazev}<span class="pozn">${v.popis}</span>`;
    b.addEventListener('click', () => {
      const q = Object.assign(G3D.kopie(app.p), v.s);
      q.length = q.lockAspect ? CC.delkaPodlePomeru(q) : v.s.width;
      app.nahrad(q);
    });
    $('seznamPredvoleb').appendChild(b);
  }
  function lzeExport() {
    if (sklad()) {
      if (!vysS || !vysS.dily.length) { Dialog.chyba(vysS && vysS.chyba || chybaW || 'Sada se ještě počítá.'); return false; }
      return true;
    }
    if (!vys || !vys.poz) { Dialog.chyba(vys && vys.chyba || 'Nejdřív je potřeba vykrajovátko vygenerovat.'); return false; }
    return true;
  }
  function jmenoSouboru(pripona) {
    const q = app.p;
    const zaklad = q.nazev || (sbirka && sbirka.aktivni && sbirka.aktivni())
      || `${(CC.NAZVY[q.shapeType] || 'tvar').replace(/^\S+\s/, '')}_${Math.round(q.width * q.scalePercent / 100)}x${Math.round(q.length * q.scalePercent / 100)}`;
    const cisty = zaklad.replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'tvar';
    return `vykrajovatko_${cisty}.${pripona}`;
  }
  const soubor3mf = () => { if (sklad()) return soubor3mfSkladu(); const s = CC.svar(vys.poz, vys.idx); return KRAB.soubor3mf([{ nazev: 'Vykrajovátko', poz: s.poz, idx: s.idx, barva: app.p.objectColor }], app.p.nazev || 'Vykrajovátko'); };
  function exportuj(druh) {
    if (!lzeExport()) return;
    if (sklad()) { exportujSklad(druh); return; }
    if (druh === 'stl') { app.stahni(CC.stl(vys.poz, vys.idx), jmenoSouboru('stl'), 'model/stl'); Dialog.info('STL uloženo (mm, Z nahoru, stojí na podložce).'); }
    else if (druh === '3mf') app.stahni(soubor3mf(), jmenoSouboru('3mf'), 'model/3mf');
    else if (druh === 'obj') { app.stahni(CC.obj(vys.poz, vys.idx), jmenoSouboru('obj'), 'text/plain'); Dialog.info('OBJ uloženo.'); }
    else { app.stahni(CC.svg(vys.o, jmenoSouboru('svg')), jmenoSouboru('svg'), 'image/svg+xml'); Dialog.info('SVG půdorysu uloženo — v měřítku 1:1 v milimetrech.'); }
  }
  $('btnStl').addEventListener('click', () => exportuj('stl'));
  $('btn3mf').addEventListener('click', () => exportuj('3mf'));
  $('btnObj').addEventListener('click', () => exportuj('obj'));
  $('btnSvg').addEventListener('click', () => exportuj('svg'));
  $('btnFit').addEventListener('click', () => { if (na2d) prepniNahled('3d'); nahled.pohled('ponech'); });
  $('btnGenerate').addEventListener('click', () => { prepocitej(true); });
  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && stavZobr.tisk); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tTisk', h => { stavZobr.tisk = h; if (sklad()) zobrazSklad(true); else zobrazModel(true); });

  /* ==================================================================
     Režim Skládané tvary – sada vykrajovátek (cookieCutter/sklad.js nad manifoldem)
     ================================================================== */
  const KONSTR = ['height', 'wallThickness', 'bladeThickness', 'bladeHeight', 'bladeInside', 'collarOn', 'collarHeight', 'collarWidth', 'collarFillet', 'collarFilletRadius', 'resolution'];
  const tr = t => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(t) : t);
  const esc = G3D.esc;
  function predvolbaSkladu(q, v) {
    q.rezim = 'sklad';
    Object.assign(q.sklad, v.s);
    const T = CC.TESTA[q.sklad.testo];
    if (T && q.sklad.testo !== 'vlastni') { q.sklad.nakynuti = T.nakynuti; q.sklad.rozteceni = T.rozteceni; }
    return q;
  }
  for (const v of CC_SKLAD.PREDVOLBY) {
    const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
    b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
    b.addEventListener('click', () => { app.zmen(q => predvolbaSkladu(q, v)); app.naplnFormular(); });
    $('seznamSkladu').appendChild(b);
  }
  // dlaždice druhu vlevo nahoře
  $('typy').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    app.zmen(q => { if (b.dataset.typRezim) q.rezim = 'jeden'; else { q.rezim = 'sklad'; q.sklad.druh = b.dataset.typDruh; } });
    app.naplnFormular();
  });
  // těsto: typické hodnoty nakynutí a roztečení; ruční změna → „vlastní hodnoty“
  for (const [k, T] of Object.entries(CC.TESTA)) { const o = document.createElement('option'); o.value = k; o.textContent = T.nazev; $('testo').appendChild(o); }
  $('testo').addEventListener('change', () => {
    const v = $('testo').value, T = CC.TESTA[v];
    app.zmen(q => { q.sklad.testo = v; if (v !== 'vlastni') { q.sklad.nakynuti = T.nakynuti; q.sklad.rozteceni = T.rozteceni; } });
    app.naplnFormular();
  });
  for (const k of ['nakynuti', 'rozteceni']) {
    const el = $(k); el.dataset.g3d = 'ne';
    el.addEventListener('change', () => {
      const x = G3D.ctiCislo(el.value);
      if (!Number.isFinite(x)) { el.classList.add('spatne'); return; }
      el.classList.remove('spatne');
      app.zmen(q => { q.sklad[k] = x; const T = CC.TESTA[q.sklad.testo]; if (T && q.sklad.testo !== 'vlastni' && Math.abs(T[k] - x) > 1e-9) q.sklad.testo = 'vlastni'; });
      app.naplnFormular();
    });
  }
  $('listekDruh').addEventListener('change', () => {
    const v = $('listekDruh').value, L = CC_SKLAD.LISTKY[v];
    app.zmen(q => { q.sklad.listekDruh = v; q.sklad.listekVelikosti = L.velikosti; q.sklad.listkuNaKvet = L.pocet; });
    app.naplnFormular();
  });

  function prepocitejSklad(novyPohled) {
    const q = app.p, st = $('stav3d');
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    nahled.prepni('hrany', q.showEdges);
    nahled.stav.mrizka = q.showGrid;
    if (!wasm) {
      if (!nacitamW && !chybaW) {
        nacitamW = true;
        app.manifold().then(w => { wasm = w; naplanuj(); })
          .catch(e => { chybaW = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e); naplanuj(); });
      }
      st.textContent = chybaW || 'Načítám geometrické jádro…'; st.classList.toggle('chyba', !!chybaW);
      if (chybaW) app.hlaseni([], { chybaStavby: chybaW, boxy: ['boxTvar', 'boxKonstrukce'] });
      return;
    }
    const klic = JSON.stringify([q.sklad, KONSTR.map(k => q[k])]);
    if (klic !== klicS) {
      vysS = CC_SKLAD.vypocet(wasm, q); klicS = klic; tiskS = null; novyPohled = true;
      animT = Infinity;
      exportDilu();
    }
    st.textContent = vysS.chyba || ''; st.classList.toggle('chyba', !!vysS.chyba);
    zobrazSklad(novyPohled);
    app.hlaseni(vysS.H.concat([{ uroven: 'info', text: 'Potraviny: PLA/PETG jen na krátký kontakt s těstem, filament s certifikací pro potraviny, mýt ve vlažné vodě (ne v myčce), poškrábané vyměnit.', pole: [] }]),
      { chybaStavby: vysS.chyba ? 'Sadu nelze sestavit: ' + vysS.chyba : '', boxy: ['boxTvar', 'boxKonstrukce'] });
    vypisSklad(q);
    vykresliPudorys();
  }
  /** Díly k tisku vedle sebe na podložce (vykrajovátka límcem dolů, razítka a forma dnem dolů). */
  function tiskDily() {
    if (!tiskS) tiskS = G3D.tiskoveRozlozeni(vysS.dily.map(d => ({ nazev: d.nazev, jmeno: 'dil' + d.cislo, poz: d.poz, idx: d.idx, barva: d.barva, otocit: false, druhDilu: d.druhDilu, cislo: d.cislo })), 1, 6, 220);
    return tiskS;
  }
  function zobrazSklad(novyPohled) {
    const q = app.p;
    if (!vysS || !vysS.dily.length) { nahled.nastav(null); $('legPrevisy').hidden = true; $('animPanel').hidden = true; return; }
    const pozadi = q.bgAuto ? null : q.bgColor;
    if (pohledS === 'sestava') {
      nahled.nastav(vysS.sestava.map(d => ({ poz: d.poz, idx: d.idx, barva: d.barva, kryti: 1 })), { tisk: false, uhel: 45, pozadi, novyPohled, animace: animFce() });
      $('legPrevisy').hidden = true;
      if (!na2d) $('animPanel').hidden = false;
      popisAnimace();
    } else {
      const L = tiskDily();
      nahled.nastav(L.map(d => {
        const b = G3D.obal(d.poz);
        return { poz: stavZobr.tisk ? d.poz : preklop(d.poz, b[5]), idx: d.idx, barva: d.barva, kryti: q.opacity / 100 };
      }), { tisk: stavZobr.tisk, uhel: 45, pozadi, novyPohled });
      $('legPrevisy').hidden = !(stavZobr.tisk && nahled.stav.previsy);
      $('animPanel').hidden = true;
    }
  }

  /* ---------- animace složení ---------- */
  let animT = Infinity, animBezi = false, animCas = 0;
  const pocetKroku = () => (vysS && vysS.sestava.length ? Math.max(...vysS.sestava.map(d => d.krok)) + 1 : 1);
  function animFce() {
    if (!vysS) return null;
    const K = pocetKroku(), zdvih = Math.max(25, (vysS.vyska || 30) * 0.7);
    return i => {
      const d = vysS.sestava[i]; if (!d) return [0, 0, 0];
      if (animT >= K) return [0, 0, 0];
      if (animT < d.krok) return null;
      const u = Math.min(1, animT - d.krok), e = 1 - Math.pow(1 - u, 3);
      return [0, 0, (1 - e) * zdvih];
    };
  }
  function popisAnimace() {
    const K = pocetKroku(), t = Math.min(animT, K);
    $('animKrok').max = String(K); $('animKrok').value = String(t);
    $('animCislo').textContent = `${Math.min(K, Math.floor(t) + (t >= K ? 0 : 1))} / ${K}`;
    const kroky = vysS ? vysS.animKroky : [];
    $('animText').textContent = t >= K ? tr('Složeno') + ' – ' + (vysS ? CC_SKLAD.popis(app.p).replace(/^\S+\s/, '') : '') : (kroky[Math.floor(t)] || '');
  }
  function nastavAnimaci(t) { animT = t; nahled.animuj(animFce()); popisAnimace(); }
  function zastavAnimaci() { animBezi = false; $('btnAnim').textContent = '▶ Složit'; }
  function prehraj() {
    if (!sklad() || !vysS) return;
    if (pohledS !== 'sestava' || na2d) prepniNahled('sestava');
    if (animBezi) { zastavAnimaci(); return; }
    if (animT >= pocetKroku()) animT = 0;
    animBezi = true; animCas = performance.now(); $('btnAnim').textContent = '⏸ Pauza';
    const krok = ted => {
      if (!animBezi) return;
      const dt = Math.min(0.1, (ted - animCas) / 1000); animCas = ted;
      const t = animT + dt * 0.9, K = pocetKroku();
      nastavAnimaci(Math.min(t, K));
      if (t >= K) { zastavAnimaci(); return; }
      requestAnimationFrame(krok);
    };
    requestAnimationFrame(krok);
  }
  $('btnAnim').addEventListener('click', prehraj);
  $('btnAnim2').addEventListener('click', () => { animT = Infinity; prehraj(); });
  $('animKrok').addEventListener('input', () => { zastavAnimaci(); nastavAnimaci(+$('animKrok').value); });

  /* ---------- výsledky, kusovník, návod, vzorce ---------- */
  function vypisSklad(q) {
    const el = $('vVysledky'), d = CC_SKLAD.DRUHY[q.sklad.druh];
    const T = CC_SKLAD.testo(q.sklad);
    $('infoShape').textContent = d.znak + ' ' + d.nazev;
    if (!vysS || !vysS.dily.length) {
      el.innerHTML = box('Sada', 'nelze sestavit', vysS && vysS.chyba);
      for (const id of ['dimensionsInfo', 'wallInfo', 'volumeInfo', 'triInfo']) $(id).textContent = '';
      $('vSit').innerHTML = ''; $('kusovnik').innerHTML = ''; $('navod').innerHTML = '';
      souhrnySkladu(q); vzorce(q, T);
      return;
    }
    const vyk = vysS.dily.filter(x => x.druhDilu === 'vykrajovatko');
    const kusu = vyk.reduce((a, x) => a + x.kusu, 0);
    const nej = vysS.dily.reduce((a, x) => (Math.max(x.rozmer.s, x.rozmer.v) > Math.max(a.rozmer.s, a.rozmer.v) ? x : a));
    const odh = G3D.odhadTisku(vysS.objem, CC.HUSTOTA_PLA * 1000, { dilu: vysS.dily.length });
    const dalsi = vysS.dily.length - vyk.length;
    const nv = vyk.length;
    $('dimensionsInfo').textContent = dalsi ? `${nv} vykrajovátek + ${dalsi} další díly · ${kusu} kusů těsta na sestavu` : `${nv} vykrajovátek · ${kusu} kusů těsta na sestavu`;
    $('wallInfo').textContent = `stěna ${mm(q.wallThickness)} mm · ostří ${mm(Math.min(q.bladeThickness, q.wallThickness))} mm`;
    $('volumeInfo').textContent = `≈ ${mm(odh.g)} g PLA`;
    $('triInfo').textContent = `${vysS.troj.toLocaleString('cs-CZ')} trojúhelníků`;
    let h = box('Sada', `${vyk.length} vykrajovátek`, dalsi ? `+ ${vysS.dily.filter(x => x.druhDilu === 'razitko').length} razítek, ${vysS.dily.filter(x => x.druhDilu === 'forma').length} forma` : 'bez razítek a formy');
    h += box('Kusů těsta', `${kusu} ks na sestavu`, `${kusu * q.sklad.sad} celkem na ${q.sklad.sad} ${q.sklad.sad === 1 ? 'sestavu' : q.sklad.sad < 5 ? 'sestavy' : 'sestav'}`);
    h += box('Největší díl', `${fmt(nej.rozmer.s, 0)} × ${fmt(nej.rozmer.v, 0)} mm`, nej.nazev);
    h += box('Sestava', `výška ≈ ${fmt(vysS.vyska, 0)} mm`, `plát po upečení ${fmt(T.tb, 2)} mm`);
    if (vysS.zarez) h += box('Zářez', `${fmt(vysS.zarez.sirka, 2)} mm`, `hloubka ${[...new Set(vysS.zarez.hloubky.map(x => fmt(x, 1)))].join(' / ')} mm${vysS.zarez.uhel !== 90 ? ', díly po 60°' : ''}`);
    if (vysS.vnoreni) h += box('Vnoření sady', vysS.vnoreni.ok ? '✔ vejde se' : '✖ nevejde se', `nejmenší vůle ${fmt(vysS.vnoreni.min, 1)} mm`, vysS.vnoreni.ok ? 'ok-t' : 'chyba-t');
    h += box('Objem', `${fmt(vysS.objem / 1000, 2)} cm³`, 'všechny díly');
    h += box('Hmotnost', `${fmt(odh.g, 1)} g`, 'PLA 1,24 g/cm³');
    h += box('Filament', `${fmt(odh.metru, 2)} m`, 'průměr 1,75 mm');
    h += box('Doba tisku', `≈ ${odh.minut < 60 ? odh.minut + ' min' : fmt(odh.minut / 60, 1) + ' h'}`, 'hrubý odhad, vrstva 0,2 mm');
    el.innerHTML = h;
    // síť každého dílu
    let tesnych = 0;
    for (const x of vysS.dily) {
      const sv = x.druhDilu === 'vykrajovatko' ? CC.svar(x.poz, x.idx) : x, k = KRAB.kontrolaSite(sv.poz, sv.idx);
      if (k.uzavrena && k.teles === 1) tesnych++;
    }
    $('vSit').innerHTML = box('Sítě dílů', tesnych === vysS.dily.length ? '✔ těsné' : `✖ ${vysS.dily.length - tesnych} netěsné`, `${vysS.dily.length} dílů, každý jedno těleso`, tesnych === vysS.dily.length ? 'ok-t' : 'chyba-t');
    // kusovník
    let t = '<table class="kusovnik"><thead><tr><th>#</th><th>Díl</th><th class="c">Rozměr (mm)</th><th class="c">Na sestavu</th><th class="c">Celkem</th><th></th></tr></thead><tbody>';
    for (const x of vysS.dily) {
      const r = `${fmt(x.rozmer.s, 0)} × ${fmt(x.rozmer.v, 0)}${x.rozmer.h ? ' × ' + fmt(x.rozmer.h, 0) : ''}`;
      const vk = x.druhDilu === 'vykrajovatko';
      t += `<tr><td>${x.cislo}</td><td><i class="barva" style="background:${x.barva}"></i>${esc(x.nazev)}</td><td class="c">${r}</td>`
        + `<td class="c">${vk ? x.kusu + ' ks' : '–'}</td><td class="c">${vk ? x.celkem + ' ks' : '1×'}</td><td><button type="button" data-stl="${x.cislo}">⬇ STL</button></td></tr>`;
    }
    t += '</tbody></table>';
    if (vysS.vnoreni) t += `<p class="vzorec" style="margin-top:8px">Uložení do sebe: ${vysS.vnoreni.retez.join(' ⊃ ')} – ${vysS.vnoreni.ok ? 'vejde se' : 'nevejde se'} (nejmenší vůle ${fmt(vysS.vnoreni.min, 1)} mm).</p>`;
    $('kusovnik').innerHTML = t;
    $('navod').innerHTML = vysS.kroky.map(k => `<li>${esc(k)}</li>`).join('');
    souhrnySkladu(q); vzorce(q, T);
  }
  $('kusovnik').addEventListener('click', e => {
    const b = e.target.closest('[data-stl]'); if (!b || !lzeExport()) return;
    const d = vysS.dily.find(x => x.cislo === +b.dataset.stl);
    if (d) app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni([d], 1), 'vykrajovatka - ' + d.nazev), jmenoDilu(d, 'stl'), 'model/stl');
  });
  function souhrnySkladu(q) {
    TrubkyGui.souhrn('sSestava', CC_SKLAD.popis(q).replace(/^\S+\s/, ''), true);
    TrubkyGui.souhrn('sTesto', `${fmt(q.sklad.tloustka)} mm · vůle ${fmt(q.sklad.vule, 2)}`, true);
    const hv = fmt(q.height), st = fmt(q.wallThickness, 2), os = fmt(q.bladeThickness, 2);
    TrubkyGui.souhrn('sKonstrukce', q.collarOn ? `výška ${hv} · stěna ${st} · ostří ${os} · límec` : `výška ${hv} · stěna ${st} · ostří ${os}`, true);
  }
  function vzorce(q, T) {
    const s = q.sklad;
    const z90 = CC_SKLAD.zarezSirka(T.tb, 90, T.vule) + 2 * T.e;
    const tb = fmt(T.tb, 2), tt = fmt(T.t), kn = fmt(1 + s.nakynuti / 100, 2), vl = fmt(T.vule, 2), ee = fmt(T.e, 2), zz = fmt(z90, 2);
    $('testoVzorec').textContent = `Plát po upečení ≈ ${tb} mm. Zářez pro kříž = ${tt} × ${kn} + vůle ${vl} + 2 × ${ee} = ${zz} mm.`;
    const z = vysS && vysS.zarez;
    let zv = '';
    if (z && s.druh === 'zasouvaci') {
      const sr = fmt(z.sirka, 2), hl = [...new Set(z.hloubky.map(x => fmt(x, 1)))].join(' / ');
      zv = z.uhel !== 90 ? `Zářez ${sr} mm (díly po 60°: plát/sin 60° + plát/tan 60° + vůle), hloubka ${hl} mm – třetiny společné výšky dílů (+ roztečení).`
        : `Zářez ${sr} mm (plát po upečení + vůle + 2 × roztečení), hloubka ${hl} mm – polovina společné výšky dílů (+ roztečení).`;
    }
    $('zarezVzorec').textContent = zv;
    let hv2 = '';
    if (s.druh === 'hvezda' && vysS && vysS.dily.length) {
      const nv = vysS.sestava.length - (s.spicka ? 1 : 0), tl = fmt(T.tb, 1), vy = fmt(nv * T.tb, 0), po = fmt((s.hvezdaMax - s.hvezdaMin) / Math.max(1, s.hvezdaVelikosti - 1), 1);
      hv2 = s.spicka ? `Vrstev ${nv} × ${tl} mm = ${vy} mm + špička; velikosti po ${po} mm.` : `Vrstev ${nv} × ${tl} mm = ${vy} mm; velikosti po ${po} mm.`;
    }
    $('hvezdaVzorec').textContent = hv2;
    $('kalibVzorec').innerHTML = '';
    if (s.druh === 'kalibrace' && z && z.kalibrace) {
      const seznam = z.kalibrace.map(x => `${fmt(x.t)} → ${fmt(x.sirka, 2)}`).join(' · ');
      const a = document.createElement('span'); a.textContent = `Zářezy (plát → zářez, mm): ${seznam}.`;
      const b = document.createElement('span'); b.textContent = ' Platí zářez, který drží bez tlačení – jeho tloušťku zadejte do „Tloušťka plátu“.';
      $('kalibVzorec').append(a, b);
    }
  }

  /* ---------- půdorys sady: vnořená sada soustředně, ostatní díly vedle ---------- */
  function kresliPudorysSkladu(platno) {
    const sirkaCss = platno.clientWidth || 400, vyskaCss = platno.clientHeight || 400;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    platno.width = Math.max(1, Math.round(sirkaCss * dpr)); platno.height = Math.max(1, Math.round(vyskaCss * dpr));
    const ctx = platno.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = css('--bg-deep', '#121212'); ctx.fillRect(0, 0, sirkaCss, vyskaCss);
    if (!vysS || !vysS.dily.length) return;
    const vyk = vysS.dily.filter(x => x.druhDilu === 'vykrajovatko');
    const vnor = vysS.vnoreni ? vysS.vnoreni.retez.map(c => vyk.find(x => x.cislo === c)) : [];
    const bunky = [];
    if (vnor.length) bunky.push({ dily: vnor, nazev: 'vnořená sada ' + vysS.vnoreni.retez.join(' ⊃ ') });
    for (const x of vyk) if (!vnor.includes(x)) bunky.push({ dily: [x], nazev: x.cislo + '. ' + x.nazev });
    for (const b of bunky) {
      const r = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
      const posun = x => {
        if (!vysS.vnoreni || b.dily.length < 2 || x === b.dily[0]) return [0, 0];
        let dx = 0, dy = 0;   // posuny po řetězu (lístky se srovnávají na střed obálky)
        for (const p of vysS.vnoreni.pary) { dx += p.posun[0]; dy += p.posun[1]; if (p.mensi === x.cislo) break; }
        return [dx, dy];
      };
      b.posun = posun;
      for (const x of b.dily) { const [dx, dy] = posun(x); for (const c of [x.cc.o.limec, x.cc.o.zaklad]) if (c) for (const q of c) { r.x0 = Math.min(r.x0, q.x + dx); r.x1 = Math.max(r.x1, q.x + dx); r.y0 = Math.min(r.y0, q.y + dy); r.y1 = Math.max(r.y1, q.y + dy); } }
      b.r = r;
    }
    // rozložení do řádků ve stejném měřítku
    const mez = 14, celkS = bunky.reduce((a, b) => a + b.r.x1 - b.r.x0 + mez, 0);
    let mer = Infinity, rozl = null;
    for (let radku = 1; radku <= bunky.length; radku++) {
      const naRadek = Math.ceil(bunky.length / radku), R = [];
      for (let i = 0; i < bunky.length; i += naRadek) R.push(bunky.slice(i, i + naRadek));
      const W = Math.max(...R.map(rr => rr.reduce((a, b) => a + b.r.x1 - b.r.x0 + mez, 0)));
      const Hh = R.reduce((a, rr) => a + Math.max(...rr.map(b => b.r.y1 - b.r.y0)) + mez + 6, 0);
      const m = Math.min((sirkaCss - 20) / W, (vyskaCss - 90) / Hh);
      if (m > (Number.isFinite(mer) ? mer : 0)) { mer = m; rozl = R; }
    }
    void celkS;
    ctx.font = '12px ' + css('--font', 'sans-serif');
    let y = 52;
    for (const R of rozl) {
      const vyskaR = Math.max(...R.map(b => b.r.y1 - b.r.y0));
      const W = R.reduce((a, b) => a + b.r.x1 - b.r.x0 + mez, 0) - mez;
      let x = (sirkaCss - W * mer) / 2;
      for (const b of R) {
        const cx = x - b.r.x0 * mer, cy = y + 14 + b.r.y1 * mer;
        for (const d of b.dily) {
          const [dx, dy] = b.posun(d), o = d.cc.o;
          const cesta = (c, barva, sirka, dash) => {
            ctx.save(); ctx.setLineDash(dash || []); ctx.strokeStyle = barva; ctx.lineWidth = sirka; ctx.beginPath();
            c.forEach((q, i) => { const px = cx + (q.x + dx) * mer, py = cy - (q.y + dy) * mer; if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
            ctx.closePath(); ctx.stroke(); ctx.restore();
          };
          if (o.limec) cesta(o.limec, css('--text-faint', '#888'), 1, [5, 3]);
          cesta(o.zaklad, d.barva, 2);
          cesta(d.obrys, css('--text', '#ddd'), 1, [3, 2]);
        }
        ctx.fillStyle = css('--text-muted', '#b0b0b0');
        ctx.fillText(b.nazev.slice(0, Math.max(14, Math.floor((b.r.x1 - b.r.x0) * mer / 6.5))), x, y + 8);
        x += (b.r.x1 - b.r.x0 + mez) * mer;
      }
      y += (vyskaR + mez + 6) * mer + 14;
    }
    ctx.fillStyle = css('--text-muted', '#b0b0b0'); ctx.font = '13px ' + css('--font', 'sans-serif');
    ctx.fillText('— vnější obrys vykrajovátka   ┄ výřez z těsta   – – límec', 12, vyskaCss - 30);
  }

  /* ---------- exporty sady ---------- */
  const slug = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase().slice(0, 40);
  const jmenoDilu = (d, pripona) => app.jmeno('_' + String(d.cislo).padStart(2, '0') + '_' + slug(d.nazev) + '.' + pripona);
  function soubor3mfSkladu() {
    const L = tiskDily().map(d => (d.druhDilu === 'vykrajovatko' ? Object.assign({}, d, CC.svar(d.poz, d.idx)) : d));
    return KRAB.soubor3mf(L, app.p.nazev || CC_SKLAD.popis(app.p).replace(/^\S+\s/, ''));
  }
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!vysS || vysS.dily.length < 2) return;
    for (const d of vysS.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.cislo + '. ' + d.nazev)}<span class="pozn">jen tento díl</span>`;
      b.addEventListener('click', () => { if (lzeExport()) app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni([d], 1), 'vykrajovatka - ' + slug(d.nazev)), jmenoDilu(d, 'stl'), 'model/stl'); });
      el.appendChild(b);
    }
  }
  function svgSkladu() {
    const vyk = vysS.dily.filter(x => x.druhDilu === 'vykrajovatko');
    let x = 5, H = 0;
    const casti = [];
    for (const d of vyk) {
      const r = CC.rozsah(d.obrys);
      casti.push(`<g><title>${esc(d.cislo + '. ' + d.nazev)}</title><path d="${d.obrys.map((q, i) => `${i ? 'L' : 'M'}${(q.x - r.x0 + x).toFixed(3)},${(r.y1 - q.y + 8).toFixed(3)}`).join(' ')} Z" fill="none" stroke="#000" stroke-width="0.3"/>`
        + `<text x="${x.toFixed(2)}" y="5" font-size="3.5" font-family="sans-serif">${d.cislo}</text></g>`);
      x += r.sirka + 6; H = Math.max(H, r.vyska);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${x.toFixed(2)}mm" height="${(H + 13).toFixed(2)}mm" viewBox="0 0 ${x.toFixed(2)} ${(H + 13).toFixed(2)}">\n${casti.join('\n')}\n</svg>`;
  }
  function objSkladu() {
    const radky = ['# vykrajovatka – sada (mm, Z nahoru)'];
    let off = 0;
    for (const d of tiskDily()) {
      radky.push('o dil_' + d.cislo);
      for (let i = 0; i < d.poz.length; i += 3) radky.push(`v ${d.poz[i].toFixed(4)} ${d.poz[i + 1].toFixed(4)} ${d.poz[i + 2].toFixed(4)}`);
      for (let i = 0; i < d.idx.length; i += 3) radky.push(`f ${d.idx[i] + 1 + off} ${d.idx[i + 1] + 1 + off} ${d.idx[i + 2] + 1 + off}`);
      off += d.poz.length / 3;
    }
    return radky.join('\n') + '\n';
  }
  function exportujSklad(druh) {
    if (druh === 'stl') { app.stahni(KRAB.stlBinarni(tiskDily(), 'vykrajovatka - sada'), app.jmeno('.stl'), 'model/stl'); Dialog.info('STL uloženo – všechny díly vedle sebe, límcem na podložce.'); }
    else if (druh === '3mf') app.stahni(soubor3mfSkladu(), app.jmeno('.3mf'), 'model/3mf');
    else if (druh === 'obj') { app.stahni(objSkladu(), app.jmeno('.obj'), 'text/plain'); Dialog.info('OBJ uloženo.'); }
    else if (druh === 'zip') {
      app.stahni(KRAB.zip(vysS.dily.map(d => ({ name: jmenoDilu(d, 'stl'), data: KRAB.stlBinarni(G3D.tiskoveRozlozeni([d], 1), 'vykrajovatka - ' + slug(d.nazev)) }))), app.jmeno('_dily.zip'), 'application/zip');
    } else app.stahni(svgSkladu(), app.jmeno('_vyrezy.svg'), 'image/svg+xml');
  }
  $('btnZip').addEventListener('click', () => { if (lzeExport()) exportujSklad('zip'); });
  function nactiPismo() {
    if (window.FONTY_JS && window.FONTY_JS['LiberationSans-Regular.ttf']) return Promise.resolve(window.FONTY_JS['LiberationSans-Regular.ttf']);
    return new Promise(ok => {
      const s = document.createElement('script'); s.src = 'stitky_panely/fonty/LiberationSans-Regular.ttf.js';
      s.onload = () => ok((window.FONTY_JS || {})['LiberationSans-Regular.ttf'] || null);
      s.onerror = () => ok(null);
      document.head.appendChild(s);
    });
  }
  async function navodPdf() {
    if (!lzeExport()) return;
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const strany = CC_SKLAD.navodStranky(vysS, app.p, tr);
      const doc = PANTO_SAB.pdfStranky(window.jspdf.jsPDF, strany, { pismo, nazev: app.p.nazev || CC_SKLAD.popis(app.p).replace(/^\S+\s/, '') });
      app.stahni(doc.output('blob'), app.jmeno('_navod.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  $('btnNavodPdf').addEventListener('click', navodPdf);
  $('btnNavodPdf2').addEventListener('click', navodPdf);

  /* ---------- start ---------- */
  postavNabidku();
  app.start();
  setTimeout(nakresliNahledy, 60);
  window.CC_UI = { get p() { return app.p; }, get vys() { return vys; }, get vysS() { return vysS; }, get animT() { return animT; }, get pohledS() { return pohledS; }, nastav, prepocitej, nahled, app, prepniNahled, nastavAnimaci };
})();
