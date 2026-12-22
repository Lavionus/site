/* Modelář 3D – panel Varianty (Dílna → 🗂 Varianty a export sady…).
   Tabulka: řádek = varianta, sloupec = proměnná projektu; prázdné pole = hodnota z projektu.
   Použít = přepnout model na hodnoty varianty, Exportovat = všechny varianty do jednoho ZIPu. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  M.vytvorVarianty = function () {
    const okno = document.createElement('dialog');
    okno.id = 'oknoVarianty';
    okno.className = 'okno vedle okno-varianty';
    okno.setAttribute('aria-labelledby', 'varNadpis');
    okno.innerHTML = `<h2 id="varNadpis">🗂 Varianty</h2>
      <div id="varBezPromennych"><p class="poznamka">Varianty mění proměnné projektu. Nejdřív nějakou přidej (třeba D = 20) a napiš ji do rozměru tělesa.</p>
        <button type="button" class="tl" id="varPromenne">ƒx Otevřít proměnné…</button></div>
      <div id="varObsah">
        <div class="var-obal"><table class="prom-tabulka var-tabulka"><thead id="varHlava"></thead><tbody id="varRadky"></tbody></table></div>
        <div class="radek"><button type="button" class="tl" id="varPridat" title="Nová varianta se současnými hodnotami proměnných">✚ Přidat variantu</button></div>
        <fieldset><legend>Vytvořit sadu</legend>
          <div class="radek"><label for="varSadaProm">Proměnná</label><select id="varSadaProm" data-i18n="ne"></select></div>
          <div class="radek"><label for="varSadaHodnoty">Hodnoty</label><input id="varSadaHodnoty" class="text-param" placeholder="20; 25; 32" spellcheck="false" autocomplete="off"></div>
          <button type="button" class="tl" id="varSada">Přidat varianty</button>
        </fieldset>
        <fieldset><legend>Export všech variant</legend>
          <div class="radek"><label for="varFormat">Formát</label><select id="varFormat"><option value="stl">STL</option><option value="3mf">3MF</option><option value="obj">OBJ</option><option value="glb">GLB</option></select></div>
          <label class="zaskrt"><input type="checkbox" id="varSloucit" checked> Sloučit tělesa, která se dotýkají</label>
          <button type="button" class="tl hlavni-tl" id="varExport">⬇ Exportovat sadu (ZIP)</button>
        </fieldset>
        <p id="varInfo" class="poznamka" aria-live="polite"></p>
        <p class="poznamka">Prázdné pole = hodnota z projektu. V poli smí být i výraz s jinou proměnnou.</p>
      </div>
      <div class="tlacitka"><button type="button" class="tl" id="varZavrit">Zavřít</button></div>`;
    document.body.appendChild(okno);
    const radky = $('varRadky');
    let bezi = false;

    let plan = null;
    // přestavba až po dokončení události (change při ztrátě fokusu), fokus zůstane ve stejném poli
    function postav() {
      if (plan) return;
      plan = setTimeout(() => {
        plan = null;
        const a = document.activeElement, tr = a && radky.contains(a) ? a.closest('tr[data-i]') : null, kde = tr ? [tr.dataset.i, a.dataset.pole] : null;
        postavHned();
        const el = kde && radky.querySelector(`tr[data-i="${kde[0]}"] [data-pole="${kde[1]}"]`);
        if (el) el.focus();
      }, 0);
    }
    function postavHned() {
      const dok = M.app.dok, prom = dok.promenne || [], vari = M.varianty(dok), akt = vari.length ? M.aktivniVarianta(dok) : -1;
      $('varBezPromennych').hidden = !!prom.length; $('varObsah').hidden = !prom.length;
      $('varHlava').innerHTML = `<tr><th>Název</th>${prom.map(p => `<th data-i18n="ne" title="${esc(p.popis || '')}">${esc(p.jmeno)}</th>`).join('')}<th><span class="sr">Akce</span></th></tr>`;
      radky.innerHTML = vari.map((v, i) => {
        const h = M.vyhodnotPromenne(prom.map(p => Object.assign({}, p, { vyraz: v.hodnoty[p.jmeno.toLowerCase()] || p.vyraz })));
        return `<tr data-i="${i}"${i === akt ? ' class="aktivni"' : ''}><td><input class="var-nazev" data-pole="" value="${esc(v.nazev)}" aria-label="Název varianty ${i + 1}" autocomplete="off"></td>`
          + prom.map(p => { const j = p.jmeno.toLowerCase(); return `<td><input data-pole="${esc(j)}" value="${esc(v.hodnoty[j] || '')}" placeholder="${esc(p.vyraz)}" title="${h.chyby[p.jmeno] ? '⚠ ' + esc(h.chyby[p.jmeno]) : '= ' + M.mm(h.hodnoty.get(j), 3)}" aria-label="${esc(v.nazev)}: ${esc(p.jmeno)}" spellcheck="false" autocomplete="off" inputmode="decimal"></td>`; }).join('')
          + `<td class="var-akce"><button type="button" class="tl var-pouzit" title="Přepnout model na tuhle variantu"${i === akt ? ' disabled' : ''}>${i === akt ? '✓' : 'Použít'}</button> <button type="button" class="tl ik var-smaz" title="Smazat variantu" aria-label="Smazat variantu ${esc(v.nazev)}">🗑</button></td></tr>`;
      }).join('') || `<tr><td colspan="${prom.length + 2}" class="poznamka">Zatím žádné varianty.</td></tr>`;
      const vyb = $('varSadaProm'), ted = vyb.value;
      vyb.innerHTML = prom.map(p => `<option value="${esc(p.jmeno)}">${esc(p.jmeno)}</option>`).join('');
      if (prom.some(p => p.jmeno === ted)) vyb.value = ted;
      $('varExport').disabled = bezi || !vari.length;
    }
    const zapis = (vari, popis) => { M.zmenDokument(M.sVariantami(M.app.dok, vari), popis); postav(); };

    radky.addEventListener('change', e => {
      const tr = e.target.closest('tr[data-i]');
      if (!tr) return;
      const vari = M.varianty(M.app.dok).slice(), i = +tr.dataset.i, v = vari[i], j = e.target.dataset.pole, text = e.target.value.trim();
      if (!v) return;
      if (!j) { vari[i] = Object.assign({}, v, { nazev: text || v.nazev }); zapis(vari, 'Přejmenovat variantu'); return; }
      const hodnoty = Object.assign({}, v.hodnoty);
      if (text) hodnoty[j] = text; else delete hodnoty[j];
      const prom = (M.app.dok.promenne || []).map(p => Object.assign({}, p, { vyraz: hodnoty[p.jmeno.toLowerCase()] || p.vyraz })), ch = Object.values(M.vyhodnotPromenne(prom).chyby)[0];
      if (ch) { M.oznamPole(e.target, `„${text}“: ${ch}.`); e.target.value = v.hodnoty[j] || ''; return; }
      vari[i] = Object.assign({}, v, { hodnoty });
      zapis(vari, 'Upravit variantu');
    });
    radky.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.target.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    radky.addEventListener('click', e => {
      const tr = e.target.closest('tr[data-i]');
      if (!tr || e.target.tagName === 'INPUT') return;
      const vari = M.varianty(M.app.dok), i = +tr.dataset.i, v = vari[i];
      if (e.target.closest('.var-smaz')) { zapis(vari.filter((x, k) => k !== i), 'Smazat variantu'); return; }
      if (e.target.closest('.var-pouzit')) {
        const r = M.dokVarianty(M.app.dok, v);
        M.zmenDokument(r.dok, 'Varianta ' + v.nazev);
        if (r.chyby.length) Dialog.chyba('Některá pole nejdou spočítat: ' + r.chyby.join(', '));
        postav();
      }
    });
    $('varPridat').onclick = () => {
      const dok = M.app.dok, vari = M.varianty(dok), hodnoty = {};
      // hodnoty zadané číslem; odvozené proměnné (D/2) se počítají dál samy
      for (const p of dok.promenne || []) if (!M.promenneVeVyrazu(p.vyraz).length) hodnoty[p.jmeno.toLowerCase()] = p.vyraz;
      zapis(vari.concat({ nazev: 'Varianta ' + (vari.length + 1), hodnoty }), 'Přidat variantu');
    };
    const pridejSadu = () => {
      const dok = M.app.dok, jm = $('varSadaProm').value, pole = $('varSadaHodnoty');
      const casti = pole.value.split(/[;\n]|\s+(?=[-\d])/).map(x => x.trim()).filter(Boolean), h = M.hodnotyPromennych(dok), spatne = casti.find(x => !isFinite(M.prectiCislo(x, h)));
      if (!casti.length || spatne) { M.oznamPole(pole, spatne ? `„${spatne}“ není číslo ani výraz.` : 'Napiš hodnoty oddělené středníkem, třeba 20; 25; 32.'); return; }
      zapis(M.varianty(dok).concat(casti.map(x => ({ nazev: `${jm} ${x}`, hodnoty: { [jm.toLowerCase()]: x } }))), 'Přidat varianty');
      pole.value = '';
    };
    $('varSada').onclick = pridejSadu;
    $('varSadaHodnoty').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); pridejSadu(); } });
    $('varPromenne').onclick = () => M.otevriPromenne();

    $('varExport').onclick = async () => {
      if (bezi) return;
      if (M.app.dok.uvnitr && M.zavriSkupinu) M.zavriSkupinu(true);      // rozpracovaná skupina se exportuje celá
      const dok = M.potvrzenyDok(), vari = M.varianty(dok), info = $('varInfo'), format = $('varFormat').value;
      bezi = true; $('varExport').disabled = true;
      try {
        if (M.pripravPopisky) await M.pripravPopisky(dok);
        const r = await M.exportujVarianty(dok, vari, null, M.sitSkupiny, { format, sloucit: $('varSloucit').checked, nazev: M.app.projekt.nazev, castiPodleBarev: M.castiPodleBarev },
          async (i, n, nazev) => { info.textContent = `Počítám variantu ${i + 1} z ${n}: ${nazev}`; await M.dejVykreslit(); });
        if (r.soubory.length) M.stahniSoubor(await M.zip.zapis(r.soubory), M.jmenoSouboru(M.app.projekt.nazev + ' – varianty', '.zip'), 'application/zip');
        info.textContent = [`Exportované varianty: ${r.soubory.length}`, ...r.chyby.map(c => `⚠ ${c.nazev}: ${c.chyba}`)].join(' · ');
      } catch (e) { info.textContent = '⚠ ' + (e && e.message || e); }
      finally { bezi = false; $('varExport').disabled = !M.varianty(M.app.dok).length; }
    };
    const zavri = () => { if (okno.open) okno.close(); };
    $('varZavrit').onclick = zavri;
    okno.addEventListener('cancel', e => { e.preventDefault(); zavri(); });
    M.otevriVarianty = function () { $('varInfo').textContent = ''; postavHned(); M.otevriPanel(okno); };
    M.na('dokument', e => { if (okno.open && !(e && e.docasne) && !radky.contains(document.activeElement)) postav(); });
  };
})(MDL);
