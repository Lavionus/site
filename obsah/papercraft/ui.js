/* ============================================================
   papercraft/ui.js – rozhraní rozkladače papírových modelů.
   Stav: nastavení + ruční úpravy (ops rozpojit/spojit, strany chlopní,
   umístění dílů) s historií zpět/znovu; poslední stav v localStorage
   (webapp_papercraft_stav), načtený model v IndexedDB (webapp_papercraft).
   ============================================================ */
(function () {
  'use strict';
  const J = window.PAPERCRAFT, V = window.PAPERCRAFT_VYSTUP;
  const $ = id => document.getElementById(id);
  const tt = (s, p) => (window.I18N && I18N.t) ? I18N.t(s, p) : V.dosad(s, p);
  const KLIC_STAV = 'webapp_papercraft_stav';
  const DB_NAZEV = 'webapp_papercraft';
  const desetinne = x => (window.I18N && I18N.cislo) ? I18N.cislo(Math.round(x * 100) / 100, { maximumFractionDigits: 2 }) : String(Math.round(x * 100) / 100).replace('.', ',');

  const VYCHOZI = {
    velikost: 80, pctBase: 80, zjednoduseni: 100,
    chlopne: true, chlopenH: 7, chlopenTvar: 'lichobeznik', chlopenUhel: 45, chlopenStrana: 'auto',
    cisla: true, cile: true, cislaChlopni: true, poradi: true, prahPlochy: 0.5, uhlyOhybu: false, ohybCary: 'plne',
    format: 'A4', orient: 'P', okraj: 10, otacet: true, gramaz: 160, vypln: 'zadna', navodPdf: true,
    ukazat3d: true, ukazatNavod: true, barvy3d: 'dily', zoomStran: 100,
  };
  // prvek formuláře → klíč nastavení (b = zaškrtávátko, n = číslo, s = text)
  const POLE = [
    ['tabs', 'chlopne', 'b'], ['tabH', 'chlopenH', 'n'], ['tabTvar', 'chlopenTvar', 's'], ['tabUhel', 'chlopenUhel', 'n'], ['tabStrana', 'chlopenStrana', 's'],
    ['prahPlochy', 'prahPlochy', 'n'], ['ohybCary', 'ohybCary', 's'], ['uhlyOhybu', 'uhlyOhybu', 'b'], ['numbers', 'cisla', 'b'], ['targets', 'cile', 'b'], ['cislaChlopni', 'cislaChlopni', 'b'], ['poradi', 'poradi', 'b'],
    ['format', 'format', 's'], ['orient', 'orient', 's'], ['okraj', 'okraj', 'n'], ['otacet', 'otacet', 'b'], ['gramaz', 'gramaz', 'n'], ['vypln', 'vypln', 's'],
    ['navodPdf', 'navodPdf', 'b'], ['ukazat3d', 'ukazat3d', 'b'], ['ukazatNavod', 'ukazatNavod', 'b'], ['barvy3d', 'barvy3d', 's'], ['zoomStran', 'zoomStran', 'n'],
  ];
  const PAPIR = new Set(['format', 'orient', 'okraj']);
  // názvy ukázek (jméno modelu jde do PDF a projektu – v jazyce rozhraní)
  const NAZVY_UKAZEK = {
    krychle: () => tt('Krychle'), jehlan: () => tt('Jehlan'), domek: () => tt('Domek'), diamant: () => tt('Diamant'),
    dvacetisten: () => tt('Dvacetistěn'), koule: () => tt('Koule (320 stěn)'), torus: () => tt('Torus (360 stěn)'),
  };

  let nast = Object.assign({}, VYCHOZI);
  let zdroj = { typ: 'ukazka', id: 'krychle' };
  let origRaw = null, modelId = 0;
  let upravy = { ops: [], chlopne: {}, umisteni: {} };
  const historie = { zpet: [], znovu: [] };
  let simpCache = { id: -1, r: 1, mesh: null }, mesh = null;
  let zakladCache = { klic: '', st: null }, vyslCache = { klic: '', v: null };
  let vysl = null, pages = null, islandPage = {};
  let vyber = null;   // { typ: 'hrana', e } | { typ: 'dil', klic }

  /* ---------- úložiště ---------- */
  function idb(akce, hodnota) {
    return new Promise(ok => {
      try {
        const rq = indexedDB.open(DB_NAZEV, 1);
        rq.onupgradeneeded = () => rq.result.createObjectStore('data');
        rq.onerror = () => ok(null);
        rq.onsuccess = () => {
          const db = rq.result, tx = db.transaction('data', akce === 'cti' ? 'readonly' : 'readwrite'), s = tx.objectStore('data');
          const r = akce === 'cti' ? s.get('model') : s.put(hodnota, 'model');
          r.onsuccess = () => { ok(akce === 'cti' ? r.result || null : true); };
          r.onerror = () => ok(null);
          tx.oncomplete = () => db.close();
        };
      } catch (e) { ok(null); }
    });
  }
  let casUlozeni = 0;
  function uloz() {
    clearTimeout(casUlozeni);
    casUlozeni = setTimeout(() => {
      try { localStorage.setItem(KLIC_STAV, JSON.stringify({ verze: 1, zdroj, nast, upravy })); } catch (e) { /* plné úložiště */ }
    }, 400);
  }
  function stahni(data, nazev, typ) {
    const blob = data instanceof Blob ? data : new Blob([data], { type: typ });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nazev;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const jmenoSouboru = () => (mesh && mesh.name || 'model').replace(/[^\p{L}\p{N}_-]+/gu, '_');
  function nactiSkript(src) {
    return new Promise((ok, chyba) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => chyba(new Error(src)); document.head.appendChild(s); });
  }

  /* ---------- formulář ↔ nastavení ---------- */
  function doFormulare() {
    for (const [id, k, typ] of POLE) { const el = $(id); if (!el) continue; if (typ === 'b') el.checked = !!nast[k]; else el.value = nast[k]; }
    $('sizeMM').value = nast.velikost; $('sizeMM2').value = nast.velikost;
    $('simplify').value = nast.zjednoduseni; $('simplifyVal').textContent = nast.zjednoduseni + ' %';
    $('zoomVal').textContent = nast.zoomStran + ' %';
    syncPct();
    $('sample').value = zdroj.typ === 'ukazka' ? zdroj.id : '';
  }
  function syncPct() { $('sizePct').value = Math.round((nast.velikost || 0) / (nast.pctBase || 80) * 100); }
  const optJadra = () => ({
    velikost: nast.velikost, chlopne: nast.chlopne, chlopenH: nast.chlopenH, chlopenTvar: nast.chlopenTvar, chlopenUhel: nast.chlopenUhel,
    chlopenStrana: nast.chlopenStrana, cisla: nast.cisla, cile: nast.cile, prahPlochy: nast.prahPlochy, uhlyOhybu: nast.uhlyOhybu,
    ohybCary: nast.ohybCary, otacet: nast.otacet, vypln: nast.vypln, papir: { format: nast.format, orient: nast.orient, okraj: nast.okraj },
  });

  /* ---------- model ---------- */
  function setModel(raw, name, autoSize, z, ponechPct) {
    const r = J.normalizujModel(raw);
    r.name = name;
    if (raw.mtllib) r.mtllib = raw.mtllib;
    if (raw.materialy) r.materialy = raw.materialy;
    origRaw = r; modelId++;
    zdroj = z || zdroj;
    if (autoSize) {
      const md = J.prepMesh(r.verts, r.tris, '').maxDim;
      // soubory bývají v mm → 100 % = skutečná velikost, jinak rozumný default
      nast.velikost = (md >= 10 && md <= 500) ? Math.round(md) : 100;
    }
    if (!ponechPct) nast.pctBase = nast.velikost || 80;
    historie.zpet = []; historie.znovu = [];
    vyber = null;
    doFormulare();
    obnov();
    uloz();
  }
  function rebuildMesh() {
    const r = Math.min(100, Math.max(5, +nast.zjednoduseni || 100)) / 100;
    if (simpCache.id !== modelId || simpCache.r !== r) {
      const vt = r >= 1 ? origRaw : J.simplifyMesh(origRaw.verts, origRaw.tris, r, origRaw.barvy);
      simpCache = { id: modelId, r, mesh: J.prepMesh(vt.verts, vt.tris, origRaw.name, vt.barvy || null) };
    }
    mesh = simpCache.mesh;
  }

  /* ---------- přepočet ---------- */
  function obnov() {
    rebuildMesh();
    if (!mesh) return;
    if (mesh.tris.length > 30000) {
      $('warn').textContent = '⚠ ' + tt('přes 30 000 trojúhelníků – posuň Zjednodušení doleva.');
      $('stats').textContent = `${mesh.name} · ${mesh.tris.length} / ${origRaw.tris.length} trojúhelníků`;
      $('pattern').innerHTML = ''; vysl = null; pages = null;
      n3.nastav({ vysl: null }); n3.prekresli();
      return;
    }
    const opt = J.vychozi(optJadra());
    const kz = [modelId, simpCache.r, opt.velikost, opt.chlopne ? opt.chlopenH : 0, opt.papir.format, opt.papir.orient, opt.papir.okraj].join('|');
    if (zakladCache.klic !== kz) zakladCache = { klic: kz, st: J.rozvin(mesh, opt) };
    const kv = kz + JSON.stringify(opt) + JSON.stringify(upravy.ops) + JSON.stringify(upravy.chlopne);
    if (vyslCache.klic !== kv) vyslCache = { klic: kv, v: J.sestav(mesh, opt, upravy, zakladCache.st) };
    vysl = vyslCache.v;
    rozmistiAVykresli();
  }
  function rozmistiAVykresli() {
    pages = J.rozmisti(vysl, upravy.umisteni);
    islandPage = {};
    pages.forEach((p, pi) => p.placed.forEach(pl => { islandPage[pl.isl.idx] = { page: pi, pl }; }));
    if (vyber && vyber.typ === 'dil' && !vysl.islands.some(i => i.klic === vyber.klic)) vyber = null;
    if (vyber && vyber.typ === 'hrana' && !vysl.hrany.has(vyber.e)) vyber = null;
    vykresliStrih();
    stavovyRadek();
    ukazVyber();
    n3.nastav({ vysl, barvy: nast.barvy3d, vyber: vyber3d() });
    n3.prekresli();
    tlacitkaHistorie();
  }
  function stavovyRadek() {
    const triTxt = mesh.tris.length === origRaw.tris.length
      ? `${vysl.stats.tris} trojúhelníků`
      : `${vysl.stats.tris} / ${origRaw.tris.length} trojúhelníků`;
    $('stats').textContent = `${mesh.name} · ${triTxt} · ${vysl.stats.islands} dílů · ${vysl.stats.cutEdges} spojů · ${pages.length} stran`;
    const w = [];
    if (pages.oversized.length) w.push(tt('díl {i} se nevejde na {f} – zmenši velikost modelu', { i: pages.oversized.map(i => i + 1).join(', '), f: vysl.opt.papir.format }));
    const P = vysl.opt.papir, venku = [];
    for (const p of pages) for (const pl of p.placed) if (pl.rucne) {
      const bb = J.bboxBodu(pl.isl.hull.map(J.transformace(pl)));
      if (bb[0] < P.okraj - 0.01 || bb[1] < P.okraj - 0.01 || bb[2] > P.w - P.okraj + 0.01 || bb[3] > P.h - P.okraj + 0.01) venku.push(pl.isl.idx + 1);
    }
    if (venku.length) w.push(tt('díl {i} přesahuje okraj stránky', { i: venku.join(', ') }));
    if (vysl.stats.kolizeChlopni) w.push(tt('ručně zvolené chlopně se překrývají: {n}', { n: vysl.stats.kolizeChlopni }));
    const neplatne = vysl.hlaseni.length;
    if (neplatne) w.push(tt('{n} ručních úprav hran nešlo použít', { n: neplatne }));
    $('warn').textContent = w.length ? '⚠ ' + w.join(' · ') : '';
    // informace o modelu a papíru v nabídkách
    const s = mesh.size.map(x => desetinne(x)).join(' × ');
    let im = tt('{name}: {n} stěn, rozměr {s} (jednotky souboru).', { name: mesh.name, n: mesh.tris.length, s });
    if (origRaw.otoceno) im += ' ' + tt('Sjednocena orientace {n} stěn.', { n: origRaw.otoceno });
    if (origRaw.barvy) im += ' ' + tt('Model má barvy stěn.');
    else if (origRaw.mtllib) im += ' ' + tt('Barvy: načti spolu s OBJ i soubor {m}.', { m: origRaw.mtllib });
    $('infoModel').textContent = im;
    const d = J.doporuceniPapiru(nast.gramaz, nast.velikost);
    $('infoPapir').textContent = tt('Tloušťka asi {t} mm – {h}. Pro tuto velikost doporučeno {a}–{b} g/m². Listů: {n}, střih celkem {m} m.',
      { t: desetinne(d.tloustka), h: tt(d.hodnoceni), a: d.doporuceno[0], b: d.doporuceno[1], n: pages.length, m: desetinne(vysl.stats.delkaRezu / 1000) });
  }

  /* ---------- střih ---------- */
  function vykresliStrih() {
    const cont = $('pattern'), sc = cont.scrollTop;
    cont.innerHTML = '';
    const P = vysl.opt.papir;
    cont.style.setProperty('--pw', Math.round(P.w / 210 * 620) + 'px');
    cont.style.setProperty('--zoom', nast.zoomStran / 100);
    if (nast.ukazatNavod || nast.navodPdf) cont.appendChild(renderGuide());
    pages.forEach((p, i) => {
      const wrap = document.createElement('div'); wrap.className = 'page-wrap';
      const head = document.createElement('div'); head.className = 'page-head';
      head.innerHTML = `<span>Strana ${i + 1} / ${pages.length}</span><span class="tlacitka"><button class="tl mini" data-svg="${i}">Stáhnout SVG</button><button class="tl mini" data-plotr="${i}" title="SVG pro řezací plotr / laser: vrstvy řez, ohyb hora, ohyb údolí, tisk">✂ Plotr</button></span>`;
      const pg = document.createElement('div'); pg.className = 'page'; pg.dataset.i18n = 'ne';   // texty střihu překládá tt()
      pg.innerHTML = V.svgStrany(vysl, p, i, pages.length, { interaktivni: true, t: tt });
      wrap.appendChild(head); wrap.appendChild(pg); cont.appendChild(wrap);
    });
    $('tiskStrany').textContent = `@page{size:${P.w}mm ${P.h}mm;margin:0}@media print{.page svg{width:${P.w}mm!important;height:${P.h}mm!important}}`;
    cont.scrollTop = sc;
    zvyrazniVyber();
  }

  function renderGuide() {
    const steps = vysl.kroky;
    const el = document.createElement('div'); el.id = 'guide';
    if (!nast.ukazatNavod) el.classList.add('jen-tisk');
    if (!nast.navodPdf) el.classList.add('netisknout');
    const jr = n => `<span class="jref" data-join="${n}">${n}</span>`;
    const pg = i => islandPage[i] ? ` (str. ${islandPage[i].page + 1})` : '';
    const d = J.doporuceniPapiru(nast.gramaz, nast.velikost);
    let h = `<h3>Návod na slepení · ${vysl.stats.islands} dílů</h3>
    <div class="papir" data-i18n="ne">${tt('Papír {g} g/m² (asi {t} mm): {h}. Doporučeno {a}–{b} g/m².', { g: nast.gramaz, t: desetinne(d.tloustka), h: tt(d.hodnoceni), a: d.doporuceno[0], b: d.doporuceno[1] })}
      ${tt('Listů {f}: {n} · střih {m} m · ohybů {o}.', { f: vysl.opt.papir.format, n: pages.length, m: desetinne(vysl.stats.delkaRezu / 1000), o: vysl.stats.ohybu })}</div>
    <details><summary>obecné tipy</summary><ul class="tips">
      <li>Tiskni na tvrdší papír (160–200 g/m²), 100% měřítko bez přizpůsobení stránce.</li>
      <li>Před vystřižením prorýhuj všechny ohybové čáry podle pravítka: <span style="color:#c0392b">─ · ─ hora</span> (ohyb od potisku), <span style="color:#2e6bc4">- - - údolí</span> (ohyb k potisku).</li>
      <li>Stejná čísla patří k sobě; „12→3“ znamená, že spoj 12 se lepí na díl 3.</li>
      <li>Kliknutím na číslo spoje (tady i ve výkresu) se zvýrazní obě jeho poloviny a spoj na 3D náhledu.</li>
      <li>Lepidlo nanášej na chlopeň tence a slabě; drž, dokud nechytne. Poslední spoje dílu zavírej trpělivě.</li>
    </ul></details><ol>`;
    steps.forEach(st => {
      const dil = `<b class="dref" data-dil="${st.isl}">Díl ${st.isl + 1}</b>`;
      if (st.attach === null)
        h += `<li>${dil}${pg(st.isl)}: vystřihni, prorýhuj a ohni${st.intra.length ? `, slep vnitřní spoje ${st.intra.map(jr).join(', ')}` : ''}.</li>`;
      else
        h += `<li>${dil}${pg(st.isl)}: přilep k dílu ${st.attach + 1} spoji ${st.nums.map(jr).join(', ')}${st.intra.length ? `; vnitřní spoje ${st.intra.map(jr).join(', ')}` : ''}.</li>`;
    });
    h += '</ol>';
    el.innerHTML = h;
    return el;
  }

  /* ---------- výběr a zvýraznění ---------- */
  const islPodleKlice = k => vysl && vysl.islands.find(i => i.klic === k);
  function vyber3d() {
    if (!vyber || !vysl) return null;
    if (vyber.typ === 'hrana') return { typ: 'hrana', e: vyber.e };
    const isl = islPodleKlice(vyber.klic);
    return isl ? { typ: 'dil', isl: isl.idx } : null;
  }
  function skupinaDilu(i) { return $('pattern').querySelector(`g.dil[data-isl="${i}"]`); }
  function zvyrazniVyber() {
    const cont = $('pattern');
    cont.querySelectorAll('.join-hl').forEach(el => el.remove());
    cont.querySelectorAll('.join-active').forEach(el => el.classList.remove('join-active'));
    cont.querySelectorAll('.dil.vybrany').forEach(el => el.classList.remove('vybrany'));
    if (!vyber || !vysl) return;
    if (vyber.typ === 'dil') { const isl = islPodleKlice(vyber.klic); const g = isl && skupinaDilu(isl.idx); if (g) g.classList.add('vybrany'); return; }
    const h = vysl.hrany.get(vyber.e);
    if (!h) return;
    const cara = (isl, a, b, ohyb) => {
      const g = skupinaDilu(isl); if (!g) return;
      const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      ln.setAttribute('x1', a[0]); ln.setAttribute('y1', a[1]); ln.setAttribute('x2', b[0]); ln.setAttribute('y2', b[1]);
      ln.setAttribute('class', 'join-hl' + (ohyb ? ' ohyb' : ''));
      g.firstElementChild.appendChild(ln);
    };
    if (h.typ === 'spoj') {
      const j = vysl.joins.find(x => x.num === h.spoj);
      for (const s of j.sides) cara(s.isl, s.a, s.b, false);
      cont.querySelectorAll(`[data-join="${j.num}"]`).forEach(el => el.classList.add('join-active'));
    } else {
      for (const isl of vysl.islands) for (const f of isl.draw.folds) if (f.e === vyber.e && !f.chlopen) cara(isl.idx, f.a, f.b, true);
      for (const isl of vysl.islands) for (const c of isl.draw.cuts) if (c.e === vyber.e) cara(isl.idx, c.a, c.b, false);
    }
  }
  function nastavVyber(cil, posun) {
    if (!cil || !vysl) vyber = null;
    else if (cil.typ === 'hrana') vyber = { typ: 'hrana', e: cil.e };
    else if (cil.typ === 'dil') vyber = { typ: 'dil', klic: vysl.islands[cil.isl].klic };
    zvyrazniVyber();
    ukazVyber();
    n3.nastav({ vyber: vyber3d() }); n3.prekresli();
    if (posun && vyber) posunNaVyber();
  }
  function posunNaVyber() {
    let el = null;
    if (vyber.typ === 'dil') { const isl = islPodleKlice(vyber.klic); el = isl && skupinaDilu(isl.idx); }
    else el = $('pattern').querySelector('.join-hl');
    if (el) el.closest('.page-wrap').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  const str = i => islandPage[i] ? tt(' (str. {n})', { n: islandPage[i].page + 1 }) : '';
  function ukazVyber() {
    const bar = $('vyber'), popis = $('vyberPopis'), akce = $('vyberAkce');
    $('jinfo').textContent = '';
    if (!vyber || !vysl) { bar.hidden = true; return; }
    const tl = (prikaz, text, title) => `<button class="tl mini" data-prikaz="${prikaz}"${title ? ` title="${title}"` : ''}>${text}</button>`;
    let a = '';
    if (vyber.typ === 'hrana') {
      const h = vysl.hrany.get(vyber.e);
      if (!h) { bar.hidden = true; return; }
      if (h.typ === 'spoj') {
        const j = vysl.joins.find(x => x.num === h.spoj);
        const [A, B] = j.sides.map(s => s.isl);
        popis.textContent = tt('Spoj {num}: díl {A}{A2} ↔ díl {B}{B2}', { num: j.num, A: A + 1, A2: str(A), B: B + 1, B2: str(B) });
        a += tl('spojit', '🔗 Spojit', 'Spojit hranu do ohybu (J)');
        if (vysl.opt.chlopne) {
          a += tl('chlopenPrehodit', '⇄ Chlopeň na druhou stranu');
          a += j.rucne === -1 ? tl('chlopenAuto', '↺ Chlopeň automaticky') : tl('chlopenBez', '⊘ Bez chlopně');
          if (j.rucne === 0 || j.rucne === 1) a += tl('chlopenAuto', '↺ Chlopeň automaticky');
        }
      } else if (h.typ === 'ohyb') {
        popis.textContent = (h.druh === 'hora' ? tt('Ohyb dílu {n}: hora {u}°', { n: h.ostrov + 1, u: Math.round(h.uhel) }) : tt('Ohyb dílu {n}: údolí {u}°', { n: h.ostrov + 1, u: Math.round(h.uhel) }))
          + (h.ploche ? ' ' + tt('(plochý, nekreslí se)') : '');
        a += tl('rozpojit', '✂ Rozpojit', 'Rozpojit ohyb na spoj (X)');
      } else popis.textContent = tt('Okraj modelu (hrana bez protějšku)');
    } else {
      const isl = islPodleKlice(vyber.klic);
      if (!isl) { bar.hidden = true; return; }
      const loc = islandPage[isl.idx];
      popis.textContent = tt('Díl {n} · {f} stěn{s}', { n: isl.idx + 1, f: isl.faces.length, s: str(isl.idx) });
      a += tl('otocVlevo', '⟲ 15°', 'Otočit doleva (Shift+R)') + tl('otocVpravo', '⟳ 15°', 'Otočit doprava (R)') + tl('otoc90', '↻ 90°');
      let sel = `<select class="vstup" id="dilStrana" aria-label="Strana dílu" title="Přesunout na stranu">`;
      for (let i = 0; i < pages.length; i++) sel += `<option value="${i}"${loc && loc.page === i ? ' selected' : ''}>str. ${i + 1}</option>`;
      sel += `<option value="${pages.length}">+ nová strana</option></select>`;
      a += sel;
      if (loc && loc.pl.rucne) a += tl('dilAuto', '↺ Automaticky');
    }
    a += tl('zrusitVyber', '✕', 'Zrušit výběr (Esc)');
    akce.innerHTML = a;
    bar.hidden = false;
    const s = $('dilStrana');
    if (s) s.onchange = () => presunNaStranu(+s.value);
  }

  /* ---------- úpravy s historií ---------- */
  function tlacitkaHistorie() {
    $('btnZpet').disabled = !historie.zpet.length;
    $('btnZnovu').disabled = !historie.znovu.length;
  }
  function zmen(fn) {
    historie.zpet.push(JSON.stringify(upravy));
    if (historie.zpet.length > 150) historie.zpet.shift();
    historie.znovu = [];
    fn(upravy);
    obnov(); uloz();
  }
  function krokHistorie(z, na) {
    if (!z.length) return;
    na.push(JSON.stringify(upravy));
    upravy = JSON.parse(z.pop());
    obnov(); uloz();
  }
  const DUVODY = {
    prekryv: 'Spojit nejde – díly by se na papíře překrývaly.',
    'sam-se-sebou': 'Spojit nejde – hrana by spojila díl sám se sebou na jiném místě.',
    orientace: 'Spojit nejde – stěny mají opačnou orientaci.',
    'uz-spoj': 'Hrana už je rozpojená.',
    'uz-ohyb': 'Hrana už je ohyb.',
    okraj: 'Okrajová hrana modelu nemá protějšek.',
  };
  function upravHranu(op, e) {
    const h = vysl && vysl.hrany.get(e);
    if (!h) return;
    if (h.typ === 'okraj') { $('jinfo').textContent = tt(DUVODY.okraj); return; }
    if (op === 'rez' && h.typ !== 'ohyb') { $('jinfo').textContent = tt(DUVODY['uz-spoj']); return; }
    if (op === 'spoj' && h.typ !== 'spoj') { $('jinfo').textContent = tt(DUVODY['uz-ohyb']); return; }
    const pred = vysl.hlaseni.length;
    zmen(u => { u.ops.push({ op, e }); });
    if (vysl.hlaseni.length > pred) {
      const d = vysl.hlaseni[vysl.hlaseni.length - 1].duvod;
      // nepovedená úprava se do historie nepíše
      upravy = JSON.parse(historie.zpet.pop());
      obnov(); uloz();
      $('jinfo').textContent = tt(DUVODY[d] || 'Úprava se nepodařila.');
      return;
    }
    vyber = { typ: 'hrana', e };
    zvyrazniVyber(); ukazVyber(); n3.nastav({ vyber: vyber3d() }); n3.prekresli();
    $('jinfo').textContent = op === 'rez' ? tt('Hrana rozpojena.') : tt('Hrana spojena.');
  }
  function prepniHranu(e) {
    const h = vysl && vysl.hrany.get(e);
    if (h && h.typ === 'ohyb') upravHranu('rez', e);
    else if (h && h.typ === 'spoj') upravHranu('spoj', e);
  }
  function chlopen(jak) {
    if (!vyber || vyber.typ !== 'hrana') return;
    const h = vysl.hrany.get(vyber.e);
    if (!h || h.typ !== 'spoj') return;
    const j = vysl.joins.find(x => x.num === h.spoj), e = vyber.e;
    zmen(u => {
      if (jak === 'auto') delete u.chlopne[e];
      else if (jak === 'bez') u.chlopne[e] = -1;
      else u.chlopne[e] = j.tab >= 0 ? 1 - j.tab : (j.rucne === 0 ? 1 : 0);
    });
  }
  function umisteniDilu(isl) { const loc = islandPage[isl.idx]; return loc ? loc.pl : null; }
  function otocDil(d) {
    const isl = vyber && vyber.typ === 'dil' && islPodleKlice(vyber.klic);
    if (!isl) return;
    const pl = umisteniDilu(isl), s = islandPage[isl.idx].page;
    const bb = J.bboxBodu(isl.hull.map(J.transformace(pl)));
    const nu = ((pl.u + d) % 360 + 360) % 360;
    const b2 = J.bboxBodu(isl.hull.map(p => J.otoc(p, nu)));
    zmen(u => { u.umisteni[isl.klic] = { s, x: (bb[0] + bb[2]) / 2 - (b2[0] + b2[2]) / 2, y: (bb[1] + bb[3]) / 2 - (b2[1] + b2[3]) / 2, u: nu }; });
  }
  function presunNaStranu(s) {
    const isl = vyber && vyber.typ === 'dil' && islPodleKlice(vyber.klic);
    if (!isl) return;
    const pl = umisteniDilu(isl), P = vysl.opt.papir;
    const b = J.bboxBodu(isl.hull.map(p => J.otoc(p, pl.u)));
    zmen(u => { u.umisteni[isl.klic] = { s, x: P.okraj - b[0], y: P.okraj + J.POPISEK - b[1], u: pl.u }; });
    posunNaVyber();
  }

  /* ---------- příkazy ---------- */
  const PRIKAZY = {
    nacist: () => $('file').click(),
    nacistProjekt: () => $('fileProjekt').click(),
    ulozitProjekt: () => {
      const p = J.ulozProjekt({ model: Object.assign({ name: origRaw.name }, origRaw), zdroj, nastaveni: nast, upravy, ulozeno: new Date().toISOString() });
      stahni(JSON.stringify(p), jmenoSouboru() + '.papercraft.json', 'application/json');
    },
    pdf: () => exportPdf(),
    tisk: () => window.print(),
    svgVse: () => pages.forEach((p, i) => setTimeout(() => stahni(V.svgStrany(vysl, p, i, pages.length, { t: tt }), `${jmenoSouboru()}_strana${i + 1}.svg`, 'image/svg+xml'), i * 300)),
    plotrVse: () => pages.forEach((p, i) => setTimeout(() => stahni(V.svgPlotr(vysl, p, i, tt), `${jmenoSouboru()}_plotr${i + 1}.svg`, 'image/svg+xml'), i * 300)),
    dxf: () => stahni(V.dxf(vysl, pages, tt), jmenoSouboru() + '.dxf', 'application/dxf'),
    zpet: () => krokHistorie(historie.zpet, historie.znovu),
    znovu: () => krokHistorie(historie.znovu, historie.zpet),
    rozpojit: () => { if (vyber && vyber.typ === 'hrana') upravHranu('rez', vyber.e); else $('jinfo').textContent = tt('Nejdřív klikni na ohybovou hranu.'); },
    spojit: () => { if (vyber && vyber.typ === 'hrana') upravHranu('spoj', vyber.e); else $('jinfo').textContent = tt('Nejdřív klikni na spoj (číslo nebo střih).'); },
    chlopenPrehodit: () => chlopen('prehodit'),
    chlopenBez: () => chlopen('bez'),
    chlopenAuto: () => chlopen('auto'),
    otocVlevo: () => otocDil(-15),
    otocVpravo: () => otocDil(15),
    otoc90: () => otocDil(90),
    naNovou: () => presunNaStranu(pages.length),
    dilAuto: () => { const isl = vyber && vyber.typ === 'dil' && islPodleKlice(vyber.klic); if (isl) zmen(u => { delete u.umisteni[isl.klic]; }); },
    rozmistitZnovu: () => zmen(u => { u.umisteni = {}; }),
    zrusitUpravy: async () => {
      if (!upravy.ops.length && !Object.keys(upravy.chlopne).length && !Object.keys(upravy.umisteni).length) return;
      if (await Dialog.potvrd(tt('Zrušit všechna ruční rozpojení, spojení, chlopně a umístění dílů? (Jde vrátit tlačítkem Zpět.)'))) zmen(u => { u.ops = []; u.chlopne = {}; u.umisteni = {}; });
    },
    zrusitVyber: () => nastavVyber(null),
    pohled3d: () => n3.pohled('zpet'),
    napoveda: () => { $('napoveda').hidden = false; },
    zavritNapovedu: () => { $('napoveda').hidden = true; },
  };
  function prikaz(id) { zavriNabidky(); const p = PRIKAZY[id]; if (p) p(); }

  /* ---------- export PDF ---------- */
  let pismo = null;
  function nactiPismo() {
    if (window.FONTY_JS && window.FONTY_JS['LiberationSans-Regular.ttf']) return Promise.resolve(window.FONTY_JS['LiberationSans-Regular.ttf']);
    if (pismo) return pismo;
    pismo = nactiSkript('stitky_panely/fonty/LiberationSans-Regular.ttf.js')
      .then(() => (window.FONTY_JS || {})['LiberationSans-Regular.ttf'] || null).catch(() => { pismo = null; return null; });
    return pismo;
  }
  async function exportPdf() {
    if (!vysl) return;
    const b = $('btnPdf'); b.disabled = true; const puv = b.textContent; b.textContent = '⏳ PDF…';
    try {
      if (!window.jspdf) await nactiSkript('lib/jspdf.umd.min.js');
      const p = await nactiPismo();
      const doc = V.pdf(window.jspdf.jsPDF, vysl, pages, { navod: nast.navodPdf, pismo: p, t: tt, gramaz: nast.gramaz, desetinne });
      stahni(doc.output('blob'), jmenoSouboru() + '.pdf', 'application/pdf');
      $('jinfo').textContent = tt('PDF: {n} stran.', { n: doc.getNumberOfPages() });
    } catch (e) {
      Dialog.chyba(tt('PDF se nepodařilo vytvořit: {m}', { m: e.message }));
    } finally { b.disabled = false; b.textContent = puv; }
  }

  /* ---------- načítání souborů ---------- */
  const cti = (f, jak) => new Promise((ok, chyba) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => chyba(r.error); if (jak === 'text') r.readAsText(f); else r.readAsArrayBuffer(f); });
  async function nactiSoubory(seznam) {
    const files = [...seznam];
    const json = files.find(f => /\.json$/i.test(f.name));
    if (json) return nactiProjekt(json);
    const model = files.find(f => /\.(obj|stl)$/i.test(f.name));
    if (!model) { Dialog.info(tt('Vyber soubor OBJ nebo STL (případně s MTL), nebo projekt JSON.')); return; }
    try {
      const isObj = /\.obj$/i.test(model.name);
      const r = isObj ? J.parseOBJ(await cti(model, 'text')) : J.parseSTL(await cti(model));
      if (!r.tris.length) throw new Error(tt('v souboru nejsou žádné stěny'));
      if (r.tris.length > 300000) throw new Error(tt('přes 300 000 trojúhelníků, to je příliš'));
      const mtl = files.find(f => /\.mtl$/i.test(f.name));
      if (isObj && mtl && !r.barvy) J.pouzijMTL(r, J.parseMTL(await cti(mtl, 'text')));
      const nazev = model.name.replace(/\.[^.]+$/, '');
      upravy = { ops: [], chlopne: {}, umisteni: {} };
      nast.zjednoduseni = r.tris.length > 30000 ? Math.max(5, Math.floor(30000 / r.tris.length * 20) * 5) : 100;
      setModel(r, nazev, true, { typ: 'soubor', nazev });
      idb('pis', { raw: { verts: origRaw.verts, tris: origRaw.tris, barvy: origRaw.barvy || null, mtllib: origRaw.mtllib || null }, nazev });
    } catch (err) { Dialog.info(tt('Soubor se nepodařilo načíst: {message}', { message: err.message })); }
  }
  async function nactiProjekt(f) {
    try {
      const p = J.nactiProjekt(await cti(f, 'text'));
      nast = Object.assign({}, VYCHOZI, p.nastaveni);
      upravy = p.upravy;
      const nazev = p.model.name;
      setModel(p.model, nazev, false, { typ: 'soubor', nazev }, true);
      idb('pis', { raw: { verts: origRaw.verts, tris: origRaw.tris, barvy: origRaw.barvy || null }, nazev });
      $('jinfo').textContent = tt('Projekt načten.');
    } catch (err) { Dialog.info(tt('Projekt se nepodařilo načíst: {message}', { message: err.message })); }
  }

  /* ---------- 3D náhled ---------- */
  const n3 = window.PAPERCRAFT_3D.vytvor($('c3d'), {
    naVyber: cil => nastavVyber(cil, true),
    naDvojklik: cil => { if (cil.typ === 'hrana') prepniHranu(cil.e); },
  });
  let anim = 0;
  $('slozeni').addEventListener('input', () => { cancelAnimationFrame(anim); n3.nastav({ slozeni: +$('slozeni').value / 100 }); n3.prekresli(); });
  $('btnAnim').addEventListener('click', () => {
    cancelAnimationFrame(anim);
    const t0 = performance.now(), D = 2600;
    const krok = t => {
      if (document.hidden) return;
      const s = Math.min(1, (t - t0) / D), e = s < 0.5 ? 2 * s * s : 1 - Math.pow(-2 * s + 2, 2) / 2;
      $('slozeni').value = Math.round(e * 100);
      n3.nastav({ slozeni: e }); n3.kresli();
      if (s < 1) anim = requestAnimationFrame(krok);
    };
    anim = requestAnimationFrame(krok);
  });
  if (window.ResizeObserver) new ResizeObserver(() => n3.prekresli()).observe($('left'));
  else addEventListener('resize', () => n3.prekresli());
  new MutationObserver(() => n3.prekresli()).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });

  /* ---------- nabídky lišty ---------- */
  function zavriNabidky() {
    document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; });
    document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  }
  document.querySelectorAll('[data-nabidka]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    const n = $(b.dataset.nabidka), bylo = !n.hidden;
    zavriNabidky();
    if (bylo) return;
    n.hidden = false; b.setAttribute('aria-expanded', 'true');
    const r = b.getBoundingClientRect();
    n.style.top = (r.bottom + 4) + 'px';
    n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
  }));
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-prikaz]');
    if (b && !b.disabled) { e.stopPropagation(); return prikaz(b.dataset.prikaz); }
    if (!e.target.closest('.nabidka')) zavriNabidky();
    if (e.target === $('napoveda')) $('napoveda').hidden = true;
  });
  addEventListener('resize', zavriNabidky);
  $('lista').addEventListener('scroll', zavriNabidky);

  /* ---------- formulářové prvky ---------- */
  for (const [id, k, typ] of POLE) {
    const el = $(id); if (!el) continue;
    el.addEventListener(id === 'zoomStran' ? 'input' : 'change', () => {
      let v = typ === 'b' ? el.checked : typ === 'n' ? +el.value : el.value;
      if (typ === 'n' && !isFinite(v)) v = VYCHOZI[k];
      if (typ === 'n') v = Math.max(+el.min || -1e9, Math.min(el.max !== '' ? +el.max : 1e9, v));
      nast[k] = v;
      if (PAPIR.has(k) && Object.keys(upravy.umisteni).length) { upravy.umisteni = {}; $('jinfo').textContent = tt('Ruční umístění dílů zrušeno (jiný papír).'); }
      if (k === 'zoomStran') { $('zoomVal').textContent = v + ' %'; $('pattern').style.setProperty('--zoom', v / 100); uloz(); return; }
      if (k === 'ukazat3d') { $('main').classList.toggle('bez3d', !v); n3.prekresli(); uloz(); return; }
      if (k === 'barvy3d') { n3.nastav({ barvy: v }); n3.prekresli(); uloz(); return; }
      if (k === 'gramaz') { stavovyRadek(); vykresliStrih(); uloz(); return; }
      obnov(); uloz();
    });
  }
  function zmenVelikost(mm) {
    nast.velikost = Math.max(1, Math.min(2000, mm || 80));
    $('sizeMM').value = nast.velikost; $('sizeMM2').value = nast.velikost; syncPct();
    if (Object.keys(upravy.umisteni).length) { upravy.umisteni = {}; $('jinfo').textContent = tt('Ruční umístění dílů zrušeno (jiná velikost).'); }
    obnov(); uloz();
  }
  $('sizeMM').addEventListener('change', () => zmenVelikost(+$('sizeMM').value));
  $('sizeMM2').addEventListener('change', () => zmenVelikost(+$('sizeMM2').value));
  $('sizePct').addEventListener('change', () => {
    const pct = Math.max(1, +$('sizePct').value || 100);
    zmenVelikost(Math.round((nast.pctBase || 80) * pct / 100 * 10) / 10);
  });
  $('simplify').addEventListener('input', () => { $('simplifyVal').textContent = $('simplify').value + ' %'; });
  $('simplify').addEventListener('change', () => {
    nast.zjednoduseni = +$('simplify').value;
    if (upravy.ops.length || Object.keys(upravy.chlopne).length || Object.keys(upravy.umisteni).length) {
      upravy = { ops: [], chlopne: {}, umisteni: {} }; historie.zpet = []; historie.znovu = [];
      $('jinfo').textContent = tt('Jiná síť – ruční úpravy zrušeny.');
    }
    obnov(); uloz();
  });
  $('sample').onchange = e => {
    if (!e.target.value) return;
    upravy = { ops: [], chlopne: {}, umisteni: {} };
    nast.zjednoduseni = 100;
    setModel(J.SAMPLES[e.target.value](), NAZVY_UKAZEK[e.target.value](), false, { typ: 'ukazka', id: e.target.value });
  };
  $('file').onchange = e => { if (e.target.files.length) nactiSoubory(e.target.files); e.target.value = ''; };
  $('fileProjekt').onchange = e => { if (e.target.files[0]) nactiProjekt(e.target.files[0]); e.target.value = ''; };
  document.addEventListener('dragover', e => e.preventDefault());
  document.addEventListener('drop', e => { e.preventDefault(); if (e.dataTransfer.files.length) nactiSoubory(e.dataTransfer.files); });
  $('btnPrint').onclick = () => window.print();
  $('btnPdf').onclick = () => exportPdf();

  /* ---------- střih: klik, dvojklik, přetahování dílů ---------- */
  const pattern = $('pattern');
  const svgBod = (svg, e) => { const m = svg.getScreenCTM(); if (!m) return { x: 0, y: 0 }; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return { x: p.x, y: p.y }; };
  function klikVeStrihu(cil) {
    const j = cil.closest('[data-join]');
    if (j) { const num = +j.getAttribute('data-join'); const jn = vysl.joins.find(x => x.num === num); if (jn) return nastavVyber({ typ: 'hrana', e: jn.e }, !cil.closest('svg')); }
    const h = cil.closest('[data-e]');
    if (h) return nastavVyber({ typ: 'hrana', e: h.getAttribute('data-e') });
    const g = cil.closest('g.dil');
    if (g) return nastavVyber({ typ: 'dil', isl: +g.dataset.isl });
    nastavVyber(null);
  }
  let tah = null;
  pattern.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !vysl) return;
    const g = e.target.closest('g.dil'); if (!g) return;
    const svg = g.ownerSVGElement, idx = +g.dataset.isl, loc = islandPage[idx];
    if (!loc) return;
    tah = { g, svg, idx, x0: e.clientX, y0: e.clientY, start: svgBod(svg, e), tx: loc.pl.tx, ty: loc.pl.ty, pohyb: false, cil: e.target, id: e.pointerId };
  });
  pattern.addEventListener('pointermove', e => {
    if (!tah || e.pointerId !== tah.id) return;
    if (!tah.pohyb) {
      if (Math.hypot(e.clientX - tah.x0, e.clientY - tah.y0) < 5 || e.pointerType === 'touch') return;
      tah.pohyb = true;
      try { pattern.setPointerCapture(e.pointerId); } catch (x) { /* nic */ }
      tah.g.classList.add('tazeny'); tah.svg.classList.add('tazeni');
      tah.svg.appendChild(tah.g);   // nahoru, ať je při tažení vidět
    }
    const p = svgBod(tah.svg, e);
    tah.g.setAttribute('transform', `translate(${tah.tx + p.x - tah.start.x},${tah.ty + p.y - tah.start.y})`);
  });
  const konecTahu = e => {
    if (!tah || e.pointerId !== tah.id) return;
    const t = tah; tah = null;
    if (!t.pohyb) { if (e.type === 'pointerup') klikVeStrihu(t.cil); return; }
    t.svg.classList.remove('tazeni');
    if (e.type !== 'pointerup') { rozmistiAVykresli(); return; }
    // cílová strana pod ukazatelem
    let cilSvg = t.svg;
    for (const el of document.elementsFromPoint(e.clientX, e.clientY)) { const s = el.closest && el.closest('.page svg'); if (s) { cilSvg = s; if (s !== t.svg) break; } }
    const p = svgBod(cilSvg, e);
    const isl = vysl.islands[t.idx], pl = islandPage[t.idx].pl;
    const x = p.x - (t.start.x - t.tx), y = p.y - (t.start.y - t.ty), s = +cilSvg.dataset.strana;
    vyber = { typ: 'dil', klic: isl.klic };
    zmen(u => { u.umisteni[isl.klic] = { s, x, y, u: pl.u }; });
  };
  pattern.addEventListener('pointerup', konecTahu);
  pattern.addEventListener('pointercancel', konecTahu);
  pattern.addEventListener('click', e => {
    const b = e.target.closest('[data-svg],[data-plotr]');
    if (b) {
      const i = +(b.dataset.svg ?? b.dataset.plotr);
      if (b.dataset.svg != null) stahni(V.svgStrany(vysl, pages[i], i, pages.length, { t: tt }), `${jmenoSouboru()}_strana${i + 1}.svg`, 'image/svg+xml');
      else stahni(V.svgPlotr(vysl, pages[i], i, tt), `${jmenoSouboru()}_plotr${i + 1}.svg`, 'image/svg+xml');
      return;
    }
    if (e.target.closest('g.dil')) return;   // řeší pointerup
    const d = e.target.closest('[data-dil]');
    if (d) return nastavVyber({ typ: 'dil', isl: +d.dataset.dil }, true);
    if (e.target.closest('[data-join]')) return klikVeStrihu(e.target);
    if (e.target.closest('summary,details')) return;
    if (e.target.closest('.page svg')) nastavVyber(null);
  });
  pattern.addEventListener('dblclick', e => {
    const h = e.target.closest('[data-e]') || e.target.closest('[data-join]');
    if (!h || !vysl) return;
    let edge = h.getAttribute('data-e');
    if (!edge) { const jn = vysl.joins.find(x => x.num === +h.getAttribute('data-join')); edge = jn && jn.e; }
    if (edge) prepniHranu(edge);
  });

  /* ---------- klávesy ---------- */
  document.addEventListener('keydown', e => {
    const vePoli = e.target.closest && e.target.closest('input,select,textarea');
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (ctrl && k === 's') { e.preventDefault(); return prikaz('ulozitProjekt'); }
    if (ctrl && k === 'o') { e.preventDefault(); return prikaz('nacist'); }
    if (vePoli) return;
    if (ctrl && k === 'z' && !e.shiftKey) { e.preventDefault(); return prikaz('zpet'); }
    if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); return prikaz('znovu'); }
    if (ctrl || e.altKey) return;
    if (e.key === 'Escape') { if (!$('napoveda').hidden) $('napoveda').hidden = true; else if (document.querySelector('.nabidka:not([hidden])')) zavriNabidky(); else nastavVyber(null); return; }
    if (e.key === 'F1') { e.preventDefault(); return prikaz('napoveda'); }
    if (k === 'x') return prikaz('rozpojit');
    if (k === 'j') return prikaz('spojit');
    if (k === 'r') return prikaz(e.shiftKey ? 'otocVlevo' : 'otocVpravo');
  });

  /* ---------- start: poslední stav ---------- */
  async function start() {
    let ulozeny = null;
    try { ulozeny = JSON.parse(localStorage.getItem(KLIC_STAV) || 'null'); } catch (e) { ulozeny = null; }
    if (ulozeny && ulozeny.nast) {
      nast = Object.assign({}, VYCHOZI, ulozeny.nast);
      const u = ulozeny.upravy || {};
      upravy = { ops: Array.isArray(u.ops) ? u.ops : [], chlopne: u.chlopne || {}, umisteni: u.umisteni || {} };
    }
    $('main').classList.toggle('bez3d', !nast.ukazat3d);
    const z = ulozeny && ulozeny.zdroj;
    if (z && z.typ === 'soubor') {
      const d = await idb('cti');
      if (d && d.raw && d.raw.tris && d.raw.tris.length) {
        setModel(d.raw, d.nazev || z.nazev || 'model', false, { typ: 'soubor', nazev: d.nazev || z.nazev }, true);
        return;
      }
      upravy = { ops: [], chlopne: {}, umisteni: {} };
    }
    const id = z && z.typ === 'ukazka' && J.SAMPLES[z.id] ? z.id : 'krychle';
    $('sample').value = id;
    setModel(J.SAMPLES[id](), NAZVY_UKAZEK[id](), false, { typ: 'ukazka', id }, true);
  }
  window.PAPERCRAFT_UI = { get vysl() { return vysl; }, get pages() { return pages; }, get upravy() { return upravy; }, get vyber() { return vyber; }, nastavVyber, prikaz, upravHranu, n3: () => n3 };
  start();
})();
