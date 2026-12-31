/* ============================================================
   Mostní dílna – okna: úkoly s výzvou dne, vlastními úkoly a postupem,
   porovnání návrhů, hledání levnějšího mostu a zadání vlastního úkolu.
   Volá ui.js: MOSTY_OKNA(api) → { ukoly, porovnat, optimal, zadat }.
   ============================================================ */
window.MOSTY_OKNA = function (A) {
  'use strict';
  const { M, S, U, V, VY, $, esc, cislo, kc, hvezdy, denText, bezI } = A, O = MOSTY_OPTIMAL, klon = A.klon;
  const pocitej = (z, f) => Object.values(z).filter(f).length;

  /** Malý náčrt mostu v barvách tématu. */
  function nacrt(m, s) {
    const xs = m.uzly.map(u => u[0]).concat([0, m.teren.L]), ys = m.uzly.map(u => u[1]).concat([0, m.teren.y1 || 0]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), w = 150, h = Math.max(34, Math.min(76, (y1 - y0) / (x1 - x0) * 138 + 12)), k = Math.min(138 / (x1 - x0), (h - 10) / Math.max(0.5, y1 - y0)), X = x => (75 + (x - (x0 + x1) / 2) * k).toFixed(1), Y = y => (h / 2 - (y - (y0 + y1) / 2) * k).toFixed(1);
    return `<svg viewBox="0 0 ${w} ${h.toFixed(0)}" width="${s || 130}" aria-hidden="true" style="display:block;max-width:100%">${m.pruty.map(p => { const a = m.uzly[p[0]], b = m.uzly[p[1]], q = M.PROFILY[p[2]]; return `<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="${q.mat === 'drevo' && !q.deck ? 'var(--drevo)' : 'var(--text-muted)'}" stroke-width="${q.deck ? 3 : q.lano ? 1 : 1.8}" stroke-linecap="round"/>`; }).join('')}</svg>`;
  }

  /* ---------------- okno Úkoly ---------------- */
  const OUSKA = { karty: null, vyzva: vypisVyzvu, vlastni: vypisVlastni, postup: vypisPostup };
  function ouska(t) { document.querySelectorAll('[data-ousko]').forEach(b => { b.setAttribute('aria-selected', b.dataset.ousko === t); b.tabIndex = b.dataset.ousko === t ? 0 : -1; }); for (const k of Object.keys(OUSKA)) $(k).hidden = k !== t; if (t === 'karty') A.vypisKarty(); else OUSKA[t](); }
  function ukoly(t) { if (S.rezim === 'ukoly') A.uloz(); ouska(t); A.otevriOkno('dUkoly'); }
  const NAR = ['', 'snadná', 'střední', 'těžká'];
  function meta(u) { const v = M.VOZIDLA[u.st.vozidlo]; return `<span>${`${u.st.L} m · ${I18N.preloz(v.nazev)} ${cislo(v.hmotnost, 1)} t · rozpočet ${kc(u.rozpocet)}`}</span>`; }
  function vypisVyzvu() {
    const dnes = VY.iso(new Date()), u = VY.den(dnes), z = A.vyzvy[dnes] || {}, serie = VY.serie(A.vyzvy, dnes), dny = [], tyden = (new Date(dnes + 'T12:00:00Z').getUTCDay() + 6) % 7, zac = VY.posun(dnes, -tyden - 21); for (let d = zac; d <= dnes; d = VY.posun(d, 1)) dny.push(d);
    $('vyzva').innerHTML = `<div class="velka"><div><h3>${esc(u.nazev)}</h3><p>${`Dnes ${denText(dnes)}, ${I18N.preloz(NAR[u.narocnost])}`} · ${meta(u)}</p><p>${esc(u.text)}</p></div><div class="rada"><button class="tl hlavni-tl" data-den="${dnes}">${z.h ? `Zlepšit ${hvezdy(z.h)}` : z.p ? 'Pokračovat' : 'Stavět'}</button></div></div>
      ${serie ? `<p>${`Splněných výzev v řadě: ${serie}`}</p>` : ''}<p>Každý den nové zadání, pro všechny stejné. Od pondělí do víkendu přitvrzuje. Zmeškané výzvy si můžete doplnit.</p>
      <div class="dny">${dny.slice(0, 7).map(d => `<span data-i18n="ne" style="text-align:center;font-size:.72rem;color:var(--text-faint)">${I18N.datum(new Date(d + 'T12:00:00'), { weekday: 'short' })}</span>`).join('')}${dny.map(d => { const q = A.vyzvy[d] || {}; return `<button class="den${d === dnes ? ' dnes' : ''}" data-den="${d}" aria-label="${`Výzva ${denText(d)}, hvězdy: ${q.h || 0} ze 3`}">${+d.slice(8)}.${d === dny[0] || d.slice(8) === '01' ? ` ${+d.slice(5, 7)}.` : ''}<i>${q.h ? '★'.repeat(q.h) : '·'}</i></button>`; }).join('')}</div>`;
  }
  function vypisVlastni() {
    $('vlastni').innerHTML = `<p>Postavte v dílně most, přidejte pravidla a pošlete odkaz. Kdo ho otevře, dostane stejné staveniště bez vašeho mostu a musí se vejít do rozpočtu.</p><div class="rada" style="margin-bottom:10px"><button class="tl hlavni-tl" data-prikaz="zadat">🎯 Zadat úkol z mostu v dílně</button></div>`
      + (A.vlastni.length ? A.vlastni.map(z => { let u; try { u = VY.prevezmi(z.data); } catch (e) { return ''; } return `<div class="radek-ul"><span><b data-i18n="ne">${esc(u.nazev)}</b> <i style="color:var(--warn);font-style:normal">${z.h ? hvezdy(z.h) : ''}</i><small>${z.moje ? '<em>Můj úkol</em> · ' : ''}${meta(u)}</small></span><button class="tl" data-vlastni="${esc(z.id)}">Stavět</button><button class="tl" data-poslat="${esc(z.id)}" aria-label="Zkopírovat odkaz na úkol" title="Zkopírovat odkaz na úkol">🔗</button><button class="tl" data-zrusit="${esc(z.id)}" aria-label="Smazat úkol">🗑</button></div>`; }).join('') : '<p>Zatím tu žádný úkol není.</p>');
  }
  function vypisPostup() {
    const pevne = U.ULOHY.map(u => A.ukoly[u.id] || {}), hv = pevne.reduce((a, z) => a + (z.h || 0), 0), dalsi = U.ULOHY.find((u, i) => !pevne[i].h) || U.ULOHY.find((u, i) => pevne[i].h < 3), dny = Object.keys(A.vyzvy).filter(d => A.vyzvy[d].h).sort(); let nej = 0, r = 0, pred = '';
    for (const d of dny) { r = pred && VY.posun(pred, 1) === d ? r + 1 : 1; pred = d; nej = Math.max(nej, r); } const p = window.MOSTY_UI ? window.MOSTY_UI.uc.postup : { metody: {} }, met = Object.keys(p.metody).length;
    const c = (n, t) => `<div><b>${n}</b>${t}</div>`;
    $('postup').innerHTML = `<div class="cisla">${c(`${hv} / ${U.ULOHY.length * 3}`, 'hvězd v úkolech')}${c(`${pocitej(pevne, z => z.h)} / ${U.ULOHY.length}`, 'splněných úkolů')}${c(dny.length, 'splněných výzev dne')}${c(nej, 'nejdelší řada výzev')}${c(A.vlastni.filter(z => z.h).length, 'splněných vlastních úkolů')}${c(`${met} / 4`, 'vyzkoušených metod výuky')}${c(p.dobre || 0, 'sil spočítaných správně')}</div>
      ${dalsi ? `<div class="velka"><div><h3>${(A.ukoly[dalsi.id] || {}).h ? 'Kde ještě chybí hvězdy' : 'Další na řadě'}</h3><p>${`${dalsi.cislo}. ${I18N.preloz(dalsi.nazev)}`} · ${meta(dalsi)}</p></div><button class="tl hlavni-tl" data-uloha="${dalsi.id}">Stavět</button></div>` : '<p><b>Všech 18 úkolů na tři hvězdy. Víc už úkoly nenabídnou, zkuste výzvu dne nebo zadejte úkol někomu jinému.</b></p>'}
      ${met < 4 ? `<div class="velka"><div><h3>Výuka</h3><p>Dílna umí ukázat, jak se síly počítají, krok za krokem na vašem mostě.</p></div><button class="tl" data-metoda="${['stycnik', 'prusek', 'cara', 'kmit'].find(k => !p.metody[k])}">Zkusit další metodu</button></div>` : ''}<p>Postup zůstává jen v tomhle prohlížeči.</p>`;
  }

  /* ---------------- porovnání návrhů ---------------- */
  let vzory = null, porCas = 0;
  function zmer(m) { const ob = M.trasa(m).ok ? M.obalka(m) : null, c = M.cena(m), k = M.kmitani(m, 3), s = k.find(x => x.svisly > 0.5) || k[0]; return { m, cena: c.celkem, hmot: c.hmot, v: ob && ob.ok ? ob.vyuziti : null, pruhyb: ob && ob.ok ? ob.pruhyb : null, f: s ? s.f : null, n: m.pruty.length }; }
  function porovnat() {
    vzory = null; const m = S.most, r = []; if (m.pruty.length) r.push(Object.assign(zmer(m), { nazev: m.nazev || I18N.t('Rozestavěný most'), ted: true }));
    for (const z of A.ulozene) { try { const q = M.over(klon(z.m)); if (q.pruty.length) r.push(Object.assign(zmer(q), { nazev: z.nazev, id: z.id })); } catch (e) { /* poškozený zápis přeskočit */ } }
    porovnat.radky = r; vypisPorovnani(); A.otevriOkno('dPorovnani');
  }
  function vypisPorovnani() {
    const t = S.most, sejne = q => q.m.teren.L === t.teren.L && (q.m.teren.y1 || 0) === (t.teren.y1 || 0) && q.m.vozidlo === t.vozidlo, vse = porovnat.radky.concat(vzory || []), a = vse.filter(sejne).sort((x, y) => (x.v == null || x.v > 1) - (y.v == null || y.v > 1) || x.cena - y.cena), b = vse.filter(q => !sejne(q)), dobre = a.filter(q => q.v != null && q.v <= 1), nej = (k, max) => dobre.length > 1 ? Math[max ? 'max' : 'min'](...dobre.map(q => q[k])) : NaN;
    const N = { cena: nej('cena'), hmot: nej('hmot'), v: NaN, pruhyb: nej('pruhyb'), f: nej('f', true) }, bu = (q, k, text) => `<td class="${dobre.includes(q) && q[k] === N[k] ? 'nej' : ''}">${text}</td>`;
    const tab = (r, jine) => `<div class="tab-obal"><table class="porovnani"><thead><tr><th>Most</th>${jine ? '<th>Rozpětí, vozidlo</th>' : ''}<th>Cena</th><th>Hmotnost</th><th>Využití</th><th>Průhyb</th><th>Frekvence</th><th>Prutů</th><th></th></tr></thead><tbody>${r.map(q => `<tr>
      <td><b${q.vzor != null ? '' : ' data-i18n="ne"'}>${esc(q.nazev)}</b>${q.ted ? ' <small>(právě otevřený)</small>' : ''}${nacrt(q.m)}</td>${jine ? `<td>${`${q.m.teren.L} m, ${I18N.preloz(M.VOZIDLA[q.m.vozidlo].nazev)}`}</td>` : ''}${bu(q, 'cena', kc(q.cena))}${bu(q, 'hmot', `${cislo(q.hmot / 1000, 1)} t`)}<td${q.v > 1 ? ' style="color:var(--danger)"' : ''}>${q.v == null ? 'nestojí' : `${cislo(q.v * 100, 0)} %`}</td>${bu(q, 'pruhyb', q.pruhyb == null ? '–' : `${cislo(q.pruhyb * 1000, 1)} mm`)}${bu(q, 'f', q.f == null ? '–' : `${cislo(q.f, 1)} Hz`)}<td>${q.n}</td><td>${q.ted ? '' : q.vzor != null ? `<button class="tl" data-vzormost="${q.vzor}">Postavit</button>` : `<button class="tl" data-otevri="${esc(q.id)}">Otevřít</button>`}</td></tr>`).join('')}</tbody></table></div>`;
    $('porTelo').innerHTML = `<p>${`Mosty pro rozpětí ${t.teren.L} m a vozidlo ${I18N.preloz(M.VOZIDLA[t.vozidlo].nazev)}. Zeleně je nejlepší hodnota mezi těmi, které vozidlo unesou.`}</p>${a.length ? tab(a) : '<p>Zatím není co porovnávat. Postavte most, nebo přidejte vzorové.</p>'}
      <div class="rada" style="margin:10px 0">${vzory ? '' : '<button class="tl" id="porVzory">🌉 Přidat vzorové mosty pro tohle staveniště</button>'}</div>${b.length ? `<details><summary>${`Uložené mosty pro jiné podmínky (${b.length})`}</summary>${tab(b, true)}</details>` : ''}${A.ulozene.length ? '' : '<p>Další návrhy sem přidáte uložením: Most → Uložit do prohlížeče.</p>'}`;
    if ($('porVzory')) $('porVzory').onclick = spocitejVzory;
  }
  function spocitejVzory() {                // po kouskách, ať okno nezamrzne; z každého druhu jen nejlevnější vyhovující
    const m0 = klon(S.most); m0.uzly = []; m0.pruty = []; const vse = O.vzory(m0, { mostovka: true, povolene: S.rezim === 'ukoly' ? S.uloha.povolene : null }), nej = new Map(), beh = ++porCas, tl = $('porVzory'); tl.disabled = true; let i = 0;
    const mat = S.rezim === 'ukoly' ? ['drevo', 's235', 's355'].filter(k => M.RADY[k].some(id => S.uloha.povolene.includes(id))) : ['s235'];
    (function dal() {
      if (beh !== porCas || !$('dPorovnani').open) return; const konec = performance.now() + 30;
      while (i < vse.length && performance.now() < konec) { const m = vse[i++]; try { const n = M.navrhni(m, { mostovka: true, materialy: mat, povolene: S.rezim === 'ukoly' ? S.uloha.povolene : null }); if (!n.ok) continue; const k = m.vzor, c = M.cena(n.most).celkem, q = nej.get(k); if (!q || c < q.c) nej.set(k, { c, m: n.most }); } catch (e) { /* tvar sem nejde */ } }
      if (i < vse.length) { tl.textContent = `Počítám ${i} z ${vse.length}…`; setTimeout(dal); return; }
      const r = [...nej.values()].sort((a, b) => a.c - b.c).slice(0, 6); vzory = r.map((q, j) => Object.assign(zmer(q.m), { nazev: druhMostu(q.m), vzor: j })); if (!r.length) Dialog.info('Pro tohle staveniště žádný vzorový most nevychází.'); vypisPorovnani();
    })();
  }
  const druhMostu = m => { const [t, p] = m.vzor.split('|'); return M.SABLONY[t] + (p === 'horni' ? ', mostovka nahoře' : ''); };

  /* ---------------- hledání levnějšího mostu ---------------- */
  let prace = null, nalez = null;
  function optimal() {
    const m = S.most; if (!m.pruty.length) return Dialog.chyba('Nejdřív něco postavte.'); nalez = null; zastavHledani(); const mats = new Set(m.pruty.map(p => M.PROFILY[p[2]]).filter(q => !q.deck && !q.lano).map(q => q.mat));
    $('optTelo').innerHTML = `<p>Dílna vyjde z vašeho mostu a zkouší měnit profily i tvar. Výsledek nejdřív ukáže, vyměnit most můžete potom.</p><div class="volby">
      <label class="pod">Co má být co nejmenší<select id="opCil"><option value="cena">cena</option><option value="hmot">hmotnost</option></select></label><label class="pod">Průhyb<select id="opPruhyb"><option value="0">nehlídat</option>${[200, 300, 500, 800].map(n => `<option value="${n}">${`nejvýš L/${n} (${cislo(m.teren.L / n * 1000, 0)} mm)`}</option>`).join('')}</select></label>
      <h3>Co se smí měnit</h3><label><input type="checkbox" id="opTvar" checked>Smí posouvat styčníky</label><label><input type="checkbox" id="opUbirat" checked>Smí ubírat pruty</label><label><input type="checkbox" id="opJine" checked>Smí použít jiný druh mostu</label><label${O.soumerny(m) ? '' : ' hidden'}><input type="checkbox" id="opSoumerne" checked>Zachovat souměrnost</label><label><input type="checkbox" id="opDeck" checked>Smí měnit mostovku</label>
      <h3>Z čeho smí být</h3>${[['drevo', 'Dřevo C24'], ['s235', 'Ocel S235'], ['s355', 'Ocel S355']].map(([k, n]) => `<label><input type="checkbox" data-mat="${k}"${mats.has(k) || (!mats.size && k === 's235') ? ' checked' : ''}>${n}</label>`).join('')}</div>
      <div class="rada"><button class="tl hlavni-tl" id="opStart">Hledat</button><span id="opStav" role="status" style="align-self:center;font-size:.86rem"></span></div><div class="ukazatel" id="opPruh" hidden style="margin-top:10px"><i style="width:0"></i></div><div id="opVysledek" style="margin-top:12px"></div>`;
    $('opStart').onclick = () => { if (prace) { zastavHledani(); $('opStart').textContent = 'Hledat'; $('opStav').textContent = 'Zastaveno.'; $('opPruh').hidden = true; } else hledej(); }; A.otevriOkno('dOptimal');
  }
  function zastavHledani() { if (!prace) return; if (prace.w) prace.w.terminate(); prace.stop = true; prace = null; }
  function hledej() {
    const mats = [...document.querySelectorAll('#optTelo [data-mat]:checked')].map(i => i.dataset.mat); if (!mats.length) return Dialog.chyba('Vyberte aspoň jeden materiál.');
    const volby = { cil: $('opCil').value, pruhyb: +$('opPruhyb').value, tvar: $('opTvar').checked, ubirat: $('opUbirat').checked, jine: $('opJine').checked, soumerne: $('opSoumerne').checked, mostovka: $('opDeck').checked, materialy: mats, limit: 2500 }, most = klon(S.most), ja = prace = {};
    $('opStart').textContent = 'Zastavit'; $('opVysledek').innerHTML = ''; $('opPruh').hidden = false; const fmt = c => volby.cil === 'cena' ? kc(c) : `${cislo(c / 1000, 2)} t`;
    const prubeh = p => { if (prace !== ja) return; $('opPruh').firstElementChild.style.width = Math.min(100, p.pocet / volby.limit * 100) + '%'; $('opStav').textContent = Number.isFinite(p.nej) ? `Zkoušeno mostů: ${cislo(p.pocet, 0)}, zatím nejlepší ${fmt(p.nej)}` : `Zkoušeno mostů: ${cislo(p.pocet, 0)}`; };
    const hotovo = v => { if (prace !== ja) return; if (ja.w) ja.w.terminate(); prace = null; $('opStart').textContent = 'Hledat znovu'; $('opPruh').hidden = true; $('opStav').textContent = ''; vysledek(v, volby, most, fmt); };
    const poKouskach = () => { const g = O.hledej(most, volby); (function dal() { if (prace !== ja) return; const t = performance.now() + 25; let k; do k = g.next(); while (!k.done && performance.now() < t); if (k.done) return hotovo(k.value); prubeh(k.value); setTimeout(dal); })(); };
    try { const w = ja.w = new Worker('mosty/optimal_worker.js'); w.onmessage = e => { if (e.data.prubeh) prubeh(e.data.prubeh); else if (e.data.vysledek) hotovo(e.data.vysledek); else if (prace === ja) { w.terminate(); ja.w = null; poKouskach(); } }; w.onerror = e => { e.preventDefault(); if (prace !== ja) return; w.terminate(); ja.w = null; poKouskach(); }; w.postMessage({ most, volby }); } catch (e) { ja.w = null; poKouskach(); }
  }
  function vysledek(v, volby, most, fmt) {
    const el = $('opVysledek'); if (!v.ok) { el.innerHTML = `<p class="souhlas ne">${esc(v.duvod)}</p>`; return; }
    const beze = v.puvodniOk && v.po >= v.pred - 0.5; if (beze) { el.innerHTML = '<p><b>Nic lepšího se nenašlo.</b> Zkuste povolit další materiál nebo jiný druh mostu.</p>'; return; }
    nalez = v.most; const s = most.teren.L / 2, a = M.statika(most, s), b = M.statika(v.most, s), ob = M.obalka(v.most), c = M.cena(v.most), c0 = M.cena(most);
    el.innerHTML = `<div class="predpo"><div><h3>Teď</h3><div class="obr">${V.svg(V.vykres(most, a, 150, 62), { bezRozmeru: true })}</div><p>${`${kc(c0.celkem)} · ${cislo(c0.hmot / 1000, 1)} t`}${v.puvodniOk ? '' : ' · <b style="color:var(--danger)">vozidlo neunese</b>'}</p></div><div><h3>Návrh</h3><div class="obr">${V.svg(V.vykres(v.most, b, 150, 62), { bezRozmeru: true })}</div><p>${`${kc(c.celkem)} · ${cislo(c.hmot / 1000, 1)} t`} · ${`využití ${cislo(ob.vyuziti * 100, 0)} %, průhyb ${cislo(ob.pruhyb * 1000, 1)} mm`}</p></div></div>
      <p>${v.puvodniOk ? `<b style="color:var(--ok)">${`Úspora ${cislo((1 - v.po / v.pred) * 100, 0)} %: ${fmt(v.pred)} → ${fmt(v.po)}.`}</b> ` : ''}${`Návrh prošel zkouškou i přejezdem vozidla po ${v.prejezd.snimku} krocích.`}</p><div class="rada"><button class="tl hlavni-tl" id="opPouzit">Postavit návrh</button></div>`;
    $('opPouzit').onclick = () => { const n = nalez; $('dOptimal').close(); A.zmen(m => { m.uzly = n.uzly; m.pruty = n.pruty; }); Dialog.info('Návrh je postavený. Původní most vrátí tlačítko ↶.'); };
  }

  /* ---------------- zadat vlastní úkol ---------------- */
  function zadat() {
    if (S.rezim === 'ukoly') return Dialog.chyba('Úkol se zadává z mostu v dílně. Přepněte se do ní.'); const m = S.most; if (!m.pruty.length) return Dialog.chyba('Nejdřív postavte most, podle kterého se rozpočet nastaví.');
    const c = M.cena(m).celkem, mats = new Set(m.pruty.map(p => M.PROFILY[p[2]]).filter(q => !q.deck).map(q => q.lano ? 'lano' : q.mat)), vl = A.vlivy(m);
    $('zadTelo').innerHTML = `<p>Staveniště, vozidlo i podpory se vezmou z dílny. Váš most v odkazu není, jen jeho cena: kdo postaví stejně levně, dostane tři hvězdy.</p><div class="volby"><label class="pod">Název úkolu<input id="zaNazev" maxlength="60" data-i18n="ne" value="${esc(m.nazev || '')}"></label><label class="pod">Rozpočet [Kč]<input id="zaRozpocet" type="number" min="${c}" step="5000" value="${Math.ceil(c * 1.25 / 5000) * 5000}"></label>
      <label class="pod">Průhyb<select id="zaPruhyb"><option value="0">nehlídat</option>${[100, 150, 200, 300, 500, 600, 800].map(n => `<option value="${n}">${`nejvýš L/${n} (${cislo(m.teren.L / n * 1000, 0)} mm)`}</option>`).join('')}</select></label><label class="pod cele">Vzkaz řešiteli<textarea id="zaText" rows="2" maxlength="300" data-i18n="ne"></textarea></label>
      <h3>Dovolené materiály</h3>${[['drevo', 'Dřevo C24'], ['s235', 'Ocel S235'], ['s355', 'Ocel S355'], ['lano', 'Lano']].map(([k, n]) => `<label><input type="checkbox" data-zamat="${k}"${mats.has(k) ? ' checked' : ''}>${n}</label>`).join('')}</div>
      <p>${`${m.teren.L} m · ${I18N.preloz(M.VOZIDLA[m.vozidlo].nazev)} · váš most ${kc(c)}`}${vl ? ` · ${esc(vl)}` : ''}</p><p class="souhlas ne" id="zaChyba" role="alert"></p><div class="rada"><button class="tl hlavni-tl" id="zaOdkaz">🔗 Zkopírovat odkaz na úkol</button><button class="tl" id="zaZkusit">Zkusit si ho</button></div>`;
    const udelej = () => { try { const u = VY.zMostu(S.most, { nazev: $('zaNazev').value, text: $('zaText').value, rozpocet: Math.round(+$('zaRozpocet').value) || 0, pruhyb: +$('zaPruhyb').value, materialy: [...document.querySelectorAll('[data-zamat]:checked')].map(i => i.dataset.zamat) }); $('zaChyba').textContent = ''; A.pridejVlastni(u, true); return u; } catch (e) { $('zaChyba').textContent = I18N.preloz(e.message); return null; } };
    $('zaOdkaz').onclick = () => { const u = udelej(); if (u) A.odkazUkolu(u); }; $('zaZkusit').onclick = () => { const u = udelej(); if (u) { $('dZadani').close(); A.otevriUkol(u); } }; A.otevriOkno('dZadani');
  }

  /* ---------------- ovládání ---------------- */
  const otevriUkol = u => { if (!u) return Dialog.chyba('Úkol se nepodařilo otevřít.'); $('dUkoly').close(); if (S.rezim === 'ukoly') A.uloz(); A.otevriUkol(u); };
  document.addEventListener('click', e => {
    const q = s => e.target.closest(s); let b;
    if ((b = q('[data-ousko]'))) return ouska(b.dataset.ousko); if ((b = q('[data-den]'))) return otevriUkol(A.najdiUkol('den-' + b.dataset.den)); if ((b = q('[data-vlastni]'))) return otevriUkol(A.najdiUkol(b.dataset.vlastni)); if ((b = q('[data-metoda]'))) { $('dUkoly').close(); return window.MOSTY_UI.uc.otevri(b.dataset.metoda); }
    if ((b = q('[data-poslat]'))) { const u = A.najdiUkol(b.dataset.poslat); return u && A.odkazUkolu(u); }
    if ((b = q('[data-zrusit]'))) { const id = b.dataset.zrusit; Dialog.potvrd('Smazat tenhle úkol i s rozestavěným mostem?').then(a => { if (!a) return; if (S.uloha && S.uloha.id === id) A.doDilny(); A.vlastni = A.ctiVlastni().filter(z => z.id !== id); vypisVlastni(); }); return; }
    if ((b = q('[data-vzormost]'))) { const m = klon(vzory[+b.dataset.vzormost].m); $('dPorovnani').close(); if (S.rezim === 'dilna') A.zmen(x => { x.uzly = m.uzly; x.pruty = m.pruty; }); else { m.nazev = ''; delete m.vzor; A.doDilny(m); } }
  });
  document.querySelector('.ouska').addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return; e.preventDefault(); const k = Object.keys(OUSKA), t = document.querySelector('[data-ousko][aria-selected="true"]').dataset.ousko, n = k[(k.indexOf(t) + d + k.length) % k.length]; ouska(n); document.querySelector(`[data-ousko="${n}"]`).focus(); });
  $('dOptimal').addEventListener('close', zastavHledani);
  const prekresli = () => { const b = document.querySelector('[data-ousko][aria-selected="true"]'); if (b) ouska(b.dataset.ousko); };
  return { ukoly, prekresli, porovnat, optimal, zadat, get prace() { return !!prace; } };
};
