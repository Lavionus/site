/* Modelář 3D – seznam objektů v panelu (strom).
   Řádek: ▸ rozbalení skupiny, barva (nebo šrafa díry), název, oko (skrýt/ukázat), zámek.
   Klik vybere, Shift/Ctrl+klik přidá k výběru, dvojklik zaměří (u skupiny: otevře ji k úpravě dílů).
   Rozbalená skupina ukazuje své díly (i vnořené): klik na díl skupinu otevře a díl vybere.
   Skrytá tělesa jdou odkrýt jen odsud (ve scéně nejsou vidět ani vybrat). Od 8 objektů je nahoře filtr
   podle názvu. Při úpravě uvnitř skupiny jsou tělesa mimo ni zešedlá. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /** Text pro hledání: malá písmena bez diakritiky. */
  const holy = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const FILTR_OD = 8;

  M.vytvorSeznam = function (ul, pocitadlo) {
    const rozbalene = new Set();
    let filtr = '';
    // pole filtru nad seznamem (ukáže se až u delšího seznamu)
    const hledani = document.createElement('input');
    hledani.type = 'search'; hledani.id = 'seznamFiltr'; hledani.className = 'seznam-filtr'; hledani.hidden = true;
    hledani.placeholder = 'Hledat objekt…'; hledani.setAttribute('aria-label', 'Hledat v seznamu objektů');
    hledani.autocomplete = 'off'; hledani.spellcheck = false;
    ul.parentNode.insertBefore(hledani, ul);
    hledani.addEventListener('input', () => { filtr = holy(hledani.value.trim()); podpis = ''; vykresli(); });
    hledani.addEventListener('keydown', e => {
      if (e.key === 'Escape' && hledani.value) { hledani.value = ''; filtr = ''; podpis = ''; vykresli(); e.preventDefault(); e.stopPropagation(); }
    });

    let podpis = '';
    const sedi = u => !filtr || holy(u.nazev).includes(filtr);
    const sediHluboko = u => sedi(u) || (u.deti ? u.deti.some(sediHluboko) : false);
    const popisStromu = u => [u.id, u.nazev, u.barva, u.role, u.barevne, u.deti ? '[' + u.deti.map(popisStromu).join(',') + ']' : ''].join('\u0001');

    const znak = u => `<span class="znak${u.role === 'dira' ? ' dira' : ''}${u.druh === 'skupina' && u.barevne ? ' barevny' : ''}" style="${u.role === 'dira' || (u.druh === 'skupina' && u.barevne) ? '' : 'background:' + u.barva}"></span>`;
    const sipka = (u, otevrena) => u.druh === 'skupina'
      ? `<button type="button" class="ikona sbalit" aria-expanded="${otevrena}" title="${otevrena ? 'Sbalit díly skupiny' : 'Ukázat díly skupiny'}" aria-label="Díly skupiny ${esc(u.nazev)}">${otevrena ? '▾' : '▸'}</button>`
      : '<span class="sbalit-misto" aria-hidden="true"></span>';
    const pocetDeti = u => u.druh === 'skupina' ? ` <span class="pocet" data-i18n="ne">(${u.deti.length})</span>` : '';

    /** Řádky dílů rozbalené skupiny (rekurzivně); při filtru jen větve se shodou. */
    function radkyDeti(g, uroven, venku) {
      let out = '';
      for (const d of g.deti) {
        if (filtr && !sediHluboko(d)) continue;
        const otevrena = d.druh === 'skupina' && (rozbalene.has(d.id) || (!!filtr && d.deti.some(sediHluboko)));
        out += `<li class="dite${venku ? ' venku' : ''}" data-dite="${esc(d.id)}" style="--uroven:${uroven}">`
          + sipka(d, otevrena) + znak(d)
          + `<button type="button" class="jmeno"${venku ? ' disabled' : ''} title="${esc(d.nazev)} – díl skupiny: klik ji otevře k úpravě a díl vybere"><span>${esc(d.nazev)}</span>${pocetDeti(d)}</button></li>`;
        if (otevrena) out += radkyDeti(d, uroven + 1, venku);
      }
      return out;
    }

    function vykresli() {
      const dok = M.app.dok, vyber = new Set(M.app.vyber), venku = M.venkuSkupiny(dok);
      const cesta = M.cestaSkupin(dok);
      // při tažení se mění jen polohy – seznam (500 řádků) se přestaví, jen když se změní, co ukazuje
      const novy = M.app.vyber.join(',') + '|' + filtr + '|' + [...rozbalene].join(',') + '|' + cesta.map(c => c.id + c.nazev).join(',') + '|'
        + dok.uzly.map(u => [u.id, u.nazev, u.barva, u.role, u.skryto, u.zamceno, u.barevne, venku.has(u.id) ? 'v' : '', u.deti ? (rozbalene.has(u.id) || filtr ? popisStromu(u) : u.deti.length) : ''].join('\u0001')).join('\u0002');
      if (novy === podpis) return;
      podpis = novy;
      // fokus na tlačítku (oko, zámek, šipka) po přestavbě vrátit na stejné místo – klávesnicí jde pokračovat
      const a = document.activeElement, li0 = a && ul.contains(a) && a.closest('li[data-id], li[data-dite]');
      const fokus = li0 ? { id: li0.dataset.id || li0.dataset.dite, dite: !li0.dataset.id, trida: a.classList[1] || a.classList[0] } : null;
      pocitadlo.textContent = dok.uzly.length ? `(${dok.uzly.length})` : '';
      hledani.hidden = dok.uzly.length < FILTR_OD && !filtr;
      if (!dok.uzly.length) {
        ul.innerHTML = '<li class="prazdny">Zatím nic. Tvar vložíš z nabídky ✚ Tvary v liště.</li>';
        return;
      }
      let html = '';
      if (cesta.length) html += `<li class="hlava-skupiny"><span class="hs-text"><span aria-hidden="true">✏️ </span><span>Díly skupiny</span> <b>${esc(cesta[cesta.length - 1].nazev)}</b></span>`
        + '<button type="button" class="tl hs-hotovo" title="Zavřít skupinu (Esc bez výběru)">✓ Hotovo</button></li>';
      let zobrazeno = 0;
      for (const u of dok.uzly) {
        if (filtr && !sediHluboko(u)) continue;
        zobrazeno++;
        const mimo = venku.has(u.id);
        const otevrena = u.druh === 'skupina' && (rozbalene.has(u.id) || (!!filtr && u.deti.some(sediHluboko)));
        html += `<li class="${vyber.has(u.id) ? 'vybrany' : ''}${u.skryto ? ' skryty' : ''}${mimo ? ' venku' : ''}" data-id="${esc(u.id)}">`
          + sipka(u, otevrena) + znak(u)
          + `<button type="button" class="jmeno"${mimo ? ' disabled' : ''} title="${esc(u.nazev)} – ${mimo ? 'mimo upravovanou skupinu' : u.druh === 'skupina' ? 'klik vybere, dvojklik otevře díly' : 'klik vybere, dvojklik zaměří'}">${u.druh === 'skupina' ? '🧩 ' : ''}<span>${esc(u.nazev)}</span>${pocetDeti(u)}</button>`
          + `<button type="button" class="ikona oko" aria-pressed="${u.skryto}" title="${u.skryto ? 'Ukázat' : 'Skrýt'}" aria-label="Skrýt ${esc(u.nazev)}">${u.skryto ? '◌' : '👁'}</button>`
          + `<button type="button" class="ikona zamek" aria-pressed="${u.zamceno}" title="${u.zamceno ? 'Odemknout' : 'Zamknout'}" aria-label="Zamknout ${esc(u.nazev)}">${u.zamceno ? '🔒' : '🔓'}</button></li>`;
        if (otevrena) html += radkyDeti(u, 1, mimo);
      }
      if (filtr && !zobrazeno) html += '<li class="prazdny">Žádný objekt neodpovídá hledání.</li>';
      ul.innerHTML = html;
      if (fokus) {
        // díl ze stromu je po otevření skupiny řádkem nejvyšší úrovně (a naopak) – zkusit obojí
        const sel = k => ul.querySelector(`li[data-${k}="${CSS.escape(fokus.id)}"] .${CSS.escape(fokus.trida)}:not(:disabled)`);
        const b = sel(fokus.dite ? 'dite' : 'id') || sel(fokus.dite ? 'id' : 'dite');
        if (b) b.focus();
      }
    }

    // dvojklik na název: skupinu otevřít k úpravě dílů, jiné těleso zaměřit ve scéně
    ul.addEventListener('dblclick', e => {
      const li = e.target.closest && e.target.closest('li[data-id]');
      if (!li || !e.target.closest('.jmeno')) return;
      const u = M.najdiUzel(M.app.dok, li.dataset.id);
      if (!u || M.jeVenku(M.app.dok, u.id)) return;
      if (u.druh === 'skupina' && !u.zamceno && !u.skryto) M.otevriSkupinu(u.id);
      else if (M.scena && M.scena.zamerit) M.scena.zamerit([u.id]);
    });
    ul.addEventListener('click', e => {
      if (e.target.closest('.hs-hotovo')) { M.zavriSkupinu(); return; }
      const sb = e.target.closest('.sbalit');
      if (sb) {
        const li = sb.closest('li'), id = li.dataset.id || li.dataset.dite;
        if (rozbalene.has(id)) rozbalene.delete(id); else rozbalene.add(id);
        podpis = ''; vykresli();
        return;
      }
      const dite = e.target.closest('li[data-dite]');
      if (dite) {
        if (e.target.closest('.jmeno') && e.detail <= 1) M.otevriKDilu(dite.dataset.dite);
        return;
      }
      const li = e.target.closest('li[data-id]');
      if (!li) return;
      const id = li.dataset.id, u = M.najdiUzel(M.app.dok, id);
      if (!u) return;
      if (e.target.closest('.oko')) M.upravVybrane({ skryto: !u.skryto }, u.skryto ? 'Ukázat' : 'Skrýt', [id]);
      else if (e.target.closest('.zamek')) M.upravVybrane({ zamceno: !u.zamceno }, u.zamceno ? 'Odemknout' : 'Zamknout', [id]);
      else if (e.target.closest('.jmeno')) {
        if (u.skryto) return;
        if (e.shiftKey || e.ctrlKey || e.metaKey) M.prepniVyber(id); else M.nastavVyber([id]);
      }
    });
    // jiný projekt: hledání z předchozího by nový seznam schovalo
    M.na('dokument', e => { if (e && e.popis === 'Otevřít' && filtr) { filtr = ''; hledani.value = ''; podpis = ''; } vykresli(); });
    M.na('vyber', vykresli);
    vykresli();
    return { rozbal: id => { rozbalene.add(id); podpis = ''; vykresli(); }, filtruj: t => { hledani.value = t; filtr = holy(t.trim()); podpis = ''; vykresli(); } };
  };
})(MDL);
