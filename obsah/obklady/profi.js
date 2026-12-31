/* Kladečský plán – profi část stránky: pásy a zóny, celá místnost, 3D, postup, řezání na stavbě, porovnání variant, odkaz.
   Navazuje na ui.js přes window.OBKLADY_UI. Odškrtané řezy jsou v localStorage 'webapp_obklady_protokol'. */
(function () {
  'use strict';
  const U = window.OBKLADY_UI, O = window.OBKLADY, MI = window.OBKLADY_MISTNOST, V = window.OBKLADY_VYKRES, P = window.PAPIR, { $, esc, tr, nast, naZmenu, haky, pl, mat } = U, { c1, cis } = V;
  const r1 = v => Math.round(v * 10) / 10, cisloNeboNic = el => { const v = parseFloat(el.value); return isFinite(v) ? O.cl(v, +el.min || 0, +el.max || 1e6) : null; }, jm = i => (U.pr.plochy.length > 1 ? O.pismeno(i) : '');
  const M = () => (U.N && U.N.M && U.N.M.mista.length === U.pr.plochy.length ? U.N.M : MI.sestav(U.pr));
  const sirky = () => { for (const p of U.pr.plochy) { p.ox = r1(p.ox); p.oy = r1(p.oy); p.uhel = Math.round(p.uhel * 1000) / 1000; for (const z of p.pasy) if (z.ox) z.ox = r1(z.ox); } };

  /* ---------- pásy, zóny, dilatační spáry ---------- */
  const vyb = () => { const v = U.vyb; return v && (v.typ === 'pas' ? pl().pasy : v.typ === 'dil' ? pl().dilatace : []).find(x => x.id === v.id); };
  const VZ_ZONA = Object.entries(O.VZORY).filter(([k, v]) => !v.dva && k !== 'sestihran' && k !== 'nahodna'), ZAROV = { pas: [['navazat', 'jako okolní vzor'], ['spara', 'spára uprostřed'], ['dlazdice', 'dlaždice uprostřed'], ['roh', 'od levého kraje']], zona: [['dlazdice', 'dlaždice uprostřed'], ['spara', 'spára uprostřed'], ['roh', 'od rohu'], ['navazat', 'jako okolní vzor']] };
  $('cVzor').innerHTML = VZ_ZONA.map(([k, v]) => `<option value="${k}">${esc(v.nazev)}</option>`).join('');
  function vypisCasti() {
    const p = pl(), s = vyb(), rada = (x, typ, nazev, rozmer) => `<div class="otv${x === s ? ' vybrany' : ''}"><button class="jm" data-c="${esc(x.id)}" data-typ="${typ}"><span${x.nazev ? ' data-i18n="ne"' : ''}>${esc(nazev)}</span> · <span data-i18n="ne">${rozmer}</span></button><button class="x" data-cx="${esc(x.id)}" title="Smazat" aria-label="Smazat">✕</button></div>`;
    $('casti').innerHTML = p.pasy.map(z => rada(z, 'pas', O.nazevPasu(z), z.druh === 'pas' ? c1(z.h) + ' mm' : c1(z.w) + ' × ' + c1(z.h))).join('') + p.dilatace.map(d => rada(d, 'dil', 'Dilatační spára', (d.osa === 'x' ? '| ' : '— ') + c1(d.v) + ' mm')).join('');
    $('castDetail').hidden = !s; if (!s) return; $('skCasti').open = true;
    const dil = !!s.osa, zona = s.druh === 'zona', u = (id, z) => { $(id).hidden = !z; }; $('cNazev').parentElement.querySelector('label[for=cNazev]').hidden = $('cNazev').hidden = dil;
    u('obCMat', !dil); u('obCVzor', zona); u('obCZarov', !dil); u('obCOtocit', !dil); u('obCSpara', !dil); u('obCDil', dil); u('obCX', zona || (dil && s.osa === 'x')); u('obCY', !dil || s.osa === 'y'); u('obCW', zona); u('obCH', !dil);
    if (dil) { nast('cX', r1(s.v)); nast('cY', r1(s.v)); nast('cOsa', s.osa); nast('cSirka', s.s); return; }
    nast('cNazev', s.nazev || ''); $('cNazev').placeholder = tr(O.nazevPasu(Object.assign({}, s, { nazev: '' }))); $('cMat').innerHTML = U.pr.materialy.map(m => `<option value="${esc(m.id)}">${esc(m.nazev)}</option>`).join(''); nast('cMat', mat(s.mat || p.mat).id);
    nast('cY', r1(s.y)); nast('cH', r1(s.h)); nast('cOtocit', s.otocit); nast('cNaSpare', s.naSpare); $('cZarov').innerHTML = ZAROV[s.druh].concat(s.zarov === 'vlastni' ? [['vlastni', 'navazuje na sousední stěnu']] : []).map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join(''); nast('cZarov', s.zarov);
    if (zona) { nast('cX', r1(s.x)); nast('cW', r1(s.w)); nast('cVzor', s.vzor); nast('cUhel', s.uhel); } $('popCSpara').textContent = zona ? 'Držet na spárách okolního vzoru' : 'Držet na spáře a posunout obklad nad pásem';
  }
  haky.kresli.push(vypisCasti);
  $('casti').addEventListener('click', e => { const b = e.target.closest('button'), p = pl(); if (!b) return; if (b.dataset.c) { const v = U.vyb; U.vyb = v && v.id === b.dataset.c ? null : { typ: b.dataset.typ, id: b.dataset.c }; U.vypisOtvory(); U.kresli(); } else { p.pasy = p.pasy.filter(z => z.id !== b.dataset.cx); p.dilatace = p.dilatace.filter(z => z.id !== b.dataset.cx); U.vyb = null; U.hotovo(); } });
  const pole = (id, f) => naZmenu(id, v => { const s = vyb(); if (s) f(s, v); });
  pole('cNazev', (s, v) => { if (v.trim()) s.nazev = v.trim(); else delete s.nazev; }); pole('cMat', (s, v) => { const m = mat(v), byla = mat(s.mat || pl().mat); if (s.druh === 'pas' && Math.abs(s.h - (s.otocit ? byla.a : byla.b)) < 0.6) s.h = s.otocit ? m.a : m.b; s.mat = v; });
  pole('cX', (s, v) => { if (s.osa) s.v = v; else s.x = v; }); pole('cY', (s, v) => { if (s.osa) s.v = v; else s.y = v; }); pole('cW', (s, v) => { s.w = v; }); pole('cH', (s, v) => { s.h = v; }); pole('cVzor', (s, v) => { s.vzor = v; }); pole('cUhel', (s, v) => { s.uhel = v; }); pole('cZarov', (s, v) => { s.zarov = v; }); pole('cOtocit', (s, v) => { s.otocit = v; }); pole('cNaSpare', (s, v) => { s.naSpare = v; }); pole('cSirka', (s, v) => { s.s = v; });
  pole('cOsa', (s, v) => { const b = O.box(pl().body); s.osa = v; s.v = v === 'x' ? (b[0] + b[2]) / 2 : (b[1] + b[3]) / 2; });
  /** Dlaždice pro pás: už použitá listela, jinak nová v barvě, která se od obkladu liší. */
  function listela() { const p = pl(), m = mat(p.mat), M0 = U.pr.materialy.find(x => x.tvar !== 'sestihran' && Math.min(x.a, x.b) <= 120 && x.id !== p.mat && x.id !== p.mat2); if (M0) return M0; const s = m.tvar === 'sestihran' ? 200 : Math.max(m.a, m.b), n = O.novyMaterial({ nazev: tr('Listela'), a: s, b: 50, tl: m.tl, barva: '#3f7d8c', ksBal: 0, cenaM2: 1200 }); U.pr.materialy.push(n); return n; }
  const vyber = (typ, x) => { U.vyb = { typ, id: x.id }; U.nastroj = 'tvar'; $('skCasti').open = true; U.hotovo(); };
  const P1 = haky.prikazy;
  P1.pas = () => { const p = pl(), b = O.box(p.body), m = listela(), z = O.novyPas({ y: r1(b[1] + (b[3] - b[1]) * 0.55), h: Math.min(m.a, m.b), otocit: m.a < m.b, mat: m.id }), k = (p.pasy.push(z), O.zlomy(p, U.pr.materialy).y.find(q => q.z === z)); if (k && z.naSpare && O.prubezna(p, U.pr.materialy, 'y')) z.y = r1(k.y); vyber('pas', z); };
  P1.zona = () => { const p = pl(), b = O.box(p.body), w = b[2] - b[0], h = b[3] - b[1], m = U.pr.materialy.find(x => x.id !== p.mat && x.tvar !== 'sestihran') || (() => { const n = O.novyMaterial({ nazev: tr('Zóna') + ' 20 × 20', a: 200, b: 200, tl: mat(p.mat).tl, barva: '#6f93a8', ksBal: 0, cenaM2: 600 }); U.pr.materialy.push(n); return n; })(), z = O.novaZona({ x: r1(b[0] + w * 0.3), y: r1(b[1] + h * 0.3), w: r1(w * 0.4), h: r1(h * 0.4), mat: m.id }), q = O.zonaBox(p, U.pr.materialy, z); Object.assign(z, { x: r1(q[0]), y: r1(q[1]), w: r1(q[2] - q[0]), h: r1(q[3] - q[1]) }); p.pasy.push(z);
    let nej = null; for (const q2 of ['dlazdice', 'spara', 'roh']) { z.zarov = q2; const r = O.rozloz(p, U.pr.materialy), s = r.chyba ? 1e9 : r.uzkych * 1000 + r.rezanych; if (!nej || s < nej[0]) nej = [s, q2]; } z.zarov = nej[1]; vyber('pas', z); };
  P1.dilatace = () => { const p = pl(), b = O.box(p.body), x = b[2] - b[0] >= b[3] - b[1], d = { id: O.noveId('d'), osa: x ? 'x' : 'y', v: r1(x ? (b[0] + b[2]) / 2 : (b[1] + b[3]) / 2), s: 5 }; p.dilatace.push(d); vyber('dil', d); };
  function navrhDilatace(i) { const p = U.pr.plochy[i], n = MI.navrhniDilataci(p, U.pr.materialy); if (n) U.hotovo(); Dialog.info(n ? `Přidáno dilatačních spár: ${n}. Leží na spárách vzoru, kde to jde.` : 'Tahle plocha další dilatační spáru nepotřebuje.'); }
  P1.dilNavrh = () => navrhDilatace(U.pr.aktivni); $('zKontrola').addEventListener('click', e => { const b = e.target.closest('[data-dilnavrh]'); if (b) { U.prepni(+b.dataset.dilnavrh); navrhDilatace(+b.dataset.dilnavrh); } });
  $('nabOtvor').insertAdjacentHTML('afterbegin', '<div class="titulek">Otvor</div>'); $('nabOtvor').insertAdjacentHTML('beforeend', '<div class="titulek">Obklad</div><button class="tl" data-prikaz="pas">🎀 Pás listely nebo mozaiky</button><button class="tl" data-prikaz="zona">🔲 Zóna s jiným obkladem</button><button class="tl" data-prikaz="dilatace">╎ Dilatační spára</button>');

  /* ---------- místnost: vzor přes rohy, lišty, hydroizolace, sokl ---------- */
  P1.dokola = () => { const p = pl(); if (p.typ !== 'stena') return Dialog.info('Vyberte stěnu, od které má vzor běžet.'); const m = MI.sestav(U.pr), v = MI.vedDokola(U.pr, U.pr.aktivni, m); if (!v.stran) return Dialog.info('Tahle stěna s žádnou jinou nesousedí. Zkontrolujte pořadí stěn a rozměry podlahy.'); sirky(); U.pr.nakup.pary = true; U.hotovo(); Dialog.info(v.zbytek ? `Vzor běží přes všechny rohy. Nesedí jen v rohu ${jm(v.zbytek.a)}/${jm(v.zbytek.b)}, o ${c1(v.zbytek.mm)} mm.` : 'Vzor běží přes všechny rohy.'); };
  P1.zPodlahy = () => { if (pl().typ !== 'stena') return Dialog.info('Vyberte stěnu, na kterou má vzor podlahy pokračovat.'); if (!MI.zPodlahy(U.pr, U.pr.aktivni)) return Dialog.info('Stěna nestojí u žádné hrany podlahy. Srovnejte rozměry, nebo hranu vyberte v části Místnost.'); sirky(); U.pr.nakup.pary = true; U.hotovo(); Dialog.info('Dlažba teď pokračuje z podlahy na stěnu.'); };
  P1.podlePodlahy = () => { if (pl().typ !== 'stena') return Dialog.info('Vyberte stěnu, jejíž spáry se mají srovnat.'); const v = MI.srovnejSPodlahou(U.pr, U.pr.aktivni); if (!v) return Dialog.info('Srovnat jde jen stěna u hrany podlahy, když mají oba vzory průběžné spáry kolmé k té hraně.'); sirky(); U.hotovo(); Dialog.info(v.shodnych === v.celkem ? 'Svislé spáry na stěně a na podlaze lícují.' : `Lícuje ${v.shodnych} z ${v.celkem} spár, dlaždice mají jinou šířku. Srovnaná je ta uprostřed.`); };
  function vypisMistnost() {
    const p = pl(), st = p.typ === 'stena', g = M(), m = g.mista[U.pr.aktivni], f = U.pr.plochy.findIndex(q => q.typ === 'podlaha'), E = f >= 0 ? MI.hrany(U.pr.plochy[g.skupiny[m.skup].podlaha == null ? f : g.skupiny[m.skup].podlaha]) : [];
    $('obStena').hidden = !st; nast('fVyska0', p.vyska0); $('obHrana').hidden = f < 0; $('obRoh').hidden = f >= 0 || !U.pr.plochy.slice(0, U.pr.aktivni).some(q => q.typ === 'stena'); nast('fRoh', p.roh);
    $('fHrana').innerHTML = `<option value="">${p.hrana == null && m.hrana != null ? `podle délky (hrana ${m.hrana + 1})` : 'podle délky'}</option>` + E.map(e => `<option value="${e.i}">hrana ${e.i + 1}: ${c1(e.L)} mm</option>`).join('') + '<option value="-1">nikde</option>'; nast('fHrana', p.hrana == null ? '' : String(p.hrana)); $('obHranaOd').hidden = p.hrana == null || p.hrana < 0; nast('fHranaOd', p.hranaOd);
    $('listy').querySelectorAll('[data-lista]').forEach(i => { i.checked = !!p.listy[i.dataset.lista]; }); nast('fHydro', !!p.hydro); $('obHydro').hidden = !p.hydro || !st; if (p.hydro) { nast('fHydroVys', p.hydro.vys); nast('fHydroOd', p.hydro.od); nast('fHydroDo', p.hydro.do); }
    $('obSokl').hidden = st; nast('fSokl', !!p.sokl); $('obSoklPole').hidden = !p.sokl; if (p.sokl) { nast('fSoklVys', p.sokl.vys); nast('fSoklDvere', p.sokl.dvere); }
    $('poznMistnost').textContent = st && f >= 0 && m.hrana == null ? 'Stěna délkou nesedí k žádné hraně podlahy, ve 3D stojí vedle.' : ''; $('poznMistnost').hidden = !$('poznMistnost').textContent;
    const n = U.pr.nakup; for (const [id, k] of NAK) nast(id, n[k]); $('nPary').disabled = !n.odrezky;
  }
  const NAK = [['nPary', 'pary'], ['nLista', 'lista'], ['nListaCena', 'listaCena'], ['nListyRohy', 'listyRohy'], ['nPrahy', 'prahy'], ['nHydroStena', 'hydroStena'], ['nHydroPodlaha', 'hydroPodlaha'], ['nHydroBal', 'hydroBal'], ['nHydroCena', 'hydroCena'], ['nPaskaBal', 'paskaBal'], ['nPaskaCena', 'paskaCena'], ['nManzetaCena', 'manzetaCena']];
  for (const [id, k] of NAK) naZmenu(id, v => { U.pr.nakup[k] = v; });
  naZmenu('fVyska0', v => { pl().vyska0 = v; }); naZmenu('fHrana', v => { pl().hrana = v === '' ? null : +v; pl().hranaOd = 0; }); naZmenu('fHranaOd', v => { pl().hranaOd = v; }); naZmenu('fRoh', v => { pl().roh = v; });
  $('listy').addEventListener('change', e => { const k = e.target.dataset.lista; if (k) { pl().listy[k] = e.target.checked; U.hotovo(); } });
  naZmenu('fHydro', v => { pl().hydro = v ? { vys: Math.min(2000, MI.vyska(pl())), od: null, do: null } : null; }); naZmenu('fHydroVys', v => { pl().hydro.vys = v; }); for (const [id, k] of [['fHydroOd', 'od'], ['fHydroDo', 'do']]) $(id).addEventListener('change', e => { pl().hydro[k] = cisloNeboNic(e.target); U.hotovo(); });
  naZmenu('fSokl', v => { pl().sokl = v ? { vys: 80, dvere: 800 } : null; }); naZmenu('fSoklVys', v => { pl().sokl.vys = v; }); naZmenu('fSoklDvere', v => { pl().sokl.dvere = v; });

  /* celá místnost najednou */
  P1.mistnost = () => { const f = U.pr.plochy.some(p => p.typ === 'podlaha'); $('kTvar').querySelector('[value=podlaha]').disabled = !f; if (!f && $('kTvar').value === 'podlaha') $('kTvar').value = 'obd'; tvarMistnosti(); $('dlgMistnost').showModal(); };
  function tvarMistnosti() { const t = $('kTvar').value; $('obKL').hidden = t !== 'L'; $('kS').closest('div').hidden = $('kD').closest('div').hidden = t === 'podlaha'; $('kNovy').hidden = t === 'podlaha'; $('kPodlaha').closest('label').hidden = t === 'podlaha'; $('kDokola').closest('label').hidden = $('kV').closest('div').hidden = $('kPodlaha').checked && t !== 'podlaha'; }
  $('kTvar').addEventListener('change', tvarMistnosti); $('kPodlaha').addEventListener('change', tvarMistnosti);
  function zalozMistnost(novy) {
    const t = $('kTvar').value, w = U.cislo($('kS')) || 2600, h = U.cislo($('kD')) || 1900, vy = U.cislo($('kV')) || 2100, jenPod = t !== 'podlaha' && $('kPodlaha').checked, stara = U.pr.plochy.find(p => p.typ === 'podlaha' && (p === pl() || pl().typ !== 'podlaha'));
    const w2 = O.cl(U.cislo($('kS2')) || w / 3, 50, w - 50), h2 = O.cl(U.cislo($('kD2')) || h / 3, 50, h - 50), body = t === 'L' ? O.tvarL(w, h, w - w2, h - h2) : O.obdelnik(w, h);
    const zs = U.pr.plochy.find(p => p.typ === 'stena') || null, zp = U.pr.plochy.find(p => p.typ === 'podlaha') || null, zak = pl(), vz = q => { const o = {}; for (const k of MI.VZOR_POLE) o[k] = q[k]; o.mez = q.mez; return o; };
    const x = novy ? O.novyProjekt({ nazev: tr('Nová místnost'), materialy: [O.novyMaterial({ nazev: tr('Obklad') + ' 60 × 30', a: 600, b: 300 }), O.novyMaterial({ nazev: tr('Dlažba') + ' 60 × 60', a: 600, b: 600, barva: '#a9aeb2', ksBal: 4 })] }) : U.pr;
    const pod = t === 'podlaha' ? stara : O.novaPlocha(Object.assign({ typ: 'podlaha' }, novy ? { mat: x.materialy[1].id } : vz(zp || zak), { nazev: tr('Podlaha'), body, okraj: 5, mez: 100 }));
    const vzS = novy ? { mat: x.materialy[0].id, vzor: 'strih', spara: 3, mez: 60 } : vz(zs || zak), W = jenPod ? [] : MI.stenyKolem(pod, vy, Object.assign({ okraj: 3 }, vzS)); W.forEach((p, i) => { p.nazev = tr('Stěna') + ' ' + (x.plochy.filter(q => q.typ === 'stena').length + i + 1); }); if (jenPod) pod.sokl = { vys: 80, dvere: 800 };
    const od = x.plochy.length; if (t === 'podlaha') x.plochy.splice(x.plochy.indexOf(stara), 0, ...W); else x.plochy.push(...W, pod); const nove = t === 'podlaha' ? W : [...W, pod], dil = Object.assign({}, x, { plochy: nove }), g = O.hledejVse(dil, 'vyvazene'); while (!g.next().done) { /* dopočítat */ }
    if (W.length > 1 && $('kDokola').checked) { MI.dokolaNejlepsi(Object.assign({}, dil, { plochy: t === 'podlaha' ? [...W, pod] : nove })); x.nakup.pary = true; } for (const p of nove) { p.ox = r1(p.ox); p.oy = r1(p.oy); }
    $('dlgMistnost').close(); if (novy) U.nactiProjekt(x); else { x.aktivni = t === 'podlaha' ? x.plochy.indexOf(W[0]) : od; U.vyb = null; U.sedni(); U.hotovo(); } Dialog.info(`Přidáno ploch: ${nove.length}. Okna, dveře a vývody doplňte v nabídce Prvek.`);
  }
  $('kNovy').addEventListener('click', () => zalozMistnost(true)); $('kPridat').addEventListener('click', () => zalozMistnost(false));

  /* ---------- postup ---------- */
  function vypisPostup() { if ($('zPostup').hidden || !U.N) return; $('zPostup').innerHTML = '<ol class="kroky">' + MI.postup(U.pr, U.RR, U.N).map(k => `<li><b>${esc(k.nadpis)}</b>${k.radky.map(t => `<p>${esc(t)}</p>`).join('')}</li>`).join('') + '</ol><p class="pozn">Obvyklé pořadí prací. Přednost má návod výrobce lepidla, hydroizolace a lišt.</p><div class="tlacitka"><button class="tl" data-prikaz="z-poradi">Pořadí v plánu</button><button class="tl" data-prikaz="p3d">🧊 Přehrát ve 3D</button></div>'; }
  haky.vse.push(vypisPostup, vypisMistnost); haky.kresli.push(vypisMistnost);

  /* ---------- 3D ---------- */
  let D3 = null, klic3 = '', otevira = false; const je3d = () => !$('p3d').hidden;
  const klicDat = () => JSON.stringify([U.pr.id, U.pr.plochy, U.pr.materialy, U.pr.nakup.listyRohy, U.pr.nakup.prahy]);
  function data3() { if (!D3 || !je3d() || !U.N) return; const k = klicDat(); if (k !== klic3) { klic3 = k; D3.nastav({ pr: U.pr, RR: U.RR, M: MI.sestav(U.pr) }); D3.postup(null); popisky(); posuvnik(D3.celkem(), D3.celkem(), false); } else D3.vyznac(U.pr.aktivni); $('p3dPopisky').querySelectorAll('b').forEach((b, i) => b.classList.toggle('akt', i === U.pr.aktivni)); }
  haky.vse.push(data3); let kotvy = [];
  function popisky() { const g = MI.sestav(U.pr); kotvy = U.pr.plochy.map((p, i) => { const b = O.box(p.body), m = g.mista[i]; return { m, q: MI.bod(m, (b[0] + b[2]) / 2, p.typ === 'stena' ? b[3] + 110 : (b[1] + b[3]) / 2, 10) }; }); $('p3dPopisky').innerHTML = U.pr.plochy.map((p, i) => `<b class="${i === U.pr.aktivni ? 'akt' : ''}">${O.pismeno(i)}</b>`).join(''); }
  const umisti = (f, celem) => { const B = $('p3dPopisky').children, k = D3.P, uv = k.rezim === 'uvnitr'; for (let i = 0; i < B.length && i < kotvy.length; i++) { const s = f(kotvy[i].q); B[i].style.display = s && !(uv && U.pr.plochy[i].typ === 'podlaha') ? '' : 'none'; B[i].style.opacity = celem(i) ? '' : '.45'; if (s) { B[i].style.left = Math.round(s[0]) + 'px'; B[i].style.top = Math.round(s[1]) + 'px'; } } };
  function posuvnik(n, max, hraje) { const s = $('p3dPostup'); s.max = max; s.value = n; $('p3dPocet').textContent = `${n} / ${max}`; $('p3dHraj').textContent = hraje ? '⏸' : '▶'; }
  const tema = () => { if (!D3) return; const s = getComputedStyle(document.documentElement), b = n => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = '#888'; c.fillStyle = s.getPropertyValue(n).trim(); return c.fillStyle; }; D3.tema(b('--bg-deep'), b('--accent')); };
  async function prepni3d(zap = !je3d()) {
    if (otevira) return; if (zap && !D3) {
      otevira = true; try { if (!window.THREE) await U.skript('lib/three.r128.min.js'); } catch (e) { otevira = false; return Dialog.chyba('3D se nepodařilo načíst.'); }
      $('p3d').hidden = false; D3 = window.OBKLADY_3D.vytvor($('p3d'), { vyber: i => U.prepni(i), poSnimku: umisti, naPostup: posuvnik, naDotek: () => document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; }), ztrata: () => { zavri3d(); Dialog.chyba('Grafika 3D pohled ukončila. Otevřete ho znovu.'); } }); otevira = false;
      if (!D3) { $('p3d').hidden = true; return Dialog.chyba('Prohlížeč nebo grafika neumí WebGL, 3D pohled nejde.'); } klic3 = ''; $('p3d').insertBefore(D3.platno, $('p3d').firstChild); D3.platno.setAttribute('aria-label', tr('Místnost ve 3D, šipkami se otáčí')); tema(); new ResizeObserver(() => { if (D3 && je3d()) D3.velikost(); }).observe($('p3d'));
    }
    $('p3d').hidden = !zap; $('platno').classList.toggle('je3d', zap); $('tl2d').setAttribute('aria-pressed', String(!zap)); $('tl3d').setAttribute('aria-pressed', String(zap)); if (zap) { D3.velikost(); if (!U.N) U.prepocti(); data3(); D3.kresli(); } else { if (D3.hraje) D3.hraj(false); U.kresli(); }
  }
  function zavri3d() { if (!D3) return; const d = D3; prepni3d(false); D3 = null; d.zrus(); }
  P1.p3d = () => { prepni3d(); }; $('tl2d').addEventListener('click', () => { if (je3d()) prepni3d(false); }); $('tl3d').addEventListener('click', () => { if (!je3d()) prepni3d(true); });
  document.querySelectorAll('[data-pohled]').forEach(b => b.addEventListener('click', () => D3 && D3.pohled(b.dataset.pohled))); $('p3dPostup').addEventListener('input', e => { if (D3.hraje) D3.hraj(false); const n = +e.target.value; D3.postup(n); posuvnik(n, D3.celkem(), false); }); $('p3dHraj').addEventListener('click', () => D3.hraj(!D3.hraje));
  P1.plus = () => { if (!je3d()) return false; D3.priblizit(1.25); }; P1.minus = () => { if (!je3d()) return false; D3.priblizit(0.8); }; P1.prizpusobit = () => { if (!je3d()) return false; D3.pohled(D3.P.rezim); };
  P1.png3d = async () => { if (!D3 || !je3d()) await prepni3d(true); if (!D3) return; const u = D3.obrazek(2400); U.stahni(await (await fetch(u)).blob(), U.jmeno() + '_3D.png'); };
  new MutationObserver(tema).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-paleta'] });

  /* ---------- řezání na stavbě ---------- */
  const KP = 'webapp_obklady_protokol'; let zamek = null, rozbalene = new Set(), karty = [];
  const stavP = () => { const s = U.cti(KP, {}); return s && typeof s === 'object' && !Array.isArray(s) ? s : {}; }, hotove = () => (stavP()[U.pr.id] || {}).h || {};
  function zapisP(k, n) { const s = stavP(), z = s[U.pr.id] || { h: {} }; if (n > 0) z.h[k] = n; else delete z.h[k]; z.cas = Date.now(); s[U.pr.id] = z; const K = Object.keys(s); if (K.length > 60) K.sort((a, b) => s[a].cas - s[b].cas).slice(0, K.length - 60).forEach(q => delete s[q]); U.pis(KP, s); }
  /** Otisk kusu: když se po změně plánu nezmění tvar, odškrtnutí zůstane. */
  const otisk = k => k.w.toFixed(0) + 'x' + k.h.toFixed(0) + '.' + k.plocha.toFixed(0);
  function sestavKarty() {
    const N = U.N, V0 = []; if ($('rPodle').value === 'dlazdice') { for (const r of N.radky) for (const g of O.skupinyRezu(r.zasoba)) V0.push({ k: 'd' + r.m.id + '|' + g.z.kusy.map(u => (u.k.znacka || '').replace(/\d+$/, '') + otisk(u.k)).sort().join('+'), ks: g.ks, m: r.m, z: g.z, kusy: g.z.kusy.map(u => ({ zn: u.k.znacka || String(u.k.cislo), t: { a: u.a, b: u.b, m: r.m, kus: u.k } })) }); }
    else { U.RR.forEach((R, i) => { if (!R.chyba) for (const t of R.typy) V0.push({ k: 'p' + U.pr.plochy[i].id + '|' + t.m.id + otisk(t.kus), ks: t.pocet, m: t.m, plocha: i, kusy: [{ zn: jm(i) + t.cislo, t }] }); }); for (const t of N.sokl.typy) V0.push({ k: 's' + t.m.id + otisk(t.kus), ks: t.pocet, m: t.m, plocha: -1, kusy: [{ zn: 'S' + t.cislo, t }] }); }
    // stejný otisk dvakrát (zrcadlové kusy) dostane pořadí
    const vid = new Map(); for (const x of V0) { const n = vid.get(x.k) || 0; vid.set(x.k, n + 1); if (n) x.k += '#' + n; } return V0;
  }
  const kresba = (a, w, h) => `<svg viewBox="0 0 ${w} ${h}" font-family="Liberation Sans, Arial, sans-serif">${P.vnitrekSvg({ w, h, prvky: a })}</svg>`;
  function vypisProtokol() {
    if (!$('dlgProtokol').open) return; const H = hotove(); karty = sestavKarty(); let cel = 0, hot = 0, nad = null; const jen = $('rZbyva').checked, S = [];
    karty.forEach((x, i) => {
      const n = Math.min(x.ks, H[x.k] || 0); cel += x.ks; hot += n; if (jen && n >= x.ks) return; const sk = x.plocha == null ? x.m.nazev : x.plocha < 0 ? tr('Sokl') : `${jm(x.plocha)} ${U.pr.plochy[x.plocha].nazev}`;
      if (sk !== nad) { nad = sk; S.push(`<h3 class="nad" style="grid-column:1/-1;margin:6px 0 0" data-i18n="ne">${esc(sk)}</h3>`); }
      const obr = x.z ? kresba(V.kartaDlazdice(x.z, 1, 1, 38, 38 * Math.min(1.3, Math.max(0.5, x.z.b / x.z.a))), 40, 2 + 38 * Math.min(1.3, Math.max(0.5, x.z.b / x.z.a))) : kresba(V.kartaKusu(x.kusy[0].t, 0, 0, 40, 32, { okraj: 6, vel: 3 }), 40, 32);
      S.push(`<div class="prK${n >= x.ks ? ' hotovo' : ''}" data-k="${i}"><button class="obr" data-det aria-expanded="${rozbalene.has(x.k)}" title="Ukázat rozměry" aria-label="Ukázat rozměry"><span data-i18n="ne">${obr}</span></button><div class="kusy" data-i18n="ne">${x.kusy.map(q => `<div><b>${esc(q.zn)}</b> ${c1(q.t.kus.w)} × ${c1(q.t.kus.h)}</div>`).join('')}</div>` + (rozbalene.has(x.k) ? `<div class="detail" data-i18n="ne">${x.kusy.map(q => `<figure><figcaption>${esc(q.zn)}</figcaption>${kresba(V.kartaKusu(q.t, 0, 0, 62, 50, { okraj: 7, vel: 3 }), 62, 50)}</figure>`).join('')}</div>` : '') + `<div class="ovl"><button class="tl" data-min aria-label="Ubrat" ${n ? '' : 'disabled'}>−</button><button class="tl plus" data-plus ${n >= x.ks ? 'disabled' : ''}>${n >= x.ks ? '✅ Hotovo' : '✓ Nařezáno'} <span data-i18n="ne">${n} / ${x.ks}</span></button></div></div>`);
    });
    $('rKarty').innerHTML = S.join('') || `<p style="grid-column:1/-1">${karty.length ? 'Všechno je nařezané.' : 'V projektu se nic neřeže.'}</p>`; $('rPostup').textContent = `${hot} / ${cel}`; $('rPruh').style.width = (cel ? 100 * hot / cel : 0) + '%';
  }
  $('rKarty').addEventListener('click', e => { const b = e.target.closest('button'), k = e.target.closest('[data-k]'); if (!b || !k) return; const x = karty[+k.dataset.k]; if (b.dataset.det != null) { if (rozbalene.has(x.k)) rozbalene.delete(x.k); else rozbalene.add(x.k); } else zapisP(x.k, O.cl((hotove()[x.k] || 0) + (b.dataset.plus != null ? 1 : -1), 0, x.ks)); const y = $('dlgProtokol').querySelector('.telo').scrollTop; vypisProtokol(); $('dlgProtokol').querySelector('.telo').scrollTop = y; });
  $('rPodle').addEventListener('change', vypisProtokol); $('rZbyva').addEventListener('change', vypisProtokol); $('rNulovat').addEventListener('click', async () => { if (await Dialog.potvrd('Vymazat všechna odškrtnutí u tohoto projektu?')) { const s = stavP(); delete s[U.pr.id]; U.pis(KP, s); vypisProtokol(); } });
  P1.protokol = () => { U.prepocti(); $('dlgProtokol').showModal(); vypisProtokol(); if (navigator.wakeLock) navigator.wakeLock.request('screen').then(z => { zamek = z; if (!$('dlgProtokol').open) z.release(); }).catch(() => {}); }; $('dlgProtokol').addEventListener('close', () => { if (zamek) zamek.release().catch(() => {}); zamek = null; });

  /* ---------- odkaz ---------- */
  const do64 = B => { let s = ''; for (let i = 0; i < B.length; i += 8192) s += String.fromCharCode.apply(null, B.subarray(i, i + 8192)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, z64 = t => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const proud = async (B, S) => new Uint8Array(await new Response(new Blob([B]).stream().pipeThrough(S)).arrayBuffer());
  async function odkaz(co) { const x = O.kopie(U.pr); delete x.id; const B = new TextEncoder().encode(JSON.stringify(x)), Z = window.CompressionStream ? 'z' + do64(await proud(B, new CompressionStream('deflate-raw'))) : 'j' + do64(B); return location.href.split('#')[0] + '#' + co + '=' + Z; }
  async function sdilej(co) { let u; try { u = await odkaz(co); } catch (e) { return Dialog.chyba('Odkaz se nepodařilo vytvořit.'); } if (u.length > 60000) return Dialog.chyba('Projekt je na odkaz moc velký, pošlete ho jako soubor.'); if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: U.pr.nazev, url: u }); return; } catch (e) { if (e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(u); Dialog.info('Odkaz je ve schránce. Je v něm celý projekt, na žádný server se neposílá.'); } catch (e) { Dialog.zeptej('Zkopírujte odkaz', u); } }
  P1.sdilet = () => { sdilej('p'); }; P1.sdiletRezy = () => { sdilej('r'); };
  async function zOdkazu() {
    const m = /^#(p|r)=([zj])([\w-]+)$/.exec(location.hash); if (!m) return; let x = null; try { const B = z64(m[3]); x = O.normalizuj(JSON.parse(new TextDecoder().decode(m[2] === 'z' ? await proud(B, new DecompressionStream('deflate-raw')) : B))); } catch (e) { /* poškozený odkaz */ }
    history.replaceState(null, '', location.pathname + location.search); if (!x) return Dialog.chyba('Odkaz je poškozený nebo neúplný.');
    let h = 5381; for (let i = 0; i < m[3].length; i++) h = (Math.imul(h, 33) ^ m[3].charCodeAt(i)) >>> 0; x.id = 'odkaz' + h.toString(36);   // stejný odkaz = stejný projekt, odškrtané řezy zůstanou
    const z = U.moje().find(q => q.id === x.id); let y = null; try { y = z && O.normalizuj(JSON.parse(z.data)); } catch (e) { /* vadný záznam */ }
    if (y) { const o = q => { const w = O.normalizuj(O.kopie(q)); delete w.id; delete w.aktivni; return JSON.stringify(w); }; if (o(y) !== o(x)) { if (await Dialog.potvrd('Projekt z tohoto odkazu už tu máte a mezitím jste ho upravili. Co se má otevřít?', { ok: 'Moje úpravy', zrus: 'Původní z odkazu' })) x = y; else x.id = O.noveId('obk'); } }
    U.nactiProjekt(x); if (m[1] === 'r') P1.protokol(); else Dialog.info('Projekt z odkazu je načtený.');
  }
  addEventListener('hashchange', zOdkazu); addEventListener('storage', e => { if (e.key === KP) vypisProtokol(); });

  /* ---------- porovnání variant ---------- */
  const VZORY_V = [{ k: 'strih', vzor: 'strih', nazev: 'na střih' }, { k: 'v50', vzor: 'vazba', posun: 50, nazev: 'vazba o polovinu' }, { k: 'v33', vzor: 'vazba', posun: 33.3333, nazev: 'vazba o třetinu' }, { k: 'd45', vzor: 'strih', uhel: 45, nazev: 'diagonálně 45°' }, { k: 'str', vzor: 'stromecek', nazev: 'stromeček' }]; let formaty = [], vysl = null, behV = 0;
  const popF = f => `${c1(f.a / 10)} × ${c1(f.b / 10)} cm`;
  P1.varianty = () => {
    const p = pl(), m = mat(p.mat), lez = m.a > m.b; formaty = U.pr.materialy.filter(x => x.tvar !== 'sestihran' && Math.max(x.a, x.b) >= 95 && Math.min(x.a, x.b) >= 70).map(x => Object.assign({}, x, { zProjektu: true, zap: x.id === m.id }));
    for (const f of O.FORMATY) { const [a, b] = lez ? [Math.max(f[0], f[1]), Math.min(f[0], f[1])] : f; if (!formaty.some(x => Math.abs(Math.max(x.a, x.b) - Math.max(a, b)) < 3 && Math.abs(Math.min(x.a, x.b) - Math.min(a, b)) < 3)) formaty.push({ a, b, tl: f[2], ksBal: 0, barva: m.barva, smer: false, zap: ['300x300', '300x600', '600x600'].includes(Math.min(a, b) + 'x' + Math.max(a, b)) }); }
    $('aFormaty').innerHTML = formaty.map((f, i) => `<label><input type="checkbox" data-f="${i}" ${f.zap ? 'checked' : ''}> <span>${f.zProjektu ? '★ ' : ''}${popF(f)}</span></label>`).join(''); if (!$('aVzory').children.length) $('aVzory').innerHTML = VZORY_V.map((v, i) => `<label><input type="checkbox" data-v="${i}" ${i < 3 ? 'checked' : ''}> <span>${v.nazev}</span></label>`).join('');
    $('aCena').value = m.cenaM2; $('aVysledky').innerHTML = ''; $('aRozsah').value = 'tato'; $('aRozsah').disabled = U.pr.plochy.filter(q => q.mat === p.mat).length < 2; $('dlgVarianty').showModal();
  };
  $('dlgVarianty').addEventListener('close', () => { behV++; });
  $('aSpocitat').addEventListener('click', () => {
    const p = pl(), F = [...$('aFormaty').querySelectorAll(':checked')].map(q => formaty[+q.dataset.f]).map(f => (f.zProjektu ? f : Object.assign({}, f, { cenaM2: U.cislo($('aCena')) || 0 }))), Z = [...$('aVzory').querySelectorAll(':checked')].map(q => VZORY_V[+q.dataset.v]); if (!F.length || !Z.length) return Dialog.info('Vyberte aspoň jeden formát a jeden vzor.');
    const R = $('aRozsah').value === 'vse' ? U.pr.plochy.map((q, i) => i).filter(i => U.pr.plochy[i].mat === p.mat) : [U.pr.aktivni], g = MI.varianty(U.pr, F, Z, R), id = ++behV; $('aSpocitat').disabled = true; $('aPrubeh').hidden = false; $('aVysledky').innerHTML = '';
    const kr = () => { if (id !== behV) { $('aSpocitat').disabled = false; $('aPrubeh').hidden = true; return; } const t = performance.now(); let r; do r = g.next(); while (!r.done && performance.now() - t < 24); if (!r.done) { $('aPrubeh').firstElementChild.style.width = Math.round(100 * r.value) + '%'; return setTimeout(kr, 0); } $('aSpocitat').disabled = false; $('aPrubeh').hidden = true; vysl = { R, V: r.value }; vypisVarianty(); }; kr();
  });
  function vypisVarianty() {
    if (!vysl) return; const k = $('aRadit').value, kl = v => (v.chyba ? Infinity : k === 'nejmensi' ? -(v.nejmensi == null ? 1e6 : v.nejmensi) : v[k] || 0); const S = vysl.V.map((v, i) => ({ v, i })).sort((a, b) => kl(a.v) - kl(b.v) || a.v.uzkych - b.v.uzkych);
    $('aVysledky').innerHTML = S.map(({ v, i }, n) => `<button class="volba" data-i="${i}" ${v.chyba ? 'disabled' : ''}>${v.chyba ? '' : U.nahledPlochy(v.p0, v.R0)}<b>${n ? '' : '<span class="nejl">1.</span>'}<span data-i18n="ne">${popF(v.f)}</span></b><small><span>${v.z.nazev}</span><br>${v.chyba ? 'Nejde rozkreslit.' : `<span>koupit</span> ${v.koupit} · <span>řezaných</span> ${v.rezanych}<br><span>nejužší dořez</span> <span data-i18n="ne">${v.nejmensi == null ? '–' : c1(v.nejmensi) + ' mm'}</span>${v.uzkych ? ' ⚠' : ''}<br><span>odpad</span> ${Math.round(v.odpad * 100)} %${v.cena ? ` · <span data-i18n="ne">${cis(v.cena, 0)}&nbsp;${tr('Kč')}</span>` : ''}`}</small></button>`).join('');
  }
  $('aRadit').addEventListener('change', vypisVarianty);
  $('aVysledky').addEventListener('click', e => {
    const b = e.target.closest('[data-i]'); if (!b) return; const v = vysl.V[+b.dataset.i]; let m = v.f.zProjektu ? U.pr.materialy.find(x => x.id === v.f.id) : null; if (!m) { m = O.novyMaterial({ nazev: tr('Dlaždice') + ' ' + popF(v.f), a: v.f.a, b: v.f.b, tl: v.f.tl, barva: v.f.barva, ksBal: 0, cenaM2: v.f.cenaM2 }); U.pr.materialy.push(m); }
    vysl.R.forEach((i, j) => { const p = U.pr.plochy[i]; if (p) Object.assign(p, { mat: m.id, mat2: null, vzor: v.z.vzor, posun: v.z.posun == null ? 50 : v.z.posun, uhel: v.z.uhel || 0, stridat: false, otocit: false, dekor: {}, ox: r1(v.pocatky[j][0]), oy: r1(v.pocatky[j][1]) }); }); $('dlgVarianty').close(); U.hotovo(); Dialog.info('Varianta je v plánu. Vrátíte se tlačítkem Zpět.');
  });

  window.OBKLADY_PROFI = { get D3() { return D3; }, prepni3d, zavri3d, odkaz, zOdkazu, sestavKarty, get vysl() { return vysl; } };   // pro testy
  U.zalozka(U.gui.zal); U.vypisOtvory(); vypisMistnost(); zOdkazu();
})();
