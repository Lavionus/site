/* Projde to? – ovládání: panel, výpočty ve vláknech, přehrávání, rady, tisk a odkaz. */
(function () {
  'use strict';
  const P = window.PROJDE, KLIC = 'webapp_projde', $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const e = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const cz = (n, d = 0) => (Math.round(n * 10 ** d) / 10 ** d).toLocaleString(document.documentElement.lang === 'en' ? 'en-GB' : 'cs-CZ', { maximumFractionDigits: d }), klid = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nacti = () => { try { return JSON.parse(localStorage.getItem(KLIC)); } catch (x) { return null; } };
  let d = P.ocisti(nacti()), moje = null, ted = 0, pohled = 'zkus', otevrene = new Set([0]), cas = 0;
  function uloz() { if (moje) return; try { localStorage.setItem(KLIC, JSON.stringify(Object.assign({ v: 1 }, d))); } catch (x) { /* plné úložiště */ } }

  // ---------------------------------------------------------------- výpočty ve vláknech
  const klic = (vec, z) => { const q = Object.assign({}, z); delete q.jm; return JSON.stringify([vec, q]); }, hotove = new Map(), prubehy = new Map();
  const VLAKEN = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 4) - 1)), dilna = [], fronta = []; let chtene = new Set(), poradi = 0;
  function vlakno() { const w = { w: new Worker('projde/pracovnik.js'), u: null }; w.w.onmessage = ev => prislo(w, ev.data); w.w.onerror = () => prislo(w, { id: w.u && w.u.id, chyba: 'vlákno' }); return w; }
  function prislo(w, m) { const u = w.u; if (!u || m.id !== u.id) return; if (m.prubeh != null) { prubehy.set(u.klic, m.prubeh); if (u.hlas) u.hlas(m.prubeh, m.x); ukazPrubeh(); return; } w.u = null; prubehy.delete(u.klic); if (m.chyba) { console.error('projde:', m.chyba); u.konec({ stav: 'chyba' }); } else u.konec(m.vysledek); rozdej(); }
  function rozdej() { while (fronta.length) { let w = dilna.find(q => !q.u); if (!w) { if (dilna.length >= VLAKEN) return; w = vlakno(); dilna.push(w); } const u = fronta.shift(); w.u = u; w.w.postMessage(u.data); } }
  function uloha(k, data, konec, hlas) { const id = ++poradi; fronta.push({ id, klic: k, data: Object.assign({ id }, data), konec, hlas }); rozdej(); }
  /* zahodí rozdělanou práci, kterou už nikdo nechce */
  function uklid() { for (let i = fronta.length - 1; i >= 0; i--) if (!chtene.has(fronta[i].klic)) fronta.splice(i, 1); for (let i = dilna.length - 1; i >= 0; i--) if (dilna[i].u && !chtene.has(dilna[i].u.klic)) { dilna[i].w.terminate(); prubehy.delete(dilna[i].u.klic); dilna.splice(i, 1); } }
  const bezi = k => fronta.some(u => u.klic === k) || dilna.some(w => w.u && w.u.klic === k);
  function spocti(vec, z) { const k = klic(vec, z); if (hotove.has(k) || bezi(k)) return; uloha(k, { druh: 'cesta', vec, z }, r => { if (hotove.size > 60) hotove.delete(hotove.keys().next().value); hotove.set(k, r); poVysledku(); }); }
  const vysl = i => hotove.get(klic(d.vec, d.cesta[i]));

  function prepocti() {
    clearTimeout(cas); cas = setTimeout(() => { rada = null; const m = d.cesta.map(z => klic(d.vec, z)); chtene = new Set(m); nejZrus(); uklid(); d.cesta.forEach(z => spocti(d.vec, z)); rozdej(); poVysledku(); }, 180);
    verdikt(); znacky(); ukazPrubeh();
  }
  function poVysledku() { verdikt(); znacky(); zastavky(); scenaObnov(); ukazPrubeh(); if (d.cesta.every((_, i) => vysl(i))) rady(); }

  // ---------------------------------------------------------------- slova
  const jmeno = i => { const z = d.cesta[i], n = z.jm || P.ZASTAVKY[z.typ].nazev, st = d.cesta.filter(q => !q.jm && q.typ === z.typ); return z.jm || st.length < 2 ? n : `${n} ${st.indexOf(z) + 1}`; };
  const svisle = r => r.druh === 'preklad' || r.druh === 'strop';
  const trida = r => !r ? 'nic' : r.stav === 'netyka' ? 'nic' : r.stav !== 'projde' ? 'zle' : r.rezerva < 3 ? 'tesne' : 'dobre';
  const znak = r => !r ? '…' : r.stav === 'netyka' ? '–' : r.stav === 'projde' ? r.rezerva >= 3 ? '✓' : `✓ ${cz(r.rezerva, 1)} cm` : r.rezerva != null ? `✗ −${cz(P.chybi(r))} cm` : '✗';
  const skore = r => r.stav === 'netyka' ? 99 : r.rezerva != null ? r.rezerva : r.stav === 'nevejde' ? -98 : -97;
  function nejhorsi() { let n = -1; d.cesta.forEach((_, i) => { const r = vysl(i); if (r && (n < 0 || skore(r) < skore(vysl(n)))) n = i; }); return n; }
  function verdikt() {
    const v = $('#verdikt'), n = nejhorsi(), vse = d.cesta.every((_, i) => vysl(i)), r = n >= 0 && vysl(n), kde = n >= 0 ? e(jmeno(n)) : ''; let t = '', c = '';
    if (!r || !vse && trida(r) !== 'zle') { v.className = 'pocita'; v.innerHTML = '<span>Zkouším, jak tím otočit…</span>'; return; }
    if (r.stav === 'netyka') { c = ''; t = '<b>Není co počítat.</b><span>Vztyčovat se dají jen věci, které stojí na výšku. Přidejte dveře, roh nebo schody.</span>'; }
    else if (r.stav === 'chyba') { c = 'zle'; t = '<b>Výpočet se nepovedl.</b><span>Zkuste trochu změnit rozměry.</span>'; }
    else if (r.stav === 'projde') {
      c = r.rezerva >= 3 ? 'dobre' : 'tesne'; const kolik = cz(r.rezerva, 1);
      t = r.rezerva >= 3 ? '<b>Projde.</b><span>Všude zbývají aspoň 3 cm na každé straně.</span>' : r.rezerva >= 1 ? `<b>Projde, ale těsně.</b><span>${svisle(r) ? `Nejtěsnější místo: ${kde}. Nahoře tam zbývá ${kolik} cm.` : `Nejtěsnější místo: ${kde}. Zbývá tam ${kolik} cm na každé straně.`}</span>` : `<b>Jen o chlup.</b><span>${`Nejtěsnější místo: ${kde}. Nezbývá tam ani centimetr, takže všechno ještě jednou přeměřte.`}</span>`;
    } else { c = 'zle'; t = `<b>Neprojde.</b><span>${r.rezerva != null ? `${kde}: chybí asi ${cz(P.chybi(r))} cm.` : r.stav === 'nevejde' ? `${kde}: nevejde se ani do prostoru před ní.` : `${kde}: chybí tolik, že nepomůže žádné otáčení.`}</span>`; }
    v.className = c; v.innerHTML = t;
  }

  // ---------------------------------------------------------------- panel
  const pole = (q, hodnota, atr) => `<label class="pole">${q[1]}<input class="vstup" type="number" inputmode="decimal" ${atr}="${q[0]}" min="${q[3]}" max="${q[4]}" step="${q[4] <= 30 ? .5 : 1}" value="${hodnota}"></label>`;
  function panelVec() {
    $('#veci').innerHTML = Object.entries(P.VECI).map(([k, v]) => `<button data-vec="${k}" aria-pressed="${k === d.vec.druh}"><span>${v.ikona}</span>${v.nazev}</button>`).join('');
    const v = P.VECI[d.vec.druh]; $('#rozmery').innerHTML = `<div class="dva">${v.pole.map(q => pole(q, d.vec.r[q[0]], 'data-r')).join('')}</div>${v.nohy ? `<label class="zas"><input type="checkbox" id="bezNoh" ${d.vec.bezNoh ? 'checked' : ''}> Nohy sundané</label>` : ''}<p class="tlumeny">Všechno v centimetrech.</p>${v.pozn ? `<p class="tlumeny">${v.pozn}</p>` : ''}`;
    $('#nejPole').innerHTML = v.pole.filter(q => ['s', 'h', 'v'].includes(q[0]) && q[3] < q[4]).map(q => `<option value="${q[0]}">${q[1]}</option>`).join('');
  }
  function panelCesta() {
    $('#cesta').innerHTML = d.cesta.map((z, i) => { const t = P.ZASTAVKY[z.typ], n = d.cesta.length, vol = (k, m) => `<div class="tlacitka" role="group">${m.map(([h, s]) => `<button class="tl" data-volba="${k}" data-h="${h}" aria-pressed="${String(z[k]) === String(h)}">${s}</button>`).join('')}</div>`;
      return `<li><details class="zast" data-i="${i}" ${otevrene.has(i) ? 'open' : ''}><summary><span>${t.ikona}</span><span>${e(jmeno(i))}</span><span class="zn"></span></summary><div class="blok">${z.typ === 'schody' ? vol('otocka', [[180, 'Otočka o 180°'], [90, 'O 90°'], [0, 'Rovně']]) : ''}${t.smer && +z.otocka !== 0 ? vol('smer', [['vlevo', 'Zatáčí doleva'], ['vpravo', 'Doprava']]) : ''}<div class="dva">${t.pole.filter(q => !(z.typ === 'schody' && (+z.otocka === 0 && ['podesta', 'mezera', 'zabradli'].includes(q[0]) || +z.otocka === 90 && q[0] === 'mezera'))).map(q => pole(q, z[q[0]], 'data-z')).join('')}</div>${z.typ === 'schody' && +z.otocka ? '<p class="tlumeny">Zábradlí vysoké 0 znamená plnou zeď.</p>' : ''}<label class="pole">Název<input class="vstup" data-jm maxlength="40" placeholder="${e(t.nazev)}" value="${e(z.jm || '')}"></label><div class="tlacitka">${n > 1 ? `<button class="tl" data-akce="nahoru" ${i ? '' : 'disabled'} aria-label="Posunout výš">↑</button><button class="tl" data-akce="dolu" ${i < n - 1 ? '' : 'disabled'} aria-label="Posunout níž">↓</button>` : ''}<button class="tl" data-akce="kopie">Zdvojit</button>${n > 1 ? '<button class="tl" data-akce="pryc">Odebrat</button>' : ''}</div></div></details></li>`; }).join('');
    $('#pridat').hidden = d.cesta.length >= 8; znacky();
  }
  function znacky() { $$('.zast').forEach(el => { const i = +el.dataset.i; if (i >= d.cesta.length) return; const r = vysl(i), z = el.querySelector('.zn'); z.className = 'zn ' + trida(r); z.textContent = znak(r); el.classList.toggle('ted', i === ted); }); }
  function zastavky() { const z = $('#zastavky'); z.hidden = d.cesta.length < 2; z.innerHTML = d.cesta.map((q, i) => { const r = vysl(i); return `<button class="tl" role="tab" aria-selected="${i === ted}" data-i="${i}"><span>${P.ZASTAVKY[q.typ].ikona} ${e(jmeno(i))}</span><span class="zn ${trida(r)}">${znak(r)}</span></button>`; }).join(''); }
  $('#druhy').innerHTML = Object.entries(P.ZASTAVKY).map(([k, v]) => `<button data-novy="${k}"><span>${v.ikona}</span>${v.nazev}</button>`).join('');

  function zmena(vse) { uloz(); if (vse) { panelCesta(); zastavky(); } prepocti(); }
  $('#veci').addEventListener('click', ev => { const b = ev.target.closest('[data-vec]'); if (!b || b.dataset.vec === d.vec.druh) return; d.vec = { druh: b.dataset.vec, r: P.vychozi(P.VECI[b.dataset.vec].pole), bezNoh: false }; panelVec(); zmena(); $(`[data-vec="${b.dataset.vec}"]`).focus(); });
  $('#rozmery').addEventListener('input', ev => { const k = ev.target.dataset.r; if (!k || ev.target.value === '') return; d.vec.r[k] = +ev.target.value; d = P.ocisti(d); zmena(); });
  $('#rozmery').addEventListener('change', ev => { if (ev.target.id === 'bezNoh') { d.vec.bezNoh = ev.target.checked; zmena(); } else if (ev.target.dataset.r && ev.target.value === '') ev.target.value = d.vec.r[ev.target.dataset.r]; });
  const kde = ev => +ev.target.closest('[data-i]').dataset.i;
  $('#cesta').addEventListener('input', ev => { const i = kde(ev), t = ev.target; if (t.dataset.jm !== undefined) { if (t.value.trim()) d.cesta[i].jm = t.value.slice(0, 40); else delete d.cesta[i].jm; uloz(); $(`.zast[data-i="${i}"] summary span:nth-child(2)`).textContent = jmeno(i); zastavky(); verdikt(); return; } if (!t.dataset.z || t.value === '') return; d.cesta[i][t.dataset.z] = +t.value; d = P.ocisti(d); if (ted !== i) vyber(i); zmena(); });
  $('#cesta').addEventListener('change', ev => { const t = ev.target; if (t.dataset.z && t.value === '') t.value = d.cesta[kde(ev)][t.dataset.z]; });
  $('#cesta').addEventListener('click', ev => {
    const b = ev.target.closest('button'); if (!b) return; const i = kde(ev), a = b.dataset.akce, c = d.cesta;
    if (b.dataset.volba) { const k = b.dataset.volba; c[i][k] = k === 'otocka' ? +b.dataset.h : b.dataset.h; ted = i; }
    else if (a === 'nahoru' || a === 'dolu') { const j = i + (a === 'dolu' ? 1 : -1); [c[i], c[j]] = [c[j], c[i]]; ted = j; otevrene = new Set([j]); }
    else if (a === 'kopie') { if (c.length >= 8) return Dialog.info('Osm překážek je nejvíc.'); const n = Object.assign({}, c[i]); delete n.jm; c.splice(i + 1, 0, n); ted = i + 1; otevrene = new Set([i + 1]); }
    else if (a === 'pryc') { c.splice(i, 1); ted = Math.min(ted, c.length - 1); otevrene = new Set([ted]); }
    zmena(true); scenaObnov(true); const f = $(`.zast[data-i="${ted}"] ${b.dataset.volba ? `[data-volba="${b.dataset.volba}"][data-h="${b.dataset.h}"]` : 'summary'}`); if (f) f.focus({ preventScroll: true });
  });
  $('#cesta').addEventListener('toggle', ev => { const el = ev.target; if (!el.dataset || el.dataset.i === undefined) return; const i = +el.dataset.i; if (el.open) { otevrene.add(i); if (i !== ted && i < d.cesta.length) vyber(i); } else otevrene.delete(i); }, true);
  $('#druhy').addEventListener('click', ev => { const b = ev.target.closest('[data-novy]'); if (!b) return; if (d.cesta.length >= 8) return Dialog.info('Osm překážek je nejvíc.'); d.cesta.push(P.nova(b.dataset.novy)); ted = d.cesta.length - 1; otevrene = new Set([ted]); $('#pridat').open = false; zmena(true); scenaObnov(true); $(`.zast[data-i="${ted}"]`).scrollIntoView({ block: 'nearest' }); });
  $('#zastavky').addEventListener('click', ev => { const b = ev.target.closest('[data-i]'); if (b) vyber(+b.dataset.i); });
  function vyber(i) { ted = i; hraj(false); zastavky(); znacky(); scenaObnov(true); ukazPrubeh(); }

  // ---------------------------------------------------------------- scéna a přehrávání
  const scena = window.THREE && window.PROJDE_SCENA ? PROJDE_SCENA.vytvor($('#platno')) : null; if (!scena) { $('#scena').innerHTML = '<p class="tlumeny" style="padding:20px;color:#f3efe6">Prohlížeč neumí 3D, výsledek a kroky fungují i bez obrázku.</p>'; }
  let nakresleno = '', sn = [], del = [0], poz = 0, hraje = false, minule = 0, kr = [], vydrz = 0;
  function scenaObnov(hned) {
    const z = d.cesta[ted], r = vysl(ted), k = klic(d.vec, z) + (r ? 'r' : ''); if (k === nakresleno && !hned) return; if (!r && !hned && nakresleno.startsWith(klic(d.vec, z))) return;
    nakresleno = k; hraj(false); sn = r && r.snimky || []; const T = P.teleso(d.vec.druh, d.vec.r, d.vec.bezNoh); del = [0];
    for (let i = 1; i < sn.length; i++) del.push(del[i - 1] + Math.hypot(sn[i][0] - sn[i - 1][0], sn[i][1] - sn[i - 1][1], (sn[i][2] - sn[i - 1][2]) * .5) + (sn[i][5] !== sn[i - 1][5] ? 0 : T.polomer * .012 * (Math.abs(P.uhel(sn[i][3] - sn[i - 1][3])) + Math.abs(sn[i][4] - sn[i - 1][4]))) + 1e-6);
    if (scena) scena.nastav(d.vec, z, sn); kr = sn.length ? P.kroky(T, sn) : []; pruh(); kroky(r, T); poz = 0; if (sn.length) naMisto(r.nejhorsi); else { $('#cedulka').hidden = true; $('#stavTed').textContent = ''; }
    $('#prehravac').hidden = !sn.length; $('#kaKroky').hidden = !sn.length;
  }
  const barva = c => c < 0 ? '#e5484d' : c < 1 ? '#f08a24' : c < 3 ? '#e6c229' : '#3fae6b';
  function pruh() { const c = del[del.length - 1] || 1; if (!sn.length) { $('#rezPruh').style.background = ''; return; } const o = []; let j = 0; for (let i = 0; i <= 90; i++) { const x = c * i / 90; let m = 99; while (j < sn.length - 1 && del[j] < x) { m = Math.min(m, sn[j][6]); j++; } m = Math.min(m, sn[j][6]); const p = (i / 90 * 100).toFixed(1); o.push(`${barva(m)} ${(Math.max(0, i - 1) / 90 * 100).toFixed(1)}% ${p}%`); } $('#rezPruh').style.background = `linear-gradient(90deg,${o.join(',')})`; }
  function snimekNa(x) { let a = 0, b = del.length - 1; while (a < b) { const m = a + b + 1 >> 1; if (del[m] <= x) a = m; else b = m - 1; } return a; }
  function naMisto(i) { poz = del[i]; ukaz(i); }
  function ukaz(i) {
    const s = sn[i]; if (!s) return; $('#posuv').value = Math.round(poz / (del[del.length - 1] || 1) * 1000); const p = P.poloha(scena ? scena.teleso() : P.teleso(d.vec.druh, d.vec.r, d.vec.bezNoh), s);
    $('#stavTed').innerHTML = `<span>${{ stoji: 'jak normálně stojí', vzhuru: 'vzhůru nohama', nastojato: 'postaveno na bok', zada: 'na zádech', celo: 'předkem dolů', bok: 'na boku' }[p.jm]}</span>${p.naklon > 4 ? `<span>, náklon ${p.naklon}°</span>` : ''}`;
    let pred = -1; for (const li of $('#kroky').children) { const k = +li.firstChild.dataset.s; li.classList.toggle('ted', i > pred && i <= k); pred = k; }
    if (!scena) return; const blizko = s[6] < 3, dt = blizko ? scena.dotyk(s) : null; scena.uloz(s, dt); const c = $('#cedulka'); c.hidden = !blizko; c._b = dt && dt.bod; if (blizko) { c.classList.toggle('zle', s[6] < 0); c.textContent = s[6] < 0 ? `chybí ${cz(P.chybi({ druh: dt && dt.druh, rezerva: s[6] }))} cm` : `zbývá ${cz(s[6], 1)} cm`; }
  }
  if (scena) scena.naZmenu(() => { const c = $('#cedulka'); if (c.hidden || !c._b) return; const [x, y] = scena.naObraz(c._b), w = $('#scena').clientWidth, sir = c.offsetWidth / 2 + 6; c.style.left = Math.max(sir, Math.min(w - sir, x)) + 'px'; c.style.top = Math.max(c.offsetHeight + 16, y) + 'px'; });
  function hraj(z) { hraje = z; const b = $('#tlHraj'); b.textContent = z ? '⏸ Zastavit' : '▶ Ukázat'; if (z) { minule = 0; vydrz = 0; requestAnimationFrame(krok); } }
  function krok(ms) {
    if (!hraje) return; const dt = minule ? Math.min(.1, (ms - minule) / 1000) : 0; minule = ms; const c = del[del.length - 1], i0 = snimekNa(poz), tesno = sn[i0][6] < 3, r = vysl(ted);
    if (vydrz > 0) { vydrz -= dt; if (vydrz <= 0 && poz >= c) return hraj(false); } else { poz = Math.min(c, poz + dt * Math.max(55, c / 14) * (tesno ? .45 : 1)); const i = snimekNa(poz); ukaz(i); if (r && r.rezerva < 0 && i0 < r.nejhorsi && i >= r.nejhorsi) { naMisto(r.nejhorsi); return hraj(false); } if (poz >= c) vydrz = .5; }
    requestAnimationFrame(krok);
  }
  $('#tlHraj').addEventListener('click', () => { if (!sn.length) return; const r = vysl(ted); if (!hraje && (poz >= del[del.length - 1] - .01 || snimekNa(poz) === r.nejhorsi)) naMisto(0); hraj(!hraje); });
  $('#posuv').addEventListener('input', ev => { hraj(false); poz = +ev.target.value / 1000 * del[del.length - 1]; ukaz(snimekNa(poz)); ev.target.value = Math.round(poz / del[del.length - 1] * 1000); });
  $('#pohledTl').addEventListener('click', ev => { const k = ev.target.dataset.kam; if (!k || !scena) return; scena.pohled(k === '1' || k === '-1' ? -k * Math.PI / 6 : k); });
  if (scena) new ResizeObserver(() => scena.kresli()).observe($('#scena'));
  function ukazPrubeh() { const k = klic(d.vec, d.cesta[ted]), ceka = !hotove.has(k); $('#pocitam').hidden = !ceka; $('#pocPruh').value = prubehy.get(k) || 0; }

  // ---------------------------------------------------------------- kroky
  const VYCH = { stoji: 'Vyjděte s věcí tak, jak normálně stojí.', vzhuru: 'Nejdřív ji otočte vzhůru nohama.', nastojato: 'Nejdřív ji postavte na bok, delší stranou nahoru.', zada: 'Nejdřív ji položte na záda.', celo: 'Nejdřív ji položte předkem dolů.', bok: 'Nejdřív ji položte na bok.' };
  function krokyText(r, T) {
    if (!kr.length) return []; const o = [{ i: 0, t: [VYCH[P.poloha(T, sn[0]).jm]] }]; let kam = 0;
    /* popojití hned za popojitím je pro nesoucího jeden krok */
    const jen = q => Math.abs(q.otoceni) < 7.5 && Math.abs(Math.round(q.sklon[1] / 5) - Math.round(q.sklon[0] / 5)) < 2, tady = q => r.rezerva < 3 && r.nejhorsi > q.od && r.nejhorsi <= q.do_, sl = [];
    for (const q of kr) { const m = sl[sl.length - 1]; if (m && jen(m) && jen(q) && !tady(m) && !tady(q)) sl[sl.length - 1] = Object.assign({}, m, { do_: q.do_, posun: m.posun + q.posun, sklon: [m.sklon[0], q.sklon[1]] }); else sl.push(q); }
    for (const q of sl) {
      const t = [], a = Math.round(Math.abs(q.otoceni) / 5) * 5, s0 = Math.round(q.sklon[0] / 5) * 5, s1 = Math.round(q.sklon[1] / 5) * 5;
      if (q.posun >= 15) t.push(q.posun >= 100 ? `Popojděte ${cz(q.posun / 100, 1)} m.` : `Popojděte ${cz(Math.round(q.posun / 5) * 5)} cm.`); if (a >= 10) t.push(q.otoceni > 0 ? `Otočte o ${a}° doleva.` : `Otočte o ${a}° doprava.`);
      if (Math.abs(s1 - s0) >= 10) t.push(s1 === 0 ? 'Položte vodorovně.' : s1 === 90 ? 'Zvedněte úplně na výšku.' : s1 > s0 ? `Zvedněte jeden konec na ${s1}°.` : `Skloňte na ${s1}°.`); if (!t.length) t.push('Kousek posuňte.');
      const k = { i: q.do_, od: q.od, t }; if (r.nejhorsi > q.od && r.nejhorsi <= q.do_ && r.rezerva < 3 && !kam) { kam = 1; k.druh = r.rezerva < 0 ? 'stop' : 'uzke'; k.pozn = r.rezerva < 0 ? 'Tady to nepustí dál.' : 'Tady je nejtěsnější místo.'; } o.push(k); if (k.druh === 'stop') { k.i = r.nejhorsi; break; }
    }
    return o;
  }
  function kroky(r, T) { $('#kroky').innerHTML = krokyText(r, T).map(k => `<li class="${k.druh || ''}"><button data-s="${k.i}"><span>${k.t.map(x => `<span>${x}</span>`).join('')}</span>${k.pozn ? `<small>${k.pozn}</small>` : ''}</button></li>`).join(''); }
  $('#kroky').addEventListener('click', ev => { const b = ev.target.closest('[data-s]'); if (b) { hraj(false); naMisto(+b.dataset.s); } });

  // ---------------------------------------------------------------- co pomůže
  let rada = null;
  function rady() {
    const spatne = d.cesta.map((_, i) => i).filter(i => { const r = vysl(i); return r.stav !== 'netyka' && (r.stav !== 'projde' || r.rezerva < 1); }), k = $('#kaPomoc'); if (!spatne.length) { k.hidden = true; return; }
    if (!rada) {
      const v = P.VECI[d.vec.druh], nohy = v.nohy && !d.vec.bezNoh && (d.vec.r.nohy === undefined || d.vec.r.nohy > 0), dvere = spatne.some(i => d.cesta[i].typ === 'dvere' || d.cesta[i].typ === 'dvereBok'), bez = Object.assign({}, d.vec, { bezNoh: true }), sirsi = z => z.typ === 'dvere' || z.typ === 'dvereBok' ? Object.assign({}, z, { s: Math.min(300, z.s + 4) }) : z;
      rada = []; if (nohy) rada.push({ id: 'nohy', t: v.nohy, vec: bez, z: q => q }); if (dvere) rada.push({ id: 'dvere', t: 'Vysadit dveře z pantů', p: 'Průchod bývá asi o 4 cm širší, přeměřte ho.', vec: d.vec, z: sirsi }); if (nohy && dvere) rada.push({ id: 'oboji', t: 'Nohy pryč i dveře z pantů', vec: bez, z: sirsi });
      rada.forEach(q => { q.i = spatne; for (const i of spatne) chtene.add(klic(q.vec, q.z(d.cesta[i]))); }); rada.forEach(q => spatne.forEach(i => spocti(q.vec, q.z(d.cesta[i]))));
    }
    k.hidden = false; const horsi = spatne.reduce((m, i) => Math.min(m, skore(vysl(i))), 99); let hotovo = 0, jde = false; const pol = [];
    for (const q of rada) { const r = q.i.map(i => hotove.get(klic(q.vec, q.z(d.cesta[i])))); if (r.some(x => !x)) { pol.push(`<li><div>${q.t}<small>počítám…</small></div></li>`); continue; } hotovo++; const s = Math.min(...r.map(skore)); if (s >= 0) jde = true; pol.push(`<li><div><b>${q.t}</b><small>${s >= 3 ? 'pak projde pohodlně' : s >= 0 ? `pak projde, zbude ${cz(s, 1)} cm` : s > horsi + .3 ? 'pomůže, ale nestačí to' : 'nepomůže'}</small>${q.p ? `<small>${q.p}</small>` : ''}</div>${s >= 0 ? `<button class="tl" data-rada="${q.id}">Použít</button>` : ''}</li>`); }
    if (hotovo === rada.length && !jde) pol.push(`<li><div><b>Jiná cesta nebo rozebrat</b><small>Zkuste balkon nebo okno, případně nechte věc rozložit na díly a zadejte největší z nich.</small></div></li>`);
    $('#pomoc').innerHTML = pol.join('');
  }
  $('#pomoc').addEventListener('click', ev => { const q = rada && rada.find(x => x.id === ev.target.dataset.rada); if (!q) return; d.vec = Object.assign({}, q.vec); for (const i of q.i) d.cesta[i] = q.z(d.cesta[i]); panelVec(); zmena(true); $('#verdikt').scrollIntoView({ block: 'nearest' }); });

  // ---------------------------------------------------------------- největší, co projde
  let nejKlic = '';
  function nejZrus() { if (nejKlic) { chtene.delete(nejKlic); nejKlic = ''; } $('#tlNej').disabled = false; $('#nejVysledek').textContent = ''; }
  $('#tlNej').addEventListener('click', () => {
    const k = $('#nejPole').value, n = $('#nejVysledek'), q = P.VECI[d.vec.druh].pole.find(x => x[0] === k); if (!q) return; nejKlic = 'nej' + k + JSON.stringify(d); chtene.add(nejKlic); $('#tlNej').disabled = true; n.textContent = 'Zkouším různé velikosti…'; const muj = nejKlic;
    uloha(nejKlic, { druh: 'nejvetsi', vec: d.vec, cesta: d.cesta, klic: k }, r => { if (muj !== nejKlic) return; nejKlic = ''; $('#tlNej').disabled = false; if (r.stav === 'chyba') { n.textContent = 'Výpočet se nepovedl.'; return; } n.innerHTML = r.x == null ? '<span>Neprojde ani nejmenší. Zmenšete jiný rozměr.</span>' : `<span>${r.mez ? `${q[1]}: projde i ${cz(r.x)} cm, víc už stránka nezkouší.` : `${q[1]}: nejvýš ${cz(r.x)} cm.`}</span> <button class="tl" data-nastav="${r.x}" data-k="${k}">Ukázat</button>`; }, (p, x) => { if (muj === nejKlic && x) n.textContent = `Zkouším ${cz(x)} cm…`; });
  });
  $('#nejVysledek').addEventListener('click', ev => { const b = ev.target.closest('[data-nastav]'); if (!b) return; d.vec.r[b.dataset.k] = +b.dataset.nastav; d = P.ocisti(d); panelVec(); zmena(); });

  // ---------------------------------------------------------------- tisk, odkaz, pohledy
  const rozm = () => { const r = d.vec.r; return `${cz(r.s, 1)} × ${cz(r.h, 1)} × ${cz(r.v, 1)} cm`; };
  $('#tlTisk').addEventListener('click', () => {
    if (!d.cesta.every((_, i) => vysl(i))) return Dialog.info('Počkejte, až výpočet doběhne.'); hraj(false); const bylo = ted, T = P.teleso(d.vec.druh, d.vec.r, d.vec.bezNoh); let h = '';
    d.cesta.forEach((z, i) => {
      const r = vysl(i), t = P.ZASTAVKY[z.typ]; ted = i; nakresleno = ''; scenaObnov(true); const f = [];
      if (r.snimky && scena) { const vyb = [...new Set([kr.length > 1 ? kr[0].do_ : Math.floor(sn.length * .3), r.nejhorsi, kr.length > 1 ? kr[kr.length - 1].od : Math.floor(sn.length * .8)])].filter(q => r.rezerva >= 0 || q <= r.nejhorsi).sort((a, b) => a - b); for (const q of vyb) f.push(`<figure><img alt="" src="${scena.foto(sn[q], 640, 460, q === r.nejhorsi && r.rezerva < 3 ? scena.dotyk(sn[q]) : null)}">${q === r.nejhorsi ? `<figcaption>${r.rezerva < 0 ? 'Tady to nepustí dál.' : 'Nejtěsnější místo'}</figcaption>` : ''}</figure>`); }
      h += `<section class="prekazka"><h2>${i + 1}. ${e(jmeno(i))}</h2><p>${t.pole.filter(q => !(z.typ === 'schody' && +z.otocka === 0 && ['podesta', 'mezera', 'zabradli'].includes(q[0]))).map(q => `<span>${q[1]}: ${cz(z[q[0]], 1)} cm</span>`).join(', ')}</p><p><b>${r.stav === 'netyka' ? 'Netýká se téhle věci.' : r.stav === 'projde' ? r.rezerva >= 3 ? 'Projde, všude zbývají aspoň 3 cm.' : `Projde, zbývá ${cz(r.rezerva, 1)} cm.` : r.rezerva != null ? `Neprojde, chybí asi ${cz(P.chybi(r))} cm.` : 'Neprojde.'}</b></p>${f.length ? `<div class="fotky">${f.join('')}</div>` : ''}${r.snimky ? `<ol>${krokyText(r, T).map(k => `<li>${k.t.map(x => `<span>${x}</span>`).join(' ')}${k.pozn ? ` <b>${k.pozn}</b>` : ''}</li>`).join('')}</ol>` : ''}</section>`;
    });
    $('#tiskovina').innerHTML = `<h1>${P.VECI[d.vec.druh].nazev}</h1><p>${rozm()}${d.vec.bezNoh ? ' <span>bez nohou</span>' : ''}</p>${h}<p class="paticka">Výpočet nepočítá s měkkými polštáři ani s místem na ruce. Před nošením přeměřte nejtěsnější místa.</p>`;
    ted = bylo; nakresleno = ''; scenaObnov(true); const im = $$('#tiskovina img').map(q => q.decode().catch(() => {})); Promise.all(im).then(() => window.print());
  });
  $('#tlPoslat').addEventListener('click', async () => { const u = location.href.split(/[?#]/)[0] + '#c=' + P.naOdkaz(d); try { await navigator.clipboard.writeText(u); Dialog.info('Odkaz je zkopírovaný. Nese věc i celou cestu.'); } catch (x) { await Dialog.zeptej('Zkopírujte odkaz ručně:', u); } });
  $('#tlZnovu').addEventListener('click', async () => { if (!await Dialog.potvrd('Smazat zadání a začít znovu?')) return; d = P.VYCHOZI(); moje = null; ted = 0; otevrene = new Set([0]); uloz(); vsechno(); });
  function vsechno() { $('#cizi').hidden = !moje; panelVec(); panelCesta(); zastavky(); prepocti(); scenaObnov(true); }
  function zAdresy() { const m = /^#c=([\w-]+)/.exec(location.hash); if (!m) return; const x = P.zOdkazu(m[1]); history.replaceState(null, '', location.pathname + location.search); if (!x) { setTimeout(() => Dialog.chyba('Odkaz je poškozený, otevřelo se vaše zadání.'), 60); return; } if (!moje) moje = d; d = x; ted = 0; otevrene = new Set([0]); }
  addEventListener('hashchange', () => { if (/^#c=/.test(location.hash)) { zAdresy(); vsechno(); prepni('zkus'); } });
  $('#ciZpet').addEventListener('click', () => { d = moje; moje = null; ted = 0; otevrene = new Set([0]); vsechno(); });
  $('#ciNechat').addEventListener('click', () => { moje = null; uloz(); $('#cizi').hidden = true; Dialog.info('Uloženo.'); });
  function prepni(p) { pohled = p; hraj(false); for (const [k, i] of Object.entries({ zkus: '#poZkus', mereni: '#poMereni', clanek: '#poClanek' })) $(i).hidden = k !== p; $$('#pohledy .tl').forEach(b => b.setAttribute('aria-pressed', b.dataset.pohled === p)); scrollTo(0, 0); if (p === 'zkus' && scena) scena.kresli(); }
  $('#pohledy').addEventListener('click', ev => { const b = ev.target.closest('[data-pohled]'); if (b) prepni(b.dataset.pohled); });

  zAdresy(); prepni('zkus'); vsechno();
  window.PROJDE_UI = { stav: () => ({ d, ted, moje: !!moje, hraje, poz, sn, kr, pohled, rada, hotovo: d.cesta.every((_, i) => vysl(i)) && !fronta.length && dilna.every(w => !w.u) }), vysl, vyber, scena, naMisto, prepni };
})();
