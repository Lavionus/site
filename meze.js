/* Hlídač mezí číselných polí. Prohlížeč atributy min/max při psaní nevynucuje, takže stránka dostane i nesmysl
   (kontrolní rozměr 0 → dělení nulou, tisková plocha 17 m…). Načíst v <head> PŘED skripty stránky – nic se nevolá.
   · při psaní: hodnota mimo meze se stránce nepošle (počítá dál s poslední platnou) a pole se orámuje,
   · při opuštění pole: hodnota se srovná na nejbližší mez, stránka ji dostane jako běžný zápis a ukáže se povolený rozsah.
   Prázdné pole a pole bez min/max zůstávají na stránce. Výjimka: data-meze="ne" na poli nebo jeho předkovi. */
(function () {
  'use strict';
  const mez = s => (s === '' || s == null || isNaN(+s) ? null : +s);
  const hlidat = e => { const el = e.target; return el && el.tagName === 'INPUT' && el.type === 'number' && el.value !== '' && !el.closest('[data-meze="ne"]') ? el : null; };
  function srovnej(el) {
    const v = +el.value, a = mez(el.getAttribute('min')), b = mez(el.getAttribute('max'));
    return a != null && v < a ? a : b != null && v > b ? b : v;
  }
  const preloz = s => (window.I18N && I18N.preloz ? I18N.preloz(s) : s);
  const cislo = x => String(x).replace('.', document.documentElement.lang === 'en' ? '.' : ',').replace('-', '−');
  let bublina, casovac;
  function ukaz(el) {
    const a = mez(el.getAttribute('min')), b = mez(el.getAttribute('max'));
    if (!bublina) {
      bublina = document.createElement('div');
      bublina.setAttribute('role', 'status'); bublina.dataset.i18n = 'ne';
      bublina.style.cssText = 'position:fixed;z-index:9999;padding:5px 10px;border-radius:6px;font-size:.82rem;pointer-events:none;background:var(--bg-elevated);color:var(--text);border:1px solid var(--danger);box-shadow:var(--shadow)';
      document.body.appendChild(bublina);
    }
    bublina.textContent = a != null && b != null ? `${preloz('Povolený rozsah')} ${cislo(a)} – ${cislo(b)}` : a != null ? `${preloz('Nejméně')} ${cislo(a)}` : `${preloz('Nejvýš')} ${cislo(b)}`;
    bublina.hidden = false;
    const r = el.getBoundingClientRect(), s = bublina.offsetWidth;
    bublina.style.left = Math.max(4, Math.min(innerWidth - s - 4, r.left)) + 'px';
    bublina.style.top = Math.min(innerHeight - 34, r.bottom + 4) + 'px';
    clearTimeout(casovac); casovac = setTimeout(() => { bublina.hidden = true; }, 2600);
  }
  window.addEventListener('input', e => {
    const el = hlidat(e);
    if (el && srovnej(el) !== +el.value) e.stopImmediatePropagation();
  }, true);
  window.addEventListener('change', e => {
    const el = hlidat(e);
    if (!el) return;
    const v = srovnej(el);
    if (v === +el.value) return;
    el.value = v; ukaz(el);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, true);
  const st = document.createElement('style');
  st.textContent = 'input[type=number]:out-of-range{outline:2px solid var(--danger);outline-offset:1px}';
  (document.head || document.documentElement).appendChild(st);
})();
