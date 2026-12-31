/* Další prameny, vývod předků, trénink čtení, dopisy a výlet – kreslení. Funkce stránky dostává z ui.js (KIT), výpočty jsou ve vlastních modulech. */
(window.MATRIKY_NASTROJE = window.MATRIKY_NASTROJE || []).push(kit => {
'use strict';
const { $, esc, obsah, vyber, prepinac, naPrepinac } = kit, M = MATRIKY, D = MATRIKY_DATA, P = MATRIKY_DENIK, R = MATRIKY_PRAMENY, V = MATRIKY_VYVOD, T = MATRIKY_TRENINK, L = MATRIKY_DOPISY;
const nacti = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
let plnoHlaseno = false;
const uloz = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); plnoHlaseno = false; return true; } catch (e) { if (!plnoHlaseno) Dialog.chyba('Úložiště prohlížeče je plné, tahle změna se neuložila.'); plnoHlaseno = true; return false; } };
const archivy = () => Object.entries(D.ARCHIVY).map(([k, a]) => [k, a.nazev]);

/* ================= DALŠÍ PRAMENY ================= */
function prameny() {
  const n = kit.nast;
  obsah.innerHTML = `<h2>Další prameny</h2><p class="uvod">Kam dál, když matriky končí nebo mlčí. Řekněte, co hledáte, a kolem kterého roku.</p>
    <div style="margin-bottom:12px">${prepinac('prOt', Object.entries(R.OTAZKY), n.prOtazka)}</div>
    <div class="radek" style="margin-bottom:6px"><label class="radek tise">Rok <input class="vstup" id="prRok" type="number" min="1500" max="2100" value="${n.prRok || ''}" placeholder="třeba 1880" style="width:110px"></label>
      <label class="radek tise">Archiv <select class="vstup" id="prArch" style="width:auto;max-width:100%">${vyber([['', 'všechny'], ...archivy().filter(([k]) => k !== 'vha' && k !== 'na')], n.prArchiv)}</select></label></div>
    <div id="prSeznam" aria-live="polite"></div><p class="tise">Odkazy jsme zkoušeli ${D.OVERENO_DNE}, výsledek říká štítek. Pravidla a ceny archivů se mění, před cestou je ověřte přímo u nich.</p>`;
  const kresli = () => {
    kit.ulozNast(); const s = R.hledej(n.prOtazka, n.prRok, n.prArchiv), mimo = s.findIndex(p => !p.sedi);
    $('prSeznam').innerHTML = s.map((p, i) => `${i === mimo && i > 0 ? `<h3 style="margin:22px 0 8px" class="tise">Mimo rok ${n.prRok}</h3>` : ''}<details class="pramen${p.sedi ? '' : ' mimo'}" id="pr_${p.id}"${i === 0 && (n.prOtazka || n.prRok) ? ' open' : ''}><summary><span class="pn">${esc(p.nazev)}</span> <small>${p.od === p.do ? p.od : `${p.od}–${p.do}`}</small><span class="pc">${esc(p.co)}</span></summary>
      ${p.orient ? '<p><span class="stav cast">roky orientačně</span> <span class="tise">Údaje jsme nemohli ověřit přímo u archivu.</span></p>' : ''}<p><b>Kde:</b> ${esc(p.kde)}</p><p><b>Jak hledat:</b> ${esc(p.jak)}</p>${p.odkazy.length ? `<ul class="odkazy">${p.odkazy.map(o => kit.odkaz(o[0], o[1], o[2], o[3])).join('')}</ul>` : '<p class="tise">Pro zvolený archiv nemáme přímý odkaz, ptejte se v jeho badatelně.</p>'}
      <div class="radek" style="margin:10px 0"><button class="btn mini" data-pr="${p.id}">Naplánovat do deníku</button>${p.id === 'vojsko' || p.id === 'valka' ? '<button class="btn mini" data-dopis="vojak">Napsat dotaz na vojáka</button>' : ''}</div></details>`).join('');
  };
  naPrepinac('prOt', h => { n.prOtazka = h; kresli(); });
  $('prRok').oninput = e => { const r = +e.target.value; if (!e.target.value) n.prRok = 0; else if (r >= 1500 && r <= 2100) n.prRok = r; else return; kresli(); };
  $('prArch').onchange = e => { n.prArchiv = e.target.value; kresli(); };
  $('prSeznam').onclick = e => {
    const b = e.target.closest('[data-pr]'), c = e.target.closest('[data-dopis]'); if (c) { n.dopis = c.dataset.dopis; return kit.prepni('dopisy'); } if (!b) return;
    const p = R.PRAMENY.find(x => x.id === b.dataset.pr), rok = n.prRok && n.prRok >= p.od && n.prRok <= p.do ? String(n.prRok) : ''; kit.formHledani({ druh: 'J', archiv: n.prArchiv, od: rok, do: rok, pozn: p.nazev });
  };
  kresli();
}

/* ================= VÝVOD PŘEDKŮ (záložka deníku) ================= */
function vyvod(cil) {
  const n = kit.nast, p = kit.projekt, os = P.podleId(p);
  if (!p.osoby.length) { cil.innerHTML = '<div class="deska prazdno"><p>Přidejte první osobu a vývod se začne kreslit sám.</p></div>'; return; }
  // bez volby ten, kdo má nejvíc známých předků
  if (!os.has(n.vyvod)) n.vyvod = p.osoby.map(o => [[...V.sestav(p, o.id, 8).mista.values()].filter(m => m.o).length, o.id]).sort((a, b) => b[0] - a[0])[0][1];
  const v = V.sestav(p, n.vyvod, n.gen), u = V.uplnost(v), uzky = innerWidth < 700, mezer = [...v.mista.values()].filter(m => m.stav === 'mezera').length;
  cil.innerHTML = `<div class="radek" style="margin-bottom:12px"><label class="radek tise">Předci koho <select class="vstup" id="vyKdo" style="width:auto;max-width:min(100%,280px)">${vyber(kit.osobyVolby(p), n.vyvod)}</select></label><label class="radek tise">Generací <select class="vstup" id="vyGen" style="width:auto">${vyber([3, 4, 5, 6].map(x => [x, x]), n.gen)}</select></label>
      <button class="btn mini" id="vyTisk">Vytisknout</button><button class="btn mini" id="vySvg">Uložit obrázek (SVG)</button></div>
    <p class="uplnost">${u.slice(1).map(x => `<span>${V.GENERACE[x.gen]}: <b>${x.zname} z ${x.celkem}</b></span>`).join('')}</p>
    ${uzky ? seznamPredku(v) : `<div class="strom" id="strom">${V.svg(v)}</div>`}
    <p class="tise" style="margin-top:10px">${mezer ? 'Čárkované místo je mezera, klepnutím ji doplníte. ' : ''}Čísla jsou podle Kekuleho: otec má dvojnásobek čísla dítěte, matka o jedno víc. Šipka u čísla znamená, že předci pokračují dál.</p>`;
  $('vyKdo').onchange = e => { n.vyvod = e.target.value; kit.ulozNast(); vyvod(cil); }; $('vyGen').onchange = e => { n.gen = +e.target.value; kit.ulozNast(); vyvod(cil); };
  const nadpis = `Vývod předků: ${P.jmeno(os.get(n.vyvod))}`;
  $('vyTisk').onclick = () => kit.tiskni(`<h1>${esc(nadpis)}</h1><p>${esc(p.nazev)}, stav k ${kit.den(M.naDen(kit.dnes()))}</p>${V.svg(v, true)}<h2>Seznam předků</h2><table><thead><tr><th>Č.</th><th>Kdo</th><th>Jméno</th><th>Narození</th><th>Úmrtí</th></tr></thead><tbody>${[...v.mista.values()].sort((a, b) => a.k - b.k).map(m => `<tr><td>${m.k}</td><td>${esc(V.vztah(m.k))}</td><td>${m.o ? esc(V.popisy(m)[0]) + (m.stav === 'opak' ? `, viz č. ${m.stejny}` : '') : '................................'}</td><td>${m.o ? esc([P.datumText(m.o.nar || m.o.krest), m.o.narMisto].filter(Boolean).join(', ')) : ''}</td><td>${m.o ? esc([P.datumText(m.o.um || m.o.pohreb), m.o.umMisto].filter(Boolean).join(', ')) : ''}</td></tr>`).join('')}</tbody></table>`);
  $('vySvg').onclick = () => kit.stahni(`vyvod_${kit.doSouboru(P.jmeno(os.get(n.vyvod)))}.svg`, '<?xml version="1.0" encoding="UTF-8"?>\n' + V.svg(v, true), 'image/svg+xml');
  const klik = k => { const m = v.mista.get(k); if (!m) return; if (m.o) kit.formOsoba(m.o.id); else doplnRodice(v.mista.get(Math.floor(k / 2)).o, k % 2 ? 'matka' : 'otec'); };
  const plocha = cil.querySelector('#strom,#predci');
  plocha.onclick = e => { const g = e.target.closest('[data-k]'); if (g) klik(+g.dataset.k); };
  plocha.onkeydown = e => { const g = e.target.closest('g[data-k]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); klik(+g.dataset.k); } };
}
function seznamPredku(v) {
  let g = 0; const m = [...v.mista.values()].sort((a, b) => a.k - b.k);
  return `<div id="predci">${m.map(x => { const [a, b] = V.popisy(x), z = x.gen !== g ? `${g ? '</ul>' : ''}<h3>${V.GENERACE[x.gen].replace(/^./, c => c.toUpperCase())}</h3><ul class="predci">` : ''; g = x.gen; return `${z}<li class="m-${x.stav}"><button data-k="${x.k}"><span class="n">${x.k}</span><b>${esc(x.stav === 'mezera' ? 'Doplnit' : a)}</b><small>${esc([V.vztah(x.k), x.stav === 'mezera' ? '' : b].filter(Boolean).join(' · '))}</small></button></li>`; }).join('')}</ul></div>`;
}
function doplnRodice(dite, role) {
  const p = kit.projekt, kan = V.kandidati(p, dite.id, role), pl = role === 'otec' ? 'm' : 'z', nova = () => kit.formOsoba(null, { pohlavi: pl, prijmeni: role === 'otec' ? dite.rodne || dite.prijmeni : '' }, { id: dite.id, role });
  if (!kan.length) return nova();
  const d = kit.okno(`<div class="telo"><h2>${role === 'otec' ? 'Otec' : 'Matka'}: ${esc(P.jmeno(dite))}</h2><label class="pole">Už je v deníku<select class="vstup" id="drKdo">${vyber(kan.map(o => [o.id, `${P.jmeno(o)} ${P.leta(o)}`.trim()]).sort((a, b) => a[1].localeCompare(b[1], 'cs')), '')}</select></label><div class="pata"><button class="btn hlavni" id="drVybrat">Zapsat vybranou osobu</button><button class="btn" id="drNova">Přidat novou osobu</button><button class="btn" data-zavri>Zrušit</button></div></div>`);
  d.querySelector('#drVybrat').onclick = () => { const id = d.querySelector('#drKdo').value; d.close(); kit.zmen(q => { q.osoby.find(o => o.id === dite.id)[role] = id; }); };
  d.querySelector('#drNova').onclick = () => { d.close(); nova(); };
}

/* ================= TRÉNINK ČTENÍ ================= */
const KT = kit.KLIC + '_trenink';
let postup = T.normalizujPostup(nacti(KT)), ukol = null, vysl = null, napoved = 0, vlastni = null, odpovedi = '';
const pismoPro = j => (kit.nast.trPismo !== 'auto' ? kit.nast.trPismo : j === 'de' ? 'kurent' : 'kurziva');
/* text psaný „rukou“: každé slovo má vlastní drobný sklon a posun, pokaždé stejný podle svého pořadí */
function rukopis(text, pismo, seed) {
  const r = T.mulberry(seed || 7), t = kit.tridaPisma(pismo); let i = 0;
  return `<div class="rukopis psane ${t}">${text.split(/(\s+)/).map(w => (/^\s*$/.test(w) ? ' ' : `<span class="sl" data-i="${i++}" style="transform:translateY(${((r() - 0.5) * 3).toFixed(1)}px) rotate(${((r() - 0.5) * 2.4).toFixed(2)}deg) scaleX(${(0.96 + r() * 0.08).toFixed(3)})">${kit.psane(w, pismo)}</span>`)).join('')}</div>`;
}
const otisk = s => { let h = 7; for (const c of s) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; return h; };
async function novyUkol() {
  const n = kit.nast; vysl = null; napoved = 0; odpovedi = '';
  if (n.trUroven === 'moje') {
    vlastni = await MATRIKY_STUL_UI.vyrezy(); if (n.pohled !== 'trenink') return;
    const u = M.K.vyberDalsi(vlastni, postup.srs, Date.now(), Math.random, ukol && ukol.id); ukol = u ? { ...u, obraz: await MATRIKY_STUL_UI.vyrez(u) } : null; if (n.pohled !== 'trenink') return;
  } else ukol = T.dalsi(n.trUroven, n.trJazyk, postup.srs, Date.now(), Math.random, ukol && ukol.id);
  kresliUkol();
}
function trenink() {
  const n = kit.nast; if (!T.UROVNE[n.trUroven] && n.trUroven !== 'moje') n.trUroven = 'casti'; if (!T.JAZYKY[n.trJazyk]) n.trJazyk = 'de'; if (!['auto', 'kurent', 'kurziva'].includes(n.trPismo)) n.trPismo = 'auto';
  obsah.innerHTML = `<h2>Trénink čtení</h2><p class="uvod">Přepište, co vidíte. Písmo je <b>napodobenina rukopisu počítačovým písmem</b> a zápisy jsou smyšlené; skutečné ruce bývají méně pravidelné. Vlastní výřezy z <button class="odk" data-prejdi="stul">pracovního stolu</button> cvičíte na pravém písmu.</p>
    <div class="radek" style="gap:8px 18px;margin-bottom:14px">${prepinac('trUr', [...Object.entries(T.UROVNE), ['moje', 'moje výřezy']], n.trUroven)}<span id="trJazBox"${n.trUroven === 'moje' ? ' hidden' : ''} class="radek">${prepinac('trJaz', Object.entries(T.JAZYKY), n.trJazyk)}<select class="vstup" id="trPis" aria-label="Písmo" style="width:auto;padding:5px 8px;font-size:.8rem">${vyber([['auto', 'písmo jako tehdy'], ['kurent', 'kurent'], ['kurziva', 'kurzíva']], n.trPismo)}</select></span></div>
    <div id="trUkol"></div><div id="trPostup" class="tise" style="margin-top:16px"></div>`;
  naPrepinac('trUr', h => { n.trUroven = h; kit.ulozNast(); $('trJazBox').hidden = h === 'moje'; novyUkol(); }); naPrepinac('trJaz', h => { n.trJazyk = h; kit.ulozNast(); novyUkol(); });
  $('trPis').onchange = e => { n.trPismo = e.target.value; kit.ulozNast(); kresliUkol(true); };
  if (!ukol || (n.trUroven === 'moje') !== !!ukol.obraz) novyUkol(); else kresliUkol(true);
}
function kresliUkol(zachovej) {
  const c = $('trUkol'), n = kit.nast; if (!c) return;
  if (!zachovej) odpovedi = '';
  if (!ukol) { c.innerHTML = '<div class="deska prazdno"><p>Zatím nemáte žádný výřez. Na pracovním stole označte v snímku místo, napište k němu přepis a tady se z něj stane cvičení.</p><button class="btn hlavni" data-prejdi="stul">Otevřít pracovní stůl</button></div>'; postupHtml(); return; }
  const dlouhy = ukol.text.length > 26;
  c.innerHTML = `<div class="kniha" lang="${ukol.jazyk || ''}">${ukol.obraz ? `<div class="rukopis"><img src="${ukol.obraz}" alt="Výřez z vašeho snímku"></div>` : rukopis(ukol.text, pismoPro(ukol.jazyk), otisk(ukol.text))}</div>
    <form id="trForm" style="margin-top:12px"><label class="pole">Váš přepis${dlouhy ? '<textarea class="vstup latka" id="trOdp" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>' : '<input class="vstup latka" id="trOdp" autocomplete="off" autocapitalize="off" spellcheck="false">'}</label>
    <div class="radek" style="margin-top:10px"><button class="btn hlavni" id="trOk">Zkontrolovat</button><button type="button" class="btn" id="trNap">Napovědět slovo</button><button type="button" class="btn" id="trVzdat">Ukázat řešení</button></div></form>${/nn|mm/.test(ukol.text) && !ukol.obraz && pismoPro(ukol.jazyk) === 'kurent' ? '<p class="tise" style="margin:10px 0 0">Čárka nad n nebo m znamená zdvojené písmeno.</p>' : ''}<p class="tise" id="trNapText" aria-live="polite" style="margin-top:10px"></p><div id="trVysl" aria-live="polite"></div>`;
  $('trOdp').value = odpovedi; $('trOdp').oninput = e => { odpovedi = e.target.value; };
  $('trOdp').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (vysl) novyUkol(); else over(); } };
  $('trForm').onsubmit = e => { e.preventDefault(); if (!vysl) over(); };
  $('trNap').onclick = () => { const w = ukol.text.match(/[\p{L}\p{N}]+/gu) || []; napoved = Math.min(w.length, napoved + 1); $('trNapText').textContent = `Začátek: ${w.slice(0, napoved).join(' ')}${napoved < w.length ? ' …' : ''}`; $('trOdp').focus(); };
  $('trVzdat').onclick = () => { if (!vysl) over(true); };
  if (vysl) ukazVysledek(); postupHtml(); if (!zachovej && matchMedia('(pointer:fine)').matches) $('trOdp').focus({ preventScroll: true });
}
function over(vzdat) {
  if (!vzdat && !odpovedi.trim()) return Dialog.info('Nejdřív něco napište, třeba jen část.');
  vysl = T.vyhodnot(odpovedi, ukol.text); vysl.vzdat = !!vzdat;
  // nápověda se nepočítá za znalost: úloha se brzy vrátí
  postup = T.zapocti(postup, ukol, napoved || vzdat ? { ...vysl, procent: Math.min(vysl.procent, vzdat ? 0 : 80), dobre: Math.max(0, vysl.dobre - napoved) } : vysl, Date.now()); uloz(KT, postup); ukazVysledek(); postupHtml();
}
const STAV_SL = { presne: 'správně', diakritika: 'správně, jen jiný pravopis, háčky nebo čárky', skoro: 'skoro', spatne: 'špatně', chybi: 'vynechané', navic: 'navíc' };
function ukazVysledek() {
  const v = vysl, z = T.zameny(v.slova), sk = M.sklon(v.celkem, 'slovo', 'slova', 'slov');
  $('trVysl').innerHTML = `<div class="deska" style="margin-top:6px"><p class="velke" style="margin-top:0">${v.procent === 100 ? 'Všechno správně' : v.vzdat && !v.dobre ? 'Řešení' : `${v.dobre} z ${sk} správně`}</p>
    <p class="odpoved latka">${v.slova.filter(x => x.stav !== 'navic').map(x => `<span class="${x.stav}" title="${STAV_SL[x.stav]}">${esc(x.spravne)}${x.napsane && (x.stav === 'skoro' || x.stav === 'spatne') ? ` <small>(vy: ${esc(x.napsane)})</small>` : ''}</span>`).join(' ')}</p>
    ${ukol.cs ? `<p>Česky: ${esc(ukol.cs)}</p>` : ''}${z.length ? `<p class="tise">Zaměněná písmena: ${[...new Set(z.map(x => x[0] + ' za ' + x[1]))].slice(0, 6).map(esc).join(', ')}</p>` : ''}
    <button class="btn hlavni" id="trDal">Další úloha</button></div>`;
  $('trOk').disabled = $('trNap').disabled = $('trVzdat').disabled = true; $('trDal').onclick = novyUkol;
}
function postupHtml() {
  const n = kit.nast, c = $('trPostup'), s = n.trUroven === 'zapisy' ? null : M.K.prehled(n.trUroven === 'moje' ? vlastni || [] : T.seznam(n.trUroven, n.trJazyk), postup.srs, Date.now()), z = T.casteZameny(postup, 4); if (!c) return;
  c.innerHTML = `${postup.uloh ? `<p>Zatím ${M.sklon(postup.uloh, 'úloha', 'úlohy', 'úloh')}, správně ${postup.slov ? Math.round(100 * postup.dobre / postup.slov) : 0} % slov.${s && s.celkem ? ` V této sadě umíte ${s.umim} z ${s.celkem}.` : ''}${z.length ? ` Nejčastěji si pletete: ${z.map(x => `${esc(x.spravne)} a ${esc(x.napsane)} (${x.pocet}×)`).join(', ')}.` : ''}</p>` : ''}
    <div class="radek"><button class="btn mini" id="trList">Vytisknout cvičný list</button>${postup.uloh ? '<button class="btn mini" id="trNul">Vynulovat postup</button>' : ''}<span>Celou abecedu a psaní cvičí <a href="kurent.html">Čtení kurentu</a>.</span></div>`;
  $('trList').onclick = cvicnyList; if ($('trNul')) $('trNul').onclick = async () => { if (await Dialog.potvrd('Smazat dosavadní výsledky tréninku?')) { postup = T.PRAZDNY(); uloz(KT, postup); postupHtml(); } };
}
function cvicnyList() {
  const n = kit.nast, u = []; let i = 0, p = null; const r = T.mulberry(Date.now() & 0xffffff), ur = n.trUroven === 'moje' ? 'casti' : n.trUroven, max = ur === 'slova' ? 14 : ur === 'casti' ? 9 : 6;
  while (u.length < max && i++ < 200) { p = T.dalsi(ur, n.trJazyk, { karty: {} }, 0, r, p && p.id); if (!u.some(x => x.text === p.text)) u.push(p); }
  kit.tiskni(`<h1>Čtení starého písma: ${T.JAZYKY[n.trJazyk]}</h1><p>Napodobenina rukopisu počítačovým písmem, zápisy jsou smyšlené. Přepište na linku, řešení je na poslední straně.</p>${u.map((x, k) => `<div class="cvik">${k + 1}. ${rukopis(x.text, pismoPro(x.jazyk), otisk(x.text))}<div class="linka"></div></div>`).join('')}<div class="strana"></div><h2>Řešení</h2><ol>${u.map(x => `<li>${esc(x.text)}${x.cs ? `<br><i>${esc(x.cs)}</i>` : ''}</li>`).join('')}</ol>`);
}

/* ================= ŽÁDOSTI A DOPISY ================= */
const psani = {};   // vyplněné údaje drží jen otevřená stránka, nikam se neukládají
function dopisy() {
  const n = kit.nast; if (!L.DOPISY[n.dopis] && n.dopis !== 'rodina') n.dopis = 'archiv'; if (!L.UDALOSTI[n.dopisUd]) n.dopisUd = 'N';
  obsah.innerHTML = `<h2>Žádosti a dopisy</h2><p class="uvod">Vyberte, komu píšete, doplňte údaje a list vytiskněte nebo zkopírujte do e-mailu. Žádost matričnímu úřadu je v záložce <button class="odk" data-prejdi="lhuty">Lhůty</button>.</p>
    <div style="margin-bottom:14px">${prepinac('doTyp', [...Object.entries(L.DOPISY).map(([k, d]) => [k, d.nazev]), ['rodina', 'Otázky pro příbuzné']], n.dopis)}</div><div id="doTelo"></div>`;
  naPrepinac('doTyp', h => { n.dopis = h; kit.ulozNast(); telo(); });
  const telo = () => {
    if (n.dopis === 'rodina') {
      $('doTelo').innerHTML = `<p>Rozdejte rodině dřív, než pojedete do archivu. Bez jmen a míst z domova se hledá naslepo.</p><div class="radek" style="margin-bottom:12px"><button class="btn hlavni" id="doTisk">Vytisknout</button></div><div class="list" id="doText">${L.dotaznik()}</div>`;
      $('doTisk').onclick = () => kit.tiskni(L.dotaznik()); return;
    }
    const d = L.DOPISY[n.dopis], pole = [...d.pole, ...['jmeno', 'naroz', 'adresa', 'kontakt'].filter(k => k !== 'naroz' || n.dopis === 'moc').filter(k => k !== 'kontakt' || !d.bezAdresata)], os = kit.projekt.osoby.length && kit.projekt.id !== 'ukazka';
    $('doTelo').innerHTML = `<p>${esc(d.kdy)}</p><div class="dva"><form class="mriz" id="doForm" autocomplete="off">
      ${os && d.pole.includes('osoba') ? `<label class="pole" style="grid-column:1/-1">Předvyplnit z deníku<select class="vstup" id="doOs">${vyber([['', '–'], ...kit.osobyVolby(kit.projekt)], '')}</select></label>` : ''}
      ${d.pole.includes('adresat') ? `<label class="pole" style="grid-column:1/-1">Archiv nebo úřad ze seznamu<select class="vstup" id="doArch">${vyber([['', d.adresat ? d.adresat : '–'], ...archivy().filter(([k]) => k !== 'vha')], '')}</select></label>` : ''}
      ${d.udalost ? `<label class="pole">Zápis o<select class="vstup" id="doUd">${vyber(Object.entries(D.TYPY).map(([k, t]) => [k, t[2].toLowerCase()]), n.dopisUd)}</select></label>` : ''}
      ${pole.map(k => `<label class="pole"${['adresat', 'zmocnenec', 'kniha'].includes(k) ? ' style="grid-column:1/-1"' : ''}>${esc(L.POLE[k][0])}${['adresat', 'zmocnenec'].includes(k) ? `<textarea class="vstup" name="${k}" rows="2">${esc(psani[k] || '')}</textarea>` : `<input class="vstup" name="${k}" value="${esc(psani[k] || '')}" placeholder="${esc(L.POLE[k][1])}">`}</label>`).join('')}</form>
      <div><div class="list" id="doText"></div><p class="tise" style="margin-top:8px">Údaje se nikam neukládají ani neposílají, zmizí se zavřením stránky.${n.dopis === 'moc' ? ' Podpis na plné moci musí být úředně ověřený, třeba na Czech POINTu.' : ''}</p>
      <div class="radek"><button class="btn hlavni" id="doTisk">Vytisknout</button><button class="btn" id="doKopie">Zkopírovat text</button></div>${d.preklad ? `<details><summary>Co v dopise stojí česky</summary><p style="margin-top:8px">${esc(d.preklad)}</p></details>` : ''}</div></div>`;
    const kresli = () => { $('doText').innerHTML = L.dopis(n.dopis, psani, n.dopisUd); };
    $('doForm').onsubmit = e => e.preventDefault(); $('doForm').oninput = e => { if (e.target.name) { psani[e.target.name] = e.target.value; kresli(); } };
    const dosad = o => { for (const [k, v] of Object.entries(o)) { if (!v) continue; psani[k] = v; const i = $('doForm').elements[k]; if (i) i.value = v; } kresli(); };
    if ($('doUd')) $('doUd').onchange = e => { n.dopisUd = e.target.value; kit.ulozNast(); if ($('doOs') && $('doOs').value) zOsoby(); else kresli(); };
    if ($('doArch')) $('doArch').onchange = e => { if (e.target.value) dosad({ adresat: D.ARCHIVY[e.target.value].nazev }); };
    const zOsoby = () => {
      const o = kit.projekt.osoby.find(x => x.id === $('doOs').value); if (!o) return; const u = d.udalost ? n.dopisUd : 'N', s = u === 'O' && kit.projekt.snatky.find(x => x.a === o.id || x.b === o.id), jm = P.jmeno(o) + (o.rodne ? `, roz. ${o.rodne}` : '');
      const druhy = s && kit.projekt.osoby.find(x => x.id === (s.a === o.id ? s.b : s.a)); dosad(u === 'O' ? { osoba: jm + (druhy ? ` a ${P.jmeno(druhy)}` : ''), kdy: s ? P.datumText(s.datum) : '', misto: s ? s.misto : '' } : u === 'Z' ? { osoba: jm, kdy: P.datumText(o.um || o.pohreb), misto: o.umMisto } : { osoba: jm, kdy: P.datumText(o.nar || o.krest), misto: o.narMisto });
    };
    if ($('doOs')) $('doOs').onchange = zOsoby;
    $('doTisk').onclick = () => kit.tiskni($('doText').innerHTML); $('doKopie').onclick = () => kit.kopiruj($('doText').innerText); kresli();
  };
  telo();
}

/* ================= VÝLET DO ARCHIVU ================= */
const KV = kit.KLIC + '_vylet';
let vyletKresli = null;
function vylet() {
  const x = L.normalizujVylet(nacti(KV)), p = kit.projekt, os = P.podleId(p), pocty = a => L.planVyletu(p, a).sem.length;
  if (!x.archiv) x.archiv = Object.keys(D.ARCHIVY).sort((a, b) => pocty(b) - pocty(a))[0];
  const ulozit = () => uloz(KV, x), a = D.ARCHIVY[x.archiv], { sem, bez } = L.planVyletu(p, x.archiv);
  const polozka = (id, html) => `<li><label><input type="checkbox" data-h="${esc(id)}"${x.hotovo[id] ? ' checked' : ''}><span>${html}</span></label></li>`;
  const radek = h => `<b>${esc(P.DRUHY[h.druh])}${h.od ? ` ${esc([...new Set([h.od, h.do].filter(Boolean))].join('–'))}` : ''}</b>${h.osoba ? `, ${esc(P.jmeno(os.get(h.osoba)))}` : ''}<small>${esc([P.citace(h), h.pozn].filter(Boolean).join(' '))}</small>`;
  const dopl = (od, n) => `${od}${n ? ' ' + n : ''}`;
  obsah.innerHTML = `<h2>Výlet do archivu</h2><p class="uvod">Vypíše, co máte v deníku „${esc(p.nazev)}“ naplánované pro jeden archiv, a přidá, na co se zapomíná.</p>
    <div class="radek" style="margin-bottom:14px"><label class="radek tise">Archiv <select class="vstup" id="vyA" style="width:auto;max-width:min(100%,360px)">${vyber(archivy().map(([k, t]) => [k, dopl(t, pocty(k) ? `(${pocty(k)})` : '')]), x.archiv)}</select></label><label class="radek tise">Kdy <input class="vstup" type="date" id="vyD" value="${esc(x.den)}" style="width:auto"></label><button class="btn hlavni" id="vyT">Vytisknout</button></div>
    <div class="dva"><div><h3>Co vyhledat</h3>${sem.length ? `<ul class="seznam">${sem.map(h => polozka(h.id, radek(h))).join('')}</ul>` : `<div class="zprava">Pro tento archiv zatím nemáte nic v plánu. Naplánujte hledání v deníku nebo tady přidejte vlastní bod.</div>`}
      ${bez.length ? `<details${sem.length ? '' : ' open'}><summary>Bez určeného archivu (${bez.length})</summary><ul class="nalez" style="margin-top:8px">${bez.map(h => `<li><div class="txt2">${radek(h)}</div><div class="akce"><button class="btn mini" data-sem="${esc(h.id)}">Patří sem</button></div></li>`).join('')}</ul></details>` : ''}
      <h3 style="margin-top:18px">Vlastní body</h3><ul class="seznam" id="vyVl">${x.vlastni.map(v => polozka(v.id, esc(v.t))).join('')}</ul><form class="radek" id="vyF"><input class="vstup" id="vyN" placeholder="Opsat náhrobek na hřbitově" aria-label="Nový bod" maxlength="300" style="flex:1 1 200px;width:auto"><button class="btn">Přidat</button>${x.vlastni.some(v => x.hotovo[v.id]) ? '<button type="button" class="btn" id="vyU">Smazat hotové</button>' : ''}</form>
      <div class="radek" style="margin-top:16px"><button class="btn" id="vyO">Napsat objednávku do badatelny</button><button class="btn" data-pohled2="denik">Otevřít deník</button></div></div>
    <div>${Object.entries(L.ODDILY).map(([o, t]) => `<h3>${t}</h3><ul class="seznam">${L.KROKY.map((k, i) => [k, i]).filter(([k]) => k[0] === o).map(([k, i]) => polozka('k' + i, esc(k[1]))).join('')}</ul>`).join('')}
      <div class="zprava"><p><b>${esc(a.nazev)}</b><br>${esc(a.tip)}</p><p><a href="${esc(a.web[0])}" target="_blank" rel="noopener">Web archivu</a></p></div>
      <label class="pole">Poznámky k cestě<textarea class="vstup" id="vyP" rows="3">${esc(x.pozn)}</textarea></label></div></div>`;
  vyletKresli = () => { if (kit.nast.pohled === 'vylet') vylet(); };
  $('vyA').onchange = e => { x.archiv = e.target.value; ulozit(); vylet(); }; $('vyD').onchange = e => { x.den = e.target.value; ulozit(); }; $('vyP').oninput = e => { x.pozn = e.target.value; ulozit(); };
  obsah.querySelectorAll('.seznam').forEach(s => { s.onchange = e => { const h = e.target.dataset.h; if (e.target.checked) x.hotovo[h] = true; else delete x.hotovo[h]; ulozit(); if (s.id === 'vyVl') vylet(); }; });
  $('vyF').onsubmit = e => { e.preventDefault(); const t = $('vyN').value.trim(); if (!t) return; x.vlastni.push({ id: 'v' + Date.now().toString(36), t }); ulozit(); vylet(); $('vyN').focus(); };
  if ($('vyU')) $('vyU').onclick = () => { x.vlastni = x.vlastni.filter(v => { if (!x.hotovo[v.id]) return true; delete x.hotovo[v.id]; return false; }); ulozit(); vylet(); };
  obsah.querySelectorAll('[data-sem]').forEach(b => { b.onclick = () => { kit.zmen(q => { q.hledani.find(h => h.id === b.dataset.sem).archiv = x.archiv; }); vylet(); }; });
  obsah.querySelector('[data-pohled2]').onclick = () => { kit.nast.cast = 'hledani'; kit.prepni('denik'); };
  $('vyO').onclick = () => { psani.adresat = a.nazev; psani.kniha = sem.map(h => P.citace(h).replace(a.nazev + ', ', '').replace(/\.$/, '')).join('; ') || psani.kniha || ''; if (x.den) psani.den = kit.den(M.naDen(x.den)); kit.nast.dopis = 'objednavka'; kit.prepni('dopisy'); };
  const ctv = '<span style="display:inline-block;width:3.4mm;height:3.4mm;border:.3mm solid #333;margin-right:2mm;vertical-align:-.3mm"></span>', li = (id, h) => `<li>${x.hotovo[id] ? '✓ ' : ctv}${h}</li>`;
  $('vyT').onclick = () => kit.tiskni(`<h1>${esc(a.nazev)}</h1><p>${x.den ? `Návštěva ${kit.den(M.naDen(x.den))}. ` : ''}Deník: ${esc(p.nazev)}</p><h2>Co vyhledat</h2><ul style="list-style:none;padding:0">${sem.map(h => li(h.id, radek(h).replace('<small>', '<br><small>') + '<div style="border-bottom:.3mm solid #999;height:8mm"></div>')).join('')}${x.vlastni.map(v => li(v.id, esc(v.t))).join('')}${sem.length + x.vlastni.length ? '' : '<li>zatím nic</li>'}</ul>${Object.entries(L.ODDILY).map(([o, t]) => `<h2>${t}</h2><ul style="list-style:none;padding:0">${L.KROKY.map((k, i) => [k, i]).filter(([k]) => k[0] === o).map(([k, i]) => li('k' + i, esc(k[1]))).join('')}</ul>`).join('')}${x.pozn ? `<h2>Poznámky</h2><p>${esc(x.pozn).replace(/\n/g, '<br>')}</p>` : ''}`);
}
// druhá karta změnila postup tréninku nebo seznam na výlet → převzít, ať ho tahle nepřepíše starým stavem
addEventListener('storage', e => {
  if (e.key === KT) { postup = T.normalizujPostup(nacti(KT)); if (kit.nast.pohled === 'trenink') postupHtml(); }
  else if (e.key === KV && vyletKresli) vyletKresli();
});
window.MATRIKY_NASTROJE_UI = { get ukol() { return ukol; }, get postup() { return postup; } };
return { prameny, vyvod, trenink, dopisy, vylet, akce: {} };
});
