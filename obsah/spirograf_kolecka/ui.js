/* Spirograf – kolečka: ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro spirograf zvláštní: druh, viditelnost polí, souhrny, výsledky, vrstvy obrazce, animace, výpočty, kusovník, výkres, export).
   Režimy náhledu: díly (vedle sebe), záběr (pevný díl + kolečko aktivní vrstvy + obrazec), tisk (na podložce), obrazec (2D plátno s animací). */
/* global SPK, SPK_OBR, SPK_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = SPK.fmt, N = SPK.NAZVY;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, o = null, wasm = null, model = null, chybaStavby = '', chybaJadra = '', klicModelu = '';
  const stavZobr = { rezim: 'dily', cary: true };
  const nahled = SPK_NAHLED.vytvorNahled($('platno'));
  const zaberDily = new Map();          // kód dílu → díl postavený mimo sadu (záběr)
  const simCache = new Map();           // klíč vrstvy → {r, b}

  const app = G3D.aplikace({
    typ: 'spirograf_kolecka', nazev: 'Spirograf – kolečka', klic: 'webapp_spirograf_kolecka', soubor: 'spirograf',
    normalizuj: SPK.normalizuj, vychozi: () => SPK.predvolba('zakladni'),
    ulozProjekt: SPK.ulozProjekt, nactiProjekt: SPK.nactiProjekt, popis: SPK.popis,
    vezmi: SPK.vezmi, poloz: SPK.poloz,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => (stavZobr.rezim === 'obrazec' ? $('obrazec').toDataURL('image/png') : nahled.png()),
    pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Spirograf'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', o: 'tCary', a: 'btnAnimuj' },
    cilPole: c => (/^sim\./.test(c) ? $('vKolecko') : null),
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  function moznosti(sel, obj) {
    const h = sel.value;
    sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
    if (h && obj[h] !== undefined) sel.value = h;
  }
  moznosti($('f_zp'), N.profil);
  moznosti($('f_or'), N.rozlozeni);
  moznosti($('f_ut'), N.upevneni);
  moznosti($('f_lt'), N.popisek);
  moznosti($('f_dt'), N.tvar);
  moznosti($('f_oh'), Object.fromEntries(Object.entries(SPK.HROTY).map(([k, h]) => [k, h.nazev])));
  moznosti($('f_material'), Object.fromEntries(Object.entries(SPK.MATERIALY).map(([k, m]) => [k, m.nazev])));

  // druh = dlaždice: díly a obrazec z první předvolby druhu, ozubení / otvory / tisk zůstávají
  const PRVNI = { sada: 'zakladni', kolecko: 'kolecko52', prstenec: 'dvojity', draha: 'stadion', kalibrace: 'kalibrace' };
  const PRENOS = ['ozubeni', 'otvory', 'upevneni', 'popisek', 'dil', 'tisk'];
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    const druh = b.dataset.dlazdice;
    if (druh === app.p.druh) return;
    const q = SPK.predvolba(PRVNI[druh]);
    for (const k of PRENOS) q[k] = SPK.kopie(app.p[k]);
    app.nahrad(SPK.normalizuj(q).p);
  }));

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    const sDrahou = p.druh === 'draha' || (p.druh === 'sada' && p.sada.draha);
    document.querySelectorAll('[data-druh],[data-sdrahou],[data-stadion],[data-evolventa],[data-vlastni],[data-upevneni],[data-popisek],[data-razeny]').forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.druh && !seznam(d.druh).includes(p.druh) && !(d.sdrahou && sDrahou)) vid = false;
      if (d.stadion && p.draha.tvar !== 'stadion') vid = false;
      if (d.evolventa && p.ozubeni.profil !== 'evolventa') vid = false;
      if (d.vlastni && p.otvory.hrot !== 'vlastni') vid = false;
      if (d.upevneni && !seznam(d.upevneni).includes(p.upevneni.typ)) vid = false;
      if (d.popisek && p.popisek.typ === 'zadny') vid = false;
      if (d.razeny && p.popisek.typ !== 'razeny') vid = false;
      el.hidden = !vid;
    });
    o = SPK.odvozene(p);
    const Z = o.Z, oh = o.otvor;
    $('napOzubeni').innerHTML = `<span>Rozteč ${fmt(Z.roztec, 2)} mm, výška zubu ${fmt(Z.ha + Z.hf, 2)} mm.</span> <span>Kolečko do prstence: nejméně o ${Z.minRozdil} zubů méně.</span>`
      + (Z.profil === 'evolventa' ? '' : ' <span>Oblý profil: vůli přidá posun obrysu.</span>');
    const h = SPK.HROTY[p.otvory.hrot];
    $('napOtvory').innerHTML = `<span>Otvor Ø ${fmt(oh.D0, 2)} dole → Ø ${fmt(oh.D1, 2)} nahoře${oh.kuzel ? ` (kužel ${fmt(oh.kuzel, 0)}°)` : ''}.</span> `
      + (p.otvory.hrot === 'vlastni' ? '<span>Vlastní rozměr hrotu.</span>' : `<span>${esc(h.nazev)}: hrot Ø ${fmt(h.prumer, 1)} mm${h.kuzel ? `, kužel ${h.kuzel}°` : ', válcový'} – typické, ověřit měřením (${SPK.AKTUALIZACE}).</span>`);
    const g = o.draha;
    $('napDraha').textContent = g.tvar === 'tyc'
      ? `Tyč ${fmt(g.rozmerX, 0)} × ${fmt(g.rozmerY, 0)} mm, ${g.vnejsi.N} zubů dokola; kolečko obíhá kolem.`
      : `Uvnitř ${g.vnitrni.N} zubů (konce Ø ${fmt(2 * g.Rp, 1)} roztečně)${g.vnejsi ? `, zvenku ${g.vnejsi.N} zubů` : ''}; ${fmt(g.rozmerX, 0)} × ${fmt(g.rozmerY, 0)} mm.`;
    const k = o.dily.filter(d => d.druh === 'kolecko'), pr = o.dily.filter(d => d.druh === 'prstenec');
    $('napSada').textContent = p.druh === 'sada' ? `${k.length} koleček, ${pr.length} ${pr.length === 1 ? 'prstenec' : pr.length < 5 ? 'prstence' : 'prstenců'}${p.sada.draha ? ', dráha' : ''}.` : '';
    if (p.druh === 'kolecko') {
      const rp = Z.m * p.kolecko.zuby / 2;
      $('napKolecko').textContent = `Roztečný Ø ${fmt(2 * rp, 1)}, přes zuby Ø ${fmt(2 * (rp + Z.ha), 1)} mm, ${SPK.otvoryKolecka(p, p.kolecko.zuby).length} otvorů.`;
    }
    if (pr.length) {
      const r = pr[0].roz;
      $('napPrstenec').textContent = p.druh === 'prstenec' ? `Vnitřní roztečný Ø ${fmt(r.roztec, 1)}, vnější Ø ${fmt(2 * r.R, 1)} mm, okraj mezi zuby ${fmt(r.okraj, 1)} mm.` : 'Hladký okraj platí pro prstence bez vnějšího ozubení.';
    }
  }

  /* ---------- přepočet ---------- */
  const klicGeometrie = q => JSON.stringify([q.druh, q.sada, q.kolecko, q.prstenec, q.draha, q.kalibrace, q.ozubeni, q.dil, q.otvory, q.upevneni, q.popisek]);
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = SPK.kontroly(p);
    o = SPK.odvozene(p);
    chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    const kl = klicGeometrie(p);
    if (kl !== klicModelu) { model = null; zaberDily.clear(); simCache.clear(); }
    if (wasm && !chyby) {
      try {
        if (!model) { model = SPK.postav(wasm, p); klicModelu = kl; }
        H = H.concat(SPK.kontrolyModelu(p, model));
      } catch (e) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (wasm) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit – opravte chybu v záložce Kontrola.'; }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    zastavAnimaci();
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxDily', 'boxOzubeni'] });
    souhrny();
    vypisVysledky();
    vypisObrazec();
    vypisVypocty();
    vypisTisk();
    vypisKusovnik();
    exportDilu();
    if (!$('vykresNahled').closest('[hidden]')) kresliVykres();
  }
  function souhrny() {
    const Z = o.Z, k = o.dily.filter(d => d.druh === 'kolecko'), pr = o.dily.filter(d => d.druh === 'prstenec');
    TrubkyGui.souhrn('sSada', `${k.length} + ${pr.length}${p.sada.draha ? ' + dráha' : ''}`, true);
    TrubkyGui.souhrn('sKolecko', `${p.kolecko.zuby} z · Ø ${fmt(Z.m * p.kolecko.zuby, 1)}`, true);
    TrubkyGui.souhrn('sPrstenec', p.druh === 'prstenec' ? `${p.prstenec.vnitrni}${p.prstenec.vnejsi ? '/' + p.prstenec.vnejsi : ''}` : `okraj ${fmt(p.prstenec.okraj)}`, true);
    TrubkyGui.souhrn('sDraha', `${p.draha.oblouk} + 2 × ${p.draha.rovne}`, true);
    TrubkyGui.souhrn('sKalibrace', `${p.kalibrace.zuby} × ${p.kalibrace.kolecko} · krok ${fmt(p.kalibrace.krok, 2)}`, true);
    TrubkyGui.souhrn('sTloustka', `${fmt(p.dil.kolecko)} / ${fmt(p.dil.prstenec)} mm`, true);
    TrubkyGui.souhrn('sOzubeni', `m ${fmt(Z.m, 2)} · ${Z.profil === 'evolventa' ? fmt(p.ozubeni.uhel, 1) + '°' : 'oblý'} · vůle ${fmt(Z.b, 2)}`, true);
    TrubkyGui.souhrn('sOtvory', `Ø ${fmt(o.otvor.D0, 1)}–${fmt(o.otvor.D1, 1)} · ${N.rozlozeni[p.otvory.rozlozeni]}`, true);
    TrubkyGui.souhrn('sUpevneni', p.upevneni.typ === 'nic' ? 'bez' : `${p.upevneni.pocet} × ${p.upevneni.typ === 'kapsy' ? 'kapsa' : 'špendlík'}`, p.upevneni.typ !== 'nic');
    TrubkyGui.souhrn('sPopisek', N.popisek[p.popisek.typ], p.popisek.typ !== 'zadny');
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d'), Z = o.Z;
    $('tabDily').innerHTML = '<thead><tr><th>Díl</th><th class="c">Zubů</th><th class="c">Roztečný Ø</th><th class="c">Rozměr</th><th class="c">Otvorů</th></tr></thead><tbody>'
      + o.dily.map(d => {
        const r = d.roz;
        const zuby = d.druh === 'kolecko' ? d.zuby : d.druh === 'prstenec' ? `${d.vnitrni}${d.vnejsi ? '/' + d.vnejsi : ''}` : d.druh === 'draha' ? `${r.g.vnitrni ? r.g.vnitrni.N : ''}${r.g.vnitrni && r.g.vnejsi ? '/' : ''}${r.g.vnejsi ? r.g.vnejsi.N : ''}` : p.kalibrace.zuby;
        const roztec = d.druh === 'kolecko' ? fmt(r.roztec, 1) : d.druh === 'prstenec' ? fmt(r.roztec, 1) + (d.vnejsi ? ' / ' + fmt(r.roztecVnejsi, 1) : '') : d.druh === 'draha' ? `R ${fmt(r.g.Rp, 1)}` : fmt(r.roztec, 1);
        const rozmer = d.druh === 'draha' ? `${fmt(r.rozmerX, 0)} × ${fmt(r.rozmerY, 0)}` : `Ø ${fmt(2 * r.R, 1)}`;
        const ot = d.druh === 'kolecko' ? SPK.otvoryKolecka(p, d.zuby).length : '';
        return `<tr><td>${esc(d.nazev)}</td><td class="c">${zuby}</td><td class="c">${roztec}</td><td class="c">${rozmer}</td><td class="c">${ot}</td></tr>`;
      }).join('') + '</tbody>';
    if (!model) { el.innerHTML = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', chybaStavby); karta.innerHTML = ''; $('vSit').innerHTML = ''; return; }
    const mat = SPK.MATERIALY[p.tisk.material], dily = model.dily;
    const V = dily.reduce((s, d) => s + d.objem, 0) * p.tisk.kusu;
    const od = G3D.odhadTisku(V, mat.hustota, { dilu: dily.length * p.tisk.kusu });
    const nej = dily.reduce((a, d) => (d.roz.R > a.roz.R ? d : a), dily[0]);
    let h = box('Dílů', `${dily.length * p.tisk.kusu}`, p.tisk.kusu > 1 ? `${p.tisk.kusu} sady po ${dily.length}` : N.druh[p.druh]);
    h += box('Největší díl', nej.spec.druh === 'draha' ? `${fmt(nej.roz.rozmerX, 0)} × ${fmt(nej.roz.rozmerY, 0)}` : `Ø ${fmt(2 * nej.roz.R, 1)}`, esc(nej.nazev));
    h += box('Modul', `${fmt(Z.m, 2)} mm`, `rozteč ${fmt(Z.roztec, 2)} · ${N.profil[Z.profil]}`);
    h += box('Otvor pro hrot', `Ø ${fmt(o.otvor.D0, 2)}`, `nahoře Ø ${fmt(o.otvor.D1, 2)}`);
    h += box('Objem', `${fmt(V / 1000, 1)} cm³`, 'plné díly');
    h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, mat.nazev);
    h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
    h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad');
    el.innerHTML = h;
    const tit = { dily: 'Díly', zaber: 'Záběr', tisk: 'Díly k tisku', obrazec: 'Obrazec' }[stavZobr.rezim];
    const v = aktivniVrstva(), sd = v ? simData(v) : null;
    karta.innerHTML = `<div class="titul">${tit}</div><b>${dily.length}</b> ${dily.length === 1 ? 'díl' : dily.length < 5 ? 'díly' : 'dílů'} · m <b>${fmt(Z.m, 2)}</b>`
      + (sd && !sd.r.chyba ? `<br><i style="background:${esc(v.barva)}"></i>${esc(sd.r.f.nazev)} × ${v.kolecko}<br><b>${sd.r.cipu}</b> cípů · <b>${sd.r.obehu}</b> oběhů` : '');
    const kont = dily.map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx) }));
    $('vSit').innerHTML = kont.map(({ d, k: c }) => box('Síť', c.uzavrena && d.teles === 1 ? '✔ těsná' : '✖ netěsná', `<span>${esc(d.nazev)}</span> · <span>${c.trojuhelniku} trojúhelníků</span>`, c.uzavrena && d.teles === 1 ? 'ok-t' : 'chyba-t')).join('')
      + box('Stavba', `${model.cas} ms`, 'manifold-3d');
  }
  function vypisTisk() {
    const mat = SPK.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, p.tisk.material === 'PLA' ? 'tuhé, přesné zuby' : p.tisk.material === 'PETG' ? 'houževnaté, méně křehké' : 'nutná komora');
    h += box('Poloha', 'naplocho', 'spodní plochou na podložce, bez podpor');
    if (model) {
      const k = kusy(), b = k.reduce((a, d) => { const x = G3D.obal(d.poz); return [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[3]), Math.max(a[3], x[4])]; }, [Infinity, Infinity, -Infinity, -Infinity]);
      const sx = b[2] - b[0], sy = b[3] - b[1], vejde = sx <= p.tisk.podlozka && sy <= p.tisk.podlozka;
      h += box('Na podložce', `${fmt(sx, 0)} × ${fmt(sy, 0)} mm`, vejde ? 'vejde se najednou' : `větší než ${fmt(p.tisk.podlozka, 0)} – tiskněte po dílech`, vejde ? 'ok-t' : 'mez-t');
      const vn = model.dily.filter(d => d.spec.druh === 'kolecko').length * p.tisk.kusu, mimo = k.length - (model.dily.length * p.tisk.kusu - vn);
      if (p.tisk.vnorit && vn) h += box('Kolečka v prstencích', `${vn - Math.max(0, mimo)} z ${vn}`, 'vnořená do dutin');
    }
    h += box('Vrstvy', `${Math.round(p.dil.kolecko / p.tisk.vrstva)} / ${Math.round(p.dil.prstenec / p.tisk.vrstva)}`, `kolečko / prstenec po ${fmt(p.tisk.vrstva, 2)} mm`,
      Math.abs(p.dil.kolecko / p.tisk.vrstva - Math.round(p.dil.kolecko / p.tisk.vrstva)) > 0.05 ? 'mez-t' : '');
    $('vTisk').innerHTML = h;
  }

  /* ---------- obrazec: vrstvy a simulace ---------- */
  const aktivniVrstva = () => p.sim.vrstvy[p.sim.aktivni];
  function simData(v) {
    const kl = JSON.stringify([v.pevny, v.kolecko, v.otvor, v.posun, p.ozubeni, p.otvory, p.dil.kolecko, p.draha]);
    let x = simCache.get(kl);
    if (!x) {
      const r = SPK_OBR.priprav(p, v);
      x = { r, b: r.chyba ? null : SPK_OBR.body(r, 200000) };
      if (simCache.size > 40) simCache.clear();
      simCache.set(kl, x);
    }
    return x;
  }
  /** Možnosti pevného dílu: díly sady + obvyklé prstence. */
  function moznostiPevneho() {
    const m = new Map();
    for (const d of o.dily) {
      if (d.druh === 'prstenec') { m.set('R' + d.vnitrni, `Prstenec ${d.vnitrni} – uvnitř`); if (d.vnejsi) m.set('V' + d.vnejsi, `Prstenec ${d.vnejsi} – zvenku`); }
      if (d.druh === 'draha') { const g = d.roz.g; if (g.vnitrni) m.set('D', `Dráha – uvnitř (${g.vnitrni.N} z)`); if (g.vnejsi) m.set('DV', `${g.tvar === 'tyc' ? 'Tyč' : 'Dráha'} – zvenku (${g.vnejsi.N} z)`); }
      if (d.druh === 'kalibrace') m.set('R' + p.kalibrace.zuby, `Prstenec ${p.kalibrace.zuby} – uvnitř (výsek)`);
    }
    for (const d of o.dily) if (d.druh === 'kolecko') m.set('V' + d.zuby, m.get('V' + d.zuby) || `Kolečko ${d.zuby} – zvenku`);
    for (const k of ['R96', 'R105', 'V144', 'V150']) if (!m.has(k)) m.set(k, `${k[0] === 'R' ? 'Prstenec ' + k.slice(1) + ' – uvnitř' : k.slice(1) + ' zubů – zvenku'} (mimo sadu)`);
    for (const v of p.sim.vrstvy) if (!m.has(v.pevny)) m.set(v.pevny, `${v.pevny === 'D' ? 'Dráha – uvnitř' : v.pevny === 'DV' ? 'Dráha – zvenku' : v.pevny[0] === 'R' ? 'Prstenec ' + v.pevny.slice(1) + ' – uvnitř' : v.pevny.slice(1) + ' zubů – zvenku'} (mimo sadu)`);
    return Object.fromEntries(m);
  }
  function moznostiKolecek() {
    const z = new Set(o.dily.filter(d => d.druh === 'kolecko').map(d => d.zuby));
    const obvykle = [24, 30, 32, 36, 40, 42, 45, 48, 50, 52, 56, 60, 63, 64, 72, 75, 80, 84];
    const m = {};
    for (const x of [...z].sort((a, b) => a - b)) m[x] = `${x} zubů`;
    for (const x of obvykle.concat(p.sim.vrstvy.map(v => v.kolecko))) if (!z.has(x)) m[x] = `${x} zubů (mimo sadu)`;
    return Object.fromEntries(Object.entries(m).sort((a, b) => Number(a[0]) - Number(b[0])));
  }
  function vypisObrazec() {
    const v = aktivniVrstva();
    $('vrstvy').innerHTML = p.sim.vrstvy.map((x, i) => `<button type="button" data-vrstva="${i}" aria-pressed="${i === p.sim.aktivni}" class="${x.skryta ? 'skryta' : ''}" title="Vrstva ${i + 1}"><i style="background:${esc(x.barva)}"></i>${i + 1}: ${esc(x.pevny)} × ${x.kolecko} / ${x.otvor}</button>`).join('');
    moznosti($('vPevny'), moznostiPevneho()); $('vPevny').value = v.pevny;
    moznosti($('vKolecko'), moznostiKolecek()); $('vKolecko').value = String(v.kolecko);
    const ot = SPK.otvoryKolecka(p, v.kolecko);
    moznosti($('vOtvor'), Object.fromEntries(ot.map((q, i) => [i + 1, `${i + 1} – ${fmt(q.d, 1)} mm od středu`])));
    $('vOtvor').value = String(Math.min(v.otvor, ot.length || 1));
    if (document.activeElement !== $('vPosun')) $('vPosun').value = String(v.posun);
    $('vBarva').value = v.barva;
    $('vOdebrat').disabled = p.sim.vrstvy.length < 2;
    $('vPridat').disabled = p.sim.vrstvy.length >= 8;
    const sd = simData(v);
    $('souhrnVrstvy').innerHTML = sd.r.chyba ? `<span class="chyba-t">${esc(sd.r.chyba)}</span>`
      : `<b>${sd.r.cipu}</b> cípů · <b>${sd.r.obehu}</b> ${sd.r.obehu === 1 ? 'oběh' : sd.r.obehu < 5 ? 'oběhy' : 'oběhů'} kolem · čára <b>${fmt(sd.b.delka / 1000, 2)} m</b> · obrazec Ø <b>${fmt(2 * sd.b.rMax, 0)}</b> mm · otvor ${sd.r.otvorCislo} ve vzdálenosti ${fmt(sd.r.otvor.d, 1)} mm`;
    if (stavZobr.rezim === 'obrazec') kresliObrazec();
  }
  const zmenVrstvu = (f, sl) => app.zmen(q => f(q.sim.vrstvy[q.sim.aktivni], q), sl);
  $('vrstvy').addEventListener('click', e => {
    const b = e.target.closest('[data-vrstva]'); if (!b) return;
    const i = Number(b.dataset.vrstva);
    if (i === app.p.sim.aktivni) return;
    app.zmen(q => { q.sim.aktivni = i; });
  });
  $('vPevny').addEventListener('change', e => zmenVrstvu(v => { v.pevny = e.target.value; }));
  $('vKolecko').addEventListener('change', e => zmenVrstvu(v => { v.kolecko = Number(e.target.value); }));
  $('vOtvor').addEventListener('change', e => zmenVrstvu(v => { v.otvor = Number(e.target.value); }));
  $('vPosun').addEventListener('change', e => { const n = Math.round(G3D.ctiCislo(e.target.value)); if (Number.isFinite(n)) zmenVrstvu(v => { v.posun = Math.max(0, n); }); else e.target.value = String(aktivniVrstva().posun); });
  $('vBarva').addEventListener('input', e => zmenVrstvu(v => { v.barva = e.target.value; }, 'barva'));
  function pridatVrstvu() {
    if (app.p.sim.vrstvy.length >= 8) return;
    app.zmen(q => {
      const a = q.sim.vrstvy[q.sim.aktivni], ot = SPK.otvoryKolecka(q, a.kolecko).length;
      const n = SPK.normalizujVrstvu(Object.assign({}, a, { otvor: a.otvor < ot ? a.otvor + 2 : 1, barva: SPK.BARVY[q.sim.vrstvy.length % SPK.BARVY.length], skryta: false }), q.sim.vrstvy.length);
      if (n.otvor > ot) n.otvor = Math.max(1, ot);
      q.sim.vrstvy.push(n); q.sim.aktivni = q.sim.vrstvy.length - 1;
    });
  }
  $('vPridat').addEventListener('click', pridatVrstvu);
  $('btnPridatVrstvu').addEventListener('click', () => { pridatVrstvu(); TrubkyGui.otevriZalozku('obrazec'); nastavRezim('obrazec'); });
  $('vOdebrat').addEventListener('click', () => app.zmen(q => { if (q.sim.vrstvy.length > 1) { q.sim.vrstvy.splice(q.sim.aktivni, 1); q.sim.aktivni = Math.min(q.sim.aktivni, q.sim.vrstvy.length - 1); } }));
  $('vSkryt').addEventListener('click', () => zmenVrstvu(v => { v.skryta = !v.skryta; }));

  /* ---------- výpočty ---------- */
  function vypisVypocty() {
    const Z = o.Z, rad = [];
    let celkem = 0;
    p.sim.vrstvy.forEach((v, i) => {
      const sd = simData(v), r = sd.r;
      if (r.chyba) { rad.push(`<tr><td>${i + 1}</td><td>${esc(r.f ? r.f.nazev : v.pevny)}</td><td class="c">${v.kolecko}</td><td colspan="7" class="chyba-t">${esc(r.chyba)}</td></tr>`); return; }
      if (!v.skryta) celkem += sd.b.delka;
      const g = r.nsd;
      rad.push(`<tr><td><i style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${esc(v.barva)}"></i> ${i + 1}${v.skryta ? ' (skrytá)' : ''}</td><td>${esc(r.f.nazev)}</td><td class="c">${v.kolecko}</td>`
        + `<td class="c">${r.otvorCislo} · ${fmt(r.otvor.d, 1)}</td><td class="c">${r.f.N}:${v.kolecko} = ${r.f.N / g}:${v.kolecko / g}</td><td class="c">${r.cipu}</td><td class="c">${r.obehu}</td>`
        + `<td class="c">${r.otacek}</td><td class="c">${fmt(sd.b.delka / 1000, 2)} m</td><td class="c">${fmt(2 * sd.b.rMin, 0)}–${fmt(2 * sd.b.rMax, 0)}</td></tr>`);
    });
    $('tabVypocty').innerHTML = '<thead><tr><th>Vrstva</th><th>Pevný díl</th><th class="c">Kolečko</th><th class="c">Otvor · mm</th><th class="c">Poměr zubů</th><th class="c">Cípů</th><th class="c">Oběhů</th><th class="c">Otáček kolečka</th><th class="c">Délka čáry</th><th class="c">Ø obrazce</th></tr></thead><tbody>' + rad.join('') + '</tbody>';
    const v = aktivniVrstva(), sd = simData(v);
    let h = '';
    if (!sd.r.chyba) {
      const r = sd.r, b = sd.b, A4 = 2 * b.rMax <= 190;
      h += box('Poměr zubů', `${r.f.N} : ${v.kolecko}`, `NSD ${r.nsd} → ${r.f.N / r.nsd} : ${v.kolecko / r.nsd}`);
      h += box('Cípů / smyček', String(r.cipu), 'N / NSD');
      h += box('Oběhů do uzavření', String(r.obehu), `kolem ${r.f.vne ? 'pevného dílu' : 'prstence'} · z / NSD`);
      h += box('Otáček kolečka', String(r.otacek), `(N ${r.f.vne ? '+' : '−'} z) / NSD`);
      h += box('Délka čáry', `${fmt(b.delka / 1000, 2)} m`, `valení ${fmt(r.sCelk / 1000, 2)} m`);
      h += box('Obrazec', `Ø ${fmt(2 * b.rMax, 0)} mm`, A4 ? 'vejde se na A4 1 : 1' : 'větší než A4', A4 ? 'ok-t' : 'mez-t');
      h += box('Poměr r / R', fmt(r.rw / r.f.R, 3), `otvor d / r = ${fmt(r.otvor.d / r.rw, 3)}`);
      h += box('Všechny vrstvy', `${fmt(celkem / 1000, 2)} m`, 'čáry viditelných vrstev');
    } else h = box('Aktivní vrstva', 'nejde', esc(sd.r.chyba), 'chyba-t');
    $('vVypocty').innerHTML = h;
    // kombinace sady
    const pev = Object.keys(moznostiPevneho()).filter(k => !/mimo sadu/.test(moznostiPevneho()[k]));
    const kol = o.dily.filter(d => d.druh === 'kolecko').map(d => d.zuby).sort((a, b) => a - b);
    if (!pev.length || !kol.length) { $('tabKombinace').innerHTML = '<tbody><tr><td class="nic">Kombinace se ukážou u sady s kolečky a prstenci.</td></tr></tbody>'; return; }
    $('tabKombinace').innerHTML = `<thead><tr><th>Pevný \\ kolečko</th>${kol.map(z => `<th class="k">${z}</th>`).join('')}</tr></thead><tbody>`
      + pev.map(k => {
        const f = SPK.pevnyDil(p, k);
        return `<tr><td>${esc(f.nazev)}</td>${kol.map(z => {
          if (!f.vne && f.oblouk - z < Z.minRozdil) return '<td class="k nic">–</td>';
          const g = SPK.nsd(f.N, z);
          return `<td class="k" title="${f.N / g} cípů, ${z / g} oběhů">${f.N / g}/${z / g}</td>`;
        }).join('')}</tr>`;
      }).join('') + '</tbody>';
  }

  /* ---------- 2D plátno obrazce a animace ---------- */
  const plat = $('obrazec');
  const anim = { bezi: false, vrstva: 0, s: 0, raf: 0 };
  function velikostPlatna() {
    const r = plat.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(10, Math.round(r.width * dpr)), h = Math.max(10, Math.round(r.height * dpr));
    if (plat.width !== w || plat.height !== h) { plat.width = w; plat.height = h; }
    return { w, h, dpr };
  }
  const viditelne = () => p.sim.vrstvy.map((v, i) => ({ v, i, sd: simData(v) })).filter(x => !x.v.skryta && !x.sd.r.chyba);
  function obalVrstev(vr, sDily) {
    const B = [Infinity, Infinity, -Infinity, -Infinity];
    for (const x of vr) {
      const b = x.sd.b.box; B[0] = Math.min(B[0], b[0]); B[1] = Math.min(B[1], b[1]); B[2] = Math.max(B[2], b[2]); B[3] = Math.max(B[3], b[3]);
      if (sDily) { const f = x.sd.r.f, R = f.R + o.Z.hf + 2 * (f.vne ? x.sd.r.rw : 0), Ls = f.Ls || 0; B[0] = Math.min(B[0], -Ls / 2 - R); B[2] = Math.max(B[2], Ls / 2 + R); B[1] = Math.min(B[1], -R); B[3] = Math.max(B[3], R); }
    }
    return B;
  }
  /** Kreslí obrazec do kontextu: papír, pevný díl a kolečko (volitelně), vrstvy do postupu animace. */
  function kresli(ctx, w, h, vol = {}) {
    const vr = viditelne(), dpr = vol.dpr || 1;
    ctx.save();
    ctx.fillStyle = vol.pozadi || '#ffffff'; ctx.fillRect(0, 0, w, h);
    if (!vr.length) { ctx.fillStyle = '#666'; ctx.font = `${14 * dpr}px sans-serif`; ctx.textAlign = 'center'; ctx.fillText('Žádná viditelná vrstva', w / 2, h / 2); ctx.restore(); return; }
    const sDily = vol.dily !== false, B = obalVrstev(vr, sDily), okraj = 16 * dpr;
    const m = Math.min((w - 2 * okraj) / (B[2] - B[0]), (h - 2 * okraj) / (B[3] - B[1]));
    const X = x => w / 2 + (x - (B[0] + B[2]) / 2) * m, Y = y => h / 2 - (y - (B[1] + B[3]) / 2) * m;
    const polygon = (pts, dx = 0, dy = 0, uhel = 0) => {
      const c = Math.cos(uhel), s = Math.sin(uhel);
      ctx.beginPath();
      pts.forEach(([x, y], i) => { const a = dx + c * x - s * y, b = dy + s * x + c * y; if (i) ctx.lineTo(X(a), Y(b)); else ctx.moveTo(X(a), Y(b)); });
      ctx.closePath();
    };
    const akt = vol.anim ? vr.find(x => x.i === anim.vrstva) : null;
    const ukaz = akt || vr.find(x => x.i === p.sim.aktivni) || vr[0];
    if (sDily) {      // pevné díly viditelných vrstev jako obrysy, aktivní výrazněji
      const kody = [...new Set(vr.map(x => x.v.pevny))].filter(k => k !== ukaz.v.pevny).concat([ukaz.v.pevny]);
      for (const k of kody) {
        const x = vr.find(q => q.v.pevny === k), akt2 = k === ukaz.v.pevny;
        ctx.lineWidth = 1 * dpr; ctx.strokeStyle = akt2 ? 'rgba(110,110,120,.6)' : 'rgba(140,140,150,.3)'; ctx.fillStyle = akt2 ? 'rgba(160,160,170,.10)' : 'rgba(160,160,170,.04)';
        polygon(SPK_OBR.obrysPevneho(p, x.sd.r.f)); ctx.fill(); ctx.stroke();
      }
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const x of vr) {
      const b = x.sd.b, n = b.n;
      let konec = n;
      if (vol.anim) { if (x.i > anim.vrstva) continue; if (x.i === anim.vrstva) konec = Math.min(n, Math.floor(anim.s / x.sd.r.sCelk * n)); }
      if (konec < 1) continue;
      ctx.strokeStyle = x.v.barva; ctx.lineWidth = Math.max(0.6 * dpr, (vol.tloustka || p.sim.tloustka) * m);
      ctx.beginPath(); ctx.moveTo(X(b.body[0]), Y(b.body[1]));
      for (let i = 1; i <= konec; i++) ctx.lineTo(X(b.body[2 * i]), Y(b.body[2 * i + 1]));
      ctx.stroke();
    }
    if (sDily && vol.kolecko !== false) {    // kolečko v aktuální poloze
      const r = ukaz.sd.r, s = vol.anim && akt ? anim.s : 0, q = SPK_OBR.poloha(r, s);
      ctx.lineWidth = 1 * dpr; ctx.strokeStyle = 'rgba(37,99,235,.75)'; ctx.fillStyle = 'rgba(37,99,235,.10)';
      polygon(SPK_OBR.obrysKolecka(p, r.zw), q.cx, q.cy, q.gama); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(37,99,235,.55)';
      for (const ot of r.otvory) { const c = Math.cos(q.gama), sn = Math.sin(q.gama); ctx.beginPath(); ctx.arc(X(q.cx + c * ot.x - sn * ot.y), Y(q.cy + sn * ot.x + c * ot.y), Math.max(1, o.otvor.r0 * m), 0, 2 * Math.PI); ctx.fill(); }
      ctx.fillStyle = ukaz.v.barva; ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.arc(X(q.x), Y(q.y), Math.max(2.5 * dpr, o.otvor.r1 * m), 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  function kresliObrazec() {
    if (stavZobr.rezim !== 'obrazec' || !p || !o) return;
    const { w, h, dpr } = velikostPlatna();
    kresli(plat.getContext('2d'), w, h, { dpr, anim: anim.bezi });
    const v = anim.bezi ? p.sim.vrstvy[anim.vrstva] : aktivniVrstva(), sd = simData(v);
    $('animInfo').textContent = anim.bezi ? `vrstva ${anim.vrstva + 1} · ${fmt(100 * anim.s / sd.r.sCelk, 0)} %` : (sd.r.chyba ? '' : `${sd.r.cipu} cípů · ${sd.r.obehu} oběhů`);
  }
  function krokAnimace() {
    if (!anim.bezi) return;
    const vr = viditelne(), x = vr.find(q => q.i === anim.vrstva);
    if (!x) { zastavAnimaci(); return; }
    anim.s += Number($('animRychlost').value) * 3 * (1 + x.sd.r.otvor.d / x.sd.r.rw);
    if (anim.s >= x.sd.r.sCelk) {
      const dalsi = vr.find(q => q.i > anim.vrstva);
      if (dalsi) { anim.vrstva = dalsi.i; anim.s = 0; } else { zastavAnimaci(); return; }
    }
    kresliObrazec();
    anim.raf = requestAnimationFrame(krokAnimace);
  }
  function spustAnimaci() {
    const vr = viditelne();
    if (!vr.length) { Dialog.info('Žádná viditelná vrstva bez chyby – není co animovat.'); return; }
    if (stavZobr.rezim !== 'obrazec') nastavRezim('obrazec');
    anim.bezi = true; anim.vrstva = vr[0].i; anim.s = 0;
    $('btnAnim').textContent = '⏸ Zastavit'; $('vAnim').textContent = '⏸ Zastavit';
    cancelAnimationFrame(anim.raf); anim.raf = requestAnimationFrame(krokAnimace);
  }
  function zastavAnimaci() {
    if (!anim.bezi) return;
    anim.bezi = false; cancelAnimationFrame(anim.raf);
    $('btnAnim').textContent = '▶ Animovat'; $('vAnim').textContent = '▶ Animovat';
    kresliObrazec();
  }
  const prepniAnimaci = () => (anim.bezi ? zastavAnimaci() : spustAnimaci());
  $('btnAnim').addEventListener('click', prepniAnimaci);
  $('vAnim').addEventListener('click', prepniAnimaci);
  $('btnAnimuj').addEventListener('click', prepniAnimaci);
  $('btnAnimHotovo').addEventListener('click', zastavAnimaci);
  new ResizeObserver(() => kresliObrazec()).observe($('canvas-container'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) zastavAnimaci(); });

  /* ---------- 3D náhled ---------- */
  const kusy = () => SPK.rozlozeni(model.dily, app.p.tisk.kusu, app.p.tisk.podlozka, app.p.tisk.vnorit);
  /** Díl pro záběr: ze sady, jinak postavený zvlášť (a zapamatovaný). */
  function dilZaberu(kod, spec) {
    if (zaberDily.has(kod)) return zaberDily.get(kod);
    let d = null;
    try { d = SPK.postav(wasm, p, { dily: [spec] }).dily[0]; } catch (e) { d = null; }
    zaberDily.set(kod, d);
    return d;
  }
  function pevnyZaberu(kod, f) {
    const z = Number(kod.slice(1));
    if (kod === 'D' || kod === 'DV') return model.dily.find(d => d.spec.druh === 'draha') || dilZaberu('draha', { druh: 'draha', jmeno: 'draha', nazev: 'Dráha (mimo sadu)' });
    if (kod[0] === 'R' && p.druh === 'kalibrace' && z === p.kalibrace.zuby) {      // výsek natočený zpět do souřadnic simulace
      const d = model.dily.find(x => x.kalibrace);
      if (d) { const a = -d.kalibrace.natoceni * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), P = new Float32Array(d.poz.length);
        for (let i = 0; i < P.length; i += 3) { P[i] = c * d.poz[i] - s * d.poz[i + 1]; P[i + 1] = s * d.poz[i] + c * d.poz[i + 1]; P[i + 2] = d.poz[i + 2]; }
        return Object.assign({}, d, { poz: P }); }
    }
    if (kod[0] === 'R') return model.dily.find(d => d.spec.druh === 'prstenec' && d.spec.vnitrni === z) || dilZaberu(kod, { druh: 'prstenec', vnitrni: z, vnejsi: 0, jmeno: 'prstenec_' + z, nazev: `Prstenec ${z} (mimo sadu)` });
    return model.dily.find(d => d.spec.druh === 'prstenec' && d.spec.vnejsi === z) || model.dily.find(d => d.spec.druh === 'kolecko' && d.spec.zuby === z)
      || dilZaberu(kod, { druh: 'kolecko', zuby: f.N, jmeno: 'kolecko_' + z, nazev: `Kolečko ${z} (mimo sadu)` });
  }
  function zaberSestava() {
    const v = aktivniVrstva(), sd = simData(v), r = sd.r;
    if (!r.f) return { dily: [], cary: [] };
    const pev = pevnyZaberu(v.pevny, r.f);
    if (r.chyba) return { dily: pev ? [pev] : [], cary: [] };
    const kol = model.dily.find(d => d.spec.druh === 'kolecko' && d.spec.zuby === v.kolecko) || dilZaberu('K' + v.kolecko, { druh: 'kolecko', zuby: v.kolecko, jmeno: 'kolecko_' + v.kolecko, nazev: `Kolečko ${v.kolecko}` });
    const dily = pev ? [pev] : [];
    if (kol) {
      const q = SPK_OBR.poloha(r, 0), c = Math.cos(q.gama), s = Math.sin(q.gama), P = new Float32Array(kol.poz.length);
      for (let i = 0; i < P.length; i += 3) { const x = kol.poz[i], y = kol.poz[i + 1]; P[i] = q.cx + c * x - s * y; P[i + 1] = q.cy + s * x + c * y; P[i + 2] = kol.poz[i + 2] + 0.02; }
      dily.push(Object.assign({}, kol, { poz: P, barva: '#4F86D9' }));
    }
    const cary = stavZobr.cary ? viditelne().filter(x => x.v.pevny === v.pevny).map(x => ({ body: SPK_OBR.prorid(x.sd.b.body, 0.25), barva: x.v.barva, z: 0.02 })) : [];
    return { dily, cary };
  }
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    const obr = stavZobr.rezim === 'obrazec';
    $('canvas-container').classList.toggle('rezim-obrazec', obr);
    plat.hidden = !obr; $('animOvl').hidden = !obr; $('tip3d').hidden = obr;
    $('platno').style.visibility = obr ? 'hidden' : '';
    if (obr) { $('legPrevisy').hidden = true; kresliObrazec(); return; }
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim;
    if (r === 'tisk') nahled.nastav(kusy(), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'zaber') { const z = zaberSestava(); nahled.nastav(z.dily, { novyPohled, cary: z.cary }); }
    else nahled.nastav(G3D.tiskoveRozlozeni(model.dily, 1, 8, Math.max(260, p.tisk.podlozka)), { novyPohled });
    $('legPrevisy').hidden = !(r === 'tisk' && nahled.stav.previsy);
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    if (r !== 'obrazec') zastavAnimaci();
    stavZobr.rezim = r;
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r && r !== 'obrazec');
    if (model) vypisVysledky();
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));
  document.querySelector('[data-zalozka="obrazec"]').addEventListener('click', () => { if (stavZobr.rezim !== 'obrazec' && stavZobr.rezim !== 'zaber') nastavRezim('obrazec'); });
  $('btnObrazecZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('obrazec'); nastavRezim('obrazec'); });

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_spirograf_kolecka_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of SPK.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => {
        const q = SPK.predvolba(v.id);
        for (const k of PRENOS) q[k] = SPK.kopie(app.p[k]);
        if (v.p.otvory) Object.assign(q.otvory, v.p.otvory);
        if (v.p.upevneni) Object.assign(q.upevneni, v.p.upevneni);
        app.nahrad(SPK.normalizuj(q).p);
        nahled.pohled('iso');
      });
      $('seznamPredvoleb').appendChild(b);
    }
  }

  /* ---------- export ---------- */
  function lzeExport() {
    if (!model) { Dialog.chyba(chybaStavby || 'Geometrické jádro se ještě načítá.'); return false; }
    return true;
  }
  function exportVse(co) {
    if (!lzeExport()) return;
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'spirograf - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Spirograf'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2) return;
    for (const d of model.dily) {
      for (const [pr, typ] of [['stl', 'model/stl'], ['3mf', 'model/3mf']]) {
        const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
        b.innerHTML = `⬇ ${pr.toUpperCase()} – ${esc(d.nazev)}<span class="pozn">jen tento díl</span>`;
        b.addEventListener('click', () => {
          const k = G3D.tiskoveRozlozeni([d], app.p.tisk.kusu, 6, app.p.tisk.podlozka);
          app.stahni(pr === 'stl' ? KRAB.stlBinarni(k, 'spirograf - ' + d.jmeno) : KRAB.soubor3mf(k, d.nazev), app.jmeno('_' + d.jmeno + '.' + pr), typ);
        });
        el.appendChild(b);
      }
    }
  }
  $('btnKalibrace').addEventListener('click', () => {
    if (!lzeExport()) return;
    try {
      const q = SPK.kopie(app.p); q.druh = 'kalibrace';
      const m = SPK.postav(wasm, q);
      app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(m.dily, 1, 6, 220), 'spirograf - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
    } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); }
  });

  /* ---------- export obrazce ---------- */
  let pismoSlib = null;
  function nactiPismo() {
    if (window.FONTY_JS && window.FONTY_JS['LiberationSans-Regular.ttf']) return Promise.resolve(window.FONTY_JS['LiberationSans-Regular.ttf']);
    if (pismoSlib) return pismoSlib;
    pismoSlib = new Promise(ok => {
      const s = document.createElement('script'); s.src = 'stitky_panely/fonty/LiberationSans-Regular.ttf.js';
      s.onload = () => ok((window.FONTY_JS || {})['LiberationSans-Regular.ttf'] || null);
      s.onerror = () => { pismoSlib = null; ok(null); };
      document.head.appendChild(s);
    });
    return pismoSlib;
  }
  const datum = () => { const d = new Date(); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`; };
  function vrstvyKExportu() {
    const vr = viditelne();
    if (!vr.length) { Dialog.chyba('Žádná viditelná vrstva bez chyby.'); return null; }
    return vr.map(x => ({ body: x.sd.b.body, box: x.sd.b.box, barva: x.v.barva,
      popis: `${x.i + 1}: ${x.sd.r.f.nazev} × kolečko ${x.v.kolecko}, otvor ${x.sd.r.otvorCislo} (${fmt(x.sd.r.otvor.d, 1)} mm)${x.v.posun ? `, posun ${x.v.posun} z` : ''} – ${x.sd.r.cipu} cípů, ${x.sd.r.obehu} oběhů` }));
  }
  function obrSvg() { const v = vrstvyKExportu(); if (v) app.stahni(SPK_OBR.svg(v, { tloustka: app.p.sim.tloustka, pozadi: '#ffffff' }), app.jmeno('_obrazec.svg'), 'image/svg+xml'); }
  function obrPng() {
    const vr = viditelne(); if (!vr.length) { Dialog.chyba('Žádná viditelná vrstva bez chyby.'); return; }
    const B = obalVrstev(vr, false), k = 2400 / Math.max(B[2] - B[0], B[3] - B[1]);
    const c = document.createElement('canvas'); c.width = Math.round((B[2] - B[0]) * k + 64); c.height = Math.round((B[3] - B[1]) * k + 64);
    kresli(c.getContext('2d'), c.width, c.height, { dily: false, dpr: 2 });
    c.toBlob(b => app.stahni(b, app.jmeno('_obrazec.png'), 'image/png'), 'image/png');
  }
  async function obrPdf() {
    const v = vrstvyKExportu(); if (!v) return;
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = SPK_OBR.pdf(window.jspdf.jsPDF, v, { pismo, nazev: `${app.p.nazev || 'Spirograf'} – obrazec`, tloustka: app.p.sim.tloustka });
      app.stahni(doc.output('blob'), app.jmeno('_obrazec.pdf'), 'application/pdf');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  $('btnObrSvg').addEventListener('click', obrSvg); $('vSvg').addEventListener('click', obrSvg);
  $('btnObrPng').addEventListener('click', obrPng); $('vPng').addEventListener('click', obrPng);
  $('btnObrPdf').addEventListener('click', obrPdf); $('vPdf').addEventListener('click', obrPdf);

  /* ---------- kusovník ---------- */
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; return; }
    const r = SPK.kusovnik(p, model);
    $('kusovnik').innerHTML = '<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Zubů</th><th class="c">Hmotnost</th><th>Pozn.</th></tr></thead><tbody>'
      + r.map(x => `<tr class="${x.druh}"><td>${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${esc(x.zuby)}</td><td class="c">${x.g ? fmt(x.g, 1) + ' g' : ''}</td><td>${esc(x.pozn)}</td></tr>`).join('')
      + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl, 🛒 = nakupovaná položka. Každý díl jde stáhnout zvlášť (Soubor → STL / 3MF – díl).</p>';
  }

  /* ---------- výkres ---------- */
  function kresliVykres() { $('vykresNahled').innerHTML = model ? SPK_OBR.svgVykres(model, app.p, { datum: datum() }) : '<p class="napoveda">Výkres se ukáže po sestavení modelu.</p>'; }
  async function vykresPdf() {
    if (!lzeExport()) return;
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = SPK_OBR.pdfVykres(window.jspdf.jsPDF, model, app.p, { pismo, nazev: app.p.nazev || 'Spirograf', datum: datum() });
      app.stahni(doc.output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const vykresSvg = () => { if (lzeExport()) app.stahni(SPK_OBR.svgVykres(model, app.p, { datum: datum() }), app.jmeno('_vykres.svg'), 'image/svg+xml'); };
  $('btnVykresPdf').addEventListener('click', vykresPdf); $('btnVykresPdf2').addEventListener('click', vykresPdf);
  $('btnVykresSvg').addEventListener('click', vykresSvg); $('btnVykresSvg2').addEventListener('click', vykresSvg);
  $('btnVykresZobraz').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => setTimeout(kresliVykres, 0));

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && stavZobr.rezim === 'tisk'); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tCary', h => { stavZobr.cary = h; if (stavZobr.rezim === 'zaber') zobraz(false); }, true);
  app.prepinac('tTisk', h => {
    if (h) stavZobr.rezim = 'tisk';
    else if (stavZobr.rezim === 'tisk') stavZobr.rezim = 'dily';
    zobraz(true);
    if (model) vypisVysledky();
  });

  /* ---------- start ---------- */
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; prepocitej(); },
    },
  });
  window.SPK_UI = { get p() { return app.p; }, get model() { return model; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim, spustAnimaci, zastavAnimaci, anim };
})();
