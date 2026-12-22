/* Z náčrtu do 3D – číslo kóty napsané rukou: plocha pod políčkem, rozpoznání (cislice.js) a učení podle potvrzené hodnoty.
   N.vytvorPsaniCisla(obal, vstup, potvrd) → {otevri(hned), zavri(hodnota | null), obsahuje(prvek)} */
(function (N) {
  'use strict';
  N.vytvorPsaniCisla = function (obal, vstup, potvrd) {
    const el = document.createElement('div'); el.className = 'psani'; el.hidden = true;
    el.innerHTML = '<button type="button" class="tl mini psani-tl" title="Napsat číslo rukou (perem, prstem nebo myší)">✍️ Napsat rukou</button><div class="psani-okno" hidden><canvas aria-label="Plocha na psaní čísla"></canvas><div class="psani-dole"><span class="psani-text"></span><button type="button" class="tl mini" data-p="smaz" title="Smazat napsané">🧽</button><button type="button" class="tl mini hlavni-tl" data-p="ok">✓ Použít</button></div></div>';
    obal.appendChild(el);
    const tl = el.querySelector('.psani-tl'), okno = el.querySelector('.psani-okno'), c = el.querySelector('canvas'), txt = el.querySelector('.psani-text'), W = 236, H = 104;
    let tahy = [], ziva = null, cteni = null, cas = 0;
    function kresli() {
      const d = devicePixelRatio || 1; if (c.width !== Math.round(W * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); c.style.width = W + 'px'; c.style.height = H + 'px'; }
      const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
      x.strokeStyle = '#c9d6e6'; x.lineWidth = 1; x.beginPath(); x.moveTo(10, H - 20); x.lineTo(W - 10, H - 20); x.stroke();
      x.strokeStyle = '#d0302a'; x.lineWidth = 2.6; x.lineCap = x.lineJoin = 'round';
      for (const t of ziva ? tahy.concat([ziva]) : tahy) { x.beginPath(); t.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); if (t.length === 1) x.lineTo(t[0][0] + 0.1, t[0][1]); x.stroke(); }
    }
    function cti() {
      // plocha je v px, rozpoznávač čeká mm: 10 px = 1 mm
      cteni = N.prectiCislo(tahy.map(t => (t.length > 1 ? t : [t[0], [t[0][0] + 1, t[0][1]]]).map(p => [p[0] / 10, p[1] / 10])), { naucene: N.vzory });
      const h = cteni && N.hodnotaCisla(cteni.text);
      if (h) vstup.value = cteni.text.replace(/^[⌀R]/, '');
      txt.textContent = !tahy.length ? 'Napište číslo' : h ? 'Přečteno: ' + cteni.text + (cteni.jistota < 0.4 ? ' ?' : '') : 'Nečitelné – opravte v políčku';
    }
    const smaz = () => { tahy = []; ziva = null; cteni = null; cti(); kresli(); };
    const ukaz = zap => { okno.hidden = !zap; tl.hidden = zap; if (zap) smaz(); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); });       // fokus zůstane v políčku
    c.style.touchAction = 'none';
    const bod = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    c.addEventListener('pointerdown', e => { clearTimeout(cas); c.setPointerCapture(e.pointerId); ziva = [bod(e)]; kresli(); });
    c.addEventListener('pointermove', e => { if (!ziva) return; for (const u of e.getCoalescedEvents ? e.getCoalescedEvents() : [e]) ziva.push(bod(u)); kresli(); });
    const konec = () => { if (!ziva) return; tahy.push(ziva); ziva = null; kresli(); clearTimeout(cas); cas = setTimeout(cti, 250); };
    c.addEventListener('pointerup', konec); c.addEventListener('pointercancel', konec);
    tl.addEventListener('click', () => { ukaz(true); vstup.focus(); });
    el.querySelector('[data-p="smaz"]').addEventListener('click', smaz);
    el.querySelector('[data-p="ok"]').addEventListener('click', () => { clearTimeout(cas); if (tahy.length && !cteni) cti(); potvrd(); });
    return {
      otevri(hned) {
        el.hidden = false; ukaz(!!hned);
        const w = hned ? W + 12 : 130, h = hned ? H + 50 : 30, x = parseFloat(vstup.style.left), y = parseFloat(vstup.style.top);
        el.style.left = Math.max(4, Math.min(obal.clientWidth - W - 16, x)) + 'px';
        el.style.top = (y + 40 + H + 44 < obal.clientHeight ? y + 38 : Math.max(4, y - (hned ? h + 4 : 34))) + 'px';
        return w;
      },
      zavri(hodnota) {
        clearTimeout(cas); el.hidden = true;
        if (hodnota != null && cteni && N.hodnotaCisla(hodnota) && N.naucCislo(cteni, hodnota, N.vzory)) N.ulozVzory();
        tahy = []; ziva = null; cteni = null;
      },
      obsahuje: q => !!q && el.contains(q),
    };
  };
})(N3D);
