/* Modelář 3D – panel Postup stavby (Úpravy → 🧱 …): kroky vybraného tělesa od základu po poslední úpravu
   (jadro/postup.js). Rozměr každého kroku jde přepsat na místě a všechno po něm se přepočítá; 👁 krok vypne nebo
   zapne, ⏪ vrátí stavbu do stavu po něm, ✎ otevře jeho editor, 🗑 krok odebere. Krok, který po změně nejde
   spočítat nebo ztratil hranu, je označený. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ZNAK = { zaklad: '⬛', pridat: '✚', dira: '▨', prunik: '∩', obal: '⬡', zaobleni: '◠', srazeni: '◺', skorepina: '▢', odsazeni: '⇲', ukos: '⏢', vypln: '⬡', tvar: '🦴' };
  const CO = { zaklad: 'základ', pridat: 'přidat', dira: 'odečíst', prunik: 'průnik', obal: 'obal' };

  M.vytvorPostup = function (S) {
    const okno = document.createElement('dialog');
    okno.id = 'oknoPostup'; okno.className = 'okno vedle okno-postup'; okno.setAttribute('aria-labelledby', 'postNadpis');
    okno.innerHTML = `<h2 id="postNadpis">🧱 Postup stavby <button type="button" class="tl tl-navod" data-navod="postup" title="Názorný návod">❔ Návod</button></h2>
      <p id="postTeleso" class="post-teleso" data-i18n="ne"></p>
      <ol id="postKroky" class="post-kroky"></ol>
      <p id="postInfo" class="poznamka" aria-live="polite"></p>
      <div class="radek" id="postCela"><button type="button" class="tl" id="postVse">⏩ Celá stavba</button></div>
      <p class="poznamka post-rada">Změň rozměr kteréhokoli kroku – všechno po něm se přepočítá a zaoblení, sražení i úkosy jdou se svými hranami.</p>
      <div class="tlacitka"><button type="button" class="tl" id="postZavrit">Zavřít</button></div>`;
    document.body.appendChild(okno);
    const seznam = $('postKroky');
    let kroky = [], uzel = null, stav = new Map(), overeni = 0, plan = null;

    function vyber() { const v = M.vybraneUzly(); return v.length === 1 ? v[0] : null; }
    function postavHned() {
      const u = vyber();
      const zmena = u !== uzel;
      if (zmena) stav = new Map();
      uzel = u;
      kroky = u ? M.postupUzlu(u) : [];
      $('postTeleso').textContent = u ? u.nazev : '';
      $('postInfo').textContent = !u ? (M.app.dok.uvnitr ? 'Vyber jeden díl, nebo skupinu zavři (Hotovo).' : 'Vyber jedno těleso – ukážou se kroky, ze kterých je postavené.')
        : u.zamceno ? '🔒 Těleso je zamčené – postup jde jen prohlížet.' : kroky.length === 1 ? 'Těleso má zatím jeden krok. Další přibudou seskupením s dírou, zaoblením a dalšími úpravami.' : '';
      $('postCela').hidden = !kroky.some(k => k.vypnuto) || !!(u && u.zamceno);
      const z = u && u.zamceno ? ' disabled' : '';
      seznam.innerHTML = kroky.map((k, i) => {
        const s = stav.get(k.klic) || {}, znak = ZNAK[k.operace || k.role], posledni = kroky.slice(i + 1).every(x => x.vypnuto || !x.lzeVypnout);
        const pole = k.hodnoty.map(h => h.vzorec ? `<label class="post-hodnota">${esc(h.popis)} <input value="${M.mm(h.hodnota, 3)}" disabled title="${esc('= ' + h.vzorec)}"></label>`
          : `<label class="post-hodnota">${esc(h.popis)} <input data-klic="${h.klic}" value="${M.mm(h.hodnota, 3)}" inputmode="decimal" autocomplete="off"${z}></label>`).join('');
        return `<li data-i="${i}" class="${k.vypnuto ? 'vypnuty' : ''}${s.chyba ? ' chyba' : ''}" style="--uroven:${k.uroven}">
          <div class="post-hlava"><span class="post-znak" aria-hidden="true">${znak}</span><span class="post-nazev"${k.typ === 'dil' ? ' data-i18n="ne"' : ''}>${esc(k.nazev)}</span>
            <span class="post-popis">${[k.typ === 'dil' ? CO[k.role] : '', k.popis, k.ruzne ? 'různé velikosti' : ''].filter(Boolean).map(t => `<span>${esc(t)}</span>`).join(' · ')}</span>
            <span class="post-akce">
              ${k.lzeVypnout ? `<button type="button" class="ikona" data-akce="vypnout" aria-pressed="${!k.vypnuto}" title="${k.vypnuto ? 'Zapnout krok' : 'Vypnout krok (zůstane v postupu)'}" aria-label="${k.vypnuto ? 'Zapnout krok' : 'Vypnout krok (zůstane v postupu)'}"${z}>${k.vypnuto ? '◌' : '👁'}</button>` : ''}
              ${posledni ? '' : `<button type="button" class="ikona" data-akce="sem" title="Ukázat stavbu po tomhle kroku (další se vypnou)" aria-label="Ukázat stavbu po tomhle kroku (další se vypnou)"${z}>⏪</button>`}
              ${k.vypnuto ? '' : `<button type="button" class="ikona" data-akce="upravit" title="Upravit ve scéně" aria-label="Upravit ve scéně"${z}>✎</button>`}
              ${k.lzeOdebrat ? `<button type="button" class="ikona" data-akce="odebrat" title="Odebrat krok" aria-label="Odebrat krok"${z}>🗑</button>` : ''}</span></div>
          ${pole ? `<div class="post-hodnoty">${pole}</div>` : ''}
          <p class="post-stav" role="status">${s.chyba ? '⚠ ' + esc(s.chyba) : s.ztraceno ? `<span>⚠ ${s.ztraceno === 1 ? 'Jedna hrana po změně zanikla' : 'Zaniklých hran: ' + s.ztraceno}</span>` : s.pocita ? '⏳' : ''}</p></li>`;
      }).join('');
      if (zmena && u) over();
    }
    // přestavba až po dokončení události (change při ztrátě fokusu), fokus zůstane ve stejném poli
    function postav() {
      if (plan || !okno.open) return;
      plan = setTimeout(() => {
        plan = null;
        if (!okno.open) return;
        const a = document.activeElement, li = a && seznam.contains(a) ? a.closest('li') : null;
        const kde = li && kroky[+li.dataset.i] ? [kroky[+li.dataset.i].klic, a.dataset.klic ? `[data-klic="${a.dataset.klic}"]` : `[data-akce="${a.dataset.akce}"]`] : null;
        const posun = seznam.scrollTop;
        postavHned();
        seznam.scrollTop = posun;
        if (kde) { const i = kroky.findIndex(k => k.klic === kde[0]), el = i >= 0 && seznam.querySelector(`li[data-i="${i}"] ${kde[1]}`); if (el) { el.focus(); if (el.select) el.select(); } }
      }, 0);
    }
    /** Spočítá úpravy jednu po druhé a označí první, která nejde (nebo ztratila hranu). */
    async function over() {
      const n = ++overeni, u = uzel, cil = kroky.filter(k => k.typ !== 'dil' && !k.vypnuto);
      const nove = new Map();
      for (const k of cil) {
        const g = M.najdiVPodstromu(u, k.id);
        try {
          if (k.typ === 'occt') { const z = await M.occtOver(g); if (z && z.ztraceno) nove.set(k.klic, { ztraceno: z.ztraceno }); }
          else await M.sitSkupiny(M.bezUpravy(g));
        } catch (e) { nove.set(k.klic, { chyba: String(e.message || e) }); }
        if (n !== overeni || uzel !== u) return;
        if (nove.has(k.klic) && nove.get(k.klic).chyba) break;            // další kroky na tomhle stojí
      }
      if (JSON.stringify([...nove]) !== JSON.stringify([...stav])) { stav = nove; postav(); }
    }

    /** Zapíše nový dokument; výběr zůstane. */
    function zapis(dok, popis) {
      if (dok === M.app.dok) return;
      const id = uzel.id;
      // vzorce polí (proměnné) znovu dosadit – zapnutý díl mohl mezitím zestárnout
      if (M.aplikujVzorce) dok = M.aplikujVzorce(dok).dok;
      M.zmenDokument(dok, popis);
      if (M.najdiUzel(M.app.dok, id)) M.nastavVyber([id]);
    }
    const krokZ = el => kroky[+el.closest('li').dataset.i];
    seznam.addEventListener('change', e => {
      const i = e.target, klic = i.dataset.klic;
      if (!klic || !uzel) return;
      const k = krokZ(i), h = k.hodnoty.find(x => x.klic === klic), v = M.prectiCislo(i.value);
      if (i.value.trim() === M.mm(h.hodnota, 3)) return;
      if (!isFinite(v)) { M.oznamPole(i, `„${i.value.trim()}“ není číslo.`); i.value = M.mm(h.hodnota, 3); return; }
      try { zapis(M.zmenKrok(M.app.dok, k, klic, v), `Postup: ${k.nazev}`); }
      catch (ch) { M.oznamPole(i, h.popis + ': ' + ch.message); i.value = M.mm(h.hodnota, 3); }
    });
    seznam.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset.klic) { e.preventDefault(); e.target.dispatchEvent(new Event('change', { bubbles: true })); } });
    seznam.addEventListener('click', e => {
      const b = e.target.closest('[data-akce]');
      if (!b || !uzel) return;
      const k = krokZ(b), dok = M.app.dok;
      if (b.dataset.akce === 'vypnout') zapis(M.prepniKrok(dok, k, k.vypnuto), k.vypnuto ? 'Zapnout krok' : 'Vypnout krok');
      else if (b.dataset.akce === 'sem') zapis(M.postupDo(dok, uzel.id, kroky.indexOf(k)), 'Vrátit stavbu na krok');
      else if (b.dataset.akce === 'odebrat') zapis(M.odeberKrok(dok, k), 'Odebrat krok');
      else upravit(k);
    });
    /** Editor kroku: skupiny kolem se otevřou, těleso se vybere. */
    function upravit(k) {
      const id = k.id;
      okno.close();
      if (M.cestaKUzlu(M.app.dok, id).length ? !M.otevriKDilu(id) : (M.nastavVyber([id]), false)) return;
      if (k.typ === 'occt') { if (k.operace === 'odsazeni') M.otevriOdsazeni(); else M.otevriUpravuHran(k.operace); }
      else if (k.typ === 'sit') { if (k.operace === 'ukos') M.otevriUkos(); else if (k.operace === 'tvar') M.otevriOdlehceni(); else M.otevriVypln(); }
      else if (k.druh === 'skica') M.otevriSkicar(id);
      if (M.app.dok.uvnitr) Dialog.info('Po úpravě klikni na Hotovo – zbytek stavby se přepočítá.');
    }
    $('postVse').onclick = () => { if (uzel) zapis(M.postupDo(M.app.dok, uzel.id, kroky.length - 1), 'Celá stavba'); };
    $('postZavrit').onclick = () => okno.close();
    okno.addEventListener('cancel', e => { e.preventDefault(); okno.close(); });
    M.na('vyber', postav);
    M.na('dokument', e => { if (!(e && e.docasne)) postav(); });

    M.otevriPostup = function () { M.otevriPanel(okno); postavHned(); };
    M.postupStav = () => ({ otevreno: okno.open, kroky: kroky.length, stav: [...stav] });
  };
})(MDL);
