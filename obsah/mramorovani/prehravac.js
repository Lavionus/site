/* ============================================================
   mramorovani/prehravac.js – jak papír vznikal: krok za krokem s titulky (úseky z film.js)
   ============================================================ */
(function () {
  'use strict';
  const F = window.MRAMOR_FILM, U = window.MRAMOR_UI, { $, T } = U;
  let beh = 0;
  const tlacitko = (z, t) => { const b = $('tlPrehrat'); b.firstChild.textContent = z; b.querySelector('.txt').textContent = t; };
  const cekej = ms => new Promise(r => setTimeout(r, ms)), snimek = () => new Promise(r => requestAnimationFrame(r));
  const klidny = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  async function prehraj(od) {
    const p = JSON.parse(JSON.stringify(U.p)), plan = F.plan(p); if (!plan.length) return; const ja = ++beh; U.zrusJemne();
    let i = od || 0; if (i >= plan.length) i = 0; U.prehrava = { vrstva: null }; U.kresliNad(); tlacitko('⏹ ', 'Zastavit'); $('tlPrehrat').setAttribute('aria-pressed', 'true'); $('titulek').hidden = false; $('uStav').hidden = true;
    const r = F.rozmery(p, Math.min(4.2e5, Math.max(2.2e5, U.kvalita))), ukaz = c => { U.prehrava.vrstva = { c, mm: r.mm, x0: 0, y0: 0, w: r.w, h: r.h }; U.sloz(); };
    let pred = await F.obraz(p, plan[i].od, r, 'bezMasky'); if (ja !== beh) return; ukaz(pred);
    for (; i < plan.length; i++) {
      const u = plan[i]; $('titulek').innerHTML = '<small></small><span></span>'; $('titulek').firstChild.textContent = T('krok {a} z {b}', { a: i + 1, b: plan.length }) + ' · ' + T(u.nazev); $('titulek').lastChild.textContent = T(u.text); $('osa').value = Math.min(+$('osa').max, i + 1); $('osaText').textContent = T('krok {a} z {b}', { a: i + 1, b: plan.length });
      const ryc = +$('rychlost').value || 1, dl = u.delka / ryc, k = await F.usek(p, u, pred, r); if (ja !== beh) return;
      if (!klidny() && k) { const t0 = performance.now(); for (;;) { await snimek(); if (ja !== beh) return; const t = Math.min(1, (performance.now() - t0) / dl), c = await k.snimek(t); if (ja !== beh) return; ukaz(c); if (t >= 1) break; } }
      k.konec(); pred = k.po; ukaz(pred); await cekej((klidny() ? 1100 : 420) / ryc); if (ja !== beh) return;
    }
    await cekej(300); if (ja === beh) stop();
  }
  function stop() {
    if (!U.prehrava) return; beh++; U.prehrava = null; $('titulek').hidden = true; tlacitko('▶ ', 'Přehrát vznik'); $('tlPrehrat').setAttribute('aria-pressed', 'false'); U.obnov(); U.sloz(); U.jemne(20);
  }
  U.stop = stop; U.prehraj = prehraj; Object.defineProperty(U, 'hraje', { get: () => !!U.prehrava });
  $('tlPrehrat').onclick = () => { if (U.prehrava) return stop(); const s = U.skupiny(), n = U.pocetKroku(); let g = 0; if (U.kur !== null) { while (g < s.length && s[g].do <= n) g++; g = s.slice(0, g).filter(x => !x.skryty).length; U.kur = null; } U.prekresli(); prehraj(g); };
})();
