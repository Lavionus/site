/* ============================================================
   vyuctovani_najmu/ui_agenda.js – záložka Platby (evidence, výpis z banky,
   dlužníci, upomínky) a nástroje z nabídky Další: přehled domů,
   porovnání let, zvýšení nájemného, předávací protokol, podklad pro daň.
   Registruje se do VYUCTOVANI_UI z ui.js; data-p a data-pr fungují stejně.
   ============================================================ */
(function () {
  'use strict';
  const J = window.VYUCTOVANI, L = window.VYUCTOVANI_LIST, A = window.VYUCTOVANI_AGENDA, B = window.VYUCTOVANI_BANKA, K = window.VYUCTOVANI_LISTINY, U = window.VYUCTOVANI_UI, D = window.Dialog;
  const e = L.escHtml, { kc, cz, datumCz, hal, soucet, DATA } = J, { KRESLI, PR, ZMENY, TISK, popisek, inTxt, inCis, inDat, inZas, inSel, tl, dnesIso } = U, $ = id => document.getElementById(id);
  const P = () => U.projekt, V = () => U.vysledek;
  /* domy, se kterými se počítá dohromady: ukázky a vlastní zvlášť */
  const domy = () => Object.values(U.sklad().projekty).filter(x => !!x.ukazka === !!P().ukazka);
  const nazevBytu = n => (P().byty.find(b => b.id === n.bytId) || {}).nazev || '';
  const dnuSlovy = k => k + (k === 1 ? ' den' : k > 1 && k < 5 ? ' dny' : ' dnů');
  const kolik = (k, a, b, c) => k + ' ' + (k === 1 ? a : k > 1 && k < 5 ? b : c);
  const prazdno = (nadpis, text, dal) => `<section class="karta"><h2>${nadpis}</h2><p class="popis">${text}</p>${dal || ''}</section>`;
  const st = { kdo: '', pohled: '', keDni: '', stupen: 1, lhuta: 10, uroky: false, druh: 'prevzeti', rok: 0 };
  let projektStavu = '';
  function stav() { const id = P().id; if (projektStavu !== id) { projektStavu = id; st.kdo = ''; st.pohled = ''; st.keDni = ''; } return st; }
  const vyberNajemce = (vyb, zmena, seznam) => popisek('Nájemník', `<select data-zmena="${zmena}">${seznam.map(n => `<option value="${n.id}" ${n === vyb ? 'selected' : ''}>${e(nazevBytu(n) + ' – ' + (n.jmeno || 'bez jména'))}</option>`).join('')}</select>`);
  const papir = (html, k) => `<div class="papir" data-k="${k}">${html}</div>`;

  /** Na telefonu se řádek tabulky .sklad rozloží pod sebe; popisky buněk se berou ze záhlaví. */
  function sklad(html) {
    const t = document.createElement('template'); t.innerHTML = html;
    for (const b of t.content.querySelectorAll('table.sklad')) { const h = [...b.querySelectorAll('thead th')].map(x => x.textContent); for (const r of b.tBodies[0].rows) [...r.cells].forEach((c, i) => { if (h[i]) c.dataset.n = h[i]; }); }
    return t.innerHTML;
  }

  /* ---------- Platby ---------- */
  const keDni = () => stav().keDni || dnesIso();
  const kdo = () => U.najemci().find(n => n.id === stav().kdo);
  KRESLI.platby = () => {
    const p = P(), S = stav(), N = U.najemci();
    if (!N.length) return prazdno('Platby', 'Přidejte nejdřív nájemníka.');
    const dl = A.dluhy(p, V(), keDni());
    const vyb = kdo() ? dl.find(d => d.najem === kdo()) : dl.slice().sort((a, b) => b.dluh - a.dluh)[0];
    if (S.pohled === 'upominka' && vyb) return upominka(vyb);
    if (S.pohled === 'predpis' && vyb) return predpis(vyb.najem);
    const jsou = p.evidence.pohyby.length > 0, celkem = soucet(dl.map(d => d.dluh));
    return `<section class="karta"><h2>Kdo má zaplaceno <span class="vpr">${tl('banka', '📥 Načíst výpis z banky', '', jsou ? '' : 'hlavni-tl')}${tl('pridejPohyb', '➕ Zapsat platbu', `data-n="${vyb ? vyb.najem.id : N[0].id}"`)}</span></h2>
${!jsou ? `<p class="popis">Zatím tu nejsou žádné platby. Načtěte výpis z banky v CSV, platby se přiřadí podle variabilního symbolu. Nebo je zapisujte ručně. Nic se nikam neodesílá.</p>` : `<p class="popis">Stav ke dni <b>${datumCz(keDni())}</b>. ${celkem ? `Po splatnosti je celkem <b class="ned">${kc(celkem)}</b>.` : 'Nikdo nic nedluží.'}</p>
<div class="posun"><table class="t sklad"><thead><tr><th>Nájemník</th><th class="c">Měsíčně má platit</th><th class="c">Přišlo</th><th class="c">Po splatnosti</th><th class="c">Úrok z prodlení</th><th></th></tr></thead><tbody>${dl.map(d => `<tr data-k="${d.najem.id}" ${d === vyb ? 'class="vybrany"' : ''}><td>${e(d.najem.jmeno || 'bez jména')}<br><span class="drob">${e(nazevBytu(d.najem))}</span></td><td class="c">${kc(d.mesicni)}</td><td class="c">${kc(d.ucet.prijato)}</td><td class="c">${d.dluh ? `<b class="ned">${kc(d.dluh)}</b><br><span class="drob">${dnuSlovy(d.dnu)}</span>` : '<span class="pre">v pořádku</span>'}</td><td class="c">${d.dluh ? (d.chybiSazba ? '?' : kc(d.urok)) : '–'}</td><td style="white-space:nowrap">${tl('platbyKdo', 'Detail', `data-n="${d.najem.id}"`)} ${d.dluh ? tl('upominka', '✉️ Upomínka', `data-n="${d.najem.id}"`) : ''}</td></tr>`).join('')}</tbody></table></div>`}
${porovnaniZaloh(dl)}
<details class="blok"><summary>Nastavení plateb</summary><div class="mrizka">${popisek('Stav ke dni', `<input type="date" data-zmena="platbyDen" value="${keDni()}">`)}${popisek('Den splatnosti v měsíci', inCis('evidence.den'))}${popisek('Když platba nestačí, kryje', inSel('evidence.deleni', [['pomer', 'nájemné i zálohy poměrně'], ['sluzby', 'nejdřív zálohy na služby'], ['najemne', 'nejdřív nájemné']]), 'sir2')}${popisek('Přijaté zálohy ve vyúčtování', inSel('evidence.zdroj', [['rucne', 'podle části Nájemníci (ručně)'], ['evidence', 'podle zapsaných plateb']]), 'sir2')}</div>
<p class="drob">Bez dohody se nájemné i zálohy platí předem, nejpozději do 5. dne měsíce (§ 2251 občanského zákoníku); připadne-li na víkend nebo svátek, platí nejbližší pracovní den. Platba bez určení se započte nejdřív na dluh, který už jste upomenuli, jinak na nejstarší (§ 1933). Jiné určení vyberte u platby.</p></details></section>` + (vyb && (jsou || hal(vyb.najem.prevod)) ? detail(vyb) : '');
  };
  /** Zálohy z plateb proti ručně zadaným – aby vyúčtování nepočítalo s penězi, které nepřišly. */
  function porovnaniZaloh(dl) {
    const p = P(); if (!p.evidence.pohyby.length || p.evidence.zdroj === 'evidence') return '';
    const v = V(), r = dl.map(d => { const x = v.ucty.find(q => q.usek.najem === d.najem); if (!x || x.vlastnik || x.pausal) return null; const z = soucet(Object.values(J.ucetNajmu(p, d.najem).zalohy)); return z !== x.prijato ? { d, z, r: x.prijato } : null; }).filter(Boolean);
    return `<div class="uvod" style="margin:12px 0 0"><p>${r.length ? `Vyúčtování teď počítá se zálohami zadanými ručně. Podle plateb vychází jinak: ${r.map(x => `${e(x.d.najem.jmeno)} ${kc(x.z)} místo ${kc(x.r)}`).join(', ')}.` : 'Zálohy ve vyúčtování souhlasí se zapsanými platbami. Můžete je brát rovnou z nich.'}</p>${tl('zalohyZPlateb', 'Brát zálohy z plateb')}</div>`;
  }
  function detail(d) {
    const p = P(), n = d.najem, i = p.najmy.indexOf(n), u = d.ucet, dnes = keDni(), moje = p.evidence.pohyby.map((x, k) => [x, k]).filter(([x]) => x.najemId === n.id).sort((a, b) => (a[0].datum < b[0].datum ? 1 : a[0].datum > b[0].datum ? -1 : 0));
    const mes = u.usek ? u.usek.mesice.map(m => [m.ym, J.mesicCz(m.ym)]) : [];
    return `<section class="karta" data-k="detail"><h2>${e(n.jmeno || 'bez jména')} <span class="vpr">${tl('predpis', '📄 Předpis plateb', `data-n="${n.id}"`)}${d.dluh ? tl('upominka', '✉️ Upomínka', `data-n="${n.id}"`) : ''}${tl('pridejPohyb', '➕ Zapsat platbu', `data-n="${n.id}"`)}</span></h2>
${d.vaznyDluh ? `<p class="drob ned">Dluh dosáhl tří měsíčních plateb (počítáno nájemné i se zálohami). Zákon to označuje za zvlášť závažné porušení povinnosti nájemce; před výpovědí je nutná písemná výzva s přiměřenou lhůtou (§ 2291 občanského zákoníku). Postup proberte s právníkem.</p>` : ''}${d.chybiSazba ? '<p class="drob ned">Pro začátek některého prodlení tu není repo sazba ČNB, úrok není úplný.</p>' : ''}
<div class="posun"><table class="t mesice"><thead><tr><th>Za co</th><th>Splatné</th><th class="c">Předpis</th><th class="c">Zaplaceno</th><th>Kdy přišlo</th><th>Stav</th></tr></thead><tbody>${u.polozky.map(q => `<tr><td>${e(q.nazev)}</td><td style="white-space:nowrap">${datumCz(q.splatnost)}</td><td class="c">${kc(q.N + q.Z)}</td><td class="c">${kc(q.zapN + q.zapZ)}</td><td>${q.casti.map(c => (c.id === 'prevod' ? 'převod' : `<span class="${c.datum >= q.prodleniOd ? 'ned' : ''}" style="white-space:nowrap">${datumCz(c.datum)}</span>`)).join(', ') || '–'}</td><td>${q.dluh ? (q.prodleniOd <= dnes ? `<b class="ned">chybí ${kc(q.dluh)}</b>` : 'ještě není splatné') : q.doVyuctovani ? `záloha ${kc(q.doVyuctovani)} je v nedoplatku` : '<span class="pre">zaplaceno</span>'}</td></tr>`).join('')}</tbody></table></div>
${u.preplatek ? `<p class="drob">Navíc přišlo <b>${kc(u.preplatek)}</b>, co zatím nemá předpis (platba dopředu nebo přeplatek).${u.vraceno ? ' Vráceno ' + kc(u.vraceno) + '.' : ''} Při založení dalšího období se převede.</p>` : ''}${d.preplVyuct ? `<p class="drob">Z vyúčtování máte vrátit přeplatek ${kc(d.preplVyuct)}${u.vraceno ? ', vráceno už bylo ' + kc(u.vraceno) : ''}.</p>` : ''}
<h3>Zapsané platby (${moje.length})</h3>${moje.length ? `<div class="posun"><table class="t sklad"><thead><tr><th>Datum</th><th class="c">Částka (Kč)</th><th>Na co</th><th>Za měsíc</th><th>Odkud</th><th></th></tr></thead><tbody>${moje.map(([x, k]) => { const c = `evidence.pohyby.${k}.`; return `<tr data-k="${x.id}"><td>${inDat(c + 'datum', 'aria-label="Datum platby"')}</td><td>${inCis(c + 'castka', 'aria-label="Částka"')}</td><td>${inSel(c + 'ucel', Object.entries(J.UCELY), '', 'aria-label="Na co je platba"')}</td><td>${x.ucel === 'najem' ? inSel(c + 'ym', [['', 'nejstarší dluh'], ...mes, ...(x.ym && !mes.some(m => m[0] === x.ym) ? [[x.ym, J.mesicCz(x.ym)]] : [])], '', 'aria-label="Za měsíc"') : ''}</td><td class="drob">${e([x.nazev, x.zprava].filter(Boolean).join(', ') || (x.otisk ? x.zdroj : 'zapsáno ručně'))}</td><td>${tl('smazPohyb', '✕', `data-id="${x.id}" title="Odebrat platbu" aria-label="Odebrat platbu"`, 'smaz')}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="popis">Žádná platba.</p>'}
<details class="blok"><summary>Převod z minulého období${n.prevod ? ' (' + kc(hal(n.prevod)) + ')' : ''}</summary><div class="mrizka jedno">${popisek('Dluh na nájemném (Kč), přeplatek se znaménkem minus', inCis(`najmy.${i}.prevod`, 'data-zaporne="1"'))}</div></details>
${n.upominky.length ? `<details class="blok"><summary>Odeslané upomínky (${n.upominky.length})</summary><ul class="zdroje">${n.upominky.map((x, k) => `<li>${datumCz(x.datum)}: ${K.poradiSlovy[x.stupen]}, ${kc(hal(x.castka))} ${tl('smazUpominku', '✕', `data-n="${n.id}" data-j="${k}" aria-label="Odebrat záznam"`, 'smaz')}</li>`).join('')}</ul></details>` : ''}</section>`;
  }

  /* ---------- upomínka a předpis plateb ---------- */
  const volbyUpominky = () => ({ stupen: st.stupen, dnes: keDni(), lhuta: st.stupen === 3 ? Math.max(DATA.PREDZALOBNI_DNU, st.lhuta) : st.lhuta, uroky: st.uroky });
  function upominka(d) {
    const n = d.najem, o = volbyUpominky(), seznam = A.dluhy(P(), V(), keDni()).filter(x => x.dluh > 0).map(x => x.najem);
    if (!d.dluh) return prazdno('Upomínka', `${e(n.jmeno)} nemá nic po splatnosti.`, tl('platbyZpet', '← Zpět na platby'));
    return `<div class="dok"><section class="karta"><h2>Upomínka</h2>${tl('platbyZpet', '← Zpět na platby')}<div style="height:10px"></div>${vyberNajemce(n, 'upominkaKdo', seznam)}
${popisek('Co posíláte', `<select data-zmena="upStupen">${Object.entries(K.STUPNE).map(([k, t]) => `<option value="${k}" ${+k === st.stupen ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}${popisek('Zaplatit do (dnů)', `<input class="cis" inputmode="numeric" data-zmena="upLhuta" value="${o.lhuta}">`)}${popisek('Ke dni', `<input type="date" data-zmena="platbyDen" value="${keDni()}">`)}
<label class="zask"><input type="checkbox" data-zmena="upUroky" ${st.uroky ? 'checked' : ''}>Připočítat úrok z prodlení (${kc(d.urok + d.urokPozdni)})</label>
<div class="radek-tl">${tl('tiskPohled', '🖨 Tisk / PDF', '', 'hlavni-tl')}${tl('upText', '📋 Text do e-mailu')}${tl('upZapis', '✓ Zapsat jako odeslanou')}</div>
${n.upominky.length ? `<p class="drob">Už odesláno: ${n.upominky.map(x => datumCz(x.datum) + ' (' + K.poradiSlovy[x.stupen] + ')').join(', ')}.</p>` : ''}
<p class="drob">Úrok: repo sazba ČNB k prvnímu dni pololetí, kdy prodlení začalo, plus 8 procentních bodů (§ 1970 občanského zákoníku, nařízení vlády 351/2013 Sb.). Kdo chce po soudu náhradu nákladů řízení, musí poslat výzvu nejméně 7 dnů před žalobou (§ 142a o. s. ř.). Ověřeno ${datumCz(DATA.OVERENO)}.</p></section>${papir(K.upominka(P(), d, o, U.qrSvg), 'papirU')}</div>`;
  }
  const mesicPredpisu = n => { const u = J.usekyBytu(P(), P().byty.find(b => b.id === n.bytId)).find(x => x.najem === n), m = u ? u.mesice.map(x => x.ym) : [], d = keDni().slice(0, 7); return m.filter(x => x <= d).pop() || m[0] || d; };
  function predpis(n) {
    const ym = st.predpisYm || mesicPredpisu(n), [a, b] = J.rozsah(P()), moz = J.mesiceV(a, b).map(m => m.ym); for (const z of [ym, ...n.zmeny.map(x => x.od)]) if (!moz.includes(z)) moz.push(z);
    return `<div class="dok"><section class="karta"><h2>Předpis plateb</h2>${tl('platbyZpet', '← Zpět na platby')}<div style="height:10px"></div>${vyberNajemce(n, 'upominkaKdo', U.najemci())}${popisek('Platný od měsíce', `<select data-zmena="predpisYm">${moz.sort().map(m => `<option value="${m}" ${m === ym ? 'selected' : ''}>${J.mesicCz(m)}</option>`).join('')}</select>`)}<div class="radek-tl">${tl('tiskPohled', '🖨 Tisk / PDF', '', 'hlavni-tl')}</div><p class="drob">QR kód se hodí k nastavení trvalého příkazu.</p></section>${papir(K.predpis(P(), n, ym, U.qrSvg), 'papirP')}</div>`;
  }
  TISK.platby = () => {
    const dl = A.dluhy(P(), V(), keDni()), d = dl.find(x => x.najem === kdo()) || dl.slice().sort((a, b) => b.dluh - a.dluh)[0]; if (!d) return [''];
    if (st.pohled === 'upominka' && d.dluh) return [K.upominka(P(), d, volbyUpominky(), U.qrSvg), false, 'Upominka_' + d.najem.jmeno];
    if (st.pohled === 'predpis') return [K.predpis(P(), d.najem, st.predpisYm || mesicPredpisu(d.najem), U.qrSvg), false, 'Predpis_plateb_' + d.najem.jmeno];
    return [''];
  };
  Object.assign(PR, {
    platbyKdo(el) { stav().kdo = el.dataset.n; st.pohled = ''; U.kresli(); const k = document.querySelector('[data-k=detail]'); if (k) k.scrollIntoView({ block: 'start', behavior: 'instant' }); if (k) window.scrollBy(0, -130); },
    platbyZpet() { st.pohled = ''; U.kresli(); },
    upominka(el) { stav().kdo = el.dataset.n; st.pohled = 'upominka'; const n = kdo(), po = n.upominky.length; st.stupen = Math.min(3, po + 1); U.kresli(); scrollTo(0, 0); },
    predpis(el) { stav().kdo = el.dataset.n; st.pohled = 'predpis'; st.predpisYm = ''; U.kresli(); scrollTo(0, 0); },
    tiskPohled() { const t = TISK[U.zalozka]; if (t) { const [h, s, n] = t(); if (h) U.tiskni(h, n, s); else D.chyba('Není co tisknout.'); } },
    async upText() { const d = A.dluhy(P(), V(), keDni()).find(x => x.najem === kdo()); zkopiruj(K.upominkaText(P(), d, volbyUpominky())); },
    upZapis() { const d = A.dluhy(P(), V(), keDni()).find(x => x.najem === kdo()), o = volbyUpominky(); U.zmen(() => { d.najem.upominky.push({ datum: o.dnes, stupen: o.stupen, castka: K.castkaUpominky(d, o) / 100 }); }); D.info('Zapsáno, najdete to u nájemníka v Platbách.'); },
    smazUpominku(el) { U.zmen(() => { P().najmy.find(n => n.id === el.dataset.n).upominky.splice(+el.dataset.j, 1); }); },
    zalohyZPlateb() { U.zmen(() => { P().evidence.zdroj = 'evidence'; }); D.info('Vyúčtování teď bere zálohy ze zapsaných plateb.'); },
    pridejPohyb(el) {
      const n = P().najmy.find(x => x.id === el.dataset.n), d = A.dluhy(P(), V(), keDni()).find(x => x.najem === n), q = d.ucet.polozky.find(x => x.dluh > 0);
      stav().kdo = n.id; const x = J.novyPohyb({ najemId: n.id, datum: keDni(), castka: q ? q.dluh / 100 : d.mesicni / 100 || null, vs: n.vs });
      U.zmen(() => { P().evidence.pohyby.push(x); }); D.info('Platba je zapsaná, zkontrolujte datum a částku.');
      const r = document.querySelector(`tr[data-k="${x.id}"] input.cis`); if (r) { r.scrollIntoView({ block: 'center' }); r.focus({ preventScroll: true }); r.select(); }
    },
    smazPohyb(el) { U.zmen(() => { P().evidence.pohyby = P().evidence.pohyby.filter(x => x.id !== el.dataset.id); }); },
    platbyCsv() { if (!P().evidence.pohyby.length) return D.chyba('Zatím tu nejsou žádné platby.'); U.stahni(new Blob([A.platbyCsv(P())], { type: 'text/csv;charset=utf-8' }), 'Platby_' + U.soubor(P().nazev) + '.csv'); }
  });
  Object.assign(ZMENY, {
    platbyDen(el) { if (J.jeDatum(el.value)) { stav().keDni = el.value; U.kresli(); } },
    upominkaKdo(el) { stav().kdo = el.value; if (st.pohled === 'upominka') st.stupen = Math.min(3, kdo().upominky.length + 1); st.predpisYm = ''; U.kresli(); },
    upStupen(el) { st.stupen = +el.value; U.kresli(); }, upUroky(el) { st.uroky = el.checked; U.kresli(); }, predpisYm(el) { st.predpisYm = el.value; U.kresli(); },
    upLhuta(el) { const x = J.cislo(el.value); if (x >= 1 && x <= 365) st.lhuta = Math.round(x); el.value = volbyUpominky().lhuta; if (st.stupen === 3 && x < DATA.PREDZALOBNI_DNU) D.info('Výzva před žalobou musí dát aspoň 7 dnů.'); U.kresli(); }
  });
  async function zkopiruj(t) {
    try { await navigator.clipboard.writeText(t); D.info('Text je zkopírovaný.'); }
    catch (x) { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); const ok = document.execCommand('copy'); a.remove(); ok ? D.info('Text je zkopírovaný.') : D.chyba('Kopírování prohlížeč nepovolil.'); }
  }

  /* ---------- výpis z banky ---------- */
  let imp = null;
  const podpisHlavicky = r => (r || []).map(B.holy).join('|').slice(0, 400);
  const klicMapy = () => (imp.hl < 0 ? 'bez-nazvu-' + (imp.radky[0] || []).length : podpisHlavicky(imp.radky[imp.hl]));
  function nactiVypis(bajty, nazev) {
    imp = { bajty, nazev, kod: '', odd: '', hl: null, mapa: null, volby: {}, vse: false };
    ctiVypis();
    $('bankaTelo').replaceChildren(); $('dlgBanka').showModal(); kresliVypis();
  }
  function ctiVypis() {
    const d = B.dekoduj(imp.bajty, imp.kod), c = B.rozeber(d.text, imp.odd), h = B.najdiHlavicku(c.radky);
    imp.kodovani = d.kodovani; imp.oddelovac = c.oddelovac; imp.radky = c.radky;
    if (imp.hl == null) imp.hl = h.radek >= 0 ? h.radek : B.bezHlavicky(c.radky) ? -1 : 0;
    const ulozena = U.sklad().mapy[klicMapy()];
    if (!imp.mapa) imp.mapa = ulozena ? Object.assign({}, ulozena) : B.mapaSloupcu(c.radky[imp.hl] || []);
    sparujVypis();
  }
  function sparujVypis() {
    imp.volby = {};
    imp.navrhy = B.uplna(imp.mapa) ? B.sparuj(B.pohyby(imp.radky, imp.hl, imp.mapa), domy(), P()) : [];
    imp.navrhy.forEach((q, i) => { imp.volby[i] = { komu: q.stav === 'vs' ? q.komu : '', ucel: 'najem' }; });
  }
  const lideVse = () => domy().flatMap(p => p.najmy.filter(n => n.druh !== 'vlastnik').map(n => ({ klic: p.id + '|' + n.id, p, text: (n.jmeno || 'bez jména') + (p === P() ? '' : ' – ' + p.nazev) }))).sort((a, b) => (a.p === P() ? 0 : 1) - (b.p === P() ? 0 : 1));
  function kresliVypis() {
    const T = $('bankaTelo'), Z = imp.radky[imp.hl] || (imp.radky[0] || []).map(() => ''), ok = B.uplna(imp.mapa), lide = lideVse();
    const sl = [['', '–'], ...Z.map((x, i) => [i, x || 'sloupec ' + (i + 1)])], sel = (pole, moz, h) => `<select data-zmena="${pole[0]}" data-pole="${pole[1] || ''}">${moz.map(([k, t]) => `<option value="${e(k)}" ${String(h == null ? '' : h) === String(k) ? 'selected' : ''}>${e(t)}</option>`).join('')}</select>`;
    const N = imp.navrhy, sk = s => N.map((q, i) => [q, i]).filter(([q]) => s.includes(q.stav)), auto = sk(['vs']), dotaz = sk(['dotaz']), nic = sk(['nic']), dup = sk(['duplicita']), odch = sk(['odchozi']), ch = sk(['chyba']);
    const zapsat = N.filter((q, i) => imp.volby[i].komu).length;
    const radek = ([q, i]) => { const nab = [...new Set([...q.kandidati, ...lide.map(l => l.klic)])]; return `<tr data-k="v${i}"><td style="white-space:nowrap">${datumCz(q.r.datum)}</td><td class="c">${kc(q.r.castka)}</td><td>${e(q.r.vs) || '–'}</td><td>${e(q.r.nazev)}${q.r.zprava ? `<br><span class="drob">${e(q.r.zprava)}</span>` : ''}</td><td><select data-zmena="bankaKomu" data-i="${i}" aria-label="Komu platba patří"><option value="">nezapisovat</option>${nab.map(k => { const l = lide.find(x => x.klic === k); return l ? `<option value="${e(k)}" ${imp.volby[i].komu === k ? 'selected' : ''}>${e(l.text)}</option>` : ''; }).join('')}</select>${imp.volby[i].komu && q.r.castka > 0 ? `<select data-zmena="bankaUcel" data-i="${i}" aria-label="Na co je platba" style="margin-top:4px">${Object.entries(J.UCELY).filter(([k]) => k !== 'vraceno').map(([k, t]) => `<option value="${k}" ${imp.volby[i].ucel === k ? 'selected' : ''}>${t}</option>`).join('')}</select>` : ''}<span class="drob">${e(q.duvod)}</span></td></tr>`; };
    const tab = (nadpis, r, otevrit) => (r.length ? `<details class="blok" data-k="${nadpis}" ${otevrit ? 'open' : ''}><summary>${nadpis} (${r.length})</summary><div class="posun"><table class="t sklad"><thead><tr><th>Datum</th><th class="c">Částka</th><th>VS</th><th>Od koho</th><th>Komu patří</th></tr></thead><tbody>${r.slice(0, imp.vse ? 5000 : 150).map(radek).join('')}</tbody></table></div>${r.length > 150 && !imp.vse ? tl('bankaVse', 'Ukázat všech ' + r.length) : ''}</details>` : '');
    U.srovnej(T, sklad(`<p class="popis">${e(imp.nazev)}: ${kolik(N.length, 'pohyb', 'pohyby', 'pohybů')}. Soubor se čte jen v prohlížeči. Uloží se pouze platby, které přiřadíte nájemníkovi.</p>
<details class="blok" data-k="sloupce" ${ok ? '' : 'open'}><summary>${ok ? 'Sloupce jsou rozpoznané' : 'Přiřaďte sloupce'}</summary>${ok ? '' : '<p class="popis">Názvy sloupců neznám. Vyberte aspoň datum a částku, pro párování i variabilní symbol. Příště si to pamatuji.</p>'}
<div class="mrizka">${popisek('Kódování', sel(['bankaKod'], Object.entries(B.KODOVANI), imp.kodovani))}${popisek('Oddělovač', sel(['bankaOdd'], Object.entries(B.ODDELOVACE), imp.oddelovac))}${popisek('Řádek s názvy sloupců', sel(['bankaHl'], [[-1, 'soubor názvy sloupců nemá']].concat(imp.radky.slice(0, 40).map((r, i) => [i, (i + 1) + ': ' + r.filter(Boolean).slice(0, 4).join(', ').slice(0, 60)])), imp.hl))}</div><h3>Který sloupec je co</h3><div class="mrizka">${Object.entries(B.POLE).map(([k, t]) => popisek(t, sel(['bankaPole', k], sl, imp.mapa[k]))).join('')}</div>
<div class="posun" style="margin-top:10px"><table class="t drob"><thead><tr>${Z.map((x, i) => `<th>${e(x) || 'sloupec ' + (i + 1)}</th>`).join('')}</tr></thead><tbody>${imp.radky.slice(imp.hl + 1, imp.hl + 4).map(r => `<tr>${Z.map((x, i) => `<td>${e(String(r[i] || '').slice(0, 40))}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>
${ok ? (N.length ? tab('Rozhodněte sami', dotaz, true) + tab('Přiřazeno podle variabilního symbolu', auto, !dotaz.length || auto.length < 30) + tab('Bez vodítka', nic, false) + tab('Odchozí platby', odch, false) + tab('Už zapsané, přeskočí se', dup, false) + (ch.length ? `<p class="drob ned">${kolik(ch.length, 'řádek nejde přečíst', 'řádky nejdou přečíst', 'řádků nejde přečíst')} a nezapíše se: ${ch.slice(0, 12).map(([q]) => `řádek ${q.r.cislo} (${e(q.duvod)})`).join(', ')}${ch.length > 12 ? ' a další' : ''}. Jsou-li to platby, zapište je ručně.</p>` : '') : '<p class="popis">V souboru nejsou žádné pohyby.</p>') : ''}
<div class="radek-tl" style="justify-content:flex-end">${tl('bankaZavri', 'Zrušit')}${tl('bankaZapis', zapsat ? 'Zapsat ' + kolik(zapsat, 'platbu', 'platby', 'plateb') : 'Není co zapsat', zapsat ? '' : 'disabled', 'hlavni-tl')}</div>`));
  }
  const zmenaMapy = () => { U.sklad().mapy[klicMapy()] = Object.assign({}, imp.mapa); const k = Object.keys(U.sklad().mapy); if (k.length > 20) delete U.sklad().mapy[k[0]]; U.uloz(); sparujVypis(); kresliVypis(); };
  Object.assign(ZMENY, {
    bankaKod(el) { imp.kod = el.value; imp.hl = null; imp.mapa = null; ctiVypis(); kresliVypis(); }, bankaOdd(el) { imp.odd = el.value; imp.hl = null; imp.mapa = null; ctiVypis(); kresliVypis(); },
    bankaHl(el) { imp.hl = +el.value; imp.mapa = null; ctiVypis(); kresliVypis(); },
    bankaPole(el) { if (el.value === '') delete imp.mapa[el.dataset.pole]; else { for (const k of Object.keys(imp.mapa)) if (imp.mapa[k] === +el.value) delete imp.mapa[k]; imp.mapa[el.dataset.pole] = +el.value; } zmenaMapy(); },
    bankaKomu(el) { const q = imp.volby[el.dataset.i]; q.komu = el.value; q.ucel = imp.navrhy[el.dataset.i].ucely[el.value] || 'najem'; kresliVypis(); }, bankaUcel(el) { imp.volby[el.dataset.i].ucel = el.value; kresliVypis(); }
  });
  Object.assign(PR, {
    async banka() {
      if (!P().ukazka) return $('souborBanka').click();
      if (await D.potvrd('Tohle je ukázka. Chcete si načtení zkusit na smyšleném výpisu?\n(Zrušit = vybrat vlastní soubor.)')) nactiVypis(new TextEncoder().encode(B.ukazkaVypis(J.ukazkaDum())), 'smyšlený výpis'); else $('souborBanka').click();
    },
    bankaVse() { imp.vse = true; kresliVypis(); }, bankaZavri() { $('dlgBanka').close(); imp = null; },
    bankaZapis() {
      const vyber = imp.navrhy.map((q, i) => ({ r: q.r, komu: imp.volby[i].komu, ucel: imp.volby[i].ucel })).filter(x => x.komu), p = P(); let r;
      U.zmen(() => { r = B.zapis(vyber, domy(), imp.nazev); for (const q of r.projekty) if (q !== p) q.upraveno = Date.now(); });
      U.uloz(true); $('dlgBanka').close(); imp = null; st.pohled = '';
      D.info('Zapsáno: ' + kolik(r.n, 'platba', 'platby', 'plateb') + (r.projekty.some(q => q !== p) ? ' (i do: ' + r.projekty.filter(q => q !== p).map(q => q.nazev).join(', ') + ')' : '') + '.');
      U.jdi('platby');
    }
  });
  $('souborBanka').addEventListener('change', async ev => {
    const f = ev.target.files[0]; ev.target.value = ''; if (!f) return;
    if (f.size > 2e7) return D.chyba('Soubor je příliš velký.');
    const b = new Uint8Array(await f.arrayBuffer());
    if (b[0] === 0x50 && b[1] === 0x4B || b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44) return D.chyba('Tohle není CSV. V bance vyberte export pohybů do CSV, ne PDF ani Excel.');
    try { nactiVypis(b, f.name); } catch (x) { D.chyba('Soubor se nepodařilo přečíst.'); }
  });

  /* ---------- Přehled domů ---------- */
  KRESLI.domy = () => {
    const R = A.prehledDomu(domy(), dnesIso()), sk = [...new Set(R.map(r => r.dumId))], dluh = soucet(R.map(r => r.dluh));
    return `<section class="karta"><h2>Všechny domy a byty <span class="vpr">${tl('novy', '➕ Přidat další')}</span></h2><p class="popis">${kolik(sk.length, 'dům', 'domy', 'domů')}, ${kolik(R.length, 'období', 'období', 'období')}. ${dluh ? `Po splatnosti je celkem <b class="ned">${kc(dluh)}</b>.` : ''} Výpis z banky načtete jen jednou, platby se rozdělí do všech domů podle variabilního symbolu a data.</p>
<div class="posun"><table class="t sklad"><thead><tr><th>Dům</th><th>Období</th><th class="c">Byty</th><th class="c">Náklady na služby</th><th class="c">Dluhy nájemníků</th><th>Vyúčtování</th><th></th></tr></thead><tbody>${R.map(r => `<tr data-k="${e(r.projekt.id)}"><td><b>${e(r.projekt.nazev)}</b><br><span class="drob">${e(r.projekt.dum.adresa)}</span></td><td>${L.obdobi(r.projekt)}</td><td class="c">${r.bytu}${r.volno ? `<br><span class="drob">${r.volno} volných</span>` : ''}</td><td class="c">${kc(r.naklad)}</td><td class="c">${r.platby ? (r.dluh ? `<b class="ned">${kc(r.dluh)}</b><br><span class="drob">${kolik(r.dluzniku, 'dlužník', 'dlužníci', 'dlužníků')}</span>` : '<span class="pre">žádné</span>') : '<span class="drob">platby nezapsané</span>'}</td><td>${r.chyb ? `<span class="ned">${kolik(r.chyb, 'chyba', 'chyby', 'chyb')} v zadání</span>` : !r.ceka ? '<span class="pre">doručeno</span>' : `<span class="${r.poLhute ? 'ned' : ''}">doručit do ${datumCz(r.lhuta)}</span>`}</td><td>${r.projekt === P() ? '<span class="drob">otevřený</span>' : tl('otevriProjekt', 'Otevřít', `data-id="${e(r.projekt.id)}"`)}</td></tr>`).join('')}</tbody></table></div></section>`;
  };

  /* ---------- Porovnání let ---------- */
  KRESLI.roky = () => {
    const q = A.porovnani(domy(), P()), R = q.roky, max = Math.max(1, ...R.map(r => r.denne));
    const zm = (a, b) => (a > 0 && b != null ? Math.abs(b / a - 1) < .0005 ? '<br><span class="drob">beze změny</span>' : `<br><span class="drob">${b >= a ? '+' : '−'}${cz(Math.abs((b - a) / a * 100), 1)} %</span>` : '');
    const rad = (nazev, f, tr) => `<tr ${tr || ''}><td>${nazev}</td>${R.map((r, i) => `<td class="c">${kc(f(r), true)}${i ? zm(f(R[i - 1]) / R[i - 1].dnu, f(r) / r.dnu) : ''}</td>`).join('')}</tr>`;
    return `<section class="karta"><h2>Porovnání let${R.length > 1 ? ` <span class="vpr">${tl('tiskPohled', '🖨 Tisk / PDF')}</span>` : ''}</h2><p class="popis">${R.length > 1 ? 'Změna v procentech je proti předchozímu období a přepočtená na stejně dlouhou dobu.' : 'Zatím je tu jediné období tohoto domu. Další založíte přes Projekt → Založit další období, starší můžete zadat nebo otevřít ze souboru. Spojují se podle adresy domu.'}</p>${R.length < 2 && P().id === 'ukazka-dum' ? tl('ukazkaMinule', '🎓 Přidat smyšlený rok 2025', '', 'hlavni-tl') : ''}
${R.length > 1 ? `<div class="pruhy roky">${R.map(r => `<span>${L.obdobi(r.projekt)}</span><i style="width:${(r.denne / max * 100).toFixed(1)}%"></i><b>${kc(Math.round(r.denne))} za den</b>`).join('')}</div>` : ''}
<div class="posun"><table class="t"><thead><tr><th>Kč</th>${R.map(r => `<th class="c">${r.projekt === P() ? '<b>' : ''}${L.obdobi(r.projekt)}${r.projekt === P() ? '</b>' : ''}</th>`).join('')}</tr></thead><tbody>${q.sluzby.map(s => rad(s.ikona + ' ' + e(s.nazev), r => (r.sluzby[s.klic] || { castka: 0 }).castka) + (R.some(r => r.sluzby[s.klic] && r.sluzby[s.klic].mnozstvi) ? `<tr class="drob"><td style="padding-left:26px">cena za ${e(s.jednotka || 'jednotku')} podle měřidel</td>${R.map(r => { const x = r.sluzby[s.klic]; return `<td class="c">${x && x.mnozstvi ? kc(Math.round(x.castka / x.mnozstvi), true) : '–'}</td>`; }).join('')}</tr>` : '')).join('')}${rad('<b>Služby celkem</b>', r => r.naklad)}${q.byty.map(b => rad(e(b.nazev), r => r.byty[b.klic] || 0)).join('')}${rad('<b>Předepsané nájemné</b>', r => r.najemne)}<tr><td>Obsazenost bytů</td>${R.map(r => `<td class="c">${cz(r.obsazeno, 1)} %</td>`).join('')}</tr></tbody></table></div></section>`;
  };
  TISK.roky = () => { const q = A.porovnani(domy(), P()); return [q.roky.length > 1 ? K.porovnani(P(), q) : '', q.roky.length > 4, 'Porovnani_let_' + P().nazev]; };
  PR.ukazkaMinule = () => { const n = A.ukazkaMinule(); U.sklad().projekty[n.id] = n; U.uloz(); U.kresli(); };

  /* ---------- Zvýšení nájemného ---------- */
  const vybraneho = () => kdo() || U.najemci().find(n => n.najemne > 0 && (!n.do || n.do > dnesIso())) || U.najemci()[0];
  KRESLI.zvyseni = () => {
    const n = vybraneho(); if (!n) return prazdno('Zvýšení nájemného', 'Přidejte nejdřív nájemníka.');
    const i = P().najmy.indexOf(n), c = `najmy.${i}.zvyseni.`, Z = n.zvyseni, z = A.zvyseni(P(), n, dnesIso()), navrh = z.zpusob === 'navrh', ym = J.mesiceV(J.den(dnesIso().slice(0, 7) + '-01'), J.den(J.pridejMesice(dnesIso().slice(0, 7) + '-01', 13))).map(m => [m.ym, J.mesicCz(m.ym)]);
    const roky = Object.keys(DATA.INFLACE).map(Number).reverse(), odPole = popisek('Od měsíce', inSel(c + 'od', [['', 'příští měsíc'], ...(Z.od && !ym.some(m => m[0] === Z.od) ? [[Z.od, J.mesicCz(Z.od)]] : []), ...ym]));
    return `<div class="dok"><section class="karta"><h2>Zvýšení nájemného</h2>${vyberNajemce(n, 'nastrojKdo', U.najemci())}
${popisek('Jak', inSel(c + 'zpusob', [['navrh', 'Návrh do obvyklé výše (§ 2249)'], ['dolozka', 'Ujednáno ve smlouvě, o inflaci (§ 2248)'], ['stavba', 'Kvůli stavebním úpravám (§ 2250)']]))}
<p class="drob">Současné nájemné: <b>${kc(z.ted)}</b></p>
${navrh ? `${popisek('Nájemné před 3 lety (nebo na začátku nájmu)', inCis(c + 'pred3', `placeholder="${cz(z.ted / 100)}"`))}${popisek('Naposledy zvýšeno', inDat(c + 'posledni'))}${popisek('Kdy návrh nájemce dostane', inDat(c + 'dojiti'))}
<h3>Srovnatelné nájemné</h3><p class="drob">Doložte aspoň 3 srovnatelné byty (stejné místo, velikost, vybavení), nebo posudek znalce.</p>${(Z.vzorky || []).map((x, k) => `<div class="mrizka" style="grid-template-columns:1.6fr 1fr auto;margin-bottom:6px" data-k="vz${k}">${popisek('Byt', inTxt(`${c}vzorky.${k}.popis`, 'maxlength="160"'))}${popisek('Měsíčně (Kč)', inCis(`${c}vzorky.${k}.castka`))}${tl('smazVzorek', '✕', `data-j="${k}" aria-label="Odebrat byt"`, 'smaz')}</div>`).join('')}${tl('pridejVzorek', '➕ Přidat byt')}${z.srovnani && z.srovnani.od ? `<p class="drob">Rozpětí ${kc(z.srovnani.od)} až ${kc(z.srovnani.do)}.</p>` : popisek('nebo výše z posudku znalce (Kč)', inCis(c + 'srovnatelne'))}` : z.zpusob === 'dolozka' ? `${popisek('Inflace za rok', inSel(c + 'rok', roky.map(r => [r, r + ': ' + cz(DATA.INFLACE[r]) + ' %']), 'cele'))}${popisek('Jiná inflace (%)', inCis(c + 'inflace', `placeholder="${cz(z.inflace)}"`))}${popisek('Ustanovení smlouvy', inTxt(c + 'dolozka', 'placeholder="např. čl. IV odst. 3"'))}${odPole}<p class="drob">Průměrná roční míra inflace podle ČSÚ, stav k ${datumCz(DATA.OVERENO)}. Číslo za rok 2026 vyjde v lednu 2027.</p>`
    : `${popisek('Náklady na úpravy připadající na byt (Kč)', inCis(c + 'stavba'))}${popisek('Kolik ročně', inSel(c + 'stavbaPct', [[DATA.STAVBA.dohoda, 'dohodou, nejvýš 10 % nákladů'], [DATA.STAVBA.bezDohody, 'bez dohody návrhem, 3,5 % nákladů']], 'cele'))}${popisek('Co se udělalo', `<textarea data-p="${c}stavbaPopis">${e(Z.stavbaPopis)}</textarea>`)}${odPole}`}
<h3>Výsledek</h3>${z.max != null ? `<p class="nejvys">Nejvýš lze jít na <b>${kc(z.max)}</b>${navrh ? ` (strop 20 % za 3 roky: ${kc(z.strop)})` : ''}.</p>` : ''}${popisek('Nové nájemné (Kč)', inCis(c + 'nove', `placeholder="${cz((z.navrzeno || z.ted) / 100)}"`))}
<ul class="kontroly">${z.prekazky.map(t => `<li class="chyba"><span class="uz">✕</span><span>${e(t)}</span></li>`).join('')}${z.upozorneni.map(t => `<li class="varovani"><span class="uz">!</span><span>${e(t)}</span></li>`).join('')}${!z.prekazky.length ? `<li class="ok"><span class="uz">✓</span><span>Poprvé za ${J.mesicCz(z.od.slice(0, 7))}${navrh ? `. Nájemce má čas odpovědět do ${datumCz(z.odpovedDo)}, k soudu můžete do ${datumCz(z.soudDo)}` : ''}.</span></li>` : ''}</ul>
<div class="radek-tl">${tl('tiskPohled', '🖨 Tisk / PDF', z.prekazky.length ? 'disabled title="Nejdřív vyřešte body označené křížkem"' : '', 'hlavni-tl')}${tl('zvyseniZapis', '✓ Zapsat do předpisu', z.prekazky.length ? 'disabled' : '')}</div>
<p class="drob">${navrh ? 'Do předpisu zapište nové nájemné, až nájemce písemně souhlasí nebo ho určí soud. Tenhle postup platí, jen když si strany zvyšování neujednaly ani nevyloučily. ' : ''}Občanský zákoník § 2248 až 2250 a nařízení vlády č. 453/2013 Sb., znění ověřené ${datumCz(DATA.OVERENO)}. Není to právní rada.</p></section>${papir(z.prekazky.length && z.max == null ? '<article class="list"><p>Listina se ukáže po vyplnění údajů vlevo.</p></article>' : K.zvyseni(P(), n, z.od ? z : Object.assign({ od: dnesIso() }, z)), 'papirZ')}</div>`;
  };
  TISK.zvyseni = () => { const n = vybraneho(), z = n && A.zvyseni(P(), n, dnesIso()); return [n && !z.prekazky.length ? K.zvyseni(P(), n, z) : '', false, 'Zvyseni_najemneho_' + (n ? n.jmeno : '')]; };
  ZMENY.nastrojKdo = el => { stav().kdo = el.value; U.kresli(); };
  Object.assign(PR, {
    pridejVzorek() { const n = vybraneho(); stav().kdo = n.id; U.zmen(() => { n.zvyseni.vzorky.push({ popis: '', castka: null }); }); },
    smazVzorek(el) { const n = vybraneho(); U.zmen(() => { n.zvyseni.vzorky.splice(+el.dataset.j, 1); }); },
    async zvyseniZapis() {
      const n = vybraneho(), z = A.zvyseni(P(), n, dnesIso()), ym = z.od.slice(0, 7);
      if (z.zpusob === 'navrh' && !await D.potvrd(`Souhlasil nájemce písemně, nebo nájemné určil soud?\nOd ${datumCz(z.od)} se bude počítat ${kc(z.nove)}.`)) return;
      stav().kdo = n.id;
      U.zmen(() => { n.zmeny = n.zmeny.filter(x => !(x.od === ym && x.zalohy == null)); const s = n.zmeny.find(x => x.od === ym); if (s) s.najemne = z.nove / 100; else n.zmeny.push({ od: ym, najemne: z.nove / 100, zalohy: null }); n.zmeny.sort((a, b) => (a.od < b.od ? -1 : 1)); n.zvyseni.posledni = ym + '-01'; n.zvyseni.nove = null; if (n.zvyseni.pred3 == null) n.zvyseni.pred3 = z.ted / 100; });
      D.info('Zapsáno od ' + datumCz(z.od) + '. Najdete to u nájemníka ve změnách nájemného.');
    }
  });

  /* ---------- Předávací protokol ---------- */
  KRESLI.predani = () => {
    const n = vybraneho(); if (!n) return prazdno('Předávací protokol', 'Přidejte nejdřív nájemníka.');
    const i = P().najmy.indexOf(n), dr = stav().druh, q = n.predani[dr], c = `najmy.${i}.predani.${dr}.`;
    const hl = `${vyberNajemce(n, 'nastrojKdo', U.najemci())}${popisek('Co sepisujete', `<select data-zmena="predaniDruh"><option value="prevzeti" ${dr === 'prevzeti' ? 'selected' : ''}>Předání bytu nájemci (začátek)</option><option value="vraceni" ${dr === 'vraceni' ? 'selected' : ''}>Vrácení bytu (konec nájmu)</option></select>`)}`;
    if (!q) return `<section class="karta uzka"><h2>Předávací protokol</h2>${hl}<p class="popis" style="margin-top:12px">${dr === 'vraceni' && n.predani.prevzeti ? 'Měřidla a vybavení se převezmou z protokolu o převzetí, rozdíl stavů se spočítá.' : 'Předvyplní se měřidla podle služeb, místnosti a klíče. Vše jde upravit nebo vytisknout a dopsat rukou.'}</p>${tl('predaniNove', '➕ Založit protokol', '', 'hlavni-tl')}</section>`;
    return `<div class="dok sirsi"><section class="karta"><h2>Předávací protokol</h2>${hl}${popisek('Datum', inDat(c + 'datum'))}
<h3>Měřidla</h3>${q.meridla.map((m, k) => `<div class="ramecek" data-k="me${k}"><div class="mrizka dva">${popisek('Měřidlo', inTxt(`${c}meridla.${k}.nazev`, 'maxlength="80"'))}${popisek('Číslo', inTxt(`${c}meridla.${k}.cislo`, 'maxlength="40"'))}${popisek('Stav' + (m.jednotka ? ' (' + e(m.jednotka) + ')' : ''), inCis(`${c}meridla.${k}.stav`))}<div>${tl('smazPredani', '✕ Odebrat', `data-co="meridla" data-j="${k}"`, 'smaz')}</div></div></div>`).join('')}<div class="radek-tl">${tl('pridejPredani', '➕ Měřidlo', 'data-co="meridla"')}${q.meridla.some(m => m.sId && m.stav != null) ? tl('predaniStavy', '📟 Zapsat stavy do Služeb') : ''}</div>
<h3>Byt a vybavení</h3>${q.veci.map((m, k) => `<div class="ramecek" data-k="ve${k}"><div class="mrizka dva">${popisek('Co', inTxt(`${c}veci.${k}.co`, 'maxlength="120"'))}${popisek('Stav', inSel(`${c}veci.${k}.stav`, Object.entries(K.STAVY)))}</div><div class="mrizka" style="grid-template-columns:1fr auto;margin-top:6px">${popisek('Popis nebo závada', inTxt(`${c}veci.${k}.popis`, 'maxlength="300"'))}${tl('smazPredani', '✕', `data-co="veci" data-j="${k}" aria-label="Odebrat položku"`, 'smaz')}</div></div>`).join('')}${tl('pridejPredani', '➕ Položka', 'data-co="veci"')}
<h3>Ostatní</h3>${popisek('Klíče', inTxt(c + 'klice', 'maxlength="300"'))}${popisek('Přítomni', inTxt(c + 'osoby', 'maxlength="200"'))}${popisek('Další ujednání', `<textarea data-p="${c}poznamka">${e(q.poznamka)}</textarea>`)}
<div class="radek-tl">${tl('tiskPohled', '🖨 Tisk / PDF', '', 'hlavni-tl')}${tl('predaniSmaz', 'Smazat protokol', '', 'smaz')}</div><p class="drob">Protokol není ze zákona povinný, ale při sporu o stav bytu, klíče a spotřebu je nejlepší důkaz. Fotky si uložte zvlášť.</p></section>${papir(K.protokol(P(), n, dr), 'papirR')}</div>`;
  };
  TISK.predani = () => { const n = vybraneho(), dr = stav().druh; return [n && n.predani[dr] ? K.protokol(P(), n, dr) : '', false, 'Predavaci_protokol_' + (n ? n.jmeno : '')]; };
  ZMENY.predaniDruh = el => { stav().druh = el.value; U.kresli(); };
  Object.assign(PR, {
    predaniNove() { const n = vybraneho(); stav().kdo = n.id; U.zmen(() => { n.predani[st.druh] = A.novePredani(P(), n, st.druh, dnesIso()); }); },
    async predaniSmaz() { if (!await D.potvrd('Smazat tento protokol?')) return; const n = vybraneho(); U.zmen(() => { delete n.predani[st.druh]; }); },
    pridejPredani(el) { const n = vybraneho(), co = el.dataset.co; U.zmen(() => { n.predani[st.druh][co].push(co === 'meridla' ? { nazev: '', cislo: '', stav: null, jednotka: '', sId: '' } : { co: '', stav: 'ok', popis: '' }); }); },
    smazPredani(el) { const n = vybraneho(); U.zmen(() => { n.predani[st.druh][el.dataset.co].splice(+el.dataset.j, 1); }); },
    predaniStavy() { const n = vybraneho(); let k = 0; U.zmen(() => { k = A.zapisStavy(P(), n, st.druh); return k > 0; }); k ? D.info('Do služeb zapsáno: ' + kolik(k, 'stav', 'stavy', 'stavů') + '.') : D.chyba('Nezapsáno. Datum protokolu musí odpovídat začátku nebo konci nájmu v tomto zúčtovacím období.'); }
  });

  /* ---------- Podklad pro daň ---------- */
  const rokDane = () => stav().rok || +P().obdobi.od.slice(0, 4);
  const volbyDane = () => { const S = U.sklad().dan, r = rokDane(), k = (P().ukazka ? 'u' : '') + r; return S[k] || (S[k] = { dalsi: null, vynechat: [] }); };
  KRESLI.dan = () => {
    const p = P(), rok = rokDane(), vo = volbyDane(), d = A.dan(domy(), rok, vo), roky = [...new Set([...domy().flatMap(x => [+x.obdobi.od.slice(0, 4), +x.obdobi.do.slice(0, 4)]), rok])].sort(), lepsi = d.pausal >= d.skut;
    return `<section class="karta"><h2>Příjmy z nájmu za rok ${rok} <span class="vpr">${tl('tiskPohled', '🖨 Tisk / PDF')}${tl('danCsv', '📤 CSV')}</span></h2><p class="popis">Podklad pro přílohu č. 2 daňového přiznání, § 9 zákona o daních z příjmů. Počítá se nájemné, které v kalendářním roce opravdu přišlo. Zálohy na služby, které vyúčtujete, ani jistota příjmem nejsou.</p>
<div class="mrizka">${popisek('Kalendářní rok', `<select data-zmena="danRok">${roky.map(r => `<option ${r === rok ? 'selected' : ''}>${r}</option>`).join('')}</select>`)}${popisek('Další příjmy z nájmu (Kč)', `<input class="cis" inputmode="decimal" data-zmena="danDalsi" value="${e(U.cisTxt(vo.dalsi))}" title="Například garáž, nebo služby, které poskytujete sami">`)}</div>
<div class="dlazdice" style="margin:14px 0 0"><div class="dl"><div class="nad">Příjmy (řádek 201)</div><div class="velke">${cz(A.naKoruny(d.prijmy))} Kč</div></div><div class="dl ${lepsi ? 'lepsi' : ''}"><div class="nad">Základ s výdaji 30 %</div><div class="velke">${cz(A.naKoruny(d.prijmy) - A.naKoruny(d.pausal))} Kč</div><div class="drob">výdaje ${cz(A.naKoruny(d.pausal))} Kč</div></div><div class="dl ${lepsi ? '' : 'lepsi'}"><div class="nad">Základ se skutečnými výdaji</div><div class="velke">${cz(A.naKoruny(d.prijmy) - A.naKoruny(d.skut))} Kč</div><div class="drob">výdaje ${cz(A.naKoruny(d.skut))} Kč</div></div></div>
${d.upozorneni.length ? `<ul class="kontroly" style="margin-top:8px">${d.upozorneni.map(t => `<li class="varovani"><span class="uz">!</span><span>${e(t)}</span></li>`).join('')}</ul>` : ''}</section>
<section class="karta"><h2>Domy a nájemníci</h2><div class="posun"><table class="t sklad"><thead><tr><th>Počítat</th><th>Dům</th><th class="c">Přijaté nájemné</th><th class="c">Zálohy (nezahrnují se)</th><th class="c">Výdaje</th></tr></thead><tbody>${d.domy.map(x => `<tr data-k="${e(x.projekt.id)}"><td><input type="checkbox" data-zmena="danDum" data-id="${e(x.projekt.id)}" ${x.zahrnut ? 'checked' : ''} aria-label="Počítat ${e(x.projekt.nazev)}"></td><td>${e(x.projekt.nazev)}${x.odhad ? '<br><span class="drob">odhad podle předpisu, platby nejsou zapsané</span>' : ''}</td><td class="c">${kc(x.najemne)}</td><td class="c">${x.odhad ? '–' : kc(x.sluzby)}</td><td class="c">${kc(x.vydaje)}</td></tr>`).join('')}</tbody></table></div>
${d.radky.length ? `<details class="blok"><summary>Po nájemnících</summary><div class="posun"><table class="t"><tbody>${d.radky.map(r => `<tr><td>${e(r.najem.jmeno)}<br><span class="drob">${e(r.projekt.nazev)}</span></td><td class="c">${kc(r.najemne)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}${d.dluhy.length ? `<details class="blok"><summary>Nezaplacené nájemné k 31. 12. ${rok} (${kc(soucet(d.dluhy.map(x => x.castka)))})</summary><p class="popis">Evidenci pohledávek vede i ten, kdo uplatní výdaje 30 % (§ 9 odst. 5).</p><ul class="zdroje">${d.dluhy.map(x => `<li>${e(x.najem.jmeno)} (${e(x.projekt.nazev)}): ${kc(x.castka)}</li>`).join('')}</ul></details>` : ''}</section>
<section class="karta"><h2>Skutečné výdaje: ${e(p.nazev)} <span class="vpr">${tl('pridejVydaj', '➕ Přidat výdaj')}</span></h2><p class="popis">Třeba opravy, pojištění, daň z nemovitých věcí, odpisy nebo platby do fondu oprav v den zaplacení. Náklady na služby, které vyúčtováváte nájemníkům, sem nepatří. Co je daňový výdaj, posuďte s poradcem.</p>${p.vydaje.map((x, k) => `<div class="mrizka" style="margin-bottom:6px" data-k="vy${k}">${popisek('Zaplaceno', inDat(`vydaje.${k}.datum`))}${popisek('Za co', inTxt(`vydaje.${k}.popis`, 'maxlength="160"'), 'sir2')}${popisek('Částka (Kč)', inCis(`vydaje.${k}.castka`))}<div>${tl('smazVydaj', '✕ Odebrat', `data-j="${k}"`, 'smaz')}</div></div>`).join('')}</section>
<section class="karta"><h2>Pravidla</h2><ul class="zdroje"><li>Výdaje lze uplatnit ve výši 30 % příjmů, nejvýš ${cz(DATA.DAN.strop)} Kč. Zahrnují všechno včetně odpisů a zpětně je měnit nejde (§ 9 odst. 4 a 5 <a href="https://www.zakonyprolidi.cz/cs/1992-586" target="_blank" rel="noopener">zákona č. 586/1992 Sb.</a>).</li><li>Zálohy na služby, které pronajímatel po roce vyúčtuje, nejsou příjmem a platby za ně nejsou výdajem. Co poskytujete sami, příjmem je (<a href="https://financnisprava.gov.cz/assets/cs/prilohy/d-sprava-dani-a-poplatku/Pokyn_GFR-D-59.pdf" target="_blank" rel="noopener">pokyn GFŘ-D-59</a>, k § 9 body 3 a 4).</li><li>Příjmy ze společného jmění manželů daní jen jeden z nich (§ 9 odst. 2).</li>${(h => h ? `<li id="danHranice">Přiznání za rok ${rok} podává, kdo má zdanitelné příjmy celkem přes ${cz(h.celkem)} Kč nebo vykazuje daňovou ztrátu. Zaměstnanec s podepsaným prohlášením ho podává, když má nájem a další příjmy podle § 7 až 10 přes ${cz(h.vedlejsi)} Kč (§ 38g odst. 1 a 2).${h.od === 2027 ? ' Do roku 2026 byly hranice poloviční.' : ' Za rok 2027 se obě hranice zdvojnásobí (zákon č. 180/2026 Sb.).'}</li>` : '')(DATA.PRIZNANI.find(x => +rok >= x.od))}<li><a href="https://financnisprava.gov.cz/cs/dane/dane/dan-z-prijmu/fyzicke-osoby/pronajimatel" target="_blank" rel="noopener">Finanční správa: Pronajímatel</a>, tiskopis ${DATA.DAN.tiskopis}. Přečteno ${datumCz(DATA.OVERENO)}.</li></ul><p class="drob">Neplatí pro byty v obchodním majetku ani pro firmy. Přehled nenahrazuje daňového poradce.</p></section>`;
  };
  for (const z of ['platby', 'domy', 'dan']) { const f = KRESLI[z]; KRESLI[z] = () => sklad(f()); }
  TISK.dan = () => [K.dan(P(), A.dan(domy(), rokDane(), volbyDane())), false, 'Prijmy_z_najmu_' + rokDane()];
  Object.assign(ZMENY, {
    danRok(el) { stav().rok = +el.value; U.kresli(); },
    danDalsi(el) { const h = J.cislo(el.value); if (el.value.trim() && (h == null || h < 0)) { D.chyba('Tady patří nezáporné číslo, například 1250,50.'); el.value = U.cisTxt(volbyDane().dalsi); return; } volbyDane().dalsi = h; U.uloz(); U.kresli(); },
    danDum(el) { const vo = volbyDane(); vo.vynechat = vo.vynechat.filter(x => x !== el.dataset.id); if (!el.checked) vo.vynechat.push(el.dataset.id); U.uloz(); U.kresli(); }
  });
  Object.assign(PR, {
    danCsv() { U.stahni(new Blob([A.danCsv(A.dan(domy(), rokDane(), volbyDane()))], { type: 'text/csv;charset=utf-8' }), 'Prijmy_z_najmu_' + rokDane() + '.csv'); },
    pridejVydaj() { const r = String(rokDane()), d = dnesIso(); U.zmen(() => { P().vydaje.push({ datum: d.startsWith(r) ? d : r + '-12-31', popis: '', castka: null }); }); const x = document.querySelector(`[data-p="vydaje.${P().vydaje.length - 1}.popis"]`); if (x) x.focus(); },
    smazVydaj(el) { U.zmen(() => { P().vydaje.splice(+el.dataset.j, 1); }); }
  });
})();
