/* Komiksy z Kronik – police a čtečka komiksů.
   Data: window.KOMIKSY (data.js, generuje tools/komiksy_export.py).
   Jádro (bez DOM, test _test/kroniky_komiksy_test.js): window.KOMIKSY_JADRO.
   Stav v localStorage 'webapp_kroniky_komiksy': {pozice: {id: {s, p}}, rezim: 'stranka'|'panely', varovano: {id: true}}. */
(function (koren) {
  'use strict';

  // ---------- jádro ----------
  const pocetPanelu = st => st.radky.reduce((n, r) => n + r.length, 0);

  // panel č. p (pořadí čtení) na straně → {radek, i, panel}
  function panelNaStrane(st, p) {
    let n = 0;
    for (let r = 0; r < st.radky.length; r++) {
      for (let i = 0; i < st.radky[r].length; i++) {
        if (n === p) return { radek: r, i, panel: st.radky[r][i] };
        n++;
      }
    }
    return null;
  }

  // posun o krok: v režimu stránek po stranách, v režimu panelů po panelech (přes hranice stran)
  function posun(k, poz, rezim, smer) {
    const S = k.stranky.length;
    let s = Math.min(Math.max(poz.s | 0, 0), S - 1);
    let p = Math.max(poz.p | 0, 0);
    if (rezim === 'panely') {
      p += smer;
      if (p >= pocetPanelu(k.stranky[s])) {
        if (s + 1 >= S) return null;
        s++; p = 0;
      } else if (p < 0) {
        if (s === 0) return null;
        s--; p = pocetPanelu(k.stranky[s]) - 1;
      }
      return { s, p };
    }
    s += smer;
    if (s < 0 || s >= S) return null;
    return { s, p: 0 };
  }

  // pozice ze stavu: oříznutá do rozsahu komiksu
  function platnaPozice(k, poz) {
    const S = k.stranky.length;
    const s = Math.min(Math.max((poz && poz.s) | 0, 0), S - 1);
    const p = Math.min(Math.max((poz && poz.p) | 0, 0), pocetPanelu(k.stranky[s]) - 1);
    return { s, p };
  }

  /* Má čtenář podle čtečky Kronik (webapp_kroniky) přečteno místo „K1:11“?
     Přečtené = kapitola označená ✓, nebo čtenář stojí v pozdější kapitole či knize. */
  function prectenoDo(brana, stavKronik) {
    const m = /^K(\d+):(\d+)/.exec(brana || '');
    if (!m) return true;
    const cil = [+m[1], +m[2]];
    const s = stavKronik || {};
    const tuple = (idKnihy, soubor) => {
      const k = /^kniha(\d+)$/.exec(idKnihy || ''), c = /^(\d+)/.exec(String(soubor || ''));
      return k && c ? [+k[1], +c[1]] : null;
    };
    const vetsi = (a, b) => a[0] !== b[0] ? a[0] > b[0] : a[1] > b[1];
    const rovno = (a, b) => a[0] === b[0] && a[1] === b[1];
    for (const [idKnihy, p] of Object.entries(s.pozice || {})) {
      const t = tuple(idKnihy, p && p.soubor);
      if (t && vetsi(t, cil)) return true;
    }
    for (const [idKnihy, soubory] of Object.entries(s.precteno || {})) {
      for (const [soubor, ano] of Object.entries(soubory || {})) {
        const t = tuple(idKnihy, soubor);
        if (ano && t && (vetsi(t, cil) || rovno(t, cil))) return true;
      }
    }
    return false;
  }

  const J = { pocetPanelu, panelNaStrane, posun, platnaPozice, prectenoDo };
  koren.KOMIKSY_JADRO = J;
  if (typeof document === 'undefined') return;

  // ---------- stránka ----------
  const KLIC = 'webapp_kroniky_komiksy';
  const KOMIKSY = koren.KOMIKSY || [];
  const $ = id => document.getElementById(id);
  const el = (tag, tridy, text) => {
    const e = document.createElement(tag);
    if (tridy) e.className = tridy;
    if (text != null) e.textContent = text;
    return e;
  };
  const cesta = src => 'kroniky_komiksy/' + src;

  let stav = { pozice: {}, rezim: 'stranka', varovano: {} };
  try { stav = Object.assign(stav, JSON.parse(localStorage.getItem(KLIC) || '{}')); } catch (e) { /* poškozený stav */ }
  const uloz = () => { try { localStorage.setItem(KLIC, JSON.stringify(stav)); } catch (e) { /* plné úložiště */ } };

  let komiks = null, poz = { s: 0, p: 0 };

  function brana(k) {
    if (!k.brana_kap) return true;
    try {
      const atlas = JSON.parse(localStorage.getItem('webapp_kroniky_atlas') || '{}');
      if (atlas.rezim === 'vse') return true;
    } catch (e) { /* nic */ }
    let kroniky = {};
    try { kroniky = JSON.parse(localStorage.getItem('webapp_kroniky') || '{}'); } catch (e) { /* nic */ }
    return prectenoDo(k.brana_kap, kroniky);
  }

  // ----- police -----
  function vykresliPolici() {
    const m = $('mrizka');
    m.textContent = '';
    if (!KOMIKSY.length) { m.append(el('p', 'uvod', 'Zatím tu žádný komiks není.')); return; }
    for (const k of KOMIKSY) {
      const karta = el('article', 'kniha');
      const obal = el('button', 'obal');
      obal.type = 'button';
      obal.title = 'Číst „' + k.nazev + '“';
      const img = el('img'); img.src = cesta(k.obalka); img.alt = ''; img.loading = 'lazy';
      obal.append(img, el('span', 'nadpis', k.nazev));
      obal.addEventListener('click', () => otevri(k.id));
      const telo = el('div', 'telo');
      const ok = brana(k);
      const st = el('span', 'stitek' + (ok ? '' : ' pozor'), k.brana + (ok ? '' : ' · knihu ještě nemáte dočtenou'));
      telo.append(st);
      if (k.doba) telo.append(el('p', 'doba', k.doba));
      if (k.popis) telo.append(el('p', '', k.popis));
      const akce = el('div', 'akce');
      const p = stav.pozice[k.id];
      const rozecteno = p && (p.s > 0 || p.p > 0);
      const tl = el('button', 'tl hlavni', rozecteno ? '▶ Pokračovat' : '📖 Číst');
      tl.type = 'button';
      tl.addEventListener('click', () => otevri(k.id));
      akce.append(tl);
      if (rozecteno) {
        const znovu = el('button', 'tl', '⟲ Od začátku');
        znovu.type = 'button';
        znovu.addEventListener('click', () => otevri(k.id, { s: 0, p: 0 }));
        akce.append(znovu, el('span', 'postup', `strana ${p.s + 1} z ${k.stranky.length}`));
      } else {
        akce.append(el('span', 'postup', `${k.stranky.length} stran`));
      }
      telo.append(akce);
      karta.append(obal, telo);
      m.append(karta);
    }
  }

  function ukazPolici() {
    komiks = null;
    document.body.classList.add('na-polici');
    $('police').hidden = false;
    $('ctecka').hidden = true;
    odstranSipky();
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    vykresliPolici();
    $('plocha').scrollTop = 0;
  }

  // ----- čtení -----
  async function otevri(id, pozice) {
    const k = KOMIKSY.find(x => x.id === id);
    if (!k) { ukazPolici(); return; }
    if (!brana(k) && !stav.varovano[id]) {
      const ano = await Dialog.potvrd(`„${k.nazev}“ je určený ke čtení ${k.brana.replace(/^Číst /, '')}. Podle čtečky tam ještě nejste a komiks může prozradit, co vás v knize čeká. Číst přesto?`,
        { ok: 'Číst', zrus: 'Zpět' });
      if (!ano) return;
      stav.varovano[id] = true;
      uloz();
    }
    komiks = k;
    poz = platnaPozice(k, pozice || stav.pozice[id]);
    document.body.classList.remove('na-polici');
    $('police').hidden = true;
    $('ctecka').hidden = false;
    vykresli();
  }

  function zapamatuj() {
    stav.pozice[komiks.id] = { s: poz.s, p: poz.p };
    uloz();
    const h = `#${komiks.id}/${poz.s}`;
    if (location.hash !== h) history.replaceState(null, '', h);
  }

  function prvekPanelu(panel, s) {
    const f = el('figure', 'panel');
    f.dataset.id = panel.id;
    f.style.flexGrow = Math.round(1000 * panel.w / panel.h); // podíl šířky v řádku; součet ≥ 1, jinak flex nerozdělí celé místo
    f.style.aspectRatio = `${panel.w} / ${panel.h}`;
    const img = el('img');
    img.src = cesta(panel.src);
    img.width = panel.w; img.height = panel.h;
    img.alt = panel.popis || panel.texty.map(t => t.t).join(' ') || '';
    img.draggable = false;
    f.append(img);
    for (const t of panel.texty || []) {
      const d = el('div', 't ' + t.typ + (t.lat ? ' lat' : ''), t.t);
      d.style.left = t.x + '%';
      d.style.top = t.y + '%';
      if (t.typ !== 'zvuk') d.style.maxWidth = (t.w || Math.min(46, 96 - t.x)) + '%';
      if (t.lat) d.lang = 'la';
      f.append(d);
    }
    if (s === 0 && panel === komiks.stranky[0].radky[0][0]) {
      const tit = el('div', 'titulni');
      tit.append(el('h2', '', komiks.nazev), el('div', 'podtitul', komiks.brana + (komiks.doba ? ' · ' + komiks.doba : '')));
      f.append(tit);
    }
    return f;
  }

  function vykresli() {
    const k = komiks, st = k.stranky[poz.s];
    const plocha = $('stranka'), ctecka = $('ctecka');
    const panely = stav.rezim === 'panely';
    ctecka.classList.toggle('po-panelech', panely);
    plocha.classList.remove('na-vysku');
    plocha.textContent = '';
    ctecka.querySelector('.konec')?.remove();
    $('tlStranka').setAttribute('aria-pressed', String(!panely));
    $('tlPanely').setAttribute('aria-pressed', String(panely));
    $('popisStrany').textContent = poz.s === 0 ? `Obálka / ${k.stranky.length - 1}` : `${poz.s} / ${k.stranky.length - 1}`;
    $('tlPred').disabled = !posun(k, poz, stav.rezim, -1);
    $('tlDal').disabled = !posun(k, poz, stav.rezim, 1);
    if (panely) {
      const { panel } = panelNaStrane(st, poz.p);
      const f = prvekPanelu(panel, poz.s);
      plocha.append(f);
      rozmerPanelu();
      pridejSipky();
    } else {
      odstranSipky();
      const jediny = st.radky.length === 1 && st.radky[0].length === 1 ? st.radky[0][0] : null;
      plocha.classList.toggle('na-vysku', !!jediny && jediny.h > jediny.w);
      for (const radek of st.radky) {
        const r = el('div', 'radek');
        // písmo podle šířky stránky, ne panelu: --k = kolikrát je stránka širší než panel (poloviční panel → 2)
        const soucet = radek.reduce((a, p) => a + p.w / p.h, 0);
        for (const panel of radek) {
          const f = prvekPanelu(panel, poz.s);
          f.style.setProperty('--k', (soucet / (panel.w / panel.h)).toFixed(3));
          r.append(f);
        }
        plocha.append(r);
      }
      if (poz.s === k.stranky.length - 1) ctecka.append(konec());
      $('plocha').scrollTop = 0;
    }
    zapamatuj();
    prednacti();
  }

  function konec() {
    const d = el('div', 'konec');
    d.append(el('div', 'slovo', 'KONEC'));
    const znovu = el('button', 'tl', '⟲ Znovu od začátku');
    znovu.addEventListener('click', () => { poz = { s: 0, p: 0 }; vykresli(); });
    const police = el('button', 'tl', '📚 Zpět na poličku');
    police.addEventListener('click', ukazPolici);
    const kniha = el('button', 'tl', '🐉 Číst Kroniky');
    kniha.addEventListener('click', () => otevriStranku('kroniky.html'));
    d.append(el('br'), znovu, police, kniha);
    return d;
  }

  // v rozcestníku otevřít jinou stránku jako záložku, samostatně normálně
  function otevriStranku(soubor) {
    if (window.parent !== window) window.parent.postMessage({ otevri: 'obsah/' + soubor }, '*');
    else location.href = soubor;
  }

  function rozmerPanelu() {
    if (!komiks || stav.rezim !== 'panely') return;
    const f = $('stranka').querySelector('.panel');
    if (!f) return;
    const c = $('ctecka');
    const hrube = !matchMedia('(pointer:coarse)').matches;
    const sirka = c.clientWidth - 16 - (hrube ? 110 : 0), vyska = $('plocha').clientHeight - 16;
    const { panel } = panelNaStrane(komiks.stranky[poz.s], poz.p);
    const w = Math.max(120, Math.min(sirka, vyska * panel.w / panel.h));
    f.style.width = Math.floor(w) + 'px';
  }

  function pridejSipky() {
    if (document.querySelector('.sipka')) return;
    for (const [trida, smer, znak, popis] of [['vlevo', -1, '‹', 'Předchozí'], ['vpravo', 1, '›', 'Další']]) {
      const b = el('button', 'sipka ' + trida, znak);
      b.type = 'button';
      b.setAttribute('aria-label', popis);
      b.addEventListener('click', () => krok(smer));
      $('ctecka').append(b);
    }
  }
  const odstranSipky = () => document.querySelectorAll('.sipka').forEach(b => b.remove());

  function prednacti() {
    const dalsi = komiks.stranky[poz.s + 1];
    if (!dalsi) return;
    for (const r of dalsi.radky) for (const p of r) { const i = new Image(); i.src = cesta(p.src); }
  }

  function krok(smer) {
    if (!komiks) return;
    const n = posun(komiks, poz, stav.rezim, smer);
    if (n) { poz = n; vykresli(); }
  }

  function prepniRezim(rezim, panelId) {
    if (!komiks) return;
    stav.rezim = rezim;
    if (panelId) {
      let n = 0;
      for (const r of komiks.stranky[poz.s].radky) for (const p of r) { if (p.id === panelId) poz.p = n; n++; }
    }
    vykresli();
    if (rezim === 'stranka' && panelId) {
      const f = $('stranka').querySelector(`.panel[data-id="${panelId}"]`);
      if (f) { f.scrollIntoView({ block: 'center' }); f.classList.add('cil'); }
    }
  }

  // ----- nabídky -----
  let otevrena = null;
  function zavriNabidku() {
    if (otevrena) { otevrena.hidden = true; otevrena = null; }
  }
  function otevriNabidku(tl) {
    const n = $(tl.dataset.nabidka);
    if (otevrena === n) { zavriNabidku(); return; }
    zavriNabidku();
    if (n.id === 'nabStrany') naplnStrany();
    n.hidden = false;
    const r = tl.getBoundingClientRect();
    n.style.top = (r.bottom + 4) + 'px';
    n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px';
    otevrena = n;
  }
  function naplnStrany() {
    const s = $('seznamStran');
    s.textContent = '';
    komiks.stranky.forEach((st, i) => {
      const b = el('button');
      b.type = 'button';
      if (i === poz.s) b.setAttribute('aria-current', 'true');
      const img = el('img'); img.src = cesta(st.radky[0][0].src); img.alt = ''; img.loading = 'lazy';
      b.append(img, el('span', '', i === 0 ? 'Obálka' : 'Strana ' + i));
      b.addEventListener('click', () => { zavriNabidku(); poz = { s: i, p: 0 }; vykresli(); });
      s.append(b);
    });
  }

  // ----- události -----
  function nastav() {
    $('tlPolice').addEventListener('click', ukazPolici);
    $('tlPred').addEventListener('click', () => krok(-1));
    $('tlDal').addEventListener('click', () => krok(1));
    $('tlStranka').addEventListener('click', () => prepniRezim('stranka'));
    $('tlPanely').addEventListener('click', () => prepniRezim('panely'));
    $('tlCela').addEventListener('click', celaObrazovka);
    document.querySelectorAll('[data-nabidka]').forEach(tl => tl.addEventListener('click', e => { e.stopPropagation(); otevriNabidku(tl); }));
    document.addEventListener('click', e => { if (otevrena && !otevrena.contains(e.target)) zavriNabidku(); });
    document.querySelectorAll('a[data-odkaz]').forEach(a => a.addEventListener('click', e => {
      if (window.parent !== window) { e.preventDefault(); otevriStranku(a.getAttribute('href')); }
    }));

    // klepnutí na panel: na stránce zvětší, v režimu panelů listuje (levá třetina zpět)
    $('stranka').addEventListener('click', e => {
      if (tazeno) return;
      const f = e.target.closest('.panel');
      if (!f || !komiks) return;
      if (stav.rezim === 'stranka') { prepniRezim('panely', f.dataset.id); return; }
      const r = f.getBoundingClientRect();
      krok(e.clientX - r.left < r.width / 3 ? -1 : 1);
    });

    // tažení do strany = listování
    let start = null, tazeno = false;
    const plocha = $('ctecka');
    plocha.addEventListener('pointerdown', e => { start = { x: e.clientX, y: e.clientY }; tazeno = false; });
    plocha.addEventListener('pointerup', e => {
      if (!start) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      start = null;
      if (Math.abs(dx) > 60 && Math.abs(dx) > 1.5 * Math.abs(dy)) {
        tazeno = true;
        setTimeout(() => { tazeno = false; }, 50);
        krok(dx < 0 ? 1 : -1);
      }
    });

    document.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest('input,textarea,select,dialog')) return;
      if (e.key === 'Escape') {
        if (otevrena) zavriNabidku();
        else if (komiks && stav.rezim === 'panely') prepniRezim('stranka', panelNaStrane(komiks.stranky[poz.s], poz.p).panel.id);
        else if (komiks) ukazPolici();
        return;
      }
      if (!komiks) return;
      const dal = ['ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && stav.rezim === 'panely');
      const zpet = ['ArrowLeft', 'PageUp'].includes(e.key);
      if (dal || zpet) { e.preventDefault(); krok(dal ? 1 : -1); }
      else if (e.key === 'Home') { poz = { s: 0, p: 0 }; vykresli(); }
      else if (e.key === 'End') { poz = platnaPozice(komiks, { s: komiks.stranky.length - 1, p: 0 }); vykresli(); }
      else if (e.code === 'KeyP') prepniRezim(stav.rezim === 'panely' ? 'stranka' : 'panely');
      else if (e.code === 'KeyF') celaObrazovka();
    });

    addEventListener('resize', rozmerPanelu);
    addEventListener('hashchange', zHashe);
  }

  function celaObrazovka() {
    const d = document;
    if (d.fullscreenElement) d.exitFullscreen?.();
    else d.documentElement.requestFullscreen?.().catch(() => {});
  }

  // #posledni_rada/3 → komiks a strana (jako v liště: 0 = obálka)
  function zHashe() {
    const m = /^#([\w-]+)(?:\/(\d+))?$/.exec(decodeURIComponent(location.hash));
    if (!m) { if (komiks) ukazPolici(); return; }
    if (komiks && komiks.id === m[1] && m[2] != null && +m[2] === poz.s) return;
    otevri(m[1], m[2] != null ? { s: +m[2], p: 0 } : undefined);
  }

  function start() {
    nastav();
    if (location.hash) zHashe(); else ukazPolici();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
