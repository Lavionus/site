/* Kamenný pán – okna: úvodní nabídka, nová hra, kampaň, ukládání, nastavení, nápověda, zkouška obléháním, rozbor útoku, konec hry. */
(function (G) {
  'use strict';
  const H = G.HRAD = G.HRAD || {};
  const DATA = H.DATA, C = H.Cesty, B = H.Stavby, U = H.UI, Ul = H.Ulozeni, Zv = H.Zvuk, $ = U.$, esc = U.esc, cislo = U.cislo, A = U.akce;
  const O = U.okna = {}, tl = (a, t, tr, ne) => `<button type="button" data-akce="${a}"${tr ? ` class="${tr}"` : ''}${ne ? ' disabled' : ''}>${t}</button>`; const mn = (n, a, b, c) => `${cislo(n)} ${n === 1 ? a : n > 1 && n < 5 ? b : c}`;
  let poZavreni = null;

  function okno(nadpis, h, o) {
    o = o || {}; const d = $('okno'); if (!d.open) { U.stoji++; bezi = true; d.showModal(); } d.className = 'okno ' + (o.trida || ''); poZavreni = o.poZavreni || null; d.dataset.pevne = o.pevne ? '1' : '';
    d.innerHTML = `<div class="ok-h"><h2>${nadpis}</h2>${o.pevne ? '' : '<button type="button" class="x" data-akce="zavriOkno" title="Zavřít">✕</button>'}</div><div class="ok-t">${h}</div>${o.pata ? `<div class="ok-p">${o.pata}</div>` : ''}`; d.querySelector('.ok-t').scrollTop = 0; const f = d.querySelector('.hlavni') || d.querySelector('button'); if (f) f.focus({ preventScroll: true });
  }
  let bezi = false; const zavreno = () => { if (!bezi) return; bezi = false; U.stoji = Math.max(0, U.stoji - 1); const f = poZavreni; poZavreni = null; if (f) f(); };   // hned, ne až z události close: ta přijde, když už je otevřené další okno
  O.zavri = () => { const d = $('okno'); if (d.open) { d.close(); zavreno(); } };
  A.zavriOkno = () => O.zavri();
  O.priprav = () => { const d = $('okno'); d.addEventListener('close', () => { if (!d.open) zavreno(); }); d.addEventListener('cancel', e => { if (d.dataset.pevne) e.preventDefault(); }); d.addEventListener('click', e => { if (e.target === d && !d.dataset.pevne) O.zavri(); }); };
  A.okno = (k, a) => { if (O[k]) O[k](typeof a === 'string' ? a : undefined); };

  /* ================= úvodní nabídka ================= */
  const kdyText = z => { const d = Math.floor(z.den); return `<span>${DATA.OBDOBI_NAZVY[z.obdobi]}</span>, <span>rok ${z.rok}</span>, <span>den ${d + 1}</span> · <span>${mn(z.lidi, 'obyvatel', 'obyvatelé', 'obyvatel')}</span>`; };
  O.uvod = async () => {
    const q = $('uvod'); O.zavri(); if (!U.demo) { let W; try { W = H.Kampan.spust('kral'); } catch (e) { W = H.Hra.nova({}); } W.S.hrozba = null; W.S.kampan = null; W.S.skript = true; W.S.tik = Math.round(66.25 * DATA.DEN / DATA.DT); H.Hra.cas(W.S); W.S.obdobi = 1; W.S.pocasi = { druh: 'slunce' }; W.S.bezUdalosti = true; U.zkouska = null; U.spustHru(W, { demo: true, kamera: { vzd: 34, el: 0.5 } }); }
    q.hidden = false; const kresli = s => { const a = s.auto, h = Ul.cti().kampan || {}, hot = H.Kampan.UKOLY.filter(u => h[u.id]).length; q.innerHTML = `<div class="uvod-k"><h1>Kamenný pán</h1><p>Postavte hrad, uživte lidi a ubraňte hradby.</p><div class="uvod-t">${a && !a.konec ? `<button type="button" class="hlavni" data-akce="pokracuj"><b>Pokračovat</b><small><span data-i18n="ne">${esc(a.nazev)}</span>: ${kdyText(a)}</small></button>` : ''}<button type="button" class="${a && !a.konec ? '' : 'hlavni'}" data-akce="okno:kampan"><b>Kampaň</b><small>${hot ? `splněno ${hot} z ${H.Kampan.UKOLY.length} úkolů` : 'pět úkolů, které vás hru naučí'}</small></button><button type="button" data-akce="okno:nova"><b>Volná hra</b><small>vlastní mapa a obtížnost, i bez útoků</small></button><button type="button" data-akce="okno:pozice:nacti"><b>Načíst hru</b><small>uložené pozice nebo soubor</small></button><div class="uvod-m">${tl('okno:nastaveni', '⚙️ Nastavení')}${tl('okno:napoveda', '❔ Nápověda')}</div></div></div>`; }; kresli({}); const s = await Ul.seznam(); if (!q.hidden) kresli(s);
  };
  A.hlavniNabidka = async () => { if (!U.demo && U.W && !U.zkouska && !U.W.S.konec) await U.autosave(); O.uvod(); };
  function zacni(W, o) { O.zavri(); $('uvod').hidden = true; U.zkouska = null; U.spustHru(W, o); }
  A.pokracuj = async () => { try { const W = await Ul.nacti('auto'); if (!W) throw new Error('Uložená hra tu není.'); zacni(W, { rychlost: 0 }); Dialog.info('Hra stojí. Spustíte ji mezerníkem nebo tlačítkem ▶.'); } catch (e) { Dialog.chyba(e.message); } };

  /* ================= volná hra ================= */
  const nov = { mapa: 'kopec', obtiznost: 'lehka', cetnost: 'bezne', slovo: '', nazev: 'Kamenec' }; const slova = ['javor', 'havran', 'kalina', 'srna', 'dubina', 'potok', 'jestřáb', 'kapradí', 'skála', 'jeřáb', 'vřes', 'rákos', 'rys', 'sokol', 'borovice', 'mlha'];
  O.nova = () => {
    if (!nov.slovo) nov.slovo = slova[Math.random() * slova.length | 0] + (1 + Math.random() * 98 | 0); const vol = (k, sez) => `<div class="cipy sir">${Object.keys(sez).map(i => `<button type="button" data-akce="nov:${k}:${i}" aria-pressed="${nov[k] === i}">${sez[i].nazev}</button>`).join('')}</div>`;
    okno('Volná hra', `<div class="nova"><canvas id="novaMapa" width="224" height="224" aria-label="Náhled mapy"></canvas><div class="nova-v"><label>Jméno hradu <input id="novaNazev" maxlength="24" value="${esc(nov.nazev)}"></label><label>Slovo pro mapu <span class="r"><input id="novaSlovo" maxlength="24" value="${esc(nov.slovo)}">${tl('novaKostka', '🎲')}</span></label><p class="ticho">Stejné slovo dá vždycky stejnou krajinu.</p></div></div>
      <h3>Krajina</h3>${vol('mapa', H.Teren.TYPY)}<p class="ticho">${H.Teren.TYPY[nov.mapa].popis}</p><h3>Obtížnost</h3>${vol('obtiznost', DATA.OBTIZNOST)}<p class="ticho">${DATA.OBTIZNOST[nov.obtiznost].popis}</p>${DATA.OBTIZNOST[nov.obtiznost].sila ? `<h3>Útoky přicházejí</h3>${vol('cetnost', DATA.CETNOST)}` : ''}`, { pata: tl('okno:zpetUvod', 'Zpět') + tl('novaStart', 'Založit hrad', 'hlavni') });
    $('novaNazev').oninput = e => { nov.nazev = e.target.value; }; let c = 0; $('novaSlovo').oninput = e => { nov.slovo = e.target.value; clearTimeout(c); c = setTimeout(nahled, 350); }; nahled();
  };
  function nahled() { const c = $('novaMapa'); if (!c) return; const T = H.Teren.vytvor(H.N.zeSlova(nov.slovo || 'hrad'), nov.mapa), x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.drawImage(U.podkladMapy(T), 0, 0, c.width, c.height); x.fillStyle = '#c23a2c'; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.arc(c.width / 2, c.height / 2, 6, 0, 7); x.fill(); x.stroke(); }
  O.zpetUvod = () => { O.zavri(); if (!U.demo) return; O.uvod(); };
  A.nov = (k, v) => { nov[k] = v; O.nova(); }; A.novaKostka = () => { nov.slovo = ''; O.nova(); };
  A.novaStart = () => { const W = H.Hra.nova({ mapa: nov.mapa, seminko: nov.slovo || 'hrad', obtiznost: nov.obtiznost, cetnost: nov.cetnost, nazev: nov.nazev.trim() || 'Kamenec' }); W.S.radce = { krok: 0 }; zacni(W, { rychlost: 1 }); U.hrad.skupina = 'suroviny'; if (!U.mobil()) U.otevri('stavet'); };

  /* ================= kampaň ================= */
  O.kampan = () => { const h = Ul.cti().kampan || {}, dal = H.Kampan.UKOLY.find(u => !h[u.id]); okno('Kampaň', `<p class="ticho">Úkoly na sebe navazují obtížností, ale začít můžete kterýmkoli.</p><div class="ukoly">${H.Kampan.UKOLY.map((u, i) => `<button type="button" data-akce="ukolStart:${u.id}" class="${dal && dal.id === u.id ? 'hlavni' : ''}"><span class="uk-c">${h[u.id] ? '✓' : i + 1}</span><span><b>${esc(u.nazev)}</b> <small>${esc(u.uci)}</small><small class="uk-p">${esc(u.uvod)}</small></span></button>`).join('')}</div>`, { trida: 'siroke' }); };
  A.ukolStart = id => { const W = H.Kampan.spust(id); zacni(W, { rychlost: 0 }); const u = H.Kampan.ukol(id); if (id === 'kuly') { U.hrad.skupina = 'suroviny'; } okno(esc(u.nazev), `<p>${esc(u.uvod)}</p><h3>Cíle</h3><ul class="cile">${u.cile.map(c => `<li>☐ ${esc(c.t)}${c.bonus ? ' <small>(navíc)</small>' : ''}</li>`).join('')}</ul><p class="ticho">Čas zatím stojí. Stavět a plánovat jde i v pauze.</p>`, { pata: tl('ukolJdeme', 'Začít', 'hlavni'), poZavreni: () => { U.nastavRychlost(1); if (!U.mobil()) U.otevri(id === 'kuly' ? 'stavet' : id === 'zima' ? 'udrzba' : id === 'kamen' ? 'stavet' : 'obrana'); } }); };
  A.ukolJdeme = () => O.zavri();
  O.konecUkolu = () => {
    const W = U.W, k = W.S.kampan, u = H.Kampan.ukol(k.id), v = k.vysledek === 'vyhra', i = H.Kampan.UKOLY.indexOf(u), dal = H.Kampan.UKOLY[i + 1]; if (v) { const h = Ul.cti().kampan || {}; h[u.id] = Math.max(h[u.id] || 0, 1 + u.cile.filter((c, j) => c.bonus && k.splneno[j]).length); Ul.zapis({ kampan: h }); }
    okno(v ? `🏆 <span>${esc(u.nazev)}</span>: <span>splněno</span>` : `<span>${esc(u.nazev)}</span>: <span>nesplněno</span>`, `${v ? '' : `<p class="pozor">${esc(k.proc)}</p>`}<ul class="cile">${u.cile.map((c, j) => `<li class="${k.splneno[j] ? 'ok' : ''}">${k.splneno[j] ? '☑' : '☐'} ${esc(c.t)}${c.bonus ? ' <small>(navíc)</small>' : ''}</li>`).join('')}</ul>${v && !dal ? '<p>To byl poslední úkol. Teď zkuste volnou hru na těžké obtížnosti.</p>' : ''}<p class="ticho">V tomhle hradu můžete pokračovat jako ve volné hře.</p>`, { pata: tl('hlavniNabidka', 'Hlavní nabídka') + tl('ukolVolne', 'Pokračovat volně') + (v ? (dal ? tl('ukolStart:' + dal.id, '<span>Další úkol:</span> <span>' + esc(dal.nazev) + '</span>', 'hlavni') : '') : tl('ukolStart:' + u.id, 'Zkusit znovu', 'hlavni')), pevne: true });
  };
  A.ukolVolne = () => { H.Kampan.volne(U.W); O.zavri(); U.kresliPanely(true); };

  /* ================= pozice ================= */
  let rezimPoz = 'nacti';
  O.pozice = async co => {
    rezimPoz = co === 'uloz' && !U.demo ? 'uloz' : 'nacti'; if (rezimPoz === 'uloz' && U.zkouska) return Dialog.chyba('Během zkoušky se neukládá. Nejdřív ji ukončete.'); const s = await Ul.seznam(), ul = rezimPoz === 'uloz', J = { auto: 'Automaticky uložená', predutokem: 'Před posledním útokem' };
    const rad = (['auto', 'predutokem'].filter(k => !ul && s[k]).concat(['p1', 'p2', 'p3', 'p4', 'p5'])).map(k => { const z = s[k]; return `<div class="pozice"><button type="button" data-akce="pozice:${k}"${!ul && !z ? ' disabled' : ''}><b><span>${J[k] || 'Pozice ' + k[1]}</span>${z ? `: <span data-i18n="ne">${esc(z.nazev)}</span>` : ''}</b><small>${z ? `${kdyText(z)} · <span>uloženo ${new Date(z.kdy).toLocaleString('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>` : 'prázdná'}</small></button>${z && k[0] === 'p' && k.length === 2 ? `<button type="button" class="x" data-akce="smazPozici:${k}" title="Smazat pozici">🗑️</button>` : ''}</div>`; }).join('');
    okno(ul ? 'Uložit hru' : 'Načíst hru', `${s.chyba ? `<p class="pozor">${esc(s.chyba)}</p>` : ''}${rad}<h3>Soubor</h3><p class="ticho">Uložené hry zůstávají jen v tomhle prohlížeči. Do souboru si je zazálohujete nebo přenesete jinam.</p>`, { pata: ul ? tl('doSouboru', 'Uložit do souboru') : tl('zeSouboru', 'Načíst ze souboru') });
  };
  A.pozice = async k => { try { if (rezimPoz === 'uloz') { const s = await Ul.seznam(); if (s[k]) { if (!await Dialog.potvrd(`Přepsat pozici ${k[1]}?`)) return; } await Ul.uloz(k, U.W); O.zavri(); Dialog.info('Uloženo.'); } else { const W = await Ul.nacti(k); if (!W) throw new Error('Pozice je prázdná.'); zacni(W, { rychlost: 0 }); if (W.S.konec) O.prohra(); else Dialog.info('Načteno. Hra stojí, spustíte ji mezerníkem nebo tlačítkem ▶.'); } } catch (e) { Dialog.chyba(e.message); } };
  A.smazPozici = async k => { if (!await Dialog.potvrd(`Smazat pozici ${k[1]}?`)) return; try { await Ul.smaz(k); } catch (e) { Dialog.chyba(e.message); } O.pozice(rezimPoz); };
  A.doSouboru = () => { if (U.demo || !U.W) return; Ul.doSouboru(U.zkouska ? U.zkouska.W : U.W); }; A.zeSouboru = () => { const i = $('soubor'); i.value = ''; i.click(); };
  O.soubor = async f => { try { const W = await Ul.zeSouboru(f); zacni(W, { rychlost: 0 }); Dialog.info('Hra je načtená a stojí.'); } catch (e) { Dialog.chyba(e.message); } };

  /* ================= nastavení ================= */
  O.nastaveni = () => {
    const n = U.nast, pr = (k, t, p) => `<label class="prep"><input type="checkbox" data-nast="${k}"${n[k] ? ' checked' : ''}> ${t}${p ? `<small>${p}</small>` : ''}</label>`;
    okno('Nastavení', `<h3>Obraz</h3><div class="cipy sir">${[['auto', 'sama'], ['nizka', 'nízká'], ['stredni', 'střední'], ['vysoka', 'vysoká']].map(([k, t]) => `<button type="button" data-akce="kvalita:${k}" aria-pressed="${n.kvalita === k}">${t}</button>`).join('')}</div><p class="ticho">Kvalita „sama“ mění rozlišení a podrobnosti obrazu tak, aby hra běžela plynule.</p>${pr('noc', 'Střídat den a noc')}${pr('otresy', 'Otřesy kamery při pádu zdí')}<h3>Zvuk</h3>${pr('zvuk', 'Zvuky')}${pr('hudba', 'Hudba')}<label class="hlas">Hlasitost <input type="range" min="0" max="1" step="0.05" value="${n.hlas}" data-nast="hlas"></label><h3>Hra</h3>${pr('pauzaUdalost', 'Zastavit čas, když je třeba rozhodnout událost')}${pr('zpomalUtok', 'Při útoku zpomalit na 1×')}`);
  };
  A.kvalita = k => { U.nast.kvalita = k; U.sc.nastavKvalitu(k); U.ulozNast(); O.nastaveni(); };
  document.addEventListener('input', e => { const k = e.target.dataset && e.target.dataset.nast; if (!k) return; U.nast[k] = e.target.type === 'range' ? +e.target.value : e.target.checked; U.ulozNast(); if (k === 'noc') U.sc.denNoc(U.nast.noc); if (k === 'otresy') U.sc.klid(!U.nast.otresy); Zv.nastav({ zvuk: U.nast.zvuk, hudba: U.nast.hudba, hlas: U.nast.hlas }); srovnejMenu(); });
  function srovnejMenu() { for (const b of document.querySelectorAll('.horni [data-akce^=prepni]')) b.setAttribute('aria-pressed', String(!!U.nast[b.dataset.akce.split(':')[1]])); } O.srovnejMenu = srovnejMenu;
  A.prepni = k => { U.nast[k] = !U.nast[k]; U.ulozNast(); if (k === 'noc') U.sc.denNoc(U.nast.noc); Zv.nastav({ zvuk: U.nast.zvuk, hudba: U.nast.hudba }); srovnejMenu(); };

  /* ================= nápověda ================= */
  O.napoveda = () => okno('Nápověda', `<h3>O co jde</h3><p>Jste pán hradu. Určujete, co se staví, kdo co dělá a kde stojí posádka. Lidé si práci najdou sami. Rok má čtyři období po pěti dnech a každé chce něco jiného.</p>
    <div class="nap"><div><h3>První dny</h3><ol><li>Dřevorubecký tábor k lesu.</li><li>Lovecká chata nebo rybáři, ať je co jíst.</li><li>Palisáda kolem tvrze s jednou bránou.</li><li>Schody na hotový díl, jinak na hradbu nikdo nevyleze.</li><li>Na jaře pole, před zimou dřevo na topení.</li></ol></div>
    <div><h3>Když přijde nepřítel</h3><ul><li>Útočí na nejslabší místo. Ukážou ho vrstvy Stav hradu a Pokrytí střelbou.</li><li>Věž předsazená před hradbu odstraní mrtvé úhly.</li><li>Beranidlo zastaví příkop, balista nebo výpad. Podkop jen výpad.</li><li>Dřevo hoří. Kámen ne, ale chce vápno a nemrznout.</li><li>Pod obležením pijete jen ze studní a cisteren uvnitř.</li></ul></div></div>
    <h3>Proč mi to spadlo</h3><p>Stavby chátrají a hradba s polovičním stavem vydrží polovinu. Po každém útoku dostanete rozbor, co rozhodlo a co s tím.</p>
    <h3>Myš a klávesy</h3><table class="klav"><tr><td>Tažení levým tlačítkem, WASD, šipky</td><td>posun</td></tr><tr><td>Tažení pravým tlačítkem, Q a E</td><td>otočení a náklon</td></tr><tr><td>Kolečko, + a −</td><td>přiblížení</td></tr><tr><td>Mezerník, 1, 2, 3</td><td>pauza, rychlost 1×, 2×, 4×</td></tr><tr><td>B, L, U, O, T, K</td><td>Stavět, Lidé, Údržba, Obrana, Obchod, Kronika</td></tr><tr><td>V, C</td><td>vrstvy Stav hradu a Pokrytí střelbou</td></tr><tr><td>R, X</td><td>otočit budovu, bourat</td></tr><tr><td>Shift při stavění</td><td>zeď po 45°, u budov stavět další</td></tr><tr><td>Shift a klik, dvojklik na hradbu</td><td>přidat do výběru, vybrat celou stranu</td></tr><tr><td>Ctrl+Z, Ctrl+S, H, M</td><td>vrátit stavbu, uložit, domů, mapka</td></tr></table>
    <p class="ticho">Na dotykovém displeji posouvá jeden prst, dva prsty přibližují a otáčejí. Při stavění se čára potvrzuje tlačítkem ✓.</p>`, { trida: 'siroke' });

  /* ================= zkouška obléháním ================= */
  const zk = { typ: 'soused', pocet: 30, strana: 0 };
  O.zkouska = () => {
    const W = U.W; if (U.demo || !W || W.S.utok || U.zkouska) return Dialog.chyba('Zkoušku spustíte jen v době klidu.'); const T = W.T, sm = v => { const dx = v.x - W.D.stred.x, dz = v.z - W.D.stred.z; return Math.abs(dz) > Math.abs(dx) ? (dz < 0 ? 'od severu' : 'od jihu') : dx > 0 ? 'od východu' : 'od západu'; }; zk.strana = Math.min(zk.strana, T.vstupy.length - 1); const V = DATA.VOJSKA[zk.typ];
    okno('Zkouška obléháním', `<p>Pustíme na váš hrad cvičné vojsko. Hraje se na kopii, po skončení se vrátíte přesně tam, kde jste teď.</p><h3>Kdo útočí</h3><div class="cipy sir">${Object.keys(DATA.VOJSKA).map(k => `<button type="button" data-akce="zk:typ:${k}" aria-pressed="${zk.typ === k}">${DATA.VOJSKA[k].nazev}</button>`).join('')}</div><p class="ticho">${V.popis}</p><h3>Kolik mužů</h3><div class="cipy sir">${[10, 20, 30, 45, 60, 80, 96].map(n => `<button type="button" data-akce="zk:pocet:${n}" aria-pressed="${zk.pocet === n}">${n}</button>`).join('')}</div><h3>Odkud</h3><div class="cipy sir">${T.vstupy.map((v, i) => `<button type="button" data-akce="zk:strana:${i}" aria-pressed="${zk.strana === i}">${sm(v)}</button>`).join('')}</div>`, { pata: tl('zkStart', 'Spustit zkoušku', 'hlavni') });
  };
  A.zk = (k, v) => { zk[k] = k === 'typ' ? v : +v; O.zkouska(); }; A.zkStart = () => { O.zavri(); U.zacniZkousku({ typ: zk.typ, pocet: zk.pocet, vstup: zk.strana }); };

  /* ================= rozbor útoku ================= */
  const VYS = r => r.vysledek === 'prohra' ? ['Hrad padl', 'zle'] : r.vykup ? ['Odešli za výkupné', 'stred'] : r.pruniky.some(p => p.druh !== 'kradez') ? ['Ubráněno, ale dostali se dovnitř', 'stred'] : r.pruniky.length ? ['Lupiči si něco odnesli', 'stred'] : ['Hradby vydržely', 'dobre'];
  const telo = r => { const [v, t] = VYS(r), kr = Object.keys(r.ukradeno); return `<p class="vysl ${t}">${v}</p><div class="souhrn"><div><b>${r.padlo} / ${r.pocet}</b><small>nepřátel padlo</small></div><div><b>${r.ztraty.vojaci + r.ztraty.lide}</b><small>našich ztrát (${r.ztraty.vojaci} vojáků)</small></div><div><b>${cislo(r.skody)} 🪙</b><small>hodnota škod</small></div></div>${kr.length ? `<p><span>Ukradli:</span> ${kr.map(k => `${DATA.SUROVINY[k].ikona} ${r.ukradeno[k]}`).join(' ')}</p>` : ''}<h3>Co rozhodlo</h3><ul>${r.body.map(b => `<li>${esc(b)}</li>`).join('')}</ul>${r.rady.length ? `<h3>Co s tím příště</h3><ul>${r.rady.map(b => `<li>${esc(b)}</li>`).join('')}</ul>` : ''}`; };
  O.rozbor = (r, zkouska) => { if (!r) return; const p = r.pruniky.find(q => q.id && U.W.D.podleId.get(q.id)); okno(`${zkouska ? 'Zkouška: ' : ''}${esc(r.jmeno)}`, (zkouska ? '<p class="ticho">Tohle byla zkouška. Váš hrad je v pořádku.</p>' : '') + telo(r), { pata: (p ? tl('rozborUkaz:' + p.id, 'Ukázat místo průniku') : '') + tl('zavriOkno', 'Zavřít', 'hlavni') }); };
  A.rozborUkaz = id => { O.zavri(); A.ukaz(id); };
  O.prohra = async () => { const k = U.W.S.konec, r = k.rozbor, s = await Ul.seznam(), kam = U.W.S.kampan; okno('Konec hradu', `<p class="pozor">${esc(k.duvod)}</p><p class="ticho">Hrad vydržel ${H.Svet.dnu(Math.floor(k.den) + 1)}.</p>${r ? telo(r) : ''}`, { pata: tl('hlavniNabidka', 'Hlavní nabídka') + (kam ? tl('ukolStart:' + kam.id, 'Úkol znovu', s.predutokem && r ? '' : 'hlavni') : '') + (r && s.predutokem ? tl('nactiPredUtokem', 'Vrátit se před útok', 'hlavni') : ''), pevne: true }); };
  A.nactiPredUtokem = async () => { try { const W = await Ul.nacti('predutokem'); if (!W) throw new Error('Stav před útokem se nenašel.'); zacni(W, { rychlost: 0 }); Dialog.info('Jste zpátky ve chvíli, kdy se nepřítel objevil. Hra stojí.'); } catch (e) { Dialog.chyba(e.message); } };

  /* ================= start stránky ================= */
  O.start = () => {
    O.priprav(); $('soubor').addEventListener('change', e => { if (e.target.files[0]) O.soubor(e.target.files[0]); });
    try { U.priprav(); } catch (e) { $('nacitani').innerHTML = '<b>Hru nejde spustit</b><p>Prohlížeč nenabídl 3D grafiku (WebGL 2). Zapněte v nastavení hardwarovou akceleraci nebo zkuste jiný prohlížeč.</p>'; console.error(e); return; }
    if (!U.nast.mapa || U.mobil()) $('minimapa').hidden = true; const b = document.querySelector('[data-akce=minimapa]'); if (b) b.setAttribute('aria-pressed', String(!$('minimapa').hidden)); srovnejMenu(); O.uvod(); $('nacitani').remove(); H.pripraveno = true;
  };
})(typeof window !== 'undefined' ? window : globalThis);
