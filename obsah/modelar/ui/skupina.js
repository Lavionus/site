/* Modelář 3D – úprava dílů uvnitř skupiny, viditelnost a kontextová nabídka.
   Skupina se otevře dvojklikem (Enter, strom objektů, pravé tlačítko): její díly jsou pak běžná tělesa –
   jdou vybrat, posunout, změnit, smazat, přidat další. Tělesa mimo skupinu zešednou a nejdou vybrat.
   Hotovo, Esc bez výběru nebo dvojklik vedle skupinu zavře (jádro: jadro/transformace.js, stav: stav.js).
   Viditelnost: skrýt výběr (Ctrl+H), izolovat (I), ukázat vše (Ctrl+Shift+H).
   Kontextová nabídka: pravé tlačítko bez tažení, dlouhý stisk prstem, klávesa nabídky / Shift+F10. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  /** Příkazy skupiny a viditelnosti – volá se z M.vytvorPrikazy (před sestavením klávesové mapy). */
  M.prikazySkupiny = function (S) {
    const vybrano = () => M.app.vyber.length > 0;
    const jednaSkupina = () => { const v = M.vybraneUzly(); return v.length === 1 && v[0].druh === 'skupina' ? v[0] : null; };
    return [
      { id: 'otevritSkupinu', nazev: 'Upravit díly skupiny (otevřít skupinu – i dvojklikem)', klavesy: ['Enter'],
        povoleno: () => !!jednaSkupina(), akce: () => M.otevriSkupinu(jednaSkupina().id) },
      { id: 'zavritSkupinu', nazev: 'Zavřít upravovanou skupinu (Hotovo)', klavesy: [],
        povoleno: () => !!M.app.dok.uvnitr, akce: () => M.zavriSkupinu() },
      { id: 'skryt', nazev: 'Skrýt vybraná tělesa', klavesy: ['Ctrl+H'], povoleno: vybrano,
        akce: () => M.upravVybrane({ skryto: true }, 'Skrýt') },
      { id: 'izolovat', nazev: 'Izolovat výběr (skrýt ostatní; znovu = ukázat je)', klavesy: ['I'],
        povoleno: () => vybrano() || M.lzeZrusitIzolaci(), akce: () => M.izoluj() },
      { id: 'ukazatVse', nazev: 'Ukázat všechna skrytá tělesa', klavesy: ['Ctrl+Shift+H'],
        povoleno: () => M.app.dok.uzly.some(u => u.skryto), akce: () => M.ukazVse() },
      { id: 'zamek', nazev: 'Zamknout / odemknout vybraná tělesa', klavesy: [], povoleno: vybrano,
        akce: () => { const z = !M.vybraneUzly().every(u => u.zamceno); M.upravVybrane({ zamceno: z }, z ? 'Zamknout' : 'Odemknout'); } },
      { id: 'prejmenovat', nazev: 'Přejmenovat vybrané těleso', klavesy: ['F2'], povoleno: () => M.app.vyber.length === 1 && !M.vybraneUzly().some(u => u.zamceno),
        akce: () => { const i = document.getElementById('inspNazev'); if (i) { i.focus(); i.select(); } } },
      { id: 'kontext', nazev: 'Kontextová nabídka (pravé tlačítko myši)', klavesy: ['ContextMenu', 'Shift+F10'], povoleno: () => true,
        akce: () => M.otevriKontext && M.otevriKontext() },
    ];
  };

  // ------------------------------------------------------------ viditelnost
  /** Izolace: skryje všechna ostatní (dostupná) tělesa; opakování je zase ukáže. */
  M.lzeZrusitIzolaci = function () {
    const iz = M.app.izolace;
    return !!iz && iz.some(id => { const u = M.najdiUzel(M.app.dok, id); return u && u.skryto; });
  };
  /** Co je vidět kromě výběru (id) – to izolace skryje; prázdné = není co izolovat. */
  const kIzolaci = function () {
    const dok = M.app.dok, vyber = new Set(M.app.vyber);
    return vyber.size ? M.uzlyUvnitr(dok).filter(u => !vyber.has(u.id) && !u.skryto).map(u => u.id) : [];
  };
  M.izoluj = function () {
    const dok = M.app.dok, vyber = new Set(M.app.vyber);
    const ostatni = kIzolaci();
    if (vyber.size && ostatni.length) {
      M.zmenDokument(M.upravUzly(dok, ostatni, { skryto: true }), 'Izolovat výběr');
      M.app.izolace = ostatni;
      return true;
    }
    if (M.lzeZrusitIzolaci()) {
      const ids = M.app.izolace.filter(id => { const u = M.najdiUzel(dok, id); return u && u.skryto; });
      M.app.izolace = null;
      M.zmenDokument(M.upravUzly(dok, ids, { skryto: false }), 'Zrušit izolaci');
      return true;
    }
    return false;
  };
  M.ukazVse = function () {
    const ids = M.app.dok.uzly.filter(u => u.skryto).map(u => u.id);
    if (!ids.length) return false;
    M.app.izolace = null;
    return M.zmenDokument(M.upravUzly(M.app.dok, ids, { skryto: false }), 'Ukázat vše');
  };

  M.vytvorSkupinu = function (S, T) {
    const el = S.renderer.domElement, plocha = document.getElementById('plocha');
    const pixel = e => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

    // ------------------------------------------------------------ pruh „Upravuješ skupinu“
    const pruh = document.createElement('div');
    pruh.id = 'pruhSkupiny'; pruh.className = 'pruh-skupiny'; pruh.hidden = true;
    pruh.setAttribute('role', 'status');
    plocha.appendChild(pruh);
    let podpis = '';
    function vykresli() {
      const dok = M.app.dok, c = M.cestaSkupin(dok);
      document.body.classList.toggle('uvnitr-skupiny', c.length > 0);
      const n = c.length ? M.uzlyUvnitr(dok).length : 0;
      const novy = c.map(x => x.id + '\u0001' + x.nazev).join('\u0002') + '|' + n;
      if (novy === podpis) return;
      podpis = novy;
      if (!c.length) { pruh.hidden = true; pruh.innerHTML = ''; return; }
      // nadřazené skupiny jako odkazy: klik zavře vše pod ní
      const cesta = c.map((x, i) => i < c.length - 1
        ? `<button type="button" class="odkaz-tl ps-nadrazena" data-uroven="${i}" title="Zavřít vnořenou skupinu a vrátit se sem">${esc(x.nazev)}</button><span aria-hidden="true"> › </span>`
        : `<b>${esc(x.nazev)}</b>`).join('');
      pruh.innerHTML = `<span class="ps-ik" aria-hidden="true">✏️</span><span class="ps-text"><span>Upravuješ skupinu</span> ${cesta}</span>`
        + `<span class="ps-pocet"><span data-i18n="ne">${n}</span> <span>${n === 1 ? 'díl' : n >= 2 && n <= 4 ? 'díly' : 'dílů'}</span></span>`
        + '<button type="button" class="tl hlavni-tl" id="btnSkupinaHotovo" title="Zavřít skupinu – Esc bez výběru nebo dvojklik vedle">✓ Hotovo</button>';
      pruh.hidden = false;
    }
    pruh.addEventListener('click', e => {
      if (e.target.closest('#btnSkupinaHotovo')) { M.zavriSkupinu(); el.focus({ preventScroll: true }); return; }
      const b = e.target.closest('.ps-nadrazena');
      if (!b) return;
      const cil = +b.dataset.uroven + 1;                    // tolik skupin zůstane otevřených
      let pojistka = 64;
      while (M.cestaSkupin(M.app.dok).length > cil && pojistka-- > 0) if (!M.zavriSkupinu()) break;
      el.focus({ preventScroll: true });
    });
    M.na('dokument', vykresli);
    vykresli();

    // ------------------------------------------------------------ dvojklik: skupinu otevřít, vedle = zavřít
    el.addEventListener('dblclick', e => {
      if (M.app.rezim || M.app.uprava || M.ovladaniBlokovano || M.modalniOkno()) return;
      const [px, py] = pixel(e);
      const z = T.zasah(px, py, { jenUvnitr: true });
      const u = z && M.najdiUzel(M.app.dok, z.id);
      if (u && u.druh === 'skupina') { M.otevriSkupinu(u.id); return; }
      if (!u && M.app.dok.uvnitr) M.zavriSkupinu();
    });

    // funkce, které pracují s celým modelem (export, výkres, tisk, sestava), skupinu nejdřív zavřou
    for (const f of ['otevriExport', 'otevriVykres', 'otevriKontroluTisku', 'otevriSestavu', 'orientujProTisk', 'rozmistitNaDesce', 'ulozDoSouboru', 'otevriHistorii']) {
      const puv = M[f];
      if (typeof puv !== 'function') continue;
      // orientace a rozmístění by bez výběru pohnuly celým projektem – po zavření platí pro upravovanou skupinu
      const vybrat = f === 'orientujProTisk' || f === 'rozmistitNaDesce';
      M[f] = function () {
        const zavrena = !!M.app.dok.uvnitr;
        if (zavrena && !M.zavriSkupinu(true, vybrat)) { Dialog.info('Nejdřív dokonči rozdělanou úpravu (Hotovo / Esc).'); return undefined; }
        // orientace měří síť zavřené skupiny – počkat, až ji worker dopočítá (jinak by jen hlásila „ještě se počítá“)
        if (zavrena && f === 'orientujProTisk' && T.info().ceka) {
          const dok0 = M.app.dok, args = arguments;
          let n = 0;
          const cas = setInterval(() => {
            if (M.app.dok !== dok0) { clearInterval(cas); return; }
            if (!T.info().ceka || ++n > 150) { clearInterval(cas); puv.apply(this, args); }
          }, 100);
          return undefined;
        }
        return puv.apply(this, arguments);
      };
    }

    // ------------------------------------------------------------ kontextová nabídka
    const nab = document.createElement('div');
    nab.id = 'nabKontext'; nab.className = 'nabidka kontext'; nab.hidden = true;
    nab.setAttribute('role', 'menu'); nab.setAttribute('aria-label', 'Kontextová nabídka');
    document.body.appendChild(nab);
    const KL = k => k.replace('Escape', 'Esc').replace('Delete', 'Del').replace('ContextMenu', '≣');
    const KRATCE = {
      teleso_dira: () => 'Těleso ↔ Díra', skryt: () => 'Skrýt', prejmenovat: () => 'Přejmenovat', naDesku: () => 'Položit na desku',
      otevritSkupinu: () => 'Upravit díly skupiny', zavritSkupinu: () => 'Zavřít skupinu (Hotovo)', ukazatVse: () => 'Ukázat vše skryté',
      zamek: () => M.vybraneUzly().every(u => u.zamceno) ? 'Odemknout' : 'Zamknout',
      izolovat: () => kIzolaci().length ? 'Izolovat výběr' : 'Zrušit izolaci',
      prurez: () => 'Průřez (skica, SVG, DXF)…', opravitSit: () => 'Opravit síť', zjednodusit: () => 'Zjednodušit síť…',
    };
    /** Položky podle výběru; '-' = oddělovač. Příkaz, který teď nejde, se vynechá. */
    function polozky() {
      const v = M.vybraneUzly(), dok = M.app.dok;
      if (!v.length) return ['vlozit', 'tvary', '-', 'vybratVse', 'ukazatVse', 'izolovat', '-', 'zavritSkupinu', 'rovina', 'rovinaZrusit', 'mereni', '-', 'paleta'];
      const p = [];
      if (v.length === 1 && v[0].druh === 'skupina') p.push('otevritSkupinu', 'postup');
      if (v.length === 1 && v[0].druh === 'skica' && !v[0].zamceno) p.push('@skica');
      if (v.length === 1 && v[0].druh === 'sit' && !v[0].zamceno) p.push('opravitSit', 'zjednodusit');
      p.push('-', 'duplikovat', 'kopirovat', 'vlozit', '-', 'seskupit', 'rozdelit', 'teleso_dira', '-',
        'zarovnat', 'zrcadlit', 'naDesku', 'plochou', 'magnet', '-', 'zaoblitHrany', 'srazitHrany', 'prurez', '-',
        'zamerit', 'skryt', 'izolovat', 'zamek', 'prejmenovat', '-');
      if (dok.uvnitr) p.push('zavritSkupinu', '-');
      p.push('smazat');
      return p;
    }
    function naplnNabidku() {
      const podleId = Object.fromEntries(M.PRIKAZY.map(p => [p.id, p]));
      const out = [];
      let oddelit = false;
      for (const id of polozky()) {
        if (id === '-') { oddelit = out.length > 0; continue; }
        let html = '';
        if (id === '@skica') html = '<button type="button" class="tl" role="menuitem" data-kontext="skica"><span class="kx-ik" aria-hidden="true"></span><span class="kx-nazev">Upravit skicu</span></button>';
        else {
          const p = podleId[id];
          if (!p || !p.povoleno()) continue;
          // krátký název: vlastní, jinak bez vysvětlení v závorce a za pomlčkou
          const nazev = KRATCE[id] ? KRATCE[id]() : p.nazev.replace(/\s*\(.*$/, '').replace(/\s+[–-]\s.*$/, '');
          const ik = M.htmlIkony && M.ikonaPrikazu && M.ikonaPrikazu(id) ? M.htmlIkony(M.ikonaPrikazu(id)) : '<span class="kx-ik" aria-hidden="true"></span>';
          html = `<button type="button" class="tl" role="menuitem" data-prikaz="${id}" title="${esc(p.nazev)}">${ik}<span class="kx-nazev">${esc(nazev)}</span>`
            + (p.klavesy[0] && p.klavesy[0] !== 'ContextMenu' ? `<kbd data-i18n="ne">${esc(KL(p.klavesy[0]))}</kbd>` : '') + '</button>';
        }
        if (oddelit) out.push('<hr>');
        oddelit = false;
        out.push(html);
      }
      nab.innerHTML = out.join('');
      return out.length > 0;
    }
    /** Otevře nabídku na pozici okna (x, y); bez pozice u středu výběru / plochy (klávesnice). */
    M.otevriKontext = function (x, y) {
      if (M.app.uprava && M.zrusNahledy) M.zrusNahledy();
      if (M.app.uprava || M.app.rezim || M.ovladaniBlokovano || M.modalniOkno()) return false;
      document.querySelectorAll('.nabidka').forEach(n => { if (n !== nab && !n.hidden) M.zavriNabidku(n); });
      if (!naplnNabidku()) return false;
      const klavesnici = x == null;
      if (klavesnici) {
        const r = el.getBoundingClientRect();
        const b = M.app.vyber.length ? S.naObrazovku(new THREE.Vector3(...M.obalkaVice(M.vybraneUzly()).stred)) : null;
        x = r.left + (b ? b[0] : r.width / 2); y = r.top + (b ? b[1] : r.height / 2);
      }
      nab.hidden = false;
      nab.style.maxHeight = Math.max(160, innerHeight - 40) + 'px';
      const w = nab.offsetWidth, h = nab.offsetHeight;
      nab.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px';
      nab.style.top = Math.max(8, Math.min(y, innerHeight - h - 30)) + 'px';             // dole je pruh s podpisem
      // fokus do nabídky i po otevření myší: šipky jí procházejí a zkratky (Delete, H, šipky) nemění těleso pod ní
      const prvni = nab.querySelector('button');
      if (prvni) prvni.focus({ preventScroll: true });
      return true;
    };
    // fokus odešel jinam (Tab dál): nabídku zavřít; vlastní nabídka = žádná nativní přes ni
    nab.addEventListener('focusout', e => { const r = e.relatedTarget; if (!nab.hidden && r && !nab.contains(r)) M.zavriNabidku(nab); });
    document.addEventListener('contextmenu', e => { if (!nab.hidden) e.preventDefault(); });
    nab.addEventListener('click', e => {
      const b = e.target.closest('[data-kontext]');
      if (!b) return;
      M.zavriNabidku(nab);
      if (b.dataset.kontext === 'skica' && M.app.vyber.length === 1) M.otevriSkicar(M.app.vyber[0]);
    });
    nab.addEventListener('contextmenu', e => e.preventDefault());
    // zavřená nabídka: fokus zpět na scénu (Esc, výběr položky)
    new MutationObserver(() => { if (nab.hidden && nab.contains(document.activeElement)) el.focus({ preventScroll: true }); })
      .observe(nab, { attributes: true, attributeFilter: ['hidden'] });
    // pohyb pohledem, kolečko nebo klik jinam nabídku zavře
    const zavri = () => { if (!nab.hidden) M.zavriNabidku(nab); };
    el.addEventListener('pointerdown', zavri, true);
    el.addEventListener('wheel', zavri, { passive: true, capture: true });
    window.addEventListener('resize', zavri);
    window.addEventListener('blur', zavri);

    /** Pravý klik (bez tažení) nebo dlouhý stisk na pixelu plátna: těleso pod ním vybrat a ukázat nabídku. */
    function kontextNa(clientX, clientY) {
      if (M.app.rezim || M.app.uprava || M.ovladaniBlokovano || M.modalniOkno()) return;
      const r = el.getBoundingClientRect();
      const z = T.zasah(clientX - r.left, clientY - r.top, { jenUvnitr: true });
      if (z && !M.app.vyber.includes(z.id)) M.nastavVyber([z.id]);
      else if (!z) M.nastavVyber([]);
      M.otevriKontext(clientX, clientY);
    }
    M.na('pravyKlik', p => kontextNa(p.x, p.y));
    // dotyk: dlouhý stisk jedním prstem bez pohybu
    let stisk = null, poStisku = 0;
    // zvednutí prstu po dlouhém stisku může vyrobit klik – ten nabídku zavřít nesmí
    el.addEventListener('click', e => { if (Date.now() - poStisku < 800) { e.stopPropagation(); e.preventDefault(); } }, true);
    const zrusStisk = () => { if (stisk) { clearTimeout(stisk.cas); stisk = null; } };
    el.addEventListener('pointerdown', e => {
      zrusStisk();
      if (e.pointerType !== 'touch' || !e.isPrimary) return;
      const s = { id: e.pointerId, x: e.clientX, y: e.clientY };
      s.cas = setTimeout(() => {
        if (stisk !== s || M.gesto) return;
        stisk = null;
        // v režimu klikání (měření, rovina, magnet…) je i pomalé klepnutí pořád klepnutí – nabídka se neotvírá
        if (M.app.rezim || M.app.uprava || M.ovladaniBlokovano || M.modalniOkno()) return;
        M.vysli('gesto', true);                    // rozdělaný tah prstem (výběr, posun) zrušit
        M.vysli('gesto', false);
        poStisku = Date.now();
        kontextNa(s.x, s.y);
      }, 600);
      stisk = s;
    });
    el.addEventListener('pointermove', e => { if (stisk && e.pointerId === stisk.id && Math.hypot(e.clientX - stisk.x, e.clientY - stisk.y) > 8) zrusStisk(); });
    el.addEventListener('pointerup', zrusStisk);
    el.addEventListener('pointercancel', zrusStisk);
    M.na('gesto', z => { if (z) zrusStisk(); });

    return { vykresli };
  };
})(MDL);
