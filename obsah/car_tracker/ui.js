/* car_tracker/ui.js – rozhraní knihy vozidla (DOM). Logika je v jadro.js (window.AUTO_JADRO). */
(function () {
  'use strict';
  const J = window.AUTO_JADRO;
  const $ = id => document.getElementById(id);
  const dlg = () => window.Dialog || { info() {}, chyba() {}, potvrd: async () => false, zeptej: async () => null };

  // ── stav ────────────────────────────────────────────────────────────────────
  let db = J.prazdna();
  let ukazka = null;          // během ukázky: { db: vlastní data } – ukázková data jsou jen v paměti
  let jenCteni = false;       // poškozená data v úložišti → nic nepřepisovat
  const stav = {
    upravaTank: null, zdrojCeny: 'jednotka', rezimTacho: 'tacho',
    upravaNaklad: null, upravaPrip: null, splnovana: null, upravaVozidla: null,
    filtrTank: { palivo: '', text: '' }, filtrNaklad: { kategorie: '', text: '' },
    importCsv: null, importJson: null,
  };
  const POHLEDY = ['prehled', 'tankovani', 'naklady', 'pripominky', 'grafy', 'vozidla'];

  function uloz() {
    if (ukazka || jenCteni) return;
    try { localStorage.setItem(J.KLIC, JSON.stringify(db)); }
    catch (e) { dlg().chyba('Uložení selhalo (' + e.message + '). Udělejte si zálohu JSON.'); }
  }
  function nacti() {
    let r;
    try { r = J.nactiData(localStorage); }
    catch (e) { r = { data: J.prazdna(), poskozeno: true, chyba: 'Úložiště prohlížeče není dostupné (' + e.message + ').' }; }
    db = r.data;
    if (r.poskozeno) {
      jenCteni = true;
      setTimeout(() => dlg().chyba(r.chyba + ' Změny se teď neukládají, aby se nic nepřepsalo. Obnovte data ze zálohy, nebo je smažte (💾 Data).'), 300);
    } else if (r.zapisSelhal) {
      setTimeout(() => dlg().chyba('Data ze staré verze stránky se nepodařilo uložit v novém formátu – stará zůstávají zachovaná.'), 300);
    } else if (r.migrovano) {
      setTimeout(() => dlg().info(`Data ze starší verze stránky převedena (vozidla: ${r.pocet.vozidel}, tankování: ${r.pocet.tankovani}). Spotřeba se teď počítá metodou plná–plná.`), 300);
    }
  }

  // ── formátování ─────────────────────────────────────────────────────────────
  const jazyk = () => document.documentElement.lang || 'cs';
  function cis(x, des, min) {
    if (x == null || !isFinite(x)) return '—';
    return Number(x).toLocaleString(jazyk(), { minimumFractionDigits: min == null ? 0 : min, maximumFractionDigits: des == null ? 0 : des });
  }
  const kc = x => x == null || !isFinite(x) ? '—' : cis(Math.round(x)) + ' Kč';
  function dat(d) {
    if (!d) return '—';
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
    if (!m) return d;
    return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString(jazyk(), { day: 'numeric', month: 'numeric', year: 'numeric' });
  }
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ud = s => `<span data-i18n="ne">${esc(s)}</span>`;     // data uživatele se nepřekládají
  const dnes = () => J.dnesni();
  const nazevPaliva = p => (J.PALIVA[p] || J.PALIVA.benzin).nazev;
  const jedn = p => J.jednotka(p);
  function cteniCisla(id) { return J.precti($(id).value); }
  function nastavCislo(id, x, des) { $(id).value = x == null ? '' : String(J.zaokrouhli(x, des == null ? 3 : des)).replace('.', jazyk() === 'cs' ? ',' : '.'); }

  // ── vozidlo, období ─────────────────────────────────────────────────────────
  function aktivni() {
    const id = db.nastaveni.aktivniVozidlo;
    return db.vozidla.find(v => v.id === id) || db.vozidla.find(v => !v.archiv) || db.vozidla[0] || null;
  }
  function vyberVozidlo(id) {
    db.nastaveni.aktivniVozidlo = id;
    uloz(); vykresli();
  }
  function obdobi() { return J.obdobi(db.nastaveni, dnes()); }
  function popisObdobi() {
    const o = obdobi();
    if (o.kod === 'vse') return 'celá historie';
    if (o.kod === '12m') return 'posledních 12 měsíců';
    if (/^rok:/.test(o.kod)) return 'rok ' + o.kod.slice(4);
    return (o.od ? dat(o.od) : '…') + ' – ' + (o.do ? dat(o.do) : '…');
  }

  // ── horní lišta ─────────────────────────────────────────────────────────────
  function vykresliListu() {
    const sel = $('volbaVozidla');
    const v = aktivni();
    const aktivniV = db.vozidla.filter(x => !x.archiv), archiv = db.vozidla.filter(x => x.archiv);
    const opt = x => `<option value="${esc(x.id)}" data-i18n="ne">${esc(x.nazev)}${x.spz ? ' · ' + esc(x.spz) : ''}</option>`;
    sel.innerHTML = db.vozidla.length
      ? aktivniV.map(opt).join('') + (archiv.length ? `<optgroup label="Archiv">${archiv.map(opt).join('')}</optgroup>` : '')
      : '<option value="">— žádné vozidlo —</option>';
    sel.value = v ? v.id : '';
    sel.disabled = !db.vozidla.length;
    $('mnArchiv').textContent = v && v.archiv ? '♻ Obnovit z archivu' : '📦 Archivovat (prodáno)';
    $('mnUkazka').textContent = ukazka ? '⏹ Ukončit ukázku' : '▶ Vyzkoušet na ukázkových datech';
    $('demoPruh').hidden = !ukazka;
    // období
    const so = $('volbaObdobi');
    const roky = v ? J.rokyVDatech(db, v.id) : [];
    const kod = db.nastaveni.obdobi || '12m';
    const volby = [['12m', 'Posledních 12 měsíců'], ['vse', 'Celá historie']].concat(roky.map(r => ['rok:' + r, 'Rok ' + r]));
    if (/^rok:/.test(kod) && !roky.includes(kod.slice(4))) volby.push([kod, 'Rok ' + kod.slice(4)]);
    volby.push(['vlastni', kod === 'vlastni' ? 'Vlastní: ' + popisObdobi() : 'Vlastní období…']);
    so.innerHTML = volby.map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('');
    so.value = kod;
    // odznak připomínek
    const k = kontextPripominek(v);
    const sez = v ? db.pripominky.filter(p => p.vozidloId === v.id).map(p => J.stavPripominky(p, k).stav) : [];
    const po = sez.filter(s => s === 'po').length, brzy = sez.filter(s => s === 'brzy').length;
    $('odznakPrip').innerHTML = po ? `<span class="odznak" title="Po termínu">${po}</span>` : brzy ? `<span class="odznak brzy" title="Brzy">${brzy}</span>` : '';
  }

  // ── pohledy ─────────────────────────────────────────────────────────────────
  function pohled() { return POHLEDY.includes(db.nastaveni.pohled) ? db.nastaveni.pohled : 'prehled'; }
  function prepniPohled(p) {
    db.nastaveni.pohled = p;
    uloz(); vykresli();
    window.scrollTo(0, 0);
  }
  function vykresli() {
    vykresliListu();
    const p = pohled();
    document.querySelectorAll('.pohledy [data-pohled]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.pohled === p)));
    POHLEDY.forEach(x => { $('p-' + x).hidden = x !== p; });
    if (p !== 'grafy') zrusGrafy();
    ({ prehled: vykresliPrehled, tankovani: vykresliTankovani, naklady: vykresliNaklady, pripominky: vykresliPripominky,
      grafy: vykresliGrafy, vozidla: vykresliVozidla })[p]();
  }

  function prazdneBezVozidla() {
    return `<div class="prazdne">
      <div class="ikona">🚗</div>
      <h3>Zatím tu není žádné vozidlo</h3>
      <p>Přidejte vozidlo a zapisujte tankování, servis, pojištění a další náklady. Stránka spočítá skutečnou spotřebu metodou plná–plná, náklady na kilometr a pohlídá termíny STK, pojištění a servisu.</p>
      <p class="pozn">Data se ukládají jen ve vašem prohlížeči.</p>
      <div class="tlacitka">
        <button class="tl hlavni-tl" data-prikaz="noveVozidlo">✚ Přidat vozidlo</button>
        <button class="tl" data-prikaz="ukazka">▶ Vyzkoušet na ukázkových datech</button>
        <button class="tl" data-prikaz="importJson">📂 Obnovit ze zálohy…</button>
      </div></div>`;
  }

  // ── přehled ─────────────────────────────────────────────────────────────────
  function kontextPripominek(v) {
    if (!v) return { dnes: dnes() };
    const od = J.odecty(db, v.id);
    return { dnes: dnes(), tacho: J.aktualniTacho(db, v.id), kmDen: J.prumernyNajezdDen(od),
      predstihDni: db.nastaveni.predstihDni, predstihKm: db.nastaveni.predstihKm };
  }
  function kpi(nazev, hodnota, jednotka, pozn, titulek) {
    return `<div class="kpi"${titulek ? ` title="${esc(titulek)}"` : ''}><div class="kpi-nazev">${nazev}</div>
      <div class="kpi-hodnota">${hodnota}${jednotka ? `<span class="kpi-jedn">${jednotka}</span>` : ''}</div>
      ${pozn ? `<div class="kpi-pozn">${pozn}</div>` : ''}</div>`;
  }
  function odchylkaHtml(o, norma, j, typ) {
    if (o == null) return norma ? `<span>${esc(typ)}</span> ${cis(norma, 1, 1)} ${j}/100 km` : '';
    const proc = Math.round(o * 100);
    const tr = o <= 0 ? 'lepsi' : 'horsi';
    return `<span class="${tr}">${proc > 0 ? '+' : ''}${proc} %</span> <span>oproti</span> ${esc(typ)} ${cis(norma, 1, 1)}`;
  }
  function vykresliPrehled() {
    const el = $('p-prehled');
    const v = aktivni();
    if (!v) { el.innerHTML = prazdneBezVozidla(); return; }
    const ob = obdobi();
    const s = J.statistiky(db, v.id, ob, dnes());
    const tacho = J.aktualniTacho(db, v.id);
    const kmDen = J.prumernyNajezdDen(J.odecty(db, v.id));
    const tank = db.tankovani.filter(t => t.vozidloId === v.id);
    let h = `<div class="panel"><div class="vuz-hlava">
      <span class="nazev">${ud(v.nazev)}</span>
      ${v.spz ? `<span class="udaj">${ud(v.spz)}</span>` : ''}
      <span class="udaj">${esc(J.POHONY[v.pohon].nazev)}${v.rok ? ' · ' + v.rok : ''}</span>
      <span class="udaj"><span>Tachometr</span> <b>${cis(tacho)} km</b></span>
      ${kmDen ? `<span class="udaj"><span>Průměrně</span> <b>${cis(kmDen * 30.4375)} km</b> <span>za měsíc</span></span>` : ''}
      ${v.archiv ? '<span class="stitek warn">Archiv</span>' : ''}
      <span class="udaj" style="margin-left:auto"><span>Období:</span> <b>${esc(popisObdobi())}</b></span>
    </div></div>`;
    if (!tank.length) {
      h += `<div class="prazdne" style="margin-top:12px"><div class="ikona">⛽</div><h3>Zapište první tankování</h3>
        <p>Tankujte pokaždé do plna a zapisujte stav tachometru – spotřeba se ukáže po druhé plné nádrži. Dolití mezi tím zapište jako neplnou nádrž, započítá se.</p>
        <div class="tlacitka"><button class="tl hlavni-tl" data-prikaz="noveTankovani">⛽ Nové tankování <kbd>N</kbd></button>
        <button class="tl" data-prikaz="importCsv">📥 Import z CSV…</button></div></div>`;
    }
    // dlaždice
    let d = '';
    for (const p of Object.values(s.paliva)) {
      const j = p.jednotka;
      const zaklad = p.pocetUseku
        ? odchylkaHtml(p.odchylka, p.norma, j, v.norma) || `<span>z</span> ${p.pocetUseku} <span>úseků</span> · ${cis(p.kmUseku)} km`
        : (p.pocet ? 'Čeká se na druhou plnou nádrž' : 'Zatím bez tankování');
      d += kpi(`<span>Průměrná spotřeba</span> · ${esc(nazevPaliva(p.palivo))}`, p.prumer != null ? cis(p.prumer, 2, 2) : '—', `${j}/100 km`, zaklad,
        p.pocetUseku ? `Vážený průměr: ${cis(p.mnozstvi, 1)} ${j} … ${p.pocetUseku} úseků plná–plná` : '');
      if (p.pocetUseku) {
        d += kpi(`<span>Poslední</span> · ${esc(nazevPaliva(p.palivo))}`, cis(p.posledni, 2, 2), `${j}/100 km`,
          `<span>nejlepší</span> ${cis(p.nejlepsi, 2, 2)} · <span>nejhorší</span> ${cis(p.nejhorsi, 2, 2)}`);
      }
      if (p.kc100 != null) d += kpi(`<span>Palivo na 100 km</span> · ${esc(nazevPaliva(p.palivo))}`, cis(p.kc100), 'Kč', p.prumCena != null ? `<span>průměrná cena</span> ${cis(p.prumCena, 2, 2)} Kč/${j}` : '');
    }
    d += kpi('Ujeto', cis(s.km), 'km', s.kmMesic ? `≈ ${cis(s.kmMesic)} km/<span>měsíc</span> · ${cis(s.kmRok)} km/<span>rok</span>` : '');
    d += kpi('Náklady celkem', cis(s.nakladCelkem), 'Kč', `<span>palivo</span> ${kc(s.nakladPalivo)} · <span>ostatní</span> ${kc(s.nakladOstatni)}`);
    d += kpi('Celkem na 1 km', s.kcKmCelkem != null ? cis(s.kcKmCelkem, 2, 2) : '—', 'Kč/km', s.kcKmPalivo != null ? `<span>jen palivo</span> ${cis(s.kcKmPalivo, 2, 2)} Kč/km` : '');
    d += kpi('CO₂ (orientačně)', cis(s.co2 / 1000, 2, 2), 't', s.co2Km != null ? `≈ ${cis(s.co2Km)} g/km` : '', J.CO2_ZDROJ);
    h += `<div class="dlazdice">${d}</div>`;
    // termíny, náklady, TCO, poslední tankování
    h += '<div class="mrizka">' + panelTerminu(v) + panelNakladu(s) + panelTco(v) + panelPoslednich(v) + '</div>';
    el.innerHTML = h;
  }
  function panelTerminu(v) {
    const k = kontextPripominek(v);
    const sez = J.seradPripominky(db.pripominky.filter(p => p.vozidloId === v.id && !p.hotovo), k).filter(x => x.s.stav === 'po' || x.s.stav === 'brzy');
    const platby = J.pristiPlatby(db, v.id, dnes(), 30);
    let h = `<div class="panel"><h3>🔔 Termíny <span class="vpravo"><button class="tl male" data-prikaz="pohled-pripominky">Vše →</button></span></h3>`;
    if (!sez.length && !platby.length) {
      const vse = db.pripominky.filter(p => p.vozidloId === v.id && !p.hotovo).length;
      h += vse ? '<p class="ztlum">✓ Nic nehoří – žádný termín v nejbližší době.</p>'
        : `<p class="ztlum">Zatím žádné připomínky. Přidejte si STK, pojištění, dálniční známku nebo servis.</p>
           <div class="rychle" style="margin-top:8px">${['stk', 'pov', 'znamka', 'servis'].map(t => `<button class="tl male" data-nova-prip="${t}">✚ ${esc(J.TYPY_PRIPOMINEK[t].nazev)}</button>`).join('')}</div>`;
    }
    h += '<div class="terminy">';
    for (const { p, s } of sez) {
      h += `<div class="termin"><span class="stitek ${s.stav === 'po' ? 'danger' : 'warn'}">${s.stav === 'po' ? 'Po termínu' : 'Brzy'}</span>
        <b>${ud(p.nazev)}</b><span class="kdy">${popisTerminu(p, s)}</span></div>`;
    }
    for (const x of platby) {
      h += `<div class="termin"><span class="stitek akc">Platba</span><b>${esc(J.KATEGORIE[x.naklad.kategorie].nazev)}</b>
        <span class="ztlum">${kc(x.naklad.castka)}</span><span class="kdy">${dat(x.datum)}</span></div>`;
    }
    return h + '</div></div>';
  }
  function popisTerminu(p, s) {
    const casti = [];
    const dni = n => n === 1 ? 'den' : n >= 2 && n <= 4 ? 'dny' : 'dní';
    if (p.datum) {
      casti.push(s.zbyvaDni < 0 ? `${dat(p.datum)} (<span>po termínu o</span> ${-s.zbyvaDni} <span>${dni(-s.zbyvaDni)}</span>)`
        : s.zbyvaDni === 0 ? `${dat(p.datum)} (<span>dnes</span>)` : `${dat(p.datum)} (<span>za</span> ${s.zbyvaDni} <span>${dni(s.zbyvaDni)}</span>)`);
    }
    if (p.km != null) {
      casti.push(s.zbyvaKm == null ? `<span>při</span> ${cis(p.km)} km`
        : s.zbyvaKm <= 0 ? `${cis(p.km)} km (<span>překročeno o</span> ${cis(-s.zbyvaKm)} km)`
          : `<span>při</span> ${cis(p.km)} km (<span>zbývá</span> ${cis(s.zbyvaKm)} km${s.odhadKm ? `, ≈ ${dat(s.odhadKm)}` : ''})`);
    }
    return casti.join(' · ') || '—';
  }
  function panelNakladu(s) {
    const radky = Object.entries(s.skupiny).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]);
    let h = `<div class="panel"><h3>🧾 Náklady podle skupin <span class="vpravo pozn">${kc(s.nakladCelkem)}</span></h3>`;
    if (!radky.length) return h + '<p class="ztlum">V tomto období žádné náklady.</p></div>';
    const max = radky[0][1];
    h += '<table class="tab volna" style="border:0"><tbody>';
    for (const [sk, c] of radky) {
      h += `<tr><td>${esc(J.SKUPINY[sk])}</td><td style="width:45%"><div class="sloupek"><div class="pruh"><span style="width:${(c / max * 100).toFixed(1)}%"></span></div></div></td>
        <td class="c">${kc(c)}</td><td class="c ztlum">${cis(c / s.nakladCelkem * 100)} %</td></tr>`;
    }
    h += '</tbody></table>';
    const kat = Object.entries(s.kategorie).sort((a, b) => b[1] - a[1]);
    if (kat.length) h += `<p class="pozn" style="margin-top:8px">${kat.map(([k, c]) => `${J.KATEGORIE[k].ikona} <span>${esc(J.KATEGORIE[k].nazev)}</span> ${kc(c)}`).join(' · ')}</p>`;
    return h + '</div>';
  }
  function panelTco(v) {
    const t = J.nakladyVlastnictvi(db, v.id, dnes());
    let h = '<div class="panel"><h3>💰 Náklady vlastnictví (celá doba)</h3><table class="tab volna" style="border:0"><tbody>';
    const r = (n, x, p) => `<tr><td>${n}</td><td class="c">${x}</td>${p != null ? `<td class="c ztlum">${p}</td>` : '<td></td>'}</tr>`;
    h += r('Palivo a energie', kc(t.provozPalivo));
    h += r('Ostatní provozní náklady', kc(t.provozOstatni));
    if (t.ztrata != null) h += r(v.archiv ? 'Ztráta hodnoty (pořízení − prodej)' : 'Ztráta hodnoty (pořízení − odhad hodnoty)', kc(t.ztrata));
    h += `<tr><td><b>Celkem</b></td><td class="c"><b>${kc(t.celkem)}</b></td><td></td></tr>`;
    h += r('Na 1 km', t.kcKm != null ? cis(t.kcKm, 2, 2) + ' Kč' : '—', t.km ? cis(t.km) + ' km' : null);
    h += r('Za měsíc vlastnictví', t.kcMesic != null ? kc(t.kcMesic) : '—', t.mesicu != null ? cis(t.mesicu, 1, 1) + ' <span>měs.</span>' : null);
    h += '</tbody></table>';
    if (t.ztrata == null) h += '<p class="pozn" style="margin-top:6px">Doplňte u vozidla pořizovací cenu a odhad současné hodnoty – započítá se i ztráta hodnoty.</p>';
    return h + '</div>';
  }
  function panelPoslednich(v) {
    const tank = db.tankovani.filter(t => t.vozidloId === v.id).slice().sort(J.porovnejTankovani).reverse().slice(0, 6);
    let h = `<div class="panel"><h3>⛽ Poslední tankování <span class="vpravo"><button class="tl male" data-prikaz="pohled-tankovani">Vše →</button></span></h3>`;
    if (!tank.length) return h + '<p class="ztlum">Zatím žádné.</p></div>';
    const { podleZaznamu, stavZaznamu } = J.retezce(db.tankovani, v.id);
    h += '<div class="tab-obal" style="border:0"><table class="tab"><tbody>';
    for (const t of tank) {
      h += `<tr class="klik" data-uprav-tank="${esc(t.id)}"><td>${dat(t.datum)}</td><td class="c">${cis(t.mnozstvi, 2, 2)} ${jedn(t.palivo)}</td>
        <td class="c">${kc(t.celkem)}</td><td>${bunkaSpotreby(t, podleZaznamu[t.id], stavZaznamu[t.id], v)}</td></tr>`;
    }
    return h + '</tbody></table></div></div>';
  }
  // štítek spotřeby: barevně podle vztahu k průměru vozidla
  const prumeryCache = {};
  function prumerPaliva(v, palivo) {
    const k = v.id + '|' + palivo;
    if (!(k in prumeryCache)) prumeryCache[k] = J.vazenyPrumer(J.retezce(db.tankovani, v.id).useky.filter(u => u.palivo === palivo));
    return prumeryCache[k];
  }
  function bunkaSpotreby(t, u, st, v) {
    if (u) {
      const avg = prumerPaliva(v, t.palivo);
      const tr = avg ? (u.spotreba <= avg * 0.95 ? 'ok' : u.spotreba >= avg * 1.08 ? 'danger' : '') : '';
      const tit = `${cis(u.mnozstvi, 2, 2)} ${jedn(t.palivo)} / ${cis(u.km)} km (${u.pocet}×)`;
      return `<span class="stitek ${tr}" title="${esc(tit)}">${cis(u.spotreba, 2, 2)}</span>`;
    }
    if (st === 'doliti') return '<span class="pozn" title="Neplná nádrž – započítá se do nejbližší plné">dolití</span>';
    if (st === 'preruseno') return '<span class="stitek warn" title="Předchozí tankování nezapsáno – úsek přerušen">⚠ přerušeno</span>';
    if (st === 'start') return '<span class="pozn" title="Začátek měření – spotřeba se ukáže u další plné nádrže">start</span>';
    if (st === 'chyba') return '<span class="stitek danger" title="Tachometr neroste – zkontrolujte záznam">⚠ km</span>';
    return '<span class="pozn">—</span>';
  }

  // ── tankování (seznam) ──────────────────────────────────────────────────────
  function vykresliTankovani() {
    const el = $('p-tankovani');
    const v = aktivni();
    if (!v) { el.innerHTML = prazdneBezVozidla(); return; }
    const ob = obdobi();
    const vse = db.tankovani.filter(t => t.vozidloId === v.id);
    const paliva = [...new Set(J.palivaVozidla(v).concat(vse.map(t => t.palivo)))];
    const f = stav.filtrTank;
    const hledat = f.text.trim().toLowerCase();
    const sez = vse.filter(t => J.vObdobi(t.datum, ob) && (!f.palivo || t.palivo === f.palivo) &&
      (!hledat || (t.stanice + ' ' + t.poznamka + ' ' + t.druh).toLowerCase().includes(hledat)))
      .sort(J.porovnejTankovani).reverse();
    const { podleZaznamu, stavZaznamu } = J.retezce(db.tankovani, v.id);
    // ujeto od předchozího záznamu (libovolného paliva)
    const serazene = vse.slice().sort(J.porovnejTankovani), ujeto = {};
    serazene.forEach((t, i) => { if (i > 0 && t.tacho != null && serazene[i - 1].tacho != null) ujeto[t.id] = t.tacho - serazene[i - 1].tacho; });
    let h = `<div class="nastroje">
      ${paliva.length > 1 ? `<select id="ftPalivo" aria-label="Palivo"><option value="">Všechna paliva</option>${paliva.map(p => `<option value="${p}"${f.palivo === p ? ' selected' : ''}>${esc(nazevPaliva(p))}</option>`).join('')}</select>` : ''}
      <input type="search" id="ftText" placeholder="🔍 Stanice, poznámka…" value="${esc(f.text)}" aria-label="Hledat">
      <span class="pozn">${sez.length} <span>z</span> ${vse.length} · ${esc(popisObdobi())}</span>
      <span class="vpravo"><button class="tl hlavni-tl" data-prikaz="noveTankovani">⛽ Nové tankování</button></span></div>`;
    if (!vse.length) {
      h += `<div class="prazdne"><div class="ikona">⛽</div><h3>Žádné tankování</h3><p>Zapisujte každé tankování nebo nabíjení – ideálně do plna. Klávesa <kbd>N</kbd> otevře formulář kdekoli na stránce.</p>
        <div class="tlacitka"><button class="tl hlavni-tl" data-prikaz="noveTankovani">⛽ Nové tankování</button><button class="tl" data-prikaz="importCsv">📥 Import z CSV…</button></div></div>`;
      el.innerHTML = h; navazFiltryTank(); return;
    }
    h += `<div class="tab-obal"><table class="tab"><thead><tr><th>Datum</th><th class="c">Tachometr</th><th class="c">Ujeto</th><th class="c">Množství</th>
      <th class="c">Cena/j.</th><th class="c">Celkem</th><th>Spotřeba /100 km</th><th>Palivo</th><th>Plná</th><th>Stanice</th><th>Poznámka</th><th></th></tr></thead><tbody>`;
    for (const t of sez) {
      const j = jedn(t.palivo);
      h += `<tr class="klik" data-uprav-tank="${esc(t.id)}">
        <td>${dat(t.datum)}${t.cas ? ` <span class="pozn">${esc(t.cas)}</span>` : ''}</td>
        <td class="c">${cis(t.tacho, 1)}</td><td class="c">${ujeto[t.id] != null ? cis(ujeto[t.id]) : '—'}</td>
        <td class="c">${cis(t.mnozstvi, 2, 2)} ${j}</td><td class="c">${t.jednotkovaCena != null ? cis(t.jednotkovaCena, 2, 2) : '—'}</td>
        <td class="c">${t.celkem != null ? cis(t.celkem, 0) : '—'}</td>
        <td>${bunkaSpotreby(t, podleZaznamu[t.id], stavZaznamu[t.id], v)}</td>
        <td>${esc(nazevPaliva(t.palivo))}${t.druh ? ` <span class="pozn">${ud(t.druh)}</span>` : ''}${t.nabijeni ? ` <span class="pozn">${esc(J.NABIJENI[t.nabijeni])}</span>` : ''}</td>
        <td>${t.plna ? '✓' : '<span class="pozn">½</span>'}${t.vynechano ? ' <span title="Předchozí tankování nezapsáno">⚠</span>' : ''}</td>
        <td>${ud(t.stanice)}</td><td class="pozn-bunka" title="${esc(t.poznamka)}">${ud(t.poznamka)}</td>
        <td class="akce"><button class="tl" data-smaz-tank="${esc(t.id)}" title="Smazat" aria-label="Smazat">🗑</button></td></tr>`;
    }
    const mn = {};
    sez.forEach(t => { mn[jedn(t.palivo)] = (mn[jedn(t.palivo)] || 0) + t.mnozstvi; });
    h += `</tbody><tfoot><tr><td>Celkem</td><td></td><td></td><td class="c">${Object.entries(mn).map(([j, x]) => cis(x, 1, 1) + ' ' + j).join(' + ')}</td><td></td>
      <td class="c">${cis(sez.reduce((a, t) => a + (t.celkem || 0), 0))}</td><td colspan="6"></td></tr></tfoot></table></div>
      <p class="pozn" style="margin-top:6px">Spotřeba se ukazuje u plné nádrže, která uzavírá úsek plná–plná (najetím myši uvidíte množství a km úseku). Zelená = pod průměrem vozidla, červená = výrazně nad ním. Kliknutím na řádek záznam upravíte.</p>`;
    el.innerHTML = h;
    navazFiltryTank();
  }
  function navazFiltryTank() {
    const p = $('ftPalivo'), t = $('ftText');
    if (p) p.onchange = () => { stav.filtrTank.palivo = p.value; vykresliTankovani(); };
    if (t) t.oninput = () => { stav.filtrTank.text = t.value; const poz = t.selectionStart; vykresliTankovani(); const n = $('ftText'); n.focus(); n.setSelectionRange(poz, poz); };
  }

  // ── náklady (seznam) ────────────────────────────────────────────────────────
  function vykresliNaklady() {
    const el = $('p-naklady');
    const v = aktivni();
    if (!v) { el.innerHTML = prazdneBezVozidla(); return; }
    const ob = obdobi();
    const vse = db.naklady.filter(n => n.vozidloId === v.id);
    const f = stav.filtrNaklad;
    const hledat = f.text.trim().toLowerCase();
    const doD = ob.do && ob.do < dnes() ? ob.do : dnes();
    const rozv = J.rozvinNaklady(vse, doD).filter(n => J.vObdobi(n.datum, ob));
    const pocetPlateb = {};
    rozv.forEach(n => { pocetPlateb[n.zdrojId || n.id] = (pocetPlateb[n.zdrojId || n.id] || 0) + 1; });
    // v seznamu: záznamy, které mají v období aspoň jednu platbu (opakované jednou s počtem)
    const sez = vse.filter(n => pocetPlateb[n.id] && (!f.kategorie || n.kategorie === f.kategorie) &&
      (!hledat || (n.poznamka + ' ' + J.KATEGORIE[n.kategorie].nazev).toLowerCase().includes(hledat)))
      .sort((a, b) => b.datum.localeCompare(a.datum));
    const sumy = {};
    rozv.forEach(n => { sumy[n.kategorie] = (sumy[n.kategorie] || 0) + n.castka; });
    let h = `<div class="nastroje">
      <select id="fnKat" aria-label="Kategorie"><option value="">Všechny kategorie</option>${Object.entries(J.KATEGORIE).map(([k, x]) => `<option value="${k}"${f.kategorie === k ? ' selected' : ''}>${x.ikona} ${esc(x.nazev)}</option>`).join('')}</select>
      <input type="search" id="fnText" placeholder="🔍 Poznámka…" value="${esc(f.text)}" aria-label="Hledat">
      <span class="pozn">${esc(popisObdobi())}</span>
      <span class="vpravo"><button class="tl hlavni-tl" data-prikaz="novyNaklad">🧾 Nový náklad</button></span></div>`;
    if (!vse.length) {
      h += `<div class="prazdne"><div class="ikona">🧾</div><h3>Žádné ostatní náklady</h3><p>Zapisujte servis, opravy, pneumatiky, pojištění, dálniční známku, STK, parkování… Opakované platby (roční pojištění, splátky) stačí zadat jednou s opakováním. Klávesa <kbd>K</kbd>.</p>
        <div class="tlacitka"><button class="tl hlavni-tl" data-prikaz="novyNaklad">🧾 Nový náklad</button></div></div>`;
      el.innerHTML = h; navazFiltryNaklad(); return;
    }
    const celkem = Object.values(sumy).reduce((a, b) => a + b, 0);
    if (celkem) {
      h += `<div class="rychle" style="margin-bottom:10px">${Object.entries(sumy).sort((a, b) => b[1] - a[1]).map(([k, c]) =>
        `<button class="tl male" data-filtr-kat="${k}" aria-pressed="${f.kategorie === k}">${J.KATEGORIE[k].ikona} ${esc(J.KATEGORIE[k].nazev)} <b>${kc(c)}</b></button>`).join('')}</div>`;
    }
    h += `<div class="tab-obal"><table class="tab"><thead><tr><th>Datum</th><th>Kategorie</th><th class="c">Částka</th><th class="c">Tachometr</th><th>Opakování</th><th>Poznámka</th><th></th></tr></thead><tbody>`;
    for (const n of sez) {
      const opak = n.opakovani ? `↻ ${esc(J.OPAKOVANI_NAZVY[n.opakovani])} <span class="pozn">(${pocetPlateb[n.id]}× <span>v období</span>${n.opakovatDo ? `, <span>do</span> ${dat(n.opakovatDo)}` : ''})</span>` : '<span class="pozn">—</span>';
      h += `<tr class="klik" data-uprav-naklad="${esc(n.id)}"><td>${dat(n.datum)}</td><td>${J.KATEGORIE[n.kategorie].ikona} ${esc(J.KATEGORIE[n.kategorie].nazev)}</td>
        <td class="c">${kc(n.castka)}</td><td class="c">${n.tacho != null ? cis(n.tacho) : '—'}</td><td>${opak}</td>
        <td class="pozn-bunka" title="${esc(n.poznamka)}">${ud(n.poznamka)}</td>
        <td class="akce"><button class="tl" data-smaz-naklad="${esc(n.id)}" title="Smazat" aria-label="Smazat">🗑</button></td></tr>`;
    }
    const sumaFiltr = rozv.filter(n => sez.some(s => s.id === (n.zdrojId || n.id))).reduce((a, n) => a + n.castka, 0);
    h += `</tbody><tfoot><tr><td>Celkem</td><td></td><td class="c">${kc(sumaFiltr)}</td><td colspan="4" class="pozn">vč. všech plateb opakovaných nákladů v období</td></tr></tfoot></table></div>`;
    el.innerHTML = h;
    navazFiltryNaklad();
  }
  function navazFiltryNaklad() {
    const k = $('fnKat'), t = $('fnText');
    if (k) k.onchange = () => { stav.filtrNaklad.kategorie = k.value; vykresliNaklady(); };
    if (t) t.oninput = () => { stav.filtrNaklad.text = t.value; const poz = t.selectionStart; vykresliNaklady(); const n = $('fnText'); n.focus(); n.setSelectionRange(poz, poz); };
  }

  // ── připomínky (seznam) ─────────────────────────────────────────────────────
  function vykresliPripominky() {
    const el = $('p-pripominky');
    const v = aktivni();
    if (!v) { el.innerHTML = prazdneBezVozidla(); return; }
    const k = kontextPripominek(v);
    const vse = J.seradPripominky(db.pripominky.filter(p => p.vozidloId === v.id), k);
    const rychle = ['stk', 'emise', 'pov', 'havarijni', 'znamka', 'servis', 'olej', 'pneuZima', 'pneuLeto', 'rozvody', 'brzdy']
      .map(t => `<button class="tl male" data-nova-prip="${t}">✚ ${esc(J.TYPY_PRIPOMINEK[t].nazev)}</button>`).join('');
    let h = `<div class="nastroje"><span class="pozn">${k.kmDen ? `<span>Průměrný nájezd</span> ${cis(k.kmDen * 30.4375)} km/<span>měsíc</span> (<span>pro odhad termínů podle km</span>)` : 'Odhad termínů podle km se zpřesní, až bude víc záznamů tachometru.'}</span>
      <span class="vpravo"><button class="tl hlavni-tl" data-prikaz="novaPripominka">🔔 Nová připomínka</button></span></div>
      <div class="rychle" style="margin-bottom:12px">${rychle}</div>`;
    if (!vse.length) {
      h += `<div class="prazdne"><div class="ikona">🔔</div><h3>Žádné připomínky</h3><p>Hlídejte si STK, pojištění, dálniční známku, servis či výměnu oleje (podle data i km – co nastane dřív) a přezutí pneumatik. Zvolte předlohu výše nebo klávesu <kbd>P</kbd>.</p></div>`;
      el.innerHTML = h; return;
    }
    const stitky = { po: ['danger', 'Po termínu'], brzy: ['warn', 'Brzy'], ok: ['ok', 'V pořádku'], hotovo: ['', 'Splněno'] };
    const karta = ({ p, s }) => `<div class="prip ${s.stav}">
      <div class="hlava"><span class="stitek ${stitky[s.stav][0]}">${stitky[s.stav][1]}</span><b>${ud(p.nazev)}</b></div>
      <div class="radek">${popisTerminu(p, s)}</div>
      ${p.opakovaniMes || p.opakovaniKm ? `<div class="radek">↻ <span>Opakovat po</span> ${[p.opakovaniMes ? `${p.opakovaniMes} <span>měs.</span>` : '', p.opakovaniKm ? cis(p.opakovaniKm) + ' km' : ''].filter(Boolean).join(' / ')}</div>` : ''}
      ${p.historie.length ? `<div class="radek pozn"><span>Naposledy splněno</span> ${dat(p.historie[p.historie.length - 1].datum)}${p.historie[p.historie.length - 1].tacho != null ? ' · ' + cis(p.historie[p.historie.length - 1].tacho) + ' km' : ''}</div>` : ''}
      ${p.poznamka ? `<div class="radek">${ud(p.poznamka)}</div>` : ''}
      <div class="tlacitka">${s.stav !== 'hotovo' ? `<button class="tl male hlavni-tl" data-spln="${esc(p.id)}">✓ Splněno…</button>` : ''}
        <button class="tl male" data-uprav-prip="${esc(p.id)}">✏️ Upravit</button>
        <button class="tl male nebezpecne" data-smaz-prip="${esc(p.id)}">🗑</button></div></div>`;
    const aktivniP = vse.filter(x => x.s.stav !== 'hotovo'), hotove = vse.filter(x => x.s.stav === 'hotovo');
    h += `<div class="pripominky">${aktivniP.map(karta).join('')}</div>`;
    if (hotove.length) h += `<details style="margin-top:14px"><summary class="ztlum">Splněné jednorázové (${hotove.length})</summary><div class="pripominky" style="margin-top:8px">${hotove.map(karta).join('')}</div></details>`;
    el.innerHTML = h;
  }

  // ── vozidla ─────────────────────────────────────────────────────────────────
  function vykresliVozidla() {
    const el = $('p-vozidla');
    let h = `<div class="nastroje"><span class="pozn"><span>Počet vozidel:</span> ${db.vozidla.length}</span><span class="vpravo"><button class="tl hlavni-tl" data-prikaz="noveVozidlo">✚ Nové vozidlo</button></span></div>`;
    if (!db.vozidla.length) { el.innerHTML = h + prazdneBezVozidla(); return; }
    const a = aktivni();
    const karta = v => {
      const s = J.statistiky(db, v.id, { od: null, do: null }, dnes());
      const prumery = Object.values(s.paliva).filter(p => p.prumer != null).map(p => `${cis(p.prumer, 2, 2)} ${p.jednotka}/100 km (<span>${esc(nazevPaliva(p.palivo))}</span>)`).join(', ');
      const pocet = db.tankovani.filter(t => t.vozidloId === v.id).length;
      return `<div class="vuz${a && a.id === v.id ? ' aktivni' : ''}">
        <div class="nazev">${ud(v.nazev)} ${v.archiv ? '<span class="stitek warn">Archiv</span>' : ''}</div>
        <dl>
          ${v.spz ? `<dt>SPZ</dt><dd>${ud(v.spz)}</dd>` : ''}
          ${v.vin ? `<dt>VIN</dt><dd>${ud(v.vin)}</dd>` : ''}
          <dt>Pohon</dt><dd>${esc(J.POHONY[v.pohon].nazev)}${v.rok ? ', ' + v.rok : ''}</dd>
          <dt>Tachometr</dt><dd>${cis(J.aktualniTacho(db, v.id))} km</dd>
          <dt>Záznamy</dt><dd>${pocet} <span>tankování</span>, ${db.naklady.filter(n => n.vozidloId === v.id).length} <span>nákladů</span></dd>
          <dt>Spotřeba</dt><dd>${prumery || '—'}</dd>
          <dt>Ujeto</dt><dd>${cis(s.km)} km</dd>
          <dt>Náklady</dt><dd>${kc(s.nakladCelkem)}${s.kcKmCelkem != null ? ` (${cis(s.kcKmCelkem, 2, 2)} Kč/km)` : ''}</dd>
          ${v.archiv && v.datumProdeje ? `<dt>Prodáno</dt><dd>${dat(v.datumProdeje)}${v.cenaProdeje != null ? ', ' + kc(v.cenaProdeje) : ''}</dd>` : ''}
        </dl>
        <div class="tlacitka">
          ${a && a.id === v.id ? '<span class="stitek akc">Aktivní</span>' : `<button class="tl male hlavni-tl" data-vyber-vuz="${esc(v.id)}">Vybrat</button>`}
          <button class="tl male" data-uprav-vuz="${esc(v.id)}">✏️ Upravit</button>
          <button class="tl male" data-archiv-vuz="${esc(v.id)}">${v.archiv ? '♻ Obnovit' : '📦 Archivovat'}</button>
          <button class="tl male nebezpecne" data-smaz-vuz="${esc(v.id)}">🗑</button>
        </div></div>`;
    };
    const akt = db.vozidla.filter(v => !v.archiv), arch = db.vozidla.filter(v => v.archiv);
    h += `<div class="vozidla">${akt.map(karta).join('')}</div>`;
    if (arch.length) h += `<h2 style="font-size:.95rem;margin:18px 0 8px" class="ztlum">📦 Archiv – prodaná a vyřazená vozidla</h2><div class="vozidla">${arch.map(karta).join('')}</div>`;
    el.innerHTML = h;
  }

  // ── okna ────────────────────────────────────────────────────────────────────
  let posledniFokus = null;
  function otevriOkno(id, fokus) {
    zavriNabidky();
    posledniFokus = document.activeElement;
    $(id).hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => { const f = fokus ? $(fokus) : $(id).querySelector('input:not([type=hidden]):not([type=checkbox]),select,textarea,button'); if (f) f.focus(); }, 30);
  }
  function zavriOkno(id) {
    $(id).hidden = true;
    if (id === 'okGraf' && grafZvetseny) { grafZvetseny.destroy(); grafZvetseny = null; }
    if (!document.querySelector('.okno-bg:not([hidden])')) document.body.style.overflow = '';
    if (posledniFokus && posledniFokus.focus) try { posledniFokus.focus(); } catch (e) { /* prvek zmizel */ }
  }
  function otevreneOkno() {
    const o = [...document.querySelectorAll('.okno-bg:not([hidden])')];
    return o.length ? o[o.length - 1].id : null;
  }
  async function vyzadujVozidlo() {
    if (aktivni()) return true;
    dlg().info('Nejdřív přidejte vozidlo.');
    otevriVozidlo(null);
    return false;
  }

  // ── formulář tankování ──────────────────────────────────────────────────────
  function naplnSelect(id, polozky, hodnota) {
    $(id).innerHTML = polozky.map(([k, n]) => `<option value="${esc(k)}">${esc(n)}</option>`).join('');
    if (hodnota != null) $(id).value = hodnota;
  }
  async function otevriTankovani(id) {
    if (!(await vyzadujVozidlo())) return;
    const t = id ? db.tankovani.find(x => x.id === id) : null;
    const v = t ? db.vozidla.find(x => x.id === t.vozidloId) : aktivni();
    stav.upravaTank = t ? t.id : null;
    stav.tankVozidlo = v.id;
    const posl = db.nastaveni.posledni || {};
    const paliva = [...new Set(J.palivaVozidla(v).concat(t ? [t.palivo] : []))];
    naplnSelect('tPalivo', paliva.map(p => [p, nazevPaliva(p)]));
    naplnSelect('tJizda', Object.entries(J.JIZDA).map(([k, n]) => [k, k ? n : '— neuvedeno —']));
    naplnSelect('tNabijeni', Object.entries(J.NABIJENI).map(([k, n]) => [k, k ? n : '— neuvedeno —']));
    $('tNadpis').innerHTML = (t ? '✏️ <span>Upravit tankování</span>' : '⛽ <span>Nové tankování</span>') + ` · ${ud(v.nazev)}`;
    $('tSmazat').hidden = !t;
    $('tUlozDalsi').hidden = !!t;
    stav.rezimTacho = t ? 'tacho' : (db.nastaveni.rezimTacho || 'tacho');
    if (t) {
      $('tDatum').value = t.datum; $('tCas').value = t.cas || '';
      nastavCislo('tTacho', t.tacho, 1);
      $('tPalivo').value = t.palivo; $('tDruh').value = t.druh;
      nastavCislo('tMnozstvi', t.mnozstvi, 3); nastavCislo('tJednCena', t.jednotkovaCena, 3); nastavCislo('tCelkem', t.celkem, 2);
      $('tPlna').checked = t.plna; $('tVynechano').checked = t.vynechano;
      $('tStanice').value = t.stanice; $('tJizda').value = t.jizda; $('tNabijeni').value = t.nabijeni; $('tPoznamka').value = t.poznamka;
      stav.zdrojCeny = 'jednotka';
    } else {
      $('tDatum').value = dnes(); $('tCas').value = '';
      $('tTacho').value = '';
      const p = posl.palivo && paliva.includes(posl.palivo) ? posl.palivo : paliva[0];
      $('tPalivo').value = p;
      $('tDruh').value = posl.palivo === p ? (posl.druh || '') : '';
      $('tMnozstvi').value = ''; $('tCelkem').value = '';
      const cena = (posl.ceny && posl.ceny[p]) != null ? posl.ceny[p] : (posl.palivo === p ? posl.cena : null);
      nastavCislo('tJednCena', cena, 3);
      $('tPlna').checked = posl.plna !== false; $('tVynechano').checked = false;
      $('tStanice').value = ''; $('tJizda').value = ''; $('tNabijeni').value = (posl.nabijeni && p === 'elektro') ? posl.nabijeni : ''; $('tPoznamka').value = '';
      stav.zdrojCeny = 'jednotka';
    }
    // našeptávání stanic a druhů z historie
    const stan = [...new Set(db.tankovani.map(x => x.stanice).filter(Boolean))].sort();
    $('dlStanice').innerHTML = stan.map(s => `<option value="${esc(s)}"></option>`).join('');
    nastavRezimTacho(stav.rezimTacho);
    priZmenePaliva(false);
    prepocitejTank();
    otevriOkno('okTankovani', t ? 'tMnozstvi' : 'tTacho');
  }
  function nastavRezimTacho(r) {
    stav.rezimTacho = r;
    document.querySelectorAll('[data-tacho]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tacho === r)));
    $('tTacho').placeholder = r === 'tacho' ? 'Stav tachometru' : 'Ujeto od minulého tankování';
  }
  function priZmenePaliva(cenaZPosledni) {
    const p = $('tPalivo').value;
    const j = jedn(p);
    $('tJedn').textContent = j; $('tJednCenaJ').textContent = 'Kč/' + j;
    $('tNabijeniPole').hidden = p !== 'elektro';
    $('tPlnaText').textContent = p === 'elektro' ? 'Nabito do plna (na obvyklou úroveň)' : 'Plná nádrž';
    const druhy = (J.PALIVA[p] || {}).druhy || [];
    const zHistorie = db.tankovani.filter(t => t.palivo === p && t.druh).map(t => t.druh);
    $('dlDruh').innerHTML = [...new Set(druhy.concat(zHistorie))].map(d => `<option value="${esc(d)}"></option>`).join('');
    $('tDruh').closest('.pole').hidden = p === 'elektro';
    if (cenaZPosledni) {
      const posl = db.nastaveni.posledni || {};
      const c = posl.ceny && posl.ceny[p];
      if (c != null && stav.zdrojCeny === 'jednotka') nastavCislo('tJednCena', c, 3);
      if (p === 'elektro' && posl.nabijeni) $('tNabijeni').value = posl.nabijeni;
    }
  }
  function ctiTankovani() {
    const vid = stav.tankVozidlo;
    const datum = $('tDatum').value, cas = $('tCas').value;
    let tacho = cteniCisla('tTacho');
    if (stav.rezimTacho === 'ujeto' && tacho != null) tacho = J.tachoZDenniho(db, vid, datum, cas, tacho, stav.upravaTank).tacho;
    const m = cteniCisla('tMnozstvi');
    const c = J.dopoctiCenu(m, cteniCisla('tJednCena'), cteniCisla('tCelkem'), stav.zdrojCeny);
    return {
      id: stav.upravaTank || '__novy__', vozidloId: vid, datum, cas, tacho, mnozstvi: m,
      jednotkovaCena: c.jednotkovaCena, celkem: c.celkem, palivo: $('tPalivo').value,
      druh: $('tPalivo').value === 'elektro' ? '' : $('tDruh').value.trim(),
      plna: $('tPlna').checked, vynechano: $('tVynechano').checked, stanice: $('tStanice').value.trim(),
      jizda: $('tJizda').value, nabijeni: $('tPalivo').value === 'elektro' ? $('tNabijeni').value : '', poznamka: $('tPoznamka').value.trim(),
    };
  }
  // živý přepočet: dopočet ceny, tachometr z denního počítadla, náhled spotřeby, varování
  function prepocitejTank(zdroj) {
    if (zdroj === 'jednotka' || zdroj === 'celkem') stav.zdrojCeny = zdroj;
    const m = cteniCisla('tMnozstvi');
    if (m > 0) {
      const c = J.dopoctiCenu(m, cteniCisla('tJednCena'), cteniCisla('tCelkem'), stav.zdrojCeny);
      if (stav.zdrojCeny === 'jednotka' && cteniCisla('tJednCena') != null) nastavCislo('tCelkem', c.celkem, 2);
      if (stav.zdrojCeny === 'celkem' && cteniCisla('tCelkem') != null) nastavCislo('tJednCena', c.jednotkovaCena, 3);
    }
    $('tCelkem').classList.toggle('dopocteno', stav.zdrojCeny === 'jednotka' && $('tCelkem').value !== '');
    $('tJednCena').classList.toggle('dopocteno', stav.zdrojCeny === 'celkem' && $('tJednCena').value !== '');
    const z = ctiTankovani();
    // informace u tachometru
    const pred = J.predchoziTankovani(db, z.vozidloId, z.datum, z.cas, stav.upravaTank);
    let info = '';
    if (pred) info = `<span>Minule</span> ${cis(pred.tacho, 1)} km (${dat(pred.datum)})`;
    if (stav.rezimTacho === 'ujeto') info += z.tacho != null ? ` → <span>tachometr</span> <b>${cis(z.tacho, 1)} km</b>` : '';
    else if (pred && z.tacho != null && z.tacho >= pred.tacho) info += ` → <span>ujeto</span> <b>${cis(z.tacho - pred.tacho, 1)} km</b>`;
    $('tTachoInfo').innerHTML = info;
    // náhled spotřeby
    const zz = Object.assign({}, z);
    let nahled = '';
    if (zz.tacho != null && zz.mnozstvi > 0) {
      const zkus = db.tankovani.filter(t => t.vozidloId === zz.vozidloId && t.id !== stav.upravaTank && t.palivo === zz.palivo).concat([J.normalizujTankovani(zz)]);
      const r = J.retezce(zkus, zz.vozidloId);
      const u = r.podleZaznamu[zz.id], st = r.stavZaznamu[zz.id];
      const j = jedn(zz.palivo);
      if (u) nahled = `<span>Spotřeba úseku plná–plná:</span> <b>${cis(u.spotreba, 2, 2)} ${j}/100 km</b> (${cis(u.mnozstvi, 2, 2)} ${j} / ${cis(u.km)} km${u.pocet > 1 ? `, ${u.pocet}× <span>tankování</span>` : ''})`;
      else if (st === 'doliti') nahled = 'Dolití – započítá se do spotřeby při nejbližší plné nádrži.';
      else if (st === 'preruseno') nahled = zz.plna ? 'Řetěz přerušen – měření spotřeby začne znovu od této plné nádrže.' : 'Řetěz přerušen – měření začne od další plné nádrže.';
      else if (st === 'start') nahled = 'První plná nádrž – spotřeba se ukáže při příští plné nádrži.';
      else if (st === 'mimo') nahled = 'Neplná nádrž před první plnou – do spotřeby se nezapočítá.';
    }
    $('tNahled').innerHTML = nahled;
    $('tNahled').hidden = !nahled;
    const varovani = J.zkontrolujTankovani(db, J.normalizujTankovani(Object.assign({}, z)), dnes())
      .filter(x => x.uroven === 'varovani' || stav.pokusUlozit);
    $('tVarovani').innerHTML = varovani.map(x => `<div class="${x.uroven === 'chyba' ? 'chyba' : ''}">${x.uroven === 'chyba' ? '⛔' : '⚠️'} ${esc(x.text)}</div>`).join('');
  }
  async function ulozTankovani(dalsi) {
    const z = ctiTankovani();
    const n = J.normalizujTankovani(Object.assign({}, z, { id: stav.upravaTank || J.noveId() }));
    const kontrola = J.zkontrolujTankovani(db, n, dnes());
    const chyby = kontrola.filter(x => x.uroven === 'chyba');
    if (chyby.length) { stav.pokusUlozit = true; prepocitejTank(); stav.pokusUlozit = false; dlg().chyba(chyby[0].text); return; }
    const varovani = kontrola.filter(x => x.uroven === 'varovani');
    if (varovani.length && !(await dlg().potvrd('Záznam vypadá podezřele:\n\n' + varovani.map(x => '• ' + x.text).join('\n') + '\n\nUložit přesto?', { ok: 'Uložit přesto', zrus: 'Opravit' }))) return;
    if (stav.upravaTank) {
      const i = db.tankovani.findIndex(t => t.id === stav.upravaTank);
      if (i >= 0) db.tankovani[i] = n;
    } else db.tankovani.push(n);
    db.tankovani.sort(J.porovnejTankovani);
    const posl = db.nastaveni.posledni = Object.assign({}, db.nastaveni.posledni || {});
    posl.palivo = n.palivo; posl.druh = n.druh; posl.plna = n.plna; posl.cena = n.jednotkovaCena;
    posl.ceny = Object.assign({}, posl.ceny || {}, n.jednotkovaCena != null ? { [n.palivo]: n.jednotkovaCena } : {});
    if (n.palivo === 'elektro') posl.nabijeni = n.nabijeni;
    db.nastaveni.rezimTacho = stav.rezimTacho;
    for (const k in prumeryCache) delete prumeryCache[k];
    uloz();
    const u = J.retezce(db.tankovani, n.vozidloId).podleZaznamu[n.id];
    dlg().info(u ? `Uloženo · spotřeba ${cis(u.spotreba, 2, 2)} ${jedn(n.palivo)}/100 km` : 'Uloženo');
    if (dalsi) {
      vykresli();
      const datum = $('tDatum').value;
      await otevriTankovani(null);
      $('tDatum').value = datum;
      prepocitejTank();
    } else { zavriOkno('okTankovani'); vykresli(); }
  }
  async function smazTankovani(id) {
    if (!(await dlg().potvrd('Smazat tento záznam tankování?', { ok: 'Smazat' }))) return;
    db.tankovani = db.tankovani.filter(t => t.id !== id);
    for (const k in prumeryCache) delete prumeryCache[k];
    uloz();
    if (!$('okTankovani').hidden) zavriOkno('okTankovani');
    vykresli();
  }

  // ── formulář nákladu ────────────────────────────────────────────────────────
  async function otevriNaklad(id, predvolba) {
    if (!(await vyzadujVozidlo())) return;
    const n = id ? db.naklady.find(x => x.id === id) : null;
    const v = n ? db.vozidla.find(x => x.id === n.vozidloId) : aktivni();
    stav.upravaNaklad = n ? n.id : null; stav.nakladVozidlo = v.id;
    naplnSelect('nKategorie', Object.entries(J.KATEGORIE).map(([k, x]) => [k, x.ikona + ' ' + x.nazev]));
    naplnSelect('nOpakovani', Object.entries(J.OPAKOVANI_NAZVY));
    $('nNadpis').innerHTML = (n ? '✏️ <span>Upravit náklad</span>' : '🧾 <span>Nový náklad</span>') + ` · ${ud(v.nazev)}`;
    $('nSmazat').hidden = !n;
    const x = n || Object.assign({ datum: dnes(), kategorie: 'servis', castka: null, tacho: null, opakovani: '', opakovatDo: '', poznamka: '' }, predvolba || {});
    $('nDatum').value = x.datum; $('nKategorie').value = x.kategorie; nastavCislo('nCastka', x.castka, 2);
    nastavCislo('nTacho', x.tacho, 1); $('nOpakovani').value = x.opakovani || ''; $('nDo').value = x.opakovatDo || ''; $('nPoznamka').value = x.poznamka || '';
    $('nDoPole').hidden = !$('nOpakovani').value;
    otevriOkno('okNaklad', n ? 'nCastka' : 'nKategorie');
  }
  async function ulozNaklad() {
    const castka = cteniCisla('nCastka');
    if (!J.platneDatum($('nDatum').value)) return dlg().chyba('Zadejte platné datum.');
    if (castka == null) return dlg().chyba('Zadejte částku.');
    const n = J.normalizujNaklad({
      id: stav.upravaNaklad || J.noveId(), vozidloId: stav.nakladVozidlo, datum: $('nDatum').value, kategorie: $('nKategorie').value,
      castka, tacho: cteniCisla('nTacho'), opakovani: $('nOpakovani').value, opakovatDo: $('nOpakovani').value ? $('nDo').value : '', poznamka: $('nPoznamka').value.trim(),
    });
    if (stav.upravaNaklad) { const i = db.naklady.findIndex(x => x.id === stav.upravaNaklad); if (i >= 0) db.naklady[i] = n; }
    else db.naklady.push(n);
    uloz(); zavriOkno('okNaklad'); vykresli(); dlg().info('Náklad uložen');
  }
  async function smazNaklad(id) {
    const n = db.naklady.find(x => x.id === id);
    if (!(await dlg().potvrd(n && n.opakovani ? 'Smazat opakovaný náklad včetně všech jeho plateb?' : 'Smazat tento náklad?', { ok: 'Smazat' }))) return;
    db.naklady = db.naklady.filter(x => x.id !== id);
    uloz();
    if (!$('okNaklad').hidden) zavriOkno('okNaklad');
    vykresli();
  }

  // ── formulář připomínky ─────────────────────────────────────────────────────
  async function otevriPripominku(id, typ) {
    if (!(await vyzadujVozidlo())) return;
    const p = id ? db.pripominky.find(x => x.id === id) : null;
    const v = p ? db.vozidla.find(x => x.id === p.vozidloId) : aktivni();
    stav.upravaPrip = p ? p.id : null; stav.pripVozidlo = v.id;
    naplnSelect('pTyp', Object.entries(J.TYPY_PRIPOMINEK).map(([k, x]) => [k, x.nazev]));
    $('pNadpis').innerHTML = (p ? '✏️ <span>Upravit připomínku</span>' : '🔔 <span>Nová připomínka</span>') + ` · ${ud(v.nazev)}`;
    $('pSmazat').hidden = !p;
    if (p) {
      $('pTyp').value = p.typ; $('pNazev').value = p.nazev; $('pDatum').value = p.datum; nastavCislo('pKm', p.km, 0);
      nastavCislo('pOpakMes', p.opakovaniMes || null, 0); nastavCislo('pOpakKm', p.opakovaniKm || null, 0);
      nastavCislo('pPredDni', p.predstihDni, 0); nastavCislo('pPredKm', p.predstihKm, 0); $('pPoznamka').value = p.poznamka;
    } else {
      $('pTyp').value = typ || 'stk';
      predlohaPripominky();
    }
    $('pPredDni').placeholder = String(db.nastaveni.predstihDni); $('pPredKm').placeholder = String(db.nastaveni.predstihKm);
    odhadPripominky();
    otevriOkno('okPripominka', p ? 'pNazev' : 'pDatum');
  }
  function predlohaPripominky() {
    const typ = $('pTyp').value, x = J.TYPY_PRIPOMINEK[typ];
    $('pNazev').value = typ === 'vlastni' ? '' : x.nazev;
    nastavCislo('pOpakMes', x.mes || null, 0);
    nastavCislo('pOpakKm', x.km || null, 0);
    $('pPredDni').value = ''; $('pPredKm').value = ''; $('pPoznamka').value = '';
    const v = db.vozidla.find(y => y.id === stav.pripVozidlo);
    const tacho = v ? J.aktualniTacho(db, v.id) : null;
    $('pKm').value = x.km && tacho != null ? String(Math.round((tacho + x.km) / 100) * 100) : '';
    const rok = +dnes().slice(0, 4);
    if (typ === 'pneuZima') $('pDatum').value = (dnes().slice(5) > '10-15' ? rok + 1 : rok) + '-10-15';
    else if (typ === 'pneuLeto') $('pDatum').value = (dnes().slice(5) > '04-15' ? rok + 1 : rok) + '-04-15';
    else $('pDatum').value = x.mes ? J.pridejMesice(dnes(), x.mes) : '';
    odhadPripominky();
  }
  function odhadPripominky() {
    const v = db.vozidla.find(y => y.id === stav.pripVozidlo);
    if (!v) return;
    const p = J.normalizujPripominku({ datum: $('pDatum').value, km: cteniCisla('pKm'), predstihDni: cteniCisla('pPredDni'), predstihKm: cteniCisla('pPredKm') });
    const s = J.stavPripominky(p, kontextPripominek(v));
    const tacho = J.aktualniTacho(db, v.id);
    let t = tacho != null ? `<span>Aktuální tachometr</span> ${cis(tacho)} km. ` : '';
    if (p.km != null && s.odhadKm) t += `<span>Odhad dosažení</span> ${cis(p.km)} km: <b>${dat(s.odhadKm)}</b>`;
    else if (p.km != null) t += 'Datum dosažení km zatím nelze odhadnout (málo záznamů).';
    $('pOdhad').innerHTML = t;
  }
  function ulozPripominku() {
    const nazev = $('pNazev').value.trim();
    if (!nazev) return dlg().chyba('Zadejte název připomínky.');
    if (!$('pDatum').value && cteniCisla('pKm') == null) return dlg().chyba('Zadejte termín – datum, stav km, nebo obojí.');
    const puvodni = stav.upravaPrip ? db.pripominky.find(x => x.id === stav.upravaPrip) : null;
    const p = J.normalizujPripominku({
      id: stav.upravaPrip || J.noveId(), vozidloId: stav.pripVozidlo, typ: $('pTyp').value, nazev, datum: $('pDatum').value,
      km: cteniCisla('pKm'), opakovaniMes: cteniCisla('pOpakMes'), opakovaniKm: cteniCisla('pOpakKm'),
      predstihDni: cteniCisla('pPredDni'), predstihKm: cteniCisla('pPredKm'), poznamka: $('pPoznamka').value.trim(),
      historie: puvodni ? puvodni.historie : [], hotovo: false,
    });
    if (puvodni) db.pripominky[db.pripominky.indexOf(puvodni)] = p; else db.pripominky.push(p);
    uloz(); zavriOkno('okPripominka'); vykresli(); dlg().info('Připomínka uložena');
  }
  async function smazPripominku(id) {
    if (!(await dlg().potvrd('Smazat připomínku?', { ok: 'Smazat' }))) return;
    db.pripominky = db.pripominky.filter(x => x.id !== id);
    uloz();
    if (!$('okPripominka').hidden) zavriOkno('okPripominka');
    vykresli();
  }
  function otevriSplneni(id) {
    const p = db.pripominky.find(x => x.id === id);
    if (!p) return;
    stav.splnovana = id;
    $('sNadpis').innerHTML = `✓ <span>Splněno</span> · ${ud(p.nazev)}`;
    $('sDatum').value = dnes();
    nastavCislo('sTacho', J.aktualniTacho(db, p.vozidloId), 0);
    $('sCastka').value = '';
    naplnSelect('sKategorie', Object.entries(J.KATEGORIE).map(([k, x]) => [k, x.ikona + ' ' + x.nazev]), J.TYPY_PRIPOMINEK[p.typ].kategorie);
    $('sInfo').innerHTML = p.opakovaniMes || p.opakovaniKm
      ? `<span>Připomínka se posune</span>${p.opakovaniMes ? ` <span>o</span> ${p.opakovaniMes} <span>měs.</span>` : ''}${p.opakovaniKm ? ` <span>a</span> ${cis(p.opakovaniKm)} km` : ''} <span>od data a km splnění.</span>`
      : 'Jednorázová připomínka se označí jako splněná.';
    otevriOkno('okSplneno', 'sDatum');
  }
  function ulozSplneni() {
    const p = db.pripominky.find(x => x.id === stav.splnovana);
    if (!p) return zavriOkno('okSplneno');
    if (!J.platneDatum($('sDatum').value)) return dlg().chyba('Zadejte platné datum.');
    const tacho = cteniCisla('sTacho');
    db.pripominky[db.pripominky.indexOf(p)] = J.splnPripominku(p, { datum: $('sDatum').value, tacho });
    const castka = cteniCisla('sCastka');
    if (castka) db.naklady.push(J.normalizujNaklad({ vozidloId: p.vozidloId, datum: $('sDatum').value, kategorie: $('sKategorie').value, castka, tacho, poznamka: p.nazev }));
    uloz(); zavriOkno('okSplneno'); vykresli();
    dlg().info(castka ? 'Splněno, náklad zapsán' : 'Splněno');
  }

  // ── formulář vozidla ────────────────────────────────────────────────────────
  function otevriVozidlo(id) {
    const v = id ? db.vozidla.find(x => x.id === id) : null;
    stav.upravaVozidla = v ? v.id : null;
    naplnSelect('vPohon', Object.entries(J.POHONY).map(([k, x]) => [k, x.nazev]));
    $('vNadpis').innerHTML = v ? `✏️ <span>Upravit vozidlo</span> · ${ud(v.nazev)}` : '🚗 <span>Nové vozidlo</span>';
    $('vSmazat').hidden = !v;
    const x = v || J.normalizujVozidlo({ nazev: '' });
    $('vNazev').value = v ? x.nazev : ''; $('vSpz').value = x.spz; $('vVin').value = x.vin; nastavCislo('vRok', x.rok, 0);
    $('vPohon').value = x.pohon; $('vSpal').value = x.spalovaci;
    nastavCislo('vNadrz', x.nadrz, 1); nastavCislo('vNadrzAlt', x.nadrzAlt, 1); nastavCislo('vBaterie', x.baterie, 1);
    $('vNorma').value = x.norma; nastavCislo('vNormaSpal', x.normaSpal, 2); nastavCislo('vNormaAlt', x.normaAlt, 2); nastavCislo('vNormaEl', x.normaEl, 2);
    nastavCislo('vTachoStart', x.tachoStart, 1); $('vDatumPor').value = x.datumPorizeni; nastavCislo('vCenaPor', x.cenaPorizeni, 0);
    nastavCislo('vHodnota', x.hodnotaNyni, 0); $('vArchiv').checked = x.archiv; $('vDatumProd').value = x.datumProdeje;
    nastavCislo('vCenaProd', x.cenaProdeje, 0); $('vPoznamka').value = x.poznamka;
    poliaVozidla();
    otevriOkno('okVozidlo', 'vNazev');
  }
  function poliaVozidla() {
    const p = $('vPohon').value;
    const paliva = J.palivaVozidla({ pohon: p, spalovaci: $('vSpal').value });
    const spal = paliva.some(x => x === 'benzin' || x === 'nafta');
    const alt = paliva.find(x => x === 'lpg' || x === 'cng');
    $('vSpalPole').hidden = !(p === 'hybrid' || p === 'phev');
    $('vNadrzPole').hidden = !spal; $('vNormaSpalPole').hidden = !spal;
    $('vNadrzAltPole').hidden = !alt; $('vNormaAltPole').hidden = !alt;
    $('vBateriePole').hidden = !paliva.includes('elektro'); $('vNormaElPole').hidden = !paliva.includes('elektro');
    if (alt) {
      $('vNadrzAltL').textContent = alt === 'cng' ? 'Nádrž CNG' : 'Nádrž LPG';
      $('vNadrzAltJ').textContent = alt === 'cng' ? 'kg' : 'l';
      $('vNormaAltL').textContent = alt === 'cng' ? 'CNG' : 'LPG';
      $('vNormaAltJ').textContent = alt === 'cng' ? 'kg/100 km' : 'l/100 km';
    }
    $('vNormaSpalPole').querySelector('label').textContent = paliva.includes('nafta') ? 'Nafta' : 'Benzín';
    const arch = $('vArchiv').checked;
    $('vProdejDatumPole').hidden = !arch; $('vProdejCenaPole').hidden = !arch;
  }
  function ulozVozidlo() {
    const nazev = $('vNazev').value.trim();
    if (!nazev) return dlg().chyba('Zadejte název vozidla.');
    const puvodni = stav.upravaVozidla ? db.vozidla.find(x => x.id === stav.upravaVozidla) : null;
    const v = J.normalizujVozidlo({
      id: puvodni ? puvodni.id : J.noveId(), nazev, spz: $('vSpz').value.trim(), vin: $('vVin').value.trim().toUpperCase(), rok: cteniCisla('vRok'),
      pohon: $('vPohon').value, spalovaci: $('vSpal').value, nadrz: cteniCisla('vNadrz'), nadrzAlt: cteniCisla('vNadrzAlt'), baterie: cteniCisla('vBaterie'),
      norma: $('vNorma').value, normaSpal: cteniCisla('vNormaSpal'), normaAlt: cteniCisla('vNormaAlt'), normaEl: cteniCisla('vNormaEl'),
      tachoStart: cteniCisla('vTachoStart'), datumPorizeni: $('vDatumPor').value, cenaPorizeni: cteniCisla('vCenaPor'), hodnotaNyni: cteniCisla('vHodnota'),
      archiv: $('vArchiv').checked, datumProdeje: $('vArchiv').checked ? $('vDatumProd').value : '', cenaProdeje: $('vArchiv').checked ? cteniCisla('vCenaProd') : null,
      poznamka: $('vPoznamka').value.trim(),
    });
    if (puvodni) db.vozidla[db.vozidla.indexOf(puvodni)] = v;
    else { db.vozidla.push(v); db.nastaveni.aktivniVozidlo = v.id; }
    for (const k in prumeryCache) delete prumeryCache[k];
    uloz(); zavriOkno('okVozidlo'); vykresli();
    dlg().info(puvodni ? 'Vozidlo uloženo' : 'Vozidlo přidáno – teď můžete zapsat tankování (N)');
  }
  async function smazVozidlo(id) {
    const v = db.vozidla.find(x => x.id === id);
    if (!v) return;
    const n = db.tankovani.filter(t => t.vozidloId === id).length + db.naklady.filter(t => t.vozidloId === id).length;
    if (!(await dlg().potvrd(`Smazat vozidlo „${v.nazev}“ včetně ${n} záznamů a připomínek? Prodané vozidlo raději archivujte – zůstanou statistiky.`, { ok: 'Smazat natrvalo' }))) return;
    db.vozidla = db.vozidla.filter(x => x.id !== id);
    db.tankovani = db.tankovani.filter(x => x.vozidloId !== id);
    db.naklady = db.naklady.filter(x => x.vozidloId !== id);
    db.pripominky = db.pripominky.filter(x => x.vozidloId !== id);
    if (db.nastaveni.aktivniVozidlo === id) db.nastaveni.aktivniVozidlo = (db.vozidla.find(x => !x.archiv) || db.vozidla[0] || {}).id || null;
    uloz();
    if (!$('okVozidlo').hidden) zavriOkno('okVozidlo');
    vykresli();
  }
  function prepniArchiv(id) {
    const v = db.vozidla.find(x => x.id === id);
    if (!v) return;
    if (!v.archiv) return otevriVozidlo(id), setTimeout(() => { $('vArchiv').checked = true; poliaVozidla(); $('vDatumProd').value = $('vDatumProd').value || dnes(); $('vDatumProd').focus(); }, 40);
    v.archiv = false; uloz(); vykresli(); dlg().info('Vozidlo obnoveno z archivu');
  }

  // ── grafy ───────────────────────────────────────────────────────────────────
  const grafy = {};
  const grafDef = {};
  let grafZvetseny = null;
  let platnoBarev = null;
  // barvy z CSS proměnných → rgb pro Chart.js (přes 1×1 plátno, umí i color-mix)
  function barva(css, alfa) {
    const sonda = document.createElement('span');
    sonda.style.color = css; sonda.style.display = 'none';
    document.body.appendChild(sonda);
    const c = getComputedStyle(sonda).color;
    sonda.remove();
    if (!platnoBarev) { platnoBarev = document.createElement('canvas'); platnoBarev.width = platnoBarev.height = 1; }
    const ctx = platnoBarev.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = '#000'; ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return alfa == null ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alfa})`;
  }
  function paleta() {
    return {
      text: barva('var(--text-muted)'), mrizka: barva('var(--border)'), plocha: barva('var(--bg-elevated)'),
      akc: barva('var(--accent)'), akcSoft: barva('var(--accent)', 0.15), slaby: barva('var(--text-faint)'),
      ok: barva('var(--ok)'), warn: barva('var(--warn)'), danger: barva('var(--danger)'),
      skupiny: {
        palivo: barva('var(--accent)'),
        udrzba: barva('color-mix(in srgb, var(--warn) 80%, var(--danger))'),
        pojisteni: barva('var(--ok)'),
        poplatky: barva('color-mix(in srgb, var(--accent) 45%, var(--danger))'),
        financovani: barva('var(--danger)'),
        ostatni: barva('var(--text-faint)'),
      },
    };
  }
  function zrusGrafy() {
    for (const k of Object.keys(grafy)) { grafy[k].destroy(); delete grafy[k]; }
  }
  const MESICE = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
  function popisMesice(m) {
    const d = new Date(+m.slice(0, 4), +m.slice(5, 7) - 1, 1);
    return d.toLocaleDateString(jazyk(), { month: 'short', year: '2-digit' });
  }
  function kratkeDatum(d) {
    const x = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
    return x.toLocaleDateString(jazyk(), { day: 'numeric', month: 'numeric', year: '2-digit' });
  }
  function vykresliGrafy() {
    zrusGrafy();
    const v = aktivni();
    const mrizka = $('grafyMrizka');
    if (!v || typeof Chart === 'undefined') {
      $('grafyPrazdne').innerHTML = v ? '<div class="prazdne">Knihovnu grafů se nepodařilo načíst.</div>' : prazdneBezVozidla();
      mrizka.hidden = true; $('staniceTabulka').hidden = true; $('grafPalivoObal').hidden = true;
      return;
    }
    $('grafyPrazdne').innerHTML = '';
    mrizka.hidden = false; $('staniceTabulka').hidden = false;
    const ob = obdobi();
    const vse = db.tankovani.filter(t => t.vozidloId === v.id);
    const paliva = [...new Set(J.palivaVozidla(v).concat(vse.map(t => t.palivo)))];
    if (!paliva.includes(stav.grafPalivo)) stav.grafPalivo = paliva[0];
    $('grafPalivo').innerHTML = paliva.map(p => `<option value="${p}">${esc(nazevPaliva(p))}</option>`).join('');
    $('grafPalivo').value = stav.grafPalivo;
    $('grafPalivoObal').hidden = paliva.length < 2;
    $('grafKlouzavy').value = String(db.nastaveni.klouzavy || 3);
    const pal = stav.grafPalivo, j = jedn(pal);
    const P = paleta();
    Chart.defaults.color = P.text;
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.font.size = 11;
    Chart.defaults.locale = jazyk();
    Chart.defaults.borderColor = P.mrizka;

    const useky = J.retezce(db.tankovani, v.id).useky.filter(u => u.palivo === pal);
    const uO = useky.filter(u => J.vObdobi(u.do, ob));
    const n = +db.nastaveni.klouzavy || 3;
    const klouz = J.klouzavyPrumer(useky, n);
    const klouzO = useky.map((u, i) => [u, klouz[i]]).filter(([u]) => J.vObdobi(u.do, ob)).map(x => x[1]);
    const norma = J.normaSpotreby(v, pal);
    const rada = J.mesicniRada(db, v.id, ob, dnes());
    const sCenou = vse.filter(t => t.palivo === pal && t.jednotkovaCena != null && J.vObdobi(t.datum, ob)).sort(J.porovnejTankovani);
    const sez = J.sezonnost(useky.filter(u => J.vObdobi(u.do, ob)));
    const od = J.odecty(db, v.id);
    const proj = J.projekceTachometru(od, 12);
    const st = J.stanice(db, v.id, pal, ob).filter(x => x.prumCena != null).slice(0, 10);

    const osy = (jedn, x) => ({
      x: Object.assign({ grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 10 } }, x || {}),
      y: { grid: { color: P.mrizka, drawBorder: false }, title: { display: !!jedn, text: jedn } },
    });
    const zaklad = (jednY, legenda, x) => ({
      responsive: true, maintainAspectRatio: false, animation: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: !!legenda, labels: { boxWidth: 12, boxHeight: 12 } } },
      scales: osy(jednY, x),
    });
    const lomena = (barvaC, extra) => Object.assign({ borderColor: barvaC, backgroundColor: barvaC, borderWidth: 2, pointRadius: 3, pointHoverRadius: 5, tension: 0.2 }, extra || {});

    grafDef.chSpotreba = uO.length >= 2 && (() => ({
      type: 'line',
      data: {
        labels: uO.map(u => kratkeDatum(u.do)),
        datasets: [
          lomena(P.akc, { label: `Spotřeba (${j}/100 km)`, data: uO.map(u => +u.spotreba.toFixed(2)), showLine: true, borderWidth: 1.5 }),
          lomena(P.warn, { label: `Klouzavý průměr (${n})`, data: klouzO.map(x => +x.toFixed(2)), pointRadius: 0, tension: 0.3 }),
        ].concat(norma ? [lomena(P.slaby, { label: `${v.norma} ${String(norma).replace('.', ',')}`, data: uO.map(() => norma), pointRadius: 0, borderDash: [6, 4], borderWidth: 1.5 })] : []),
      },
      options: Object.assign(zaklad(`${j}/100 km`, true), {
        plugins: { legend: { display: true, labels: { boxWidth: 12, boxHeight: 12 } },
          tooltip: { callbacks: { afterBody: it => { const u = uO[it[0].dataIndex]; return u ? `${cis(u.mnozstvi, 2, 2)} ${j} / ${cis(u.km)} km` : ''; } } } },
      }),
    }));
    grafDef.chCena = sCenou.length >= 2 && (() => ({
      type: 'line',
      data: { labels: sCenou.map(t => kratkeDatum(t.datum)), datasets: [lomena(P.akc, { label: `Kč/${j}`, data: sCenou.map(t => t.jednotkovaCena), backgroundColor: P.akcSoft, fill: true, pointRadius: 2 })] },
      options: zaklad(`Kč/${j}`, false),
    }));
    const skupinyPouzite = Object.keys(J.SKUPINY).filter(s => rada.some(m => m.skupiny[s] > 0));
    grafDef.chNaklady = skupinyPouzite.length > 0 && (() => ({
      type: 'bar',
      data: {
        labels: rada.map(m => popisMesice(m.mesic)),
        datasets: skupinyPouzite.map(s => ({ label: J.SKUPINY[s], data: rada.map(m => Math.round(m.skupiny[s] || 0)), backgroundColor: P.skupiny[s],
          borderColor: P.plocha, borderWidth: { top: 0, bottom: 0, left: 0, right: 0 }, borderSkipped: false, stack: 'n' })),
      },
      options: Object.assign(zaklad('Kč', true), { scales: Object.assign(osy('Kč'), { x: { stacked: true, grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 8 } }, y: { stacked: true, grid: { color: P.mrizka, drawBorder: false }, title: { display: true, text: 'Kč' } } }) }),
    }));
    grafDef.chKm = rada.some(m => m.km > 0) && (() => ({
      type: 'bar',
      data: { labels: rada.map(m => popisMesice(m.mesic)), datasets: [{ label: 'km', data: rada.map(m => m.km), backgroundColor: P.ok, borderRadius: 3 }] },
      options: zaklad('km', false),
    }));
    const uC = uO.filter(u => u.kc100 != null);
    grafDef.chKc100 = uC.length >= 2 && (() => ({
      type: 'line',
      data: { labels: uC.map(u => kratkeDatum(u.do)), datasets: [lomena(P.warn, { label: 'Kč/100 km', data: uC.map(u => Math.round(u.kc100)) })] },
      options: zaklad('Kč/100 km', false),
    }));
    grafDef.chSezona = sez.filter(x => x.spotreba != null).length >= 2 && (() => ({
      type: 'bar',
      data: { labels: MESICE.map((_, i) => new Date(2026, i, 1).toLocaleDateString(jazyk(), { month: 'short' })),
        datasets: [{ label: `${j}/100 km`, data: sez.map(x => x.spotreba != null ? +x.spotreba.toFixed(2) : null), backgroundColor: P.akc, borderRadius: 3 }] },
      options: Object.assign(zaklad(`${j}/100 km`, false), {
        plugins: { legend: { display: false }, tooltip: { callbacks: { afterBody: it => `${sez[it[0].dataIndex].pocet}× úsek` } } },
      }),
    }));
    grafDef.chTacho = od.length >= 2 && (() => ({
      type: 'line',
      data: { datasets: [
        lomena(P.akc, { label: 'Tachometr', data: (ob.od ? od.filter(o => o.datum >= ob.od) : od).map(o => ({ x: J.den(o.datum), y: o.tacho })), pointRadius: 2, tension: 0 }),
        lomena(P.slaby, { label: 'Projekce podle průměrného nájezdu', data: proj.map(o => ({ x: J.den(o.datum), y: o.tacho })), pointRadius: 0, borderDash: [6, 4], tension: 0 }),
      ] },
      options: Object.assign(zaklad('km', true, { type: 'linear', ticks: { maxRotation: 0, autoSkipPadding: 14, callback: x => kratkeDatum(J.zDne(x)) } }), {
        interaction: { mode: 'nearest', intersect: false },
        plugins: { legend: { display: true, labels: { boxWidth: 12, boxHeight: 12 } },
          tooltip: { callbacks: { title: it => dat(J.zDne(it[0].parsed.x)), label: it => `${it.dataset.label}: ${cis(it.parsed.y)} km` } } },
      }),
    }));
    // stanice: odchylka průměrné ceny od průměru všech stanic (sloupce od nuly, bez useknuté osy)
    const prumSt = st.length ? st.reduce((a, x) => a + x.prumCena * x.mnozstvi, 0) / st.reduce((a, x) => a + x.mnozstvi, 0) : 0;
    grafDef.chStanice = st.length >= 2 && (() => ({
      type: 'bar',
      data: { labels: st.map(x => x.stanice.length > 22 ? x.stanice.slice(0, 21) + '…' : x.stanice),
        datasets: [{ label: `Kč/${j}`, data: st.map(x => +(x.prumCena - prumSt).toFixed(2)),
          backgroundColor: st.map(x => x.prumCena <= prumSt ? P.ok : P.danger), borderRadius: 3 }] },
      options: Object.assign(zaklad(`Kč/${j}`, false, {}), {
        indexAxis: 'y',
        scales: { x: { grid: { color: P.mrizka, drawBorder: false }, title: { display: true, text: `Kč/${j} oproti průměru ${cis(prumSt, 2, 2)}` } }, y: { grid: { display: false } } },
        plugins: { legend: { display: false }, tooltip: { callbacks: {
          title: it => st[it[0].dataIndex].stanice,
          label: it => { const x = st[it[0] ? it[0].dataIndex : it.dataIndex]; return `${cis(x.prumCena, 2, 2)} Kč/${j} (${x.prumCena - prumSt > 0 ? '+' : ''}${cis(x.prumCena - prumSt, 2, 2)})`; },
          afterBody: it => { const x = st[it[0].dataIndex]; return [`${x.pocet}× tankování`, x.spotreba != null ? `spotřeba ${cis(x.spotreba, 2, 2)} ${j}/100 km` : '']; } } } },
      }),
    }));
    const prazdno = {
      chSpotreba: 'Spotřeba se ukáže po aspoň dvou úsecích plná–plná.', chCena: 'Málo tankování s cenou.', chNaklady: 'Žádné náklady v období.',
      chKm: 'Málo záznamů tachometru.', chKc100: 'Málo úseků s cenou.', chSezona: 'Málo úseků v různých měsících.',
      chTacho: 'Málo záznamů tachometru.', chStanice: 'Srovnání potřebuje tankování aspoň u dvou různých stanic.',
    };
    for (const id of Object.keys(prazdno)) {
      const platno = $(id), box = platno.parentElement;
      box.querySelector('.graf-prazdny')?.remove();
      platno.hidden = !grafDef[id];
      if (grafDef[id]) grafy[id] = new Chart(platno, grafDef[id]());
      else box.insertAdjacentHTML('beforeend', `<div class="graf-prazdny">${prazdno[id]}</div>`);
    }
    // tabulka stanic (přístupná alternativa grafu)
    const vsechnyStanice = J.stanice(db, v.id, pal, ob);
    $('staniceTabulka').innerHTML = `<h3>⛽ Čerpací stanice · ${esc(nazevPaliva(pal))} · ${esc(popisObdobi())}</h3>` + (vsechnyStanice.length
      ? `<div class="tab-obal" style="border:0"><table class="tab"><thead><tr><th>Stanice</th><th class="c">Tankování</th><th class="c">Množství</th><th class="c">Průměrná cena</th><th class="c">Spotřeba úseků</th></tr></thead><tbody>${
        vsechnyStanice.map(x => `<tr><td>${ud(x.stanice)}</td><td class="c">${x.pocet}</td><td class="c">${cis(x.mnozstvi, 1, 1)} ${j}</td>
          <td class="c">${x.prumCena != null ? cis(x.prumCena, 2, 2) + ' Kč/' + j : '—'}</td><td class="c">${x.spotreba != null ? cis(x.spotreba, 2, 2) + ' ' + j + '/100 km' : '—'}</td></tr>`).join('')}</tbody></table></div>
        <p class="pozn" style="margin-top:6px">Spotřeba stanice = vážený průměr úseků, které začaly plnou nádrží na této stanici (jezdilo se na její palivo).</p>`
      : '<p class="ztlum">Vyplňujte u tankování čerpací stanici – uvidíte, kde tankujete nejlevněji.</p>');
  }
  function zvetsiGraf(id) {
    if (!grafDef[id]) return;
    const cfg = grafDef[id]();
    const font = { size: 13 };
    cfg.options.plugins = cfg.options.plugins || {};
    cfg.options.plugins.legend = Object.assign({}, cfg.options.plugins.legend, { labels: { boxWidth: 14, boxHeight: 14, font } });
    for (const osa of Object.values(cfg.options.scales || {})) { osa.ticks = Object.assign({}, osa.ticks, { font }); if (osa.title) osa.title.font = font; }
    $('gNadpis').textContent = document.querySelector(`[data-graf="${id}"] h3`).textContent;
    otevriOkno('okGraf');
    if (grafZvetseny) grafZvetseny.destroy();
    grafZvetseny = new Chart($('gPlatno'), cfg);
  }

  // ── export / import ─────────────────────────────────────────────────────────
  function stahni(text, nazev, typ) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: typ }));
    a.download = nazev;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const bezpecneJmeno = s => String(s || 'vozidlo').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w-]+/g, '_').slice(0, 40);
  function exportJson() {
    const data = Object.assign({}, db, { exportovano: new Date().toISOString(), zdroj: 'Spotřeba auta (webapp_auto)' });
    stahni(JSON.stringify(data, null, 1), `kniha_vozidla_${dnes()}.json`, 'application/json');
  }
  function exportCsv(druh) {
    const v = aktivni();
    if (!v) return dlg().info('Nejdřív přidejte vozidlo.');
    const text = druh === 'tank' ? J.exportTankovaniCsv(db, v.id) : J.exportNakladuCsv(db, v.id);
    stahni(text, `${druh === 'tank' ? 'tankovani' : 'naklady'}_${bezpecneJmeno(v.nazev)}_${dnes()}.csv`, 'text/csv;charset=utf-8');
  }
  function nactiSoubor(soubor) {
    return new Promise((ok, chyba) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => chyba(r.error); r.readAsText(soubor, 'utf-8'); });
  }
  async function priJsonSouboru(soubor) {
    let data;
    try { data = JSON.parse(await nactiSoubor(soubor)); } catch (e) { return dlg().chyba('Soubor není platný JSON: ' + e.message); }
    if (!J.jeNovyFormat(data) && !J.jeStaryFormat(data)) return dlg().chyba('Soubor neobsahuje data knihy vozidla.');
    const n = J.normalizuj(data);
    stav.importJson = n;
    $('ijInfo').innerHTML = `<p>${J.jeStaryFormat(data) ? '<span>Záloha ze starší verze stránky (bude převedena).</span>' : '<span>Záloha knihy vozidla.</span>'}</p>
      <ul style="margin:8px 0 8px 20px"><li><span>Vozidla</span> (${n.vozidla.length}): ${n.vozidla.map(v => ud(v.nazev)).join(', ') || '—'}</li>
      <li>${n.tankovani.length} <span>tankování</span></li><li>${n.naklady.length} <span>nákladů</span></li><li>${n.pripominky.length} <span>připomínek</span></li></ul>
      <p class="pozn"><b>Přidat</b> = vozidla ze souboru se přidají k vašim (jako nová vozidla). <b>Nahradit</b> = vaše současná data se zahodí.${ukazka ? ' <span>Ukázka se nejdřív ukončí.</span>' : ''}</p>`;
    otevriOkno('okImportJson', 'ijSloucit');
  }
  async function dokonciImportJson(nahradit) {
    const n = stav.importJson;
    if (!n) return;
    if (ukazka) ukoncitUkazku(true);
    if (nahradit) {
      const mam = db.vozidla.length + db.tankovani.length;
      if (mam && !(await dlg().potvrd('Opravdu nahradit všechna současná data obsahem zálohy? Doporučujeme nejdřív exportovat zálohu současných dat.', { ok: 'Nahradit' }))) return;
      const pohled = db.nastaveni.pohled;
      db = n; db.nastaveni.pohled = pohled;
      if (!db.vozidla.find(v => v.id === db.nastaveni.aktivniVozidlo)) db.nastaveni.aktivniVozidlo = (db.vozidla[0] || {}).id || null;
    } else {
      const r = J.sluc(db, n);
      if (!aktivni() && db.vozidla.length) db.nastaveni.aktivniVozidlo = db.vozidla[0].id;
      void r;
    }
    jenCteni = false;
    for (const k in prumeryCache) delete prumeryCache[k];
    uloz(); zavriOkno('okImportJson'); stav.importJson = null; vykresli();
    dlg().info(nahradit ? 'Data obnovena ze zálohy' : `Přidáno vozidel: ${n.vozidla.length}`);
  }
  // import CSV tankování s náhledem
  const POLE_CSV = [['', '— nepoužít —'], ['datum', 'Datum'], ['cas', 'Čas'], ['tacho', 'Tachometr'], ['ujeto', 'Ujeto od minula'], ['mnozstvi', 'Množství'],
    ['jednotkovaCena', 'Cena za jednotku'], ['celkem', 'Celkem Kč'], ['palivo', 'Palivo'], ['druh', 'Druh paliva'], ['plna', 'Plná (ano/ne)'],
    ['castecna', 'Částečná (ano/ne)'], ['vynechano', 'Vynecháno předchozí'], ['stanice', 'Stanice'], ['jizda', 'Jízda'], ['nabijeni', 'Nabíjení'], ['poznamka', 'Poznámka'], ['jednotka', 'Jednotka']];
  async function otevriImportCsv() {
    if (!(await vyzadujVozidlo())) return;
    stav.importCsv = { vozidloId: aktivni().id, text: '', mapa: null };
    $('icVozidlo').innerHTML = ud(aktivni().nazev);
    $('icText').value = ''; $('icMapovani').innerHTML = ''; $('icSouhrn').textContent = ''; $('icNahled').hidden = true; $('icChyby').innerHTML = '';
    $('icImport').disabled = true; $('icImport').textContent = 'Importovat';
    otevriOkno('okImportCsv', 'icVybrat');
  }
  function rozborCsv() {
    const s = stav.importCsv;
    if (!s) return;
    s.text = $('icText').value;
    if (!s.text.trim()) { $('icMapovani').innerHTML = ''; $('icSouhrn').textContent = ''; $('icNahled').hidden = true; $('icChyby').innerHTML = ''; $('icImport').disabled = true; return; }
    const r = J.importTankovaniCsv(s.text, db, s.vozidloId, s.mapa);
    s.vysledek = r;
    $('icMapovani').innerHTML = r.hlavicka.map((h, i) => `<label><span data-i18n="ne">${esc(h || '(sloupec ' + (i + 1) + ')')}</span><select data-sloupec="${i}">${POLE_CSV.map(([k, n]) => `<option value="${k}"${(r.mapovani[i] || '') === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`).join('');
    const bez = $('icBezDuplicit').checked;
    const dup = r.zaznamy.filter(z => z.duplicitni).length;
    const pocet = r.zaznamy.length - (bez ? dup : 0);
    $('icSouhrn').innerHTML = `<span>Rozpoznáno</span> ${r.zaznamy.length} <span>záznamů</span>${dup ? `, <span>z toho</span> ${dup} <span>už v evidenci je</span>` : ''}${r.preskoceno ? `, ${r.preskoceno} <span>řádků přeskočeno</span>` : ''}.`;
    $('icChyby').innerHTML = r.chyby.slice(0, 30).map(c => `<div><span>Řádek</span> ${c.radek}: ${esc(c.text)}</div>`).join('') + (r.chyby.length > 30 ? `<div>… +${r.chyby.length - 30}</div>` : '');
    if (r.zaznamy.length) {
      $('icNahled').hidden = false;
      $('icNahled').innerHTML = `<table class="tab"><thead><tr><th>Datum</th><th class="c">Tachometr</th><th class="c">Množství</th><th class="c">Cena/j.</th><th class="c">Celkem</th><th>Palivo</th><th>Plná</th><th>Stanice</th><th>Poznámka</th></tr></thead><tbody>${
        r.zaznamy.slice(0, 200).map(z => `<tr class="${z.duplicitni ? 'duplicitni' : ''}"><td>${dat(z.datum)} ${esc(z.cas)}</td><td class="c">${cis(z.tacho, 1)}</td><td class="c">${cis(z.mnozstvi, 2, 2)} ${jedn(z.palivo)}</td>
          <td class="c">${z.jednotkovaCena != null ? cis(z.jednotkovaCena, 3, 2) : '—'}</td><td class="c">${z.celkem != null ? cis(z.celkem, 2) : '—'}</td><td>${esc(nazevPaliva(z.palivo))}</td>
          <td>${z.plna ? '✓' : '½'}${z.vynechano ? ' ⚠' : ''}</td><td>${ud(z.stanice)}</td><td class="pozn-bunka">${ud(z.poznamka)}</td></tr>`).join('')}</tbody></table>`;
    } else $('icNahled').hidden = true;
    $('icImport').disabled = pocet <= 0;
    $('icImport').textContent = pocet > 0 ? `Importovat ${pocet} záznamů` : 'Importovat';
  }
  function dokonciImportCsv() {
    const s = stav.importCsv;
    if (!s || !s.vysledek) return;
    const bez = $('icBezDuplicit').checked;
    const nove = s.vysledek.zaznamy.filter(z => !(bez && z.duplicitni)).map(z => { const x = Object.assign({}, z); delete x.duplicitni; x.id = J.noveId(); return x; });
    db.tankovani.push(...nove);
    db.tankovani.sort(J.porovnejTankovani);
    for (const k in prumeryCache) delete prumeryCache[k];
    uloz(); zavriOkno('okImportCsv'); stav.importCsv = null;
    db.nastaveni.pohled = 'tankovani'; vykresli();
    dlg().info(`Importováno ${nove.length} tankování`);
  }

  // ── ukázka, nastavení, smazání ──────────────────────────────────────────────
  async function spustitUkazku() {
    if (ukazka) return ukoncitUkazku();
    ukazka = { db };
    db = J.ukazkovaData(dnes());
    db.nastaveni.pohled = 'prehled';
    for (const k in prumeryCache) delete prumeryCache[k];
    vykresli();
    dlg().info('Ukázková data – zkoušejte cokoli, nic se neuloží.');
  }
  function ukoncitUkazku(tise) {
    if (!ukazka) return;
    db = ukazka.db; ukazka = null;
    for (const k in prumeryCache) delete prumeryCache[k];
    vykresli();
    if (!tise) dlg().info('Ukázka ukončena – zpět u vašich dat.');
  }
  function otevriNastaveni() {
    const c = db.nastaveni.co2 || {};
    for (const [p, id] of [['benzin', 'naBenzin'], ['nafta', 'naNafta'], ['lpg', 'naLpg'], ['cng', 'naCng'], ['elektro', 'naElektro']]) {
      $(id).placeholder = String(J.CO2_FAKTORY[p]).replace('.', ',');
      nastavCislo(id, c[p] != null ? c[p] : null, 3);
    }
    $('naCo2Zdroj').textContent = 'Výchozí hodnoty: ' + J.CO2_ZDROJ + '. Prázdné pole = výchozí hodnota.';
    nastavCislo('naPredDni', db.nastaveni.predstihDni, 0); nastavCislo('naPredKm', db.nastaveni.predstihKm, 0);
    otevriOkno('okNastaveni');
  }
  function ulozNastaveni() {
    const co2 = {};
    for (const [p, id] of [['benzin', 'naBenzin'], ['nafta', 'naNafta'], ['lpg', 'naLpg'], ['cng', 'naCng'], ['elektro', 'naElektro']]) {
      const x = cteniCisla(id); if (x != null && x >= 0) co2[p] = x;
    }
    db.nastaveni.co2 = co2;
    db.nastaveni.predstihDni = cteniCisla('naPredDni') != null ? cteniCisla('naPredDni') : 30;
    db.nastaveni.predstihKm = cteniCisla('naPredKm') != null ? cteniCisla('naPredKm') : 1000;
    uloz(); zavriOkno('okNastaveni'); vykresli(); dlg().info('Nastavení uloženo');
  }
  async function smazatVse() {
    if (ukazka) return dlg().info('Nejdřív ukončete ukázku.');
    if (!(await dlg().potvrd('Smazat všechna vozidla, tankování, náklady a připomínky? Tuto akci nelze vrátit – nejdřív si stáhněte zálohu.', { ok: 'Smazat vše' }))) return;
    const pohled = db.nastaveni.pohled;
    db = J.prazdna(); db.nastaveni.pohled = pohled;
    jenCteni = false;
    try { localStorage.removeItem(J.KLIC); } catch (e) { /* nic */ }
    uloz(); vykresli(); dlg().info('Data smazána');
  }

  // ── tisková sestava ─────────────────────────────────────────────────────────
  function tisk() {
    const v = aktivni();
    if (!v) return dlg().info('Nejdřív přidejte vozidlo.');
    const ob = obdobi();
    const s = J.statistiky(db, v.id, ob, dnes());
    const t = J.nakladyVlastnictvi(db, v.id, dnes());
    const { podleZaznamu } = J.retezce(db.tankovani, v.id);
    const tank = db.tankovani.filter(x => x.vozidloId === v.id && J.vObdobi(x.datum, ob)).sort(J.porovnejTankovani);
    const doD = ob.do && ob.do < dnes() ? ob.do : dnes();
    const nak = J.rozvinNaklady(db.naklady.filter(n => n.vozidloId === v.id), doD).filter(n => J.vObdobi(n.datum, ob));
    const k = kontextPripominek(v);
    const prip = J.seradPripominky(db.pripominky.filter(p => p.vozidloId === v.id && !p.hotovo), k);
    let h = `<h1>🚗 <span>Kniha vozidla</span> – ${ud(v.nazev)}</h1>
      <div class="meta">${v.spz ? `<span>SPZ</span> ${ud(v.spz)} · ` : ''}${v.vin ? `VIN ${ud(v.vin)} · ` : ''}${esc(J.POHONY[v.pohon].nazev)}${v.rok ? ' · ' + v.rok : ''} ·
      <span>Období</span>: ${esc(popisObdobi())} · <span>Tachometr</span> ${cis(J.aktualniTacho(db, v.id))} km · <span>Vytištěno</span> ${dat(dnes())}</div>
      <h2>Souhrn</h2><div class="kpi-tisk">`;
    for (const p of Object.values(s.paliva)) {
      h += `<div><span>Průměrná spotřeba</span> · ${esc(nazevPaliva(p.palivo))}<b>${p.prumer != null ? cis(p.prumer, 2, 2) + ' ' + p.jednotka + '/100 km' : '—'}</b>${p.norma ? `<span class="pozn">${esc(v.norma)} ${cis(p.norma, 1, 1)}${p.odchylka != null ? ` (${p.odchylka > 0 ? '+' : ''}${Math.round(p.odchylka * 100)} %)` : ''}</span>` : ''}</div>`;
      h += `<div><span>Natankováno</span> · ${esc(nazevPaliva(p.palivo))}<b>${cis(p.mnozstvi, 1, 1)} ${p.jednotka}</b><span class="pozn">${kc(p.cena)}${p.prumCena != null ? ` · ⌀ ${cis(p.prumCena, 2, 2)} Kč/${p.jednotka}` : ''}</span></div>`;
    }
    h += `<div><span>Ujeto</span><b>${cis(s.km)} km</b></div><div><span>Náklady celkem</span><b>${kc(s.nakladCelkem)}</b></div>
      <div><span>Celkem na 1 km</span><b>${s.kcKmCelkem != null ? cis(s.kcKmCelkem, 2, 2) + ' Kč' : '—'}</b></div>
      <div><span>CO₂ (orientačně)</span><b>${cis(s.co2, 0)} kg</b></div></div>`;
    h += '<h2>Náklady podle kategorií</h2><table><thead><tr><th>Kategorie</th><th>Částka</th><th>Podíl</th></tr></thead><tbody>';
    h += `<tr><td>${esc(J.SKUPINY.palivo)}</td><td class="c">${kc(s.nakladPalivo)}</td><td class="c">${s.nakladCelkem ? cis(s.nakladPalivo / s.nakladCelkem * 100) + ' %' : '—'}</td></tr>`;
    for (const [kat, c] of Object.entries(s.kategorie).sort((a, b) => b[1] - a[1])) h += `<tr><td>${esc(J.KATEGORIE[kat].nazev)}</td><td class="c">${kc(c)}</td><td class="c">${cis(c / s.nakladCelkem * 100)} %</td></tr>`;
    h += `<tr><td><b>Celkem</b></td><td class="c"><b>${kc(s.nakladCelkem)}</b></td><td></td></tr></tbody></table>`;
    if (t) h += `<p class="pozn" style="margin-top:4pt"><span>Náklady vlastnictví za celou dobu</span>: ${kc(t.celkem)}${t.ztrata != null ? ` (<span>vč. ztráty hodnoty</span> ${kc(t.ztrata)})` : ''}${t.kcKm != null ? ` · ${cis(t.kcKm, 2, 2)} Kč/km` : ''}</p>`;
    h += `<h2>Tankování a nabíjení (${tank.length})</h2><table><thead><tr><th>Datum</th><th>Tachometr</th><th>Množství</th><th>Cena/j.</th><th>Celkem</th><th>Palivo</th><th>Plná</th><th>Spotřeba</th><th>Stanice</th><th>Poznámka</th></tr></thead><tbody>`;
    for (const x of tank) {
      const u = podleZaznamu[x.id];
      h += `<tr><td>${dat(x.datum)}</td><td class="c">${cis(x.tacho, 1)}</td><td class="c">${cis(x.mnozstvi, 2, 2)} ${jedn(x.palivo)}</td><td class="c">${x.jednotkovaCena != null ? cis(x.jednotkovaCena, 2, 2) : ''}</td>
        <td class="c">${x.celkem != null ? cis(x.celkem, 0) : ''}</td><td>${esc(nazevPaliva(x.palivo))}</td><td>${x.plna ? '✓' : '½'}${x.vynechano ? ' ⚠' : ''}</td>
        <td class="c">${u ? cis(u.spotreba, 2, 2) : ''}</td><td>${ud(x.stanice)}</td><td>${ud(x.poznamka)}</td></tr>`;
    }
    h += `</tbody></table><h2>Ostatní náklady (${nak.length})</h2><table><thead><tr><th>Datum</th><th>Kategorie</th><th>Částka</th><th>Tachometr</th><th>Poznámka</th></tr></thead><tbody>`;
    for (const n of nak) h += `<tr><td>${dat(n.datum)}</td><td>${esc(J.KATEGORIE[n.kategorie].nazev)}${n.opakovani ? ' ↻' : ''}</td><td class="c">${kc(n.castka)}</td><td class="c">${n.tacho != null ? cis(n.tacho) : ''}</td><td>${ud(n.poznamka)}</td></tr>`;
    h += '</tbody></table>';
    if (prip.length) {
      h += '<h2>Připomínky</h2><table><thead><tr><th>Připomínka</th><th>Termín</th><th>Stav</th></tr></thead><tbody>';
      const nazvy = { po: 'Po termínu', brzy: 'Brzy', ok: 'V pořádku' };
      for (const { p, s: st } of prip) h += `<tr><td>${ud(p.nazev)}</td><td>${popisTerminu(p, st)}</td><td>${nazvy[st.stav] || ''}</td></tr>`;
      h += '</tbody></table>';
    }
    h += `<p class="pozn" style="margin-top:8pt"><span>Spotřeba metodou plná–plná. CO₂</span>: <span>${esc(J.CO2_ZDROJ)}</span></p>`;
    $('tisk').innerHTML = h;
    setTimeout(() => window.print(), 50);
  }

  // ── nabídky a příkazy ───────────────────────────────────────────────────────
  function zavriNabidky() {
    document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; });
    document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false'));
  }
  function ukazNabidku(n, kotva) {
    zavriNabidky();
    n.hidden = false;
    const r = kotva.getBoundingClientRect();
    n.style.top = (r.bottom + 4) + 'px';
    n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
  }
  const PRIKAZY = {
    noveTankovani: () => otevriTankovani(null),
    novyNaklad: () => otevriNaklad(null),
    novaPripominka: () => otevriPripominku(null),
    upravitVozidlo: () => { const v = aktivni(); if (v) otevriVozidlo(v.id); else otevriVozidlo(null); },
    noveVozidlo: () => otevriVozidlo(null),
    archivovat: () => { const v = aktivni(); if (v) prepniArchiv(v.id); },
    exportJson, exportCsvTank: () => exportCsv('tank'), exportCsvNaklady: () => exportCsv('naklady'),
    importJson: () => $('souborJson').click(),
    importCsv: () => otevriImportCsv(),
    ukazka: () => spustitUkazku(),
    konecUkazky: () => ukoncitUkazku(),
    nastaveni: () => otevriNastaveni(),
    smazatVse: () => smazatVse(),
    tisk: () => tisk(),
    napoveda: () => otevriOkno('okNapoveda'),
  };
  POHLEDY.forEach(p => { PRIKAZY['pohled-' + p] = () => prepniPohled(p); });
  function prikaz(id) { zavriNabidky(); const f = PRIKAZY[id]; if (f) f(); }

  // ── události ────────────────────────────────────────────────────────────────
  function navaz() {
    document.querySelectorAll('[data-nabidka]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      const n = $(b.dataset.nabidka), bylo = !n.hidden;
      zavriNabidky();
      if (bylo) return;
      b.setAttribute('aria-expanded', 'true');
      ukazNabidku(n, b);
    }));
    document.addEventListener('click', e => {
      const t = e.target;
      const b = t.closest('[data-prikaz]');
      if (b && !b.disabled) { e.stopPropagation(); return prikaz(b.dataset.prikaz); }
      if (!t.closest('.nabidka')) zavriNabidky();
      const zav = t.closest('[data-zavrit]');
      if (zav) return zavriOkno(zav.closest('.okno-bg').id);
      if (t.classList.contains('okno-bg')) return zavriOkno(t.id);
      const pohl = t.closest('.pohledy [data-pohled]');
      if (pohl) return prepniPohled(pohl.dataset.pohled);
      let x;
      if ((x = t.closest('[data-smaz-tank]'))) { e.stopPropagation(); return smazTankovani(x.dataset.smazTank); }
      if ((x = t.closest('[data-smaz-naklad]'))) { e.stopPropagation(); return smazNaklad(x.dataset.smazNaklad); }
      if ((x = t.closest('[data-uprav-tank]'))) return otevriTankovani(x.dataset.upravTank);
      if ((x = t.closest('[data-uprav-naklad]'))) return otevriNaklad(x.dataset.upravNaklad);
      if ((x = t.closest('[data-nova-prip]'))) return otevriPripominku(null, x.dataset.novaPrip);
      if ((x = t.closest('[data-uprav-prip]'))) return otevriPripominku(x.dataset.upravPrip);
      if ((x = t.closest('[data-smaz-prip]'))) return smazPripominku(x.dataset.smazPrip);
      if ((x = t.closest('[data-spln]'))) return otevriSplneni(x.dataset.spln);
      if ((x = t.closest('[data-vyber-vuz]'))) return vyberVozidlo(x.dataset.vyberVuz);
      if ((x = t.closest('[data-uprav-vuz]'))) return otevriVozidlo(x.dataset.upravVuz);
      if ((x = t.closest('[data-archiv-vuz]'))) return prepniArchiv(x.dataset.archivVuz);
      if ((x = t.closest('[data-smaz-vuz]'))) return smazVozidlo(x.dataset.smazVuz);
      if ((x = t.closest('[data-filtr-kat]'))) { stav.filtrNaklad.kategorie = stav.filtrNaklad.kategorie === x.dataset.filtrKat ? '' : x.dataset.filtrKat; return vykresliNaklady(); }
      if ((x = t.closest('.graf-karta'))) return zvetsiGraf(x.dataset.graf);
    });
    addEventListener('resize', zavriNabidky);
    $('volbaVozidla').addEventListener('change', e => vyberVozidlo(e.target.value));
    $('volbaObdobi').addEventListener('change', e => {
      const k = e.target.value;
      if (k === 'vlastni') {
        const o = obdobi();
        $('obdobiOd').value = db.nastaveni.obdobiOd || o.od || '';
        $('obdobiDo').value = db.nastaveni.obdobiDo || o.do || '';
        e.target.value = db.nastaveni.obdobi || '12m';
        ukazNabidku($('nabObdobi'), e.target);
        $('obdobiOd').focus();
        return;
      }
      db.nastaveni.obdobi = k; uloz(); vykresli();
    });
    $('obdobiPouzit').addEventListener('click', () => {
      let od = $('obdobiOd').value, d = $('obdobiDo').value;
      if (od && d && od > d) [od, d] = [d, od];
      Object.assign(db.nastaveni, { obdobi: 'vlastni', obdobiOd: od, obdobiDo: d });
      zavriNabidky(); uloz(); vykresli();
    });
    // tankování
    ['tDatum', 'tCas', 'tTacho', 'tPalivo', 'tPlna', 'tVynechano', 'tMnozstvi'].forEach(id => $(id).addEventListener('input', () => prepocitejTank()));
    $('tPalivo').addEventListener('change', () => { priZmenePaliva(true); prepocitejTank(); });
    $('tJednCena').addEventListener('input', () => prepocitejTank('jednotka'));
    $('tCelkem').addEventListener('input', () => prepocitejTank('celkem'));
    document.querySelectorAll('[data-tacho]').forEach(b => b.addEventListener('click', () => {
      const z = ctiTankovani();
      const novy = b.dataset.tacho;
      if (novy === stav.rezimTacho) return;
      // převést zadanou hodnotu, ať se nic neztratí
      if (cteniCisla('tTacho') != null) {
        if (novy === 'ujeto') {
          const p = J.predchoziTankovani(db, z.vozidloId, z.datum, z.cas, stav.upravaTank);
          const v = db.vozidla.find(x => x.id === z.vozidloId);
          const zaklad = p ? p.tacho : (v && v.tachoStart);
          if (zaklad != null) nastavCislo('tTacho', z.tacho - zaklad, 1); else $('tTacho').value = '';
        } else nastavCislo('tTacho', z.tacho, 1);
      }
      nastavRezimTacho(novy); prepocitejTank(); $('tTacho').focus();
    }));
    $('tUloz').addEventListener('click', () => ulozTankovani(false));
    $('tUlozDalsi').addEventListener('click', () => ulozTankovani(true));
    $('tSmazat').addEventListener('click', () => smazTankovani(stav.upravaTank));
    $('fTank').addEventListener('submit', e => { e.preventDefault(); ulozTankovani(false); });
    // náklad
    $('nOpakovani').addEventListener('change', () => { $('nDoPole').hidden = !$('nOpakovani').value; });
    $('nUloz').addEventListener('click', ulozNaklad);
    $('nSmazat').addEventListener('click', () => smazNaklad(stav.upravaNaklad));
    $('fNaklad').addEventListener('submit', e => { e.preventDefault(); ulozNaklad(); });
    // připomínka
    $('pTyp').addEventListener('change', predlohaPripominky);
    ['pDatum', 'pKm', 'pPredDni', 'pPredKm'].forEach(id => $(id).addEventListener('input', odhadPripominky));
    $('pUloz').addEventListener('click', ulozPripominku);
    $('pSmazat').addEventListener('click', () => smazPripominku(stav.upravaPrip));
    $('fPrip').addEventListener('submit', e => { e.preventDefault(); ulozPripominku(); });
    $('sUloz').addEventListener('click', ulozSplneni);
    $('fSplneno').addEventListener('submit', e => { e.preventDefault(); ulozSplneni(); });
    // vozidlo
    ['vPohon', 'vSpal', 'vArchiv'].forEach(id => $(id).addEventListener('change', poliaVozidla));
    $('vUloz').addEventListener('click', ulozVozidlo);
    $('vSmazat').addEventListener('click', () => smazVozidlo(stav.upravaVozidla));
    $('fVozidlo').addEventListener('submit', e => { e.preventDefault(); ulozVozidlo(); });
    // import / nastavení
    $('souborJson').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) priJsonSouboru(f); });
    $('souborCsv').addEventListener('change', async e => {
      const f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      $('icText').value = await nactiSoubor(f);
      stav.importCsv.mapa = null; rozborCsv();
    });
    $('icVybrat').addEventListener('click', () => $('souborCsv').click());
    let casovac = null;
    $('icText').addEventListener('input', () => { clearTimeout(casovac); casovac = setTimeout(() => { stav.importCsv.mapa = null; rozborCsv(); }, 300); });
    $('icMapovani').addEventListener('change', e => {
      const sel = e.target.closest('select[data-sloupec]');
      if (!sel) return;
      const mapa = {};
      $('icMapovani').querySelectorAll('select[data-sloupec]').forEach(s => { if (s.value) mapa[s.dataset.sloupec] = s.value; });
      stav.importCsv.mapa = mapa; rozborCsv();
    });
    $('icBezDuplicit').addEventListener('change', rozborCsv);
    $('icImport').addEventListener('click', dokonciImportCsv);
    $('ijSloucit').addEventListener('click', () => dokonciImportJson(false));
    $('ijNahradit').addEventListener('click', () => dokonciImportJson(true));
    $('naUloz').addEventListener('click', ulozNastaveni);
    $('naVychozi').addEventListener('click', () => { ['naBenzin', 'naNafta', 'naLpg', 'naCng', 'naElektro'].forEach(id => { $(id).value = ''; }); $('naPredDni').value = '30'; $('naPredKm').value = '1000'; });
    $('fNastaveni').addEventListener('submit', e => { e.preventDefault(); ulozNastaveni(); });
    // grafy
    $('grafPalivo').addEventListener('change', e => { stav.grafPalivo = e.target.value; vykresliGrafy(); });
    $('grafKlouzavy').addEventListener('change', e => { db.nastaveni.klouzavy = +e.target.value; uloz(); vykresliGrafy(); });
    // přepnutí tématu → překreslit grafy (barvy z CSS proměnných)
    new MutationObserver(() => { if (pohled() === 'grafy') vykresliGrafy(); if (grafZvetseny) zavriOkno('okGraf'); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    // klávesnice
    document.addEventListener('keydown', e => {
      if (document.querySelector('dialog[open]')) return;     // potvrzovací dialog z dialog.js
      const okno = otevreneOkno();
      if (e.key === 'Escape') {
        if (document.querySelector('.nabidka:not([hidden])')) { e.preventDefault(); return zavriNabidky(); }
        if (okno) { e.preventDefault(); return zavriOkno(okno); }
        return;
      }
      if (okno && (e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        const ulozit = { okTankovani: 'tUloz', okNaklad: 'nUloz', okPripominka: 'pUloz', okSplneno: 'sUloz', okVozidlo: 'vUloz', okNastaveni: 'naUloz', okImportCsv: 'icImport' }[okno];
        if (ulozit && !$(ulozit).disabled) $(ulozit).click();
        return;
      }
      if (e.key === 'F1') { e.preventDefault(); return prikaz('napoveda'); }
      if (okno) return;
      const vPoli = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement && document.activeElement.tagName);
      if (vPoli || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'KeyN') { e.preventDefault(); prikaz('noveTankovani'); }
      else if (e.code === 'KeyK') { e.preventDefault(); prikaz('novyNaklad'); }
      else if (e.code === 'KeyP') { e.preventDefault(); prikaz('novaPripominka'); }
      else if (e.key === '?') { e.preventDefault(); prikaz('napoveda'); }
      else if (/^Digit[1-6]$/.test(e.code)) { e.preventDefault(); prepniPohled(POHLEDY[+e.code.slice(5) - 1]); }
    });
    // změna v jiné záložce
    addEventListener('storage', e => {
      if (e.key !== J.KLIC || ukazka || !e.newValue) return;
      try { const pohl = db.nastaveni.pohled; db = J.normalizuj(JSON.parse(e.newValue)); db.nastaveni.pohled = pohl; vykresli(); } catch (err) { /* ignorovat */ }
    });
  }

  // ── start ───────────────────────────────────────────────────────────────────
  if (window.self === window.top) document.body.classList.add('samostatne');
  nacti();
  navaz();
  // odkaz #ukazka (nebo #ukazka-grafy…) otevře rovnou ukázková data v daném pohledu
  const kotva = /^#ukazka(?:-(\w+))?$/.exec(location.hash);
  if (kotva) {
    ukazka = { db };
    db = J.ukazkovaData(dnes());
    db.nastaveni.pohled = POHLEDY.includes(kotva[1]) ? kotva[1] : 'prehled';
  }
  vykresli();
  // pro testy v prohlížeči
  window.AUTO_UI = { get db() { return db; }, get ukazka() { return !!ukazka; }, vykresli, prikaz, prepniPohled, grafy, importJsonSoubor: priJsonSouboru };
})();
