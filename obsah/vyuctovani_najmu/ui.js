/* ============================================================
   vyuctovani_najmu/ui.js – rozhraní stránky Vyúčtování nájmu a služeb.
   Stav = projekt (viz jadro.js). Každá změna projde přepočtem a obsah
   záložky se jen „dorovná“ (srovnej), takže pole neztrácí kurzor a
   kliknutí hned po psaní trefí živé tlačítko.
   data-p="cesta.v.projektu", data-t = typ hodnoty; data-pr = příkaz.
   ============================================================ */
(function () {
  'use strict';
  const J = window.VYUCTOVANI, S = window.VYUCTOVANI_ULOZISTE, L = window.VYUCTOVANI_LIST, A = window.VYUCTOVANI_AGENDA, D = window.Dialog;
  const e = L.escHtml, { kc, cz, datumCz } = J, $ = id => document.getElementById(id);

  /* ---------- úložiště ---------- */
  let sklad = S.nacti(null), naDisku = null, zaklad = S.zaklad(sklad), p, v, zalozka = 'dum', vybrany = '', vybranaKauce = '';
  function nactiSklad() {
    naDisku = null;
    try { naDisku = localStorage.getItem(J.KLIC); } catch (x) { /* úložiště není dostupné – začít s ukázkou */ }
    const s = S.nacti(naDisku);
    if (!Object.keys(s.projekty).length) for (const u of [J.ukazkaDum(), J.ukazkaByt()]) s.projekty[u.id] = u;
    s.aktivni = s.aktivni || Object.keys(s.projekty)[0];
    zaklad = S.zaklad(s);
    return s;
  }
  /** Převezme, co mezitím uložilo jiné okno; vlastní změny zůstanou a rozdvojený projekt přibude jako kopie. */
  function slouc(text) {
    const r = S.slouc(sklad, S.nacti(text), zaklad), byl = p.id;
    sklad = r.sklad;
    if (r.kopie.length) D.info('Stejný projekt jste měnili i v jiném okně. Tady zůstává vaše verze, ta druhá je uložená jako „' + r.kopie.join('“, „') + '“.');
    if (sklad.projekty[byl] === p) return;
    const jiny = sklad.projekty[byl] ? byl : Object.keys(sklad.projekty)[0];
    if (!jiny) { sklad.projekty[byl] = p; return; }
    if (jiny !== byl) D.info('Projekt „' + p.nazev + '“ byl v jiném okně smazán.');
    p = sklad.projekty[jiny]; sklad.aktivni = jiny; hist = [otisk()]; kde = 0; prepocti();
  }
  let casovac = 0, zmeneno = false, chybaUlozeni = false;
  function uloz(hned) {
    zmeneno = true; clearTimeout(casovac);
    if (hned) zapis(); else casovac = setTimeout(zapis, 300);
  }
  function zapis() {
    clearTimeout(casovac);
    if (!zmeneno) return;
    try {
      const disk = localStorage.getItem(J.KLIC);
      if (disk != null && disk !== naDisku) slouc(disk);
      const t = JSON.stringify(Object.assign({}, sklad, { nove: undefined }));
      localStorage.setItem(J.KLIC, t); naDisku = t; zaklad = S.zaklad(sklad); zmeneno = false; chybaUlozeni = false;
    }
    catch (x) { if (!chybaUlozeni) D.chyba('Změny se nepodařilo uložit do prohlížeče. Uložte si projekt do souboru.'); chybaUlozeni = true; }
  }
  /* pole, ve kterém se ještě píše, má hodnotu v projektu, ale zapamatuje se až po opuštění */
  function dopis() { if (p && sklad.projekty[p.id] === p && otisk() !== hist[kde]) zapamatuj(); }
  addEventListener('pagehide', () => { dopis(); zapis(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { dopis(); zapis(); } });
  addEventListener('storage', ev => {
    if (ev.key !== J.KLIC || !ev.newValue || !p) return;
    dopis();
    if (zmeneno) return zapis();
    slouc(ev.newValue); naDisku = ev.newValue; zaklad = S.zaklad(sklad);
  });

  /* ---------- historie ---------- */
  let hist = [], kde = 0;
  const otisk = () => JSON.stringify(Object.assign({}, p, { upraveno: undefined }));      // čas úpravy není změna obsahu
  const oznac = () => { p.upraveno = Math.max(Date.now(), (p.upraveno || 0) + 1); uloz(); };
  function zapamatuj() {
    const o = otisk();
    if (hist[kde] === o) return;
    hist = hist.slice(Math.max(0, kde - 80), kde + 1); hist.push(o); kde = hist.length - 1;
    oznac();
  }
  function posunHist(k) {
    if (kde + k < 0 || kde + k >= hist.length) return;
    const cas = p.upraveno; kde += k; p = JSON.parse(hist[kde]); p.upraveno = cas; sklad.projekty[p.id] = p; oznac(); prepocti();
  }
  function otevri(id, tise) {
    dopis();
    p = sklad.projekty[id]; sklad.aktivni = id; hist = [otisk()]; kde = 0; vybrany = ''; vybranaKauce = '';
    if (!tise) uloz(); prepocti();
  }
  function pridejProjekt(n) { sklad.projekty[n.id] = n; otevri(n.id); }
  /** Změna obsahu z tlačítka: provede fn, zapamatuje, překreslí. */
  function zmen(fn) { const r = fn(); if (r !== false) { zapamatuj(); prepocti(); } }
  function prepocti() { v = J.spocti(p); kresli(); }

  /* ---------- dorovnání DOM ---------- */
  function srovnej(cil, html) {
    const t = document.createElement(cil.tagName); t.innerHTML = html; deti(cil, t);
  }
  function deti(a, b) {
    const x = [...a.childNodes], y = [...b.childNodes];
    y.forEach((n, i) => {
      const o = x[i];
      if (!o) a.appendChild(n);
      else if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || (o.dataset && (o.dataset.k || '') !== (n.dataset.k || ''))) a.replaceChild(n, o);
      else if (n.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; }
      else {
        for (const at of [...o.attributes]) if (!n.hasAttribute(at.name) && !(at.name === 'open' && o.nodeName === 'DETAILS') && !(at.name === 'aria-invalid')) o.removeAttribute(at.name);
        for (const at of n.attributes) if (o.getAttribute(at.name) !== at.value && !(at.name === 'open' && o.nodeName === 'DETAILS')) o.setAttribute(at.name, at.value);
        const aktivni = o === document.activeElement;
        if (o.nodeName === 'INPUT') {
          if (o.type === 'checkbox') o.checked = n.hasAttribute('checked');
          else if (!aktivni && o.value !== n.value) { o.value = n.value; o.removeAttribute('aria-invalid'); }
        } else if (o.nodeName === 'TEXTAREA') { if (!aktivni && o.value !== n.value) o.value = n.value; }
        else { deti(o, n); if (o.nodeName === 'SELECT' && o.value !== n.value) o.value = n.value; }
      }
    });
    for (let i = y.length; i < x.length; i++) a.removeChild(x[i]);
  }

  /* ---------- pole formuláře ---------- */
  const cisTxt = x => (x == null || x === '' ? '' : String(x).replace('.', ','));
  function cti(cesta) { return cesta.split('.').reduce((o, k) => (o == null ? undefined : o[k]), p); }
  function nastav(cesta, h) {
    const k = cesta.split('.'); let o = p;
    if (k.some(x => x === '__proto__' || x === 'constructor')) return;
    for (let i = 0; i < k.length - 1; i++) { if (o[k[i]] == null || typeof o[k[i]] !== 'object') o[k[i]] = {}; o = o[k[i]]; }
    const posl = k[k.length - 1];
    if (h === undefined) delete o[posl]; else o[posl] = h;
  }
  const popisek = (nazev, uvnitr, tr) => `<label class="pole ${tr || ''}"><span>${nazev}</span>${uvnitr}</label>`;
  const inTxt = (c, dal) => `<input data-p="${c}" value="${e(cti(c))}" ${dal || ''}>`;
  const inCis = (c, dal) => `<input class="cis" data-p="${c}" data-t="cislo" inputmode="decimal" autocomplete="off" value="${e(cisTxt(cti(c)))}" ${dal || ''}>`;
  const inDat = (c, dal) => `<input type="date" data-p="${c}" data-t="datum" value="${e(cti(c))}" ${dal || ''}>`;
  const inZas = (c, text) => `<label class="zask"><input type="checkbox" data-p="${c}" data-t="ano" ${cti(c) ? 'checked' : ''}>${text}</label>`;
  const inSel = (c, moz, typ, dal) => `<select data-p="${c}" ${typ ? 'data-t="' + typ + '"' : ''} ${dal || ''}>${moz.map(([h, t]) => `<option value="${e(h)}" ${String(cti(c)) === String(h) ? 'selected' : ''}>${e(t)}</option>`).join('')}</select>`;
  const tl = (pr, text, dal, tr) => `<button type="button" class="tl ${tr || ''}" data-pr="${pr}" ${dal || ''}>${text}</button>`;

  /* pole, kde by jiné číslo nedávalo smysl nebo z něj nešlo spočítat datum: [od, do, celé číslo, čím nahradit prázdné] */
  const MEZE = { 'evidence.den': [1, 28, true, J.DATA.DEN_SPLATNOSTI], 'nastaveni.splatnost': [1, 123, true, null], zakladni: [0, 100, false, null], sazba: [0, 100, false, null] };
  let odloz = 0;
  function zPole(el, hotovo) {
    const c = el.dataset.p, t = el.dataset.t; let h;
    if (t === 'cislo') {
      if (!el.value.trim()) h = el.dataset.prazdne === 'smaz' ? undefined : null;
      else { h = J.cislo(el.value); if (h == null || (h < 0 && !el.dataset.zaporne)) { if (hotovo) { el.setAttribute('aria-invalid', 'true'); D.chyba('Tady patří ' + (h < 0 ? 'nezáporné ' : '') + 'číslo, například 1250,50.'); } return; } }
      const M = MEZE[c] || MEZE[c.split('.').pop()];
      if (M && h == null) h = M[3];
      if (M && h != null && (h < M[0] || h > M[1] || M[2] && h % 1)) { if (hotovo) { el.setAttribute('aria-invalid', 'true'); D.chyba(`Tady patří ${M[2] ? 'celé ' : ''}číslo od ${M[0]} do ${M[1]}.`); } return; }
      el.removeAttribute('aria-invalid');
    } else if (t === 'ano') h = el.checked;
    else if (t === 'cele') h = +el.value;
    else if (t === 'datum') { h = el.value; if (h && (!J.jeDatum(h) || h < '1950-01-01' || h > '2150-12-31')) return; }
    else h = c.endsWith('.vs') ? el.value.replace(/\D/g, '') : el.value;            // VS jsou jen číslice, jinak by podle něj platba nenašla cestu
    if (hotovo && c.endsWith('.vs') && h !== el.value) el.value = h;
    if (c === 'obdobi.od' || c === 'obdobi.do') {
      const o = Object.assign({}, p.obdobi, { [c.slice(7)]: h });
      if (!h || J.den(o.do) < J.den(o.od) || J.den(o.do) - J.den(o.od) > 1500) { if (hotovo) { D.chyba('Konec období musí být po začátku.'); el.value = cti(c); } return; }
    }
    const mer = /^sluzby\.(\d+)\.mereni\.([^.]+)\./.exec(c);           // první zápis k bytu založí celý záznam měření
    if (mer && !p.sluzby[mer[1]].mereni[mer[2]]) p.sluzby[mer[1]].mereni[mer[2]] = J.normMereni({});
    nastav(c, h);
    if (t === 'trida') nastav(c.replace(/trida$/, 'zakladni'), J.TRIDY[h].pct);      // výchozí základní složka podle třídy budovy
    if (c.endsWith('.ucet') && hotovo && h) { const u = window.QRPlatba.zpracujUcet(h); if (u.chyby.length) D.chyba(u.chyby[0]); }
    if (hotovo) { clearTimeout(odloz); zapamatuj(); prepocti(); } else { clearTimeout(odloz); odloz = setTimeout(prepocti, 160); }
  }
  document.addEventListener('input', ev => { const el = ev.target; if (el.dataset && el.dataset.p && el.type !== 'checkbox' && el.type !== 'date' && el.nodeName !== 'SELECT') zPole(el, false); });
  document.addEventListener('change', ev => {
    const el = ev.target; if (!el.dataset) return;
    if (el.dataset.p) zPole(el, true);
    else if (el.dataset.zmena) ZMENY[el.dataset.zmena](el);
  });
  /* po odchodu z číselného pole ho přepsat do úhledného tvaru */
  document.addEventListener('focusout', ev => { const el = ev.target; if (el.dataset && el.dataset.t === 'cislo' && el.dataset.p && !el.hasAttribute('aria-invalid')) { const h = cti(el.dataset.p); if (h != null) el.value = cisTxt(h); } });

  /* ---------- záložky ---------- */
  const ZALOZKY = [['dum', 'Dům a období'], ['najemnici', 'Nájemníci'], ['sluzby', 'Služby'], ['vysledek', 'Výsledek'], ['dokument', 'Dokument'], ['platby', 'Platby'], ['kauce', 'Jistota (kauce)'], ['lhuty', 'Lhůty'], ['zakon', 'Zákon a dohoda']];
  /* nástroje z nabídky Další: záložka se ukáže, jen když je nástroj otevřený */
  const NASTROJE = [['domy', 'Přehled domů'], ['roky', 'Porovnání let'], ['zvyseni', 'Zvýšení nájemného'], ['predani', 'Předávací protokol'], ['dan', 'Podklad pro daň']];
  const videt = () => [...ZALOZKY, ...NASTROJE.filter(z => z[0] === zalozka)];
  function kresliHlavu() {
    const poc = {}; for (const k of v.kontroly) if (k.uroven !== 'info') { poc[k.kde] = poc[k.kde] || { n: 0, u: 'varovani' }; poc[k.kde].n++; if (k.uroven === 'chyba') poc[k.kde].u = 'chyba'; }
    srovnej($('zalozky'), videt().map(([k, n]) => `<button type="button" role="tab" id="zal-${k}" data-pr="zalozka" data-z="${k}" aria-selected="${k === zalozka}" aria-controls="obsah">${n}${poc[k] ? `<span class="odznak ${poc[k].u}" title="Upozornění v této části">${poc[k].n}</span>` : ''}</button>`).join(''));
    const S = v.souhrn;
    srovnej($('pruh'), `<span><b>${e(p.nazev)}</b></span><span>${L.obdobi(p)}</span><span>Náklady <b>${kc(S.naklad)}</b></span><span>Zálohy <b>${kc(S.prijato)}</b></span><span>Nedoplatky <b>${kc(S.nedoplatky)}</b></span><span>Přeplatky <b>${kc(S.preplatky)}</b></span><span>Nese pronajímatel <b>${kc(S.vlastnik)}</b></span>`);
    $('btnZpet').disabled = kde === 0; $('btnZnovu').disabled = kde >= hist.length - 1;
  }
  function kresli() {
    kresliHlavu();
    srovnej($('obsah'), (p.ukazka ? `<div class="uvod" data-k="uvod"><p><b>Smyšlená ukázka.</b> Prohlédněte si, jak to vychází, měnit můžete cokoli. Pak si založte vlastní vyúčtování.</p>${tl('novy', '➕ Začít vlastní', '', 'hlavni-tl')}${tl('jinaUkazka', p.id === 'ukazka-byt' ? '🏘️ Ukázka domu' : '🚪 Ukázka jednoho bytu')}</div>` : p.pruvodce ? kresliPruvodce() : '') + `<div data-k="${zalozka}" id="cast-${zalozka}">${KRESLI[zalozka]()}</div>`);
    zmensiPapir();
  }
  function kresliPruvodce() {
    const g = A.pruvodce(p, v), d = g.dalsi;
    return `<div class="uvod pruvodce" data-k="pruvodce"><div class="kroky">${g.kroky.map(k => `<button type="button" class="krok ${k.hotovo ? 'hotovo' : k === d ? 'ted' : ''}" data-pr="pruvodceKrok" data-krok="${k.kod}"><span aria-hidden="true">${k.hotovo ? '✓' : '○'}</span> ${k.nazev}</button>`).join('')}</div><p>${d ? `<b>${d.nazev}.</b> ${d.co}` : '<b>Hotovo.</b> Zkontrolujte výsledek a vytiskněte vyúčtování.'}</p>${d ? tl('pruvodceKrok', 'Ukázat kde', `data-krok="${d.kod}"`, 'hlavni-tl') : tl('zalozka', '📄 Dokument', 'data-z="dokument"', 'hlavni-tl')}${tl('pruvodceKonec', '✕', 'title="Skrýt průvodce" aria-label="Skrýt průvodce"')}</div>`;
  }
  function zmensiPapir() {
    const P = document.querySelector('.papir'); if (!P) return;
    const l = P.querySelector('.list'); if (!l) return;
    const sir = P.clientWidth - 24, z = Math.min(1, sir / (l.classList.contains('sirka') ? 1060 : 794));
    if (Math.abs((parseFloat(l.style.zoom) || 1) - z) > .002 || l.style.zoom === '') l.style.zoom = z;
  }
  addEventListener('resize', zmensiPapir);

  const KRESLI = {};
  const poradi = id => p.byty.findIndex(b => b.id === id);
  const jmenoUseku = u => (u.najem ? u.najem.jmeno || 'bez jména' : 'neobsazeno');

  /* ---------- Dům a období ---------- */
  KRESLI.dum = () => {
    const rok = +p.obdobi.do.slice(0, 4), [a, b] = J.rozsah(p), pct = x => ((x - a) / (b - a) * 100).toFixed(3) + '%';
    const mes = J.mesiceV(a, b);
    return `<section class="karta"><h2>Zúčtovací období a pronajímatel</h2>
<div class="mrizka">${popisek('Název projektu', inTxt('nazev', 'maxlength="80"'), 'sir2')}${popisek('Období od', inDat('obdobi.od'))}${popisek('Období do (včetně)', inDat('obdobi.do'))}
<div class="pole"><span>Rychlá volba</span><div style="display:flex;gap:6px">${[rok - 1, rok, rok + 1].map(r => tl('rok', r, `data-rok="${r}"`)).join('')}</div></div></div>
<div class="mrizka" style="margin-top:12px">${popisek('Adresa domu', inTxt('dum.adresa'), 'sir2')}${popisek('Pronajímatel', inTxt('pronajimatel.jmeno', 'autocomplete="off"'))}${popisek('Adresa pronajímatele', inTxt('pronajimatel.adresa'))}
${popisek('Telefon nebo e-mail', inTxt('pronajimatel.kontakt'))}${popisek('Účet pro nedoplatky', inTxt('pronajimatel.ucet', 'placeholder="123456789/0800 nebo IBAN"'))}${popisek('Místo vystavení', inTxt('pronajimatel.misto'))}</div></section>
<section class="karta"><h2>Byty <span class="vpr">${tl('pridejByt', '➕ Přidat byt')}</span></h2>
<p class="popis">Podlahová plocha je bez teras, balkonů, lodžií a sklepa. Započitatelnou plochu vyplňte jen u společného vytápění, když se liší (nepřímo vytápěné místnosti, prodejna…). Vyústění a zásuvky slouží jen pro komíny a antény.</p>
${p.byty.length ? `<div class="posun"><table class="t"><thead><tr><th>Byt</th><th class="c">Plocha m²</th><th class="c">Započitatelná m²</th><th>Voda v bytě</th><th class="c">Vyústění do komína</th><th class="c">Zásuvky TV</th><th></th></tr></thead><tbody>${p.byty.map((x, i) => `<tr data-k="${x.id}"><td class="jm">${inTxt(`byty.${i}.nazev`, 'maxlength="60" aria-label="Název bytu"')}</td><td>${inCis(`byty.${i}.plocha`, 'aria-label="Podlahová plocha"')}</td><td>${inCis(`byty.${i}.zapoc`, `placeholder="${e(cisTxt(x.plocha))}" aria-label="Započitatelná plocha"`)}</td><td>${inSel(`byty.${i}.voda`, J.SMERNA.map(s => [s.m3, s.nazev]), 'cele', 'aria-label="Vybavení vodou"')}</td><td>${inCis(`byty.${i}.vyusteni`, 'aria-label="Vyústění do komína"')}</td><td>${inCis(`byty.${i}.zasuvky`, 'aria-label="Zásuvky"')}</td><td>${tl('smazByt', '✕', `data-i="${i}" title="Odebrat byt" aria-label="Odebrat ${e(x.nazev)}"`, 'smaz')}</td></tr>`).join('')}</tbody></table></div>` : `<p class="popis">Zatím tu není žádný byt.</p>`}</section>
${p.byty.length ? `<section class="karta"><h2>Kdo kdy bydlel</h2><div class="osa"><span></span><div class="mesice">${mes.map(m => `<span style="width:${((m.do - m.od) / (b - a) * 100).toFixed(3)}%">${m.dni > 9 ? +m.ym.slice(5) : ''}</span>`).join('')}</div>${v.poBytech.map((us, i) => `<b>${e(p.byty[i].nazev)}</b><div class="pas">${us.map(u => `<div class="usek ${u.najem ? (u.najem.druh === 'vlastnik' ? 'vlastnik' : '') : 'prazdny'}" style="left:${pct(u.od)};width:${((u.do - u.od) / (b - a) * 100).toFixed(3)}%" title="${e(jmenoUseku(u) + ' · ' + L.usekText(u))}">${e(jmenoUseku(u))}</div>`).join('')}</div>`).join('')}</div></section>` : ''}`;
  };

  /* ---------- Nájemníci ---------- */
  KRESLI.najemnici = () => {
    if (!p.byty.length) return `<section class="karta"><h2>Nájemníci</h2><p class="popis">Nejdřív zadejte byt v části Dům a období.</p></section>`;
    return p.byty.map((byt, bi) => {
      const N = p.najmy.map((n, i) => [n, i]).filter(([n]) => n.bytId === byt.id).sort((a, b) => (a[0].od < b[0].od ? -1 : 1));
      return `<section class="karta" data-k="${byt.id}"><h2>${e(byt.nazev)} <span class="vpr">${tl('pridejNajem', '➕ Přidat nájemníka', `data-byt="${byt.id}"`)}</span></h2>${N.length ? N.map(([n, i]) => najem(n, i, v.ucty.find(x => x.usek.najem === n))).join('') : '<p class="popis">Byt je celé období neobsazený, jeho náklady nese pronajímatel.</p>'}</section>`;
    }).join('');
  };
  function najem(n, i, x) {
    const zEv = p.evidence.zdroj === 'evidence', c = `najmy.${i}.`, vl = n.druh === 'vlastnik', mes = x ? x.usek.mesice : [];
    const predpis = J.soucet(p.sluzby.map(s => J.hal(n.zalohy[s.id])));
    return `<div data-k="${n.id}" class="najem"><div class="mrizka">${popisek('Jméno', inTxt(c + 'jmeno', 'maxlength="120" autocomplete="off"'), 'sir2')}${popisek('Kdo to je', inSel(c + 'druh', [['najemce', 'Nájemce'], ['vlastnik', 'Pronajímatel (vlastní užívání)']]))}${popisek('Nájem od', inDat(c + 'od'))}${popisek('Nájem do (prázdné = trvá)', inDat(c + 'do'))}${popisek('Rozhodné osoby', inCis(c + 'osoby.vychozi'))}</div>
${vl ? '' : `<div class="mrizka" style="margin-top:10px">${popisek('Variabilní symbol', inTxt(c + 'vs', 'inputmode="numeric" maxlength="10"'))}${popisek('Účet nájemce (pro přeplatek)', inTxt(c + 'ucet'))}${popisek('E-mail nebo telefon', inTxt(c + 'kontakt'))}${popisek('Měsíční nájemné (Kč)', inCis(c + 'najemne'))}${inZas(c + 'pausal', 'Služby paušálem, nevyúčtovává se')}</div>`}
${vl || n.pausal ? '' : `<details class="blok"><summary>Měsíční zálohy po službách – celkem ${kc(predpis)}</summary><div class="mrizka">${p.sluzby.map(s => popisek(e(s.nazev), inCis(c + 'zalohy.' + s.id, 'data-prazdne="smaz"'))).join('') || '<p class="popis">Nejdřív přidejte služby.</p>'}</div></details>`}
${vl ? '' : zmenyPredpisu(n, c)}
${mes.length ? `<details class="blok"><summary>Po měsících: osoby${vl || n.pausal ? '' : ' a přijaté zálohy'}</summary><p class="popis">${zEv && !vl && !n.pausal ? 'Přijaté zálohy se berou ze zapsaných plateb (záložka Platby). ' : ''}Vyplňte jen měsíce, které se liší. Šedé hodnoty platí automaticky; smazáním pole se k nim vrátíte. Rozhodné jsou osoby, které v bytě žijí déle než 2 měsíce období.</p><div class="posun"><table class="t po-mesicich"><thead><tr><th></th>${mes.map(m => `<th>${J.mesicCz(m.ym, true)}</th>`).join('')}</tr></thead><tbody><tr><td>Osoby</td>${mes.map(m => `<td>${inCis(c + 'osoby.mesice.' + m.ym, `data-prazdne="smaz" placeholder="${cz(n.osoby.vychozi)}" aria-label="Osoby ${J.mesicCz(m.ym)}"`)}</td>`).join('')}</tr>${vl || n.pausal ? '' : `<tr><td>Přijato Kč</td>${x.platby.map(q => zEv ? `<td class="c">${cz(q.prijato / 100)}</td>` : `<td>${inCis(c + 'platby.' + q.ym, `data-prazdne="smaz" placeholder="${cisTxt(q.predpis / 100)}" aria-label="Přijatá záloha ${J.mesicCz(q.ym)}"`)}</td>`).join('')}</tr>`}</tbody></table></div></details>` : ''}
${vl ? '' : `<details class="blok"><summary>Poznámka do vyúčtování</summary><textarea data-p="${c}poznamka" aria-label="Poznámka">${e(n.poznamka)}</textarea></details>`}
<div class="radek-tl">${x && !x.vlastnik && !x.pausal ? `<span class="drob">Náklady ${kc(x.naklad)} · přijato ${kc(x.prijato)} · <b class="${x.vysledek < 0 ? 'ned' : 'pre'}">${x.vysledek < 0 ? 'nedoplatek' : 'přeplatek'} ${kc(Math.abs(x.vysledek))}</b></span>${tl('naDokument', '📄 Dokument', `data-n="${n.id}"`)}` : ''}<span style="margin-left:auto"></span>${tl('smazNajem', 'Odebrat', `data-n="${n.id}"`, 'smaz')}</div></div>`;
  }

  /** Změna nájemného nebo záloh od některého měsíce (zvýšení, nová výše záloh). */
  function zmenyPredpisu(n, c) {
    const [a, b] = J.rozsah(p), mes = J.mesiceV(a, b).map(m => [m.ym, J.mesicCz(m.ym)]);
    return `<details class="blok"><summary>Změny nájemného a záloh během období${n.zmeny.length ? ' (' + n.zmeny.length + ')' : ''}</summary><p class="popis">Nahoře je výše na začátku období. Sem patří, co se od některého měsíce změnilo; prázdné pole znamená beze změny.</p>${n.zmeny.map((z, k) => `<div class="mrizka" style="margin-bottom:6px" data-k="z${k}">${popisek('Od měsíce', inSel(`${c}zmeny.${k}.od`, mes.some(m => m[0] === z.od) ? mes : [...mes, [z.od, J.mesicCz(z.od)]]))}${popisek('Nájemné (Kč)', inCis(`${c}zmeny.${k}.najemne`))}${popisek('Zálohy celkem (Kč)', inCis(`${c}zmeny.${k}.zalohy`))}<div>${tl('smazZmenu', '✕ Odebrat', `data-n="${n.id}" data-j="${k}"`, 'smaz')}</div></div>`).join('')}${tl('pridejZmenu', '➕ Přidat změnu', `data-n="${n.id}"`)}</details>`;
  }

  /* ---------- Služby ---------- */
  KRESLI.sluzby = () => `<section class="karta"><h2>Služby a skutečné náklady</h2><p class="popis">Zadejte, kolik služba za období opravdu stála (s DPH, z faktur nebo z vyúčtování SVJ). Bez dohody se dělí způsobem podle § 5 odst. 2 zákona č. 67/2013 Sb. Fond oprav, revize, odpisy ani správa domu službou nejsou.</p>
<div class="radek-tl" style="margin-top:0">${popisek('Přidat službu', `<select data-zmena="novaSluzba"><option value="">– vyberte –</option>${Object.entries(J.DRUHY).map(([k, d]) => `<option value="${k}">${d.ikona} ${e(d.nazev)}</option>`).join('')}</select>`)}</div></section>` + p.sluzby.map(sluzba).join('');
  function sluzba(s, i) {
    const c = `sluzby.${i}.`, Dr = J.DRUHY[s.druh], r = v.sluzby[i], tepl = s.druh === 'teplo' || s.druh === 'tepla';
    const moz = (tepl ? [s.druh, 'primo'] : ['osoby', 'plocha', 'rovne', 'meridlo', ...(s.druh === 'voda' ? ['smerna'] : []), 'vyusteni', 'zasuvky', 'primo']).map(k => [k, J.KLICE[k].nazev]);
    const dokl = s.doklady.length, prim = s.klic === 'primo';
    const zakonne = J.podleZakona(p, s);
    const stitek = prim ? '<span class="stitek">převzatá částka</span>' : zakonne ? `<span class="stitek z" title="${e(Dr.pravo)}">podle zákona, ${e(Dr.pravo)}</span>` : `<span class="stitek d">potřebuje dohodu dvou třetin nájemců</span>`;
    return `<section class="karta" data-k="${s.id}"><div class="sluzba-hl"><span class="ikona" aria-hidden="true">${Dr.ikona}</span>${popisek('Služba', inTxt(c + 'nazev', 'maxlength="80"'))}${popisek('Způsob rozdělení', inSel(c + 'klic', moz), 'sir')}${popisek(s.klic === 'tepla' ? 'Teplo na ohřev (Kč)' : 'Náklad za období (Kč)', prim || dokl ? `<input class="cis" value="${kc(r.naklad - (s.klic === 'tepla' ? J.hal(s.nakladVoda) : 0), true)}" disabled title="${prim ? 'Součet částek na byty' : 'Součet dokladů'}">` : inCis(c + 'naklad'), 'sir')}${tl('smazSluzbu', '✕', `data-i="${i}" title="Odebrat službu" aria-label="Odebrat službu ${e(s.nazev)}"`, 'smaz')}</div>
<div class="zaklad-klice">${stitek}<span>${e(J.KLICE[s.klic].jak)}</span>${!zakonne ? inZas(c + 'dohoda', 'máme písemné ujednání') : ''}</div>
${s.klic === 'teplo' ? `<div class="mrizka" style="margin-top:10px">${popisek('Třída budovy podle Uem', inSel(c + 'trida', Object.entries(J.TRIDY).map(([k, t]) => [k, t.pct + ' % – ' + t.nazev]), 'trida'), 'sir2')}${popisek('Základní složka (%)', inCis(c + 'zakladni'))}${popisek('Dodané teplo (GJ)', inCis(c + 'dodavka'))}${popisek('Jednotka náměrů', inTxt(c + 'jednotka', 'maxlength="12"'))}${popisek('Denostupně toto období', inCis(c + 'denostupne'))}${popisek('Denostupně minule', inCis(c + 'denostupneMinule'))}</div>` : ''}
${s.klic === 'tepla' ? `<div class="mrizka" style="margin-top:10px">${popisek('Voda na teplou vodu (Kč)', inCis(c + 'nakladVoda'))}${popisek('Dodané teplo (GJ)', inCis(c + 'dodavka'))}${popisek('Spotřebovaná voda (m³)', inCis(c + 'dodavkaVoda'))}${popisek('Když nejsou vodoměry', inSel(c + 'bezMeridel', [['osoby', 'podle počtu osob'], ['plocha', 'podle podlahové plochy']]))}</div>` : ''}
${s.klic === 'meridlo' ? `<div class="mrizka" style="margin-top:10px">${popisek('Dodáno podle hlavního měřidla', inCis(c + 'dodavka'))}${popisek('Jednotka', inTxt(c + 'jednotka', 'maxlength="12"'))}${r.info.celkem > 0 ? `<div class="drob">V bytech naměřeno ${cz(r.info.celkem, 3)} ${e(s.jednotka)}, tj. ${kc(Math.round(r.naklad / r.info.celkem))} za ${e(s.jednotka || 'jednotku')}.</div>` : ''}</div>` : ''}
${['meridlo', 'teplo', 'tepla'].includes(s.klic) ? mereni(s, i, r) : ''}
${prim ? `<div class="mrizka" style="margin-top:10px">${p.byty.map(b => popisek(e(b.nazev) + ' (Kč)', inCis(c + 'primo.' + b.id, 'data-prazdne="smaz"'))).join('')}</div>` : `<details class="blok"><summary>Doklady${dokl ? ' (' + dokl + ')' : ''}</summary><p class="popis">Nepovinné. Když doklady vyplníte, náklad je jejich součet a snadno ho nájemci doložíte.</p>${s.doklady.map((d, k) => `<div class="mrizka" style="margin-bottom:6px" data-k="d${k}">${popisek('Doklad', inTxt(`${c}doklady.${k}.popis`), 'sir2')}${popisek('Částka (Kč)', inCis(`${c}doklady.${k}.castka`, 'data-zaporne="1"'))}<div>${tl('smazDoklad', '✕ Odebrat', `data-i="${i}" data-j="${k}"`, 'smaz')}</div></div>`).join('')}${tl('pridejDoklad', '➕ Přidat doklad', `data-i="${i}"`)}</details>`}</section>`;
  }
  function mereni(s, i, r) {
    const teplo = s.klic === 'teplo', stavy = s.klic !== 'meridlo';
    const bunky = (c, h) => `<td>${inCis(c + '.poc', 'aria-label="Počáteční stav"' + (h.mnoz != null ? ' disabled' : ''))}</td><td>${inCis(c + '.kon', 'aria-label="Konečný stav"' + (h.mnoz != null ? ' disabled' : ''))}</td><td>${inCis(c + '.mnoz', `aria-label="Spotřeba přímo" placeholder="${h.mnoz == null && J.hodnota(h) != null ? cz(J.hodnota(h), 3) : ''}"`)}</td>`;
    const prazdna = {};
    const radky = p.byty.map((b, bi) => {
      const us = v.poBytech[bi], m = s.mereni[b.id] || J.normMereni({}), c = `sluzby.${i}.mereni.${b.id}`, zmena = us.length > 1, info = r.info.mereni[bi];
      const dal = (stavy ? `<td>${`<select data-p="${c}.stav" aria-label="Stav měření">${[['meri', 'měří se'], ['neumoznil', 'neumožnil odečet (×3)'], ['technicky', 'nelze instalovat']].map(([k, t]) => `<option value="${k}" ${m.stav === k ? 'selected' : ''}>${t}</option>`).join('')}</select>`}</td>` : '') + (teplo ? `<td>${inCis(c + '.koef', 'placeholder="1" aria-label="Koeficient"')}</td><td>${inCis(c + '.minule', 'aria-label="Náměr v minulém období"')}</td>` : '');
      const prazdDal = stavy ? '<td></td>' + (teplo ? '<td></td><td></td>' : '') : '';
      if (m.stav !== 'meri') return `<tr data-k="${b.id}x"><td><b>${e(b.nazev)}</b></td><td colspan="3" class="mut">${m.stav === 'neumoznil' ? 'trojnásobek průměru na 1 m² (příloha č. 2 vyhlášky)' : 'průměr na 1 m² (' + (teplo ? '' : 'obdobně podle ') + '§ 3 odst. 6 vyhlášky)'}</td>${dal}</tr>`;
      if (!zmena) { const kl = us[0].klic, h = (m.useky[kl]) || prazdna; return `<tr data-k="${b.id}1"><td><b>${e(b.nazev)}</b> <span class="mut">${e(jmenoUseku(us[0]))}</span></td>${bunky(c + '.useky.' + kl, h)}${dal}</tr>`; }
      return `<tr data-k="${b.id}z"><td colspan="4"><b>${e(b.nazev)}</b> <label class="zask" style="display:inline-flex;margin-left:8px;min-height:0"><input type="checkbox" data-zmena="odecteno" data-i="${i}" data-byt="${b.id}" ${m.odectenoPriZmene ? 'checked' : ''}>odečteno při změně nájemníka</label></td>${dal}</tr>` +
        (m.odectenoPriZmene ? us.map(u => `<tr data-k="${e(u.klic)}"><td style="padding-left:18px">${e(jmenoUseku(u))}<br><span class="drob">${L.usekText(u)}</span></td>${bunky(c + '.useky.' + u.klic, m.useky[u.klic] || prazdna)}${prazdDal}</tr>`).join('')
          : `<tr data-k="${b.id}c"><td style="padding-left:18px">celý byt<br><span class="drob">rozdělí se podle ${teplo ? 'klimatické náročnosti měsíců' : 'osob a dnů'}</span></td>${bunky(c + '.celkem', m.celkem)}${prazdDal}</tr>`);
    }).join('');
    return `<h3>Měření v bytech</h3><div class="posun"><table class="t"><thead><tr><th>Byt</th><th class="c">Počáteční stav</th><th class="c">Konečný stav</th><th class="c">nebo spotřeba</th>${stavy ? '<th>Stav měření</th>' : ''}${teplo ? '<th class="c">Koeficient</th><th class="c">Minulé období</th>' : ''}</tr></thead><tbody>${radky}</tbody></table></div><div class="radek-tl">${tl('odecty', '📟 Převzít z Domácích odečtů', `data-i="${i}"`)}</div>`;
  }

  /* ---------- Výsledek ---------- */
  const IK = { chyba: '✕', varovani: '!', info: 'i' };
  function seznamKontrol(jen) {
    const K = jen ? v.kontroly.filter(jen) : v.kontroly, S = v.souhrn;
    return `<ul class="kontroly"><li class="${S.rozdil ? 'chyba' : 'ok'}"><span class="uz">${S.rozdil ? '✕' : '✓'}</span><span>Součet podílů ${kc(S.naklad - S.nerozdeleno - S.rozdil)} ${S.rozdil ? 'nesedí' : 'přesně odpovídá rozděleným nákladům'}${S.nerozdeleno ? ', nerozděleno zůstává ' + kc(S.nerozdeleno) : ''}.</span></li>${K.map(k => `<li class="${k.uroven}"><span class="uz" title="${{ chyba: 'Chyba', varovani: 'Upozornění', info: 'Informace' }[k.uroven]}">${IK[k.uroven]}</span><span>${e(k.text)}</span>${k.kde && k.kde !== 'vysledek' ? tl('zalozka', 'Přejít', `data-z="${k.kde}"`) : ''}</li>`).join('')}</ul>`;
  }
  KRESLI.vysledek = () => {
    const S = v.souhrn, max = Math.max(1, ...v.ucty.map(x => Math.max(x.naklad, x.prijato)));
    return `<div class="dlazdice"><div class="dl"><div class="nad">Náklady celkem</div><div class="velke">${kc(S.naklad)}</div></div><div class="dl"><div class="nad">Přijaté zálohy</div><div class="velke">${kc(S.prijato)}</div></div><div class="dl"><div class="nad">Nedoplatky k zaplacení</div><div class="velke ned">${kc(S.nedoplatky)}</div></div><div class="dl"><div class="nad">Přeplatky k vrácení</div><div class="velke pre">${kc(S.preplatky)}</div></div></div>
<section class="karta"><h2>Kontrola</h2>${seznamKontrol()}</section>
<section class="karta"><h2>Nájemníci</h2><div class="lide">${v.ucty.filter(x => x.usek.najem && x.usek.najem.druh !== 'vlastnik').map(x => `<div class="clovek" data-k="${x.usek.klic}"><div class="kdo">${e(jmenoUseku(x.usek))}</div><div class="drob">${e(x.usek.byt.nazev)}, ${L.usekText(x.usek)}</div>${x.pausal ? `<p class="drob">Paušál se nevyúčtovává. Skutečné náklady by byly ${kc(x.naklad)}.</p>` : `<div class="castka ${x.vysledek < 0 ? 'ned' : 'pre'}">${x.vysledek < 0 ? 'Nedoplatek' : 'Přeplatek'} ${kc(Math.abs(x.vysledek))}</div><div class="pruhy"><span>Náklady</span><i style="width:${(x.naklad / max * 100).toFixed(1)}%"></i><b>${kc(x.naklad)}</b><span>Zálohy</span><i class="z" style="width:${(x.prijato / max * 100).toFixed(1)}%"></i><b>${kc(x.prijato)}</b></div>${tl('naDokument', '📄 Otevřít dokument', `data-n="${x.usek.najem.id}"`)}`}</div>`).join('') || '<p class="popis">Zatím žádný nájemník v období.</p>'}</div></section>
<section class="karta"><h2>Rozdělení nákladů (Kč)</h2><div class="posun"><table class="t"><thead><tr><th>Byt a uživatel</th>${v.sluzby.map(r => `<th class="c">${e(r.sluzba.nazev)}</th>`).join('')}<th class="c">Celkem</th></tr></thead><tbody>${v.ucty.map(x => `<tr data-k="${x.usek.klic}"><td>${e(x.usek.byt.nazev)}<br><span class="drob">${e(L.kdo(x))}, ${x.usek.dny} dnů</span></td>${x.naklady.map(c => `<td class="c">${kc(c, true)}</td>`).join('')}<td class="c"><b>${kc(x.naklad, true)}</b></td></tr>`).join('')}</tbody><tfoot><tr><td>Celkem</td>${v.sluzby.map(r => `<td class="c">${kc(r.naklad, true)}</td>`).join('')}<td class="c">${kc(S.naklad, true)}</td></tr></tfoot></table></div>
<div class="mrizka jedno" style="margin-top:12px">${popisek('Výsledek pro nájemce', inSel('nastaveni.zaokr', [['halere', 'přesně na haléře'], ['koruny', 'zaokrouhlit na celé koruny']]))}</div></section>`;
  };

  /* ---------- QR ---------- */
  function qrSvg(text) {
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    const q = qrcode(0, 'M'); q.addData(text, 'Byte'); q.make();
    const n = q.getModuleCount(); let d = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
    return `<svg viewBox="0 0 ${n + 8} ${n + 8}" shape-rendering="crispEdges" role="img" aria-label="${/^SPD\*/.test(text) ? 'QR Platba' : 'Ukázkový kód, není v něm platba'}"><rect width="${n + 8}" height="${n + 8}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }

  /* ---------- Dokument ---------- */
  const uctovani = () => v.ucty.filter(x => !x.vlastnik && !x.pausal);
  const vybranyUcet = () => uctovani().find(x => x.usek.najem.id === vybrany) || uctovani()[0];
  KRESLI.dokument = () => {
    const U = uctovani(), x = vybranyUcet();
    if (!x) return `<section class="karta"><h2>Vyúčtování pro nájemníka</h2><p class="popis">Zatím není komu vyúčtovat. Přidejte nájemníka v části Nájemníci.</p></section>`;
    const n = x.usek.najem, i = p.najmy.indexOf(n), chyby = v.kontroly.filter(k => k.uroven === 'chyba'), pl = x.vysledek < 0 ? L.platbaNedoplatku(p, x) : null, pre = x.vysledek > 0 && n.ucet ? L.platbaPreplatku(p, x) : null;
    return `<div class="dok"><section class="karta"><h2>Pro koho</h2>${popisek('Nájemník', `<select data-zmena="vybrany">${U.map(q => `<option value="${q.usek.najem.id}" ${q === x ? 'selected' : ''}>${e(q.usek.byt.nazev + ' – ' + jmenoUseku(q.usek))}</option>`).join('')}</select>`)}
<div class="radek-tl" style="margin:0 0 12px">${tl('tisk1', '🖨 Tisk / PDF', '', 'hlavni-tl')}${tl('kopie', '📋 Text do e-mailu')}${/@/.test(n.kontakt) ? tl('mail', '✉️ E-mail') : ''}</div>
${chyby.length ? `<div class="uvod" style="border-color:var(--danger)"><p>Vyúčtování má ${chyby.length === 1 ? 'chybu' : 'chyby'} v zadání, před odesláním je opravte.</p>${tl('zalozka', 'Zobrazit', 'data-z="vysledek"')}</div>` : ''}
${pl && pl.chyba ? `<p class="drob">QR platba chybí: ${e(pl.chyba)}.</p>` : ''}
${popisek('Datum vystavení', inDat('nastaveni.vystaveno'))}${popisek('Dohodnutá splatnost (dnů od doručení)', inCis('nastaveni.splatnost', 'placeholder="bez dohody 4 měsíce"'))}${popisek('Doručeno nájemci', inDat(`najmy.${i}.doruceno`))}
${inZas('nastaveni.navrhZaloh', 'Navrhnout nové zálohy')}${p.nastaveni.navrhZaloh ? popisek('Nové zálohy od', inDat('nastaveni.zalohyOd')) : ''}${inZas('nastaveni.tisknoutMesice', 'Osoby a platby po měsících')}
${popisek('Poznámka do všech vyúčtování', `<textarea data-p="nastaveni.poznamka">${e(p.nastaveni.poznamka)}</textarea>`)}
${p.sluzby.some(s => ['teplo', 'tepla'].includes(s.klic)) ? popisek('Energetické středisko v kraji (kontakt)', `<textarea data-p="nastaveni.ekis">${e(p.nastaveni.ekis)}</textarea>`) + popisek('Údaje od dodavatele tepla (zdroje, emise, daně)', `<textarea data-p="nastaveni.dodavatelTepla">${e(p.nastaveni.dodavatelTepla)}</textarea>`) + '<p class="drob">U vytápění a teplé vody předepisuje obsah vyúčtování § 6 vyhlášky č. 269/2015 Sb. Údaje od dodavatele se uvádějí jen u dálkového tepla, pokud je dodavatel uvedl.</p>' : ''}
${pre && pre.spayd ? `<h3>Vrácení přeplatku</h3><div style="background:#fff;width:150px;border-radius:6px;padding:4px">${qrSvg(L.obsahQr(p, pre))}</div><p class="drob">QR kód pro vaši platbu nájemci, do dokumentu se netiskne.</p>` : ''}</section>
<div class="papir" data-k="papir">${L.vyuctovani(p, v, x, qrSvg)}</div></div>`;
  };

  /* ---------- Jistota ---------- */
  const dnesIso = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const najemci = () => p.najmy.filter(n => n.druh !== 'vlastnik');
  const kauceNajem = () => najemci().find(n => n.id === vybranaKauce) || najemci().find(n => n.do && n.kauce.vklady.length) || najemci()[0];
  KRESLI.kauce = () => {
    const n = kauceNajem();
    if (!n) return `<section class="karta"><h2>Jistota (kauce)</h2><p class="popis">Přidejte nejdřív nájemníka.</p></section>`;
    const i = p.najmy.indexOf(n), c = `najmy.${i}.kauce.`, k = J.kauce(n, dnesIso());
    return `<div class="dok"><section class="karta"><h2>Jistota (kauce)</h2>${popisek('Nájemník', `<select data-zmena="kauceKdo">${najemci().map(q => `<option value="${q.id}" ${q === n ? 'selected' : ''}>${e((p.byty[poradi(q.bytId)] || {}).nazev + ' – ' + (q.jmeno || 'bez jména'))}</option>`).join('')}</select>`)}
<h3>Složeno</h3>${n.kauce.vklady.map((x, j) => `<div class="mrizka" style="grid-template-columns:1.35fr 1fr auto;margin-bottom:6px" data-k="v${j}">${popisek('Kdy', inDat(`${c}vklady.${j}.datum`))}${popisek('Částka (Kč)', inCis(`${c}vklady.${j}.castka`))}${tl('smazVklad', '✕', `data-j="${j}" aria-label="Odebrat vklad"`, 'smaz')}</div>`).join('')}${tl('pridejVklad', '➕ Přidat částku')}
<h3>Úrok</h3>${popisek('Roční sazba (%)', inCis(c + 'sazba'))}${inZas(c + 'sjednana', 'Sazba je ujednaná ve smlouvě')}
<p class="drob">Zákon přiznává úrok „alespoň ve výši zákonné sazby“, ale číslo nestanoví. Soudy většinou berou obvyklý úrok bankovních úvěrů v době uzavření smlouvy (§ 1802), nejčastěji spotřebitelský úvěr bez zajištění. V únoru 2026 to bylo v průměru 7,34 % (ČNB ARAD, podle epravo.cz). Sazbu pro svou smlouvu si ověřte, výklad není jednotný.</p>
${popisek('Vráceno dne', inDat(c + 'vraceno'))}${popisek('Ujednaná smluvní pokuta (Kč, pokud je)', inCis(c + 'pokuta'))}
<h3>Započtené dluhy nájemce</h3>${n.kauce.srazky.map((x, j) => `<div class="mrizka" style="grid-template-columns:1.6fr 1fr auto;margin-bottom:6px" data-k="s${j}">${popisek('Za co', inTxt(`${c}srazky.${j}.popis`))}${popisek('Částka (Kč)', inCis(`${c}srazky.${j}.castka`))}${tl('smazSrazku', '✕', `data-j="${j}" aria-label="Odebrat srážku"`, 'smaz')}</div>`).join('')}<div class="radek-tl" style="margin-top:4px">${tl('pridejSrazku', '➕ Přidat položku')}${(() => { const x = uctovani().find(q => q.usek.najem === n); return x && x.vysledek < 0 ? tl('srazNedoplatek', 'Nedoplatek služeb ' + kc(-x.vysledek)) : ''; })()}</div>
<p class="drob">Započíst jde jen skutečný a určitý dluh. Nezaplacenou zálohu na služby neodečítejte podruhé, když už je v nedoplatku z vyúčtování.</p>
${k.chyby.length ? `<ul class="kontroly">${k.chyby.map(t => `<li class="varovani"><span class="uz">!</span><span>${e(t)}</span></li>`).join('')}</ul>` : ''}
<div class="radek-tl">${tl('tiskKauce', '🖨 Tisk / PDF', '', 'hlavni-tl')}</div></section>
<div class="papir" data-k="papirk">${L.jistota(p, n, k, dnesIso(), qrSvg)}</div></div>`;
  };

  /* ---------- Lhůty ---------- */
  const kalk = { castka: '', od: '', do: '', repo: '' };
  KRESLI.lhuty = () => {
    const LL = J.lhuty(p, v), dnes = dnesIso(), D0 = J.lhutaDoruceni(p), vsichni = uctovani();
    const zb = d => { const k = J.den(d) - J.den(dnes); return k === 0 ? 'dnes' : k > 0 ? 'za ' + k + (k === 1 ? ' den' : k < 5 ? ' dny' : ' dnů') : 'před ' + -k + (k === -1 ? ' dnem' : ' dny'); };
    const kc0 = J.cislo(kalk.castka), rep = J.cislo(kalk.repo), chybaK = !kalk.castka.trim() || !kalk.od || !kalk.do ? 'Vyplňte částku a obě data.' : !(kc0 > 0) ? 'Dlužná částka musí být kladné číslo, například 1250,50.' : kalk.repo.trim() && !(rep >= 0 && rep <= 100) ? 'Repo sazba musí být číslo od 0 do 100.' : kalk.do < kalk.od ? 'Zaplaceno musí být po prvním dni prodlení.' : '';
    const u = chybaK ? null : J.urokZProdleni(kc0, kalk.od, kalk.do, rep);
    return `<section class="karta"><h2>Lhůty <span class="vpr">${tl('ics', '📅 Do kalendáře (ICS)')}</span></h2><p class="popis">Vyúčtování musí nájemce dostat do 4 měsíců od konce období, tedy do <b>${datumCz(D0.zakl)}</b>${D0.posun !== D0.zakl ? ` (den připadá na víkend nebo svátek, posledním dnem je ${datumCz(D0.posun)})` : ''}. Další lhůty se počítají ode dne, kdy ho dostal.</p>
${vsichni.length ? `<h3>Kdy jste vyúčtování doručili</h3><div class="mrizka">${vsichni.map(x => { const i = p.najmy.indexOf(x.usek.najem), pk = J.pokuta(p, x.usek.najem.doruceno); return `<div data-k="${x.usek.klic}">${popisek(e(x.usek.byt.nazev + ' – ' + jmenoUseku(x.usek)), inDat(`najmy.${i}.doruceno`))}${pk.dnu ? `<p class="drob ned">O ${pk.dnu} dnů pozdě, pokuta až ${kc(pk.castka)}</p>` : ''}</div>`; }).join('')}</div>` : ''}
<h3>Co kdy končí</h3><div class="posun"><table class="t"><thead><tr><th>Termín</th><th>Co</th><th>Koho se týká</th><th class="c">Částka</th></tr></thead><tbody>${LL.map(l => `<tr><td style="white-space:nowrap"><b>${datumCz(l.datum)}</b><br><span class="drob">${zb(l.datum)}${l.posun !== l.datum ? ', posouvá se na ' + datumCz(l.posun) : ''}</span></td><td>${e(l.nazev)}<br><span class="drob">${e(l.popis)}</span></td><td>${e(l.kdo || (l.ceka ? 'všech nájemců' : 'vše doručeno'))}</td><td class="c">${l.castka ? kc(Math.abs(l.castka)) : ''}</td></tr>`).join('')}</tbody></table></div>
<div class="mrizka jedno" style="margin-top:12px">${popisek('Pokuta za den prodlení (Kč, nejvýš 50)', inCis('nastaveni.pokuta'))}</div><p class="drob">Bez jiné dohody 50 Kč za každý započatý den. Platí oběma směry: i pro nájemce, který neoznámí změnu počtu osob (§ 13 zákona).</p></section>
<section class="karta"><h2>Úrok z prodlení</h2><p class="popis">Když druhá strana nezaplatí nedoplatek nebo nevrátí přeplatek včas. Repo sazba ČNB k prvnímu dni pololetí, v němž prodlení začalo, plus 8 procentních bodů.</p><div class="mrizka">${popisek('Dlužná částka (Kč)', `<input class="cis" data-zmena="kalk" data-co="castka" inputmode="decimal" value="${e(kalk.castka)}">`)}${popisek('První den prodlení', `<input type="date" data-zmena="kalk" data-co="od" value="${kalk.od}">`)}${popisek('Zaplaceno dne', `<input type="date" data-zmena="kalk" data-co="do" value="${kalk.do}">`)}${popisek('Repo sazba (%, jinak sama)', `<input class="cis" data-zmena="kalk" data-co="repo" inputmode="decimal" value="${e(kalk.repo)}" placeholder="${u && u.repo != null ? cz(u.repo) : ''}">`)}</div>
<p id="urokVysl">${!u ? '<span class="drob">' + chybaK + '</span>' : u.chybiRepo ? `Repo sazbu k ${datumCz(u.chybiRepo)} tu nemám, doplňte ji podle ČNB.` : `Úrok <b>${kc(u.urok)}</b> za ${u.dnu} dnů při ${cz(u.sazba)} % ročně (repo ${cz(u.repo)} % k ${datumCz(u.pololeti)}).`}</p><p class="drob">Repo sazby k 1. dni pololetí: ${Object.entries(J.REPO).slice(-7).map(([d, r]) => datumCz(d) + ' ' + cz(r) + ' %').join(' · ')}. Stav podle ČNB ke dni ${datumCz(J.DATA.OVERENO)}; k 1. 1. 2027 je tu naposledy vyhlášená sazba. Počítá se každý den prodlení včetně dne zaplacení a rok má skutečný počet dnů. Zákon způsob počítání neurčuje, je to obvyklý výklad.</p></section>`;
  };

  /* ---------- Zákon a dohoda ---------- */
  const ZAKON = [
    ['Zúčtovací období', 'Nejvýš 12 měsíců.', 'Začátek určí poskytovatel, nemusí to být leden.', '§ 2 odst. 1 písm. c)'],
    ['Doručení vyúčtování', 'Nejpozději do 4 měsíců od konce období, i tomu, kdo se odstěhoval dřív.', '–', '§ 7 odst. 1'],
    ['Co musí obsahovat', 'Skutečné náklady po službách a celkové přijaté zálohy tak, aby šel rozdíl zkontrolovat. U tepla a teplé vody navíc dlouhý výčet z § 6 vyhlášky.', '–', '§ 7 odst. 2; § 6 vyhl. 269/2015'],
    ['Zaplacení rozdílu', 'Nejpozději do 4 měsíců od doručení vyúčtování.', 'Kratší lhůta, například 30 dnů.', '§ 7 odst. 3'],
    ['Způsob rozdělení služeb', 'Bez dohody: voda podle vodoměrů ve všech bytech, jinak směrná čísla; komíny podle vyústění; televize podle zásuvek; výtah, světlo, úklid, odpad a jímka podle osob.', 'Jiný způsob s dvoutřetinovou většinou nájemců v domě. Měnit ho jde až po skončení období.', '§ 5'],
    ['Vytápění', 'Základní složka 40–60 % podle započitatelné plochy, zbytek podle měřidel. Výchozí výše 60, 50 nebo 40 % podle třídy budovy, odchylka nejvýš 10 procentních bodů. Náklad na 1 m² musí být v mezích 70–200 % průměru.', 'Kde není povinné měření, může platit jiná dohoda se všemi nájemci v domě.', '§ 6; § 3 a příl. 6 vyhl. 269/2015'],
    ['Teplá voda', 'Teplo na ohřev 30 % podle plochy a 70 % podle vodoměrů, voda 100 % podle vodoměrů.', 'Dohoda se všemi nájemci v domě.', '§ 6; § 4 vyhl. 269/2015'],
    ['Zálohy', 'Bez dohody dvanáctina ročních nákladů. Zvýšení platí nejdřív od prvního dne měsíce po doručení písemného a odůvodněného oznámení.', 'Výše záloh.', '§ 4'],
    ['Počet osob', 'Počítají se osoby, které v bytě žijí déle než 2 měsíce období. Nájemce změnu oznámí písemně bez zbytečného odkladu.', '–', '§ 2 odst. 1 písm. g), § 12; § 2272 OZ'],
    ['Námitky a doklady', 'Nájemce má 30 dnů na žádost o doklady i na námitky. Pronajímatel vyhoví, respektive námitky vyřídí, do 30 dnů. Bez námitek platí, že nájemce souhlasí.', '–', '§ 8'],
    ['Pokuta za zpoždění', '50 Kč za každý započatý den, pokud není ujednáno jinak.', 'Nižší pokuta s dvoutřetinovou většinou nájemců, nikdy víc než 50 Kč.', '§ 13'],
    ['Paušál', 'U nájmu na dobu neurčitou nebo delší než 24 měsíců se teplo, teplá a studená voda musí vyúčtovat vždy.', 'Služby (i s nájemným) lze jinak sloučit do paušálu, ten se nevyúčtovává.', '§ 9'],
    ['Co službou není', 'Revize, odpisy a podobné položky; náklady na vyhotovení a doručení vyúčtování ani na měsíční informace o spotřebě.', '–', '§ 2 odst. 1 písm. d), § 7 odst. 4, § 8a odst. 4'],
    ['Písemná forma', 'Všechna ujednání podle zákona o službách musí být písemná.', '–', '§ 1 odst. 4'],
    ['Jistota (kauce)', 'Spolu se smluvní pokutou nejvýš trojnásobek měsíčního nájemného. Vrací se při skončení nájmu, s úrokem od složení alespoň ve výši zákonné sazby.', 'Zda se jistota skládá, její výše do limitu a vyšší úrok.', '§ 2254 OZ'],
    ['Dálkové odečty tepla', 'Kde se měřidla odečítají na dálku, dostává nájemce informaci o spotřebě za každý měsíc do konce měsíce následujícího.', 'Jiné podmínky jen v mezích zákona, s dvoutřetinovou většinou.', '§ 8a'],
    ['Splatnost nájemného', 'Předem na každý měsíc, nejpozději do pátého dne. Zálohy na služby se platí spolu s nájemným.', 'Pozdější den.', '§ 2251 OZ'],
    ['Zvýšení nájemného bez dohody ve smlouvě', 'Písemný návrh do obvyklé výše, nejvýš o 20 % za poslední 3 roky a ne dřív než po 12 měsících beze změny. Obvyklou výši je třeba doložit. Souhlasí-li nájemce, platí se od třetího měsíce po doručení. Nepřijde-li do 2 měsíců písemný souhlas, může pronajímatel do dalších 3 měsíců k soudu.', 'Zvyšování každý rok, například o inflaci.', '§ 2248, 2249 OZ; nař. vlády 453/2013'],
    ['Zvýšení po stavebních úpravách', 'Když úpravy trvale zlepší byt nebo dům: bez dohody ročně nejvýš o 3,5 % účelně vynaložených nákladů.', 'Ročně nejvýš o 10 % nákladů; souhlas nájemců dvou třetin bytů zavazuje i ostatní.', '§ 2250 OZ'],
    ['Dluh a upomínka', 'Úrok z prodlení je repo sazba k 1. dni pololetí plus 8 procentních bodů. Kdo chce po soudu náhradu nákladů, musí dlužníka vyzvat nejméně 7 dnů před žalobou.', 'Jiný úrok, pokud není nepřiměřený.', '§ 1970 OZ; nař. vlády 351/2013; § 142a o. s. ř.'],
    ['Výpověď pro dluh', 'Bez výpovědní doby jen při zvlášť závažném porušení, třeba když dluh dosáhne aspoň tří měsíčních plateb. Předtím musí přijít výzva k nápravě v přiměřené době.', '–', '§ 2291 OZ'],
    ['Vrácení bytu', 'Nájemce vrací byt v den skončení nájmu ve stavu, v jakém ho převzal, kromě běžného opotřebení a vad, které má odstranit pronajímatel.', 'Předávací protokol.', '§ 2292, 2293 OZ'],
    ['Daň z nájmu', 'Osoba, která nepronajímá v rámci podnikání, uvádí příjmy v příloze č. 2. Výdaje jsou skutečné, nebo 30 % z příjmů, nejvýš 600 000 Kč.', '–', '§ 9 zákona 586/1992']
  ];
  KRESLI.zakon = () => `<section class="karta zakon"><h2>Co je ze zákona a co je dohoda</h2><p class="popis">Znění přečtená ${datumCz(J.DATA.OVERENO)}. Paragrafy bez dalšího označení jsou ze zákona č. 67/2013 Sb., OZ je občanský zákoník. Je to stručný výtah pro orientaci, ne právní rada; u sporu nebo neobvyklé situace se poraďte s odborníkem.</p><table class="t"><thead><tr><th style="width:15%">Věc</th><th>Ze zákona</th><th>Co si můžete dohodnout</th><th style="width:16%">Kde</th></tr></thead><tbody>${ZAKON.map(r => `<tr><td>${r[0]}</td><td data-n="Ze zákona">${r[1]}</td><td data-n="Dohoda">${r[2]}</td><td data-n="Kde" class="mut">${r[3]}</td></tr>`).join('')}</tbody></table></section>
<section class="karta zakon"><h2>Co je nové od 1. ledna 2027</h2><p class="popis">Zákon č. 67/2013 Sb. má od 1. 1. 2027 nové vymezení dálkově odečitatelného měřidla: nově je to takové, k jehož odečtu není nutný přístup do bytu (dosud odečet na víc než 250 metrů). Víc domácností tak dostává měsíční informace o spotřebě tepla a teplé vody. Lhůty, pokuta, pravidla rozúčtování ani ustanovení občanského zákoníku o nájmu bytu se k tomuto dni nezměnily.</p></section>
<section class="karta zakon"><h2>Zdroje</h2><ul class="zdroje"><li><a href="https://www.zakonyprolidi.cz/cs/2013-67" target="_blank" rel="noopener">Zákon č. 67/2013 Sb.</a> – služby spojené s užíváním bytů, znění od 1. 1. 2026 a <a href="https://www.zakonyprolidi.cz/cs/2013-67/zneni-20270101" target="_blank" rel="noopener">znění od 1. 1. 2027</a></li><li><a href="https://www.zakonyprolidi.cz/cs/2015-269" target="_blank" rel="noopener">Vyhláška č. 269/2015 Sb.</a> – rozúčtování tepla a teplé vody, znění od 1. 1. 2024</li><li><a href="https://www.zakonyprolidi.cz/cs/2012-89" target="_blank" rel="noopener">Zákon č. 89/2012 Sb.</a>, občanský zákoník – § 605 a 607 (počítání lhůt), § 1802 (úroky), § 2235–2301 (nájem bytu)</li><li><a href="https://www.zakonyprolidi.cz/cs/2001-428" target="_blank" rel="noopener">Vyhláška č. 428/2001 Sb.</a>, příloha č. 12 – směrná čísla roční potřeby vody</li><li><a href="https://www.zakonyprolidi.cz/cs/2013-351" target="_blank" rel="noopener">Nařízení vlády č. 351/2013 Sb.</a>, § 2 – úrok z prodlení</li><li><a href="https://www.zakonyprolidi.cz/cs/2013-453" target="_blank" rel="noopener">Nařízení vlády č. 453/2013 Sb.</a> – srovnatelné nájemné obvyklé v daném místě</li><li><a href="https://www.zakonyprolidi.cz/cs/1963-99" target="_blank" rel="noopener">Zákon č. 99/1963 Sb.</a>, občanský soudní řád – § 142a (výzva před žalobou)</li><li><a href="https://www.zakonyprolidi.cz/cs/1992-586" target="_blank" rel="noopener">Zákon č. 586/1992 Sb.</a>, o daních z příjmů – § 9, a <a href="https://financnisprava.gov.cz/cs/dane/dane/dan-z-prijmu/fyzicke-osoby/pronajimatel" target="_blank" rel="noopener">Finanční správa: Pronajímatel</a></li><li><a href="https://csu.gov.cz/mira_inflace" target="_blank" rel="noopener">ČSÚ – míra inflace</a></li><li><a href="https://www.cnb.cz/cs/casto-kladene-dotazy/Jak-se-vyvijela-dvoutydenni-repo-sazba-CNB/" target="_blank" rel="noopener">ČNB – vývoj dvoutýdenní repo sazby</a></li><li><a href="https://www.epravo.cz/top/clanky/problematicke-otazky-uroceni-jistoty-121503.html" target="_blank" rel="noopener">epravo.cz – Problematické otázky úročení jistoty</a> (rozsudky, sazba za únor 2026)</li></ul></section>`;

  /* ---------- změny mimo projekt ---------- */
  const ZMENY = {
    novaSluzba(el) { const d = el.value; el.value = ''; if (!d) return; zmen(() => { p.sluzby.push(J.novaSluzba(d, p.byty.length === 1 ? { klic: 'primo' } : {})); }); const k = document.querySelectorAll('#cast-sluzby > .karta'); k[k.length - 1].scrollIntoView({ block: 'center' }); },
    odecteno(el) { zmen(() => { const s = p.sluzby[+el.dataset.i], b = el.dataset.byt; s.mereni[b] = J.normMereni(s.mereni[b]); s.mereni[b].odectenoPriZmene = el.checked; }); },
    vybrany(el) { vybrany = el.value; kresli(); },
    kauceKdo(el) { vybranaKauce = el.value; kresli(); },
    kalk(el) { kalk[el.dataset.co] = el.value; kresli(); },
    odMeridlo() { nahledOdectu(); }
  };

  /* ---------- příkazy ---------- */
  const PR = {
    pruvodceKrok(el) {
      const k = A.pruvodce(p, v).kroky.find(x => x.kod === el.dataset.krok); PR.zalozka({ dataset: { z: k.kde } });
      const t = k.sel && document.querySelector('#cast-' + k.kde + ' ' + k.sel); if (!t) return;
      for (let d = t.closest('details'); d; d = d.parentElement.closest('details')) d.open = true;
      t.scrollIntoView({ block: 'center' }); if (t.focus && !/^LI$/.test(t.nodeName)) t.focus({ preventScroll: true });
    },
    pruvodceKonec() { zmen(() => { p.pruvodce = false; }); },
    pruvodceZap() { zmen(() => { if (p.ukazka) { D.info('Průvodce je pro vlastní vyúčtování. Založte si ho přes Začít vlastní.'); return false; } p.pruvodce = true; }); },
    pridejZmenu(el) { zmen(() => { const n = p.najmy.find(x => x.id === el.dataset.n), m = J.mesiceV(...J.rozsah(p)); n.zmeny.push({ od: m[Math.min(m.length - 1, Math.floor(m.length / 2))].ym, najemne: null, zalohy: null }); }); },
    smazZmenu(el) { zmen(() => { p.najmy.find(x => x.id === el.dataset.n).zmeny.splice(+el.dataset.j, 1); }); },
    zpet() { posunHist(-1); }, znovu() { posunHist(1); },
    zalozka(el) { zalozka = el.dataset.z; try { sessionStorage.setItem(J.KLIC + '_zalozka', zalozka); } catch (x) { /* nevadí */ } kresli(); scrollTo(0, 0); const b = $('zal-' + zalozka); b.scrollIntoView({ inline: 'center', block: 'nearest' }); },
    rok(el) { const r = el.dataset.rok; zmen(() => { p.obdobi = { od: r + '-01-01', do: r + '-12-31' }; }); },
    pridejByt() { zmen(() => { p.byty.push(J.novyByt({ nazev: 'Byt ' + (p.byty.length + 1) })); }); },
    async smazByt(el) {
      const b = p.byty[+el.dataset.i], n = p.najmy.filter(x => x.bytId === b.id).length;
      if (n && !await D.potvrd(`Odebrat ${b.nazev} i s nájemníky (${n})?`)) return;
      zmen(() => { p.byty = p.byty.filter(x => x !== b); p.najmy = p.najmy.filter(x => x.bytId !== b.id); p.evidence.pohyby = p.evidence.pohyby.filter(x => p.najmy.some(q => q.id === x.najemId)); for (const s of p.sluzby) { delete s.primo[b.id]; delete s.mereni[b.id]; } });
    },
    pridejNajem(el) {
      zmen(() => {
        const us = J.usekyBytu(p, p.byty[poradi(el.dataset.byt)]), volno = us.filter(u => !u.najem).pop();
        p.najmy.push(J.novyNajem({ bytId: el.dataset.byt, od: volno ? J.iso(volno.od) : J.pridejDny(p.obdobi.do, 1) }));
        if (!volno) D.info('Byt je v období celý obsazený. Zkraťte nájem předchozímu nájemníkovi a upravte začátek nového.');
      });
    },
    async smazNajem(el) { const n = p.najmy.find(x => x.id === el.dataset.n); if (n.jmeno && !await D.potvrd(`Odebrat nájemníka ${n.jmeno}?`)) return; zmen(() => { p.najmy = p.najmy.filter(x => x !== n); p.evidence.pohyby = p.evidence.pohyby.filter(x => x.najemId !== n.id); }); },
    async smazSluzbu(el) { const s = p.sluzby[+el.dataset.i]; if (v.sluzby[+el.dataset.i].naklad && !await D.potvrd(`Odebrat službu ${s.nazev}?`)) return; zmen(() => { p.sluzby = p.sluzby.filter(x => x !== s); for (const n of p.najmy) delete n.zalohy[s.id]; }); },
    pridejDoklad(el) { zmen(() => { const s = p.sluzby[+el.dataset.i]; s.doklady.push({ popis: '', castka: s.doklady.length ? null : s.naklad || null }); }); },
    smazDoklad(el) { zmen(() => { const s = p.sluzby[+el.dataset.i], x = s.doklady.splice(+el.dataset.j, 1)[0]; if (!s.doklady.length && x.castka != null) s.naklad = x.castka; }); },
    naDokument(el) { vybrany = el.dataset.n; PR.zalozka({ dataset: { z: 'dokument' } }); },
    pridejVklad() { zmen(() => { const n = kauceNajem(); vybranaKauce = n.id; n.kauce.vklady.push({ datum: n.od, castka: null }); }); },
    smazVklad(el) { zmen(() => { const n = kauceNajem(); vybranaKauce = n.id; n.kauce.vklady.splice(+el.dataset.j, 1); }); },
    pridejSrazku() { zmen(() => { const n = kauceNajem(); vybranaKauce = n.id; n.kauce.srazky.push({ popis: '', castka: null }); }); },
    smazSrazku(el) { zmen(() => { const n = kauceNajem(); vybranaKauce = n.id; n.kauce.srazky.splice(+el.dataset.j, 1); }); },
    srazNedoplatek() { zmen(() => { const n = kauceNajem(), x = uctovani().find(q => q.usek.najem === n); vybranaKauce = n.id; n.kauce.srazky.push({ popis: 'Nedoplatek služeb ' + L.obdobi(p), castka: -x.vysledek / 100 }); }); },
    tisk1() { const x = vybranyUcet(); if (!x) return D.chyba('Není komu vyúčtovat.'); tiskni(L.vyuctovani(p, v, x, qrSvg), 'Vyuctovani_' + p.obdobi.od.slice(0, 4) + '_' + x.usek.byt.nazev); },
    tiskVse() { const U = uctovani(); if (!U.length) return D.chyba('Není komu vyúčtovat.'); tiskni(U.map(x => L.vyuctovani(p, v, x, qrSvg)).join(''), 'Vyuctovani_' + p.nazev); },
    tiskKauce() { const n = kauceNajem(); if (!n) return D.chyba('Není zadaný žádný nájemník.'); tiskni(L.jistota(p, n, J.kauce(n, dnesIso()), dnesIso(), qrSvg), 'Jistota_' + (n.jmeno || 'najemnik')); },
    tiskPrehled() { tiskni(L.prehled(p, v), 'Prehled_' + p.nazev, true); },
    csv() { stahni(new Blob([J.csv(p, v)], { type: 'text/csv;charset=utf-8' }), soubor(p.nazev) + '.csv'); },
    ics() { const r = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'; stahni(new Blob([J.ics(p, J.lhuty(p, v), r)], { type: 'text/calendar;charset=utf-8' }), 'Lhuty_' + soubor(p.nazev) + '.ics'); },
    async kopie() { const t = L.text(p, v, vybranyUcet()); try { await navigator.clipboard.writeText(t); D.info('Text je zkopírovaný.'); } catch (x) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); ok ? D.info('Text je zkopírovaný.') : D.chyba('Kopírování prohlížeč nepovolil.'); } },
    mail() { const x = vybranyUcet(), a = document.createElement('a'); a.href = 'mailto:' + encodeURIComponent((x.usek.najem.kontakt.match(/[^\s,;]+@[^\s,;]+/) || [''])[0]) + '?subject=' + encodeURIComponent('Vyúčtování služeb ' + L.obdobi(p)) + '&body=' + encodeURIComponent(L.text(p, v, x)); a.click(); },
    napoveda() { $('dlgNapoveda').showModal(); },
    novy() { const d = $('dlgNovy'), r = new Date().getMonth() < 6 ? new Date().getFullYear() - 1 : new Date().getFullYear(); $('nvNazev').value = ''; $('nvOd').value = r + '-01-01'; $('nvDo').value = r + '-12-31'; d.returnValue = ''; d.showModal(); $('nvNazev').focus(); },
    jinaUkazka() { const u = p.id === 'ukazka-byt' ? J.ukazkaDum() : J.ukazkaByt(); pridejProjekt(sklad.projekty[u.id] || u); },
    ukazka(el) { const u = el.dataset.u === 'byt' ? J.ukazkaByt() : J.ukazkaDum(); pridejProjekt(u); },
    otevriProjekt(el) { otevri(el.dataset.id); },
    kopieProjektu() { const n = J.normalizuj(JSON.parse(otisk())); n.id = J.noveId('p'); n.nazev = (p.nazev + ' – kopie').slice(0, 80); n.ukazka = false; if (p.ukazka) n.pronajimatel.ucet = ''; pridejProjekt(n); D.info('Pracujete v kopii.'); },
    async dalsi() { if (!await D.potvrd('Založit období ' + (() => { const n = J.dalsiObdobi(p); return L.obdobi(n); })() + '?\nKonečné stavy měřidel se stanou počátečními, náklady a platby budou prázdné. Současné vyúčtování zůstane uložené.')) return; pridejProjekt(J.dalsiObdobi(p)); D.info('Nové období je založené.'); },
    async smazProjekt() {
      if (!await D.potvrd(`Smazat projekt „${p.nazev}“? Nejde to vzít zpět.`)) return;
      delete sklad.projekty[p.id]; const z = Object.keys(sklad.projekty);
      if (z.length) otevri(z[0]); else pridejProjekt(J.ukazkaDum());
    },
    ulozSoubor() { stahni(new Blob([JSON.stringify(Object.assign({ typ: 'vyuctovani-najmu' }, p), null, 1)], { type: 'application/json' }), soubor(p.nazev) + '.json'); },
    async vadne() {
      const x = sklad.vadne, jen = x.length === 1 && typeof x[0].data === 'string';
      stahni(new Blob([jen ? x[0].data : JSON.stringify(x, null, 1)], { type: 'application/json' }), 'vyuctovani_necitelna_data.json');
      if (await D.potvrd('Nečitelná data jsou v souboru. Odebrat je z prohlížeče?')) { sklad.vadne = []; uloz(true); }
    },
    otevriSoubor() { $('soubor').click(); },
    odecty(el) { odecty(+el.dataset.i); },
    odPouzij() { pouzijOdecty(); }, odZavri() { $('dlgOdecty').close(); }
  };
  const soubor = s => window.QRPlatba.bezDiakritiky(s).replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'vyuctovani';
  function stahni(blob, nazev) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nazev; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

  /* ---------- tisk ---------- */
  let vlastniTisk = false;
  const TISK = {};                                 // záložka → () => [html, na šířku, název]
  const stylStrany = document.createElement('style'); document.head.appendChild(stylStrany);
  function tiskni(html, nazev, sirka) {
    const puv = document.title; vlastniTisk = true;
    $('tisk').innerHTML = html; stylStrany.textContent = sirka ? '@media print{@page{size:A4 landscape}}' : '';
    document.title = soubor(nazev);
    const uklid = () => { document.title = puv; vlastniTisk = false; removeEventListener('afterprint', uklid); };
    addEventListener('afterprint', uklid); setTimeout(() => window.print(), 30);
  }
  addEventListener('beforeprint', () => {          // Ctrl+P z prohlížeče: vytisknout to, co je vidět
    if (vlastniTisk) return;
    if (TISK[zalozka]) { const [h, s] = TISK[zalozka](); if (h) { $('tisk').innerHTML = h; stylStrany.textContent = s ? '@media print{@page{size:A4 landscape}}' : ''; return; } }
    const n = kauceNajem(), x = vybranyUcet(); stylStrany.textContent = '';
    $('tisk').innerHTML = zalozka === 'kauce' && n ? L.jistota(p, n, J.kauce(n, dnesIso()), dnesIso(), qrSvg) : x ? L.vyuctovani(p, v, x, qrSvg) : L.prehled(p, v);
  });

  /* ---------- Domácí odečty (jen čtení) ---------- */
  let od = null;
  function skript(src) { return new Promise((ok, zle) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => zle(new Error('nenačteno')); document.head.appendChild(s); }); }
  async function odecty(i) {
    try { if (!window.ODECTY_JADRO) await skript('odecty/jadro.js'); } catch (x) { return D.chyba('Modul Domácích odečtů se nepodařilo načíst.'); }
    const O = window.ODECTY_JADRO; let data = null;
    try { data = O.normalizuj(JSON.parse(localStorage.getItem(O.KLIC))); } catch (x) { /* nic uloženého */ }
    const s = p.sluzby[i], typ = { voda: ['voda'], tepla: ['tuv'], teplo: ['teplo'], osvetleni: ['el', 'el2'] }[s.druh] || [];
    const m = data ? data.meridla.slice().sort((a, b) => (typ.includes(b.typ) ? 1 : 0) - (typ.includes(a.typ) ? 1 : 0)) : [];
    const radky = p.byty.flatMap((b, bi) => { const us = v.poBytech[bi], mm = s.mereni[b.id]; return mm && mm.stav !== 'meri' ? [] : us.length > 1 && mm && !mm.odectenoPriZmene ? [{ byt: b, klic: '', od: us[0].od, do: us[us.length - 1].do, text: 'celý byt' }] : us.map(u => ({ byt: b, klic: u.klic, od: u.od, do: u.do, text: jmenoUseku(u) + ', ' + L.usekText(u) })); });
    od = { i, O, data, m, radky };
    $('odTelo').innerHTML = m.length ? `<p class="popis">Vyberte ke každému řádku měřidlo. Stav k začátku a konci se dopočítá rovnoměrně mezi nejbližšími odečty. V Domácích odečtech se nic nemění.</p><div class="posun"><table class="t"><thead><tr><th>Byt</th><th>Měřidlo</th><th class="c">Spotřeba</th></tr></thead><tbody>${radky.map((r, k) => `<tr><td>${e(r.byt.nazev)}<br><span class="drob">${e(r.text)}</span></td><td><select data-zmena="odMeridlo" id="odM${k}" aria-label="Měřidlo"><option value="">nepřebírat</option>${m.map(x => { const ob = data.objekty.find(q => q.id === x.objektId); return `<option value="${e(x.id)}">${e((ob ? ob.nazev + ' – ' : '') + x.nazev + ' (' + O.jednotka(x) + ')')}</option>`; }).join('')}</select></td><td class="c" id="odV${k}">–</td></tr>`).join('')}</tbody></table></div><div class="radek-tl" style="justify-content:flex-end">${tl('odZavri', 'Zrušit')}${tl('odPouzij', 'Převzít', '', 'hlavni-tl')}</div>`
      : `<p class="popis">V Domácích odečtech na tomto zařízení zatím není žádné měřidlo. Zapište si odečty tam, nebo sem zadejte stavy ručně.</p><div class="radek-tl" style="justify-content:flex-end">${tl('odZavri', 'Zavřít', '', 'hlavni-tl')}</div>`;
    $('dlgOdecty').showModal();
  }
  function hodnotaOdectu(k) {
    const r = od.radky[k], m = od.m.find(x => x.id === $('odM' + k).value); if (!m) return null;
    const s = od.O.soucetMeridla(od.data, m, r.od, r.do); return { m, mnoz: Math.round(s.m * 1000) / 1000, dny: s.dny, cely: r.do - r.od };
  }
  function nahledOdectu() {
    od.radky.forEach((r, k) => { const h = hodnotaOdectu(k); $('odV' + k).innerHTML = !h ? '–' : h.dny < h.cely ? `<span class="ned">odečty pokrývají jen ${h.dny} z ${h.cely} dnů</span>` : `${cz(h.mnoz, 3)} ${e(od.O.jednotka(h.m))}`; });
  }
  function pouzijOdecty() {
    let n = 0;
    zmen(() => {
      const s = p.sluzby[od.i];
      od.radky.forEach((r, k) => {
        const h = hodnotaOdectu(k); if (!h || h.dny < h.cely) return;
        const M = s.mereni[r.byt.id] = J.normMereni(s.mereni[r.byt.id]), x = J.normHodnota({ mnoz: h.mnoz, zdroj: 'Domácí odečty: ' + h.m.nazev });
        if (r.klic) M.useky[r.klic] = x; else M.celkem = x;
        n++;
      });
      return n > 0;
    });
    $('dlgOdecty').close();
    if (n) D.info('Převzato: ' + n + (n === 1 ? ' hodnota.' : n < 5 ? ' hodnoty.' : ' hodnot.')); else D.chyba('Nic se nepřevzalo. Vyberte měřidlo, jehož odečty pokrývají celé období.');
  }

  /* ---------- nabídky, klávesy, události ---------- */
  function kresliNabidku() {
    const P = Object.values(sklad.projekty).sort((a, b) => (b.upraveno || 0) - (a.upraveno || 0));
    $('nabProjekt').innerHTML = tl('novy', '➕ Nové vyúčtování…') + tl('dalsi', '⏭ Založit další období') + tl('kopieProjektu', '📑 Kopie tohoto projektu') + '<hr><div class="titulek">Otevřít</div>' +
      P.map(x => `<button type="button" class="tl" data-pr="otevriProjekt" data-id="${e(x.id)}" aria-current="${x === p}">${x.ukazka ? '🎓' : '🏘️'} ${e(x.nazev)}</button>`).join('') +
      '<hr>' + tl('ulozSoubor', '💾 Uložit do souboru (JSON) <kbd>Ctrl+S</kbd>') + tl('otevriSoubor', '📂 Otevřít ze souboru… <kbd>Ctrl+O</kbd>') + '<hr>' + tl('ukazka', '🎓 Obnovit ukázku domu', 'data-u="dum"') + tl('ukazka', '🎓 Obnovit ukázku bytu', 'data-u="byt"') + tl('smazProjekt', '🗑 Smazat tento projekt', '', 'smaz') + (sklad.vadne.length ? tl('vadne', '⚠️ Uložit nečitelná data do souboru…') : '');
  }
  let otevrena = null;
  function zavriNabidku() { if (otevrena) { $(otevrena.dataset.nabidka).hidden = true; otevrena.setAttribute('aria-expanded', 'false'); otevrena = null; } }
  document.addEventListener('click', ev => {
    const nab = ev.target.closest('[data-nabidka]');
    if (nab) {
      const byla = otevrena === nab; zavriNabidku(); if (byla) return;
      if (nab.dataset.nabidka === 'nabProjekt') kresliNabidku();
      const m = $(nab.dataset.nabidka), r = nab.getBoundingClientRect(); m.hidden = false; otevrena = nab; nab.setAttribute('aria-expanded', 'true');
      m.style.top = r.bottom + 4 + 'px'; m.style.left = Math.max(6, Math.min(r.left, innerWidth - m.offsetWidth - 6)) + 'px'; m.querySelector('.tl').focus({ preventScroll: true });
      return;
    }
    const b = ev.target.closest('[data-pr]');
    if (!ev.target.closest('.nabidka') || b) zavriNabidku();
    if (b && !b.disabled) PR[b.dataset.pr](b);
  });
  addEventListener('resize', zavriNabidku);
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && otevrena) { const o = otevrena; zavriNabidku(); o.focus(); return; }
    if (otevrena && (ev.key === 'ArrowDown' || ev.key === 'ArrowUp')) { const t = [...$(otevrena.dataset.nabidka).querySelectorAll('.tl')], i = t.indexOf(document.activeElement); t[(i + (ev.key === 'ArrowDown' ? 1 : t.length - 1)) % t.length].focus(); ev.preventDefault(); return; }
    if (ev.target.getAttribute && ev.target.getAttribute('role') === 'tab' && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) { const Z = videt(), i = Z.findIndex(z => z[0] === zalozka), n = Z[(i + (ev.key === 'ArrowRight' ? 1 : Z.length - 1)) % Z.length][0]; PR.zalozka({ dataset: { z: n } }); $('zal-' + n).focus(); ev.preventDefault(); return; }
    if (!(ev.ctrlKey || ev.metaKey) || ev.altKey || document.querySelector('dialog[open]')) return;
    const k = ev.key.toLowerCase(), pise = /^(INPUT|TEXTAREA)$/.test(ev.target.nodeName) && !['checkbox', 'date'].includes(ev.target.type);
    if (k === 's') { ev.preventDefault(); PR.ulozSoubor(); } else if (k === 'o') { ev.preventDefault(); PR.otevriSoubor(); } else if (k === 'p' && TISK[zalozka] && TISK[zalozka]()[0]) { ev.preventDefault(); const [h, s, naz] = TISK[zalozka](); tiskni(h, naz, s); } else if (k === 'p' && zalozka !== 'kauce') { ev.preventDefault(); PR.tisk1(); } else if (k === 'p') { ev.preventDefault(); PR.tiskKauce(); }
    else if (k === 'z' && !pise) { ev.preventDefault(); posunHist(ev.shiftKey ? 1 : -1); } else if (k === 'y' && !pise) { ev.preventDefault(); posunHist(1); }
  });
  async function nactiSoubor(f) {
    try { if (f.size > 5e6) throw new Error('Soubor je příliš velký.'); const n = J.normalizuj(JSON.parse(await f.text())); const uz = sklad.projekty[n.id];
      if (uz) { n.id = J.noveId('p'); n.nazev = (n.nazev.slice(0, 66) + ' (ze souboru)').slice(0, 80); }
      pridejProjekt(n); D.info(uz ? `Projekt „${uz.nazev}“ tu už uložený je a zůstal beze změny. Soubor je otevřený vedle něj jako „${n.nazev}“; který nepotřebujete, ten smažte.` : 'Projekt je otevřený.'); }
    catch (x) { D.chyba(x instanceof SyntaxError ? 'Soubor není platný JSON.' : x.message); }
  }
  $('soubor').addEventListener('change', ev => { const f = ev.target.files[0]; ev.target.value = ''; if (f) nactiSoubor(f); });
  document.addEventListener('dragover', ev => { if ([...ev.dataTransfer.types].includes('Files')) ev.preventDefault(); });
  document.addEventListener('drop', ev => { const f = ev.dataTransfer.files[0]; if (f) { ev.preventDefault(); nactiSoubor(f); } });
  $('nvTyp').addEventListener('change', () => { $('nvByty').disabled = $('nvTyp').value === 'byt'; });
  $('dlgNovy').addEventListener('close', () => {
    if ($('dlgNovy').returnValue !== 'ano') return;
    const jeden = $('nvTyp').value === 'byt', pocet = jeden ? 1 : Math.min(60, Math.max(1, Math.round(J.cislo($('nvByty').value) || 1))), o = { od: $('nvOd').value, do: $('nvDo').value };
    const n = J.novyProjekt({ nazev: $('nvNazev').value.trim() || (jeden ? 'Pronajatý byt' : 'Dům') + ' ' + (o.od || '2026').slice(0, 4) });
    if (J.jeDatum(o.od) && J.jeDatum(o.do) && J.den(o.do) >= J.den(o.od) && J.den(o.do) - J.den(o.od) <= 1500) n.obdobi = o;
    if (!p.ukazka) n.pronajimatel = Object.assign({}, p.pronajimatel);
    for (let i = 1; i <= pocet; i++) { const b = J.novyByt({ nazev: jeden ? 'Byt' : 'Byt ' + i }); n.byty.push(b); n.najmy.push(J.novyNajem({ bytId: b.id, od: n.obdobi.od })); }
    for (const d of jeden ? ['teplo', 'tepla', 'voda', 'osvetleni', 'uklid', 'odpad'] : ['voda', 'osvetleni', 'uklid', 'odpad']) n.sluzby.push(J.novaSluzba(d, jeden ? { klic: 'primo' } : {}));
    n.pruvodce = true; zalozka = 'dum'; pridejProjekt(n); scrollTo(0, 0);
  });

  /* ui_agenda.js si přes tohle rozhraní zaregistruje další záložky; kreslí se až po načtení obou souborů */
  window.VYUCTOVANI_UI = {
    get projekt() { return p; }, get vysledek() { return v; }, qrSvg, sklad: () => sklad,
    KRESLI, PR, ZMENY, TISK, popisek, inTxt, inCis, inDat, inZas, inSel, tl, srovnej, cisTxt, jmenoUseku, zmen, uloz, kresli, prepocti, otevri, pridejProjekt, tiskni, stahni, soubor, dnesIso, najemci,
    get zalozka() { return zalozka; }, jdi(z) { PR.zalozka({ dataset: { z } }); }
  };
  document.addEventListener('DOMContentLoaded', () => {
    try { const z = sessionStorage.getItem(J.KLIC + '_zalozka'); if (KRESLI[z]) zalozka = z; } catch (x) { /* nevadí */ }
    sklad = nactiSklad(); otevri(sklad.aktivni, true);
    if (sklad.nove) { uloz(); D.chyba('Část uložených dat nejde přečíst. Nic se nesmazalo: v nabídce Projekt je můžete uložit do souboru.'); }
  });
})();
