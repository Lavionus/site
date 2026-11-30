/* Kardanový kloub – ovládání stránky nad společným zapojením gen3d/aplikace.js
   (tady jen to, co je pro kardan zvláštní: viditelnost polí, souhrny, výsledky, kinematika s grafy, pevnost, kusovník,
   výkres, export po dílech, posuvník lomu a animace otáčení). Náhled = KARDAN_NAHLED (díly s maticemi, pohyb bez stavby).
   Režimy náhledu: sestava (lom β a natočení φ), rozložené, tisk (díly na podložce), kalibrace. */
/* global KARDAN, KARDAN_GEOM, KARDAN_VYK, KARDAN_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const K = KARDAN, GE = KARDAN_GEOM, fmt = K.fmt;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, wasm = null, model = null, chybaStavby = '', chybaJadra = '', mech = null, posledniUhel = null;
  const stavZobr = { rezim: 'sestava', beta: 20, psi: 0, anim: 0 };
  const nahled = KARDAN_NAHLED.vytvorNahled($('platno'));

  const app = G3D.aplikace({
    typ: 'kardan', nazev: 'Kardanový kloub', klic: 'webapp_kardan', soubor: 'kardan',
    normalizuj: K.normalizuj, vychozi: () => K.predvolba('jednoduchy'),
    ulozProjekt: K.ulozProjekt, nactiProjekt: K.nactiProjekt, popis: K.popis,
    vezmi: K.vezmi, poloz: K.poloz,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(dilyKTisku()), app.p.nazev || 'Kardan'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka' },
    diry: true,
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- výběry ---------- */
  const moznosti = (sel, obj, popis) => { $(sel).innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${esc(popis(v, k))}</option>`).join(''); };
  for (const id of ['f_a_ot', 'f_b_ot']) moznosti(id, K.NAZVY.otvor, v => v);
  moznosti('f_material', K.MATERIALY, v => v.nazev);
  for (const s of ['A', 'B']) {
    const sel = document.querySelector(`[data-hridel="${s}"]`);
    sel.innerHTML = '<option value="">– vlastní rozměr –</option>' + K.HRIDELE.map(h => `<option value="${h.id}">${esc(h.nazev)}</option>`).join('');
    sel.addEventListener('change', e => {
      const id = e.target.value; if (!id) return;
      app.zmen(q => { K.nastavHridel(q, s, id); });
      app.naplnFormular(); e.target.value = '';
    });
  }
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.dlazdice !== app.p.druh) { app.zmen(q => { q.druh = b.dataset.dlazdice; if (q.druh === 'dvojity' && q.stred.delka < K.odvozene(q).LmMin) q.stred.delka = Math.ceil(K.odvozene(q).LmMin + 4); }); app.naplnFormular(); nahled.pohled('iso'); }
  }));

  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    document.querySelectorAll('[data-ul],[data-kov],[data-druh],[data-ns],[data-nestejne]').forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.ul && !seznam(d.ul).includes(p.ulozeni)) vid = false;
      if (d.kov && p.kov.typ !== d.kov) vid = false;
      if (d.druh && p.druh !== d.druh) vid = false;
      if (d.nestejne && p.stejne) vid = false;
      if (d.ns) {
        const n = K.naboj(p, d.ns), plny = n.otvor === 'cep' || n.otvor === 'cepHex';
        if (d.ot && !seznam(d.ot).includes(n.otvor)) vid = false;
        if (d.neplny && plny) vid = false;
        if (d.jis && (plny || !seznam(d.jis).includes(n.jisteni))) vid = false;
      }
      el.hidden = !vid;
    });
    $('nNabojA').textContent = p.stejne ? 'Náboj A i B' : 'Náboj A – vstup';
    for (const s of ['A', 'B']) {
      const n = K.naboj(p, s), plny = n.otvor === 'cep' || n.otvor === 'cepHex';
      document.querySelector(`[data-lhridel="${s}"]`).textContent = plny ? (n.otvor === 'cepHex' ? 'Čep přes plošky' : 'Průměr čepu') : n.otvor === 'sestihran' || n.otvor === 'ctyrhran' ? 'Přes plošky' : 'Průměr hřídele';
      document.querySelector(`[data-ldelka="${s}"]`).textContent = plny ? 'Délka čepu' : 'Délka náboje';
      $('napNaboj' + s).textContent = {
        kruh: 'Kulatý otvor – moment drží stavěcí nebo svěrný šroub (stavěcí tlačí na hřídel, matice se zasune z čela náboje).',
        d: 'Ploška otvoru míří ke stavěcímu šroubu; moment nese ploška, šroub drží náboj osově.',
        sestihran: 'Šestihran přenese moment tvarem – bit 1/4″, šestihranná hřídel, imbus.',
        ctyrhran: 'Čtyřhran (přes plošky) – ořechový nástavec, vřeteno; stojí na hraně kvůli tisku bez podpor.',
        pero: 'Drážka pro pero DIN 6885 podle průměru hřídele; pero je ocelové, kupované.',
        cep: 'Plný kulatý čep místo otvoru – vystupuje z vidlice (do spojky, sklíčidla).',
        cepHex: 'Plný šestihranný čep místo otvoru – např. do sklíčidla vrtačky nebo držáku bitů.',
      }[n.otvor];
    }
    $('napUlozeni').textContent = {
      tisk: 'Kříž se tiskne rovnou uvnitř vidlic – čepy ve slepých otvorech uší, vše pod 45° bez podpor. Po tisku kloubem zakývejte, až se uvolní.',
      kovove: p.kov.typ === 'sroub' ? 'Osa A: dlouhý šroub s maticí v kapse ucha. Osa B: dva krátké šrouby do otvorů v kříži (závit si vyřízne). Matici nedotahujte natěsno.'
        : 'Kolík (drát, hřebík) se do kříže nalisuje, v uších se volně otáčí. Dlouhý kolík osou A, dva krátké osou B.',
      zacvak: 'Kříž s čepy se zkosením 45° se zatlačí mezi ucha – ta se pružně roztáhnou a čepy zacvaknou do otvorů.',
    }[p.ulozeni];
    $('napVidlice').textContent = 'Hloubka vidlice určuje největší úhel – špička ucha protější vidlice nesmí narazit na most. Ucho silnější = pevnější, ale kříž menší.';
    $('napTisk').innerHTML = {
      tisk: 'Celý kloub se tiskne <b>vcelku, ležící osou vodorovně a pootočený o 45°</b> – čepy míří šikmo, spodek vidlic je seříznutý podložkou, menší náboje mají klín 45°. Bez podpor, bez límce. Po tisku kloubem kývejte, až se čepy uvolní. Vrstva 0,1–0,2 mm, 3–4 perimetry, PETG nebo PLA. <b>Kalibrace:</b> čep, který se jako nejtěsnější volně otočí, určí vůli (číslo = počet značek).',
      kovove: 'Vidlice stojí <b>nábojem na podložce</b>, ucha nahoru – vodorovné otvory jsou kapky (💧 v Zobrazení), kapsy matic mají krátký strop. Kříž stojí na čele s otvorem osy A. Výplň 40–60 %, náboj a ucha raději 100 %. <b>Kalibrace:</b> destička s otvory průměr čepu + vůle −2…+2 kroky.',
      zacvak: 'Vidlice stojí <b>nábojem na podložce</b>, kříž leží naplocho (spodek čepů srovnaný pod 45°). Ucha musí pružit – PETG nebo PA, ne PLA. <b>Kalibrace:</b> destička s otvory a zkušební čep.',
    }[p.ulozeni];
  }

  /* ---------- přepočet ---------- */
  function prepocitej() {
    p = app.p;
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    let H = K.kontroly(p);
    const o = K.odvozene(p);
    model = null; chybaStavby = chybaJadra; mech = o.chyba ? null : K.mechanika(p, o);
    if (wasm && !o.chyba) {
      try {
        model = GE.postav(wasm, p, { kalibrace: stavZobr.rezim === 'kalibrace' || p.tisk.kalibrace });
        H = H.concat(GE.kontrolyModelu(p, model));
      } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (wasm) chybaStavby = 'Model nelze sestavit – opravte chybu v záložce Kontrola.';
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    nastavPosuvnik();
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxKloub', 'boxNaboje'] });
    vypisVysledky(o);
    souhrny(o);
    vypisKin(o);
    vypisPev();
    exportDilu();
    if (!$('vykresObsah').closest('[hidden]')) kresliVykres();
  }
  const nasobek = () => (app.p.druh === 'dvojity' ? 2 : 1);
  const dorazCelk = () => (model ? model.betaMax * nasobek() : K.odvozene(app.p).betaOdhad * nasobek());
  /** Posuvník lomu: rozsah do dorazu vidlic, hodnota = pracovní úhel (po změně pole), jinak ponechá. */
  function nastavPosuvnik() {
    const mx = Math.max(1, Math.floor(dorazCelk() * 2) / 2), r = $('rozsahLom');
    r.max = String(mx);
    if (posledniUhel !== p.mech.uhel) { stavZobr.beta = Math.min(p.mech.uhel, mx); posledniUhel = p.mech.uhel; }
    stavZobr.beta = Math.min(stavZobr.beta, mx);
    r.value = String(stavZobr.beta);
    popisLomu();
  }
  function popisLomu() {
    $('popLom').textContent = `${fmt(stavZobr.beta, 1)}°`;
    $('rozsahLom').setAttribute('aria-valuetext', `lom ${fmt(stavZobr.beta, 1)} stupňů`);
    $('popFaze').textContent = `φ ${fmt(((stavZobr.psi % 360) + 360) % 360, 0)}°`;
  }
  function souhrny(o) {
    const N = K.NAZVY;
    TrubkyGui.souhrn('sKriz', p.ulozeni === 'kovove' ? `${N.kov[p.kov.typ]} ${p.kov.typ === 'sroub' ? p.kov.sroub : 'Ø ' + fmt(p.kov.prumer, 1)}` : `${p.ulozeni === 'tisk' ? 'vcelku' : 'zacvak'} · čep Ø ${fmt(p.kriz.cep, 1)} · vůle ${fmt(p.kriz.vule, 2)}`, true);
    TrubkyGui.souhrn('sVidlice', `Ø ${fmt(p.vidlice.prumer)} · ucho ${fmt(p.vidlice.ucho, 1)} · hloubka ${fmt(p.vidlice.hloubka, 1)}`, true);
    TrubkyGui.souhrn('sStred', `rozteč ${fmt(p.stred.delka, 1)} mm`, true);
    for (const s of ['A', 'B']) {
      const n = K.naboj(p, s), plny = n.otvor === 'cep' || n.otvor === 'cepHex';
      TrubkyGui.souhrn('sNaboj' + s, `${N.otvor[n.otvor]} ${fmt(n.hridel, 2)}${plny ? ` × ${fmt(n.delka)}` : ` · Ø ${fmt(n.prumer)} × ${fmt(n.delka)}${n.jisteni !== 'zadne' ? ' · ' + n.sroub : ''}`}`, true);
    }
    void o;
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  function dilyKTisku() { return model ? model.tisk.concat(p.tisk.kalibrace ? model.kalibrace : []) : []; }
  /** Kupované díly do kusovníku. */
  function navic(o) {
    const out = [], sad = nasobek();
    if (p.ulozeni === 'kovove') {
      if (p.kov.typ === 'kolik') {
        out.push([`Kolík / drát Ø ${fmt(o.d, 1)} × ${fmt(2 * o.Ry - 0.6, 0)} mm (osa A)`, sad]);
        out.push([`Kolík / drát Ø ${fmt(o.d, 1)} × ${fmt(o.Ry - o.rKx - 0.5, 0)} mm (osa B)`, 2 * sad]);
      } else {
        out.push([`Šroub ${p.kov.sroub} × ${K.STANDARD_SROUBU(2 * o.Ry - 0.9)} + matice ${p.kov.sroub} (osa A, nedotahovat)`, sad]);
        out.push([`Šroub ${p.kov.sroub} × ${K.STANDARD_SROUBU(o.Ry - 0.6 - o.rKx - 0.5)} (osa B, do kříže)`, 2 * sad]);
      }
    }
    for (const s of p.stejne ? ['A', 'B'] : ['A', 'B']) {
      const h = o[s], n = K.naboj(p, s);
      if (h.ot.plny) continue;
      if (h.stavec) out.push([`Stavěcí šroub ${n.sroub} × ${K.delkaSroubu(h.Rh - h.ot.r + 1)} s důlkem + matice ${n.sroub} (náboj ${s})`, 1]);
      if (h.svera) out.push([`Šroub ${n.sroub} × ${h.svera.delka} s válcovou hlavou + matice ${n.sroub} (svěrný náboj ${s})`, 1]);
      if (h.ot.typ === 'pero' && h.ot.pero) out.push([`Pero ${h.ot.pero.bNom} × ${h.ot.pero.bNom} DIN 6885, délka ≈ ${fmt(Math.min(h.Lvalec, 3 * n.hridel), 0)} mm (náboj ${s})`, 1]);
    }
    return out;
  }
  function vypisVysledky(o) {
    const el = $('vVysledky'), karta = $('karta3d');
    if (!model) { el.innerHTML = box('Model', wasm || chybaJadra ? 'nelze sestavit' : 'načítám…', chybaStavby); karta.innerHTML = ''; $('vSit').innerHTML = ''; $('kusovnik').innerHTML = ''; return; }
    const mat = K.MATERIALY[p.tisk.material], dily = dilyKTisku(), V = dily.reduce((s, d) => s + d.objem, 0);
    const od = G3D.odhadTisku(V, mat.hustota, { dilu: dily.length });
    const B = GE.sestava(model, p, 0, 0, false).filter(d => !d.nahled).map(GE.presun).reduce((B, d) => { const q = G3D.obal(d.poz); for (let i = 0; i < 3; i++) { B[i] = Math.min(B[i], q[i]); B[i + 3] = Math.max(B[i + 3], q[i + 3]); } return B; }, [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
    const dor = model.betaMax * nasobek();
    let h = box('Délka kloubu', `${fmt(B[3] - B[0], 1)} mm`, `čelo náboje – čelo náboje, Ø ${fmt(Math.max(B[4] - B[1], B[5] - B[2]), 1)} mm`);
    h += box('Doraz vidlic', `${fmt(dor, 1)}°`, p.druh === 'dvojity' ? `2 × ${fmt(model.betaMax, 1)}° (oba klouby)` : `odhad z dotyku špičky ucha ${fmt(o.betaOdhad, 0)}°`, p.mech.uhel <= dor - 1 ? 'ok-t' : 'mez-t');
    if (mech) h += box('Únosnost', mech.Tunos ? `≈ ${fmt(mech.Tunos, 2)} N·m` : '–', `nejslabší prvek při bezpečnosti 2 · využití ${fmt(mech.max * 100, 0)} %`, mech.max <= 0.8 ? 'ok-t' : mech.max <= 1 ? 'mez-t' : 'chyba-t');
    h += box('Hmotnost', `${fmt(od.g, od.g < 10 ? 1 : 0)} g`, `${mat.nazev}, plné díly`);
    h += box('Filament', `${fmt(od.metru, 1)} m`, `průměr 1,75 mm · ${fmt(V / 1000, 1)} cm³`);
    h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, `${p.ulozeni === 'tisk' ? 'vcelku' : dily.length + (dily.length < 5 ? ' díly' : ' dílů')} · hrubý odhad`);
    el.innerHTML = h;
    const radky = model.tisk.concat(p.tisk.kalibrace ? model.kalibrace : []);
    $('kusovnik').innerHTML = `<table class="tabulka"><thead><tr><th>Díl k tisku</th><th class="c">Kusů</th><th class="c">Rozměr</th><th class="c">Objem</th></tr></thead><tbody>`
      + radky.map(d => { const b = G3D.obal(d.poz); return `<tr><td>${esc(d.nazev)}${d.ocekavanoTeles ? ` <span class="napoveda">(${d.ocekavanoTeles} díly vcelku)</span>` : ''}</td><td class="c">1</td><td class="c">${fmt(b[3] - b[0], 1)} × ${fmt(b[4] - b[1], 1)} × ${fmt(b[5] - b[2], 1)}</td><td class="c">${fmt(d.objem / 1000, 2)} cm³</td></tr>`; }).join('')
      + navic(o).map(([t, n]) => `<tr><td colspan="3">+ ${esc(t)}</td><td class="c">${n} ks</td></tr>`).join('') + '</tbody></table>';
    const titul = { sestava: 'Sestava', rozlozene: 'Rozložené díly', tisk: 'Díly k tisku', kalibrace: 'Kalibrační vzorek' }[stavZobr.rezim];
    karta.innerHTML = `<div class="titul">${titul}</div>${esc(K.NAZVY.druh[p.druh])}<br>délka <b>${fmt(B[3] - B[0], 0)}</b> mm · doraz <b>${fmt(dor, 0)}°</b><br><b>${fmt(od.g, 0)}</b> g ${esc(mat.nazev)}`;
    const KR = KRAB;
    $('vSit').innerHTML = model.tisk.map(d => { const k = KR.kontrolaSite(d.poz, d.idx), ok = k.uzavrena && (d.ocekavanoTeles ? d.teles === d.ocekavanoTeles : d.teles === 1); return box('Síť – ' + d.nazev, ok ? '✔ těsná' : '✖ chyba', `${k.trojuhelniku} trojúhelníků, ${d.teles} ${d.teles === 1 ? 'těleso' : d.teles < 5 ? 'tělesa' : 'těles'}`, ok ? 'ok-t' : 'chyba-t'); }).join('')
      + (model.info.mezera !== undefined ? box('Mezera dílů', `${fmt(model.info.mezera, 2)} mm`, 'nejmenší vůle v tisku vcelku', model.info.mezera >= 0.15 ? 'ok-t' : 'chyba-t') : '')
      + box('Stavba', `${model.cas} ms`, 'manifold-3d · doraz hledaný na tělesech');
  }

  /* ---------- kinematika ---------- */
  function vypisKin(o) {
    const el = $('vKin'), b = stavZobr.beta, dv = p.druh === 'dvojity', bj = dv ? b / 2 : b, RAD = Math.PI / 180;
    let h = box('Lom', `${fmt(b, 1)}°`, dv ? `2 × ${fmt(bj, 1)}° · posuvník v náhledu` : 'posuvník v náhledu = pracovní úhel');
    if (dv) {
      h += box('Poměr otáček výstupu', '1,000', 'rovnoměrný – nerovnoměrnost se vyruší', 'ok-t');
      h += box('Střední díl', `${fmt(Math.cos(bj * RAD), 3)} – ${fmt(1 / Math.cos(bj * RAD), 3)}`, `kmitá ±${fmt((1 / Math.cos(bj * RAD) - 1) * 100, 1)} %, zpoždění až ${fmt(K.zpozdeniMax(bj), 2)}°`);
    } else {
      h += box('Poměr otáček', `${fmt(Math.cos(b * RAD), 3)} – ${fmt(1 / Math.cos(b * RAD), 3)}`, `nerovnoměrnost ${fmt(Math.sin(b * RAD) * Math.tan(b * RAD) * 100, 1)} %`, b <= 15 ? 'ok-t' : b <= 25 ? 'mez-t' : 'chyba-t');
      h += box('Zpoždění výstupu', `±${fmt(K.zpozdeniMax(b), 2)}°`, 'největší předběhnutí / zpoždění za otáčku');
      h += box('Otáčky výstupu', `${fmt(p.mech.otacky * Math.cos(b * RAD), 0)} – ${fmt(p.mech.otacky / Math.cos(b * RAD), 0)}`, `ot/min při vstupu ${fmt(p.mech.otacky, 0)}`);
    }
    if (model) h += box('Doraz vidlic', `${fmt(model.betaMax * nasobek(), 1)}°`, `doporučeno do ${fmt(Math.min(model.betaMax * nasobek() - 5, dv ? 60 : 25), 0)}°`);
    el.innerHTML = h;
    grafy();
    void o;
  }
  function grafy() {
    const el = $('grafy'), b = stavZobr.beta, dv = p.druh === 'dvojity', bj = dv ? b / 2 : b, n = 144, body = [];
    for (let i = 0; i <= n; i++) {
      const phi = 360 * i / n, s = K.pomer(bj, phi), z = K.natoceni(bj, phi) - phi;
      body.push({ x: phi, y: dv ? 1 : s, y2: dv ? s : null, z: dv ? 0 : z, z2: dv ? z : null });
    }
    el.innerHTML = '';
    graf(el, body, 'y', 'y2', `Poměr otáček ω2/ω1 při β = ${fmt(b, 1)}°`, '', 3, dv ? ['výstup', 'střední díl'] : null, 'gPomer');
    graf(el, body, 'z', 'z2', 'Zpoždění výstupu za vstupem', '°', 2, dv ? ['výstup', 'střední díl'] : null, 'gZpozdeni');
    znackaFaze();
  }
  /** Graf přes jednu otáčku vstupu (φ 0–360°), volitelně druhá čára (střední díl), svislá čára = φ v náhledu. */
  function graf(rodic, body, k1, k2, nazev, jedn, des, legenda, id) {
    const W = 300, H = 120, L = 40, Rr = 8, T = 8, Bm = 20;
    const ys = body.map(q => q[k1]).concat(k2 ? body.map(q => q[k2]).filter(v => v !== null) : []);
    let y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (y1 - y0 < 1e-6) { y0 -= jedn === '°' ? 1 : 0.05; y1 += jedn === '°' ? 1 : 0.05; }
    const pad = (y1 - y0) * 0.1; y0 -= pad; y1 += pad;
    const X = x => L + (W - L - Rr) * x / 360, Y = y => T + (H - T - Bm) * (1 - (y - y0) / (y1 - y0));
    const ns = 'http://www.w3.org/2000/svg', obal = document.createElement('div');
    obal.className = 'graf';
    obal.innerHTML = `<h3>${esc(nazev)}</h3>`;
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('role', 'img');
    const ymin = Math.min(...body.map(q => q[k1])), ymax = Math.max(...body.map(q => q[k1]));
    svg.setAttribute('aria-label', `${nazev}: od ${fmt(ymin, des)}${jedn} do ${fmt(ymax, des)}${jedn} během jedné otáčky`);
    const yr = jedn === '°' ? 0 : 1;
    let g = `<line class="osa" x1="${L}" y1="${T + H - T - Bm}" x2="${W - Rr}" y2="${T + H - T - Bm}"/>`;
    if (yr >= y0 && yr <= y1) g += `<line class="mez" x1="${L}" y1="${Y(yr)}" x2="${W - Rr}" y2="${Y(yr)}"/><text class="popis-osy" x="${L - 4}" y="${Y(yr) + 3}" text-anchor="end">${fmt(yr, 0)}${jedn}</text>`;
    g += `<text class="popis-osy" x="${L - 4}" y="${Y(y1 - pad) + 3}" text-anchor="end">${fmt(y1 - pad, des)}</text><text class="popis-osy" x="${L - 4}" y="${Y(y0 + pad) + 3}" text-anchor="end">${fmt(y0 + pad, des)}</text>`;
    for (const x of [0, 90, 180, 270, 360]) g += `<text class="popis-osy" x="${X(x)}" y="${H - 5}" text-anchor="middle">${x}°</text>`;
    if (k2 && body[0][k2] !== null) g += `<polyline class="cara2" points="${body.map(q => `${X(q.x).toFixed(1)},${Y(q[k2]).toFixed(1)}`).join(' ')}"/>`;
    g += `<polyline class="cara" points="${body.map(q => `${X(q.x).toFixed(1)},${Y(q[k1]).toFixed(1)}`).join(' ')}"/>`
      + `<line class="ted" id="${id}_ted" y1="${T}" y2="${H - Bm}"/>`
      + `<line class="kriz" y1="${T}" y2="${H - Bm}" visibility="hidden"/><circle class="bod" r="4" visibility="hidden"/>`
      + `<rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/>`;
    svg.innerHTML = g;
    const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true;
    obal.append(svg, tip);
    if (legenda) { const lg = document.createElement('div'); lg.className = 'legenda'; lg.innerHTML = `<span><i></i>${esc(legenda[0])}</span><span><i class="l2"></i>${esc(legenda[1])}</span>`; obal.appendChild(lg); }
    rodic.appendChild(obal);
    svg.dataset.x = JSON.stringify([L, W - Rr]);
    const kriz = svg.querySelector('.kriz'), bod = svg.querySelector('.bod');
    const ukaz = e => {
      const r = svg.getBoundingClientRect(), sx = (e.clientX - r.left) / r.width * W;
      let i = 0; for (let j = 1; j < body.length; j++) if (Math.abs(X(body[j].x) - sx) < Math.abs(X(body[i].x) - sx)) i = j;
      const q = body[i], px = X(q.x), py = Y(q[k1]);
      kriz.setAttribute('x1', px); kriz.setAttribute('x2', px); kriz.setAttribute('visibility', 'visible');
      bod.setAttribute('cx', px); bod.setAttribute('cy', py); bod.setAttribute('visibility', 'visible');
      tip.hidden = false; tip.textContent = `φ ${fmt(q.x, 0)}° → ${fmt(q[k1], des)}${jedn}${k2 && q[k2] !== null ? ` (střed ${fmt(q[k2], des)}${jedn})` : ''}`;
      const rb = obal.getBoundingClientRect();
      tip.style.left = (r.left - rb.left + px / W * r.width) + 'px'; tip.style.top = (r.top - rb.top + py / H * r.height - 6) + 'px';
    };
    svg.addEventListener('pointermove', ukaz);
    svg.addEventListener('pointerdown', ukaz);
    svg.addEventListener('pointerleave', () => { kriz.setAttribute('visibility', 'hidden'); bod.setAttribute('visibility', 'hidden'); tip.hidden = true; });
  }
  function znackaFaze() {
    const f = ((stavZobr.psi % 360) + 360) % 360;
    for (const id of ['gPomer', 'gZpozdeni']) {
      const l = $(id + '_ted'); if (!l) continue;
      const [a, b] = JSON.parse(l.ownerSVGElement.dataset.x), x = a + (b - a) * f / 360;
      l.setAttribute('x1', x); l.setAttribute('x2', x);
    }
  }

  /* ---------- pevnost ---------- */
  function vypisPev() {
    const el = $('vPev'), tab = $('tabPev');
    if (!mech) { el.innerHTML = box('Pevnost', '–', 'opravte chyby v záložce Kontrola'); tab.innerHTML = ''; return; }
    const me = mech;
    let h = box('Únosnost kloubu', me.Tunos ? `≈ ${fmt(me.Tunos, 2)} N·m` : '–', `moment na vstupu, bezpečnost 2 · ${K.MATERIALY[p.tisk.material].nazev}`);
    h += box('Využití', `${fmt(me.max * 100, 0)} %`, `při ${fmt(p.mech.moment, 2)} N·m a lomu ${fmt(p.mech.uhel, 0)}°`, me.max <= 0.8 ? 'ok-t' : me.max <= 1 ? 'mez-t' : 'chyba-t');
    h += box('Moment v kříži', `${fmt(me.Tk, 2)} N·m`, 'T / cos β (nejhorší poloha)');
    if (me.zacvak) h += box('Zacvaknutí ucha', `${fmt(me.zacvak.eps, 1)} %`, `roztažení ${fmt(me.zacvak.delta, 2)} mm · mez ${fmt(me.zacvak.mez, 1)} %`, me.zacvak.eps <= 0.8 * me.zacvak.mez ? 'ok-t' : me.zacvak.eps <= me.zacvak.mez ? 'mez-t' : 'chyba-t');
    el.innerHTML = h;
    tab.innerHTML = '<thead><tr><th>Prvek</th><th class="c">Napětí</th><th class="c">Dovoleno</th><th class="c">Využití</th></tr></thead><tbody>'
      + me.prvky.map(x => {
        const tr = x.vyuziti > 1 ? 'chyba-t' : x.vyuziti > 0.8 ? 'mez-t' : 'ok-t';
        const nap = x.moment ? `${fmt(x.napeti / 1000, 2)} N·m` : `${fmt(x.napeti, 1)} MPa`, dov = x.moment ? (x.dov > 0 ? `${fmt(x.dov / 1000, 2)} N·m` : '–') : `${fmt(x.dov, 1)} MPa`;
        return `<tr><td>${esc(x.nazev)}<br><span class="napoveda">${esc(x.popis)}</span></td><td class="c">${nap}</td><td class="c">${dov}</td><td class="c ${tr}">${Number.isFinite(x.vyuziti) ? fmt(x.vyuziti * 100, 0) + ' %' : '∞'}</td></tr>`;
      }).join('') + '</tbody>';
  }

  /* ---------- náhled ---------- */
  function zobraz(novyPohled) {
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    $('rezLom').hidden = stavZobr.rezim !== 'sestava';
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim;
    if (r === 'tisk') nahled.nastav(G3D.tiskoveRozlozeni(dilyKTisku(), 1, 6, 220), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(G3D.tiskoveRozlozeni(model.kalibrace, 1, 5, 160), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else nahled.nastav(GE.sestava(model, p, stavZobr.beta, stavZobr.psi, r === 'rozlozene'), { novyPohled });
    $('legPrevisy').hidden = !((r === 'tisk' || r === 'kalibrace') && nahled.stav.previsy);
  }
  /** Jen nové polohy dílů (posuvník, animace). */
  function pohni(podlozka) {
    if (!model || stavZobr.rezim !== 'sestava') return;
    nahled.pohni(GE.sestava(model, p, stavZobr.beta, stavZobr.psi, false).map(d => d.mat), podlozka);
    popisLomu(); znackaFaze();
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true';
    const predchozi = stavZobr.rezim;
    if (r !== 'sestava') zastavAnimaci();
    stavZobr.rezim = r;
    const chybiKal = () => r === 'kalibrace' && model && !model.kalibrace.length;
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); if (!chybiKal()) return; }
    if (chybiKal()) { prepocitej(); return; }
    zobraz(predchozi !== r);
    if (model) vypisVysledky(K.odvozene(app.p));
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));
  $('rozsahLom').addEventListener('input', e => { stavZobr.beta = Number(e.target.value); pohni(false); vypisKin(); });
  $('rozsahLom').addEventListener('change', e => { const b = Number(e.target.value); posledniUhel = b; app.zmen(q => { q.mech.uhel = b; }); app.naplnFormular(); });
  function zastavAnimaci() {
    if (stavZobr.anim) cancelAnimationFrame(stavZobr.anim);
    stavZobr.anim = 0;
    const b = $('btnAnim'); b.setAttribute('aria-pressed', 'false'); b.textContent = '▶'; b.setAttribute('aria-label', 'Spustit otáčení');
  }
  $('btnAnim').addEventListener('click', () => {
    if (stavZobr.anim) { zastavAnimaci(); return; }
    const b = $('btnAnim'); b.setAttribute('aria-pressed', 'true'); b.textContent = '⏸'; b.setAttribute('aria-label', 'Zastavit otáčení');
    let posledni = performance.now();
    const krok = t => {
      stavZobr.anim = requestAnimationFrame(krok);
      if (t - posledni < 33) return;   // nejvýš ~30 snímků/s – mění se jen matice dílů
      stavZobr.psi += (t - posledni) / 1000 * 90;   // čtvrt otáčky za sekundu
      posledni = t;
      pohni(false);
    };
    stavZobr.anim = requestAnimationFrame(krok);
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) zastavAnimaci(); });

  /* ---------- nabídky, export ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_kardan_gui', pohled: j => nahled.pohled(j) });
  for (const v of K.PREDVOLBY) {
    const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
    b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
    b.addEventListener('click', () => {
      const q = K.predvolba(v.id);
      q.tisk = K.kopie(app.p.tisk); q.diry = app.p.diry;
      app.nahrad(q);
      nahled.pohled('iso');
    });
    $(v.skupina === 'druh' ? 'seznamDruhu' : 'seznamPredvoleb').appendChild(b);
  }
  function lzeExport() {
    if (!model) { Dialog.chyba(chybaStavby || 'Geometrické jádro se ještě načítá.'); return false; }
    return true;
  }
  const kusy = dily => G3D.tiskoveRozlozeni(dily, 1, 6, 220);
  function exportVse(druh) {
    if (!lzeExport()) return;
    if (druh === 'stl') app.stahni(KRAB.stlBinarni(kusy(dilyKTisku()), 'kardanovy kloub - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(dilyKTisku()), app.p.nazev || 'Kardan'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  /** Díly zvlášť (jen když se netiskne vcelku). */
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.tisk.length < 2) return;
    for (const d of model.tisk) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">jen tento díl</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(kusy([d]), 'kardanovy kloub - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  document.querySelectorAll('[data-export]').forEach(b => b.addEventListener('click', () => {
    if (!lzeExport()) return;
    const co = b.dataset.export;
    if (co === 'kalibrace') {
      if (!model.kalibrace.length) {
        try { model = GE.postav(wasm, app.p, { kalibrace: true }); } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); return; }
      }
      app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.kalibrace, 1, 5, 200), 'kardanovy kloub - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
    } else if (co === 'sestava') {
      const d = GE.sestava(model, p, stavZobr.beta, stavZobr.psi, false).map(GE.presun);
      app.stahni(KRAB.stlBinarni(d, 'kardanovy kloub - sestava (vizualizace)'), app.jmeno('_sestava.stl'), 'model/stl');
    }
  }));

  /* ---------- výkres ---------- */
  function metaVykresu() {
    const o = K.odvozene(app.p), q = app.p, d = new Date(), N = K.NAZVY, RAD = Math.PI / 180;
    const ot = s => { const n = K.naboj(q, s); return `${N.otvor[n.otvor]} ${fmt(n.hridel, 2)}${n.otvor === 'cep' || n.otvor === 'cepHex' ? ` × ${fmt(n.delka)}` : ` + ${fmt(n.vule, 2)}, Ø ${fmt(n.prumer)} × ${fmt(n.delka)}`}`; };
    const radky = [
      ['Druh', N.druh[q.druh]], ['Uložení čepů', N.ulozeni[q.ulozeni]],
      ['Vidlice', `Ø ${fmt(q.vidlice.prumer)} · ucho ${fmt(q.vidlice.ucho, 1)} · hloubka ${fmt(q.vidlice.hloubka, 1)}`],
      ['Čep / otvor v uchu', `Ø ${fmt(2 * o.rp, 2)} / Ø ${fmt(2 * o.rh, 2)}${q.ulozeni === 'kovove' ? '' : ` · v uchu ${fmt(o.Lp, 2)} mm`}`],
      ['Osová vůle · boční mezera', `${fmt(o.ga, 2)} · ${fmt(o.g, 2)} mm`],
      [q.stejne ? 'Náboje A i B' : 'Náboj A (vstup)', ot('A')],
    ];
    if (!q.stejne) radky.push(['Náboj B (výstup)', ot('B')]);
    if (q.druh === 'dvojity') radky.push(['Rozteč kloubů', `${fmt(q.stred.delka, 1)} mm`]);
    radky.push(['Materiál', K.MATERIALY[q.tisk.material].nazev]);
    const kus = model.tisk.map(x => [x.nazev, x.ocekavanoTeles ? `vcelku (${x.ocekavanoTeles})` : '1 ks']).concat(navic(o).map(([t, n]) => [t, `${n} ks`]));
    const b = q.mech.uhel, dv = q.druh === 'dvojity', bj = dv ? b / 2 : b;
    const kin = [['Pracovní úhel β', `${fmt(b, 1)}°`], ['Doraz vidlic', `${fmt(model.betaMax * nasobek(), 1)}°`],
      dv ? ['Výstup ω2/ω1', '1 (vyrušeno)'] : ['ω2/ω1', `${fmt(Math.cos(bj * RAD), 3)} – ${fmt(1 / Math.cos(bj * RAD), 3)}`],
      dv ? ['Střední díl ω/ω1', `${fmt(Math.cos(bj * RAD), 3)} – ${fmt(1 / Math.cos(bj * RAD), 3)}`] : ['Zpoždění výstupu', `±${fmt(K.zpozdeniMax(b), 2)}°`]];
    if (mech && mech.Tunos) kin.push(['Únosnost (k = 2)', `≈ ${fmt(mech.Tunos, 2)} N·m`]);
    return { radky, kusovnik: kus, kinematika: kin, nazev: q.nazev, datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, popis: K.popis(q) };
  }
  const vykresTed = () => KARDAN_VYK.vykres(app.p, metaVykresu());
  function kresliVykres() {
    if (!model) { $('vykresObsah').innerHTML = `<p class="napoveda">${esc(chybaStavby || 'Model se ještě načítá.')}</p>`; return; }
    $('vykresObsah').innerHTML = KARDAN_VYK.svg(vykresTed());
  }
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
  async function pdf() {
    if (!lzeExport()) return;
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      const doc = KARDAN_VYK.pdf(window.jspdf.jsPDF, vykresTed(), { pismo, nazev: app.p.nazev || 'Kardan' });
      app.stahni(doc.output('blob'), app.jmeno('_vykres.pdf'), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const svgVykres = () => { if (lzeExport()) app.stahni(KARDAN_VYK.svg(vykresTed()), app.jmeno('_vykres.svg'), 'image/svg+xml'); };
  $('btnVykres').addEventListener('click', () => { TrubkyGui.otevriZalozku('vykres'); kresliVykres(); });
  for (const id of ['btnVykresSvg', 'btnVykresSvg2']) $(id).addEventListener('click', svgVykres);
  for (const id of ['btnVykresPdf', 'btnVykresPdf2']) $(id).addEventListener('click', pdf);
  document.querySelector('[data-zalozka="vykres"]').addEventListener('click', () => kresliVykres());

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && (stavZobr.rezim === 'tisk' || stavZobr.rezim === 'kalibrace')); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tTisk', h => {
    if (h) { stavZobr.rezim = 'tisk'; zastavAnimaci(); }
    else if (stavZobr.rezim === 'tisk') stavZobr.rezim = 'sestava';
    zobraz(true);
    if (model) vypisVysledky(K.odvozene(app.p));
  });

  /* ---------- start ---------- */
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; prepocitej(); },
    },
  });
  window.KARDAN_UI = { get p() { return app.p; }, get model() { return model; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim, stavZobr, pohni };
})();
