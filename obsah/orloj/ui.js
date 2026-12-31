/* ============================================================
   orloj/ui.js – ovládání stránky Pražský orloj.
   Čas drží `ms` (UTC). Vrstvy jsou předkreslená plátna (kresba.js) a každý snímek se jen otočí podle poloh z jádra.
   Úložiště: webapp_orloj { chod, sirka, zvuk, hodina, okamziky, kviz }. Odkaz na okamžik: #t=2024-06-21T12:00&n=Název
   ============================================================ */
(function () {
'use strict';
const O = window.ORLOJ, K = window.ORLOJ_KRESBA, F = window.ORLOJ_FIGURY, Z = window.ORLOJ_ZVUK, D = window.ORLOJ_DATA;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const t = (s, p) => (window.I18N ? I18N.t(s, p) : p ? s.replace(/\{(\w+)\}/g, (c, j) => p[j] ?? c) : s);
const cestina = () => !window.I18N || I18N.jazyk === 'cs', locale = () => (window.I18N && I18N.locale) || 'cs-CZ';
const el = (z, trida, text) => { const e = document.createElement(z); if (trida) e.className = trida; if (text != null) e.textContent = text; return e; };
const dvoj = n => String(n).padStart(2, '0'), klid = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- uložené nastavení ---------- */
const KLIC = 'webapp_orloj';
let ulozene = {}; try { ulozene = JSON.parse(localStorage.getItem(KLIC) || '{}') || {}; } catch { /* poškozený zápis – začít znovu */ }
const nast = { chod: ulozene.chod === 'nebe' ? 'nebe' : 'stroj', sirka: ulozene.sirka >= 25 && ulozene.sirka <= 65 ? +ulozene.sirka : O.SIRKA, zvuk: ulozene.zvuk !== false, hodina: ulozene.hodina !== false,
  okamziky: (Array.isArray(ulozene.okamziky) ? ulozene.okamziky : []).filter(o => o && typeof o.nazev === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(o.cas)), kviz: +ulozene.kviz || 0 };
function uloz() { try { localStorage.setItem(KLIC, JSON.stringify(nast)); } catch { typeof Dialog !== 'undefined' && Dialog.chyba(t('Nastavení se nepodařilo uložit, úložiště prohlížeče je plné.')); } }

/* ---------- čas ---------- */
let ms = Date.now(), ted = true, beh = null, pohled = 'orloj', stav = null, videt = null, tween = null, predchoziHodina = Math.floor(ms / 3600000);
const volby = () => ({ chod: nast.chod, sirka: nast.sirka });
const naText = m => { const p = O.praha(m); return `${String(p.r).padStart(4, '0')}-${dvoj(p.m)}-${dvoj(p.d)}T${dvoj(p.h)}:${dvoj(p.min)}`; };
function zTextu(s) { const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(s || ''); if (!m || +m[1] < 1000 || +m[1] > 2999 || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31 || +m[4] > 23 || +m[5] > 59) return null; const v = O.zPrahy(...m.slice(1).map(Number)); return isFinite(v) ? v : null; }
const uhelRoku = m => { const p = O.praha(m); return (O.denRoku(p) + (p.h + p.min / 60) / 24) / (O.prestupny(p.r) ? 366 : 365) * 360; };
const polohy = m => { const s = O.stav(m, volby()); return { Hs: s.Hs, LST: s.LST, Hm: s.Hm, H0: s.H0, el: s.el, kal: uhelRoku(m) }; };
const UHLY = ['Hs', 'LST', 'Hm', 'H0', 'el', 'kal'];
const mezi = (a, b, k) => { const v = {}; for (const u of UHLY) v[u] = O.n360(a[u] + O.n180(b[u] - a[u]) * k); return v; };

/* ---------- plátna ---------- */
const orloj = $('#orloj'), scena = $('#scena'), kal = $('#kal'), vrstvy = {}; for (const v of $$('.vrstva')) vrstvy[v.dataset.kolo ? 'kolo_' + v.dataset.kolo : v.dataset.v] = v;
const plat = v => vrstvy[v].querySelector('canvas'), S_EL = $('#slunceZnak'), M_EL = $('#mesicKoule');
let W = 0, rozmer = 0, nakresleno = {}, faze = null, pismoOk = false;                          // číslice až s písmem, jinak by probleskly náhradní
{ // plocha pro uchopení zvěrokruhu
  const A = K.kruznice(1.5), B = K.kruznice(K.BETA - 1.5), k = q => `M${q.x - q.r} ${q.y}a${q.r} ${q.r} 0 1 0 ${2 * q.r} 0a${q.r} ${q.r} 0 1 0 ${-2 * q.r} 0Z`; $('#uchytZv path').setAttribute('d', k(A) + k(B));
}
const vyskaListy = () => $('.lista').offsetHeight;
function velikost() {
  document.documentElement.style.setProperty('--vyska-listy', vyskaListy() + 'px');
  const sirka = $('#hlavni').clientWidth, uzke = innerWidth <= 900, volna = uzke ? sirka - 16 : sirka - 370 - 40, vyska = innerHeight - vyskaListy() - 26 - (parseFloat(getComputedStyle(document.body).paddingBottom) || 0);
  W = Math.max(260, Math.floor(Math.min(volna, uzke ? 640 : 1300, uzke ? 9999 : Math.max(420, vyska) / 1.22))); orloj.style.setProperty('--w', W + 'px');
  $('#kalObal').style.setProperty('--kal', Math.max(260, Math.floor(Math.min(volna, uzke ? 640 : Math.max(420, vyska) - 24))) + 'px');
  const N = Math.min(1800, Math.round(W * .96 * Math.min(3, devicePixelRatio || 1) / 40) * 40); if (Math.abs(N - rozmer) > 39) { rozmer = N; nakresleno = {}; }
  kresliVrstvy(); ukaz(videt || polohy(ms));
}
function kresliVrstvy() {
  const N = rozmer, jednou = (k, f) => { if (nakresleno[k] !== N) { nakresleno[k] = N; f(); } }; if (!pismoOk) return;
  if (pohled === 'kalendar') { kresliKalendar(); return; }
  if (pohled === 'clanek') return;
  jednou('pruceli', () => K.pruceli($('#plPruceli'), Math.round(N / .96)));
  if (nakresleno.desky !== N + '/' + nast.sirka) { nakresleno.desky = N + '/' + nast.sirka; K.deska(plat('deska'), N, nast.sirka); }
  jednou('cesky', () => K.cesky(plat('cesky'), N)); jednou('zverokruh', () => K.zverokruh(plat('zverokruh'), N)); jednou('mesic', () => K.ruckaMesice(plat('mesic'), N)); jednou('slunce', () => { K.ruckaSlunce(plat('slunce'), N); K.znakSlunce(S_EL, Math.round(N * .09)); faze = null; });
  if (pohled === 'rozlozit') jednou('kola', () => { K.kolo(plat('kolo_zverokruh'), N, O.KOLA.zverokruh, '#5f9a86', '#10251f'); K.kolo(plat('kolo_slunce'), N, O.KOLA.slunce, '#d9ae4e', '#4a3208'); K.kolo(plat('kolo_mesic'), N, O.KOLA.mesic, '#a9b7c4', '#26303a'); });
}
function kresliKalendar() { const N = Math.min(1700, Math.round(kal.clientWidth * Math.min(3, devicePixelRatio || 1))), rok = O.praha(ms).r; if (!N) return; const klic = N + '/' + rok; if (nakresleno.kal !== klic) { nakresleno.kal = klic; K.kalendar(kal, N, rok); } }

/* ---------- vykreslení poloh ---------- */
const JED = () => W * .96 / 2 / K.OKRAJ;
function ukaz(p) {
  videt = p; if (pohled === 'kalendar') { kal.style.transform = `rotate(${-p.kal}deg)`; return; }
  const e = 23.44, rot = (v, u) => { vrstvy[v].style.transform = `rotate(${u.toFixed(3)}deg)`; }, J = JED(), pos = (k, ra) => { k.style.transform = `translateY(${(-K.polomerEkliptiky(ra, e) * J).toFixed(2)}px)`; };
  rot('cesky', p.H0); rot('zverokruh', p.LST); rot('mesic', p.Hm); rot('slunce', p.Hs); pos(S_EL, p.LST - p.Hs); pos(M_EL, p.LST - p.Hm);
  if (pohled === 'rozlozit') { rot('kolo_zverokruh', p.LST); rot('kolo_slunce', p.Hs); rot('kolo_mesic', p.Hm); }
  if (faze == null || Math.abs(O.n180(faze - p.el)) > 1.5) { faze = p.el; K.mesicKoule(M_EL, Math.max(40, Math.round(rozmer * .07)), p.el); }
}
function jdi(novy, doba = 900) {                                                                 // plynulý přechod nejkratší cestou
  ms = novy; const cil = polohy(ms); predchoziHodina = Math.floor(ms / 3600000); if (klid() || !videt || !doba) { tween = null; ukaz(cil); } else { tween = { z: videt, cil, od: performance.now(), doba }; spust(); } odecet(true); if (pohled === 'kalendar') kresliKalendar();
}
function nastavCas(novy, doba) { ted = false; zastav(); jdi(novy, doba); }
function zastav() { beh = null; tlacitka(); }
function naTed() { ted = true; beh = null; jdi(Date.now()); tlacitka(); }

let bezi = false, posledni = 0, odectenoV = 0;
function spust() { if (!bezi) { bezi = true; posledni = performance.now(); requestAnimationFrame(snimek); } }
function snimek(cas) {
  const dt = Math.min(100, cas - posledni) / 1000; posledni = cas; bezi = false;
  if (tween) { const k = Math.min(1, (cas - tween.od) / tween.doba), h = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; ukaz(mezi(tween.z, tween.cil, h)); if (k >= 1) tween = null; spust(); return; }
  if (beh) {
    if (ms > MAX_MS) { zastav(); return; }
    if (beh.dny) { beh.zbytek += dt * beh.dny; const cele = Math.floor(beh.zbytek); if (cele) { ms += cele * O.DEN; beh.zbytek -= cele; } ukaz(mezi(polohy(ms), polohy(ms + O.DEN), beh.zbytek)); } else { ms += dt * 1000 * beh.krat; ukaz(polohy(ms)); }
    if (pohled === 'kalendar') kresliKalendar(); if (cas - odectenoV > 140) { odectenoV = cas; odecet(); } spust();
  }
}
const MAX_MS = Date.UTC(2999, 11, 30);
setInterval(() => {
  if (!ted || document.hidden || pohled === 'kviz') return; const h = Math.floor(Date.now() / 3600000), novaHodina = h !== predchoziHodina; ms = Date.now(); if (!tween) { ukaz(polohy(ms)); odecet(); }
  if (novaHodina) { predchoziHodina = h; if (nast.hodina && pohled === 'orloj' && !$('#plakatDlg').open) predstaveni(); }
}, 1000);
document.addEventListener('visibilitychange', () => { if (document.hidden) konecPredstaveni(); else if (ted && pohled !== 'kviz') jdi(Date.now(), 500); });

/* ---------- odečet v panelu ---------- */
const radky = {};
for (const r of D.RADKY) {
  const obal = el('div'), b = el('button', 'radek'), h = el('span', 'h'), v = el('div', 'vyklad'); b.append(el('span', '', r.ikona), el('span', 'n', t(r.nazev)), h); b.setAttribute('aria-expanded', 'false'); v.hidden = true; v.append(el('p', '', t(r.text))); const dopl = el('p', 'tlumeny'); v.append(dopl);
  b.onclick = () => otevriRadek(r.id === otevreny ? null : r.id); obal.append(b, v); $('#radky').append(obal); radky[r.id] = { r, b, h, v, dopl };
}
let otevreny = null, pruvodce = -1;
function zvyrazni(v) { if (v) scena.dataset.zvyr = v; else delete scena.dataset.zvyr; }
function otevriRadek(id, zPruvodce) {
  otevreny = id; if (!zPruvodce && pruvodce >= 0) { pruvodce = -1; $('#krokovani').hidden = true; }
  for (const [k, x] of Object.entries(radky)) { const je = k === id; x.b.setAttribute('aria-expanded', je); x.v.hidden = !je; } zvyrazni(id && radky[id].r.vrstva);
}
function krok(i) {
  pruvodce = i; if (i < 0 || i >= D.RADKY.length) { pruvodce = -1; $('#krokovani').hidden = true; otevriRadek(null); return; }
  otevriRadek(D.RADKY[i].id, true); $('#krokovani').hidden = false; $('#kolikaty').textContent = `${i + 1} / ${D.RADKY.length}`; $('#kZpet').disabled = !i; $('#kDal span').textContent = i === D.RADKY.length - 1 ? t('Hotovo') : t('Další'); radky[D.RADKY[i].id].b.scrollIntoView({ block: 'nearest' });
}
$('#tlPruvodce').onclick = () => krok(0); $('#kZpet').onclick = () => krok(pruvodce - 1); $('#kDal').onclick = () => krok(pruvodce + 1);
const PASY = { den: 'Den', svitani: 'Svítání', soumrak: 'Soumrak', noc: 'Noc' };
const znam = (i, st) => `${t(O.ZNAMENI[i])} ${st}°`;
const zapis = (e, s) => { if (e.textContent !== s) e.textContent = s; };
const datumText = (m, v) => { const p = O.praha(m), d = new Date(Date.UTC(2000, 0, 1)); d.setUTCFullYear(p.r, p.m - 1, p.d); return new Intl.DateTimeFormat(locale(), { timeZone: 'UTC', ...v }).format(d); };
const casText = m => { const p = O.praha(m); return `${p.h}:${dvoj(p.min)}`; };
const svatek = p => (cestina() ? D.KALENDAR[p.m - 1][p.d - 1] : '');
const letni = p => p.posun >= 90;
let srovV = 0;
function odecet(hned) {
  stav = O.stav(ms, volby()); const s = stav, p = s.praha, pole = $('#cas'); if (document.activeElement !== pole || hned) { const x = naText(ms); if (pole.value !== x) pole.value = x; }
  zapis($('#velkyCas'), ted ? `${p.h}:${dvoj(p.min)}:${dvoj(p.s)}` : `${p.h}:${dvoj(p.min)}`); zapis($('#velkeDatum'), datumText(ms, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })); zapis($('#podDatem'), [svatek(p), letni(p) ? t('letní čas') : ''].filter(Boolean).join(' · '));
  if (pohled === 'kviz') return;
  const h = (k, x) => zapis(radky[k].h, x), d = (k, x) => zapis(radky[k].dopl, x);
  h('rimsky', O.cas(s.rimsky)); d('rimsky', s.chod === 'nebe' ? t('Při chodu podle oblohy ukazuje pravý sluneční čas. Od hodinek se liší až o čtvrt hodiny.') : letni(p) ? t('Právě platí letní čas, hodinky ukazují {cas}.', { cas: `${p.h}:${dvoj(p.min)}` }) : '');
  h('cesky', t('{n}. hodina', { n: Math.floor(s.cesky) + 1 })); d('cesky', t('Ruka stojí na {cas}, do západu zbývá {zbyva}.', { cas: O.cas(s.cesky), zbyva: O.cas(24 - s.cesky) }));
  h('planetni', s.planetni ? `${t('{n}. hodina', { n: s.planetni.hodina })} · ${t(s.planetni.planeta)}` : t('až po východu')); d('planetni', s.planetni ? t('Dnes trvá jedna taková hodina {n} minut.', { n: Math.round(s.planetni.delka) }) : t('V noci orloj planetní hodiny neukazuje.'));
  h('pas', t(PASY[s.pas])); d('pas', s.H0 > 0 && s.H0 < 180 ? t('Podle orloje Slunce vychází v {v} a zapadá v {z} středoevropského času.', { v: O.cas(s.vychodCiselnik), z: O.cas(s.zapadCiselnik) }) : t('V tento den tu Slunce obzor vůbec nepřejde.'));
  h('znameni', znam(s.znameniS, s.stupenS)); h('mesic', t(s.faze)); d('mesic', `${t('Stáří {n} dní', { n: Math.floor(s.stari) })} · ${znam(s.znameniM, s.stupenM)} · ${s.vyskaM >= 0 ? t('nad obzorem') : t('pod obzorem')}`); h('hvezdny', O.cas(s.hvezdny));
  scena.setAttribute('aria-label', t('Orloj ukazuje {cas}', { cas: O.cas(s.rimsky) }));
  if (pohled === 'kalendar') kalUdaje(p);
  if ($('#srovnani').open && (hned || performance.now() - srovV > 900)) { srovV = performance.now(); srovnani(s); }
}
function radekTab(tab, ...b) { const r = el('tr'); b.forEach((x, i) => r.append(el(i ? 'td' : 'th', '', x))); tab.append(r); }
function srovnani(s) {
  const n = O.stav(ms, { chod: 'nebe', sirka: nast.sirka }), v = O.sluncePraha(ms, nast.sirka), T = $('#srovTelo'), posun = s.praha.posun / 60 - 1, o = O.stav(ms, { chod: 'stroj', sirka: nast.sirka }); T.textContent = '';
  radekTab(T, t('Východ Slunce'), o.H0 > 0 && o.H0 < 180 ? O.cas(o.vychodCiselnik + posun) : '–', v.vychod ? casText(v.vychod) : '–'); radekTab(T, t('Slunce na jihu'), O.cas(12 + posun), casText(v.poledne)); radekTab(T, t('Západ Slunce'), o.H0 > 0 && o.H0 < 180 ? O.cas(o.zapadCiselnik + posun) : '–', v.zapad ? casText(v.zapad) : '–');
  radekTab(T, t('Slunce'), znam(o.znameniS, o.stupenS), znam(n.znameniS, n.stupenS)); radekTab(T, t('Měsíc'), znam(o.znameniM, o.stupenM), znam(n.znameniM, n.stupenM)); radekTab(T, t('Osvětlená část Měsíce'), Math.round(o.osvetleni * 100) + ' %', Math.round(n.osvetleni * 100) + ' %');
}
$('#srovnani').ontoggle = () => stav && srovnani(stav);
function kalUdaje(p) {
  const dni = O.prestupny(p.r) ? 366 : 365, i = O.denRoku(p) + 1, U = $('#kalUdaje'), klic = [p.r, i].join(); if (U.dataset.k === klic) return; U.dataset.k = klic; U.textContent = ''; U.append(el('div', 'velke', datumText(ms, { day: 'numeric', month: 'long' })));
  const s = svatek(p); if (s) U.append(el('div', '', s)); U.append(el('p', 'tlumeny', t('{n}. den roku, do konce roku zbývá {z}', { n: i, z: dni - i })));
}
$$('[data-dny]').forEach(b => { b.onclick = () => posunDny(+b.dataset.dny); });
function posunDny(n) { const p = O.praha(ms); nastavCas(O.zPrahy(p.r, p.m, p.d + n, p.h, p.min), 500); }

/* ---------- pohledy ---------- */
function prepni(co) {
  if (co === pohled) return; konecPredstaveni(); const byl = pohled; pohled = co; beh = null; $('#hlavni').dataset.pohled = co; otevriRadek(null);
  const orl = co === 'orloj' || co === 'rozlozit' || co === 'kviz'; $('#jeviste').hidden = $('#panel').hidden = co === 'clanek'; $('#clanek').hidden = co !== 'clanek'; orloj.hidden = !orl; $('#kalObal').hidden = co !== 'kalendar'; $('#hodiny').hidden = co === 'kviz'; $('#skCas').hidden = co === 'kviz' || co === 'clanek';
  for (const [id, k] of [['#paOrloj', 'orloj'], ['#paKalendar', 'kalendar'], ['#paRozlozit', 'rozlozit'], ['#paKviz', 'kviz']]) $(id).hidden = k !== co;
  orloj.classList.toggle('rozlozit', co === 'rozlozit'); scena.classList.toggle('rozlozeno', co === 'rozlozit'); rozloz(); velikost();
  if (byl === 'kviz') naTed(); if (co === 'kviz') { ted = false; novyKviz(); } else odecet(true); tlacitka(); scrollTo(0, 0);
}
function tlacitka() { $$('#pohledy .tl').forEach(b => b.setAttribute('aria-pressed', b.dataset.pohled === pohled)); $('#tlTed').setAttribute('aria-pressed', ted); $('#tlPustit').setAttribute('aria-pressed', !!beh); $('#tlApostolove').disabled = pohled !== 'orloj' && pohled !== 'clanek' && pohled !== 'kalendar'; }
$$('#pohledy .tl').forEach(b => { b.onclick = () => prepni(b.dataset.pohled); });

/* rozložený model */
const PORADI = ['kolo_zverokruh', 'kolo_slunce', 'kolo_mesic', 'deska', 'cesky', 'zverokruh', 'mesic', 'slunce'], VYSKY = [0, .55, 1.1, 2.3, 3.2, 4.1, 5, 5.9]; let naklon = [56, -28];
function rozloz() {
  const roz = pohled === 'rozlozit', g = W * .0026 * $('#rozestup').value; PORADI.forEach((k, i) => { vrstvy[k].style.translate = roz ? `0 0 ${((VYSKY[i] - 2.9) * g).toFixed(1)}px` : ''; });
  scena.style.transform = roz ? `scale(.68) rotateX(${naklon[0]}deg) rotateZ(${naklon[1]}deg)` : '';
}
$('#rozestup').oninput = rozloz;
for (const v of ['slunce', 'mesic', 'zverokruh', 'cesky', 'deska', 'kola']) { const b = el('button', 'tl', t(D.VRSTVY[v])); b.style.textAlign = 'left'; b.setAttribute('aria-pressed', 'false'); b.onclick = () => { const je = scena.dataset.zvyr === v; $$('#seznamVrstev .tl').forEach(x => x.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', !je); zvyrazni(je ? null : v); }; $('#seznamVrstev').append(b); }
{ const T = $('#tabKola tbody'), c = z => { const m = 1440 * z / 366; return `${Math.floor(m / 60)} h ${dvoj(Math.floor(m % 60))} min ${dvoj(Math.round(m * 60 % 60))} s`; }; for (const [k, n] of [['zverokruh', 'Zvěrokruh'], ['slunce', 'Slunce'], ['mesic', 'Měsíc']]) radekTab(T, t(n), String(O.KOLA[k]), c(O.KOLA[k])); }

/* ---------- tažení ---------- */
let taha = null;
const uhelV = (e, prvek) => { const r = prvek.getBoundingClientRect(); return Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)) / O.RAD; };
function zacni(e, druh, prvek) { if (e.button || pohled === 'kviz') return; e.preventDefault(); konecPredstaveni(); taha = { druh, prvek, id: e.pointerId, u: druh === 'model' ? 0 : uhelV(e, prvek), x: e.clientX, y: e.clientY, zbytek: 0 }; e.currentTarget.setPointerCapture(e.pointerId); orloj.classList.add('taha'); tween = null; if (druh !== 'model') { ted = false; zastav(); ms = Math.round(ms / 60000) * 60000; } else scena.style.transition = 'none'; }
$('#uchytSl').addEventListener('pointerdown', e => { e.stopPropagation(); zacni(e, 'rucka', scena); }); $('#uchytZv path').addEventListener('pointerdown', e => { e.stopPropagation(); zacni(e, 'zverokruh', scena); }); kal.addEventListener('pointerdown', e => zacni(e, 'kalendar', $('#kalObal')));
scena.addEventListener('pointerdown', e => { if (pohled === 'rozlozit') zacni(e, 'model', scena); });
addEventListener('pointermove', e => {
  if (!taha || e.pointerId !== taha.id) return;
  if (taha.druh === 'model') { naklon = [Math.max(0, Math.min(84, naklon[0] - (e.clientY - taha.y) * .35)), naklon[1] + (e.clientX - taha.x) * .4]; taha.x = e.clientX; taha.y = e.clientY; rozloz(); return; }
  const u = uhelV(e, taha.prvek), d = O.n180(u - taha.u); taha.u = u;
  if (taha.druh === 'rucka') ms = O.posunRuckou(ms, d); else { taha.zbytek += taha.druh === 'kalendar' ? -d / 360 * 365.25 : d / 360.98564736629 * 366.2422; const c = Math.trunc(taha.zbytek); taha.zbytek -= c; ms += c * O.DEN; if (taha.druh === 'kalendar') kresliKalendar(); }
  ms = Math.max(MIN_MS, Math.min(MAX_MS, ms)); ukaz(polohy(ms)); odecet(true);
});
const MIN_MS = Date.UTC(1000, 0, 2);
function pust(e) { if (!taha || e.pointerId !== taha.id) return; if (taha.druh === 'model') scena.style.transition = ''; else { ms = Math.round(ms / 60000) * 60000; odecet(true); } taha = null; orloj.classList.remove('taha'); }
addEventListener('pointerup', pust); addEventListener('pointercancel', pust);
scena.addEventListener('keydown', e => { const k = { ArrowRight: 600000, ArrowLeft: -600000, ArrowUp: O.DEN, ArrowDown: -O.DEN }[e.key]; if (!k || pohled === 'kviz' || e.ctrlKey || e.altKey || e.metaKey) return; e.preventDefault(); nastavCas(ms + k, 200); });

/* ---------- nabídky ---------- */
const nab = $('#nabidka'); let nabKdo = null;
function zavriNab(fokus) { if (!nabKdo) return; nab.hidden = true; nabKdo.setAttribute('aria-expanded', 'false'); if (fokus) nabKdo.focus(); nabKdo = null; }
function nabidka(tl, plneni) { if (nabKdo === tl) { zavriNab(); return; } zavriNab(); nabKdo = tl; tl.setAttribute('aria-expanded', 'true'); nab.textContent = ''; plneni(); nab.hidden = false; const r = tl.getBoundingClientRect(); nab.style.top = r.bottom + 4 + 'px'; nab.style.left = Math.max(6, Math.min(r.left, innerWidth - nab.offsetWidth - 6)) + 'px'; nab.querySelector('button')?.focus({ preventScroll: true }); }
function polozka(text, f, zapnuto, pod) { const b = el('button', 'tl', text); if (pod) b.append(el('small', '', pod)); if (zapnuto != null) b.setAttribute('aria-pressed', zapnuto); b.onclick = () => { zavriNab(true); f(); }; nab.append(b); return b; }
const nadpis = s => nab.append(el('div', 'nadpis', s)), cara = () => nab.append(el('hr'));
addEventListener('pointerdown', e => { if (nabKdo && !nab.contains(e.target) && !nabKdo.contains(e.target)) zavriNab(); }); addEventListener('keydown', e => { if (e.key === 'Escape') { if (nabKdo) zavriNab(true); else konecPredstaveni(); } }); addEventListener('blur', () => zavriNab()); addEventListener('scroll', () => zavriNab(), { passive: true });
$('#tlPustit').onclick = e => nabidka(e.currentTarget, () => {
  const pust = b => () => { konecPredstaveni(); ted = false; tween = null; beh = { zbytek: 0, ...b }; tlacitka(); spust(); };
  nadpis(t('Rychlost')); polozka(t('Minuta za sekundu'), pust({ krat: 60 }), beh?.krat === 60); polozka(t('Hodina za sekundu'), pust({ krat: 3600 }), beh?.krat === 3600); polozka(t('Den za pět sekund'), pust({ krat: 17280 }), beh?.krat === 17280);
  nadpis(t('Den po dni ve stejnou hodinu')); polozka(t('Týden za sekundu'), pust({ dny: 7 }), beh?.dny === 7); polozka(t('Měsíc za sekundu'), pust({ dny: 30 }), beh?.dny === 30); if (beh) { cara(); polozka('⏹ ' + t('Zastavit'), () => { zastav(); odecet(true); }); }
});
$('#tlOkamziky').onclick = e => nabidka(e.currentTarget, () => {
  polozka('➕ ' + t('Uložit tento okamžik'), ulozOkamzik); if (nast.okamziky.length) { nadpis(t('Moje')); nast.okamziky.forEach(o => { const r = el('div', 'dvoj'), b = polozka(o.nazev, () => naOkamzik(o), null, popisCasu(o.cas)); b.dataset.i18n = 'ne'; const x = el('button', 'tl smaz', '🗑️'); x.setAttribute('aria-label', t('Smazat okamžik')); x.title = t('Smazat okamžik'); x.onclick = async () => { zavriNab(true); if (await Dialog.potvrd(t('Smazat okamžik „{n}“?', { n: o.nazev }))) { nast.okamziky = nast.okamziky.filter(y => y !== o); uloz(); } }; r.append(b, x); nab.append(r); }); }
  nadpis(t('Zajímavé')); D.OKAMZIKY.forEach(o => polozka(t(o.nazev), () => naOkamzik(o), null, popisCasu(o.cas)));
});
const popisCasu = c => { const m = zTextu(c); return `${datumText(m, { day: 'numeric', month: 'numeric', year: 'numeric' })} ${casText(m)}`; };
function naOkamzik(o) { if (pohled === 'clanek' || pohled === 'kviz') prepni('orloj'); konecPredstaveni(); nastavCas(zTextu(o.cas), 1600); posledniNazev = o.nazev; }
let posledniNazev = '';
async function ulozOkamzik() { const cas = naText(ms), n = await Dialog.zeptej(t('Název okamžiku'), ''); if (n && n.trim()) pridejOkamzik(n.trim().slice(0, 60), cas); }
function pridejOkamzik(nazev, cas) { nast.okamziky = nast.okamziky.filter(o => !(o.nazev === nazev && o.cas === cas)); nast.okamziky.push({ nazev, cas }); uloz(); Dialog.info(t('Okamžik je uložený')); }
$('#tlNastavit').onclick = e => nabidka(e.currentTarget, () => {
  nadpis(t('Zvuk')); polozka('🔔 ' + t('Zvony a kohout'), () => { nast.zvuk = !nast.zvuk; if (!nast.zvuk) Z.ticho(); uloz(); }, nast.zvuk); polozka('🐓 ' + t('Představení každou celou hodinu'), () => { nast.hodina = !nast.hodina; uloz(); }, nast.hodina);
  nadpis(t('Chod')); const chod = c => () => { nast.chod = c; uloz(); if (pohled !== 'kviz') jdi(ms); }; polozka(t('Jako skutečný orloj'), chod('stroj'), nast.chod === 'stroj', t('Rovnoměrný stroj, zlatá ruka ukazuje středoevropský čas')); polozka(t('Podle skutečné oblohy'), chod('nebe'), nast.chod === 'nebe', t('Vypočtené polohy, zlatá ruka ukazuje pravý sluneční čas'));
  nadpis(t('Kdyby orloj stál jinde')); for (const [n, s] of D.SIRKY) polozka(t(n), () => { nast.sirka = s; uloz(); kresliVrstvy(); jdi(ms); }, nast.sirka === s, t('{n}° severní šířky', { n: s.toLocaleString(locale(), { maximumFractionDigits: 1 }) }));
});
$('#tlTed').onclick = () => { konecPredstaveni(); naTed(); };
$('#cas').addEventListener('change', e => { const v = zTextu(e.target.value); if (v == null) { odecet(true); return; } konecPredstaveni(); nastavCas(v); });

/* ---------- představení ---------- */
for (const p of $$('.postava')) p.innerHTML = F.POSTAVY[p.dataset.kdo](); $('#kohout').innerHTML = F.kohout();
let hraje = 0; const cekej = (m, k) => new Promise((r, x) => setTimeout(() => (k === hraje ? r() : x(k)), m)), KROK = 2300;
async function predstaveni() {
  if (pohled !== 'orloj') prepni('orloj'); if (orloj.classList.contains('hraje')) { konecPredstaveni(); return; }
  const k = ++hraje, zv = f => nast.zvuk && !document.hidden && f(), okna = $$('.okenko'), tit = $('#titulek'); if (nast.zvuk) Z.start(); orloj.classList.add('hraje'); orloj.style.setProperty('--krok', KROK + 'ms'); $('#tlApostolove').setAttribute('aria-pressed', 'true');
  const hodin = O.praha(ms).h % 12 || 12; let umir; if (!uzke()) scrollTo(0, 0);
  try {
    zv(Z.umiracek); umir = setInterval(() => (k === hraje ? zv(Z.umiracek) : clearInterval(umir)), 700); await cekej(1100, k);
    const [L, P] = [0, 1].map(o => F.APOSTOLE.filter(a => a.okno === o)); tit.hidden = false;
    for (let i = 0; i < 6; i++) { [L[i], P[i]].forEach((a, o) => { okna[o].querySelector('.figura')?.remove(); okna[o].insertAdjacentHTML('beforeend', F.apostol(a)); }); tit.textContent = `${t(L[i].jmeno)} · ${t(P[i].jmeno)}`; await cekej(KROK, k); }
    clearInterval(umir); okna.forEach(o => o.querySelector('.figura')?.remove()); orloj.classList.remove('hraje'); orloj.classList.add('kokrha'); tit.textContent = t('Kohout kokrhá'); zv(Z.kohout); await cekej(2600, k); orloj.classList.remove('kokrha');
    for (let i = 1; i <= hodin; i++) { tit.textContent = t('Odbíjí {n}', { n: i }); zv(Z.hodina); await cekej(1250, k); } await cekej(900, k); konecPredstaveni(true);
  } catch (x) { clearInterval(umir); if (typeof x !== 'number') throw x; }
}
const uzke = () => innerWidth <= 900;
function konecPredstaveni(nechDoznit) { hraje++; orloj.classList.remove('hraje', 'kokrha'); $$('.okenko .figura').forEach(f => f.remove()); $('#titulek').hidden = true; $('#tlApostolove').setAttribute('aria-pressed', 'false'); if (nechDoznit !== true) Z.ticho(); }
$('#tlApostolove').onclick = () => predstaveni();
$('#galerie').append(...F.APOSTOLE.map(a => { const d = el('div'); d.append(el('b', '', t(a.jmeno)), el('small', '', t(a.predmet))); d.insertAdjacentHTML('beforeend', F.apostol(a)); return d; }));

/* ---------- kvíz ---------- */
const OT = { sec: ['Kolik hodin ukazuje zlatá ruka na římských číslicích?', 'rimsky'], cesky: ['Kterou staročeskou hodinu ruka minula naposledy?', 'cesky'], znameni: ['Ve kterém znamení je Slunce?', 'znameni'], faze: ['Jakou má Měsíc fázi?', 'mesic'], pas: ['Jaká je denní doba?', 'pas'] };
let kv = null; const KOLIK = 10;
function novyKviz() { const poradi = []; while (poradi.length < KOLIK) poradi.push(...O.OTAZKY.slice().sort(() => Math.random() - .5)); kv = { i: 0, body: 0, poradi }; dalsiOtazka(); }
function dalsiOtazka() {
  const Q = $('#kviz'); Q.textContent = ''; zvyrazni(null);
  if (kv.i >= KOLIK) { const rekord = kv.body > nast.kviz; if (rekord) { nast.kviz = kv.body; uloz(); } Q.append(el('h2', '', t('Hotovo')), el('p', 'velke', `${kv.body} / ${KOLIK}`), el('p', '', kv.body === KOLIK ? t('Čtete orloj jako hodinář.') : kv.body >= 7 ? t('Výborně, na Staroměstském náměstí se neztratíte.') : t('Zkuste si nejdřív nechat provést číselníkem.')), el('p', 'tlumeny', rekord ? t('Nový osobní rekord') : t('Osobní rekord: {n}', { n: nast.kviz }))); const b = el('button', 'tl hlavni-tl', t('Hrát znovu')); b.onclick = novyKviz; Q.append(b); b.focus({ preventScroll: true }); return; }
  const druh = kv.poradi[kv.i], m = O.okamzikKvizu(druh), s = O.stav(m), q = O.otazka(druh, s); ms = m; { const cil = O.stav(m), p = { Hs: cil.Hs, LST: cil.LST, Hm: cil.Hm, H0: cil.H0, el: cil.el, kal: 0 }; if (klid()) ukaz(p); else { tween = { z: videt, cil: p, od: performance.now(), doba: 1100 }; spust(); } }
  scena.setAttribute('aria-label', t('Orloj s náhodným časem')); Q.append(el('p', 'tlumeny', t('Otázka {n} z {z} · body: {b}', { n: kv.i + 1, z: KOLIK, b: kv.body })), el('h2', '', t(OT[druh][0])));
  q.moznosti.forEach((o, i) => { const b = el('button', 'volba', typeof o === 'number' ? t('{n}. hodina', { n: o }) : t(o)); b.dataset.i = i; b.onclick = () => odpovez(i); Q.append(b); }); Q.dataset.spravne = q.spravne;
  function odpovez(i) {
    Q.querySelectorAll('.volba').forEach((b, j) => { b.disabled = true; if (j === q.spravne) b.classList.add('dobre'); else if (j === i) b.classList.add('spatne'); }); if (i === q.spravne) kv.body++; const r = radky[OT[druh][1]].r; zvyrazni(r.vrstva); kv.i++;
    Q.append(el('p', '', i === q.spravne ? '✅ ' + t('Správně') : '❌ ' + t('Tentokrát ne')), el('p', 'tlumeny', t(r.text))); const b = el('button', 'tl hlavni-tl', kv.i < KOLIK ? t('Další otázka') : t('Výsledek')); b.id = 'kvDal'; b.onclick = dalsiOtazka; Q.append(b); b.focus({ preventScroll: true }); b.scrollIntoView({ block: 'nearest' });
  }
}

/* ---------- plakát ---------- */
const dlg = $('#plakatDlg'); let plCekani = 0;
function obsahPlakatu() {
  const m = zTextu($('#plCas').value) ?? ms, s = O.stav(m, volby()), den = datumText(m, { day: 'numeric', month: 'long', year: 'numeric' });
  return { stav: s, nazev: $('#plNazev').value.trim(), vzhled: $('#plVzhled').value, datum: { den, cas: casText(m), cele: `${datumText(m, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}, ${casText(m)}` },
    udaje: [[t('Slunce'), znam(s.znameniS, s.stupenS)], [t('Měsíc'), znam(s.znameniM, s.stupenM)], [t('Fáze Měsíce'), t(s.faze)], [t('Staročeský čas'), t('{n}. hodina', { n: Math.floor(s.cesky) + 1 })], [t('Denní doba'), t(PASY[s.pas])], s.planetni ? [t('Planetní hodina'), t(s.planetni.planeta)] : [t('Hvězdný čas'), O.cas(s.hvezdny)]].map(([a, b]) => [a.toLowerCase(), b]) };
}
function nahled() { clearTimeout(plCekani); plCekani = setTimeout(() => { if (dlg.open) window.ORLOJ_PLAKAT.kresli($('#plNahled'), 900, obsahPlakatu()); }, 60); }
$('#tlPlakat').onclick = () => { konecPredstaveni(); if (pohled === 'kviz') prepni('orloj'); zastav(); $('#plCas').value = naText(ms); $('#plNazev').value = posledniNazev && !D.OKAMZIKY.some(o => o.nazev === posledniNazev) ? posledniNazev : t(posledniNazev); dlg.showModal(); K.pisma().then(nahled); };
for (const i of ['#plNazev', '#plCas', '#plVzhled']) $(i).addEventListener('input', nahled); $('#plZavrit').onclick = () => dlg.close(); dlg.addEventListener('close', () => window.ORLOJ_PLAKAT.uvolni()); dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
async function hotovyPlakat() { const p = document.createElement('canvas'); window.ORLOJ_PLAKAT.kresli(p, 2480, obsahPlakatu()); const b = await new Promise(r => p.toBlob(r, 'image/png')); p.width = p.height = 0; if (!b) throw new Error('toBlob'); return b; }
async function sPlakatem(tl, f) { tl.disabled = true; try { await f(await hotovyPlakat()); } catch { Dialog.chyba(t('Plakát se nepodařilo vytvořit, prohlížeči nejspíš došla paměť.')); } tl.disabled = false; }
$('#plPng').onclick = e => sPlakatem(e.currentTarget, b => { const a = el('a'); a.href = URL.createObjectURL(b); a.download = 'orloj-' + $('#plCas').value.replace(/[T:]/g, '-') + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); });
$('#plTisk').onclick = e => sPlakatem(e.currentTarget, async b => { $('#tiskObr')?.remove(); const i = el('img'); i.id = 'tiskObr'; i.alt = ''; i.hidden = true; i.src = URL.createObjectURL(b); document.body.append(i); await i.decode(); i.hidden = false; i.style.display = 'none'; dlg.close(); addEventListener('afterprint', () => { URL.revokeObjectURL(i.src); i.remove(); }, { once: true }); print(); });
$('#plUlozit').onclick = () => { const c = $('#plCas').value; if (zTextu(c) == null) { Dialog.chyba(t('Vyplňte datum a čas.')); return; } const n = $('#plNazev').value.trim(); if (!n) { $('#plNazev').focus(); return; } pridejOkamzik(n, c.slice(0, 16)); };
$('#plOdkaz').onclick = async () => { const n = $('#plNazev').value.trim(), o = `${location.origin}${location.pathname}#t=${($('#plCas').value || naText(ms)).slice(0, 16)}${n ? '&n=' + encodeURIComponent(n) : ''}`; try { await navigator.clipboard.writeText(o); $('#plOdkaz span').textContent = t('Zkopírováno'); setTimeout(() => { $('#plOdkaz span').textContent = t('Kopírovat odkaz'); }, 2000); } catch { await Dialog.zeptej(t('Odkaz ke zkopírování'), o); } };
function zOdkazu() { const h = new URLSearchParams(location.hash.slice(1)), v = zTextu(h.get('t')); if (v == null) return false; ted = false; posledniNazev = (h.get('n') || '').slice(0, 60); jdi(v, pismoOk ? 900 : 0); tlacitka(); return true; }
addEventListener('hashchange', zOdkazu);

/* ---------- start ---------- */
let zmena = 0; addEventListener('resize', () => { clearTimeout(zmena); zmena = setTimeout(() => { velikost(); rozloz(); }, 120); });
velikost(); if (!zOdkazu()) { odecet(true); tlacitka(); }
/* na písmo se čeká nejvýš 2,5 s; dorazí-li později, vše se překreslí */
const sPismem = () => { pismoOk = true; nakresleno = {}; velikost(); }, nouze = setTimeout(sPismem, 2500);
K.pisma().then(() => { clearTimeout(nouze); sPismem(); });
window.ORLOJ_UI = { get stav() { return stav; }, get ms() { return ms; }, get videt() { return videt; }, get pohled() { return pohled; }, nast, nastavCas, prepni, predstaveni };
})();
