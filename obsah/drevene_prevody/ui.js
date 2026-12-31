/* Dřevěné mlýnské převody – ovládání stránky nad společným zapojením gen3d/aplikace.js.
   Dva režimy středu: 3D model (chod, rozložení na díly) a prohlížeč výkresů (listy + šablony 1 : 1, zoom přes viewBox).
   Rozměry z ROZMERY dopočítává jádro z rozteče (p.auto); jejich ruční změna dopočet vypne. */
/* global I18N, DPREV, DPREV_STAVBA, DPREV_VYK, DPREV_DOK, DPREV_LISTY, DPREV_NAHLED, KRAB, G3D, Dialog, TrubkyGui */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), K = DPREV, V = DPREV_VYK, f = K.fmt, N = K.NAZVY, DILO = 'Dřevěný mlýnský převod', esc = G3D.esc;
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const tr = s => (typeof I18N !== 'undefined' && I18N.preloz ? I18N.preloz(s) : s);
  const ROZMERY = ['palec.sirka', 'palec.hlava', 'palec.drikT', 'palec.drikB', 'palec.presah', 'palec.kolik', 'past.ceva', 'past.celo', 'past.stena', 'past.cep',
    'kolo.B', 'kolo.W', 'kolo.vrstvy', 'kolo.dilu', 'kolo.ramS', 'kolo.ramT', 'kolo.klin', 'kolo.kolikD', 'h1.d', 'h2.d', 'ulozeni.tram'];
  let p, o = null, wasm = null, model = null, chybaStavby = '', chybaJadra = '', kus = [];
  const nahled = DPREV_NAHLED.vytvor($('platno'));

  // ruční změna dopočítaného rozměru: nejdřív vypnout dopočet, jinak by ho jádro hned přepsalo (posluchač musí předběhnout ten v gen3d/aplikace.js)
  document.addEventListener('change', e => {
    const el = e.target.closest && e.target.closest('[data-p]');
    if (!el || !app.p.auto || !ROZMERY.includes(el.dataset.p)) return;
    const h = G3D.ctiCislo(el.value); if (!Number.isFinite(h)) return;
    e.stopImmediatePropagation();
    app.zmen(q => { q.auto = false; K.poloz(q, el.dataset.p, h); }); app.naplnFormular();
    const nova = K.vezmi(app.p, el.dataset.p);
    Dialog.info((Math.abs(nova - h) > 1e-9 ? `Hodnota ${f(h)} je mimo povolený rozsah – použito ${f(nova)}. ` : '') + 'Dopočet rozměrů z rozteče je vypnutý.');
  }, true);

  const app = G3D.aplikace({
    typ: K.TYP, nazev: 'Dřevěné převody', klic: 'webapp_drevene_prevody', soubor: 'dreveny_prevod',
    normalizuj: K.normalizuj, vychozi: () => K.predvolba('mlyn'), ulozProjekt: K.ulozProjekt, nactiProjekt: K.nactiProjekt, popis: K.popis,
    viditelnost: () => viditelnost(), prepocitej: () => prepocitej(),
    png: () => { if (rezim !== '3d') nastavRezim('3d'); return nahled.png(); }, pohled: j => pohled(j), POHLEDY: ['iso', 'shora', 'zepredu', 'zboku', 'zespodu', 'zaber'],
    exportStl: () => pdfVse(), hlasitOriznuti: true, zmenaTematu: () => barvy(),
    doModelare: () => (lzeExport() ? { data: KRAB.soubor3mf(DPREV_STAVBA.rozepis(model), app.p.nazev || DILO), pripona: '.3mf' } : null),
    zkratky: { h: 'tHrany', k: 'tKolo', c: 'tPast', j: 'tHridele', r: 'tRam', v: 'btnVykZobraz' },
  });

  /* ---------- formulář ---------- */
  const moznosti = (id, obj, g = x => x) => { $(id).innerHTML = Object.entries(obj).map(([k, v]) => `<option value="${k}">${esc(g(v))}</option>`).join(''); };
  for (const id of ['f_pd', 'f_cd', 'f_cf', 'f_kx', 'f_ud']) moznosti(id, K.DREVA, x => x.nazev);
  moznosti('f_ut', N.ulozeni); moznosti('f_pt', N.tvar); moznosti('f_pz', N.zajisteni); moznosti('f_ck', N.konce); moznosti('f_ks', N.stavba); moznosti('f_rt', N.ramena); moznosti('f_h1t', N.hridel); moznosti('f_h2t', N.hridel);
  document.querySelectorAll('#paletaDruhu button').forEach(b => b.addEventListener('click', () => { app.zmen(q => { if (q.druh === 'koliky' && b.dataset.dlazdice !== 'koliky') q.palec.tvar = 'profil'; q.druh = b.dataset.dlazdice; }); app.naplnFormular(); }));

  function viditelnost() {
    p = app.p; o = K.odvozene(p);
    const cev = p.druh !== 'koliky', lou = o.loukote;
    const plati = {
      cevnik: cev, koliky: !cev, roztec: p.prevod.zadani === 'roztec', prumer: p.prevod.zadani === 'prumer', profil: !o.kulaty, kulaty: o.kulaty,
      skrz: !o.slepy, zakolik: !o.slepy && p.palec.zajisteni === 'kolik', cepy: cev && p.past.konce === 'cepy', loukote: lou, plne: !lou, plneCelni: !lou && o.celni, objimka: lou && p.kolo.ramena === 'objimka',
      stolice: !!o.st, bezStolice: !o.st, stoliceKolma: !!o.st && !o.celni, sKlikou: !!o.st && p.h2.tvar === 'kulaty',
    };
    document.querySelectorAll('[data-kdy]').forEach(el => { el.hidden = !el.dataset.kdy.split(' ').some(x => plati[x]); });
    document.querySelectorAll('#paletaDruhu button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.dlazdice === p.druh)));
    document.querySelector('.plocha').classList.toggle('je-auto', p.auto);
    const spol = K.nsd(o.N1, o.N2);
    $('napPrevod').textContent = `Kolo Ø ${f(2 * o.R2, 0)} mm, rozteč ${f(o.p, 1)} mm, převod 1 : ${f(o.pomer, 2)}.` + (spol > 1 ? ` Společný dělitel ${spol}, opotřebení se nerozloží.` : '');
  }

  /* ---------- přepočet ---------- */
  const barvy = () => nahled.barvy(css('--border-strong'), css('--border'), '#2b1c10', 0.38);
  function prepocitej() {
    p = app.p; o = K.odvozene(p); kus = DPREV_DOK.kusovnik(p, o);
    barvy();
    model = null; chybaStavby = chybaJadra;
    if (wasm) { try { model = DPREV_STAVBA.postav(wasm, p, o); } catch (e) { chybaStavby = 'Model nelze sestavit: ' + (e && e.message || e); } }
    const st = $('stav3d');
    st.textContent = wasm || chybaJadra ? chybaStavby : 'Načítám geometrické jádro…'; st.classList.toggle('chyba', !!chybaStavby);
    nahled.nastav(model, p, o);
    // oprava, která nastavuje dopočítaný rozměr, musí zároveň vypnout dopočet
    const H = K.kontroly(p).map(h => (p.auto && h.oprava && ROZMERY.includes(h.oprava.pole) ? Object.assign({}, h, { oprava: { text: h.oprava.text, zmeny: { auto: false, [h.oprava.pole]: h.oprava.hodnota } } }) : h));
    app.hlaseni(H, { chybaStavby, boxy: ['boxPrevod', 'boxKolo'] });
    souhrny(); vypisVysledky(); vypisKusovnik(); vypisPostup();
    listyKlic = ''; if (rezim === 'vykresy') ukazList();
  }
  function souhrny() {
    const s = (id, ...t) => TrubkyGui.souhrn(id, t.filter(Boolean).map(tr).join(' · '), true), D = d => K.DREVA[d].nazev, h = x => `${x.tvar === 'kulaty' ? 'Ø ' : ''}${f(x.d)} mm`;
    s('sPrevod', `${o.N2} : ${o.N1}`, `Ø ${f(2 * o.R2, 0)} mm`);
    s('sPalec', o.kulaty ? `Ø ${f(2 * o.t0)} mm` : `${f(o.b)} × ${f(2 * o.t0)} mm`, D(p.palec.drevo));
    s('sPast', `Ø ${f(2 * o.Rc)} mm`, D(p.past.drevo));
    s('sKolo', N.stavba[p.kolo.stavba], D(p.kolo.drevo));
    if (o.loukote) s('sRamena', N.ramena[p.kolo.ramena]);
    s('sHridele', h(p.h2), h(p.h1)); s('sVykres', p.vykres.format);
    s('sStolice', o.st ? `${f(o.st.sirka, 0)} × ${f(o.st.delka, 0)} × ${f(o.st.vyska, 0)} mm` : N.ulozeni.zadne);
  }
  const box = (a, b, c, d) => G3D.dlazdice(a, b, c, d);
  function vypisVysledky() {
    const S = o.sila, kW = x => f(x, x < 1 ? 3 : 1), c = o.chod;
    let h = box('Převod', `${o.N2} : ${o.N1}`, `pastorek se otočí ${f(o.pomer, 2)}× za otáčku kola`)
      + box('Průměr kola', `${f(2 * o.R2)} mm`, `roztečná kružnice, vnější Ø ${f(2 * Math.max(o.Ro, o.celni ? o.R2 + o.ha : 0))} mm`)
      + box(o.koliky ? 'Průměr malého kola' : 'Průměr cévníku', `${f(2 * o.Rc)} mm`, `roztečná kružnice Ø ${f(2 * o.R1)} mm`)
      + (o.celni ? box('Vzdálenost os', `${f(o.a)} mm`, 'hřídele rovnoběžné') : box('Osa pastorku', `${f(o.s + o.R1)} mm`, 'před čelem věnce'))
      + box('Kružítko na palce', `${f(o.tetivaPalcu, 2)} mm`, `tětiva mezi sousedními palci, ${o.N2}×`)
      + box('Kružítko na cévy', `${f(o.tetivaCev, 2)} mm`, `tětiva mezi sousedními děrami, ${o.N1}×`)
      + box('Otáčky', `${f(S.n2)} → ${f(S.n1)} /min`, `obvodová rychlost ${f(S.v, 2)} m/s`)
      + box('Vůle', `${f(Math.max(0, c.vulePred + c.vuleZad), 1)} mm`, `kolísání chodu ${Number.isFinite(c.kolisani) ? f(c.kolisani, 2) + ' mm' : '–'}`, c.kolisani > 0.08 * o.p ? 'chyba-t' : c.kolisani > 0.035 * o.p ? 'mez-t' : 'ok-t')
      + box('Převod unese', `≈ ${kW(S.kWmax)} kW`, p.prevod.kW ? `zadáno ${f(p.prevod.kW, 2)} kW, na palec ${f(S.F, 0)} N` : 'orientačně, jeden palec v záběru', p.prevod.kW > S.kWmax ? 'mez-t' : p.prevod.kW ? 'ok-t' : '')
      + (p.prevod.kW ? box('Krouticí moment', `${f(S.M2, S.M2 < 100 ? 1 : 0)} Nm`, `na pastorku ${f(S.M1, S.M1 < 100 ? 1 : 0)} Nm`) : '');
    if (model) { const m = DPREV_STAVBA.hmotnost(model), g = x => (x < 1 ? `${f(x * 1000, 0)} g` : `${f(x, x < 20 ? 1 : 0)} kg`); h += box('Hmotnost dřeva', g(m.drevo), o.st ? 'vyschlé, i se stolicí' : 'vyschlé, hřídele v nakreslené délce'); }
    if (o.st) { h += box('Stolice', `${f(o.st.sirka, 0)} × ${f(o.st.delka, 0)} mm`, `výška ${f(o.st.vyska, 0)} mm, osa kola ${f(o.st.vOsy, 0)} mm nad zemí`); }
    const r = Object.values(DPREV_DOK.rezivo(kus)).reduce((a, b) => a + b, 0) * 1.4;
    h += box('Řezivo', r < 0.01 ? `${f(r * 1000, 1)} dm³` : `${f(r, 2)} m³`, o.st ? 's prořezem 40 %' : 'bez hřídelů, s prořezem 40 %');
    $('vVysledky').innerHTML = h;
    $('karta3d').innerHTML = `<div class="titul">${esc(N.druh[p.druh])}</div><b>${o.N2} : ${o.N1}</b> · Ø <b>${f(2 * o.R2 / 1000, o.R2 < 100 ? 3 : 2)}</b> m`;
  }

  /* ---------- kusovník a postup ---------- */
  const DILY = { palec: ['palec'], kolik_palce: ['kolik_palce'], loukot: ['loukot'], kolik_vence: ['kolik_vence'], rameno: ['rameno'], klin: ['klin1', 'klin2'], vlozka: ['vlozka'], kotouc: ['kotouc'], hridel2: ['hridel_kola'], celo: ['celo'], ceva: ['ceva'], obruc: ['obruc'], hridel1: ['hridel_pastorku'], st_prah: ['prah'], st_sloupek: ['sloupek'], st_pricnikP: ['pricnikP'], st_pricnikD: ['pricnikD'], st_pricnikH: ['pricnikH'], st_pricnikZ: ['pricnikZ'], st_pricka: ['pricka'], st_vzpera: ['vzpera'], st_lozisko: ['lozisko'], st_viko: ['viko'], st_klika: ['klika'], st_cep: ['cep'] };
  let vybrany = '';
  function vypisKusovnik() {
    if (vybrany && !kus.some(x => x.id === vybrany)) vybrany = '';
    nahled.zvyrazni(DILY[vybrany] || null);
    $('kusovnik').innerHTML = '<p class="napoveda">Kliknutím na řádek se díl ukáže v modelu.</p><div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Poz.</th><th>Díl</th><th class="c">Ks</th><th>Dřevo</th><th class="c">Čistý rozměr (mm)</th><th class="c">Hrubý řez (mm)</th><th>Poznámka</th></tr></thead><tbody>'
      + kus.map(x => `<tr data-dil="${x.id}" tabindex="0"${x.id === vybrany ? ' class="vybran"' : ''}><td>${x.poz}</td><td>${esc(x.nazev)}</td><td class="c">${x.ks}${x.zasoba ? ` + ${x.zasoba}` : ''}</td><td>${esc(x.drevo)}</td><td class="c">${esc(x.cisty)}</td><td class="c">${esc(x.hruby)}</td><td>${esc(x.pozn)}</td></tr>`).join('')
      + '</tbody></table></div><p class="napoveda">Kusy za znaménkem + jsou do zásoby.</p>'
      + `<h4 class="podnadpis">Řezivo k nákupu</h4><div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Dřevo</th><th class="c">Průřez (mm)</th><th class="c">Kusů</th><th class="c">Délka</th><th class="c">Využití</th></tr></thead><tbody>`
      + DPREV_DOK.narez(p, o, kus).map(g => `<tr><td>${esc(g.drevo)}</td><td class="c">${f(g.s)} × ${f(g.t)}</td><td class="c">${g.ks}</td><td class="c">${f(g.metru, 1)} m</td><td class="c">${f(100 * g.vyuziti, 0)} %</td></tr>`).join('')
      + '</tbody></table></div><p class="napoveda">Hrubé průřezy. Rozložení dílů na jednotlivé kusy je na listu Nářezový plán, délku řeziva nastavíte v části Výkresy.</p>';
  }
  const vyberDil = tr2 => { if (!tr2) return; const id = tr2.dataset.dil; vybrany = vybrany === id ? '' : id; nahled.zvyrazni(DILY[vybrany] || null); $('kusovnik').querySelectorAll('tr[data-dil]').forEach(r => r.classList.toggle('vybran', r.dataset.dil === vybrany)); };
  $('kusovnik').addEventListener('click', e => vyberDil(e.target.closest('tr[data-dil]')));
  $('kusovnik').addEventListener('keydown', e => { if (e.key === 'Enter') vyberDil(e.target.closest('tr[data-dil]')); });
  function vypisPostup() { $('postup').innerHTML = DPREV_DOK.postup(p, o).map(x => `<h4>${esc(x.nadpis)}</h4><ol>${x.kroky.map(k => `<li>${esc(k)}</li>`).join('')}</ol>`).join(''); }

  /* ---------- výkresy ---------- */
  let listyKlic = '', LISTY = [], SABLONY = [], iList = 0, rezim = '3d', okno = null;
  const dnes = () => { const d = new Date(); return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`; };
  function pripravListy() {
    const kl = JSON.stringify(app.p) + !!model; if (kl === listyKlic) return; listyKlic = kl;
    LISTY = DPREV_LISTY.listy(p, o, { datum: dnes(), hmotnost: model ? DPREV_STAVBA.hmotnost(model) : null });
    SABLONY = V.dlazdice(DPREV_LISTY.sablony(p, o));
    const poradi = {}, celkem = {}; SABLONY.forEach(L => { celkem[L.nazev] = (celkem[L.nazev] || 0) + 1; });
    const jm = L => { poradi[L.nazev] = (poradi[L.nazev] || 0) + 1; return tr(L.nazev) + (celkem[L.nazev] > 1 ? ` ${poradi[L.nazev]}/${celkem[L.nazev]}` : ''); };
    $('vyberListu').innerHTML = `<optgroup label="${esc(tr('Výkresy'))}">${LISTY.map((L, i) => `<option value="${i}">${i + 1}. ${esc(tr(L.nazev))}</option>`).join('')}</optgroup><optgroup label="${esc(tr('Šablony 1 : 1'))}">${SABLONY.map((L, i) => `<option value="${LISTY.length + i}">${esc(jm(L))}</option>`).join('')}</optgroup>`;
  }
  const listTed = () => LISTY[iList] || SABLONY[iList - LISTY.length];
  function ukazList(cely) {
    pripravListy(); const n = LISTY.length + SABLONY.length; iList = Math.max(0, Math.min(n - 1, iList));
    const L = listTed(); $('vyberListu').value = String(iList); $('btnListPred').disabled = !iList; $('btnListDalsi').disabled = iList === n - 1;
    $('vykList').innerHTML = V.svg(L); if (cely || !okno || okno.W !== L.W || okno.H !== L.H) okno = { x: 0, y: 0, k: 1, W: L.W, H: L.H };
    umisti();
  }
  /** Výřez listu: k = zvětšení proti celému listu, x/y = levý horní roh v mm. Zoom přes viewBox, čáry zůstanou ostré. */
  function umisti() {
    const s = $('vykList').firstElementChild; if (!s) return;
    const w = okno.W / okno.k, h = okno.H / okno.k, lim = (x, c, v) => Math.max(-0.5 * v, Math.min(c - 0.5 * v, x));
    okno.x = lim(okno.x, okno.W, w); okno.y = lim(okno.y, okno.H, h);
    if (okno.k <= 1.001) { okno.x = 0; okno.y = 0; }
    s.setAttribute('viewBox', `${okno.x} ${okno.y} ${w} ${h}`); s.setAttribute('width', '100%'); s.setAttribute('height', '100%');
  }
  const mmNaPx = () => { const r = $('vykList').getBoundingClientRect(); return { r, m: Math.max(okno.W / okno.k / r.width, okno.H / okno.k / r.height) }; };
  function zoom(q, cx, cy) {
    const { r, m } = mmNaPx(), px = cx == null ? r.width / 2 : cx - r.left, py = cy == null ? r.height / 2 : cy - r.top;
    const sx = okno.x + okno.W / okno.k / 2 + (px - r.width / 2) * m, sy = okno.y + okno.H / okno.k / 2 + (py - r.height / 2) * m;
    const k = Math.max(1, Math.min(24, okno.k * q)), z = okno.k / k;
    const nx = sx - (px - r.width / 2) * m * z, ny = sy - (py - r.height / 2) * m * z;
    okno.k = k; okno.x = nx - okno.W / k / 2; okno.y = ny - okno.H / k / 2; umisti();
  }
  { const el = $('vykList'), uk = new Map(); let roz = 0;
    el.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY); }, { passive: false });
    el.addEventListener('pointerdown', e => { try { el.setPointerCapture(e.pointerId); } catch (er) { /* syntetická událost */ } uk.set(e.pointerId, [e.clientX, e.clientY]); roz = 0; });
    el.addEventListener('pointermove', e => {
      const a = uk.get(e.pointerId); if (!a) return; uk.set(e.pointerId, [e.clientX, e.clientY]);
      const { m } = mmNaPx(), n = uk.size; okno.x -= (e.clientX - a[0]) * m / n; okno.y -= (e.clientY - a[1]) * m / n;
      if (n === 2) { const [q, w] = [...uk.values()], d = Math.hypot(q[0] - w[0], q[1] - w[1]); if (roz) zoom(d / roz, (q[0] + w[0]) / 2, (q[1] + w[1]) / 2); roz = d; }
      umisti();
    });
    for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, e => { uk.delete(e.pointerId); roz = 0; });
    el.addEventListener('dblclick', e => { if (okno.k > 1.01) { okno.k = 1; umisti(); } else zoom(3, e.clientX, e.clientY); });
    el.addEventListener('keydown', e => { const kr = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (kr) { e.preventDefault(); okno.x += kr[0] * okno.W / okno.k * 0.12; okno.y += kr[1] * okno.H / okno.k * 0.12; umisti(); } else if (e.key === '+' || e.key === '=') zoom(1.3); else if (e.key === '-') zoom(1 / 1.3); });
  }
  $('vykList').setAttribute('aria-label', tr('List výkresu – kolečko zvětšuje, tažení posouvá'));   // obsah se překládá při kreslení (data-i18n=ne), popisek zvlášť
  const dalsiList = d => { iList += d; ukazList(true); };
  $('vyberListu').addEventListener('change', e => { iList = Number(e.target.value); ukazList(true); });
  $('btnListPred').addEventListener('click', () => dalsiList(-1)); $('btnListDalsi').addEventListener('click', () => dalsiList(1));
  $('btnMensi').addEventListener('click', () => zoom(1 / 1.4)); $('btnVetsi').addEventListener('click', () => zoom(1.4)); $('btnCely').addEventListener('click', () => { okno.k = 1; umisti(); });

  function nastavRezim(r) {
    rezim = r; const v = r === 'vykresy';
    $('vykresy').hidden = !v; $('stred').classList.toggle('jsou-vykresy', v);
    document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.rezim === r)));
    if (v) { if (nahled.stav.bezi) chod(false); ukazList(true); }
  }
  document.querySelectorAll('.rezimy [data-rezim]').forEach(b => b.addEventListener('click', () => nastavRezim(b.dataset.rezim)));
  $('btnVykZobraz').addEventListener('click', () => { TrubkyGui.ukazBox('obecne'); nastavRezim(rezim === 'vykresy' ? '3d' : 'vykresy'); });
  $('stavOdznak').addEventListener('click', () => nastavRezim('3d'));   // Kontrola je pod modelem
  $('btnMoje').addEventListener('click', () => { nastavRezim('3d'); TrubkyGui.otevriZalozku('tvary'); });

  /* ---------- chod, rozložení, pohledy ---------- */
  function pohled(j) { if (rezim !== '3d') nastavRezim('3d'); if (j === 'zaber' && Number($('rRozloz').value)) { $('rRozloz').value = 0; nahled.rozlozeni(0); } nahled.pohled(j); }
  function chod(ano) { nahled.bez(ano, Number($('rRychlost').value)); $('btnChod').setAttribute('aria-pressed', String(ano)); $('btnChod').textContent = ano ? '⏸ Zastavit' : '▶ Chod'; }
  $('btnChod').addEventListener('click', () => chod(!nahled.stav.bezi));
  $('rRychlost').addEventListener('input', e => nahled.bez(nahled.stav.bezi, Number(e.target.value)));
  $('rRozloz').addEventListener('input', e => nahled.rozlozeni(Number(e.target.value)));
  $('rRozloz').addEventListener('change', () => nahled.pohled('ponech'));
  document.addEventListener('keydown', e => {
    if (e.ctrlKey || e.altKey || e.metaKey || document.querySelector('dialog[open]')) return;
    const a = document.activeElement, pole = a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.type !== 'range';
    if (pole) return;
    if (e.key === ' ' && !(a && /^(BUTTON|SUMMARY)$/.test(a.tagName))) { e.preventDefault(); if (rezim !== '3d') nastavRezim('3d'); chod(!nahled.stav.bezi); }
    else if (rezim === 'vykresy' && (e.key === 'PageDown' || e.key === 'PageUp')) { e.preventDefault(); const b = $(e.key === 'PageDown' ? 'btnListDalsi' : 'btnListPred'); if (!b.disabled) b.click(); }
  });

  /* ---------- předvolby ---------- */
  TrubkyGui.pripoj({ klic: 'webapp_drevene_prevody_gui', pohled });
  let skup = '';
  for (const v of K.PREDVOLBY) {
    if (v.skupina !== skup) { skup = v.skupina; const d = document.createElement('div'); d.className = 'nab-skupina'; d.textContent = skup; $('seznamPredvoleb').appendChild(d); }
    const b = document.createElement('button'); b.className = 'pol'; b.dataset.predvolba = v.id; b.setAttribute('role', 'menuitem'); b.innerHTML = `${esc(v.nazev)}<span class="pozn">${esc(v.popis)}</span>`;
    b.addEventListener('click', () => { const q = K.predvolba(v.id); q.vykres.kdo = app.p.vykres.kdo; app.nahrad(q); if (rezim === '3d') nahled.pohled('iso'); });
    $('seznamPredvoleb').appendChild(b);
  }

  /* ---------- návrh počtu palců ---------- */
  const dlgN = $('dlgNavrh'), POLE_N = { n_n2: 'n2', n_n1: 'n1', n_D: 'Dmax', n_p: 'p' };
  function navrh() {
    const z = { druh: p.druh }; for (const [id, k] of Object.entries(POLE_N)) { const x = G3D.ctiCislo($(id).value); z[k] = x; $(id).classList.toggle('spatne', !(x > 0)); }
    const el = $('navrhVysledky'); if (!(z.n2 > 0 && z.n1 > 0 && z.Dmax > 0 && z.p > 0)) { el.innerHTML = '<p class="napoveda">Vyplňte všechna čtyři pole kladným číslem.</p>'; return; }
    if (z.n1 < z.n2) { el.innerHTML = '<p class="napoveda">Pastorek se točí vždy rychleji než velké kolo. Zadejte vyšší otáčky pastorku.</p>'; return; }
    const r = K.navrhni(z);
    if (!r.navrhy.length) { el.innerHTML = `<p class="napoveda">Převod 1 : ${f(r.pomer, 1)} se do kola Ø ${f(z.Dmax, 0)} mm s roztečí ${f(z.p, 1)} mm nevejde.</p><p class="napoveda">${r.stupne ? `Mlýny to řešily ${r.stupne.n} převody za sebou, každý asi 1 : ${f(r.stupne.pomer, 1)}. Pomůže i menší rozteč nebo větší kolo.` : 'Pomůže menší rozteč nebo větší kolo.'}</p>`; return; }
    el.innerHTML = '<div class="tabulka-obal"><table class="tabulka"><thead><tr><th>Palce : cévy</th><th class="c">Převod</th><th class="c">Pastorek</th><th class="c">Odchylka</th><th class="c">Kolo Ø</th><th>Opotřebení</th><th></th></tr></thead><tbody>'
      + r.navrhy.map(q => `<tr><td><b>${q.N2} : ${q.N1}</b></td><td class="c">1 : ${f(q.pomer, 2)}</td><td class="c">${f(q.n1, 1)} /min</td><td class="c">${q.odchylka > 0.0005 ? '+' : ''}${f(100 * q.odchylka, 1).replace(/^-0$/, '0')} %</td><td class="c">${f(q.D, 0)} mm</td><td>${q.lichy ? 'rozloží se' : 'stejné dvojice'}</td><td><button type="button" class="tl" data-n="${q.N2},${q.N1}">Použít</button></td></tr>`).join('') + '</tbody></table></div>';
  }
  function otevriNavrh() { const S = o.sila; $('n_n2').value = f(S.n2, 2); $('n_n1').value = f(S.n1, 1); $('n_D').value = f(Math.ceil(2 * o.R2 * 1.15 / 50) * 50, 0); $('n_p').value = f(o.p, 2); navrh(); dlgN.showModal(); }
  for (const id of ['btnNavrh', 'btnNavrh2']) $(id).addEventListener('click', otevriNavrh);
  dlgN.addEventListener('input', navrh); $('btnZavritNavrh').addEventListener('click', () => dlgN.close());
  $('navrhVysledky').addEventListener('click', e => {
    const b = e.target.closest('[data-n]'); if (!b) return; const [N2, N1] = b.dataset.n.split(',').map(Number), n2 = G3D.ctiCislo($('n_n2').value), roz = G3D.ctiCislo($('n_p').value);
    app.zmen(q => { Object.assign(q.prevod, { N2, N1, n: n2, p: roz, zadani: 'roztec' }); }); app.naplnFormular(); dlgN.close();
  });

  /* ---------- export ---------- */
  function lzeExport() { if (!model) Dialog.chyba(chybaStavby || 'Geometrické jádro se ještě načítá.'); return !!model; }
  const na = (id, fce) => $(id).addEventListener('click', fce);
  na('btnStl', () => { if (lzeExport()) app.stahni(KRAB.stlBinarni(DPREV_STAVBA.rozepis(model), 'dreveny prevod'), app.jmeno('.stl'), 'model/stl'); });
  na('btn3mf', () => { if (lzeExport()) app.stahni(KRAB.soubor3mf(DPREV_STAVBA.rozepis(model), app.p.nazev || DILO), app.jmeno('.3mf'), 'model/3mf'); });
  let pismoSlib = null;
  const PISMO = 'LiberationSans-Regular.ttf';
  function nactiPismo() {
    if (window.FONTY_JS && window.FONTY_JS[PISMO]) return Promise.resolve(window.FONTY_JS[PISMO]);
    return pismoSlib || (pismoSlib = new Promise(hotovo => {
      const s = document.createElement('script'); s.src = 'stitky_panely/fonty/' + PISMO + '.js';
      s.onload = () => hotovo((window.FONTY_JS || {})[PISMO] || null); s.onerror = () => { pismoSlib = null; hotovo(null); };
      document.head.appendChild(s);
    }));
  }
  async function pdf(vyber, pripona, nazev) {
    try {
      if (!window.jspdf) throw new Error('Knihovna jsPDF se nenačetla.');
      const pismo = await nactiPismo(); pripravListy();
      app.stahni(V.pdf(window.jspdf.jsPDF, vyber(), { pismo, nazev: `${app.p.nazev || tr(DILO)} – ${tr(nazev)}` }).output('blob'), app.jmeno(pripona), 'application/pdf');
      if (!pismo) Dialog.info('Písmo se nepodařilo načíst – PDF je bez diakritiky.');
    } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + (e && e.message || e)); }
  }
  const pdfVse = () => pdf(() => LISTY, '_vykresy.pdf', 'výkresy'), pdfSablony = () => pdf(() => SABLONY, '_sablony.pdf', 'šablony 1 : 1');
  for (const id of ['btnPdf', 'btnPdf2']) na(id, pdfVse);
  for (const id of ['btnSablony', 'btnSablony2']) na(id, pdfSablony);
  na('btnPdf3', () => (iList < LISTY.length ? pdfVse() : pdfSablony()));
  na('btnSvg', () => { pripravListy(); iList = Math.min(iList, LISTY.length + SABLONY.length - 1); app.stahni(V.svg(listTed()), app.jmeno(`_list${iList + 1}.svg`), 'image/svg+xml'); });
  na('btnDxf', () => app.stahni(V.dxf(DPREV_LISTY.sablony(p, o)), app.jmeno('_sablony.dxf'), 'application/dxf'));
  na('btnCsv', () => {
    const b = x => { const s = String(x ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const R = [['Poz.', 'Díl', 'Ks', 'Zásoba', 'Dřevo', 'Čistý rozměr (mm)', 'Hrubý řez (mm)', 'Poznámka'].map(tr)].concat(kus.map(x => [x.poz, tr(x.nazev), x.ks, x.zasoba, tr(x.drevo), tr(x.cisty), tr(x.hruby), tr(x.pozn)]));
    app.stahni('\ufeff' + R.map(r => r.map(b).join(';')).join('\r\n'), app.jmeno('_kusovnik.csv'), 'text/csv');
  });

  app.prepinac('tKolo', h => nahled.ukaz({ kolo: h })); app.prepinac('tPast', h => nahled.ukaz({ past: h }));
  app.prepinac('tHridele', h => nahled.ukaz({ hridele: h })); app.prepinac('tRam', h => nahled.ukaz({ ram: h })); app.prepinac('tHrany', h => nahled.ukaz({ hrany: h }), true);

  app.start({ manifold: {
    ok: w => { wasm = w; prepocitej(); },
    chyba: e => { chybaJadra = 'Geometrické jádro (manifold-3d) se nenačetlo: ' + (e && e.message || e) + ' – výkresy fungují, 3D model ne.'; prepocitej(); },
  } });
  window.DPREV_UI = { get p() { return app.p; }, get model() { return model; }, get listy() { pripravListy(); return { LISTY, SABLONY }; }, nahled, app, nastavRezim };
})();
