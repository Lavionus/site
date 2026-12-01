/* Kombinační zámky: ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro zámky zvláštní: druh, kombinace po kotoučích, simulace otáčení a otevření, výsledky, bezpečnost a vůle,
   kusovník a postup sestavení, export, sdílení se skrytou kombinací).
   Režimy náhledu: sestava (kotouči lze otáčet, 🔓 Otevřít), rozložená (díly v ose), tisk (na podložce). */
/* global KZ, KZ_SYMBOLY, KZ_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = KZ.fmt, N = KZ.NAZVY, SYM = KZ_SYMBOLY;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, g, wasm = null, model = null, chybaStavby = '', chybaJadra = '', klicModelu = '';
  const stavZobr = { rezim: 'sestava' };
  const sim = { polohy: [], uhly: [], cil: [], t: 0, theta: 0, otevreno: false, anim: 0, zprava: '', klic: '' };
  const nahled = KZ_NAHLED.vytvorNahled($('platno'));

  // sdílení se skrytou kombinací: zachytit klik dřív než gen3d/aplikace.js (fáze capture na window)
  window.addEventListener('click', async e => {
    const b = e.target && e.target.closest && e.target.closest('#btnSdilet');
    if (!b || !app.p.kombinace.skryt) return;
    e.stopPropagation(); e.preventDefault();
    TrubkyGui.zavriNabidky && TrubkyGui.zavriNabidky();
    try {
      const q = KZ.kopie(app.p); q.kombinace.kod = KZ.nahodnyKod(q);
      const odkaz = location.href.split('#')[0] + '#p=' + await G3D.zakoduj(q);
      try { navigator.clipboard.writeText(odkaz).catch(() => {}); } catch (er) { /* schránka nedostupná */ }
      await Dialog.zeptej('Odkaz bez vaší kombinace – ve sdíleném návrhu je náhodná (zkopírováno do schránky, pokud to prohlížeč dovolil):', odkaz);
    } catch (er) { Dialog.chyba('Odkaz se nepodařilo vytvořit: ' + (er && er.message || er)); }
  }, true);

  const app = G3D.aplikace({
    typ: 'kombinacni_zamky', nazev: 'Kombinační zámky', klic: 'webapp_kombinacni_zamky', soubor: 'zamek',
    normalizuj: KZ.normalizuj, vychozi: () => KZ.predvolba('kryptex5'),
    ulozProjekt: KZ.ulozProjekt, nactiProjekt: KZ.nactiProjekt, popis: KZ.popis,
    vezmi: KZ.vezmi, poloz: KZ.poloz,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(),
    pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(), app.p.nazev || 'Zámek'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', o: 'btnOtevrit' },
    nahodny: q => { const x = KZ.kopie(q); x.kombinace.kod = KZ.nahodnyKod(x); return x; },
    cilPole: c => (/^kombinace\.kod/.test(c) ? $('kombinace').querySelector('select') : null),
    diry: true,
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- nabídky formuláře ---------- */
  function moznosti(sel, obj) {
    const h = sel.value;
    sel.innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
    if (h && obj[h] !== undefined) sel.value = h;
  }
  moznosti($('f_ks'), Object.fromEntries(Object.entries(SYM.SADY).map(([k, v]) => [k, `${v.nazev} (nejvýš ${v.max})`])));
  moznosti($('f_kpr'), N.provedeni);
  moznosti($('f_st'), N.symboly);
  moznosti($('f_material'), Object.fromEntries(Object.entries(KZ.MATERIALY).map(([k, m]) => [k, m.nazev])));

  // druh = dlaždice: zámek z první předvolby druhu, vůle (pokud je předvolba nemění) a tisk zůstávají
  const PRVNI = { kryptex: 'kryptex5', visaci: 'visaci4', krabicka: 'krabicka3', detsky: 'detsky', kalibrace: 'kalibrace' };
  function prepniNa(id) {
    const pv = KZ.PREDVOLBY.find(x => x.id === id), q = KZ.predvolba(id);
    q.tisk = KZ.kopie(app.p.tisk); q.diry = app.p.diry;
    if (!(pv && pv.p.mech)) q.mech = KZ.kopie(app.p.mech);
    app.nahrad(KZ.normalizuj(q).p);
  }
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.dlazdice !== app.p.druh) { prepniNa(PRVNI[b.dataset.dlazdice]); nahled.pohled('iso'); }
  }));

  /* ---------- kombinace po kotoučích ---------- */
  let klicKomb = '';
  function kombinacePole() {
    const K = p.kotouce, n = K.pocet, kl = `${n}|${K.pozic}|${K.sada}`;
    if (kl !== klicKomb) {
      klicKomb = kl;
      const moz = Array.from({ length: K.pozic }, (_, i) => `<option value="${i}">${esc(SYM.znak(K.sada, i))}${K.sada === 'obrazky' ? ' ' + esc(SYM.popisek(K.sada, i)) : ''}</option>`).join('');
      $('kombinace').innerHTML = Array.from({ length: n }, (_, k) => `<div><label for="komb${k}">${k + 1}. kotouč</label><select id="komb${k}" data-k="${k}" data-typ="vlastni" aria-label="Symbol kombinace na ${k + 1}. kotouči">${moz}</select></div>`).join('');
    }
    p.kombinace.kod.forEach((c, k) => { const s = $('komb' + k); if (s) s.value = String(c); });
    $('kombTextPole').hidden = K.sada === 'obrazky';
    if (document.activeElement !== $('kombText')) $('kombText').value = K.sada === 'obrazky' ? '' : KZ.kodText(p);
  }
  $('kombinace').addEventListener('change', e => {
    const s = e.target.closest('select[data-k]'); if (!s) return;
    const k = Number(s.dataset.k), v = Number(s.value);
    app.zmen(q => { q.kombinace.kod[k] = v; });
  });
  $('kombText').addEventListener('change', e => {
    const kod = KZ.kodZTextu(app.p.kotouce.sada, e.target.value).filter(x => x < app.p.kotouce.pozic);
    if (kod.length !== app.p.kotouce.pocet) {
      Dialog.info(`Kombinace musí mít ${app.p.kotouce.pocet} ${app.p.kotouce.sada === 'cislice' ? 'číslic' : 'písmen'} z prvních ${app.p.kotouce.pozic} symbolů sady (${KZ.kodText(app.p, Array.from({ length: app.p.kotouce.pozic }, (_, i) => i))}).`);
      e.target.value = KZ.kodText(app.p); return;
    }
    app.zmen(q => { q.kombinace.kod = kod; });
  });
  $('btnKombNahoda').addEventListener('click', () => app.zmen(q => { q.kombinace.kod = KZ.nahodnyKod(q); }));
  $('btnKombNastav').addEventListener('click', () => { nastavRezim('sestava'); nastavNaKombinaci(); });

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    document.querySelectorAll('[data-druh],[data-nekal]').forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.druh && !seznam(d.druh).includes(p.druh)) vid = false;
      if (d.nekal && p.druh === 'kalibrace') vid = false;
      el.hidden = !vid;
    });
    g = KZ.odvozene(p);
    kombinacePole();
    const sada = SYM.SADY[p.kotouce.sada];
    $('napKotouce').innerHTML = `<span>Lemec ${fmt(g.tl, 1)} mm, kanál ${fmt(g.kanal, 1)} mm, otvor Ø ${fmt(2 * g.Rb, 2)} na ose Ø ${fmt(2 * g.Ra, 2)} mm.</span> `
      + `<span>${esc(sada.nazev)}: nejvýš ${sada.max} pozic.</span>`
      + (g.prest ? ' <span>Přestavitelný kotouč: vnitřní kroužek do vnějšího na zuby spojky.</span>' : '');
    if (g.typ === 'kryptex') $('napKryptex').textContent = `Tajný prostor Ø ${fmt(2 * g.Rsec, 1)} × ${fmt(g.z.vicko0 - g.z.f, 0)} mm; pouzdro se vytáhne o ${fmt(g.zdvih, 0)} mm, pak je volné.`;
    if (g.typ === 'visaci') $('napVisaci').textContent = `Třmen se zvedne o ${fmt(g.zdvih, 1)} mm (krátké rameno je zasunuté ${fmt(g.zapust, 1)} mm) a otočí se kolem dlouhého ramene.`;
    if (g.typ === 'krabicka') $('napKrabicka').textContent = `Závora se zvedne o ${fmt(g.zdvih, 1)} mm a vyjede z protikusu (zasunutá ${fmt(g.zapust, 1)} mm). Klínek pod knoflíkem drží závoru proti otočení.`;
    if (g.typ === 'kalibrace') $('napKalibrace').textContent = `Stupně hřídele zdola: vůle ${Array.from({ length: p.kalibrace.stupnu }, (_, i) => fmt(Math.max(0.02, g.c + (i - 1) * p.kalibrace.krok), 2)).join(' / ')} mm (1 až ${p.kalibrace.stupnu} teček). Kotouč má průměr ${fmt(p.kotouce.prumer, 0)} mm jako kryptex téhož průměru.`;
    $('napVule').textContent = `Otvor lemce Ø ${fmt(2 * g.Rb, 2)} mm na osu Ø ${fmt(2 * g.Ra, 2)} mm; zářez ${fmt(g.wn, 2)} mm na výstupek ${fmt(g.wp, 2)} mm.`;
    $('napMech').textContent = g.df > 0 ? `${g.P} drážek po ${fmt(g.roztecDrazek, 2)} mm; hrbolek zapadá ${fmt(Math.max(0, g.df - 0.15), 2)} mm, pero ${fmt(g.tPero, 2)} mm se ohne o ${fmt(g.pomerneProdl * 100, 1)} %.`
      : 'Bez aretace – kotouče se točí volně a necvakají.';
  }

  /* ---------- přepočet ---------- */
  const klicGeometrie = q => JSON.stringify([q.druh, q.kotouce, q.kombinace.kod, q.symboly, q.mech, q.kryptex, q.visaci, q.krabicka, q.kalibrace, q.diry]);
  function prepocitej() {
    p = app.p; g = KZ.odvozene(p);
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = KZ.kontroly(p);
    chybaStavby = chybaJadra;
    const chyby = H.some(h => h.uroven === 'chyba');
    const kl = klicGeometrie(p);
    if (kl !== klicModelu) model = null;
    if (wasm && !chyby) {
      try {
        if (!model) { model = KZ.postav(wasm, p); klicModelu = kl; }
        H = H.concat(KZ.kontrolyModelu(p, model));
      } catch (e) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (wasm) { model = null; klicModelu = ''; chybaStavby = 'Model nelze sestavit – opravte chybu v záložce Kontrola.'; }
    if (model) g = model.g;
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    pripravSimulaci();
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxZamek', 'boxMechanika'] });
    souhrny();
    vypisVysledky();
    vypisBezpecnost();
    vypisTisk();
    vypisKusovnik();
    exportDilu();
  }
  function souhrny() {
    const K = p.kotouce;
    TrubkyGui.souhrn('sKotouce', `${g.N} × ${g.P} · Ø ${fmt(K.prumer, 0)}`, true);
    TrubkyGui.souhrn('sKombinace', KZ.kodText(p), true);
    TrubkyGui.souhrn('sSymboly', `${p.symboly.typ === 'razene' ? 'ražené' : 'vystouplé'} ${fmt(g.symVyska, 1)} mm`, true);
    if (g.typ === 'kryptex') TrubkyGui.souhrn('sKryptex', `Ø ${fmt(2 * g.Rsec, 0)} × ${fmt(g.z.vicko0 - g.z.f, 0)}`, true);
    TrubkyGui.souhrn('sVisaci', `Ø ${fmt(p.visaci.prumer, 1)} · ${fmt(p.visaci.vyska, 0)} mm`, true);
    TrubkyGui.souhrn('sKrabicka', `Ø ${fmt(p.krabicka.prumer, 1)}${p.krabicka.usi ? ' · uši' : ''}`, true);
    TrubkyGui.souhrn('sKalibrace', `${p.kalibrace.stupnu} × ${fmt(p.kalibrace.krok, 2)} mm`, true);
    TrubkyGui.souhrn('sVule', `${fmt(p.mech.vule, 2)} / ${fmt(p.mech.vuleCepu, 2)}`, true);
    TrubkyGui.souhrn('sMech', `${fmt(p.mech.cep, 1)} · ${p.mech.aretace > 0 ? fmt(p.mech.aretace, 1) : 'bez'}`, true);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  const unikatni = () => { const v = new Set(); return model.dily.filter(d => (v.has(d.poz) ? false : v.add(d.poz))); };
  function vypisVysledky() {
    const el = $('vVysledky'), tab = $('tabDily');
    if (!model) { el.innerHTML = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', chybaStavby); tab.innerHTML = ''; $('vSit').innerHTML = ''; karta(); return; }
    const mat = KZ.MATERIALY[p.tisk.material], dily = model.dily, ks = p.tisk.kusu;
    const V = dily.reduce((s, d) => s + d.objem, 0) * ks;
    const od = G3D.odhadTisku(V, mat.hustota, { dilu: dily.length * ks });
    const B = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const s of model.sestava) { const b = G3D.obal(s.poz); for (let i = 0; i < 3; i++) { B[i] = Math.min(B[i], b[i]); B[i + 3] = Math.max(B[i + 3], b[i + 3]); } }
    let h = box('Druh', esc(N.druh[p.druh]), g.prest ? 'přestavitelná kombinace' : g.typ === 'kalibrace' ? 'vůle a cvakání' : 'pevná kombinace');
    h += box('Dílů k tisku', String(dily.length * ks), ks > 1 ? `${ks} sady po ${dily.length}` : `${unikatni().length} různých`);
    h += box('Sestava', `${fmt(B[3] - B[0], 0)} × ${fmt(B[4] - B[1], 0)} × ${fmt(B[5] - B[2], 0)}`, 'mm (zamčeno)');
    if (g.typ === 'kryptex') h += box('Tajný prostor', `Ø ${fmt(2 * g.Rsec, 1)} × ${fmt(g.z.vicko0 - g.z.f, 0)}`, `mm · ${fmt(Math.PI * g.Rsec * g.Rsec * (g.z.vicko0 - g.z.f) / 1000, 0)} cm³`);
    if (g.typ !== 'kalibrace') {
      h += box('Kombinací', fmtVelke(g.kombinaci), `${g.P}^${g.N} · ${fmt(g.N * Math.log2(g.P), 1)} bitu`);
      h += box('Zdvih', `${fmt(g.zdvih, 1)} mm`, g.typ === 'kryptex' ? 'pak je pouzdro volné' : 'do otevření');
    }
    h += box('Objem', `${fmt(V / 1000, 1)} cm³`, 'plné díly');
    h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, mat.nazev);
    h += box('Filament', `${fmt(od.metru, 2)} m`, 'průměr 1,75 mm');
    h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad');
    el.innerHTML = h;
    const skup = new Map();
    for (const d of dily) { const x = skup.get(d.poz); if (x) x.ks++; else skup.set(d.poz, { d, ks: 1 }); }
    tab.innerHTML = '<thead><tr><th>Díl</th><th class="c">Kusů</th><th class="c">Rozměr v tisku</th><th class="c">Objem</th><th class="c">Hmotnost</th></tr></thead><tbody>'
      + [...skup.values()].map(({ d, ks: n }) => { const b = G3D.obal(d.poz);
        return `<tr><td>${esc(n > 1 ? d.nazev.replace(/^Kotouč \d+/, 'Kotouč') : d.nazev)}</td><td class="c">${n * ks}</td><td class="c">${fmt(b[3] - b[0], 0)} × ${fmt(b[4] - b[1], 0)} × ${fmt(b[5] - b[2], 1)}</td><td class="c">${fmt(d.objem / 1000, 1)} cm³</td><td class="c">${fmt(d.objem * mat.hustota / 1000, 1)} g</td></tr>`; }).join('') + '</tbody>';
    $('vSit').innerHTML = unikatni().map(d => {
      const c = KRAB.kontrolaSite(d.poz, d.idx), r = G3D.rozborTisku(d, p.tisk.uhel), ok = c.uzavrena && d.teles === 1;
      return box(esc(d.nazev), ok ? '✔ těsná' : '✖ netěsná', `${c.trojuhelniku} trojúhelníků · převisy ${fmt(r.previs, 0)} mm²`, ok && r.previs <= 3 ? 'ok-t' : 'chyba-t');
    }).join('') + box('Stavba', `${model.cas} ms`, 'manifold-3d');
    karta();
  }
  const fmtVelke = x => (x >= 1e6 ? `${fmt(x / 1e6, x >= 1e8 ? 0 : 1)} mil.` : Math.round(x).toLocaleString('cs-CZ'));
  function vypisBezpecnost() {
    const r = G3D.ctiCislo($('bRychlost').value), rych = Number.isFinite(r) && r > 0 ? r : 0.5;
    const v = KZ.vypocty(p, g, rych);
    if (g.typ === 'kalibrace') { $('vBezpecnost').innerHTML = box('Kalibrační vzorek', 'bez kombinace', 'ověřuje vůli a cvakání'); $('tabHruba').innerHTML = ''; }
    else {
      let h = box('Kombinací', fmtVelke(v.kombinaci), `${g.P} pozic na ${g.N} kotoučích`);
      h += box('Entropie', `${fmt(v.bity, 1)} bitu`, `jako PIN o ${fmt(v.bity / Math.log2(10), 1)} číslicích`);
      h += box('Hrubá síla – průměr', KZ.trvani(v.prumerSek), `při ${fmt(rych, 2)} pokusu/s`);
      h += box('Hrubá síla – nejhůř', KZ.trvani(v.maxSek), 'projít všechny');
      h += box('Otevření citem', `≤ ${v.citem} pokusů`, 'kotouč po kotouči (N × P)', 'mez-t');
      h += box('Bezpečnost', 'hračka', 'ne pro cennosti', 'chyba-t');
      $('vBezpecnost').innerHTML = h;
      const radky = [[0.3, 'pomalé ruční zkoušení'], [1, 'rychlé ruční zkoušení'], [5, 'automat'], [rych, 'vaše hodnota']];
      $('tabHruba').innerHTML = '<thead><tr><th>Rychlost</th><th class="c">Průměrně</th><th class="c">Nejhůř</th><th>Pozn.</th></tr></thead><tbody>'
        + radky.map(([x, t]) => `<tr><td>${fmt(x, 2)} pokusu/s</td><td class="c">${KZ.trvani(v.kombinaci / x / 2)}</td><td class="c">${KZ.trvani(v.kombinaci / x)}</td><td>${t}</td></tr>`).join('') + '</tbody>';
    }
    let h = box('Vůle uložení', `${fmt(v.vule, 2)} mm`, 'lemec ↔ osa, na poloměru');
    h += box('Vůle výstupku', `${fmt(v.vuleCepu, 2)} mm`, 'v zářezu z boku i v ose');
    h += box('Úhlová tolerance', `± ${fmt(v.uhelVule, 1)}°`, `± ${fmt(v.tolerance * 100, 0)} % kroku polohy`, v.tolerance > 0.45 ? 'mez-t' : '');
    h += box('Záběr aretace', g.df > 0 ? `${fmt(v.zaber, 2)} mm` : 'bez', `hrbolek ${fmt(v.hrbolek, 2)} mm vysoký`, g.df > 0 && v.zaber < 0.3 ? 'mez-t' : '');
    h += box('Pero aretace', g.df > 0 ? `${fmt(v.pero, 2)} mm` : '–', g.df > 0 ? `ohyb ${fmt(v.prodlouzeni * 100, 2)} % (PLA ≈ 2 %)` : '', g.df > 0 && v.prodlouzeni > 0.02 ? 'chyba-t' : '');
    if (g.typ !== 'kalibrace') {
      h += box('Kanál pod lemcem', `${fmt(v.kanal, 1)} mm`, `výstupek s vůlí ${fmt(v.potrebaKanal, 1)} mm`, v.kanal >= v.potrebaKanal ? 'ok-t' : 'chyba-t');
      h += box('Zdvih do otevření', `${fmt(v.zdvih, 1)} mm`, g.typ === 'kryptex' ? 'výstupky projdou všemi lemci' : 'výstupek projde svým lemcem');
    }
    $('vVule').innerHTML = h;
  }
  $('bRychlost').addEventListener('change', () => { if (p) vypisBezpecnost(); });
  function vypisTisk() {
    const mat = KZ.MATERIALY[p.tisk.material];
    let h = box('Materiál', mat.nazev, p.tisk.material === 'PLA' ? 'tuhé, přesné' : p.tisk.material === 'PETG' ? 'houževnaté, pero vydrží víc' : 'nutná komora');
    h += box('Podpory', 'žádné', 'kotouče lemcem dolů, pohyblivý díl obráceně');
    if (model) {
      const k = kusy(), b = k.reduce((a, d) => { const x = G3D.obal(d.poz); return [Math.min(a[0], x[0]), Math.min(a[1], x[1]), Math.max(a[2], x[3]), Math.max(a[3], x[4]), Math.max(a[4], x[5])]; }, [Infinity, Infinity, -Infinity, -Infinity, 0]);
      const sx = b[2] - b[0], sy = b[3] - b[1], vejde = sx <= p.tisk.podlozka && sy <= p.tisk.podlozka;
      h += box('Na podložce', `${fmt(sx, 0)} × ${fmt(sy, 0)} mm`, vejde ? 'vejde se najednou' : `větší než ${fmt(p.tisk.podlozka, 0)} – tiskněte po dílech`, vejde ? 'ok-t' : 'mez-t');
      h += box('Nejvyšší díl', `${fmt(b[4], 0)} mm`, 'výška v tisku');
    }
    const vr = g.hr / p.tisk.vrstva;
    h += box('Vrstvy kotouče', `${Math.round(vr)}`, `po ${fmt(p.tisk.vrstva, 2)} mm`, Math.abs(vr - Math.round(vr)) > 0.1 ? 'mez-t' : '');
    $('vTisk').innerHTML = h;
  }
  function vypisKusovnik() {
    if (!model) { $('kusovnik').innerHTML = '<p class="napoveda">Kusovník se ukáže po sestavení modelu.</p>'; $('postup').innerHTML = ''; return; }
    const r = KZ.kusovnik(p, model);
    $('kusovnik').innerHTML = '<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Položka</th><th class="c">Kusů</th><th class="c">Hmotnost</th><th>Pozn.</th></tr></thead><tbody>'
      + r.map(x => `<tr class="${x.druh}"><td>${esc(x.nazev)}</td><td class="c">${x.ks}</td><td class="c">${x.g ? fmt(x.g, 1) + ' g' : ''}</td><td>${esc(x.pozn)}</td></tr>`).join('')
      + '</tbody></table></div><p class="napoveda">🖨 = tištěný díl, 🛒 = nakupovaná položka (rozměry vrutů typické – ověřit). Každý díl jde stáhnout zvlášť (Soubor → STL / 3MF – díl).</p>';
    $('postup').innerHTML = KZ.postup(p, model.g).map(t => `<li>${esc(t)}</li>`).join('');
  }

  /* ---------- simulace ---------- */
  const mod = (x, n) => ((x % n) + n) % n;
  function pripravSimulaci() {
    const kl = `${p.druh}|${g.N}|${g.P}`;
    if (kl !== sim.klic || sim.polohy.length !== g.N) {
      sim.klic = kl;
      const kod = p.druh === 'kalibrace' ? [0] : p.kombinace.kod;
      sim.polohy = kod.map((c, k) => mod(c + 3 + 2 * k, g.P));
      if (p.druh === 'kalibrace') sim.polohy = [0];
      sim.cil = sim.polohy.map(s => s * g.D); sim.uhly = sim.cil.slice();
      sim.t = 0; sim.theta = 0; sim.otevreno = false; sim.zprava = '';
      cancelAnimationFrame(sim.anim);
    }
    panel();
  }
  const spravne = () => p.druh !== 'kalibrace' && KZ.sedi(p, sim.polohy).every(Boolean);
  function panel() {
    const el = $('sim');
    const sada = p.kotouce.sada;
    el.innerHTML = sim.polohy.map((s, k) => `<div class="kot"><button type="button" data-k="${k}" data-s="-1" aria-label="${k + 1}. kotouč o polohu zpět">‹</button><b title="${k + 1}. kotouč">${esc(SYM.znak(sada, s))}</b><button type="button" data-k="${k}" data-s="1" aria-label="${k + 1}. kotouč o polohu dál">›</button></div>`).join('')
      + (p.druh === 'kalibrace' ? '' : `<div class="akce"><button type="button" id="btnOtevrit" class="hlavni" title="Otevřít / zavřít (O)">${sim.otevreno ? '🔒<span class="txt"> Zavřít</span>' : '🔓<span class="txt"> Otevřít</span>'}</button><button type="button" id="btnZamichat" title="Zamíchat kotouče">🎲<span class="txt"> Zamíchat</span></button><button type="button" id="btnNaKomb" title="Natočit kotouče na kombinaci">✔<span class="txt"> Kombinace</span></button></div>`);
  }
  $('sim').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.k !== undefined) otoc(Number(b.dataset.k), Number(b.dataset.s));
    else if (b.id === 'btnOtevrit') otevriZavri();
    else if (b.id === 'btnZamichat') zamichej();
    else if (b.id === 'btnNaKomb') nastavNaKombinaci();
  });
  function animuj(cil, ms, hotovo) {
    cancelAnimationFrame(sim.anim);
    const od = { uhly: sim.uhly.slice(), t: sim.t, theta: sim.theta }, t0 = performance.now();
    const krok = now => {
      const u = Math.min(1, (now - t0) / ms), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      sim.uhly = od.uhly.map((a, k) => a + ((cil.uhly ? cil.uhly[k] : a) - a) * e);
      sim.t = od.t + ((cil.t !== undefined ? cil.t : od.t) - od.t) * e;
      sim.theta = od.theta + ((cil.theta !== undefined ? cil.theta : od.theta) - od.theta) * e;
      nahled.poloha(sim.uhly, sim.t, sim.theta);
      if (u < 1) sim.anim = requestAnimationFrame(krok); else if (hotovo) hotovo();
    };
    if (document.hidden) { krok(t0 + ms); return; }
    sim.anim = requestAnimationFrame(krok);
  }
  function poZmene() {
    nahled.zvyrazni(spravne());
    panel(); karta();
  }
  function otoc(k, smer) {
    if (!model || k < 0 || k >= sim.polohy.length) return;
    if (stavZobr.rezim !== 'sestava') nastavRezim('sestava');
    sim.polohy[k] = mod(sim.polohy[k] + smer, g.P);
    sim.cil[k] += smer * g.D;
    sim.zprava = '';
    animuj({ uhly: sim.cil.slice() }, 180);
    poZmene();
  }
  function zamichej() {
    sim.polohy = sim.polohy.map((s, k) => { let x; do x = Math.floor(Math.random() * g.P); while (g.P > 2 && x === p.kombinace.kod[k]); return x; });
    sim.cil = sim.cil.map((a, k) => a + mod(sim.polohy[k] * g.D - a, 360) + 360);
    sim.zprava = '';
    if (sim.otevreno) { sim.otevreno = false; animuj({ t: 0, theta: 0, uhly: sim.cil.slice() }, 600); } else animuj({ uhly: sim.cil.slice() }, 600);
    poZmene();
  }
  function nastavNaKombinaci() {
    if (!model || p.druh === 'kalibrace') return;
    sim.polohy = p.kombinace.kod.slice();
    sim.cil = sim.cil.map((a, k) => { const d = mod(sim.polohy[k] * g.D - a, 360); return a + (d > 180 ? d - 360 : d); });
    sim.zprava = '';
    animuj({ uhly: sim.cil.slice() }, 500);
    poZmene();
  }
  function otevriZavri() {
    if (!model || p.druh === 'kalibrace') return;
    if (stavZobr.rezim !== 'sestava') nastavRezim('sestava');
    if (sim.otevreno) {
      if (!spravne()) { sim.zprava = 'Nejde zavřít – zářezy nestojí nad výstupky. Nastavte kotouče na kombinaci.'; karta(); return; }
      const zpet = () => animuj({ t: 0 }, 500, () => { sim.otevreno = false; sim.zprava = 'Zamčeno – teď zamíchejte kotouče.'; poZmene(); });
      if (g.typ === 'visaci') animuj({ theta: 0 }, 500, zpet); else if (g.typ === 'kryptex') animuj({ t: g.zdvih }, 600, zpet); else zpet();
      return;
    }
    const v = KZ.vysunuti(p, g, sim.polohy);
    if (v.otevreno) {
      sim.zprava = '';
      animuj({ t: g.zdvih }, g.typ === 'kryptex' ? 900 : 450, () => {
        sim.otevreno = true; sim.zprava = 'Otevřeno ✔';
        if (g.typ === 'visaci') animuj({ theta: 180 }, 700);
        if (g.typ === 'kryptex') animuj({ t: g.zdvihAnim }, 600);
        poZmene();
      });
    } else {
      const x = fmt(v.zdvih, 1);
      sim.zprava = g.typ === 'kryptex' ? `Zamčeno – pouzdro se zastavilo po ${x} mm o lemec.` : g.typ === 'visaci' ? `Zamčeno – třmen se zastavil po ${x} mm o lemec.` : `Zamčeno – závora se zastavila po ${x} mm o lemec.`;
      animuj({ t: v.zdvih }, 160, () => animuj({ t: 0 }, 220));
      karta();
    }
  }
  function karta() {
    const el = $('karta3d');
    if (!model) { el.innerHTML = ''; return; }
    const tit = { sestava: 'Sestava', rozlozena: 'Rozložená sestava', tisk: 'Díly k tisku' }[stavZobr.rezim];
    if (stavZobr.rezim === 'tisk' || p.druh === 'kalibrace') { el.innerHTML = `<div class="titul">${tit}</div><b>${model.dily.length}</b> ${model.dily.length < 5 ? 'díly' : 'dílů'}`; return; }
    const ok = spravne();
    el.innerHTML = `<div class="titul">${tit}</div>Na kotoučích: <b>${esc(KZ.kodText(p, sim.polohy))}</b><br>`
      + (sim.otevreno ? '<span class="spravne">🔓 otevřeno</span>' : ok ? '<span class="spravne">✔ správná kombinace</span>' : '🔒 zamčeno')
      + (sim.zprava && !sim.otevreno ? `<br>${esc(sim.zprava)}` : '');
  }
  // klik a kolečko nad kotoučem (kolečko jinde = zoom)
  const cont = $('canvas-container');
  let dole = null, posledniKolo = 0;
  cont.addEventListener('pointerdown', e => { dole = { x: e.clientX, y: e.clientY, cas: Date.now(), b: e.button }; }, true);
  cont.addEventListener('pointerup', e => {
    if (!dole || e.target.closest('.sim, .rezimy')) { dole = null; return; }
    const tah = Math.hypot(e.clientX - dole.x, e.clientY - dole.y) > 5 || Date.now() - dole.cas > 500;
    const b = dole.b; dole = null;
    if (tah || nahled.rezim !== 'sestava' || stavZobr.rezim !== 'sestava') return;
    const k = nahled.kotoucPod(e.clientX, e.clientY);
    if (k >= 0) otoc(k, e.shiftKey || b === 2 ? -1 : 1);
  }, true);
  cont.addEventListener('wheel', e => {
    if (stavZobr.rezim !== 'sestava' || e.target.closest('.sim, .rezimy')) return;
    const k = nahled.kotoucPod(e.clientX, e.clientY);
    if (k < 0) return;
    e.preventDefault(); e.stopPropagation();
    if (Date.now() - posledniKolo < 110) return;
    posledniKolo = Date.now();
    otoc(k, e.deltaY < 0 ? 1 : -1);
  }, { capture: true, passive: false });

  /* ---------- 3D náhled ---------- */
  const kusy = () => KZ.rozlozeni(model.dily, app.p.tisk.kusu, app.p.tisk.podlozka);
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    const r = stavZobr.rezim;
    $('sim').hidden = !(model && r === 'sestava');
    if (!model) { nahled.tisk(null); $('legPrevisy').hidden = true; karta(); return; }
    if (r === 'tisk') nahled.tisk(kusy(), { novyPohled, uhel: p.tisk.uhel });
    else {
      nahled.sestava(model.sestava, { novyPohled, rozlozena: r === 'rozlozena', uhly: sim.uhly, t: r === 'rozlozena' ? 0 : sim.t, theta: r === 'rozlozena' ? 0 : sim.theta });
      nahled.zvyrazni(spravne());
    }
    $('legPrevisy').hidden = !(r === 'tisk' && nahled.stav.previsy);
    karta();
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true', pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    zobraz(pred !== r);
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_kombinacni_zamky_gui', pohled: j => nahled.pohled(j) });
  {
    let skup = '';
    for (const v of KZ.PREDVOLBY) {
      if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
      b.addEventListener('click', () => { prepniNa(v.id); nahled.pohled('iso'); });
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
    if (co === 'stl') app.stahni(KRAB.stlBinarni(kusy(), 'kombinacni zamek - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(), app.p.nazev || 'Kombinační zámek'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2) return;
    const skup = new Map();
    for (const d of model.dily) { const x = skup.get(d.poz); if (x) x.ks++; else skup.set(d.poz, { d, ks: 1 }); }
    for (const { d, ks } of skup.values()) {
      const naz = ks > 1 ? d.nazev.replace(/^Kotouč \d+/, 'Kotouč') + ` (× ${ks})` : d.nazev;
      for (const [pr, typ] of [['stl', 'model/stl'], ['3mf', 'model/3mf']]) {
        const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
        b.innerHTML = `⬇ ${pr.toUpperCase()} – <span>${esc(naz)}</span><span class="pozn">jen tento díl</span>`;
        b.addEventListener('click', () => {
          const k = G3D.tiskoveRozlozeni([d], app.p.tisk.kusu, 6, app.p.tisk.podlozka);
          app.stahni(pr === 'stl' ? KRAB.stlBinarni(k, 'kombinacni zamek - ' + d.jmeno) : KRAB.soubor3mf(k, d.nazev), app.jmeno('_' + d.jmeno + '.' + pr), typ);
        });
        el.appendChild(b);
      }
    }
  }
  $('btnKalibrace').addEventListener('click', () => {
    if (!lzeExport()) return;
    try {
      const q = KZ.kopie(app.p); q.druh = 'kalibrace';
      const m = KZ.postav(wasm, KZ.normalizuj(q).p);
      app.stahni(KRAB.stlBinarni(KZ.rozlozeni(m.dily, 1, 220), 'kombinacni zamek - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
    } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); }
  });

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && stavZobr.rezim === 'tisk'); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tTisk', h => {
    if (h) stavZobr.rezim = 'tisk';
    else if (stavZobr.rezim === 'tisk') stavZobr.rezim = 'sestava';
    zobraz(true);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancelAnimationFrame(sim.anim); });

  /* ---------- start ---------- */
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; prepocitej(); },
    },
  });
  window.KZ_UI = { get p() { return app.p; }, get model() { return model; }, get g() { return g; }, sim, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim, otoc, otevriZavri, nastavNaKombinaci, zamichej };
})();
