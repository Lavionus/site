/* Modelář 3D – držák na cokoliv (Úpravy → 🧰): vybraný nebo kliknutý předmět → lůžko s vůlí, stěny, záda s dírami do zdi.
   Lůžko počítá worker (jadro/drzak.js), ostatní rozměry se mění hned. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const $ = id => document.getElementById(id);
  const MAX_TROJ = 60000;
  M.vytvorDrzak = function (S) {
    const okno = document.createElement('dialog');
    okno.id = 'oknoDrzak'; okno.className = 'okno vedle na-plose'; okno.setAttribute('aria-labelledby', 'drzNadpis');
    okno.innerHTML = `<h2><span id="drzNadpis">🧰 Držák na předmět</span> <button type="button" class="tl tl-navod" data-navod="drzak" title="Názorný návod">❔ Návod</button></h2>
      <div class="radek"><label for="drzKam">Kam</label><select id="drzKam"><option value="zed">Na zeď (šrouby)</option><option value="paska">Na zeď (oboustranná páska)</option><option value="stul">Na stůl</option></select></div>
      <div class="radek"><label for="drzSmer">Předmět se vyndává</label><select id="drzSmer"><option value="nahoru">Nahoru</option><option value="dopredu">Dopředu</option></select></div>
      <div class="radek"><label for="drzTvar">Tvar</label><select id="drzTvar"><option value="obrys">Podle předmětu</option><option value="kvadr">Hranatý</option></select></div>
      <div class="radek"><label for="drzH">Zapuštění předmětu</label><input id="drzH" placeholder="auto" title="Jak hluboko předmět v držáku sedí; prázdné = navrhnout" inputmode="decimal"> mm</div>
      <div class="radek"><label for="drzVule">Vůle kolem předmětu</label><input id="drzVule" inputmode="decimal"> mm</div>
      <div class="radek"><label for="drzStena">Stěna</label><input id="drzStena" value="2,4" inputmode="decimal"> mm</div>
      <div class="radek" id="drzRDno"><label for="drzDno">Dno</label><input id="drzDno" value="3" inputmode="decimal"> mm</div>
      <div class="radek" id="drzRZada"><label for="drzZada">Záda</label><input id="drzZada" value="5" inputmode="decimal"> mm</div>
      <div class="radek" id="drzRSroub"><label for="drzSroub">Šrouby do zdi</label><select id="drzSroub" data-i18n="ne">${M.volbyHtml(['M3', 'M4', 'M5', 'M6'].map(x => [x, '⌀ ' + x.slice(1)]), 'M4')}</select><select id="drzPocet" aria-label="Počet šroubů"><option value="2">2 ks</option><option value="1">1 ks</option><option value="4">4 ks</option></select></div>
      <label class="zaskrt"><input type="checkbox" id="drzVyrez"> Výřez pro prsty</label>
      <div class="radek"><label for="drzOtvor">Otvor ve dně (kabel, odtok)</label><input id="drzOtvor" value="0" inputmode="decimal"> mm</div>
      <div class="np-pata"><p class="poznamka" id="drzInfo" aria-live="polite"></p>
      <div class="tlacitka"><button type="button" class="tl" id="drzZrusit">Zavřít</button><button type="button" class="tl hlavni-tl" id="drzOk">Vytvořit držák</button></div></div>`;
    document.body.appendChild(okno);
    let aktivni = false, id = null, luzko = null, klicLuzka = '', poradi = 0, vysledek = null, casovac = null;
    const info = t => { $('drzInfo').textContent = t; }, predmet = () => id && M.najdiUzel(M.app.dok, id);
    const TEXT = 'Klikni na předmět, na který má být držák';

    function vyber(zasah) {
      const u = zasah && M.najdiUzel(M.app.dok, zasah.id);
      if (!u) { Dialog.info('Klikni na předmět, na který má být držák.'); return; }
      if (u.role === 'dira') { Dialog.info('Tohle je díra – klikni na těleso.'); return; }
      nastav(u.id);
    }
    function nastav(novy) { id = novy; luzko = null; klicLuzka = ''; M.nastavVyber([id]); zmena(); }
    /** Pole panelu → volby držáku (nesmysl = výjimka). */
    function volby() {
      const c = M.cisloPole, kam = $('drzKam').value;
      return { kam: kam === 'stul' ? 'stul' : 'zed', smer: $('drzSmer').value, tvar: $('drzTvar').value, zapusteni: $('drzH').value.trim() ? c('drzH', 'Zapuštění', 1, 2000) : 0, vule: c('drzVule', 'Vůle', 0, 10), stena: c('drzStena', 'Stěna', 0.8, 50),
        dno: c('drzDno', 'Dno', 0.6, 100), zada: c('drzZada', 'Záda', 1, 100), sroub: $('drzSroub').value, sroubu: kam === 'paska' ? -1 : +$('drzPocet').value, vyrez: $('drzVyrez').checked, otvor: c('drzOtvor', 'Otvor', 0, 200) };
    }
    function zmena() {
      if (!aktivni) return;
      const kam = $('drzKam').value;
      if (kam === 'stul') $('drzSmer').value = 'nahoru';                    // na stole by předmět vyndávaný dopředu vypadl
      $('drzSmer').disabled = kam === 'stul';
      $('drzRDno').hidden = $('drzSmer').value === 'dopredu'; $('drzRZada').hidden = kam === 'stul'; $('drzRSroub').hidden = kam !== 'zed';
      const u = predmet();
      vysledek = null; $('drzOk').disabled = true;
      if (!u) { S.telesa.ukazDuchy('drzak', []); info(TEXT + '.'); return; }
      let v;
      try { v = volby(); } catch (e) { info('⚠ ' + e.message); S.telesa.ukazDuchy('drzak', []); return; }
      const klic = [M.klicVypoctu(u), M.maticeUzlu(u).elements.join(), v.smer, v.vule, v.zapusteni].join('|');
      if (klic !== klicLuzka) {
        luzko = null; klicLuzka = klic;
        S.telesa.ukazDuchy('drzak', []);
        info('Počítám lůžko podle předmětu…');
        clearTimeout(casovac);
        casovac = setTimeout(() => spocitej(u, v, klic), 250);
        return;
      }
      if (luzko) ukaz(v);
    }
    async function spocitej(u, v, klic) {
      const moje = ++poradi;
      M.cekej('drzak', 'Počítám lůžko podle předmětu…', null, 400);
      try {
        let zdroj = u, vule = v.vule;
        // jemný import nejdřív zjednodušit; odchylku přičíst k vůli
        const troj = S.telesa.svetovaSit(u.id).idx.length / 3;
        if (troj > MAX_TROJ) {
          const s = u.druh === 'sit' ? M.sitZdroje(u.zdroj) : await M.sitSkupiny(u), z = await M.zjednodusSitVeWorkeru({ poz: s.poz, idx: s.idx }, { cil: MAX_TROJ * 0.6, maxChyba: 0.1 });
          zdroj = M.normalizujUzel(Object.assign({}, u, { druh: 'sit', zdroj: M.pridejZdroj({ poz: z.poz, idx: z.idx }, 'Předmět', 'luzko'), zaklad: M.maZaklad(u) ? u.zaklad : u.rozmer, occt: null, deti: undefined }));
          vule += Math.min(0.1, z.chyba || 0);
        }
        const l = await M.spocitejLuzko(zdroj, { smer: v.smer, vule, zapusteni: v.zapusteni });
        if (moje !== poradi || !aktivni || klic !== klicLuzka) return;
        luzko = l;
        try { const w = volby(); if (w.zapusteni === v.zapusteni) ukaz(w); } catch (e) { info('⚠ ' + e.message); }
      } catch (e) {
        if (moje === poradi && aktivni) info('⚠ Lůžko nejde spočítat: ' + (e && e.message || e) + (/uzavřená|NoError|Manifold/.test(String(e && e.message)) ? ' – oprav nejdřív síť předmětu (inspektor → Opravit síť).' : ''));
      } finally { if (moje === poradi) M.hotovoCekani('drzak'); }
    }
    function ukaz(v) {
      const r = M.postavDrzak(luzko, v, M.app.dok), d = r.rozmer.map(x => M.mm(x, 0)).join(' × '), z = M.zapusteniDrzaku(luzko);
      if (v.zapusteni > z.max) r.varovani.unshift(`předmět je hluboký jen ${M.mm(z.max, 1)} mm`);
      vysledek = v;
      S.telesa.ukazDuchy('drzak', r.uzly.filter(u => u.nazev !== 'Lůžko'), 'nahled');
      $('drzH').placeholder = M.mm(z.navrh, 0);
      info([...r.varovani.map(x => '⚠ ' + x), `Držák ${d} mm, předmět sedí ${M.mm(r.zapusteni, 0)} mm hluboko`].join(' · '));
      $('drzOk').disabled = false;
    }
    function pridej() {
      const u = predmet();
      if (!vysledek || !luzko || !u) return;
      const r = M.pridejDrzak(M.app.dok, luzko, Object.assign({ nazev: 'Držák – ' + u.nazev }, vysledek), u);
      zavri();
      const uvnitr = !!r.dok.uvnitr;
      M.zmenDokument(M.mimoSkupinu(r.dok, [r.id]), 'Držák na předmět');
      if (!uvnitr) M.nastavVyber([r.id]);
      Dialog.info(uvnitr ? 'Držák leží vedle modelu jako samostatný díl. Vybrat půjde po zavření skupiny.' : 'Držák leží vedle předmětu, připravený k tisku. Rozměry změníš v Úpravy → Postup stavby.');
    }
    function zavri() {
      if (!aktivni) return;
      aktivni = false; id = null; luzko = null; vysledek = null; klicLuzka = ''; poradi++;
      clearTimeout(casovac); M.hotovoCekani('drzak');
      S.telesa.ukazDuchy('drzak', []);
      if (okno.open) okno.close();
      if (M.app.rezim === 'drzak') M.nastavRezim(null);
    }
    M.nastrojeNaPlose.drzak = { klik: vyber, text: 'Držák: klikni na předmět, na který má být (Esc = konec)', meni: false };
    M.otevriDrzak = function () {
      const byl = aktivni, vyb = M.vybraneUzly().filter(u => u.role !== 'dira');
      zavri();
      if (byl) return;
      M.otevriPanel(okno);
      aktivni = true;
      const v = M.mojeVule();
      $('drzVule').value = M.mm(Math.max(0.4, v != null ? 2 * v : 0), 2);
      M.nastavRezim('drzak');
      if (vyb.length === 1) nastav(vyb[0].id); else zmena();
    };
    okno.addEventListener('input', e => { if (e.target.matches('input')) zmena(); });
    okno.addEventListener('change', e => { if (e.target.matches('select, input[type=checkbox]')) zmena(); });
    okno.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox])')) { e.preventDefault(); pridej(); } });
    $('drzOk').onclick = pridej;
    $('drzZrusit').onclick = zavri;
    okno.addEventListener('cancel', e => { e.preventDefault(); zavri(); });
    okno.addEventListener('close', () => zavri());
    M.na('rezim', r => { if (aktivni && r !== 'drzak') zavri(); });
    M.na('dokument', e => { if (!aktivni || (e && e.docasne)) return; if (!predmet()) id = null; zmena(); });
    M.drzakStav = () => ({ aktivni, id, luzko: !!luzko, hotovo: !!vysledek, info: $('drzInfo').textContent });
  };
})(MDL);
