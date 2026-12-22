/* Držák telefonu na prsty – nákres zboku s úchyty: tažením (myš, prst) nebo šipkami se mění úhel α, délka patky, výška lemu a opěrka.
   Výpočet dělá jádro (DRZP.uchyty / pretahni / krokni), tady je jen kreslení SVG a ukazatel. Během tažení se počítá zkusmo
   nad kopií projektu (menší body = doplňkové, hodnotu ukážou při najetí, výběru nebo tažení), do projektu (a do historie Zpět) jde až výsledek po puštění. Esc tažení zruší.
   vytvor(el, {projekt: () => p, uloz: (q, slouceni) => …, tr}) → {kresli} */
/* global DRZP */
(function () {
  'use strict';
  const K = DRZP, A = K.nastroje2D, fmt = K.fmt;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function vytvor(el, cfg) {
    const tr = cfg.tr || (s => s);
    el.innerHTML = '<svg role="group"></svg><button type="button" class="nakres-body" aria-pressed="true"></button><div class="nakres-stav" aria-live="polite"></div>';
    const sv = el.querySelector('svg'), stav = el.querySelector('.nakres-stav');
    const tlBody = el.querySelector('.nakres-body'), KLIC = 'webapp_drzak_na_prsty_body';
    let tah = null, pohled = null, snimek = 0, vybrany = '', vse = true;
    try { vse = localStorage.getItem(KLIC) !== 'zakladni'; } catch (e) { /* bez úložiště – všechny body */ }
    const uchyty = (p, g) => K.uchyty(p, g).filter(u => vse || !u.dalsi);
    const popisBody = () => { tlBody.textContent = tr(vse ? 'Všechny body' : 'Základní body'); tlBody.setAttribute('aria-pressed', String(vse)); tlBody.title = tr('Přepne mezi všemi a jen základními body'); };
    popisBody();

    function obal(g) {
      const tel = g.telefon, u = K.uchyty(g.p, g);
      const vsechny = [...g.obrys, ...g.kruhy.flatMap(k => k.body), ...(g.ousko ? g.ousko.body : []), ...(g.operka && g.operka.body ? g.operka.body : []), ...u.map(x => x.q), A.pridej(tel.P, tel.nv, tel.t)];
      if (g.p.telefon.naStole) { const lz = K.nalezato(g.p, g, true); vsechny.push(A.pridej(tel.P, tel.uv, Math.min(400, lz.lze ? Math.max(tel.L, lz.minDelka) : tel.L))); }
      const b = [Infinity, Infinity, -Infinity, -Infinity];
      for (const q of vsechny) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); }
      return b;
    }
    /** Měřítko a posun: v průběhu tažení se nemění, aby kresba pod prstem neujížděla. */
    function nastavPohled(g) {
      const W = Math.max(200, el.clientWidth), H = Math.max(160, el.clientHeight), b = obal(g), okX = 62;
      // nahoře leží přepínač režimů (na úzkém displeji ve dvou řádcích), dole kóta délky a stavový řádek
      const lista = el.parentElement.querySelector('.rezimy'), okH = (lista ? lista.offsetTop + lista.offsetHeight : 40) + 16, okD = 34 + Math.max(28, stav.offsetHeight);
      const s = Math.max(0.5, Math.min((W - 2 * okX) / (b[2] - b[0]), (H - okH - okD) / (b[3] - b[1])));
      pohled = { W, H, s, x0: W / 2 - s * (b[0] + b[2]) / 2, y0: okH + (H - okH - okD) / 2 + s * (b[1] + b[3]) / 2 };
      sv.setAttribute('viewBox', `0 0 ${W} ${H}`); sv.setAttribute('width', W); sv.setAttribute('height', H);
    }
    const naPlatno = q => [pohled.x0 + q[0] * pohled.s, pohled.y0 - q[1] * pohled.s];
    const doProfilu = (x, y) => [(x - pohled.x0) / pohled.s, (pohled.y0 - y) / pohled.s];
    const bod = q => naPlatno(q).map(x => x.toFixed(1)).join(',');
    const mnoho = (b, cl) => `<polygon class="${cl}" points="${b.map(bod).join(' ')}"/>`;
    const cara = (a, b, cl) => { const p = naPlatno(a), q = naPlatno(b); return `<line class="${cl}" x1="${p[0].toFixed(1)}" y1="${p[1].toFixed(1)}" x2="${q[0].toFixed(1)}" y2="${q[1].toFixed(1)}"/>`; };

    function kresli() {
      if (el.hidden || !el.clientWidth) return;
      const p = tah ? tah.p : cfg.projekt(), g = K.odvozene(p), tel = g.telefon;
      if (!tah) nastavPohled(g);
      const L = Math.min(tel.L, 400), ph = [tel.P, A.pridej(tel.P, tel.nv, tel.t), A.pridej(A.pridej(tel.P, tel.nv, tel.t), tel.uv, L), A.pridej(tel.P, tel.uv, L)];
      let h = g.kruhy.map(k => mnoho(k.body, 'telo')).join('') + (g.ousko ? mnoho(g.ousko.body, 'telo') : '') + mnoho(g.obrys, 'telo') + (g.operka && g.operka.body ? mnoho(g.operka.body, 'telo') : '');
      h += g.diry.concat(g.male, g.odlehceni).map(d => mnoho(d.body, 'dira')).join('') + mnoho(ph, 'tel');
      // délka patky pod dílem a úhel α u paty telefonu
      const k0 = A.pridej([0, 0], g.nf, -9 / pohled.s), k1 = A.pridej(k0, g.df, g.delkaPatky);
      h += cara(k0, k1, 'kota') + cara([0, 0], A.pridej([0, 0], g.nf, -13 / pohled.s), 'kota') + cara(A.pridej([0, 0], g.df, g.delkaPatky), A.pridej(k1, g.nf, -4 / pohled.s), 'kota');
      h += cara(tel.P, A.pridej(tel.P, [0, 1], 40 / pohled.s + 12), 'kota');
      if (p.hak.mezera > 0) h += cara(tel.S, A.pridej(tel.S, tel.nv, p.hak.mezera), 'kota');
      // naležato: deska stolu a místo na zádech telefonu, kam musí telefon nejméně dosáhnout
      if (p.telefon.naStole) {
        const lz = K.nalezato(p, g), kon = A.pridej(tel.P, tel.uv, lz.lze ? Math.max(tel.L, lz.minDelka) : tel.L), y1 = A.sk(A.odeber(kon, lz.a), lz.e) + 6;
        h += cara(A.pridej(lz.a, lz.e, -10), A.pridej(lz.a, lz.e, y1), 'stul');
        const T = naPlatno(A.pridej(lz.a, lz.e, y1 * 0.45)), text = (x, y, s, kot) => `<text class="popis" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${kot}">${esc(s)}</text>`;
        h += text(T[0] - 7, T[1], tr('stůl'), 'end');
        if (lz.lze) {
          const M = A.pridej(tel.P, tel.uv, lz.minDelka), m0 = naPlatno(A.pridej(M, tel.nv, tel.t + 4 / pohled.s));
          h += cara(M, A.pridej(M, tel.nv, tel.t), lz.ok ? 'mez ok' : 'mez') + text(m0[0], m0[1] + 4, tr(`od ${fmt(Math.ceil(lz.minDelka), 0)} mm`), 'start');
        }
      }
      // doplňkové body dole, základní nad nimi, vybraný úplně navrchu
      const vaha = u => (u.id === (tah ? tah.id : vybrany) ? 2 : u.dalsi ? 0 : 1);
      for (const u of uchyty(p, g).sort((a, b) => vaha(a) - vaha(b))) {
        const q = naPlatno(u.q), akt = tah ? tah.id === u.id : vybrany === u.id, hod = u.auto && !akt && !u.dalsi ? tr('ke krku') : `${fmt(u.hodnota, 1)}${u.jedn === '°' ? '°' : ' mm'}`;
        const vlevo = u.id === 'uhel' || u.id === 'operkaS', dole = u.id === 'delka';
        const tx = dole ? q[0] + 12 : vlevo ? q[0] - 13 : q[0] + 13, ty = u.id === 'operkaV' ? q[1] - 11 : dole ? q[1] + 16 : q[1] + 4;
        const popis = `${tr(u.nazev)}: ${fmt(u.hodnota, 1)} ${u.jedn}`;
        const jmeno = u.dalsi ? tr(u.nazev) + ' ' : u.id === 'uhel' ? 'α ' : u.id === 'mezera' ? tr('mezera') + ' ' : '';
        const kot = u.id === 'operkaV' || u.dalsi ? 'middle' : vlevo ? 'end' : 'start', sirka = u.dalsi ? (jmeno + hod).length * 3.4 : 0;
        const px = u.dalsi ? Math.max(sirka + 4, Math.min(pohled.W - sirka - 4, q[0])) : tx, py = u.dalsi ? q[1] - 13 : ty;
        h += `<g class="uchyt${akt ? ' je' : ''}${u.dalsi ? ' dalsi' : ''}" data-id="${u.id}" tabindex="0" role="slider" aria-label="${esc(tr(u.nazev))}" aria-valuenow="${Math.round(u.hodnota * 10) / 10}" aria-valuetext="${esc(popis)}"><title>${esc(popis)}</title>`
          + `<circle class="cil" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${u.dalsi ? 11 : 18}"/><circle class="bod" cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${u.dalsi ? 5 : 7}"/>`
          + `<text x="${px.toFixed(1)}" y="${py.toFixed(1)}" text-anchor="${kot}">${esc(jmeno + hod)}</text></g>`;
      }
      const fokus = sv.contains(document.activeElement) && document.activeElement.dataset ? document.activeElement.dataset.id : '';
      sv.innerHTML = h;
      if (fokus) { const f = sv.querySelector(`[data-id="${fokus}"]`); if (f) f.focus({ preventScroll: true }); }
      const H = K.kontroly(p), vada = H.find(x => x.uroven === 'chyba') || H.find(x => x.uroven === 'varovani');
      stav.className = 'nakres-stav' + (vada ? ' ' + vada.uroven : '');
      stav.textContent = vada ? tr(vada.text) : (p.telefon.naStole && K.nalezato(p, g, true).lze ? tr(`Naležato na stole od délky telefonu ${fmt(Math.ceil(K.nalezato(p, g, true).minDelka), 0)} mm.`) + ' ' : '') + tr('Táhněte za modré body. Shift = po 0,1, šipky = po kroku.');
    }
    const naplanuj = () => { if (!snimek) snimek = requestAnimationFrame(() => { snimek = 0; kresli(); }); };
    const misto = e => { const r = sv.getBoundingClientRect(); return doProfilu(e.clientX - r.left, e.clientY - r.top); };

    el.addEventListener('pointerdown', e => {
      e.stopPropagation();
      if (e.target === tlBody) return;
      // blízko sebe leží víc bodů → bere se ten nejbližší, ne ten nakreslený navrchu
      const r = sv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top, dosah = e.pointerType === 'touch' ? 26 : 18;
      let u = null, nej = dosah;
      for (const x of sv.querySelectorAll('.uchyt')) { const c = x.querySelector('.bod'), d = Math.hypot(c.getAttribute('cx') - mx, c.getAttribute('cy') - my); if (d < nej) { nej = d; u = x; } }
      if (!u && vybrany && !tah) { vybrany = ''; if (sv.contains(document.activeElement)) document.activeElement.blur(); naplanuj(); }
      if (!u || tah || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      const p0 = cfg.projekt(), id = u.dataset.id, q = K.uchyty(p0, K.odvozene(p0)).find(x => x.id === id).q, X = misto(e);
      vybrany = id;
      tah = { id, p0, p: p0, dx: q[0] - X[0], dy: q[1] - X[1], X, ukazatel: e.pointerId, hnul: false };   // úchyt pod prstem neposkočí
      try { el.setPointerCapture(e.pointerId); } catch (er) { /* bez zachycení se táhne jen nad nákresem */ }
      u.focus({ preventScroll: true });
      naplanuj();
    });
    el.addEventListener('pointermove', e => {
      if (!tah || e.pointerId !== tah.ukazatel) return;
      const X = misto(e);
      if (!tah.hnul && Math.hypot(X[0] - tah.X[0], X[1] - tah.X[1]) * pohled.s < 3) return;
      tah.hnul = true;
      tah.p = K.pretahni(tah.p0, tah.id, [X[0] + tah.dx, X[1] + tah.dy], e.shiftKey);
      naplanuj();
    });
    function konec(ulozit) {
      if (!tah) return;
      const t = tah; tah = null;
      if (ulozit && t.hnul && JSON.stringify(t.p) !== JSON.stringify(t.p0)) cfg.uloz(t.p);
      naplanuj();
    }
    el.addEventListener('pointerup', e => { if (tah && e.pointerId === tah.ukazatel) konec(true); });
    el.addEventListener('pointercancel', () => konec(false));
    el.addEventListener('focusin', e => { const u = e.target.closest('.uchyt'); if (u && vybrany !== u.dataset.id) { vybrany = u.dataset.id; naplanuj(); } });
    el.addEventListener('keydown', e => {
      if (e.key === 'Escape' && tah) { e.preventDefault(); e.stopPropagation(); konec(false); return; }
      const u = e.target.closest('.uchyt'), smer = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
      if (!u || !smer || tah) return;
      e.preventDefault(); e.stopPropagation();
      const p = cfg.projekt(), q = K.krokni(p, u.dataset.id, smer, e.shiftKey);
      if (JSON.stringify(q) !== JSON.stringify(p)) cfg.uloz(q, 'nakres:' + u.dataset.id);
      naplanuj();
    });
    tlBody.addEventListener('click', () => { vse = !vse; vybrany = ''; try { localStorage.setItem(KLIC, vse ? 'vsechny' : 'zakladni'); } catch (e) { /* jen pro tuto chvíli */ } popisBody(); naplanuj(); });
    for (const t of ['wheel', 'mousedown', 'touchstart', 'dblclick', 'contextmenu']) el.addEventListener(t, e => e.stopPropagation(), { passive: true });
    if (window.ResizeObserver) new ResizeObserver(() => { if (!tah) naplanuj(); }).observe(el);
    return { kresli };
  }
  window.DRZP_NAKRES = { vytvor };
})();
