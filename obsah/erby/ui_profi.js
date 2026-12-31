/* ============================================================
   Erbovní dílna – ui_profi.js: dialogy nad ui.js
     album     uložené erby: hledání, řazení, popisky, kopie, tisk, jeden soubor
     spojit    spojení dvou rodů (ERBY.spoj) s náhledem
     vlastni   figura ze souboru SVG (převod dělá vlastni.js, sem přijdou jen čísla cest)
   ============================================================ */
(function () {
'use strict';
const U = window.ERBY_UI, J = window.ERBY, B = window.ERBY_BLASON, BE = window.ERBY_BLASON_EN, K = window.ERBY_KRESBA, VL = window.ERBY_VLASTNI, FIG = J.FIG;
const { h, t, $, $$, kopie } = U;
const bezNazvu = e => e.nazev || t('Erb bez názvu');
const P = { tiskneAlbum: false };

/* ================= album ================= */
const razeni = () => $('#razeniMoje').value;
function vybrane() {
  const q = U.bezHacku($('#hledejMoje').value.trim()).split(/\s+/).filter(Boolean), v = U.moje.filter(m => { const s = U.bezHacku([bezNazvu(m.erb), m.stitky, m.pozn, B.blason(m.erb)].join(' ')); return q.every(x => s.includes(x)); });
  return v.sort(razeni() === 'nazev' ? (a, b) => bezNazvu(a.erb).localeCompare(bezNazvu(b.erb), 'cs') : (a, b) => b.cas - a.cas);
}
const noveId = U.nahodneId;
/** Album změnilo jiné okno. */
P.obnov = () => { if ($('#dlgMoje').open) kresliAlbum(); if ($('#dlgFigury').open) U.kresliVyber(); };
function kresliAlbum() {
  const m = $('#moje'), v = vybrane(); m.textContent = '';
  if (!U.moje.length) m.append(h('p.tlumeny', { style: 'grid-column:1/-1' }, t('Zatím tu nic není. Rozdělaný erb sem přidáte klávesami Ctrl+S.'))); else if (!v.length) m.append(h('p.tlumeny', { style: 'grid-column:1/-1' }, t('Takový erb v albu není.')));
  for (const x of v) {
    const tl = (ikona, popis, cb) => h('button.btn.mini', { type: 'button', title: popis, 'aria-label': popis + ': ' + bezNazvu(x.erb), onclick: cb }, ikona);
    m.append(h('div.karta', { 'data-id': x.id }, h('span', { html: U.obrazekErbu(x.erb), style: 'width:100%' }), h('button.jm', { type: 'button', 'data-i18n': 'ne', onclick: () => { $('#dlgMoje').close(); U.prvniPole(); U.zmen(() => U.povys(kopie(x.erb))); } }, bezNazvu(x.erb)), x.stitky || x.pozn ? h('span.stitky', { 'data-i18n': 'ne' }, [x.stitky, x.pozn].filter(Boolean).join(' · ').slice(0, 90)) : null,
      h('div.akce', {}, tl('✏️', t('Upravit popisku'), () => upravit(x)), tl('⧉', t('Vytvořit kopii'), () => { U.moje.push(Object.assign(kopie(x), { id: noveId(), cas: Date.now(), erb: Object.assign(kopie(x.erb), { nazev: t('{n} – kopie', { n: bezNazvu(x.erb) }).slice(0, 80) }) })); U.uloz(); kresliAlbum(); }), tl('🗑️', t('Smazat'), async () => { if (!await Dialog.potvrd(t('Smazat erb „{n}“?', { n: bezNazvu(x.erb) }))) return; U.moje = U.moje.filter(q => q.id !== x.id); U.uloz(); kresliAlbum(); }))));
  }
  for (const s of ['#albumTisk', '#albumVen']) $(s).disabled = !v.length;
}
let upravovany = null;
function upravit(x) { upravovany = x.id; $('#upNazev').value = x.erb.nazev; $('#upStitky').value = x.stitky || ''; $('#upPozn').value = x.pozn || ''; $('#dlgUprava').showModal(); }
$('#upUloz').addEventListener('click', () => { const x = U.moje.find(m => m.id === upravovany); if (x) { x.erb = Object.assign({}, x.erb, { nazev: $('#upNazev').value.trim() }); x.stitky = $('#upStitky').value.trim(); x.pozn = $('#upPozn').value.trim(); U.uloz(); kresliAlbum(); } $('#dlgUprava').close(); });
P.album = async () => { if (U.moje.some(m => m.erb.heslo)) await U.pismoPredem(); $('#hledejMoje').value = ''; kresliAlbum(); if (!$('#dlgMoje').open) $('#dlgMoje').showModal(); };
$('#hledejMoje').addEventListener('input', kresliAlbum); $('#razeniMoje').addEventListener('change', kresliAlbum);
$('#albumDo').addEventListener('click', () => $('#souborJson').click());
$('#albumVen').addEventListener('click', () => { U.stahni(new Blob([JSON.stringify({ format: 'erbovni-dilna-album', verze: 1, erby: vybrane().map(m => ({ erb: m.erb, stitky: m.stitky, pozn: m.pozn, cas: m.cas, popis: B.blason(m.erb) })) }, null, 1)], { type: 'application/json' }), 'album_erbu.json'); });
/** Přidá erby ze souboru alba; stejný erb podruhé nepřidá. */
P.nactiAlbum = d => {
  const mam = new Set(U.moje.map(m => JSON.stringify(m.erb))); let n = 0, st = 0;
  for (const x of d.erby.slice(0, 500)) { const z = x && x.erb; if (!z || !Array.isArray(z.pole)) continue; const e = J.normalizuj(z), k = JSON.stringify(e); if (mam.has(k)) { st++; continue; } mam.add(k); n++; U.moje.push({ id: noveId(), cas: +x.cas || Date.now(), stitky: String(x.stitky || '').slice(0, 120), pozn: String(x.pozn || '').slice(0, 600), erb: e }); }
  if (!n && !st) { Dialog.chyba(t('V souboru není žádný erb.')); return; } if (U.uloz(true)) Dialog.info(t('Nové erby v albu: {n}. Stejné, a proto přeskočené: {m}.', { n, m: st })); P.album();
};
P.pripravAlbum = () => {
  const T = $('#tisk'), a = h('div.album'); T.textContent = '';
  for (const m of vybrane()) a.append(h('section', {}, h('div', { html: U.obrazekErbu(m.erb) }), h('h2', {}, bezNazvu(m.erb)), h('p', { lang: 'cs' }, B.blason(m.erb)), U.ukazAnglicky() ? h('p', { lang: 'en' }, BE.blason(m.erb)) : null, m.pozn ? h('p', {}, m.pozn) : null)); T.append(a);
};
$('#albumTisk').addEventListener('click', () => { P.pripravAlbum(); P.tiskneAlbum = true; print(); });
addEventListener('afterprint', () => { P.tiskneAlbum = false; });

/* ================= spojení dvou rodů ================= */
let S = null;                                          // { a, b, jak, prohod, vyber }
const bezDruheho = e => { const v = kopie(e); delete v.druhy; return v; };
/** Kolik pater polí erb má, když se vloží do jednoho pole. */
function patra(e) { const obs = o => (o && o.pod ? 1 + Math.max(...o.pod.pole.map(obs), obs(o.pod.stredni)) : 0); return Math.max(...e.pole.map(obs), obs(e.stredni)) + (e.pole.length > 1 ? 1 : 0); }
function kandidati() {
  const v = U.moje.map(m => ({ k: 'm' + m.id, nazev: bezNazvu(m.erb), erb: bezDruheho(m.erb), vlastni: 1 }));
  window.ERBY_GALERIE.forEach((g, i) => v.push({ k: 'g' + i, nazev: t(g.nazev), erb: () => J.normalizuj(Object.assign(B.rozbor(g.popis).erb, { stit: g.stit, nazev: t(g.nazev) })) })); return v;
}
const NAZVY_SPOJENI = () => Object.entries(J.SPOJENI).map(([k, x]) => [k, t(x.nazev)]);
P.spojit = async () => {
  await U.pismoPredem(); const e = U.erb; S = { a: bezDruheho(e), b: null, jak: 'vedle', prohod: false, vyber: '' }; const m = $('#spojVyber'); m.textContent = '';
  if (e.druhy) { S.b = J.normalizuj(Object.assign({}, e.druhy, { vlastni: e.vlastni })); S.vyber = 'ted'; }
  const kart = (k, nazev, erb, vlastni) => h('button.karta', { type: 'button', 'data-k': k, onclick: () => { S.b = erb; S.vyber = k; kresliSpojeni(); } }, h('span', { html: U.obrazekErbu(Object.assign({}, erb, { heslo: '' })), style: 'width:100%' }), h('span.jm', vlastni ? { 'data-i18n': 'ne' } : {}, nazev));
  if (S.b) m.append(kart('ted', S.b.nazev || t('Současný druhý erb'), S.b, 1));
  for (const q of kandidati()) m.append(kart(q.k, q.nazev, typeof q.erb === 'function' ? q.erb() : q.erb, q.vlastni));
  if (!S.b) m.querySelector('.karta').click(); else kresliSpojeni(); $('#dlgSpojit').showModal();
};
function kresliSpojeni() {
  $$('#spojVyber .karta').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === S.vyber)));
  const [a, b] = S.prohod ? [S.b, S.a] : [S.a, S.b], kurt = $('#spojKurt').checked, spoj = jak => J.spoj(a, b, jak, { kurtoazie: kurt }), d = $('#spojJak'); d.textContent = '';
  for (const [k, n] of NAZVY_SPOJENI()) d.append(h('button.dlazdice', { type: 'button', 'data-jak': k, 'aria-pressed': String(S.jak === k), onclick: () => { S.jak = k; kresliSpojeni(); } }, h('span', { html: K.svg(spoj(k), { id: 'sj' + k + '-', jenStit: true, paleta: U.nast.paleta }).replace('<svg ', '<svg aria-hidden="true" ') }), n));
  const hlub = S.jak === 'stitek' ? patra(b) : S.jak === 'vedle' ? 0 : Math.max(patra(a), patra(b)), moc = hlub > J.MAX_HLOUBKA, z = [];
  $('#spojNahled').innerHTML = U.obrazekErbu(spoj(S.jak));
  if (moc) z.push(t('Tak hluboko dělené pole dílna neumí. Dejte štíty vedle sebe.')); if (S.jak === 'stitek' && a.stredni) z.push(t('Střední štítek prvního erbu se nahradí druhým erbem.')); if (['polcene', 'ctvrcene'].includes(S.jak) && b.prilba !== 'zadna') z.push(t('Přilba a klenot zůstanou jen z prvního erbu.'));
  $('#spojZprava').textContent = z.join(' '); $('#spojPouzij').disabled = moc;
}
$('#spojKurt').addEventListener('change', kresliSpojeni); $('#spojProhod').addEventListener('click', () => { S.prohod = !S.prohod; kresliSpojeni(); });
$('#spojPouzij').addEventListener('click', () => { const [a, b] = S.prohod ? [S.b, S.a] : [S.a, S.b], n = J.spoj(a, b, S.jak, { kurtoazie: $('#spojKurt').checked }); $('#dlgSpojit').close(); U.prvniPole(); U.zmen(() => n); });

/* ================= vlastní figura ze SVG ================= */
let X = null;                                          // { cteno, role, vrstvy, rucne }
const ROLE = () => [['a', t('figura')], ['b', t('doplňky (vlastní tinktura)')], ['c', t('detaily (vlastní tinktura)')], ['i', t('černá kresba')], ['x', t('vynechat')]];
const CHYBY = { velky: 'Soubor je moc velký.', neni: 'Tohle není obrázek SVG.', slozity: 'Kresba je moc složitá. Zjednodušte ji v kreslicím programu.', prazdny: 'V souboru nejsou žádné plné tvary ani čáry.' };
const hlasChybu = e => { if (!e || !e.kod) throw e; return t(CHYBY[e.kod]); };
const pady = () => [0, 1, 2, 3, 4].map(i => $('#vlN' + i));
P.vlastni = () => { X = null; $('#vlKroky').hidden = true; $('#vlUvod').hidden = false; $('#vlJmeno').textContent = ''; $('#vlNahled').textContent = ''; $('#vlZprava').textContent = ''; $('#vlUloz').disabled = true; for (const i of pady()) i.value = ''; $('#vlE0').value = $('#vlE1').value = ''; $('#vlZrc').checked = false; $('#dlgVlastni').showModal(); };
$('#vlSoubor').addEventListener('click', () => $('#souborSvg').click());
$('#souborSvg').addEventListener('change', async ev => {
  const f = ev.target.files[0]; ev.target.value = ''; if (!f) return; $('#vlJmeno').textContent = f.name; $('#vlUloz').disabled = true;
  try { if (f.size > 3e6) throw Object.assign(new Error(), { kod: 'velky' }); const c = VL.cti(await f.text()); X = { cteno: c, role: VL.navrh(c), rucne: {} }; } catch (e) { X = null; $('#vlKroky').hidden = true; $('#vlNahled').textContent = ''; $('#vlZprava').textContent = hlasChybu(e); return; }
  $('#vlKroky').hidden = false; $('#vlUvod').hidden = true; $('#vlPodkladL').hidden = !X.cteno.podklad; $('#vlPodklad').checked = true; kresliBarvy(); kresliFiguru();
});
function kresliBarvy() {
  const m = $('#vlBarvy'), b = X.cteno.barvy, vic = b.slice(0, 14); m.textContent = '';
  for (const q of vic) m.append(h('div.radek', {}, h('span.barva', { style: 'background:' + q.barva, 'aria-hidden': 'true' }), h('span.popis', { 'data-i18n': 'ne' }, Math.max(1, Math.round(q.podil * 100)) + ' %'), U.vyberPole('vl' + q.barva, ROLE(), X.role[q.barva], x => { X.role[q.barva] = x; kresliFiguru(); }, t('Úloha barvy') + ' ' + q.barva)));
  if (b.length > vic.length) m.append(h('p.tlumeny', {}, t('Další drobné barvy ({n}) se vynechají.', { n: b.length - vic.length }))), b.slice(14).forEach(q => { X.role[q.barva] = 'x'; });
}
/** Náhled skládá jen čísla cest, která vyrobil vlastni.js; ze souboru se do stránky nic nevkládá. */
function kresliFiguru() {
  const z = $('#vlZprava'); z.textContent = ''; X.vrstvy = null; const PAL = { a: '#f4c22b', b: '#cc1f2d', c: '#1f56a8' };
  try { X.vrstvy = VL.sestav(X.cteno.prvky, X.role, { zrc: $('#vlZrc').checked, sPodkladem: !$('#vlPodklad').checked }); } catch (e) { $('#vlNahled').textContent = ''; z.textContent = hlasChybu(e); }
  if (X.vrstvy) $('#vlNahled').innerHTML = `<svg viewBox="-6 -6 212 212" aria-hidden="true">${X.vrstvy.map(q => `<path d="${K.esc(q.p)}" fill="${PAL[q.t]}" stroke="#141416" stroke-width="1.6" stroke-linejoin="round"${q.eo ? ' fill-rule="evenodd"' : ''}/>${q.i ? `<path d="${K.esc(q.i)}" fill="#141416"/>` : ''}`).join('')}</svg>`;
  hlidejUlozeni();
}
const hlidejUlozeni = () => { $('#vlUloz').disabled = !(X && X.vrstvy && $('#vlN0').value.trim()); };
function dopocitej() { if (!X) return; const jm = $('#vlN0').value.trim(), v = jm ? B.sklonuj(jm, $('#vlRod').value) : ['', '', '', '', '']; pady().forEach((i, k) => { if (k && !X.rucne[k]) i.value = v[k]; }); hlidejUlozeni(); }
$('#vlN0').addEventListener('input', dopocitej); $('#vlRod').addEventListener('change', () => { if (X) X.rucne = {}; dopocitej(); });
pady().slice(1).forEach((i, k) => i.addEventListener('input', () => { if (X) X.rucne[k + 1] = !!i.value.trim(); }));
for (const s of ['#vlZrc', '#vlPodklad']) $(s).addEventListener('change', () => { if (X) kresliFiguru(); });
$('#vlUloz').addEventListener('click', () => {
  const z = $('#vlZprava'), n = pady().map(i => i.value.trim()), def = { n, r: $('#vlRod').value, en: [$('#vlE0').value.trim(), $('#vlE1').value.trim()], v: X.vrstvy }, f = VL.figura(def);
  if (!f) { z.textContent = t('Figuru se nepodařilo převést. Zkuste jednodušší kresbu nebo jiné jméno.'); return; }
  const jm = U.bezHacku(f.n[0]), stejna = Object.values(FIG).find(q => q.id !== f.id && (!q.def || U.figury.has(q.id)) && q.n.some(x => U.bezHacku(x.replace('^', ' ')) === jm));
  if (stejna) { z.textContent = t('Figuru se jménem „{n}“ už dílna má, popis by je nerozlišil.', { n: f.n[0] }); $('#vlN0').focus(); return; }
  const id = J.registruj(def);
  // jméno musí projít popisem tam a zpět, jinak by přepsání popisu figuru ztratilo
  const sedi = [1, 3, 5].every(p => { const e = J.normalizuj({ pole: [{ vyp: { vz: 'plna', a: 'modra' }, figs: [{ id, t: 'zlata', n: p }] }] }), r = B.rozbor(B.blason(e)); return !r.chyby.length && r.erb.pole[0].figs.length === 1 && r.erb.pole[0].figs[0].id === id && r.erb.pole[0].figs[0].n === p; });
  if (!sedi) { z.textContent = t('Tomuhle jménu by dílna v popisu nerozuměla, zkuste jiné.'); $('#vlN0').focus(); return; }
  U.figury.set(id, FIG[id].def); U.uloz(true); $('#dlgVlastni').close(); if (!U.vyberHotov(id)) Dialog.info(t('Figura je ve výběru figur ve skupině Vlastní.'));
});
$('#tlVlastni').addEventListener('click', () => P.vlastni());
/** Smazat jde jen figura, kterou nemá rozdělaný ani uložený erb. */
P.smazFiguru = async id => {
  U.slouci();
  const kdo = [U.erb, ...U.moje.map(m => m.erb)].find(e => e.vlastni && e.vlastni[id]); if (kdo) { Dialog.chyba(t('Figuru má na sobě erb „{n}“, nejdřív ji vyměňte.', { n: bezNazvu(kdo) })); return; }
  if (!await Dialog.potvrd(t('Smazat vlastní figuru „{n}“?', { n: FIG[id].n[0] }))) return; U.figury.delete(id); U.uloz(); U.kresliVyber();
};
window.ERBY_PROFI = P;
})();
