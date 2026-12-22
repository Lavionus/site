/* ============================================================
   aplikace_usporadani.js – vlastní uspořádání domovské stránky

   Uživatel si sekce skryje, přesune (dialog „✏️ Upravit úvod“) nebo
   sbalí kliknutím na nadpis. Ukládá se do webapp_uvod_usporadani:
   { poradi: [id], skryte: [id], sbalene: [id] }. Sekce, kterou uložené
   pořadí nezná (nová verze webu), se zařadí za svého předchůdce
   z výchozího pořadí. Skryté počasí nic nestahuje (aplikace_pocasi.js).
   Změnu hlásí událostí „uvod-usporadani“ na document.
   ============================================================ */
window.USPORADANI = (function () {
  'use strict';
  const KLIC = 'webapp_uvod_usporadani';
  const SEKCE = [
    ['dnesSekce', '📅 Dnes'],
    ['oblibeneSekce', '⭐ Oblíbené'],
    ['noveSekce', '🆕 Nové od poslední návštěvy'],
    ['castoSekce', '🔥 Nejčastěji používané'],
    ['zapomenuteSekce', '💤 Dlouho neotevřené'],
    ['nedavneSekce', '🕘 Naposledy otevřené'],
    ['neobjeveneSekce', '🌱 Ještě neobjevené'],
    ['kategorieSekce', '🧭 Kategorie'],
    ['tipSekce', '💡 Tip na vyzkoušení'],
  ];
  const VYCHOZI = SEKCE.map(s => s[0]), NAZEV = new Map(SEKCE);
  const POCASI = 'pocasi';
  const $ = id => document.getElementById(id);

  function normalizuj(d) {
    const pole = (x, platne) => [...new Set(Array.isArray(x) ? x : [])].filter(id => platne.includes(id));
    d = d && typeof d === 'object' ? d : {};
    const poradi = pole(d.poradi, VYCHOZI);
    VYCHOZI.forEach((id, i) => {
      if (poradi.includes(id)) return;
      const pred = VYCHOZI.slice(0, i).reverse().find(x => poradi.includes(x));
      poradi.splice(pred ? poradi.indexOf(pred) + 1 : 0, 0, id);
    });
    return { poradi, skryte: pole(d.skryte, [...VYCHOZI, POCASI]), sbalene: pole(d.sbalene, VYCHOZI) };
  }
  function nacti() {
    try { return normalizuj(JSON.parse(localStorage.getItem(KLIC))); } catch (e) { return normalizuj(null); }
  }
  let stav = nacti();

  function pouzij() {
    const kotva = document.querySelector('p.upozorneni');
    // přesouvat jen při změně – přesun prvku by zrušil fokus
    const ted = [...document.querySelectorAll('body > section')].map(s => s.id).filter(id => NAZEV.has(id));
    if (ted.join() !== stav.poradi.join()) stav.poradi.forEach(id => kotva.before($(id)));
    stav.poradi.forEach(id => {
      const s = $(id), sbalena = stav.sbalene.includes(id);
      s.classList.toggle('mimo', stav.skryte.includes(id));
      s.classList.toggle('sbalena', sbalena);
      s.querySelector('.sbalit').setAttribute('aria-expanded', String(!sbalena));
    });
    document.dispatchEvent(new Event('uvod-usporadani'));
  }
  function uloz(novy) {
    stav = normalizuj(novy);
    try { localStorage.setItem(KLIC, JSON.stringify(stav)); } catch (e) { /* platí aspoň do zavření */ }
    pouzij();
  }
  const prepni = (pole, id) => (pole.includes(id) ? pole.filter(x => x !== id) : [...pole, id]);

  /* sbalení nadpisem */
  VYCHOZI.forEach(id => {
    const h2 = $(id).querySelector('h2');
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sbalit'; b.textContent = '▾';
    b.title = 'Sbalit / rozbalit';
    b.setAttribute('aria-label', 'Sbalit / rozbalit');
    h2.prepend(b);
    h2.addEventListener('click', e => { if (!e.target.closest('.akce')) uloz({ ...stav, sbalene: prepni(stav.sbalene, id) }); });
  });

  /* dialog */
  const dlg = $('uspDialog'), seznam = $('uspSeznam');
  function radek(id, nazev, i) {
    const r = document.createElement('div');
    r.className = 'usp-radek';
    const l = document.createElement('label'), ch = document.createElement('input'), t = document.createElement('span');
    ch.type = 'checkbox'; ch.checked = !stav.skryte.includes(id); ch.dataset.id = id;
    ch.addEventListener('change', () => uloz({ ...stav, skryte: prepni(stav.skryte, id) }));
    t.textContent = nazev;
    l.append(ch, t);
    r.append(l);
    if (i != null) [[-1, '↑', 'Posunout výš'], [1, '↓', 'Posunout níž']].forEach(([smer, znak, popis]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = znak; b.title = popis; b.setAttribute('aria-label', popis);
      b.dataset.posun = id + smer;
      b.disabled = i + smer < 0 || i + smer >= stav.poradi.length;
      b.addEventListener('click', () => {
        const p = [...stav.poradi];
        [p[i], p[i + smer]] = [p[i + smer], p[i]];
        uloz({ ...stav, poradi: p });
        vykresli();
        // fokus zůstává na stejné šipce téže sekce (na kraji přejde na druhou)
        const znovu = seznam.querySelector(`[data-posun="${id + smer}"]`);
        (znovu.disabled ? seznam.querySelector(`[data-posun="${id + -smer}"]`) : znovu).focus();
      });
      r.append(b);
    });
    return r;
  }
  function vykresli() {
    seznam.replaceChildren(radek(POCASI, '🌤️ Počasí a radar (jen na širokém displeji)'),
      ...stav.poradi.map((id, i) => radek(id, NAZEV.get(id), i)));
  }
  $('upravitUvod').addEventListener('click', () => { vykresli(); dlg.showModal(); });
  $('uspHotovo').addEventListener('click', () => dlg.close());
  $('uspVychozi').addEventListener('click', () => { uloz(null); vykresli(); });
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });   // klik vedle
  window.addEventListener('storage', e => { if (!e.key || e.key === KLIC) { stav = nacti(); pouzij(); if (dlg.open) vykresli(); } });

  pouzij();
  return {
    KLIC, POCASI, normalizuj, uloz,
    get stav() { return stav; },
    skryta: id => stav.skryte.includes(id),
  };
})();
