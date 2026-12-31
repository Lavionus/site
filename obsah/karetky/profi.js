/* Tkaní na karetkách – doplňky stránky: pás z dílů, vyrovnání zkrutu, obrázek na vzor, sdílení a režim u stavu.
   Napojuje se na ui.js přes window.KARETKY_UI (příkazy PR, háčky doplnky). Nastavení má v 'webapp_karetky_gui', nic dalšího neukládá. */
(function () {
  'use strict';
  const K = window.KARETKY, PA = window.KARETKY_PAS, O = window.KARETKY_OBRAZEK, VZ = window.KARETKY_VZORY, L = window.KARETKY_LATKA, V = window.KARETKY_VYSTUP, U = window.KARETKY_UI, $ = id => document.getElementById(id), { t, cis, esc, zm, cislo, gui, PR } = U;
  const obrazecek = (cv, x, radku, bk) => { const c = PA.slozPas(x), hr = bk * U.pomer(), s = K.tkej(c, c.useky ? 1 : Math.ceil(radku / c.otac.length)), po = Math.min(s.R, radku); cv.width = Math.ceil(po * hr); cv.height = Math.ceil(L.sirka(c, bk, true)); L.lezato(cv.getContext('2d'), c, s, { x: 0, y: 0, bk, hr, od: 0, po, pomerne: true }); };

  /* ============================== pás z dílů ============================== */
  const pas = () => U.pr.pas;
  /** Přepne upravovaný díl; rozdělaný se nejdřív uloží (dělá to oprav), aby se nic neztratilo. */
  function vyberDil(j, o = {}) { const pr = K.oprav(U.pr), d = pr.pas.dily[j]; if (!d) return; pr.pas.i = j; if (d.b) { pr.motiv.b = d.b.slice(); } else pr.otac = d.otac.slice(); U.pr = pr; U.kur.r = 0; if (!o.ticho) { U.hotovo(); U.dolu(); } }
  function pridejDil(d) { const pr = K.oprav(U.pr); if (pr.pas.dily.length >= K.MEZ.dilu) return Dialog.info(t('Víc než {n} dílů už pás mít nemůže.', { n: K.MEZ.dilu })); pr.pas.dily.splice(pr.pas.i + 1, 0, d); U.pr = pr; vyberDil(pr.pas.i + 1); }
  function zalozPas() { if (!pas()) { U.pr = PA.pasZ(K.oprav(U.pr), 1); U.hotovo(); } gui.zal = 'pas'; U.ulozGui(); if (gui.pohled !== 'navrh') U.pohled('navrh'); U.vypisGui(); if (innerWidth <= 1000) $('zPas').scrollIntoView({ block: 'nearest' }); }
  PR.pas = zalozPas;
  PR.pasZrusit = async () => { if (!(await Dialog.potvrd(t('Zrušit pás a nechat jen vybraný díl?')))) return; delete U.pr.pas; U.hotovo(); };
  PR.dilKopie = () => { const p = K.oprav(U.pr).pas, d = K.kopie(p.dily[p.i]); d.opak = 1; pridejDil(d); };
  PR.dilNovy = () => pridejDil(Object.assign({ nazev: t('Díl {n}', { n: pas().dily.length + 1 }), opak: 1 }, U.jeMotiv() ? { b: Array(16).fill('0'.repeat(U.sirkaM())) } : { otac: [...Array(4).fill('F'), ...Array(4).fill('B')].map(z => z.repeat(U.kK())) }));
  const naSirku = (b, W) => b.map(r => { const d = W - r.length; return d >= 0 ? '0'.repeat(d >> 1) + r + '0'.repeat(d - (d >> 1)) : r.slice(-d >> 1, (-d >> 1) + W); });
  function nabidkaDilu() {   // co jde navázat na stejné navlečení
    const pr = U.pr, mo = U.jeMotiv(), V1 = []; const pridej = (x, zdroj, k) => { let q; try { q = K.oprav(x); } catch (e) { return; } if (q.id === pr.id) return; if (mo) { if (q.rezim === pr.rezim) V1.push({ q, zdroj, k, jina: q.motiv.b[0].length !== U.sirkaM() }); } else if (q.rezim === 'volny' && q.n === pr.n && q.karty.length === pr.karty.length) V1.push({ q, zdroj, k, jina: JSON.stringify(q.karty) !== JSON.stringify(pr.karty) }); };
    VZ.VZORY.forEach(v => { const x = VZ.postav(v.id); x.nazev = t(x.nazev); pridej(x, 'vzor', v.id); }); U.ctiMoje().forEach(x => pridej(x.data, 'moje', x.id)); return V1;
  }
  let nabizene = [];
  PR.dilZ = () => {
    nabizene = nabidkaDilu(); $('dilTelo').innerHTML = `<p class="pozn" style="margin-top:0">${esc(U.jeMotiv() ? t('Motivy ve stejné technice. Užší se vystředí, širší se po stranách uříznou.') : t('Vzory se stejným počtem karetek a dírek. Bere se z nich jen plán otáčení, barvy a navlečení zůstanou podle pásu.'))}</p>` + (nabizene.length ? `<div class="mriz">` + nabizene.map((x, i) => `<button class="volba" data-dilvzor="${i}"><canvas></canvas><b data-i18n="ne">${esc(x.q.nazev)}</b><small>${esc(x.zdroj === 'moje' ? t('moje tkanice') : t('knihovna'))}</small></button>`).join('') + '</div>' : `<p>${esc(t('Žádný takový vzor tu zatím není. Udělejte kopii dílu a změňte ji.'))}</p>`);
    $('dlgDil').showModal(); [...$('dilTelo').querySelectorAll('canvas')].forEach((c, i) => obrazecek(c, vlozeny(nabizene[i].q), 56, 6));
  };
  /** Jak bude cizí vzor vypadat navlečený jako tenhle pás. */
  function vlozeny(q) { const x = K.kopie(U.pr); delete x.pas; if (U.jeMotiv()) x.motiv.b = naSirku(q.motiv.b, U.sirkaM()); else x.otac = q.otac; return K.oprav(x); }
  $('dilTelo').addEventListener('click', e => { const b = e.target.closest('[data-dilvzor]'); if (!b) return; const x = nabizene[+b.dataset.dilvzor], v = vlozeny(x.q); $('dlgDil').close(); pridejDil(PA.dilZ(v, 1, x.q.nazev)); });
  function vypisPas() {
    const p = pas(); $('pasNic').hidden = !!p; $('pasDily').hidden = !p; if (!p) return;
    const c = U.cely, mo = U.jeMotiv(), E = $('dily'); E.innerHTML = p.dily.map((d, j) => { const n = (d.b || d.otac).length; return `<div class="dil${j === p.i ? ' vybrany' : ''}" data-dil="${j}"><canvas></canvas><div class="ra"><input type="text" maxlength="60" value="${esc(d.nazev)}" data-dilnazev="${j}" aria-label="${esc(t('Název dílu'))}"><input type="number" min="1" max="200" step="1" value="${d.opak}" data-dilopak="${j}" title="${esc(t('Kolikrát za sebou'))}" aria-label="${esc(t('Kolikrát za sebou'))}"></div>
      <div class="ov"><span class="pozn">${esc(t({ one: '{n} řádek', few: '{n} řádky', other: '{n} řádků' }, { n: n * d.opak }))}${j === p.i ? ' · ' + esc(t('upravuje se')) : ''}</span><button class="tl" data-dilnahoru="${j}" aria-label="${esc(t('Posunout dřív'))}" title="${esc(t('Posunout dřív'))}"${j ? '' : ' disabled'}>↑</button><button class="tl" data-dildolu="${j}" aria-label="${esc(t('Posunout později'))}" title="${esc(t('Posunout později'))}"${j < p.dily.length - 1 ? '' : ' disabled'}>↓</button><button class="tl nebezpeci" data-dilsmaz="${j}" aria-label="${esc(t('Smazat díl'))}" title="${esc(t('Smazat díl'))}"${p.dily.length > 1 ? '' : ' disabled'}>🗑</button></div></div>`; }).join('');
    if (gui.zal === 'pas') [...E.querySelectorAll('canvas')].forEach((cv, j) => { const x = K.kopie(U.pr), d = p.dily[j]; delete x.pas; if (d.b) x.motiv.b = d.b; else x.otac = d.otac; const q = K.oprav(x); obrazecek(cv, q, K.cl(q.otac.length, 24, 60), 6); });
    $('pasPozn').textContent = t(mo ? 'Klepnutím díl vyberete, pak do něj kreslete nebo vložte nápis či obrázek.' : 'Klepnutím díl vyberete, pak upravte jeho plán otáčení. Změna barev nebo navlečení platí pro celý pás.');
    $('pVyrText').textContent = t(mo ? 'Hlídat zkrut: kde je potřeba, vložit mezi díly dva řádky podkladu a otáčení tím obrátit' : 'Hlídat zkrut: kde je potřeba, utkat díl pozpátku'); $('pVyr').checked = p.vyr; $('obSrov').hidden = mo; $('pSrov').checked = p.srov; if (document.activeElement !== $('pOpak')) $('pOpak').value = p.opak;
    const m = PA.mira(U.pr), vl = c.useky.filter(u => u.druh !== 'dil').length, zr = c.useky.filter(u => u.zrc).length, H = [`<div class="kpi"><div><b>${m.radku}</b><span>${esc(t('řádků celkem'))}</span></div><div><b>${cis(m.radku / U.pr.mat.utku)} cm</b><span>${esc(t('délka pásu'))}</span></div></div>`];
    H.push(`<div class="nalez ${m.max >= U.pr.mat.mez ? 'var' : 'ok'}">${esc(t('Největší zkrut cestou {n} otáček, na konci zůstane {k}.', { n: m.max, k: m.po }))}</div>`); if (vl) H.push(`<div class="nalez">${esc(t(mo ? 'Vložené dvojice řádků podkladu: {n}.' : 'Srovnání karetek mezi díly: {n}×.', { n: vl }))}</div>`); if (zr) H.push(`<div class="nalez">${esc(t('Dílů utkaných pozpátku: {n}. Vzor je v nich zrcadlově.', { n: zr }))}</div>`);
    if (c.uriznuto) H.push(`<div class="nalez var">${esc(t('Pás je delší než {n} řádků, konec se nevešel.', { n: K.MEZ.pas }))}</div>`);
    $('pasVysledek').innerHTML = H.join('');
  }
  $('dily').addEventListener('click', e => {
    const q = s => e.target.closest(`[data-${s}]`); let b; if (e.target.tagName === 'INPUT') return;
    const presun = (a, z) => { const pr = K.oprav(U.pr), D = pr.pas.dily; if (!D[z]) return; [D[a], D[z]] = [D[z], D[a]]; pr.pas.i = pr.pas.i === a ? z : pr.pas.i === z ? a : pr.pas.i; U.pr = pr; U.hotovo(); };
    if ((b = q('dilnahoru'))) return presun(+b.dataset.dilnahoru, +b.dataset.dilnahoru - 1); if ((b = q('dildolu'))) return presun(+b.dataset.dildolu, +b.dataset.dildolu + 1);
    if ((b = q('dilsmaz'))) { const j = +b.dataset.dilsmaz, pr = K.oprav(U.pr), D = pr.pas.dily; if (D.length < 2) return; D.splice(j, 1); const nove = pr.pas.i > j ? pr.pas.i - 1 : Math.min(pr.pas.i, D.length - 1), d = D[nove]; pr.pas.i = nove; if (d.b) pr.motiv.b = d.b.slice(); else pr.otac = d.otac.slice(); U.pr = pr; return U.hotovo(); }
    if ((b = q('dil')) && +b.dataset.dil !== pas().i) vyberDil(+b.dataset.dil);
  });
  $('dily').addEventListener('change', e => { const d = e.target.dataset, D = pas().dily; if (d.dilnazev != null) D[+d.dilnazev].nazev = e.target.value.trim(); else if (d.dilopak != null) D[+d.dilopak].opak = Math.round(cislo(e.target.value, 1)); else return; U.hotovo(); });
  zm('pOpak', v => { pas().opak = Math.round(cislo(v, 1)); U.hotovo(); }); zm('pVyr', v => { pas().vyr = v; U.hotovo(); }); zm('pSrov', v => { pas().srov = v; U.hotovo(); });
  U.doplnky.vse = vypisPas; $('zalozky').addEventListener('click', e => { if (e.target.closest('[data-zal="pas"]')) setTimeout(vypisPas); });

  /* ============================== vyrovnání zkrutu ============================== */
  const VAR = {
    lic: x => [t('Obrátit směr tam, kde to na barvách nepoznáte'), t('Karetky {k} se v části řádků otáčejí opačně. Barvy na líci zůstanou stejné, změní se jen sklon stehů.', { k: K.psatRozsahy(x.zmeneno) }) + (x.rub ? ' ' + t('Na rubu má jinou barvu {n} polí.', { n: x.rub }) : '') + (x.nejde.length ? ' ' + t('U karetek {k} to bez změny vzoru nejde úplně.', { k: K.psatRozsahy(x.nejde) }) : '')],
    zrcadlo: () => [t('Přidat zrcadlovou půlku'), t('Řádky se zopakují pozpátku a opačným směrem. Vzor bude souměrný a dvakrát delší.')],
    pas: x => (U.jeMotiv() ? [t('Pás na celou délku, otáčení se obrací'), t('{n} opakování za sebou. Kde je potřeba, vloží se dva řádky podkladu a stejný obrázek se dál tká opačným směrem.', { n: x.opak })] : [t('Pás na celou délku, část opakování pozpátku'), t('{n} opakování za sebou. Směr se obrátí, až když by zkrut přesáhl vaši mez.', { n: x.opak })]),
    faze: x => [t('Druhé opakování s opačným otáčením'), x.pridano > 0 ? t('Za motiv přibudou dva řádky podkladu. Obrázek se utká dvakrát, podruhé opačným směrem, a zkrut se přesně vynuluje.') : t('Z prázdného konce motivu se dva řádky uberou. Obrázek se utká dvakrát, podruhé opačným směrem, a zkrut se přesně vynuluje.')],
    kraje: () => [t('Kraje obracet po 12 řádcích'), t('Krajové karetky se obracejí častěji, takže jejich zkrut nepřesáhne 12 otáček. Vzor se nezmění.')],
  };
  let navrzene = [];
  PR.vyrovnat = () => {
    const E = $('vyrTelo'), pr = U.pr;
    if (pr.pas) { const m = PA.mira(pr); E.innerHTML = `<p>${esc(t('Pás má největší zkrut {n} otáček. Hlídá se v záložce Pás volbou Hlídat zkrut.', { n: m.max }))}</p><div class="tlacitka"><button class="tl hlavni-tl" data-prikaz="pas">🎞 ${esc(t('Otevřít záložku Pás'))}</button></div>`; $('dlgVyrovnat').showModal(); return; }
    const N = PA.navrhy(pr), delka = K.material(pr).radku; navrzene = N.V; const cisla = m => t('největší zkrut {a}, po opakování zůstane {b}, nejdelší volná nit přes {c} útky', { a: m.max, b: m.po, c: m.nit });
    E.innerHTML = `<p>${esc(t('Na {r} řádcích ({d} cm) teď: {s}. Vaše mez je {m} otáček.', { r: delka, d: cis(pr.mat.delka), s: cisla(N.ted), m: pr.mat.mez }))}</p><canvas class="vystrizek" id="vyrTed"></canvas>`
      + (N.V.length ? N.V.map((x, i) => { const [a, b] = VAR[x.id](x); return `<div class="varianta"><h3>${esc(a)}</h3><p>${esc(b)}</p><canvas></canvas><p class="cisla">${esc(cisla(x.mira))}</p><button class="tl hlavni-tl" data-vyr="${i}">${esc(t('Použít'))}</button></div>`; }).join('') : `<p>${esc(N.ted.po || N.ted.max >= pr.mat.mez ? t('Tady nic lepšího nejde bez zásahu do vzoru. Osnovu při tkaní rozvažte a rozkruťte.') : t('Vpřed a vzad se tu vyrovná samo, není co opravovat.'))}</p>`)
      + `<p class="pozn">${esc(t('Zkrut určuje jen to, kolik stehů se v karetce kloní doprava a kolik doleva. Kdo nechce měnit sklon, musí osnovu za karetkami občas rozkroutit.'))}</p>`;
    $('dlgVyrovnat').showModal(); obrazecek($('vyrTed'), pr, 70, 7); [...E.querySelectorAll('.varianta canvas')].forEach((c, i) => obrazecek(c, N.V[i].pr, 70, 7));
  };
  $('vyrTelo').addEventListener('click', e => { const b = e.target.closest('[data-vyr]'); if (b) { const x = navrzene[+b.dataset.vyr]; $('dlgVyrovnat').close(); x.pr.id = U.pr.id; U.pr = x.pr; U.hotovo(); U.dolu(); Dialog.info(t('Hotovo. Původní podobu vrátí tlačítko Zpět.')); } else if (e.target.closest('[data-prikaz]')) $('dlgVyrovnat').close(); }, true);

  /* ============================== obrázek → vzor ============================== */
  let zdroj = null, obr = null, sel = null, tah = null, vysl = null, platnoZ = null;   // zdroj = celý obrázek (jas), sel = výřez v jeho bodech
  const O0 = { sam: true, prah: 128, opacne: false, orez: true, cisti: true, tecky: false, kraj: 1, mezera: 8, smer: 'podel', roztah: 100, karet: 0 }; let nastOk = false;
  const nastO = () => { if (nastOk) return gui.obrazek; const o = gui.obrazek = Object.assign({}, gui.obrazek); for (const k in O0) if (typeof o[k] !== typeof O0[k] || typeof o[k] === 'number' && !isFinite(o[k])) o[k] = O0[k]; if (o.smer !== 'napric') o.smer = 'podel'; o.roztah = K.cl(o.roztah, 20, 500); o.karet = K.cl(Math.round(o.karet), 0, 100); o.kraj = K.cl(Math.round(o.kraj), 0, 20); o.mezera = K.cl(Math.round(o.mezera), 0, 100); nastOk = true; return o; };
  function nactiPlatno(c) { platnoZ = c; const g = c.getContext('2d', { willReadFrequently: true }), D = g.getImageData(0, 0, c.width, c.height); zdroj = { d: O.jas(D.data, c.width, c.height), w: c.width, h: c.height }; sel = null;
    for (let i = 3; i < D.data.length; i += 4) if (D.data[i] < 255) { zdroj.d.forEach((v, j) => { D.data[j * 4] = D.data[j * 4 + 1] = D.data[j * 4 + 2] = v; D.data[j * 4 + 3] = 255; }); platnoZ = L.platno(c.width, c.height); platnoZ.getContext('2d').putImageData(D, 0, 0); break; } }   // průhledný obrázek se ukáže tak, jak se s ním počítá
  function vzorek() { const c = L.platno(360, 170), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 360, 170); g.fillStyle = '#23324a'; g.beginPath(); g.moveTo(22, 85); g.bezierCurveTo(80, 12, 190, 12, 262, 78); g.lineTo(338, 22); g.quadraticCurveTo(306, 85, 338, 148); g.lineTo(262, 92); g.bezierCurveTo(190, 158, 80, 158, 22, 85); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(84, 72, 11, 0, 7); g.fill(); for (const x of [132, 168, 204]) { g.lineWidth = 9; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x - 34, 85, 40, -0.85, 0.85); g.stroke(); } return c; }
  async function nactiSoubor(f) {
    if (!f || !/^image\//.test(f.type)) return Dialog.chyba(t('Tohle není obrázek.')); const u = URL.createObjectURL(f);
    try { const im = new Image(); im.src = u; await im.decode(); const m = Math.min(1, 900 / Math.max(im.naturalWidth, im.naturalHeight)) || 1, c = L.platno((im.naturalWidth || 600) * m, (im.naturalHeight || 400) * m), g = c.getContext('2d'); g.drawImage(im, 0, 0, c.width, c.height); nactiPlatno(c); prepocti(); } catch (e) { Dialog.chyba(t('Obrázek se nepodařilo načíst.')); } finally { URL.revokeObjectURL(u); }
  }
  function kresliZdroj() {
    const cv = $('oZdroj'), m = Math.min(1, 460 / zdroj.w, 340 / zdroj.h), g = (cv.width = Math.round(zdroj.w * m), cv.height = Math.round(zdroj.h * m), cv.getContext('2d')); g.drawImage(platnoZ, 0, 0, cv.width, cv.height);
    if (sel) { g.fillStyle = 'rgba(0,0,0,.5)'; const [x, y, w, h] = [sel.x, sel.y, sel.w, sel.h].map(v => v * m); g.fillRect(0, 0, cv.width, y); g.fillRect(0, y + h, cv.width, cv.height); g.fillRect(0, y, x, h); g.fillRect(x + w, y, cv.width, h); g.strokeStyle = '#ffcf4a'; g.lineWidth = 2; g.strokeRect(x, y, w, h); }
  }
  /** Projekt, který by z obrázku vznikl (bez dílů pásu). */
  function projektO() {
    const o = nastO(), pr = K.kopie(U.pr); delete pr.pas; if (pr.rezim === 'volny') { const b = [0, 1].map(i => Math.min(i, pr.paleta.length - 1)), kr = s => ({ s, d: Array(4).fill(b[0]) }); pr.rezim = 'dvoj'; pr.n = 4; pr.utek = b[0]; pr.motiv = { c1: b[0], c0: b[1], sz: 'stridave', smer: 'Z', leva: [kr('Z'), kr('S')], prava: [kr('Z'), kr('S')], okraj: { po: 0, vyr: 1 } }; }
    pr.motiv.b = vysl.b.slice(); if (!pr.motiv.okraj.po) pr.motiv.okraj = { po: 0, vyr: 1 }; return K.oprav(pr);
  }
  function prepocti() {
    if (!zdroj) return; const o = nastO(), M = U.pr.mat, C = U.jeMotiv() ? [U.pr.motiv.c1, U.pr.motiv.c0] : [0, 1], tl = (K.sila(U.pr, C[0]) + K.sila(U.pr, C[1])) / 2; obr = sel ? O.vyrez(zdroj, sel.x, sel.y, sel.w, sel.h) : zdroj; if (o.sam) o.prah = Math.round(K.cl(O.prah(obr.d), 1, 255)); const zamek = U.jeMotiv() && !!U.pr.pas; if (zamek) o.karet = U.sirkaM();
    vysl = O.naMotiv(obr, { karet: o.karet, kraj: o.kraj, karta: M.karta * tl, utku: M.utku, smer: o.smer, prah: o.prah, opacne: o.opacne, orez: o.orez, cisti: o.cisti, tecky: o.tecky, mezera: o.mezera, roztah: o.roztah / 100, maxRadku: K.MEZ.radku });
    kresliZdroj(); $('oPrah').value = o.prah; $('oPrah').disabled = o.sam; for (const [id, k] of [['oSam', 'sam'], ['oOpacne', 'opacne'], ['oOrez', 'orez'], ['oCisti', 'cisti'], ['oTecky', 'tecky']]) $(id).checked = o[k]; $('oCisti').disabled = o.tecky;
    for (const [id, k] of [['oKaret', 'karet'], ['oKraj', 'kraj'], ['oMezera', 'mezera'], ['oSmer', 'smer'], ['oRoztah', 'roztah']]) if (document.activeElement !== $(id)) $(id).value = o[k]; $('oKaret').disabled = zamek;
    const x = projektO(), bk = K.cl(Math.floor(230 / x.karty.length), 5, 12); obrazecek($('oLatka'), x, x.otac.length, bk);
    $('oVysledek').textContent = t('{k} karetek se vzorem a {o} krajových, {r} řádků. Obrázek vyjde asi {a} × {b} mm.', { k: o.karet, o: x.karty.length - o.karet, r: vysl.radku, a: cis(vysl.mm[0], 0), b: cis(vysl.mm[1], 0) }) + (vysl.zkraceno ? ' ' + t('Na délku se nevešel celý v poměru, je stlačený.') : '') + (vysl.prazdny ? ' ⚠️ ' + t('Všechny body vyšly stejně, žádný vzor tu není. Posuňte hranici, nebo vyberte jiný výřez.') : ''); $('oPouzit').disabled = $('oDil').disabled = vysl.prazdny;
    $('oPouzit').textContent = U.jeMotiv() ? t('Nahradit motiv') : t('Udělat z toho dvojvazbu'); U.ulozGui();
  }
  PR.obrazek = () => { const o = nastO(); o.karet = U.jeMotiv() ? U.sirkaM() : Math.max(o.karet || 0, 21); if (!zdroj) nactiPlatno(vzorek()); $('oDil').hidden = !U.jeMotiv(); $('dlgObrazek').showModal(); prepocti(); };
  $('oVybrat').addEventListener('click', () => $('oSoubor').click()); zm('oSoubor', (_, e) => { const f = e.files[0]; e.value = ''; if (f) nactiSoubor(f); });
  $('oOtoc').addEventListener('click', () => { const c = L.platno(platnoZ.height, platnoZ.width), g = c.getContext('2d'); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(platnoZ, 0, 0); nactiPlatno(c); prepocti(); }); $('oCely').addEventListener('click', () => { sel = null; prepocti(); });
  for (const [id, k] of [['oSam', 'sam'], ['oOpacne', 'opacne'], ['oOrez', 'orez'], ['oCisti', 'cisti'], ['oTecky', 'tecky'], ['oSmer', 'smer']]) zm(id, v => { nastO()[k] = v; prepocti(); });
  for (const [id, k] of [['oKaret', 'karet'], ['oKraj', 'kraj'], ['oMezera', 'mezera'], ['oRoztah', 'roztah']]) zm(id, v => { const e = $(id); nastO()[k] = K.cl(Math.round(cislo(v, nastO()[k])), +e.min, +e.max); prepocti(); }); zm('oPrah', v => { nastO().prah = +v; prepocti(); }, 'input');
  { const cv = $('oZdroj'), kde = e => { const b = cv.getBoundingClientRect(); return [K.cl((e.clientX - b.left) / b.width, 0, 1) * zdroj.w, K.cl((e.clientY - b.top) / b.height, 0, 1) * zdroj.h]; };
    cv.addEventListener('pointerdown', e => { if (e.button) return; tah = kde(e); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ } });
    cv.addEventListener('pointermove', e => { if (!tah) return; const p = kde(e), x = Math.floor(Math.min(p[0], tah[0])), y = Math.floor(Math.min(p[1], tah[1])), w = Math.min(zdroj.w - x, Math.ceil(Math.abs(p[0] - tah[0]))), h = Math.min(zdroj.h - y, Math.ceil(Math.abs(p[1] - tah[1]))); if (w > 8 && h > 8) { sel = { x, y, w, h }; kresliZdroj(); } });
    cv.addEventListener('pointerup', () => { if (tah) { tah = null; prepocti(); } }); cv.addEventListener('pointercancel', () => { tah = null; }); }
  function pouzij(dil) { const x = projektO(), jm = t('Obrázek'); $('dlgObrazek').close(); if (dil) { if (!pas()) { if (x.motiv.b[0].length !== U.sirkaM()) U.nastavKaret(x.motiv.b[0].length); U.pr = PA.pasZ(K.oprav(U.pr), 1); } pridejDil(PA.dilZ(x, 1, jm)); gui.zal = 'pas'; U.ulozGui(); U.vypisGui(); vypisPas(); } else { const p = pas(); if (p && U.jeMotiv()) { x.pas = p; p.dily[p.i].nazev = jm; } else if (p) Dialog.info(t('Pás z dílů nahradil obrázek. Vrátí ho tlačítko Zpět.')); x.id = U.pr.id; U.pr = x; U.hotovo(); U.dolu(); } if (gui.pohled !== 'navrh') U.pohled('navrh'); }
  $('oPouzit').addEventListener('click', () => pouzij(false)); $('oDil').addEventListener('click', () => pouzij(true));
  /** Soubor obrázku puštěný kamkoli na stránku nebo vložený ze schránky otevře okno obrázku. */
  const prijmi = f => { if (!f || !/^image\//.test(f.type)) return false; if (!$('dlgObrazek').open) { if (document.querySelector('dialog[open]') || !$('stav').hidden) return true; PR.obrazek(); } nactiSoubor(f); return true; };
  document.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f && /^image\//.test(f.type)) { e.preventDefault(); e.stopImmediatePropagation(); prijmi(f); } }, true);
  document.addEventListener('paste', e => { const f = [...(e.clipboardData && e.clipboardData.files || [])][0]; if (f && prijmi(f)) e.preventDefault(); });

  /* ============================== sdílení ============================== */
  const zBajtu = B => { let s = ''; for (let i = 0; i < B.length; i += 8192) s += String.fromCharCode(...B.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  const MAX = 4e6;
  async function proud(B, T) { const r = new Blob([B]).stream().pipeThrough(T).getReader(), V1 = []; let n = 0; for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > MAX) { r.cancel(); throw new Error('moc dat'); } V1.push(value); } const o = new Uint8Array(n); n = 0; for (const v of V1) { o.set(v, n); n += v.length; } return o; }
  async function sbal(s) { return zBajtu(await proud(new TextEncoder().encode(s), new CompressionStream('deflate-raw'))); }
  async function rozbal(s) { return new TextDecoder().decode(await proud(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)), new DecompressionStream('deflate-raw'))); }
  /** Krátký odkaz (stlačený); kde prohlížeč stlačit neumí, starší dlouhý tvar. */
  async function odkaz() { const dlouhy = U.odkaz(); try { const k = location.href.split('#')[0].split('?')[0] + '#z=' + await sbal(JSON.stringify(U.zhus(U.pr))); return k.length < dlouhy.length ? k : dlouhy; } catch (e) { return dlouhy; } }
  const skript = u => new Promise((ok, ne) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = ne; document.head.appendChild(s); });
  PR.sdilet = async () => {
    const u = await odkaz(); if (u.length > 60000) return Dialog.chyba(t('Vzor je na odkaz moc velký, pošlete ho jako soubor.')); $('sOdkaz').value = u; $('sPoslat').hidden = !navigator.share; $('sPopis').textContent = (U.pr.pas ? t('V odkazu je celý pás se všemi díly, barvami a nastavením. Má {n} znaků.', { n: u.length }) : t('V odkazu je navlečení, plán otáčení, barvy i nastavení. Má {n} znaků.', { n: u.length })) + (u.length > 8000 ? ' ' + t('Některé aplikace tak dlouhý odkaz uříznou, jistější je soubor JSON.') : '');
    const q = $('sQr'); q.innerHTML = ''; q.hidden = true; $('dlgSdilet').showModal(); $('sOdkaz').select(); if (u.length <= 1200) { try { if (!window.QRCode) await skript('lib/qrcode.min.js'); new QRCode(q, { text: u, width: 240, height: 240, correctLevel: QRCode.CorrectLevel.L }); q.hidden = false; } catch (e) { q.hidden = true; } }
  };
  $('sKopie').addEventListener('click', async () => { const u = $('sOdkaz').value; try { await navigator.clipboard.writeText(u); } catch (e) { $('sOdkaz').select(); try { if (!document.execCommand('copy')) throw e; } catch (x) { return Dialog.info(t('Kopírování nejde, označený odkaz zkopírujte klávesami Ctrl+C.')); } } Dialog.info(t('Odkaz je ve schránce.')); });
  $('sPoslat').addEventListener('click', () => navigator.share({ title: U.pr.nazev, url: $('sOdkaz').value }).catch(() => {}));

  /* ============================== režim u stavu ============================== */
  const st = $('stav'), nast = () => (gui.stav && gui.stav.vel >= 0.6 && gui.stav.vel <= 2 && ['ne', 'vse', 'zmeny'].includes(gui.stav.cteni) ? gui.stav : (gui.stav = { vel: 1, cteni: 'ne' })); let posledniVeta = null, mluvi = 0;
  const otevreny = () => !st.hidden;
  const jazyk = () => (window.I18N && I18N.locale && String(I18N.locale)) || 'cs-CZ';
  function vypisStav(S) {
    if (!otevreny()) return; st.style.setProperty('--v', nast().vel); $('stRadek').textContent = S.radek; $('stCelkem').textContent = S.celkem; $('stVeta').innerHTML = esc(S.veta).replace(/\d+–\d+,?/g, '<span>$&</span>'); $('stPrubeh').style.width = Math.min(100, S.x.r / S.m.radku * 100) + '%';
    $('stStejne').textContent = S.konec ? '' : S.stejnych ? t('pak ještě {n}× stejně', { n: S.stejnych }) : S.potom ? t('potom se otáčení změní') : ''; $('stDalsi').textContent = S.stejnych ? '' : S.potom; $('stZkrut').textContent = S.zkrut; $('stZkrut').classList.toggle('var', S.mx >= U.pr.mat.mez); $('stKontrola').textContent = S.kontrola; $('stParat').textContent = S.parat; $('stTempo').textContent = S.tempo;
    const w = $('stKarty').parentElement.clientWidth - 4, s1 = U.kresliKrok($('stKarty'), S, K.cl(Math.floor(w / U.kK()), 22, innerHeight < 520 ? 26 : 46)); if ($('stVic').open) U.kresliUtkane($('stUtkane'), S, s1, 12, 160); $('stDal').disabled = S.konec; $('stZpet').disabled = !S.x.r;
  }
  U.doplnky.tkani = vypisStav; U.doplnky.velikost = () => { if (otevreny()) vypisStav(U.stavTk()); }; $('stVic').addEventListener('toggle', () => otevreny() && vypisStav(U.stavTk()));
  const okoli = v => ['lista', 'prac'].forEach(i => { $(i).inert = v; });
  PR.stav = () => { if (gui.pohled !== 'tkat') U.pohled('tkat'); U.zavriNabidky(); st.hidden = false; okoli(true); $('stCteni').value = nast().cteni; $('stSvetlo').setAttribute('aria-pressed', $('tlSvetlo').getAttribute('aria-pressed')); posledniVeta = null; vypisStav(U.stavTk()); st.focus({ preventScroll: true }); if (nast().cteni !== 'ne') pripravHlas().then(ok => { if (ok) rekni(true); }); if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {}); };
  function zavriStav() { if (!otevreny()) return; st.hidden = true; okoli(false); vypniPoslech(); ticho(); if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); U.pohled('tkat'); const b = document.querySelector('[data-prikaz="stav"]'); if (b) b.focus({ preventScroll: true }); }
  function krok(d) { if (U.posunTk(d)) rekni(false); }
  /* Po klepnutí na tlačítko nebo výběr se klávesnice vrací stavu: mezerník má dál posouvat řádky, ne mačkat naposledy použité tlačítko. */
  let mysi = false; const zpetKStavu = () => { if (otevreny() && !document.querySelector('dialog[open]')) st.focus({ preventScroll: true }); };
  st.addEventListener('pointerdown', () => { mysi = true; }, true); st.addEventListener('keydown', () => { mysi = false; }, true);
  for (const d of ['click', 'change']) st.addEventListener(d, e => { if (mysi && !(d === 'click' && e.target.tagName === 'SELECT')) setTimeout(zpetKStavu, 0); });
  $('stZavrit').addEventListener('click', zavriStav); $('stDal').addEventListener('click', () => krok(1)); $('stZpet').addEventListener('click', () => krok(-1));
  for (const [id, f] of [['stMensi', 1 / 1.15], ['stVetsi', 1.15]]) $(id).addEventListener('click', () => { nast().vel = Math.round(K.cl(nast().vel * f, 0.6, 2) * 100) / 100; U.ulozGui(); vypisStav(U.stavTk()); });
  $('stSvetlo').addEventListener('click', async () => { await U.svetlo(); $('stSvetlo').setAttribute('aria-pressed', $('tlSvetlo').getAttribute('aria-pressed')); });
  U.doplnky.klavesa = (e, pole) => {
    const k = e.key; if (!otevreny()) { if (gui.pohled === 'tkat' && !pole && !e.altKey && k.toLowerCase() === 'u') { e.preventDefault(); PR.stav(); return true; } return false; }
    if (pole && e.target.tagName === 'SELECT' && /^(Arrow|Enter| |Home|End)/.test(k)) return true; const naTlacitku = e.target.tagName === 'BUTTON' && !['stDal', 'stZpet'].includes(e.target.id) || e.target.tagName === 'SUMMARY';
    if (naTlacitku && (k === ' ' || k === 'Enter')) return true; const d = [' ', 'Enter', 'ArrowUp', 'ArrowRight', 'PageDown'].includes(k) ? 1 : ['ArrowDown', 'ArrowLeft', 'PageUp', 'Backspace'].includes(k) ? -1 : 0;
    if (d) { e.preventDefault(); if (!e.repeat) krok(d); } else if (k.toLowerCase() === 'r') rekni(true); else if (k === '+' || k === '=') $('stVetsi').click(); else if (k === '-') $('stMensi').click(); return true;   // držená klávesa řádky nepřeskakuje
  };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && otevreny() && !document.querySelector('dialog[open]')) zavriStav(); });

  /* ---------- předčítání ---------- */
  const umiMluvit = () => 'speechSynthesis' in window && typeof SpeechSynthesisUtterance === 'function'; let hlas = null;
  async function pripravHlas() {
    if (!umiMluvit()) { Dialog.info(t('Tenhle prohlížeč neumí předčítat.')); return vypniCteni(); } const s = window.speechSynthesis, j = jazyk().slice(0, 2).toLowerCase(); let H = s.getVoices(); if (!H.length) { await new Promise(ok => { s.addEventListener('voiceschanged', ok, { once: true }); setTimeout(ok, 1500); }); H = s.getVoices(); }
    hlas = H.find(h => h.lang.toLowerCase().startsWith(j) && h.localService) || H.find(h => h.lang.toLowerCase().startsWith(j)) || null; if (hlas) return true; Dialog.info(t('V zařízení není hlas pro tenhle jazyk. Přidáte ho v nastavení systému, u převodu textu na řeč.')); return vypniCteni();
  }
  function vypniCteni() { nast().cteni = 'ne'; $('stCteni').value = 'ne'; U.ulozGui(); return false; }
  function ticho() { if (umiMluvit()) window.speechSynthesis.cancel(); mluvi = 0; }
  function rekni(vzdy) {
    const S = U.stavTk(), stejne = S.veta === posledniVeta; posledniVeta = S.veta; if (!otevreny() || nast().cteni === 'ne' || !hlas || !vzdy && nast().cteni === 'zmeny' && stejne && !S.konec) return;
    const text = (S.konec ? '' : t('Řádek {n}', { n: S.cislo }) + '. ') + PA.proReci(S.veta, t), z = window.speechSynthesis, u = new SpeechSynthesisUtterance(text), ted = Date.now() + 1; z.cancel(); u.voice = hlas; u.lang = hlas.lang; mluvi = ted + 3000 + text.length * 120; const konec = () => { mluvi = Date.now() + 400; }; u.onend = u.onerror = konec; z.speak(u);
  }
  zm('stCteni', async v => { nast().cteni = v; U.ulozGui(); if (v === 'ne') return ticho(); if (await pripravHlas()) rekni(true); });

  /* ---------- povely hlasem (jen kde to prohlížeč umí; jinak se nic neděje) ---------- */
  const Rozpoznavac = () => window.SpeechRecognition || window.webkitSpeechRecognition; let posloucha = null, pokusu = 0;
  function vypniPoslech(zprava) { const r = posloucha; posloucha = null; $('stHlas').setAttribute('aria-pressed', 'false'); if (r) { try { r.abort(); } catch (e) { /* už skončil */ } } if (zprava) Dialog.info(zprava); }
  /* Některé prohlížeče (Floorp) rozpoznávání nabízejí, ale start() nic neudělá a ani nehlásí chybu. Kdo se do osmi vteřin neozve a nečeká na povolení mikrofonu, je vypnutý. */
  async function hlidejStart(r, pokus = 0) {
    await new Promise(ok => setTimeout(ok, pokus ? 3000 : 8000)); if (posloucha !== r || r.bezi_) return; let s = ''; try { s = (await navigator.permissions.query({ name: 'microphone' })).state; } catch (e) { /* dotaz neumí */ }
    if (posloucha !== r || r.bezi_) return; if (s === 'prompt' && pokus < 20) return hlidejStart(r, pokus + 1); vypniPoslech(t('Rozpoznávání řeči se v tomhle prohlížeči nerozběhlo.') + ' ' + t('Mezerník a tlačítka fungují dál.'));
  }
  function spust() {
    const R = Rozpoznavac(), r = new R(); r.lang = jazyk() === 'cs' ? 'cs-CZ' : jazyk(); r.continuous = true; r.interimResults = false; r.maxAlternatives = 3; let od = Date.now();
    r.onresult = e => { if (posloucha !== r || Date.now() < mluvi) return; for (let i = e.resultIndex; i < e.results.length; i++) { if (!e.results[i].isFinal) continue; let p = null; for (let j = 0; j < e.results[i].length && !p; j++) p = PA.povel(e.results[i][j].transcript); pokusu = 0; if (p === 'dal') krok(1); else if (p === 'zpet') krok(-1); else if (p === 'znovu') rekni(true); else if (p === 'stop') return vypniPoslech(t('Poslech je vypnutý.')); } };
    r.onstart = () => { if (posloucha === r && !r.bezi_) { r.bezi_ = true; Dialog.info(t('Poslouchám: další, zpět, znovu, stop.')); } };
    r.onerror = e => { if (posloucha !== r) return; const c = { 'not-allowed': t('Mikrofon není povolený.'), 'service-not-allowed': t('Prohlížeč rozpoznávání řeči nepovolil.'), 'audio-capture': t('Mikrofon se nenašel.'), network: t('Rozpoznávání řeči není dostupné, prohlížeč se k němu nepřipojil.'), 'language-not-supported': t('Rozpoznávání řeči neumí tenhle jazyk.') }[e.error]; if (c) vypniPoslech(c + ' ' + t('Mezerník a tlačítka fungují dál.')); };
    r.onend = () => { if (posloucha !== r) return; pokusu = Date.now() - od < 1500 ? pokusu + 1 : 0; if (pokusu > 4) return vypniPoslech(t('Poslech se nedaří udržet.') + ' ' + t('Mezerník a tlačítka fungují dál.')); setTimeout(() => { if (posloucha !== r) return; try { od = Date.now(); r.start(); } catch (e) { vypniPoslech(); } }, 250); };
    posloucha = r; $('stHlas').setAttribute('aria-pressed', 'true'); r.start(); hlidejStart(r);
  }
  $('stHlas').addEventListener('click', async () => {
    if (posloucha) return vypniPoslech(); if (!Rozpoznavac()) return Dialog.info(t('Tenhle prohlížeč povely hlasem neumí. Použijte mezerník, dotyk nebo pedál.'));
    if (!(await Dialog.potvrd(t('Řeč rozpoznává prohlížeč, ne tahle stránka. Zvuk z mikrofonu při tom může posílat na servery svého výrobce, a to po celou dobu, kdy je poslech zapnutý. Zapnout ho?'), { ok: t('Zapnout poslech'), zrus: t('Nechat vypnutý') }))) return zpetKStavu(); if (!otevreny()) return;
    try { pokusu = 0; spust(); zpetKStavu(); } catch (e) { vypniPoslech(t('Poslech se nepodařilo zapnout.') + ' ' + t('Mezerník a tlačítka fungují dál.')); }
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { vypniPoslech(); ticho(); } }); addEventListener('pagehide', () => { vypniPoslech(); ticho(); });

  window.KARETKY_PROFI = { odkaz, sbal, rozbal, vyberDil, pridejDil, nactiSoubor, nactiPlatno, prepocti, get vysl() { return vysl; }, get posloucha() { return !!posloucha; }, get zdroj() { return zdroj; } };   // pro testy
  window.KARETKY_START();
})();
