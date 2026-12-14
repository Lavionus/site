/* Kalibrace první vrstvy – ovládání stránky nad gen3d/aplikace.js:
   viditelnost polí, souhrny, výsledky, vyhodnocení měření (tabulka + mapa podložky), tiskové rady, exporty, záznamový list. */
/* global PRVV, PRVV_NAHLED, PRVV_MESH, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const fmt = PRVV.fmt;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const znam = (x, des = 2) => (x > 0 ? '+' : x < 0 ? '−' : '') + fmt(Math.abs(x), des);
  let p, wasm = null, model = null, chybaStavby = '', vyh = null;
  const nahled = PRVV_NAHLED.vytvorNahled($('platno'));

  // výběrové seznamy (před prvním naplněním formuláře)
  $('f_tiskarna').innerHTML = PRVV.TISKARNY.map(t => `<option value="${t.id}">${esc(t.nazev)}${t.x ? ` – ${t.x} × ${t.y}` : ''}</option>`).join('');
  $('f_material').innerHTML = Object.entries(PRVV.MATERIALY).map(([k, m]) => `<option value="${k}">${m.nazev}</option>`).join('');
  $('f_srozl').innerHTML = Object.entries(PRVV.NAZVY.srouby).map(([k, t]) => `<option value="${k}">${t}</option>`).join('');

  const app = G3D.aplikace({
    typ: 'prvni_vrstva', nazev: 'Kalibrace první vrstvy', klic: 'webapp_prvni_vrstva', soubor: 'prvni_vrstva',
    normalizuj: PRVV.normalizuj, vychozi: () => PRVV.predvolba('plochy9'),
    ulozProjekt: PRVV.ulozProjekt, nactiProjekt: PRVV.nactiProjekt, popis: PRVV.popis,
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportStl(),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(model.dily, app.p.nazev || 'Kalibrace první vrstvy'), pripona: '.3mf' } : null),
    zkratky: { h: 'tHrany', b: 'tPodlozka', t: 'tMista', v: 'tPrevyseni', l: 'tPravitka' },
    zmenaTematu: () => prepocitej(),
    textVychozi: 'Vrátit všechny parametry na výchozí hodnoty? Zapsaná měření se smažou.',
  });

  /* ---------- formulář ---------- */
  const seznam = a => (a || '').split(/\s+/).filter(Boolean);
  function viditelnost() {
    p = app.p;
    document.querySelectorAll('[data-druh]').forEach(el => { el.hidden = !seznam(el.dataset.druh).includes(p.druh); });
    document.querySelectorAll('[data-rozl]').forEach(el => { el.hidden = el.dataset.rozl !== p.plochy.rozlozeni; });
    document.querySelectorAll('[data-pokryti]').forEach(el => { el.hidden = el.dataset.pokryti !== p.had.pokryti; });
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    $('pRam').hidden = !p.plochy.dute;
    $('pRohy').hidden = !p.obrys.rohy;
    $('pUzel').hidden = !p.mrizka.uzly;
    $('oddilCara').hidden = p.druh === 'plochy' && !p.plochy.spojit;
    $('pDalsi').hidden = p.vrstva.pocet < 2;
    $('gSrouby').hidden = p.srouby.rozlozeni === 'zadne';
    $('oddilSlon').hidden = p.druh !== 'plochy';
    const t = PRVV.tiskarna(p.podlozka.tiskarna);
    $('napTiskarna').textContent = t.x
      ? (t.rovnani === 'auto'
        ? `${t.nazev}: tisková plocha ${t.x} × ${t.y} mm, sonda a síťové vyrovnání – typické údaje (${PRVV.TISKARNY_DATUM}), ověřte v nastavení tiskárny. Změnou rozměru přejdete na vlastní.`
        : `${t.nazev}: tisková plocha ${t.x} × ${t.y} mm, ruční rovnání šrouby – typické údaje (${PRVV.TISKARNY_DATUM}), ověřte v nastavení tiskárny. Změnou rozměru přejdete na vlastní.`)
      : 'Zadejte tiskovou plochu tak, jak ji má tiskárna nastavenou ve sliceru (Bed shape / Printable area).';
    const d = p.vrstva.tryska, ew = 1.125 * d;
    $('napCara').textContent = `Tryska ${fmt(d, 2)} mm tiskne čáru ≈ ${fmt(ew, 2)} mm: 2 průchody ≈ ${fmt(2 * ew - 0.1 * d, 1)} mm, 3 průchody ≈ ${fmt(3 * ew - 0.2 * d, 1)} mm. Užší než 2 průchody vyžaduje detekci tenkých stěn.`;
    $('napSrouby').textContent = p.srouby.rozlozeni === 'zadne'
      ? 'Bez rovnacích šroubů se celá odchylka převede na Z offset; náklon a prohnutí řeší síťové vyrovnání (mesh) tiskárny.'
      : 'Poloha šroubů se počítá od okraje tiskové plochy (záporné odsazení = šroub je za okrajem, typické u podložek větších než tisková plocha).';
  }
  // tiskárna z databáze (pole s vlastním data-typ si obsluhuje stránka)
  $('f_tiskarna').addEventListener('change', e => app.nahrad(PRVV.nastavTiskarnu(app.p, e.target.value)));
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.dlazdice !== app.p.druh) app.nahrad(PRVV.prepniDruh(app.p, b.dataset.dlazdice));
  }));

  /* ---------- přepočet ---------- */
  const BARVY_MIST = { ok: '#2e8b57', vys: '#a86a12', niz: '#2862bb', nic: 'rgba(0,0,0,.6)' };
  const stavMista = b => (!b ? 'nic' : b.ok ? 'ok' : b.d > 0 ? 'vys' : 'niz');
  function prepocitej() {
    p = app.p;
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    const H = PRVV.kontroly(p);
    model = null;
    if (wasm) {
      try { model = PRVV.postav(wasm, p); chybaStavby = ''; } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    }
    const st = $('stav3d');
    st.textContent = wasm ? chybaStavby : chybaStavby || 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby);
    const R = model ? model.rozvrh : PRVV.rozvrh(p);
    vyh = PRVV.vyhodnot(p);
    const podleId = new Map(vyh.body.map(b => [b.id, b]));
    nahled.nastav(model ? model.dily : null, {
      W: p.podlozka.sirka, D: p.podlozka.hloubka, H: R.H, srouby: PRVV.srouby(p),
      mista: R.mista.map(m => Object.assign({ pozadi: BARVY_MIST[stavMista(podleId.get(m.id))], text: m.id }, m)),
      barvy: { deska: '#3a3f47', obrys: css('--accent') || '#6aa6fd' },
    });
    app.hlaseni(H, { chybaStavby, boxy: ['boxTest', 'boxTiskarna'] });
    vypisVysledky(R);
    souhrny(R);
    exportDilu();
    vyhodnoceni(R);
    tiskoveRady(R);
    sloniNoha();
    kola();
    meshVykresli();
  }
  function souhrny(R) {
    const q = p.plochy;
    TrubkyGui.souhrn('sPlochy', `${q.rozlozeni === 'rohy' ? '5' : q.sloupcu + ' × ' + q.radku} × ${q.tvar === 'kruh' ? 'Ø' : '▢'} ${fmt(q.velikost)} mm${q.dute ? ' · duté' : ''}${q.spojit ? ' · spojené' : ''}`, true);
    TrubkyGui.souhrn('sObrys', `${p.obrys.pocet}× rám${p.obrys.uhlopricky ? ' · úhlopříčky' : ''}${p.obrys.kriz ? ' · kříž' : ''}${p.obrys.rohy ? ' · rohy' : ''}`, true);
    TrubkyGui.souhrn('sHad', `${p.had.pokryti === 'cela' ? 'celá podložka' : fmt(p.had.sirka) + ' × ' + fmt(p.had.hloubka) + ' mm'} · po ${fmt(p.had.rozestup)} mm`, true);
    TrubkyGui.souhrn('sTerc', `${p.terc.pocet} ${p.terc.tvar === 'kruh' ? 'kruhů' : 'rámů'}${p.terc.stred ? ' · plný střed' : ''}`, true);
    TrubkyGui.souhrn('sMrizka', `${p.mrizka.sloupcu} × ${p.mrizka.radku}${p.mrizka.uzly ? ' · uzly ' + fmt(p.mrizka.velikostUzlu) + ' mm' : ''}`, true);
    TrubkyGui.souhrn('sCara', `${fmt(p.cara.sirka, 2)} mm`, true);
    TrubkyGui.souhrn('sPodlozka', `${fmt(p.podlozka.sirka)} × ${fmt(p.podlozka.hloubka)} mm · okraj ${fmt(p.podlozka.okraj)}`, true);
    TrubkyGui.souhrn('sVrstvy', `${fmt(p.vrstva.prvni, 2)} mm${p.vrstva.pocet > 1 ? ` + ${p.vrstva.pocet - 1} × ${fmt(p.vrstva.dalsi, 2)}` : ''} · Ø ${fmt(p.vrstva.tryska, 2)}`, true);
    TrubkyGui.souhrn('sSrouby', p.srouby.rozlozeni === 'zadne' ? 'bez šroubů' : `${p.srouby.rozlozeni === '4rohy' ? 4 : 3} šrouby · ${fmt(p.srouby.stoupani, 2)} mm/ot.`, p.srouby.rozlozeni !== 'zadne');
    void R;
  }
  const box = G3D.dlazdice;
  const cas = min => (min < 1 ? '< 1 min' : min < 60 ? Math.round(min) + ' min' : fmt(min / 60, 1) + ' h');
  function vypisVysledky(R) {
    const el = $('vVysledky'), karta = $('karta3d');
    const ob = R.obal, sx = ob[2] - ob[0], sy = ob[3] - ob[1];
    if (!model) {
      el.innerHTML = box('Model', wasm ? 'nelze sestavit' : 'načítám…', chybaStavby) + box('Rozměr testu', `${fmt(sx)} × ${fmt(sy)} mm`, `na ploše ${fmt(R.W)} × ${fmt(R.D)} mm`);
      karta.innerHTML = ''; $('vSit').innerHTML = ''; return;
    }
    const o = PRVV.odhad(p, model.dily), mat = PRVV.MATERIALY[p.tisk.material];
    let h = box('Test', PRVV.NAZVY.druh[p.druh], model.dily.length > 1 ? `${model.dily.length} samostatných objektů · ${R.mista.length} měřicích míst` : `jeden objekt · ${R.mista.length} měřicích míst`);
    h += box('Rozměr testu', `${fmt(sx)} × ${fmt(sy)} mm`, `pokrývá ${fmt(100 * sx * sy / (R.W * R.D), 0)} % tiskové plochy ${fmt(R.W)} × ${fmt(R.D)}`);
    h += box('Výška modelu', `${fmt(R.H, 2)} mm`, p.vrstva.pocet > 1 ? `${p.vrstva.pocet} vrstvy (první ${fmt(p.vrstva.prvni, 2)})` : 'jedna vrstva');
    h += box('Plocha', `${fmt(o.plocha / 100, 1)} cm²`, 'potištěná plocha jedné vrstvy');
    h += box('Dráha trysky', `${fmt(o.delka / 1000, 1)} m`, `při šířce čáry ≈ ${fmt(1.125 * p.vrstva.tryska, 2)} mm`);
    h += box('Doba tisku', '≈ ' + cas(o.minut), `${fmt(p.tisk.rychlost)} mm/s, bez ohřevu a kalibrace`);
    h += box('Filament', `${fmt(o.g, o.g < 10 ? 1 : 0)} g`, `${mat.nazev}, ${fmt(o.metru, 2)} m (1,75 mm)`);
    el.innerHTML = h;
    karta.innerHTML = `<div class="titul">${PRVV.NAZVY.druh[p.druh]}</div><b>${fmt(sx)} × ${fmt(sy)}</b> mm · výška <b>${fmt(R.H, 2)}</b> mm<br>`
      + `≈ <b>${cas(o.minut)}</b> · <b>${fmt(o.g, o.g < 10 ? 1 : 0)}</b> g ${mat.nazev}<br>${R.mista.length} měřicích míst`;
    const kon = model.dily.map(d => ({ d, k: KRAB.kontrolaSite(d.poz, d.idx) }));
    const tes = kon.every(x => x.k.uzavrena);
    $('vSit').innerHTML = box('Síť', tes ? '✔ těsná' : '✖ netěsná', (model.dily.length === 1 ? `${kon.reduce((s, x) => s + x.k.trojuhelniku, 0)} trojúhelníků, 1 objekt, ${model.cas} ms` : `${kon.reduce((s, x) => s + x.k.trojuhelniku, 0)} trojúhelníků, ${model.dily.length} objektů, ${model.cas} ms`), tes ? 'ok-t' : 'chyba-t')
      + box('Převisy', 'žádné', 'test leží celou plochou na podložce', 'ok-t');
  }

  /* ---------- vyhodnocení ---------- */
  let klicTabulky = '';
  const OKO_VOLBY = [['', '—'], ['2', '▲▲ vysoko'], ['1', '▲ mírně vysoko'], ['0', '✔ správně'], ['-1', '▼ mírně nízko'], ['-2', '▼▼ nízko']];
  function vyhodnoceni(R) {
    const tab = $('tabMereni'), podleId = new Map(p.mereni.map(m => [m.id, m])), body = new Map(vyh.body.map(b => [b.id, b]));
    const klic = p.druh + '|' + R.mista.map(m => m.id).join(',');
    if (klic !== klicTabulky) {
      klicTabulky = klic;
      tab.innerHTML = '<tr><th>Místo</th><th class="c">Tloušťka</th><th>Okem</th><th class="c">Odchylka</th></tr>'
        + R.mista.map(m => `<tr data-radek="${m.id}"><td><b>${m.id}</b></td>`
          + `<td class="c"><input type="text" inputmode="decimal" data-misto="${m.id}" data-pole="t" aria-label="Tloušťka v místě ${m.id} (mm)" placeholder="${fmt(R.H, 2)}"></td>`
          + `<td><select data-misto="${m.id}" data-pole="oko" aria-label="Hodnocení okem v místě ${m.id}">${OKO_VOLBY.map(([v, t]) => `<option value="${v}">${t}</option>`).join('')}</select></td>`
          + '<td class="c odch"></td></tr>').join('');
    }
    const fokus = document.activeElement;
    for (const m of R.mista) {
      const z = podleId.get(m.id), b = body.get(m.id), tr = tab.querySelector(`tr[data-radek="${m.id}"]`);
      if (!tr) continue;
      const inp = tr.querySelector('input'), sel = tr.querySelector('select');
      if (inp !== fokus) inp.value = z ? z.t : '';
      if (sel !== fokus) sel.value = z && z.oko !== null ? String(z.oko) : '';
      const od = tr.querySelector('.odch');
      od.textContent = b ? znam(b.d) + ' mm' : '';
      od.className = 'c odch ' + (!b ? '' : b.ok ? 'ok-t' : 'mez-t');
      od.title = b ? (b.zdroj === 'oko' ? 'z hodnocení okem' : `změřeno ${fmt(b.t, 3)} mm, má být ${fmt(R.H, 2)} mm`) : '';
    }
    $('mapa').innerHTML = mapaSvg(R, vyh);
    // doporučení
    const ul = $('hlaseniVyh'); ul.innerHTML = '';
    for (const x of vyh.hlaseni) { const li = document.createElement('li'); li.className = x.uroven; li.textContent = x.text; ul.appendChild(li); }
    // šrouby
    const ts = $('tabSrouby');
    if (vyh.srouby.length) {
      ts.innerHTML = '<tr><th>Šroub</th><th class="c">Podložku</th><th class="c">Otáčky</th><th>Co udělat</th></tr>' + vyh.srouby.map(s =>
        `<tr><td><b>${s.id}</b> <span class="pozn">${s.nazev}</span></td><td class="c">${s.akce === 'nechat' ? '–' : (s.zved > 0 ? `zvednout ${fmt(Math.abs(s.zved), 2)} mm` : `snížit ${fmt(Math.abs(s.zved), 2)} mm`)}</td>`
        + `<td class="c">${s.akce === 'nechat' ? '–' : zlomek(s.otacek) + ` (${fmt(s.uhel, 0)}°)`}</td>`
        + `<td class="akce ${s.akce === 'nechat' ? 'ok-t' : 'mez-t'}">${s.akce === 'nechat' ? 'nechat' : s.akce === 'povolit' ? `povolit o ${zlomek(s.otacek)} otáčky` : `utáhnout o ${zlomek(s.otacek)} otáčky`}</td></tr>`).join('');
    } else ts.innerHTML = '';
    $('sVyh').textContent = vyh.n ? (vyh.zoffset && Math.abs(vyh.zoffset) > p.vyhodnoceni.tolerance / 2 ? `Z ${znam(vyh.zoffset)}` : `${vyh.n} míst`) : '';
  }
  /** Otáčky na osminy: 0,3 → „¼“, 1,13 → „1 ⅛“. */
  function zlomek(ot) {
    const n8 = Math.round(Math.abs(ot) * 8), cele = Math.floor(n8 / 8), zb = n8 % 8;
    if (!n8) return '< ⅛';
    const Z = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'][zb];
    return (cele ? cele + (Z ? ' ' : '') : '') + Z;
  }
  $('tabMereni').addEventListener('change', e => {
    const el = e.target.closest('[data-misto]'); if (!el) return;
    const id = el.dataset.misto, pole = el.dataset.pole;
    let h = el.value;
    if (pole === 't' && h.trim() !== '' && PRVV.hodnoty(h) === null) { el.classList.add('spatne'); return; }   // i víc hodnot „0,21 0,22“
    el.classList.remove('spatne');
    if (pole === 'oko') h = h === '' ? null : Number(h);
    app.zmen(q => { const r = PRVV.zapisMereni(q, id, pole, h); Object.keys(q).forEach(k => delete q[k]); Object.assign(q, r); });
  });
  $('tabMereni').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    const vse = [...$('tabMereni').querySelectorAll('input')], i = vse.indexOf(e.target);
    e.target.dispatchEvent(new Event('change', { bubbles: true }));
    if (vse[i + 1]) vse[i + 1].focus(); else e.target.blur();
  });
  $('btnSmazMereni').addEventListener('click', () => app.zmen(q => { q.mereni = []; }));

  /** Mapa podložky shora (přední okraj dole): prvky testu, měřicí místa s odchylkou, šrouby s úpravou. */
  function mapaSvg(R, v, tisk) {
    const W = R.W, D = R.D, S = PRVV.srouby(p), body = new Map((v ? v.body : []).map(b => [b.id, b])), sr = new Map((v ? v.srouby : []).map(s => [s.id, s]));
    const fs = Math.max(W, D) / 34, okr = Math.max(W, D) * 0.05;
    let x0 = -W / 2 - okr, x1 = W / 2 + okr, y0 = -D / 2 - okr, y1 = D / 2 + okr;
    for (const s of S) { x0 = Math.min(x0, s.x - 3.2 * fs); x1 = Math.max(x1, s.x + 3.2 * fs); y0 = Math.min(y0, s.y - 3.5 * fs); y1 = Math.max(y1, s.y + 2 * fs); }
    y0 -= 2 * fs;   // místo pro „vpředu“
    const Y = y => -y, c = x => fmt(x, 2).replace(',', '.');
    const vb = `${c(x0)} ${c(Y(y1))} ${c(x1 - x0)} ${c(y1 - y0)}`;
    const e = [];
    e.push(`<rect class="deska" x="${c(-W / 2 - okr)}" y="${c(Y(D / 2 + okr))}" width="${c(W + 2 * okr)}" height="${c(D + 2 * okr)}" rx="${c(okr / 2)}"/>`);
    e.push(`<rect class="plocha-tisku" x="${c(-W / 2)}" y="${c(Y(D / 2))}" width="${c(W)}" height="${c(D)}"/>`);
    const tvar = (t, tr) => {
      if (t.t === 'obd') return `<rect class="${tr}" x="${c(t.x0)}" y="${c(Y(t.y1))}" width="${c(t.x1 - t.x0)}" height="${c(t.y1 - t.y0)}"/>`;
      if (t.t === 'kruh') return `<circle class="${tr}" cx="${c(t.x)}" cy="${c(Y(t.y))}" r="${c(t.r)}"/>`;
      if (t.t === 'ram') return `<rect class="prvek-car" x="${c(t.x0 + t.w / 2)}" y="${c(Y(t.y1 - t.w / 2))}" width="${c(t.x1 - t.x0 - t.w)}" height="${c(t.y1 - t.y0 - t.w)}" stroke-width="${c(t.w)}"/>`;
      if (t.t === 'prsten') return `<circle class="prvek-car" cx="${c(t.x)}" cy="${c(Y(t.y))}" r="${c(t.r - t.w / 2)}" stroke-width="${c(t.w)}"/>`;
      if (t.t === 'cara') return `<line class="prvek-car" x1="${c(t.x0)}" y1="${c(Y(t.y0))}" x2="${c(t.x1)}" y2="${c(Y(t.y1))}" stroke-width="${c(t.w)}"/>`;
      if (t.t === 'poly') return `<polygon class="${tr}" points="${t.body.map(b => c(b[0]) + ',' + c(Y(b[1]))).join(' ')}"/>`;
      return '';
    };
    for (const g of R.skupiny) { for (const t of g.prvky) e.push(tvar(t, 'prvek')); for (const t of g.diry) e.push(tvar(t, 'dira')); }
    for (const m of R.mista) {
      const b = body.get(m.id), trida = tisk ? '' : stavMista(b);
      e.push(`<g class="misto ${trida}"><circle cx="${c(m.x)}" cy="${c(Y(m.y))}" r="${c(fs * 1.05)}"/><text x="${c(m.x)}" y="${c(Y(m.y))}" font-size="${c(fs * 0.9)}">${m.id}</text>`
        + (b && !tisk ? `<text class="hod" x="${c(m.x)}" y="${c(Y(m.y) + fs * 1.9)}" font-size="${c(fs * 0.75)}">${znam(b.d)}</text>` : '') + '</g>');
    }
    for (const s of S) {
      const u = sr.get(s.id);
      e.push(`<g class="sroub"><circle cx="${c(s.x)}" cy="${c(Y(s.y))}" r="${c(fs * 0.9)}"/><text x="${c(s.x)}" y="${c(Y(s.y))}" font-size="${c(fs * 0.62)}">${s.id}</text>`
        + (u && !tisk ? `<text class="akce" x="${c(s.x)}" y="${c(Y(s.y) + fs * 1.9)}" font-size="${c(fs * 0.72)}">${u.akce === 'nechat' ? '✓' : u.akce === 'povolit' ? `pov. ${zlomek(u.otacek)}` : `utáh. ${zlomek(u.otacek)}`}</text>` : '') + '</g>');
    }
    e.push(`<text class="vpredu" x="0" y="${c(Y(y0) - fs * 0.9)}" font-size="${c(fs * 0.8)}">▼ přední okraj podložky</text>`);
    return `<svg class="mapa" viewBox="${vb}" role="img" aria-label="Mapa podložky shora s měřicími místy">${e.join('')}</svg>`;
  }

  /* ---------- tisk ---------- */
  function tiskoveRady(R) {
    const m = PRVV.MATERIALY[p.tisk.material], d = p.vrstva.tryska;
    const r = [
      ['Výška první vrstvy', `${fmt(p.vrstva.prvni, 2)} mm`, 'stejně jako tady – model má přesně tuto tloušťku'],
      ['Šířka čáry první vrstvy', `${fmt(1.05 * d, 2)}–${fmt(1.25 * d, 2)} mm`, 'obvykle 105–125 % trysky'],
      ['Rychlost první vrstvy', `${fmt(p.tisk.rychlost)} mm/s`, 'pomaleji = lepší přilnutí; 15–30 mm/s'],
      ['Teplota podložky', m.podlozka, `${m.nazev}, typické – řiďte se výrobcem filamentu`],
      ['Teplota trysky', m.tryska, 'první vrstva klidně o 5 °C výš'],
      ['Chlazení', 'první vrstva vypnuté', p.tisk.material === 'PLA' ? 'od 2.–3. vrstvy naplno' : 'u PETG/ABS/ASA nízké nebo žádné'],
      ['Obrys (skirt)', '1–2 smyčky', 'předtiskne trysku a ukáže výšku dřív, než začne test'],
      ['Okraj (brim)', 'žádný', ''],
      ['Vzor spodní vrstvy', 'čárový nebo monotónní', 'soustředný jen u kotoučů a kruhů'],
      ['Umístění', 'nepřesouvat', 'STL = jeden objekt, slicer ho vystředí; u 3MF nepoužívejte Uspořádat (Arrange) – rozhází plochy'],
    ];
    $('vTisk').innerHTML = `<table class="tabulka">${r.map(x => `<tr><td>${x[0]}</td><td class="c"><b>${x[1]}</b></td><td>${x[2]}</td></tr>`).join('')}</table>`
      + `<p class="napoveda">Před testem podložku nahřejte aspoň 5 minut a otřete isopropylalkoholem. Odhad: ${R.mista.length} měřicích míst, výška modelu ${fmt(R.H, 2)} mm.</p>`;
  }

  /* ---------- žebříček, sloní noha, kola ---------- */
  function sloniNoha() {
    const s = PRVV.sloniNoha(p), el = $('napSlon');
    if (!s) { el.textContent = ''; return; }
    el.innerHTML = '';
    if (s.osy.length) {
      for (const o of s.osy) { const sp = document.createElement('span'); sp.textContent = `Osa ${o.osa}: změřeno ${fmt(o.namereno, 2)} mm, rozdíl ${znam(o.rozdil, 2)} mm.`; el.append(sp, ' '); }
      const b = document.createElement('b'); b.textContent = s.text; el.append(b);
      return;
    }
    el.textContent = `Posuvkou změřte vnější rozměr plochy ${fmt(p.plochy.velikost, 1)} mm těsně u podložky – co je navíc, je „sloní noha“ (roztlačená první vrstva).`;
  }
  function kola() {
    const K = p.kola, tab = $('tabKola');
    $('sKola').textContent = K.length ? `(${K.length})` : '';
    if (!K.length) { tab.innerHTML = ''; return; }
    const c = (x, d = 3) => (x === null ? '–' : znam(x, d));
    tab.innerHTML = '<tr><th>Kolo</th><th class="c">Míst</th><th class="c">Průměr</th><th class="c">Náklon</th><th class="c">Prohnutí</th><th>Poznámka</th><th></th></tr>'
      + K.map((k, i) => `<tr><td>${i + 1}. <span class="pozn">${esc(k.datum)}</span></td><td class="c">${k.n}</td><td class="c">${c(k.prumer)}</td>`
        + `<td class="c">${k.naklon === null ? '–' : fmt(k.naklon, 3)}</td><td class="c">${k.rozptyl === null ? '–' : fmt(k.rozptyl, 3)}</td><td>${esc(k.poznamka)}</td>`
        + `<td><button class="tl" data-kolo-nacti="${i}" type="button" title="Vrátit měření tohoto kola do tabulky">načíst</button> <button class="tl" data-kolo-smaz="${i}" type="button" aria-label="Smazat kolo ${i + 1}">✕</button></td></tr>`).join('');
  }
  const nahradCely = r => q => { Object.keys(q).forEach(k => delete q[k]); Object.assign(q, r); };
  $('btnUlozKolo').addEventListener('click', () => {
    if (!vyh || !vyh.n) { Dialog.info('Nejdřív zapište měření nebo hodnocení aspoň jednoho místa.'); return; }
    const r = PRVV.ulozKolo(app.p, new Date().toLocaleString('cs-CZ', { dateStyle: 'short', timeStyle: 'short' }), $('f_kpozn').value.trim());
    app.zmen(nahradCely(r)); $('f_kpozn').value = '';
  });
  $('tabKola').addEventListener('click', e => {
    const n = e.target.closest('[data-kolo-nacti]'), d = e.target.closest('[data-kolo-smaz]');
    if (n) { const k = app.p.kola[+n.dataset.koloNacti]; if (k) app.zmen(q => { q.mereni = G3D.kopie(k.mereni); q.mereniRozvrh = k.rozvrh; }); }
    if (d) app.zmen(q => { q.kola.splice(+d.dataset.koloSmaz, 1); });
  });

  /* ---------- síťové vyrovnání (mesh) ---------- */
  const VZOR_MESH = '[bed_mesh default]\nversion = 1\npoints =\n\t-0.045, -0.020, 0.005, 0.030, 0.050\n\t-0.040, -0.015, 0.010, 0.030, 0.045\n\t-0.050, -0.010, 0.020, 0.035, 0.040\n\t-0.060, -0.020, 0.015, 0.030, 0.035\n\t-0.080, -0.035, 0.000, 0.020, 0.030\nx_count = 5\ny_count = 5\nmesh_x_pps = 2\nmesh_y_pps = 2\nalgo = bicubic\ntension = 0.2\nmin_x = 20.0\nmax_x = 200.0\nmin_y = 20.0\nmax_y = 200.0';
  $('btnMeshVzor').addEventListener('click', () => { $('meshText').value = VZOR_MESH; });
  $('btnMeshNacti').addEventListener('click', () => {
    let r;
    try { r = PRVV_MESH.precti($('meshText').value); } catch (e) { Dialog.chyba(e.message); return; }
    app.zmen(q => {
      q.mesh.body = r.body; q.mesh.format = r.format; q.mesh.prvniRadek = r.prvniRadek;
      Object.assign(q.mesh, r.rozsahXY || { minX: 0, maxX: 0, minY: 0, maxY: 0 });   // bez rozsahu ve výpisu = odhad, ne rozsah staré sítě
    });
    app.naplnFormular();
  });
  $('btnMeshSmaz').addEventListener('click', () => { app.zmen(q => { Object.assign(q.mesh, { body: [], format: '', minX: 0, maxX: 0, minY: 0, maxY: 0 }); }); $('meshText').value = ''; });
  /** Barva výšky: modrá (níž) – bílá – červená (výš), t ∈ <-1, 1>. */
  function barvaMesh(t) {
    const S = [[44, 95, 184], [95, 168, 211], [232, 232, 232], [240, 160, 80], [192, 57, 43]];
    const u = (Math.max(-1, Math.min(1, t)) + 1) / 2 * 4, i = Math.min(3, Math.floor(u)), f = u - i;
    const c = S[i].map((v, k) => Math.round(v + (S[i + 1][k] - v) * f));
    return { css: `rgb(${c.join(',')})`, tmava: c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114 < 120 };
  }
  function meshVykresli() {
    const a = PRVV_MESH.analyzuj(p), mapa = $('meshMapa');
    $('sMesh').textContent = a ? fmt(a.rozsah, 2) + ' mm' : '';
    if (!a) {
      mapa.innerHTML = '<p class="napoveda">Vložte výpis síťového vyrovnání z tiskárny a stiskněte Načíst síť – ukáže se mapa nerovností podložky, náklon, prohnutí a úprava šroubů.</p>';
      $('meshLegenda').hidden = true; $('hlaseniMesh').innerHTML = ''; $('vMesh').innerHTML = ''; $('tabSroubyMesh').innerHTML = ''; return;
    }
    const W = p.podlozka.sirka, D = p.podlozka.hloubka, fs = Math.max(W, D) / 34, okr = Math.max(W, D) * 0.05;
    const nx = p.mesh.body[0].length, ny = p.mesh.body.length;
    const dx = nx > 1 ? (a.body[1].x - a.body[0].x) : W, dy = ny > 1 ? (a.body[nx].y - a.body[0].y) : D;
    const amp = Math.max(1e-3, ...a.body.map(b => Math.abs(b.z - a.prumer)));
    let x0 = -W / 2 - okr, x1 = W / 2 + okr, y0 = -D / 2 - okr - 2 * fs, y1 = D / 2 + okr;
    for (const b of a.body) { x0 = Math.min(x0, b.x - dx / 2); x1 = Math.max(x1, b.x + dx / 2); y0 = Math.min(y0, b.y - dy / 2); y1 = Math.max(y1, b.y + dy / 2); }
    for (const s of a.srouby) { x0 = Math.min(x0, s.x - 3.2 * fs); x1 = Math.max(x1, s.x + 3.2 * fs); y0 = Math.min(y0, s.y - 3.5 * fs); y1 = Math.max(y1, s.y + 2 * fs); }
    const Y = y => -y, c = x => fmt(x, 2).replace(',', '.'), e = [];
    e.push(`<rect class="plocha-tisku" x="${c(-W / 2)}" y="${c(Y(D / 2))}" width="${c(W)}" height="${c(D)}"/>`);
    const malo = Math.min(Math.abs(dx), Math.abs(dy)) < 3.2 * fs;
    for (const b of a.body) {
      const col = barvaMesh((b.z - a.prumer) / amp);
      e.push(`<rect x="${c(b.x - dx / 2)}" y="${c(Y(b.y + dy / 2))}" width="${c(dx)}" height="${c(dy)}" fill="${col.css}" stroke="rgba(0,0,0,.15)" stroke-width="0.3"/>`);
      if (!malo) e.push(`<text class="bunka-text" x="${c(b.x)}" y="${c(Y(b.y))}" font-size="${c(Math.min(fs * 0.85, Math.abs(dx) / 4.2))}"${col.tmava ? ' style="fill:#fff"' : ''}>${znam(b.z, 3)}</text>`);
    }
    for (const s of a.srouby) e.push(`<g class="sroub"><circle cx="${c(s.x)}" cy="${c(Y(s.y))}" r="${c(fs * 0.9)}"/><text x="${c(s.x)}" y="${c(Y(s.y))}" font-size="${c(fs * 0.62)}">${s.id}</text>`
      + `<text class="akce" x="${c(s.x)}" y="${c(Y(s.y) + fs * 1.9)}" font-size="${c(fs * 0.72)}">${s.akce === 'nechat' ? '✓' : s.akce === 'povolit' ? `pov. ${zlomek(s.otacek)}` : `utáh. ${zlomek(s.otacek)}`}</text></g>`);
    e.push(`<text x="0" y="${c(Y(y0) - fs * 0.9)}" font-size="${c(fs * 0.8)}">▼ přední okraj podložky</text>`);
    mapa.innerHTML = `<svg viewBox="${c(x0)} ${c(Y(y1))} ${c(x1 - x0)} ${c(y1 - y0)}" role="img" aria-label="Mapa výšek podložky ze síťového vyrovnání">${e.join('')}</svg>`;
    $('meshLegenda').hidden = false; $('meshMin').textContent = znam(a.prumer - amp, 3); $('meshMax').textContent = znam(a.prumer + amp, 3);
    const ul = $('hlaseniMesh'); ul.innerHTML = '';
    for (const x of a.hlaseni) { const li = document.createElement('li'); li.className = x.uroven; li.textContent = x.text; ul.appendChild(li); }
    const box = G3D.dlazdice;
    $('vMesh').innerHTML = box('Síť', `${nx} × ${ny} bodů`, `${esc(p.mesh.format || 'načtená síť')} · X ${fmt(a.rozsahXY.minX)}–${fmt(a.rozsahXY.maxX)}, Y ${fmt(a.rozsahXY.minY)}–${fmt(a.rozsahXY.maxY)}${a.rozsahXY.odhad ? ' (odhad)' : ''}`)
      + box('Rozsah', `${fmt(a.rozsah, 3)} mm`, `od ${znam(a.min, 3)} do ${znam(a.max, 3)}`, a.rozsah <= 0.1 ? 'ok-t' : a.rozsah > 0.3 ? 'chyba-t' : 'mez-t')
      + box('Náklon', `${znam(a.naklonX, 3)} / ${znam(a.naklonY, 3)} mm`, 'zleva doprava / zepředu dozadu')
      + box('Prohnutí', `${fmt(a.zbytek, 3)} mm`, 'po odečtení náklonu – šrouby nespraví')
      + box('Směrodatná odchylka', `${fmt(a.std, 3)} mm`, '');
    $('tabSroubyMesh').innerHTML = a.srouby.length ? '<tr><th>Šroub</th><th class="c">Podložku</th><th class="c">Otáčky</th><th>Co udělat</th></tr>' + a.srouby.map(s =>
      `<tr><td><b>${s.id}</b> <span class="pozn">${s.nazev}</span></td><td class="c">${s.akce === 'nechat' ? '–' : s.zved > 0 ? `zvednout ${fmt(Math.abs(s.zved), 3)} mm` : `snížit ${fmt(Math.abs(s.zved), 3)} mm`}</td>`
      + `<td class="c">${s.akce === 'nechat' ? '–' : zlomek(s.otacek) + ` (${fmt(s.uhel, 0)}°)`}</td><td class="akce ${s.akce === 'nechat' ? 'ok-t' : 'mez-t'}">${s.akce === 'nechat' ? 'nechat' : s.akce === 'povolit' ? `povolit o ${zlomek(s.otacek)} otáčky` : `utáhnout o ${zlomek(s.otacek)} otáčky`}</td></tr>`).join('') : '';
  }

  /* ---------- nabídky, export ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_prvni_vrstva_gui', pohled: j => nahled.pohled(j) });
  for (const v of PRVV.PREDVOLBY) {
    const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
    b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
    b.addEventListener('click', () => app.nahrad(PRVV.predvolba(v.id, app.p)));
    $('seznamPredvoleb').appendChild(b);
  }
  function lzeExport() {
    if (!model) { Dialog.chyba(chybaStavby || 'Geometrické jádro se ještě načítá.'); return false; }
    return true;
  }
  function exportStl() { if (lzeExport()) app.stahni(KRAB.stlBinarni(model.dily, 'prvni vrstva - github_site'), app.jmeno('.stl'), 'model/stl'); }
  $('btnStl').addEventListener('click', exportStl);
  $('btn3mf').addEventListener('click', () => { if (lzeExport()) app.stahni(KRAB.soubor3mf(model.dily, app.p.nazev || 'Kalibrace první vrstvy'), app.jmeno('.3mf'), 'model/3mf'); });
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model || model.dily.length < 2 || model.dily.length > 30) return;
    for (const d of model.dily) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">jen tento objekt, na svém místě</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni([d], 'prvni vrstva - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  /** Záznamový list / protokol: mapa míst a tabulka – prázdná k vyplnění perem, s měřením vyplněná i s doporučením. */
  $('btnList').addEventListener('click', () => {
    const R = model ? model.rozvrh : PRVV.rozvrh(p), t = PRVV.tiskarna(p.podlozka.tiskarna), v = vyh || PRVV.vyhodnot(p);
    const zap = new Map(p.mereni.map(m => [m.id, m])), body = new Map(v.body.map(b => [b.id, b])), vypl = v.n > 0;
    const oko = z => (z && z.oko !== null ? (OKO_VOLBY.find(o => o[0] === String(z.oko)) || ['', ''])[1] : '');
    let h = `<h2>${esc(p.nazev || 'Kalibrace první vrstvy')}${vypl ? ' – protokol' : ''}</h2>`
      + `<p>${esc(PRVV.NAZVY.druh[p.druh])} · ${t.x ? esc(t.nazev) + ' · ' : ''}tisková plocha ${fmt(R.W)} × ${fmt(R.D)} mm · první vrstva ${fmt(p.vrstva.prvni, 2)} mm`
      + `${p.vrstva.pocet > 1 ? ` · ${p.vrstva.pocet} vrstvy, model ${fmt(R.H, 2)} mm` : ''} · ${PRVV.MATERIALY[p.tisk.material].nazev} · datum: ${vypl ? esc(new Date().toLocaleDateString('cs-CZ')) : '………………'}</p>`
      + mapaSvg(R, vypl ? v : null, !vypl)
      + `<table><tr><th>Místo</th><th>Tloušťka (mm)</th><th>Okem (▲ vysoko / ✔ / ▼ nízko)</th><th>Odchylka</th><th>Poznámka</th></tr>`
      + R.mista.map(m => { const z = zap.get(m.id), b = body.get(m.id);
        return `<tr><td><b>${m.id}</b></td><td class="prazdne">${z ? esc(z.t) : ''}</td><td class="prazdne">${esc(oko(z))}</td><td>${b ? znam(b.d) + ' mm' : ''}</td><td></td></tr>`; }).join('') + '</table>'
      + `<p>Má být ${fmt(R.H, 2)} mm.${vypl ? '' : ' Hodnoty pak zapište do záložky Vyhodnocení.'}</p>`;
    if (vypl) {
      h += '<h2>Doporučení</h2><ul>' + v.hlaseni.map(x => `<li>${esc(x.text)}</li>`).join('') + '</ul>';
      if (v.srouby.length) h += '<table><tr><th>Šroub</th><th>Podložku</th><th>Co udělat</th></tr>' + v.srouby.map(s => `<tr><td>${s.id} (${esc(s.nazev)})</td><td>${s.akce === 'nechat' ? '–' : (s.zved > 0 ? `zvednout ${fmt(Math.abs(s.zved), 2)} mm` : `snížit ${fmt(Math.abs(s.zved), 2)} mm`)}</td><td>${s.akce === 'nechat' ? 'nechat' : s.akce === 'povolit' ? `povolit o ${zlomek(s.otacek)} otáčky` : `utáhnout o ${zlomek(s.otacek)} otáčky`}</td></tr>`).join('') + '</table>';
      const sl = PRVV.sloniNoha(p);
      if (sl && sl.text) h += `<p>${esc(sl.text)}</p>`;
    }
    $('listTisk').innerHTML = h;
    window.print();
  });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPodlozka', h => nahled.prepni('podlozka', h), true);
  app.prepinac('tMista', h => nahled.prepni('mista', h), true);
  app.prepinac('tPrevyseni', h => nahled.prepni('prevyseni', h), true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);

  /* ---------- start ---------- */
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaStavby = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; prepocitej(); },
    },
  });
  window.PRVV_UI = { get p() { return app.p; }, get model() { return model; }, get vyh() { return vyh; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, mapaSvg, zlomek };
})();
