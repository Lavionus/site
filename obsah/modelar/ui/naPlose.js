/* Modelář 3D – společný základ nástrojů „klikni na plochu, nastav, přidej“ (kapsa na díl, popisek, sešroubování,
   zkušební výřez): místo na ploše s přesnou polohou od středu, panel s náhledem, opakované přidávání.
   M.mistoNaPlose(S, zasah)   → místo {id, x, y (od středu plochy), osy, oblast, bod(), tloustka()…}
   M.panelNaPlose(S, nastroj) → {spust, zavri, okno, stav}
   Režimy klikání nástrojů jsou v M.nastrojeNaPlose: {rezim: {klik(zasah), text}}. */
var MDL = globalThis.MDL = globalThis.MDL || {};
(function (M) {
  'use strict';
  const $ = id => document.getElementById(id);
  M.nastrojeNaPlose = M.nastrojeNaPlose || {};

  /** Místo na ploše pod kliknutím. x, y v osách plochy (M.osyNaPlose) od středu jejího obrysu; klik blízko osy
      souměrnosti se na ni přichytí, jinak na půlmilimetry. */
  M.mistoNaPlose = function (S, zasah, x = null, y = null) {
    const sit = S.telesa.svetovaSit(zasah.id);
    if (!sit) return null;
    const p = M.oblastPlochy(sit, zasah.trojuhelnik), V = THREE.Vector3, n = p.normala, o = M.osyNaPlose(n), u = new V(...p.u), v = new V(...p.v), b = new V(...p.bod);
    const svet = p.oblast.map(k => k.map(([s, t]) => b.clone().addScaledVector(u, s).addScaledVector(v, t))), vse = svet.flat();
    const naOsu = (q, e) => q.dot(e), mez = e => vse.reduce((m, q) => [Math.min(m[0], naOsu(q, e)), Math.max(m[1], naOsu(q, e))], [Infinity, -Infinity]);
    if (!vse.length) return null;
    const mx = mez(o.x), my = mez(o.y), h = b.dot(o.z), stred = new V().addScaledVector(o.x, (mx[0] + mx[1]) / 2).addScaledVector(o.y, (my[0] + my[1]) / 2).addScaledVector(o.z, h);
    const prichyt = (t, rozmer) => Math.abs(t) < Math.min(2, 0.06 * rozmer) ? 0 : Math.round(t * 2) / 2;
    const w = mx[1] - mx[0], H = my[1] - my[0], d = zasah.bod.clone().sub(stred);
    const m = { id: zasah.id, normala: n.slice(), osy: o, stred: stred.toArray(), sirka: w, vyska: H, x: x != null ? x : prichyt(d.dot(o.x), w), y: y != null ? y : prichyt(d.dot(o.y), H),
      oblast: svet.map(k => k.map(q => { const r = q.clone().sub(stred); return [r.dot(o.x), r.dot(o.y)]; })), sit };
    m.bod = (px = m.x, py = m.y) => stred.clone().addScaledVector(o.x, px).addScaledVector(o.y, py).toArray();
    /** Vzdálenost bodu od okraje plochy (záporná = mimo plochu, třeba nad dírou). */
    m.odKraje = (px = m.x, py = m.y) => {
      let nej = Infinity, uvnitr = false;
      for (const k of m.oblast) for (let i = 0; i < k.length; i++) {
        const [ax, ay] = k[i], [bx, by] = k[(i + 1) % k.length], ex = bx - ax, ey = by - ay, l = ex * ex + ey * ey, t = l > 0 ? M.omez(((px - ax) * ex + (py - ay) * ey) / l, 0, 1) : 0;
        nej = Math.min(nej, Math.hypot(px - ax - t * ex, py - ay - t * ey));
        if ((ay > py) !== (by > py) && px < (bx - ax) * (py - ay) / (by - ay) + ax) uvnitr = !uvnitr;
      }
      return uvnitr ? nej : -nej;
    };
    /** Tloušťka materiálu pod místem (0 = nic). */
    m.tloustka = (px = m.x, py = m.y) => { const s = M.usekyPaprsku(m.sit, m.bod(px, py), n.map(q => -q)).find(q => q[1] > 0.05); return s && s[0] < 0.05 ? s[1] : 0; };
    return m;
  };
  /** Rovná plocha na spodku tělesa (největší vodorovná plocha mířící dolů u nejnižšího bodu), jako zásah; null = není. */
  M.spodniPlocha = function (S, id) {
    const sit = S.telesa.svetovaSit(id);
    if (!sit) return null;
    const p = sit.poz, n = sit.idx.length / 3, trsy = [];
    let dno = Infinity, nej = null;
    for (let i = 2; i < p.length; i += 3) dno = Math.min(dno, p[i]);
    for (let t = 0; t < n; t++) {
      const [a, b, c] = [sit.idx[t * 3] * 3, sit.idx[t * 3 + 1] * 3, sit.idx[t * 3 + 2] * 3];
      if (Math.max(p[a + 2], p[b + 2], p[c + 2]) > dno + 0.01) continue;
      const S2 = (p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[b + 1] - p[a + 1]) * (p[c] - p[a]);
      if (S2 < -1e-6) trsy.push([-S2, t, [(p[a] + p[b] + p[c]) / 3, (p[a + 1] + p[b + 1] + p[c + 1]) / 3, dno]]);
    }
    for (const x of trsy) if (!nej || x[0] > nej[0]) nej = x;
    return nej && nej[0] > 4 ? { id, trojuhelnik: nej[1], bod: new THREE.Vector3(...nej[2]), normala: new THREE.Vector3(0, 0, -1) } : null;
  };

  /** Číslo z pole panelu (i výraz s proměnnou projektu); mimo meze = česká výjimka. */
  M.cisloPole = function (id, popis, min, max) {
    const t = $(id).value, v = M.prectiCislo(t, M.promenneVeVyrazu(t).length ? M.hodnotyPromennych(M.app.dok) : null);
    if (!isFinite(v) || v < min || v > max) throw new Error(`${popis}: číslo ${M.mm(min, 2)} až ${M.mm(max, 2)}`);
    return v;
  };
  M.volbyHtml = (volby, vybrana) => volby.map(([v, p]) => `<option value="${v}"${v === vybrana ? ' selected' : ''}>${p}</option>`).join('');

  /** Panel nástroje. nastroj = {id, nadpis, navod, rezimy: {rezim: text stavového řádku}, telo (html), ok, dalsi (tlačítko
      „Přidat a další“), tesneTeleso (true = klik jen na těleso, které jde měnit), pripravit(rezim), misto(m, prvni) – nové
      místo, spocti(m) → {duchy: [uzly], info, varovani: [], …}, pridej(vysledek, m) → dokument nebo Promise}. */
  M.panelNaPlose = function (S, nastroj) {
    const p = nastroj.id, okno = document.createElement('dialog');
    okno.id = 'okno' + p; okno.className = 'okno vedle na-plose'; okno.setAttribute('aria-labelledby', p + 'Nadpis');
    okno.innerHTML = `<h2><span id="${p}Nadpis">${nastroj.nadpis}</span> <button type="button" class="tl tl-navod" data-navod="${nastroj.navod}" title="Názorný návod">❔ Návod</button></h2>
      ${nastroj.telo}
      <fieldset class="np-poloha"><legend>Poloha od středu plochy</legend><div class="np-xy"><label for="${p}X">X</label><input id="${p}X" inputmode="decimal"><label for="${p}Y">Y</label><input id="${p}Y" inputmode="decimal"> mm
        <button type="button" class="tl" id="${p}Stred" title="Doprostřed plochy">⊕ Střed</button></div></fieldset>
      <div class="np-pata"><p class="poznamka" id="${p}Info" aria-live="polite"></p>
      <div class="tlacitka"><button type="button" class="tl" id="${p}Zrusit">Zavřít</button>${nastroj.dalsi ? `<button type="button" class="tl" id="${p}Dalsi">Přidat a další</button>` : ''}<button type="button" class="tl hlavni-tl" id="${p}Ok">${nastroj.ok || 'Přidat'}</button></div></div>`;
    document.body.appendChild(okno);
    let m = null, vysledek = null, zasah0 = null, pracuje = false, aktivni = false;
    const klic = 'naPlose-' + p, info = t => { $(p + 'Info').textContent = t; };
    const tl = () => { for (const i of ['Ok', 'Dalsi']) if ($(p + i)) $(p + i).disabled = !vysledek || pracuje; };

    function klik(zasah) {
      if (!zasah) { Dialog.info('Klikni na těleso.'); return; }
      const u = M.najdiUzel(M.app.dok, zasah.id);
      if (!u) return;
      if (nastroj.tesneTeleso && u.zamceno) { Dialog.chyba('Těleso je zamčené.'); return; }
      if (nastroj.tesneTeleso && u.role === 'dira') { Dialog.info('Tohle je díra – klikni na těleso.'); return; }
      if (S.telesa.info().ceka) { Dialog.info('Těleso se ještě počítá – zkus to za chvilku.'); return; }
      nastavMisto(zasah);
    }
    function nastavMisto(zasah, x, y) {
      let n = null;
      try { n = M.mistoNaPlose(S, zasah, x, y); } catch (e) { /* zvrhlý trojúhelník */ }
      if (!n) { Dialog.info('Tady plochu nejde určit – klikni kousek vedle.'); return; }
      const prvni = !m;
      m = n; zasah0 = zasah;
      $(p + 'X').value = M.mm(m.x, 2); $(p + 'Y').value = M.mm(m.y, 2);
      if (nastroj.misto) nastroj.misto(m, prvni);
      prepocitej();
    }
    function prepocitej() {
      vysledek = null;
      let duchy = [];
      if (m) {
        try {
          m.x = M.cisloPole(p + 'X', 'X', -10000, 10000); m.y = M.cisloPole(p + 'Y', 'Y', -10000, 10000);
          const r = nastroj.spocti(m);
          duchy = r.duchy || [];
          if (!r.nejde) vysledek = r;
          info([...(r.varovani || []).map(x => '⚠ ' + x), r.info].filter(Boolean).join(' · '));
        } catch (e) { info('⚠ ' + e.message); }
      }
      tl();
      S.telesa.ukazDuchy(klic, duchy, 'nahled');
    }
    async function pridej(dalsi) {
      if (pracuje) return;
      prepocitej();
      if (!m || !vysledek) return;
      if (!M.najdiUzel(M.app.dok, m.id)) { zavri(); return; }
      pracuje = true; tl();
      const mm = m, v = vysledek;
      try {
        const r = nastroj.pridej(v, mm);
        // dokument se právě mění námi: místo už neplatí, ale panel zůstává
        const hotovo = r && r.then ? await r : r;
        if (!hotovo) return;
        if (dalsi && aktivni) { m = null; vysledek = null; S.telesa.ukazDuchy(klic, []); }
        else zavri();
        M.zmenDokument(hotovo.dok, hotovo.popis);
        if (hotovo.vyber) M.nastavVyber(hotovo.vyber);
        if (hotovo.zprava) Dialog.info(hotovo.zprava);
        if (dalsi && aktivni) info('Přidáno. Klikni na další místo.');
      } catch (e) { info('⚠ ' + (e && e.message || e)); }
      finally { pracuje = false; tl(); }
    }
    function zavri() {
      if (!aktivni) return;
      aktivni = false; m = null; vysledek = null;
      S.telesa.ukazDuchy(klic, []);
      if (okno.open) okno.close();
      if (nastroj.zavreno) nastroj.zavreno();
      if (M.app.rezim in nastroj.rezimy) M.nastavRezim(null);
    }
    /** Spustí nástroj (znovu stejný příkaz = zavřít). */
    function spust(rezim) {
      const stejny = aktivni && M.app.rezim === rezim;
      zavri();
      if (stejny) return;
      M.otevriPanel(okno);
      aktivni = true;
      $(p + 'X').value = $(p + 'Y').value = '0';
      if (nastroj.pripravit) nastroj.pripravit(rezim);
      info(nastroj.rezimy[rezim]);
      tl();
      M.nastavRezim(rezim);
    }
    for (const [r, text] of Object.entries(nastroj.rezimy)) M.nastrojeNaPlose[r] = { klik, text: text + ' (Esc = konec)', meni: !!nastroj.tesneTeleso };
    okno.addEventListener('input', e => { if (e.target.matches('input')) prepocitej(); });
    okno.addEventListener('change', e => { if (e.target.matches('select, input[type=checkbox]')) prepocitej(); });
    okno.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input:not([type=checkbox])')) { e.preventDefault(); pridej(false); } });
    $(p + 'Stred').onclick = () => { $(p + 'X').value = $(p + 'Y').value = '0'; prepocitej(); };
    $(p + 'Ok').onclick = () => pridej(false);
    if ($(p + 'Dalsi')) $(p + 'Dalsi').onclick = () => pridej(true);
    $(p + 'Zrusit').onclick = zavri;
    okno.addEventListener('cancel', e => { e.preventDefault(); zavri(); });
    okno.addEventListener('close', () => zavri());
    M.na('rezim', r => { if (aktivni && !(r in nastroj.rezimy)) zavri(); });
    // těleso se změnilo (Zpět, posun, dopočítaný popisek): místo určit znovu, nebo zapomenout
    M.na('dokument', e => { if (!aktivni || pracuje || !m || (e && e.docasne)) return; m = null; vysledek = null; S.telesa.ukazDuchy(klic, []); tl(); info('Těleso se změnilo – klikni znovu na místo.'); });
    return { spust, zavri, okno, klik, nastavMisto, prepocitej, stav: () => ({ aktivni, misto: m && { id: m.id, x: m.x, y: m.y, bod: m.bod(), normala: m.normala }, vysledek, info: $(p + 'Info').textContent }), zasah: () => zasah0, misto: () => m };
  };
})(MDL);
