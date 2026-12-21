/* Plnička kapslí – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro plničku zvláštní: velikost a počet (dlaždice), viditelnost polí, schéma otvoru, souhrny,
   výsledky, výpočet dávky, kalibrace s „Nejlépe sedí č.“ → Použít, kusovník, výkres, export). Náhled = KNOF_NAHLED.
   Režimy náhledu: sestava (díly rozložené nad sebou, s těly kapslí), tisk (na podložce), kalibrace (vzorky). */
/* global I18N, PLKA, PLKA_STAVBA, PLKA_VYK, KNOF_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = PLKA.fmt, N = PLKA.NAZVY;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const tr = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  let p, o = null, wasm = null, model = null, chybaStavby = '', chybaJadra = '';
  const stavZobr = { rezim: 'sestava', kontext: true };
  const nejlepe = {};   // vybraná čísla kalibrace podle řady (jen v prohlížeči)
  const nahled = KNOF_NAHLED.vytvorNahled($('platno'), { drzPohled: true });
  const POCTY = [24, 50, 100];

  const app = G3D.aplikace({
    typ: 'plnicka_kapsli', nazev: 'Plnička kapslí', klic: 'webapp_plnicka_kapsli', soubor: 'plnicka',
    normalizuj: PLKA.normalizuj, vychozi: () => PLKA.predvolba('0_50'),
    ulozProjekt: PLKA.ulozProjekt, nactiProjekt: PLKA.nactiProjekt, popis: PLKA.popis,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Plnička kapslí'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', t: 'tKontext' },
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  const moznosti = (sel, obj) => { sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join(''); };
  moznosti($('f_material'), Object.fromEntries(Object.entries(PLKA.MATERIALY).map(([k, m]) => [k, m.nazev])));
  $('f_prasek').innerHTML = PLKA.PRASKY.map(x => `<option value="${x.id}">${esc(x.nazev)} – ${fmt(x.hustota, 2)} g/ml</option>`).join('')
    + '<option value="vlastni">vlastní (změřená) hustota</option>';
  $('velDatum').textContent = `Typické rozměry (${PLKA.AKTUALIZACE}) – výrobci se liší o desetiny milimetru, změřte své kapsle posuvkou.`;
  // dlaždice velikostí
  $('paletaVelikosti').innerHTML = PLKA.VELIKOSTI.map(v => `<button type="button" data-dlazdice="${v.id}" aria-pressed="false" title="Tělo Ø ${fmt(v.telo, 2)} mm, zavřená ${fmt(v.Lz, 1)} mm">`
    + `<span>${v.id}</span><span>${fmt(v.ml, 2)} ml</span></button>`).join('')
    + '<button type="button" data-dlazdice="vlastni" aria-pressed="false" title="Vlastní rozměry z posuvky (oddíl Rozměry kapsle)"><span>✎</span><span>vlastní</span></button>';
  document.querySelectorAll('#paletaVelikosti button').forEach(b => b.addEventListener('click', () => {
    const id = b.dataset.dlazdice;
    if (id === 'vlastni') {
      app.zmen(q => { q.velikost = 'vlastni'; });
      const d = document.querySelector('[data-oddil="kapsle"]'); if (d) d.open = true;
      $('f_kt').focus();
    } else app.zmen(q => { q.velikost = id; q.kapsle = PLKA.kapsleZTabulky(id, q.kapsle.stena); });
    app.naplnFormular();
    if (stavZobr.rezim === 'kalibrace') nastavRezim('sestava');
  }));
  document.querySelectorAll('#paletaPoctu button').forEach(b => b.addEventListener('click', () => {
    const n = b.dataset.pocet;
    if (n === 'vlastni') {
      const d = document.querySelector('[data-oddil="mrizka"]'); if (d) d.open = true;
      (app.p.mrizka.rezim === 'rady' ? $('f_mra') : $('f_mp')).focus();
      return;
    }
    app.zmen(q => { q.mrizka.rezim = 'pocet'; q.mrizka.pocet = Number(n); });
    app.naplnFormular();
  }));
  // prášek z tabulky → sypná hustota; ručně zadaná hustota → „vlastní“
  $('f_prasek').addEventListener('change', () => setTimeout(() => {
    const x = PLKA.PRASKY.find(r => r.id === app.p.vypocet.prasek);
    if (x && Math.abs(x.hustota - app.p.vypocet.hustota) > 1e-6) { app.zmen(q => { q.vypocet.hustota = x.hustota; }, true); app.naplnFormular(); }
  }, 0));
  $('f_hus').addEventListener('change', () => setTimeout(() => {
    const x = PLKA.PRASKY.find(r => r.id === app.p.vypocet.prasek);
    if (x && Math.abs(x.hustota - app.p.vypocet.hustota) > 1e-6) { app.zmen(q => { q.vypocet.prasek = 'vlastni'; }, true); app.naplnFormular(); }
  }, 0));

  function viditelnost() {
    p = app.p;
    o = PLKA.odvozene(p);
    document.querySelectorAll('[data-zadani],[data-doraz],[data-vana],[data-pech],[data-lis],[data-sterka],[data-text]').forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.zadani && d.zadani !== p.mrizka.rezim) vid = false;
      if (d.doraz && d.doraz !== p.telo.doraz) vid = false;
      if (d.vana && !p.vana.pouzit) vid = false;
      if (d.pech && !p.pech.pouzit) vid = false;
      if (d.lis && !p.lis.pouzit) vid = false;
      if (d.sterka && !p.sterka.pouzit) vid = false;
      if (d.text && !p.text.pouzit) vid = false;
      el.hidden = !vid;
    });
    const vel = PLKA.velikostZRozmeru(p.kapsle) || 'vlastni';
    document.querySelectorAll('#paletaVelikosti button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === vel)));
    const pc = p.mrizka.rezim === 'pocet' && POCTY.includes(p.mrizka.pocet) ? String(p.mrizka.pocet) : 'vlastni';
    document.querySelectorAll('#paletaPoctu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.pocet === pc)));
    $('lDno').textContent = o.zuzeni ? 'Dno pod zúžením' : 'Deska pod špičkou těla';
    $('napMrizka').textContent = p.mrizka.roztec > 0
      ? `${o.N} otvorů v mřížce ${o.rady} × ${o.sloupce}, rozteč ${fmt(o.a, 1)} mm, stěna mezi otvory ${fmt(o.stena, 2)} mm. Deska ${fmt(o.W, 0)} × ${fmt(o.D, 0)} mm.`
      : `${o.N} otvorů v mřížce ${o.rady} × ${o.sloupce}, rozteč ${fmt(o.a, 1)} mm (automaticky), stěna mezi otvory ${fmt(o.stena, 2)} mm. Deska ${fmt(o.W, 0)} × ${fmt(o.D, 0)} mm.`;
    $('napTela').textContent = o.zuzeni
      ? `Otvor Ø ${fmt(o.Dw, 2)} mm, dole zúžení Ø ${fmt(o.Dn, 2)} mm – dno těla na něm sedí tak, že okraj těla lícuje s plochou desky (${fmt(o.Zl, 2)} mm nad spodkem). Zúžením projdou kolíky zavíracího lisu.`
      : `Průchozí otvor Ø ${fmt(o.Dw, 2)} mm; výměnná podložka s podpěrami Ø ${fmt(o.Dl, 2)} × ${fmt(o.Hpod, 2)} mm drží těla tak, aby okraj lícoval s plochou (${fmt(o.Zl, 2)} mm). Jiná délka těl = jen nová podložka.`;
    $('napVicka').textContent = p.vicka.vytlacovaci
      ? `Otvor Ø ${fmt(o.Dv, 2)} × ${fmt(o.hc, 2)} mm, deska víček ${fmt(o.Hv, 1)} mm, nad každým víčkem průchozí otvor Ø ${fmt(o.Dvent, 1)} mm. Tiskne se obráceně – otvory nahoru.`
      : `Otvor Ø ${fmt(o.Dv, 2)} × ${fmt(o.hc, 2)} mm, deska víček ${fmt(o.Hv, 1)} mm. Tiskne se obráceně – otvory nahoru.`;
    $('napKoliky').textContent = p.koliky.pocet === 2
      ? `Dva kolíky úhlopříčně, Ø ${fmt(o.dk[0], 1)} a ${fmt(o.dk[1], 1)} mm – desku víček ani pěchovadlo nejde nasadit obráceně.`
      : `Čtyři kolíky Ø ${fmt(o.dk[0], 1)} mm v rozích – deska jde nasadit oběma směry, otvory jsou souměrné.`;
    $('napPech').textContent = p.pech.pouzit ? `Kolíky Ø ${fmt(o.Dp, 2)} mm (vnitřek těla Ø ${fmt(p.kapsle.telo - 2 * p.kapsle.stena, 2)} − vůle), ${fmt(o.Lp, 1)} mm pod deskou; deska dosedne na okraj vany a kolíky zajedou ${fmt(p.pech.hloubka, 1)} mm pod okraj těla.` : '';
    $('napLis').textContent = !p.lis.pouzit ? 'Bez lisu zavíráte kapsle ručně – víčko je širší než otvor těla, deska víček sama těla nezvedne.'
      : o.zuzeni ? `Kolíky Ø ${fmt(o.Dl, 2)} × ${fmt(o.Hl, 2)} mm projdou zúžením a zvednou těla o ${fmt(o.zdvih, 2)} mm do víček (zavřená délka ${fmt(p.kapsle.delkaZavrene, 1)} mm).`
        : `Kolíky Ø ${fmt(o.Dl, 2)} × ${fmt(o.Hl, 2)} mm místo podložky zvednou těla o ${fmt(o.zdvih, 2)} mm do víček.`;
    const tx = PLKA.textPro(p, 'deska_tel');
    $('napText').textContent = !p.text.pouzit ? '' : `Vzadu na deskách: „${tx.obsah}“ (+ TELA / VICKA). Místo ${fmt(Math.max(0, tx.mista), 0)} mm, prázdné = velikost kapsle. Velká písmena bez diakritiky a číslice.`;
    kresliOtvor();
  }
  /** Schéma: řez jedním otvorem desky těl s tělem kapsle (měřítko 1:1 v obou osách). */
  function kresliOtvor() {
    const sv = $('otvorSchema'), k = p.kapsle, H = o.Zl;
    const s = Math.min(96 / H, 8), cx = 110, z0 = 112, n = x => x.toFixed(1);
    const X = x => cx + x * s, Z = z => z0 - z * s;
    const rw = o.Dw / 2, rn = o.zuzeni ? o.Dn / 2 : rw, sir = Math.max(rw + 6, 12), dno = o.zuzeni ? p.telo.dno : 0;
    // deska: dva bloky po stranách otvoru (zúžení dole)
    const blok = sg => {
      const pts = [[sg * sir, 0], [sg * sir, H], [sg * rw, H], [sg * rw, dno], [sg * rn, dno], [sg * rn, 0]];
      return `<polygon class="deska" points="${pts.map(([x, z]) => `${n(X(x))},${n(Z(z))}`).join(' ')}"/>`;
    };
    // tělo kapsle: válec + polokoule dole
    const R = k.telo / 2, zt = o.zt0, zTop = o.Zl;
    const telo = `<path class="telo" d="M${n(X(-R))},${n(Z(zTop))} L${n(X(-R))},${n(Z(zt + R))} A${n(R * s)},${n(R * s)} 0 0 0 ${n(X(R))},${n(Z(zt + R))} L${n(X(R))},${n(Z(zTop))} Z"/>`;
    let pod = '';
    if (!o.zuzeni) pod = `<rect class="deska" x="${n(X(-o.Dl / 2))}" y="${n(Z(o.zt0 + o.dp))}" width="${n(o.Dl * s)}" height="${n(Math.max(0, z0 + 6 - Z(o.zt0 + o.dp)))}"/>`;
    const tx = X(sir) + 8;
    sv.innerHTML = blok(-1) + blok(1) + pod + telo
      + `<line class="licova" x1="${n(X(-sir) - 4)}" y1="${n(Z(H))}" x2="${n(X(sir) + 4)}" y2="${n(Z(H))}"/>`
      + `<text x="${n(tx)}" y="${n(Z(H) + 3)}">${esc(tr('okraj těla = plocha'))}</text>`
      + `<text x="${n(tx)}" y="${n(Z(H * 0.55))}">${esc(`${tr('otvor')} Ø ${fmt(o.Dw, 2)} mm`)}</text>`
      + (o.zuzeni ? `<text x="${n(tx)}" y="${n(Z(dno / 2) + 3)}">${esc(`${tr('zúžení')} Ø ${fmt(o.Dn, 2)} mm`)}</text>`
        : `<text x="${n(tx)}" y="${n(Z(0) + 3)}">${esc(`${tr('podpěra podložky')} Ø ${fmt(o.Dl, 2)} mm`)}</text>`);
  }

  /* ---------- přepočet ---------- */
  function prepocitej() {
    p = app.p;
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = PLKA.kontroly(p);
    o = PLKA.odvozene(p);
    model = null; chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    if (wasm) {
      try {
        model = PLKA.postav(wasm, p, { kalibrace: stavZobr.rezim === 'kalibrace' });
        H = H.concat(PLKA_STAVBA.kontrolyModelu(p, model));
      } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby: chyby ? '' : chybaStavby, boxy: ['boxKapsle', 'boxDesky'] });
    souhrny(); vypisVysledky(); vypisDavku(); vypisKalibraci(); vypisTisk(); vypisKusovnik(); exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }

  /* ---------- souhrny a výsledky ---------- */
  function souhrny() {
    const k = p.kapsle, vel = PLKA.velikostZRozmeru(k);
    TrubkyGui.souhrn('sKapsle', `${vel ? tr('vel.') + ' ' + vel : tr('vlastní')} · Ø ${fmt(k.telo, 2)} × ${fmt(k.delkaZavrene, 1)} mm`, true);
    TrubkyGui.souhrn('sMrizka', `${o.N} ${tr('ks')} · ${o.rady} × ${o.sloupce} · ${fmt(o.a, 1)} mm`, true);
    TrubkyGui.souhrn('sTela', `Ø ${fmt(o.Dw, 2)} · ${tr(N.doraz[p.telo.doraz])}`, true);
    TrubkyGui.souhrn('sVicka', `Ø ${fmt(o.Dv, 2)} × ${fmt(o.hc, 1)} mm`, true);
    TrubkyGui.souhrn('sVana', p.vana.pouzit ? `${fmt(p.vana.vyska, 1)} mm · ${tr(N.vylevka[p.vana.vylevka])}` : tr('bez vany'), p.vana.pouzit);
    TrubkyGui.souhrn('sKoliky', `${p.koliky.pocet} × Ø ${fmt(p.koliky.prumer, 1)} mm`, true);
    TrubkyGui.souhrn('sPech', p.pech.pouzit ? `Ø ${fmt(o.Dp, 2)} · ${fmt(p.pech.hloubka, 1)} mm` : tr('ne'), p.pech.pouzit);
    TrubkyGui.souhrn('sLis', p.lis.pouzit ? `${tr('zdvih')} ${fmt(o.zdvih, 1)} mm` : tr('ne'), p.lis.pouzit);
    TrubkyGui.souhrn('sSterka', p.sterka.pouzit ? `${fmt(o.sterkaL, 0)} × ${fmt(o.sterkaW, 0)} mm` : tr('ne'), p.sterka.pouzit);
    TrubkyGui.souhrn('sHrany', `R ${fmt(o.zaobleni, 1)} · ${fmt(p.hrany.horni, 1)} / ${fmt(p.hrany.dolni, 1)} mm`, p.hrany.zaobleni > 0 || p.hrany.horni > 0);
    TrubkyGui.souhrn('sText', p.text.pouzit ? `„${PLKA.stitek(p)}“` : tr('bez nápisu'), p.text.pouzit);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  const cas = m => (m < 60 ? m + ' min' : fmt(m / 60, 1) + ' h');
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d'), k = p.kapsle, vel = PLKA.velikostZRozmeru(k), dv = PLKA.davka(p);
    let h = box('Kapsle', vel ? `velikost ${vel}` : 'vlastní', `tělo Ø ${fmt(k.telo, 2)}, víčko Ø ${fmt(k.vicko, 2)}, zavřená ${fmt(k.delkaZavrene, 1)} mm`);
    h += box('Počet', `${o.N} kapslí`, `${o.rady} × ${o.sloupce}, ${N.usporadani[p.mrizka.usporadani]}, rozteč ${fmt(o.a, 1)} mm`);
    h += box('Otvory těl', `Ø ${fmt(o.Dw, 2)} mm`, o.zuzeni ? `zúžení Ø ${fmt(o.Dn, 2)} mm, okraj lícuje (${fmt(o.Zl, 2)} mm)` : `průchozí, podložka ${fmt(o.Hpod, 2)} mm`);
    h += box('Otvory víček', `Ø ${fmt(o.Dv, 2)} mm`, `hloubka ${fmt(o.hc, 2)} mm`);
    h += box('Deska', `${fmt(o.W, 0)} × ${fmt(o.D, 0)} mm`, `podložka ${fmt(p.tisk.podlozkaX, 0)} × ${fmt(p.tisk.podlozkaY, 0)} mm`, o.vejde ? '' : 'chyba-t');
    if (p.lis.pouzit) h += box('Zavírací lis', `zdvih ${fmt(o.zdvih, 2)} mm`, `kolíky Ø ${fmt(o.Dl, 2)} × ${fmt(o.Hl, 1)} mm`);
    h += box('Náplň kapsle', `≈ ${fmt(dv.mg, 0)} mg`, `${PLKA.fmt(p.vypocet.hustota, 2)} g/ml × ${fmt(p.vypocet.pechovani, 2)} – orientačně, vážit`);
    if (model) {
      const mat = PLKA.MATERIALY[p.tisk.material];
      const V = model.dily.reduce((s, d) => s + d.objem, 0) * p.tisk.sady, od = PLKA.odhadSlicer(model.dily, p);
      h += box('Objem', `${fmt(V / 1000, 1)} cm³`, `dílů: ${model.dily.length * p.tisk.sady}`);
      h += box('Hmotnost', `${fmt(od.g, 0)} g`, `${mat.nazev}, výplň ${fmt(p.tisk.vypln, 0)} % · plný ${fmt(od.gPlny, 0)} g`);
      h += box('Filament', `${fmt(od.metru, 1)} m`, 'průměr 1,75 mm');
      h += box('Doba tisku', `≈ ${cas(od.minut)}`, 'hrubý odhad');
    } else h += box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', esc(chybaStavby));
    el.innerHTML = h;
    karta.innerHTML = `<div class="titul">${esc(vel ? `${tr('Velikost')} ${vel}` : tr('Vlastní kapsle'))} · ${o.N} ${esc(tr('kapslí'))}</div>`
      + `<span>${esc(tr('deska'))}</span> <b>${fmt(o.W, 0)} × ${fmt(o.D, 0)}</b> mm<br><span>${esc(tr('otvor'))}</span> <b>Ø ${fmt(o.Dw, 2)}</b> mm · <span>${esc(tr('náplň'))}</span> <b>≈ ${fmt(dv.mg, 0)}</b> mg`;
    if (model) {
      const kont = model.dily.concat(model.kalibrace).map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx), r: G3D.rozborTisku(d, p.tisk.uhel) }));
      $('vSit').innerHTML = kont.map(({ d, k: s, r }) => box(d.nazev, s.uzavrena && d.teles === 1 ? '✔ těsná síť' : '✖ netěsná', `${s.trojuhelniku} trojúhelníků · převis ${fmt(r.previs, 1)} mm² · na podložce ${fmt(PLKA_STAVBA.plochaNaPodlozce(d), 0)} mm²`, s.uzavrena && d.teles === 1 && r.previs < 1 ? 'ok-t' : 'chyba-t')).join('')
        + box('Stavba', `${model.cas} ms`, 'manifold-3d');
    } else $('vSit').innerHTML = '';
  }
  function vypisDavku() {
    const d = PLKA.davka(p), v = p.vypocet, k = p.kapsle;
    let h = box('Náplň jedné kapsle', `≈ ${fmt(d.mg, 0)} mg`, `objem ${fmt(k.objem, 2)} ml · volně nasypáno ${fmt(d.mgVolne, 0)} mg`);
    h += box('Z vašeho prášku', `≈ ${d.kapsli} kapslí`, `${fmt(v.hmotnost, 0)} g, ztráty ${fmt(v.ztraty, 0)} % · ${fmt(d.desek, 1)} × deska`);
    h += box('Na jednu desku', `≈ ${fmt(d.naDesku, 1)} g`, `${o.N} kapslí včetně ztrát`);
    if (v.davka > 0) {
      h += box('Na dávku ' + fmt(v.davka, 0) + ' mg', (n => (n === 1 ? '1 kapsle' : n < 5 ? `${n} kapsle` : `${n} kapslí`))(d.kapsliNaDavku), d.doporucena ? `do jedné se vejde od velikosti ${d.doporucena}` : 'nevejde se ani do 000',
        d.kapsliNaDavku > 1 ? 'mez-t' : 'ok-t');
      h += box('Potřebná hustota', `${fmt(d.hustotaPotreba, 2)} g/ml`, 'aby dávka byla v jedné kapsli této velikosti');
    }
    $('vDavka').innerHTML = h;
    const vel = PLKA.velikostZRozmeru(k);
    $('tabDavka').innerHTML = `<thead><tr><th>${esc(tr('Velikost'))}</th><th class="c">${esc(tr('Objem'))}</th><th class="c">${esc(tr('Náplň'))}</th><th class="c">${esc(tr('Na desku'))}</th></tr></thead><tbody>`
      + d.tabulka.map(x => `<tr${x.id === vel ? ' class="aktivni"' : ''}><td>${x.id}${x.id === vel ? ' ◂' : ''}</td><td class="c">${fmt(x.ml, 2)} ml</td><td class="c">${fmt(x.mg, 0)} mg</td><td class="c">${fmt(x.mg * o.N / 1000, 1)} g</td></tr>`).join('')
      + '</tbody>';
  }

  /* ---------- kalibrace ---------- */
  function vypisKalibraci() {
    const R = PLKA.kalibrace(p), el = $('kalRady');
    el.innerHTML = R.map(r => {
      const nej = nejlepe[r.id] || 0;
      const akt = PLKA.vezmi(p, r.pole);
      const nove = nej ? fmt(r.hodnoty[nej - 1], 2) : '', ted = fmt(akt, 2);
      const stav = nej ? `nyní vůle ${ted} mm → ${nove} mm` : `nyní vůle ${ted} mm`;
      return `<div class="kal-rada" data-rada="${r.id}"><h4>${esc(tr(r.nazev))}</h4><div class="napoveda">${esc(tr(r.navod))}</div>`
        + `<div class="hodnoty">${r.hodnoty.map((x, i) => `<span class="${nej === i + 1 ? 'vybrano' : ''}">${i + 1}: ${fmt(x, 2)}</span>`).join('')}<span>${esc(tr(r.jednotka))}</span></div>`
        + `<div class="radek"><label>${esc(tr('Nejlépe sedí č.'))} <select data-kalr="${r.id}" aria-label="${esc(tr('Nejlépe sedí'))} – ${esc(tr(r.nazev))}"><option value="0">–</option>${r.hodnoty.map((_, i) => `<option value="${i + 1}"${nej === i + 1 ? ' selected' : ''}>${i + 1}</option>`).join('')}</select></label>`
        + `<button type="button" class="tl" data-kalp="${r.id}"${nej ? '' : ' disabled'}>✔ ${esc(tr('Použít'))}</button><span class="napoveda">${esc(tr(stav))}</span></div></div>`;
    }).join('');
    el.querySelectorAll('[data-kalr]').forEach(s => s.addEventListener('change', () => { nejlepe[s.dataset.kalr] = Number(s.value); vypisKalibraci(); }));
    el.querySelectorAll('[data-kalp]').forEach(b => b.addEventListener('click', () => {
      const r = PLKA.kalibrace(app.p).find(x => x.id === b.dataset.kalp), i = nejlepe[r.id];
      if (!i) return;
      const h = r.hodnoty[i - 1];
      app.zmen(q => PLKA.poloz(q, r.pole, h));
      nejlepe[r.id] = 3;   // nová řada je vystředěná kolem použité hodnoty
      app.naplnFormular();
      Dialog.info(`Nastavena vůle ${fmt(h, 2)} mm (vzorek č. ${i}). Vrátíte ji tlačítkem Zpět.`);
    }));
  }

  function vypisTisk() {
    const mat = PLKA.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, 'PETG snese i líh; PLA tužší, nesmí do myčky');
    h += box('Deska na podložce', `${fmt(o.W, 0)} × ${fmt(o.D, 0)} mm`, o.vejde ? `vejde se na ${fmt(p.tisk.podlozkaX, 0)} × ${fmt(p.tisk.podlozkaY, 0)} mm` : 'nevejde se – viz Kontrola', o.vejde ? 'ok-t' : 'chyba-t');
    if (model) {
      const pr = model.dily.map(d => G3D.rozborTisku(d, p.tisk.uhel)), prev = pr.reduce((s, x) => s + x.previs, 0), most = pr.reduce((s, x) => s + x.most, 0);
      h += box('Převisy', prev < 1 ? 'žádné' : `${fmt(prev, 0)} mm²`, most > 1 ? `nad ${fmt(p.tisk.uhel, 0)}° od svislice, mosty ${fmt(most, 0)} mm²` : `nad ${fmt(p.tisk.uhel, 0)}° od svislice`, prev < 1 ? 'ok-t' : 'mez-t');
      h += box('Dílů v sadě', String(model.dily.length), p.tisk.sady > 1 ? `${p.tisk.sady} sady = ${model.dily.length * p.tisk.sady} dílů` : 'každý leží plochou');
    }
    h += box('Doporučení', '3 perimetry', 'vrstva 0,2 mm, ironing horní plochy');
    $('vTisk').innerHTML = h;
    $('napTisk').textContent = 'Deska těl a zavírací lis se tisknou, jak leží (kolíky svisle nahoru); deska víček a pěchovadlo obráceně – rovnou horní plochou na podložce, otvory a kolíky nahoru. Zúžení otvorů těl je dole a jeho hrana míří nahoru, takže nic nepřevisá. Velkou desku nechte po tisku vychladnout na podložce, ať se neprohne.';
  }
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = PLKA.kusovnik(p, model);
    $('kusovnik').innerHTML = `<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Rozměr</th><th>Pozn.</th></tr></thead><tbody>`
      + r.map(x => {
        let roz = '';
        if (x.d) { const b = G3D.obal(x.d.poz); roz = `${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}`; }
        return `<tr class="${x.druh}"><td>${x.druh === 'tisk' ? '🖨 ' : '🛒 '}${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${roz}</td><td>${esc(x.pozn)}</td></tr>`;
      }).join('') + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl (rozměr v tiskové poloze), 🛒 = nakupovaná položka.</p>';
  }

  /* ---------- náhled ---------- */
  const kusy = () => G3D.tiskoveRozlozeni(model.dily, app.p.tisk.sady, 6, app.p.tisk.podlozkaX);
  function zajistiKalibraci() {
    if (model && !model.kalibrace.length) {
      try { model.kalibrace = PLKA.postav(wasm, app.p, { kalibrace: true }).kalibrace; } catch (e) { Dialog.chyba('Kalibrační vzorky nelze sestavit: ' + (e && e.message || e)); return false; }
    }
    return !!model;
  }
  function zobraz(novyPohled) {
    document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim;
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(model.kalibrace.length ? G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 200) : null, { tisk: true, novyPohled, uhel: p.tisk.uhel });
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
  TrubkyGui.pripoj({ klic: 'webapp_plnicka_kapsli_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of PLKA.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = PLKA.predvolba(v.id), a = app.p;
        q.tisk = PLKA.kopie(a.tisk); q.vypocet = PLKA.kopie(a.vypocet);   // tiskárna a výpočet dávky zůstávají uživatelovy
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
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'plnicka kapsli - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Plnička kapslí'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2) return;
    for (const d of model.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">jen tento díl</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni([d], app.p.tisk.sady, 6, app.p.tisk.podlozkaX), 'plnicka kapsli - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  function exportKalibrace() {
    if (!lzeExport() || !zajistiKalibraci()) return;
    app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.kalibrace, 1, 8, 200), 'plnicka kapsli - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
  }
  $('btnKalibrace').addEventListener('click', exportKalibrace);
  $('btnKalibrace2').addEventListener('click', exportKalibrace);

  /* ---------- výkres ---------- */
  function vykresTed() {
    const d = new Date(), mat = PLKA.MATERIALY[app.p.tisk.material];
    let pohledy = [];
    if (wasm) { try { pohledy = PLKA.postav(wasm, app.p, { pohledy: true }).pohledy; } catch (e) { /* výkres bez pohledů */ } }
    const kus = model ? PLKA.kusovnik(app.p, model).map(x => [x.nazev, x.ks, x.pozn]) : [];
    const g = model ? PLKA.odhadSlicer(model.dily, Object.assign({}, app.p, { tisk: Object.assign({}, app.p.tisk, { sady: 1 }) })).g : 0;
    return PLKA_VYK.vykres(app.p, PLKA.odvozene(app.p), { datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, pohledy, kusovnik: kus, hmotnost: g, material: mat.nazev });
  }
  function kresliVykres() { $('vykresNahled').innerHTML = PLKA_VYK.svg(vykresTed()); }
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
      const doc = PLKA_VYK.pdf(window.jspdf.jsPDF, vykresTed(), { pismo, nazev: app.p.nazev || 'Plnička kapslí' });
      app.stahni(doc.output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => app.stahni(PLKA_VYK.svg(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml');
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
  window.PLKA_UI = { get p() { return app.p; }, get model() { return model; }, prepocitej, nahled, app, nastavRezim, vykresTed };
})();
