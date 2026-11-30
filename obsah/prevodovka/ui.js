/* Převodovka na míru – ovládání stránky nad gen3d/aplikace.js (jen to, co je pro převodovku zvláštní):
   viditelnost polí, varianty, ruční úprava zubů, výsledky, výpočty, kusovník, režimy náhledu s animací, export, výkres. */
/* global PREVOD, PREVOD_VYK, PREVOD_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const K = PREVOD, fmt = K.fmt;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let p, wasm = null, model = null, R = null, chybaStavby = '', chybaJadra = '';
  const stavZobr = { rezim: 'sestava', fi: 0, anim: false };
  const nahled = PREVOD_NAHLED.vytvorNahled($('platno'));

  const app = G3D.aplikace({
    typ: 'prevodovka', nazev: 'Převodovka na míru', klic: 'webapp_prevodovka', soubor: 'prevodovka',
    normalizuj: K.normalizuj, vychozi: () => K.predvolba('motor10'),
    ulozProjekt: K.ulozProjekt, nactiProjekt: K.nactiProjekt, popis: K.popis,
    predNaplnenim: q => predNaplnenim(q),
    viditelnost: () => viditelnost(),
    prepocitej: () => prepocitej(),
    png: () => nahled.png(), pohled: j => nahled.pohled(j),
    exportStl: () => exportVse('stl'),
    nahodny: q => K.nahodny(q),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(kusy(dilyKTisku()), app.p.nazev || 'Převodovka'), pripona: '.3mf' } : null),
    zkratky: { r: 'tRez', h: 'tHrany', m: 'tTisk', p: 'tPrevisy', l: 'tPravitka', v: 'tVicko', a: 'tAnimace' },
    diry: true,
    zmenaTematu: () => prepocitej(),
  });

  /* ---------- formulář ---------- */
  const moznosti = (sel, pol) => { sel.innerHTML = pol.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join(''); };
  moznosti($('f_mat'), Object.entries(K.MATERIALY).map(([k, m]) => [k, m.nazev]));
  function predNaplnenim(q) {
    // nabídka ložisek podle průměru hřídele
    for (const [id, role] of [['f_lv', 'vstup'], ['f_ly', 'vystup'], ['f_lm', 'mezi']]) {
      const d = q.hridel[role], seznam = K.loziskaPro(d), a = K.lozisko(Object.assign({}, q, { ulozeni: Object.assign({}, q.ulozeni, { [role]: 'auto' }) }), role);
      const pol = [['auto', `automaticky${a && !a.pouzdro ? ' – ' + a.o : ''}`]].concat(seznam.map(l => [l.o, `${l.o} (${fmt(l.d, 1)} × ${fmt(l.D, 1)} × ${fmt(l.B, 1)})`]));
      if (q.ulozeni[role] !== 'auto' && !pol.some(x => x[0] === q.ulozeni[role])) pol.push([q.ulozeni[role], q.ulozeni[role] + ' (nesedí)']);
      moznosti($(id), pol);
    }
    // ruční zuby
    const s = q.rucne.stupne;
    $('tabRucne').innerHTML = s.length ? '<tr><th>Stupeň</th><th class="c">z hnací</th><th class="c">z hnané</th><th class="c">modul</th></tr>' + s.map((_, k) =>
      `<tr><td>${k + 1}.</td><td><input type="text" inputmode="numeric" data-p="rucne.stupne.${k}.za" aria-label="Zuby hnacího kola ${k + 1}. stupně"></td>`
      + `<td><input type="text" inputmode="numeric" data-p="rucne.stupne.${k}.zb" aria-label="Zuby hnaného kola ${k + 1}. stupně"></td>`
      + `<td><input type="text" inputmode="decimal" data-p="rucne.stupne.${k}.m" data-krok="0.25" aria-label="Modul ${k + 1}. stupně"></td></tr>`).join('') : '';
  }
  const seznam = a => (a || '').split(/\s+/).filter(Boolean);

  function viditelnost() {
    p = app.p;
    document.querySelectorAll('[data-sikme],[data-lozisko],[data-pouzdro],[data-nesouosa]').forEach(el => {
      const d = el.dataset;
      let vid = true;
      if (d.sikme && !p.kola.sikme) vid = false;
      if (d.lozisko && p.ulozeni.typ !== 'lozisko') vid = false;
      if (d.pouzdro && p.ulozeni.typ !== 'pouzdro') vid = false;
      if (d.nesouosa && p.cil.usporadani === 'souosa') vid = false;
      el.hidden = !vid;
    });
    document.querySelectorAll('#paletaUsporadani button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.usp === p.cil.usporadani)));
    $('rucneObal').hidden = !p.rucne.zapnuto;
    $('btnRucneVyp').hidden = !p.rucne.zapnuto;
    $('btnRucne').hidden = p.rucne.zapnuto;
    $('napCil').textContent = p.cil.druh === 'pomala'
      ? `Výstup se točí ${fmt(p.cil.pomer, 2)}× pomaleji a s ${fmt(p.cil.pomer, 1)}× větším momentem (bez ztrát). Nejvýš ~${fmt(K.MAX_STUPEN, 1)} na stupeň.`
      : `Výstup se točí ${fmt(p.cil.pomer, 2)}× rychleji, moment klesne ${fmt(p.cil.pomer, 1)}×.`;
    $('napHridele1').textContent = {
      D: 'D-profil: hřídel s ploškou (motorky, broušená plocha) – kola ji obejmou dírou ve tvaru D.',
      sestihran: 'Šestihran: tištěná hřídel se šestihranem mezi ložisky a kruhovými čepy v ložiskách; kola mají šestihrannou díru.',
      pero: 'Pero DIN 6885 ve vstupním pastorku a výstupním kole (hřídel s drážkou).',
      stavaci: 'Stavěcí šroub M3 do matice v náboji vstupního pastorku a výstupního kola; dvojkola jen nasunutá.',
    }[p.hridel.prenos];
    $('napHridele2').textContent = p.hridel.material === 'tisk' ? 'Hřídele se tisknou naplocho.' : 'Délky ocelových tyčí jsou v kusovníku.';
    $('napZatizeni').textContent = p.zatizeni.moment > 0 ? 'Modul každého stupně se volí tak, aby zub vydržel moment s požadovanou bezpečností (Lewis).' : 'Moment 0 = bez výpočtu pevnosti, všechny stupně mají nejmenší modul.';
    $('napKola').textContent = `Šířka automaticky = 6 × modul. Pastorky pod 17 zuby mají kladné posunutí profilu (bez podřezání), protikolo záporné – osová vzdálenost zůstává.`;
    $('napUlozeni').textContent = p.ulozeni.typ === 'lozisko' ? 'Ložiska sedí v kapsách ve dně a ve víku; pod vnitřním kroužkem je odlehčení, aby se netřel o plast.' : 'Kluzná pouzdra jsou díry v nálitcích skříně – mazat, vhodné pro pomalé otáčky.';
  }

  document.querySelectorAll('#paletaUsporadani button').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.usp !== app.p.cil.usporadani) app.zmen(q => { q.cil.usporadani = b.dataset.usp; q.varianta = 0; q.rucne.zapnuto = false; });
  }));
  for (const b of document.querySelectorAll('#paletaUsporadani button')) {
    const c = b.cloneNode(true); c.className = 'pol'; c.setAttribute('role', 'menuitem'); c.removeAttribute('aria-pressed');
    c.addEventListener('click', () => b.click());
    $('seznamUsporadani').appendChild(c);
  }
  $('btnRucne').addEventListener('click', () => {
    const r = R && R.ok ? R : K.rozvrh(app.p);
    if (!r.ok) { Dialog.chyba('Není vybraná žádná varianta – nejdřív upravte zadání.'); return; }
    app.zmen(q => { q.rucne = { zapnuto: true, stupne: r.st.map(s => ({ za: s.za, zb: s.zb, m: s.m })) }; });
    app.naplnFormular();
  });
  $('btnRucneVyp').addEventListener('click', () => { app.zmen(q => { q.rucne.zapnuto = false; }); app.naplnFormular(); });

  /* ---------- přepočet ---------- */
  function prepocitej() {
    p = app.p;
    nahled.barvy(css('--border-strong'), css('--border'), css('--text'));
    R = K.rozvrh(p);
    let H = K.kontroly(p, R);
    model = null;
    const chyby = H.some(h => h.uroven === 'chyba');
    chybaStavby = chybaJadra;
    if (wasm && !chyby) {
      try {
        model = K.postav(wasm, p, { kalibrace: stavZobr.rezim === 'kalibrace' || p.tisk.kalibrace });
        H = H.concat(kontrolyModelu());
        chybaStavby = '';
      } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); }
    } else if (wasm && chyby) chybaStavby = '';
    const st = $('stav3d');
    st.textContent = wasm ? (chybaStavby || (chyby ? 'Model se sestaví po opravě chyb (záložka Kontrola).' : '')) : chybaStavby || 'Načítám geometrické jádro…';
    st.classList.toggle('chyba', !!chybaStavby || chyby);
    zobraz(false);
    app.hlaseni(H, { chybaStavby, boxy: ['boxZadani', 'boxNavrh'] });
    varianty();
    vypisVysledky();
    vypisVypocty();
    souhrny();
    exportDilu();
  }
  /** Těsnost dílů a převisy v tiskové poloze (měřené na síti). */
  function kontrolyModelu() {
    const H = [], u = p.tisk.uhel;
    for (const d of model.tisk.concat(model.kalibrace)) {
      if (d.teles > 1) H.push({ uroven: 'chyba', pole: null, text: `${d.nazev}: díl se rozpadl na ${d.teles} tělesa.` });
      if (d.druh === 'hridel') continue;     // ležící hřídel – spodní oblouk čepů je krátký převis
      const r = G3D.rozborTisku(G3D.tiskoveRozlozeni([d], 1)[0], u);
      if (r.previs > 3) H.push({ uroven: r.previs > 25 ? 'varovani' : 'info', pole: ['tisk.uhel'], text: `${d.nazev}: převis nad ${fmt(u, 0)}° od svislice ${fmt(r.previs, 0)} mm².` });
    }
    return H;
  }
  const hustota = d => (K.MATERIALY[p.kola.material].kov && d.druh !== 'kolo' ? 1.27 : K.MATERIALY[p.kola.material].hustota);
  function dilyKTisku() { return model ? model.tisk.concat(p.tisk.kalibrace ? model.kalibrace : []) : []; }
  const box = G3D.dlazdice;
  const nStupnu = n => `${n} ${n === 1 ? 'stupeň' : n < 5 ? 'stupně' : 'stupňů'}`;

  function varianty() {
    const el = $('seznamVariant'), nv = R.nv;
    if (!nv.varianty.length) {
      el.innerHTML = '<p class="varianty-prazdne">Žádná varianta nevyhovuje – důvod a opravu najdete v záložce ✔ Kontrola.</p>';
      $('napVarianty').textContent = ''; return;
    }
    const vyb = Math.min(p.varianta, nv.varianty.length - 1);
    el.innerHTML = nv.varianty.map((v, i) => `<button type="button" class="varianta" data-varianta="${i}" aria-pressed="${i === vyb && !p.rucne.zapnuto}">`
      + `<span class="vh"><span>${i + 1}. ${K.textPrevodu(v.i, 3)} · <span>${nStupnu(v.N)}</span></span><span>${esc(K.NAZVY.typ[v.typ])}</span></span>`
      + `<span class="vz">${v.st.map(s => `${s.za}/${s.zb} m${fmt(s.m, 2)}`).join(' · ')}<br>${fmt(v.D, 0)} × ${fmt(v.S, 0)} × ${fmt(v.V, 0)} mm · odchylka ${fmt(100 * v.chyba, 2)} %</span>`
      + `${(v.stitky || []).map(t => `<span class="stitek">${esc(t)}</span>`).join('')}</button>`).join('');
    $('napVarianty').textContent = `Vyzkoušeno ${nv.diag.zkouseno} rozmístění, vyhovělo ${nv.vsech} (${nv.cas} ms). Klepnutím vyberte variantu; ruční úprava zuby a moduly vybrané varianty přepíše.`;
  }
  $('seznamVariant').addEventListener('click', e => {
    const b = e.target.closest('[data-varianta]'); if (!b) return;
    app.zmen(q => { q.varianta = Number(b.dataset.varianta); q.rucne.zapnuto = false; });
    app.naplnFormular();
  });

  function vypisVysledky() {
    const el = $('vVysledky'), karta = $('karta3d');
    if (!R.ok) { el.innerHTML = box('Návrh', 'bez varianty', 'viz záložka Kontrola', 'chyba-t'); $('tabStupne').innerHTML = ''; karta.innerHTML = ''; $('vSit').innerHTML = ''; kusovnik(); tiskInfo(); return; }
    const { D, S, V } = R.rozmery;
    let h = box('Převod', K.textPrevodu(R.i, 3), `cíl ${p.cil.druh === 'rychla' ? fmt(p.cil.pomer, 2) + ' : 1' : '1 : ' + fmt(p.cil.pomer, 2)} · odchylka ${fmt(100 * R.chyba, 2)} %`, R.chyba <= p.cil.odchylka / 100 + 1e-9 ? 'ok-t' : 'mez-t');
    h += box('Stupně', nStupnu(R.N), `${K.NAZVY.typ[R.v.typ]} · výstup ${R.w[R.N] > 0 ? 'stejně' : 'opačně'} než vstup`);
    h += box('Skříň', `${fmt(D, 0)} × ${fmt(S, 0)} × ${fmt(V, 0)} mm`, `povoleno ${fmt(p.max.d, 0)} × ${fmt(p.max.s, 0)} × ${fmt(p.max.v, 0)}`);
    if (model) {
      const dily = dilyKTisku(), sad = p.tisk.kusu;
      const Vo = dily.reduce((s, d) => s + d.objem, 0) * sad, g = dily.reduce((s, d) => s + d.objem * hustota(d), 0) / 1000 * sad;
      const od = G3D.odhadTisku(Vo, 1, { dilu: dily.length * sad });
      h += box('Objem', `${fmt(Vo / 1000, 1)} cm³`, `${dily.length * sad} tištěných dílů`);
      h += box('Hmotnost', `${fmt(g, g < 10 ? 1 : 0)} g`, `${K.MATERIALY[p.kola.material].nazev}, plné díly`);
      h += box('Filament', `${fmt(od.metru, 1)} m`, 'průměr 1,75 mm, plné díly');
      h += box('Doba tisku', `≈ ${od.minut < 60 ? od.minut + ' min' : fmt(od.minut / 60, 1) + ' h'}`, 'hrubý odhad');
      karta.innerHTML = `<div class="titul">Převodovka</div><b>${K.textPrevodu(R.i, 2)}</b> · ${nStupnu(R.N)}<br>${fmt(D, 0)} × ${fmt(S, 0)} × ${fmt(V, 0)} mm · <b>${fmt(g, 0)}</b> g`;
      $('vSit').innerHTML = model.tisk.concat(model.kalibrace).map(d => { const k = KRAB.kontrolaSite(d.poz, d.idx); return box('Síť – ' + d.nazev, k.uzavrena ? '✔ těsná' : '✖ netěsná', `${k.trojuhelniku} trojúhelníků, ${d.teles} těleso`, k.uzavrena && d.teles === 1 ? 'ok-t' : 'chyba-t'); }).join('')
        + box('Stavba', `${model.cas} ms`, 'manifold-3d');
    } else {
      h += box('Model', wasm ? 'nesestaven' : 'načítám…', chybaStavby || (wasm ? 'opravte chyby v záložce Kontrola' : ''));
      karta.innerHTML = ''; $('vSit').innerHTML = '';
    }
    el.innerHTML = h;
    $('tabStupne').innerHTML = '<tr><th>Stupeň</th><th class="c">zuby</th><th class="c">i</th><th class="c">modul</th><th class="c">a<sub>w</sub></th><th class="c">šířka</th><th class="c">posunutí x</th><th class="c">ε</th><th class="c">d<sub>a</sub></th></tr>'
      + R.st.map((s, k) => `<tr><td>${k + 1}.</td><td class="c">${s.za} / ${s.zb}</td><td class="c">${fmt(s.i, 3)}</td><td class="c">${fmt(s.m, 2)}</td><td class="c">${fmt(s.aw, 2)}</td><td class="c">${fmt(s.b, 1)}</td>`
        + `<td class="c">${fmt(s.x1, 2)} / ${fmt(s.x2, 2)}</td><td class="c">${fmt(s.eps, 2)}</td><td class="c">${fmt(2 * s.raA, 2)} / ${fmt(2 * s.raB, 2)}</td></tr>`).join('');
    kusovnik();
    tiskInfo();
  }
  function vypisVypocty() {
    if (!R.ok) { $('vVypocty').innerHTML = ''; $('tabHridele').innerHTML = ''; $('tabPevnost').innerHTML = ''; return; }
    const v = K.vypocty(p, R), N = R.N, vy = v.hridele[N];
    const proc = x => `${fmt(100 * x, 1)} %`;
    let h = box('Skutečný převod', K.textPrevodu(R.i, 4), `odchylka od cíle ${fmt(100 * R.chyba, 3)} %`);
    h += box('Účinnost', proc(v.eta), `${proc(R.o.mat.eta)} na stupeň (${nStupnu(N)})`);
    h += box('Otáčky výstupu', `${fmt(vy.n, vy.n < 10 ? 2 : 1)} ot/min`, `${vy.smer > 0 ? 'stejný' : 'opačný'} směr než vstup`);
    h += box('Moment výstupu', `${fmt(vy.T, vy.T < 1 ? 3 : 2)} N·m`, `vstup ${fmt(p.zatizeni.moment, 3)} N·m × i × η`);
    h += box('Výkon', `${fmt(v.P1, 2)} W → ${fmt(v.P2, 2)} W`, `ztráta ${fmt(v.P1 - v.P2, 2)} W teplem`);
    const vmax = Math.max(...v.st.map(s => s.v));
    h += box('Obvodová rychlost', `${fmt(vmax, 2)} m/s`, vmax > 5 ? 'vysoká – mazat, počítat s hlukem' : 'nejrychlejší stupeň', vmax > 5 ? 'mez-t' : '');
    if (p.zatizeni.moment > 0) h += box('Nejmenší bezpečnost', Number.isFinite(v.Smin) ? fmt(v.Smin, 2) : '∞', `požadováno ${fmt(p.kola.bezpecnost, 1)} · ${K.MATERIALY[p.kola.material].nazev} σ ${K.MATERIALY[p.kola.material].sigma} MPa`, v.Smin < 1 ? 'chyba-t' : v.Smin < p.kola.bezpecnost ? 'mez-t' : 'ok-t');
    h += box('Osové vzdálenosti', R.st.map(s => fmt(s.aw, 2)).join(' · ') + ' mm', R.souosa ? 'souosá – vstup a výstup v ose' : K.NAZVY.typ[R.v.typ]);
    $('vVypocty').innerHTML = h;
    $('tabHridele').innerHTML = '<tr><th>Hřídel</th><th class="c">Ø</th><th>Uložení</th><th class="c">ot/min</th><th class="c">N·m</th><th class="c">W</th><th class="c">směr</th></tr>'
      + R.hridele.map(hr => {
        const x = v.hridele[hr.s], l = R.loziska.find(q => q.s === hr.s);
        return `<tr><td>${hr.role === 'vstup' ? 'vstup' : hr.role === 'vystup' ? 'výstup' : 'mezihřídel ' + hr.s}</td><td class="c">${fmt(hr.d, 1)}</td><td>${l ? (l.l.pouzdro ? 'kluzné pouzdro' : esc(l.l.o)) : ''}</td>`
          + `<td class="c">${fmt(x.n, x.n < 10 ? 2 : 1)}</td><td class="c">${fmt(x.T, 3)}</td><td class="c">${fmt(x.P, 2)}</td><td class="c">${x.smer > 0 ? '↻' : '↺'}</td></tr>`;
      }).join('');
    $('tabPevnost').innerHTML = '<tr><th>Stupeň</th><th class="c">F<sub>t</sub> N</th><th class="c">v m/s</th><th class="c">σ hnací / hnané MPa</th><th class="c">bezpečnost</th><th class="c">F<sub>a</sub> N</th></tr>'
      + v.st.map((s, k) => `<tr><td>${k + 1}.</td><td class="c">${fmt(s.Ft, 1)}</td><td class="c">${fmt(s.v, 2)}</td><td class="c">${fmt(s.sa, 1)} / ${fmt(s.sb, 1)}</td>`
        + `<td class="c ${Math.min(s.Sa, s.Sb) < 1 ? 'chyba-t' : Math.min(s.Sa, s.Sb) < p.kola.bezpecnost ? 'mez-t' : 'ok-t'}">${Number.isFinite(s.Sa) ? fmt(Math.min(s.Sa, s.Sb), 2) : '∞'}</td><td class="c">${fmt(s.Fa, 1)}</td></tr>`).join('');
  }
  function tiskInfo() {
    const g = G3D.dlazdice;
    if (!R.ok) { $('vTisk').innerHTML = ''; return; }
    let h = g('Kola', 'naplocho', R.dily.some(d => d.kola.length === 2) ? 'dvojkola větším kolem dolů' : '');
    h += g('Spodek skříně', 'dnem dolů', 'kapsy ložisek nahoru, matice zespodu');
    h += g('Víko', 'vzhůru nohama', 'límec a nálitky nahoru');
    if (p.hridel.material === 'tisk') h += g('Hřídele', 'naplocho', p.hridel.prenos === 'sestihran' ? 'na ploše šestihranu' : 'na plošce D');
    $('vTisk').innerHTML = h;
  }
  function polozkyKusovniku() {
    const r = [];
    if (!R.ok) return r;
    const MK = K.MATERIALY[p.kola.material].nazev, mt = K.MATERIALY[p.kola.material].kov ? 'PETG' : MK;
    for (const d of R.dily) r.push([d.nazev, 1, `tisk, ${MK}`]);
    r.push(['Skříň – spodek', 1, `tisk, ${mt}`], ['Skříň – víko', 1, `tisk, ${mt}`]);
    const tr = new Map();
    for (const t of R.trubky) { const L = t.z1 - t.z0 - 0.1, n = `${L < 2.5 ? 'Podložka' : 'Distanční trubka'} Ø ${fmt(t.d + 2 * t.t, 1)}/${fmt(t.d, 1)} × ${fmt(L, 1)}`; tr.set(n, (tr.get(n) || 0) + 1); }
    for (const [n, ks] of tr) r.push([n, ks, `tisk, ${mt}`]);
    const loz = new Map();
    for (const l of R.loziska) if (!l.l.pouzdro) { const n = `Ložisko ${l.l.o} (${fmt(l.l.d, 1)} × ${fmt(l.l.D, 1)} × ${fmt(l.l.B, 1)})`; loz.set(n, (loz.get(n) || 0) + 1); }
    for (const [n, ks] of loz) r.push([n, ks, 'kuličkové, 2RS/ZZ']);
    for (const h of R.hridele) {
      const jm = h.role === 'vstup' ? 'vstup' : h.role === 'vystup' ? 'výstup' : 'mezihřídel ' + h.s;
      if (p.hridel.material === 'tisk') r.push([`Hřídel ${jm} Ø ${fmt(h.d, 1)} × ${fmt(h.delka, 1)}`, 1, `tisk, ${mt}`]);
      else r.push([`Ocelová tyč Ø ${fmt(h.d, 1)} × ${fmt(h.delka, 1)} (${jm})`, 1, (h.role === 'mezi' || p.hridel.prenos === 'stavaci') ? 'h6, broušená' : p.hridel.prenos === 'D' ? 's ploškou na ' + fmt(0.9 * h.d, 1) : p.hridel.prenos === 'pero' ? 's drážkou pro pero' : 'šestihran s čepy']);
    }
    const S = p.skrin.sroub, sr = K.delkaSroubu(R, p);
    if (sr.L) r.push([`Šroub ${S} × ${sr.L}`, 4, 'ISO 4762 (imbus)'], [`Matice ${S}`, 4, 'ISO 4032']);
    else r.push([`Závitová tyč ${S} × ${Math.ceil(R.skrin.V + 6)}`, 4, 'DIN 975'], [`Matice ${S}`, 8, 'ISO 4032']);
    if (p.skrin.montaz !== 'zadna') r.push([`Šroub ${S} do podkladu`, 4, p.skrin.montaz === 'patky' ? 'patky' : 'příruba']);
    const pevne = R.dily.filter(d => d.kola.length === 1);
    if (p.hridel.prenos === 'stavaci') r.push(['Stavěcí šroub M3 × 6', pevne.length, 'ISO 4026'], ['Matice M3 do náboje', pevne.length, 'ISO 4032']);
    if (p.hridel.prenos === 'pero') for (const d of pevne) { const pr = K.pero(d.d); if (pr) r.push([`Pero ${pr.b} × ${pr.h} × ${fmt(d.kola[0].b, 0)}`, 1, 'DIN 6885 A']); }
    const ven = R.hridele.filter(h => h.vycniva).length;
    if (ven) r.push(['Pojistný nebo stavěcí kroužek', ven, 'na vyčnívající hřídel']);
    r.push(['Mazivo na zuby', 1, 'PTFE / silikonová vazelína']);
    return r;
  }
  function kusovnik() {
    $('tabKusovnik').innerHTML = '<tr><th>Díl</th><th class="c">ks</th><th>Pozn.</th></tr>' + polozkyKusovniku().map(([n, ks, poz]) => `<tr><td>${esc(n)}</td><td class="c">${ks}</td><td>${esc(poz || '')}</td></tr>`).join('');
  }
  function souhrny() {
    const S = TrubkyGui.souhrn;
    S('sCil', `${p.cil.druh === 'rychla' ? fmt(p.cil.pomer, 2) + ' : 1' : '1 : ' + fmt(p.cil.pomer, 2)} ± ${fmt(p.cil.odchylka, 1)} %`, true);
    S('sMax', `${fmt(p.max.d, 0)} × ${fmt(p.max.s, 0)} × ${fmt(p.max.v, 0)}`, true);
    S('sHridele', `Ø ${fmt(p.hridel.vstup, 1)} / ${fmt(p.hridel.vystup, 1)} · ${K.NAZVY.prenos[p.hridel.prenos]}`, true);
    S('sZatizeni', `${fmt(p.zatizeni.moment, 3)} N·m · ${K.MATERIALY[p.kola.material].nazev}`, true);
    S('sVarianty', R.ok ? `${R.nv.varianty.length} · ${p.rucne.zapnuto ? 'ručně' : 'č. ' + (Math.min(p.varianta, R.nv.varianty.length - 1) + 1)}` : 'žádná', R.ok);
    S('sKola', `m ≥ ${fmt(p.kola.minModul, 2)} · ${p.kola.sikme ? 'šikmé ' + fmt(p.kola.beta, 0) + '°' : 'přímé'}`, true);
    S('sUlozeni', p.ulozeni.typ === 'lozisko' ? 'ložiska' : 'pouzdra', true);
    S('sSkrin', `${K.NAZVY.montaz[p.skrin.montaz]} · ${p.skrin.sroub}`, true);
  }

  /* ---------- náhled ---------- */
  const posunZ = (d, dz) => { if (!dz) return d; const P = new Float32Array(d.poz); for (let i = 2; i < P.length; i += 3) P[i] += dz; return Object.assign({}, d, { poz: P }); };
  function dilyRezimu(r) {
    const vic = $('tVicko').getAttribute('aria-pressed') === 'true';
    const sest = model.dily.filter(d => d.sestava);
    if (r === 'kola') return sest.filter(d => d.druh === 'kolo' || d.druh === 'tyc' || d.druh === 'trubka');
    if (r === 'rozlozena') { const V = R.skrin.V; return sest.map(d => posunZ(d, d.druh === 'viko' ? V * 1.1 + 25 : d.druh === 'skrin' ? 0 : 12 + 0.35 * V)); }
    return sest.filter(d => vic || d.druh !== 'viko');
  }
  function zobraz(novyPohled) {
    if (stavZobr.novy) { novyPohled = true; stavZobr.novy = false; }
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === stavZobr.rezim)));
    document.querySelectorAll('[data-rezimy]').forEach(el => { el.hidden = !seznam(el.dataset.rezimy).includes(stavZobr.rezim); });
    $('legPrevisy').hidden = !((stavZobr.rezim === 'tisk' || stavZobr.rezim === 'kalibrace') && nahled.stav.previsy);
    if (!model) { nahled.nastav(null); return; }
    const r = stavZobr.rezim;
    if (r === 'tisk') nahled.nastav(kusy(dilyKTisku()), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else if (r === 'kalibrace') nahled.nastav(G3D.tiskoveRozlozeni(model.kalibrace, 1, 5, 120), { tisk: true, novyPohled, uhel: p.tisk.uhel });
    else { nahled.nastav(dilyRezimu(r), { novyPohled }); nahled.otoc(stavZobr.fi); }
  }
  function nastavRezim(r) {
    const tisk = $('tTisk').getAttribute('aria-pressed') === 'true';
    const pred = stavZobr.rezim;
    stavZobr.rezim = r;
    if ((r === 'tisk') !== tisk) { $('tTisk').click(); return; }
    if (r === 'kalibrace' && model && !model.kalibrace.length) { stavZobr.novy = true; prepocitej(); return; }
    zobraz(pred !== r);
  }
  document.querySelectorAll('[data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));
  $('natoceni').addEventListener('input', e => { stavZobr.fi = Number(e.target.value) * Math.PI / 180; nahled.otoc(stavZobr.fi); });
  // animace: vstup se točí tak rychle, aby byl vidět i pomalý výstup
  let posledni = 0, rafId = 0;
  function krokAnimace(t) {
    if (!stavZobr.anim) return;
    const dt = Math.min(0.1, posledni ? (t - posledni) / 1000 : 0); posledni = t;
    const i = R && R.ok ? R.i : 1, omega = i >= 1 ? Math.min(9, 0.8 + 0.12 * i) : 0.7;
    stavZobr.fi = (stavZobr.fi + omega * dt) % (2 * Math.PI * 1e4);
    if (stavZobr.rezim !== 'tisk' && stavZobr.rezim !== 'kalibrace') nahled.otoc(stavZobr.fi);
    $('natoceni').value = String(Math.round((stavZobr.fi * 180 / Math.PI) % 360));
    rafId = requestAnimationFrame(krokAnimace);
  }
  function animace(zap) {
    stavZobr.anim = zap; posledni = 0;
    $('btnAnim').setAttribute('aria-pressed', String(zap)); $('btnAnim').textContent = zap ? '⏸' : '▶';
    cancelAnimationFrame(rafId);
    if (zap) rafId = requestAnimationFrame(krokAnimace);
  }
  $('btnAnim').addEventListener('click', () => $('tAnimace').click());

  /* ---------- nabídky, export ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_prevodovka_gui', pohled: j => nahled.pohled(j) });
  for (const v of K.PREDVOLBY) {
    const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
    b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
    b.addEventListener('click', () => {
      const q = K.predvolba(v.id);
      q.tisk = K.kopie(app.p.tisk);
      app.nahrad(q);
      nahled.pohled('iso');
    });
    $('seznamPredvoleb').appendChild(b);
  }
  function lzeExport() {
    if (!model) { Dialog.chyba(chybaStavby || (wasm ? 'Model nejde sestavit – opravte chyby v záložce Kontrola.' : 'Geometrické jádro se ještě načítá.')); return false; }
    return true;
  }
  const kusy = dily => G3D.tiskoveRozlozeni(dily, app.p.tisk.kusu, 6, 220);
  function exportVse(druh) {
    if (!lzeExport()) return;
    if (druh === 'stl') app.stahni(KRAB.stlBinarni(kusy(dilyKTisku()), 'prevodovka - github_site'), app.jmeno('.stl'), 'model/stl');
    else app.stahni(KRAB.soubor3mf(kusy(dilyKTisku()), app.p.nazev || 'Převodovka'), app.jmeno('.3mf'), 'model/3mf');
  }
  $('btnStl').addEventListener('click', () => exportVse('stl'));
  $('btn3mf').addEventListener('click', () => exportVse('3mf'));
  function exportDilu() {
    const el = $('exportDilu'); el.innerHTML = '';
    if (!model) return;
    for (const d of model.tisk) {
      const b = document.createElement('button'); b.className = 'pol'; b.setAttribute('role', 'menuitem');
      b.innerHTML = `⬇ STL – ${esc(d.nazev)}<span class="pozn">jen tento díl</span>`;
      b.addEventListener('click', () => app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni([d], 1), 'prevodovka - ' + d.jmeno), app.jmeno('_' + d.jmeno + '.stl'), 'model/stl'));
      el.appendChild(b);
    }
  }
  document.querySelectorAll('[data-export]').forEach(b => b.addEventListener('click', () => {
    if (!lzeExport()) return;
    if (b.dataset.export === 'kalibrace') {
      if (!model.kalibrace.length) {
        try { model = K.postav(wasm, app.p, { kalibrace: true }); } catch (e) { Dialog.chyba('Kalibrační vzorek nelze sestavit: ' + (e && e.message || e)); return; }
      }
      app.stahni(KRAB.stlBinarni(G3D.tiskoveRozlozeni(model.kalibrace, 1, 5, 120), 'prevodovka - kalibrace'), app.jmeno('_kalibrace.stl'), 'model/stl');
    } else app.stahni(KRAB.stlBinarni(K.sestava(model, stavZobr.fi), 'prevodovka - sestava (vizualizace)'), app.jmeno('_sestava.stl'), 'model/stl');
  }));

  /* ---------- výkres ---------- */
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
  function vykresTed() {
    if (!R || !R.ok) { Dialog.chyba('Žádná varianta – výkres nejde nakreslit.'); return null; }
    const d = new Date();
    return PREVOD_VYK.vykres(app.p, R, { datum: `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`, kusovnik: polozkyKusovniku(), vypocty: K.vypocty(app.p, R) });
  }
  $('btnVykres').addEventListener('click', () => { const v = vykresTed(); if (!v) return; $('vykresObsah').innerHTML = PREVOD_VYK.svg(v, { sirkaPx: true }); $('vykresDlg').showModal(); });
  const vykresSvg = () => { const v = vykresTed(); if (v) app.stahni(PREVOD_VYK.svg(v), app.jmeno('_vykres.svg'), 'image/svg+xml'); };
  async function vykresPdf() {
    const v = vykresTed(); if (!v) return;
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo();
      app.stahni(PREVOD_VYK.pdf(window.jspdf.jsPDF, v, { pismo, nazev: app.p.nazev || 'Převodovka' }).output('blob'), app.jmeno('_vykres.pdf'));
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  $('btnVykresSvg').addEventListener('click', vykresSvg); $('btnVykresSvg2').addEventListener('click', vykresSvg);
  $('btnVykresPdf').addEventListener('click', vykresPdf); $('btnVykresPdf2').addEventListener('click', vykresPdf);
  $('btnZavritVyk').addEventListener('click', () => $('vykresDlg').close());

  app.prepinac('tRez', h => { nahled.prepni('rez', h); $('legRez').hidden = !h; });
  app.prepinac('tHrany', h => nahled.prepni('hrany', h));
  app.prepinac('tPrevisy', h => { nahled.prepni('previsy', h); $('legPrevisy').hidden = !(h && (stavZobr.rezim === 'tisk' || stavZobr.rezim === 'kalibrace')); }, true);
  app.prepinac('tPravitka', h => nahled.prepni('pravitka', h), true);
  app.prepinac('tVicko', () => { if (stavZobr.rezim === 'sestava') zobraz(false); });
  app.prepinac('tAnimace', h => animace(h));
  app.prepinac('tTisk', h => {
    if (h) stavZobr.rezim = 'tisk';
    else if (stavZobr.rezim === 'tisk') stavZobr.rezim = 'sestava';
    zobraz(true);
  });

  /* ---------- start ---------- */
  app.start({
    manifold: {
      ok: w => { wasm = w; prepocitej(); },
      chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – model ani export nejsou k dispozici.'; prepocitej(); },
    },
  });
  window.PREVOD_UI = { get p() { return app.p; }, get model() { return model; }, get R() { return R; }, zmen: app.zmen, nahrad: app.nahrad, prepocitej, nahled, app, nastavRezim, animace };
})();
