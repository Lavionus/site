/* ============================================================
   Heritage/okna.js – úprava osoby, soubory, příbuznost, kontrola,
   statistiky a výstupy. Stav a plátno drží ui.js (window.HERITAGE_APP).
   ============================================================ */
(function () {
  'use strict';
  const A = window.HERITAGE_APP, J = window.HERITAGE, K = window.HERITAGE_KRESBA, { el, jm, T } = A, $ = id => document.getElementById(id);
  const cislo = x => (window.I18N && I18N.cislo ? I18N.cislo(x) : String(x).replace('.', ','));
  const okno = id => { const d = $(id), t = d.querySelector('.o-telo'); if (!d.open) d.showModal(); t.tabIndex = -1; t.focus({ preventScroll: true }); return d; };
  // klik mimo okno zavírá jen okna, ve kterých se nic nepíše
  for (const id of ['oPribuznost', 'oKontrola', 'oStatistiky', 'oNapoveda']) $(id).addEventListener('mousedown', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  A.prikazy.napoveda = () => okno('oNapoveda');

  /* ================= ÚPRAVA OSOBY ================= */
  let F = null;      // rozdělaný formulář: { id, nova, partneri:[{id,date,place}], foto, rodicKomu, puvodni }
  const popisek = p => `${A.obracene(p)}${J.leta(p) ? ` (${J.leta(p)})` : ''}`;
  const moznosti = (sel, seznam, prazdna, vybrana) => { sel.replaceChildren(el('option', { value: '', text: prazdna }), ...seznam.map(p => el('option', { value: p.id, data: 1, text: popisek(p) }))); sel.value = vybrana || ''; };
  const pole = (n, lab, o) => el('div', { cls: o && o.cele ? 'cele' : '' }, el('label', { for: 'f_' + n, text: lab }), el(o && o.dlouhe ? 'textarea' : 'input', { cls: 'vstup', id: 'f_' + n, rows: o && o.dlouhe ? '3' : undefined, placeholder: o && o.pr, list: o && o.list, autocomplete: 'off' }), el('div', { cls: 'chyba', id: 'ch_' + n, hidden: true }));
  const TEXTY = ['firstName', 'lastName', 'birthSurname', 'birthDate', 'birthPlace', 'deathDate', 'deathPlace', 'occupation', 'address', 'notes', 'sources'];
  function postavFormular() {
    const pohlavi = el('div', { cls: 'volby', id: 'f_gender', role: 'group', 'aria-label': 'Pohlaví' }, [['male', '♂ Muž'], ['female', '♀ Žena'], ['other', 'Neurčeno']].map(([h, t]) => el('button', { cls: 'tl', type: 'button', value: h, text: t, 'aria-pressed': 'false', on: { click: () => { F.gender = h; ukazPohlavi(); } } })));
    $('fOsoba').replaceChildren(el('div', { cls: 'pole' },
      el('div', { cls: 'cele', id: 'f_vazba', hidden: true }),
      pole('firstName', 'Jméno'), pole('lastName', 'Příjmení', { list: 'dlPrijmeni' }), pole('birthSurname', 'Rodné příjmení', { pr: 'jen když je jiné', list: 'dlPrijmeni' }),
      el('div', {}, el('span', { cls: 'lab', text: 'Pohlaví' }), pohlavi),
      el('h3', { text: 'Život' }),
      pole('birthDate', 'Narození', { pr: '7. 3. 1885, 1885, asi 1885…' }), pole('birthPlace', 'Místo narození', { list: 'dlMista' }), pole('deathDate', 'Úmrtí', { pr: '7. 3. 1885, 1885, asi 1885…' }), pole('deathPlace', 'Místo úmrtí', { list: 'dlMista' }),
      el('label', { cls: 'zas cele' }, el('input', { type: 'checkbox', id: 'f_deceased' }), 'Osoba zemřela, datum neznám'),
      pole('occupation', 'Povolání'), pole('address', 'Bydliště', { list: 'dlMista' }),
      el('h3', { text: 'Rodina' }),
      el('div', {}, el('label', { for: 'f_otec', text: 'Otec' }), el('select', { cls: 'vstup', id: 'f_otec' })), el('div', {}, el('label', { for: 'f_matka', text: 'Matka' }), el('select', { cls: 'vstup', id: 'f_matka' })),
      el('div', { cls: 'cele' }, el('span', { cls: 'lab', text: 'Partneři a svatby' }), el('div', { id: 'f_partneri' }), el('select', { cls: 'vstup', id: 'f_novyPartner', 'aria-label': 'Přidat partnera' })),
      el('h3', { text: 'Další' }),
      el('div', { cls: 'cele foto-pole', id: 'f_foto' }), pole('notes', 'Poznámky', { cele: 1, dlouhe: 1 }), pole('sources', 'Zdroje', { cele: 1, dlouhe: 1, pr: T('matrika, sčítání, odkaz…') }),
      el('datalist', { id: 'dlMista' }), el('datalist', { id: 'dlPrijmeni' })));
    $('f_novyPartner').addEventListener('change', e => { const id = e.target.value; if (id) { F.partneri.push({ id, date: '', place: '' }); ukazPartnery(); } });
    for (const n of ['birthDate', 'deathDate']) $('f_' + n).addEventListener('change', () => overDatum($('f_' + n), $('ch_' + n)));
  }
  const ukazPohlavi = () => $('f_gender').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.value === F.gender));
  function overDatum(v, ch) {
    const n = J.normalizujDatum(v.value), spatne = n === null; v.classList.toggle('chybne', spatne);
    if (ch) { ch.hidden = !spatne; ch.textContent = spatne ? 'Tomuhle datu nerozumím. Zkuste 7. 3. 1885, 3/1885, asi 1885 nebo před 1885.' : ''; }
    if (!spatne && n) v.value = J.datumHezky(n); return n;
  }
  function ukazPartnery() {
    $('f_partneri').replaceChildren(...F.partneri.map(q => el('div', { cls: 'partner' }, el('span', { data: 1, text: jm(q.id) }),
      el('input', { cls: 'vstup', value: J.datumHezky(q.date), placeholder: 'datum svatby', 'aria-label': 'Datum svatby', on: { change: e => { const n = overDatum(e.target); q.date = n === null ? e.target.value : n; q.spatne = n === null; } } }),
      el('input', { cls: 'vstup', value: q.place, placeholder: 'místo svatby', 'aria-label': 'Místo svatby', list: 'dlMista', on: { input: e => { q.place = e.target.value; } } }),
      el('button', { cls: 'btn mini danger', type: 'button', title: 'Odebrat partnerství', 'aria-label': 'Odebrat partnerství', text: '✕', on: { click: () => { F.partneri = F.partneri.filter(x => x !== q); ukazPartnery(); } } }))));
    const ma = new Set([F.id, ...F.partneri.map(q => q.id)]); moznosti($('f_novyPartner'), A.serazeni().filter(p => !ma.has(p.id)), '➕ Přidat partnera…'); $('f_novyPartner').hidden = A.lide.every(p => ma.has(p.id));
  }
  function ukazFoto() {
    $('f_foto').replaceChildren(...[F.foto ? el('img', { src: F.foto, alt: 'Fotka' }) : null, el('button', { cls: 'btn', type: 'button', text: F.foto ? '📷 Vyměnit fotku' : '📷 Přidat fotku', on: { click: () => $('fotoSoubor').click() } }), F.foto ? el('button', { cls: 'btn danger', type: 'button', text: 'Odebrat', on: { click: () => { F.foto = null; ukazFoto(); } } }) : null].filter(Boolean));
  }
  const ctiFormular = () => JSON.stringify([TEXTY.map(n => $('f_' + n).value), $('f_deceased').checked, $('f_otec').value, $('f_matka').value, F.gender, F.partneri, F.foto && F.foto.length]);

  function otevriFormular(p, o) {
    postavFormular();
    F = { id: p.id, nova: !A.R.get(p.id), gender: p.gender, foto: A.fotky[p.id] || null, rodicKomu: o.rodicKomu || null,
      partneri: o.partneri || A.R.partneri(p.id).map(id => ({ id, date: '', place: '', ...(A.R.svatba(p.id, id) || {}) })) };
    $('oOsobaNadpis').textContent = o.nadpis || (F.nova ? 'Nová osoba' : 'Upravit osobu'); $('fSmazat').hidden = F.nova;
    for (const n of TEXTY) $('f_' + n).value = /Date$/.test(n) ? J.datumHezky(p[n]) : p[n];
    $('f_deceased').checked = p.deceased; ukazPohlavi(); ukazPartnery(); ukazFoto();
    if (o.vazba) { $('f_vazba').hidden = false; $('f_vazba').replaceChildren(el('div', { cls: 'vztah', style: 'margin:0' }, el('span', { text: o.vazba }), ' ', el('b', { data: 1, text: jm(o.komu) }))); }
    // rodičem nemůže být osoba sama ani její potomek
    const zakaz = A.R.get(p.id) ? A.R.potomci(p.id, true) : new Set(o.rodicKomu ? A.R.potomci(o.rodicKomu, true) : []), s = o.rodice || J.sloty(A.R, p.id), vsichni = A.serazeni().filter(x => !zakaz.has(x.id));
    const dle = (g, v) => vsichni.filter(x => x.gender === g || x.gender === 'other' || x.id === v);
    moznosti($('f_otec'), dle('male', s.otec), 'neznámý', s.otec); moznosti($('f_matka'), dle('female', s.matka), 'neznámá', s.matka);
    const nej = k => { const m = new Map(); for (const x of A.lide) for (const q of k) if (x[q]) m.set(x[q], (m.get(x[q]) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 200).map(x => el('option', { value: x[0] })); };
    $('dlMista').replaceChildren(...nej(['birthPlace', 'deathPlace', 'address'])); $('dlPrijmeni').replaceChildren(...nej(['lastName', 'birthSurname']));
    F.puvodni = ctiFormular(); okno('oOsoba'); $('fOsoba').scrollTop = 0; $('f_firstName').focus();
  }
  A.prikazy.upravit = id => { const p = A.R.get(id || A.vybrany); if (p) otevriFormular(p, {}); };
  A.prikazy.nova = () => otevriFormular(J.prazdnaOsoba(), A.lide.length ? {} : { nadpis: 'První osoba rodokmenu' });
  A.prikazy.pridat = function (id, druh) {
    const R = A.R, k = R.get(id); if (!k) return; const g = { otec: 'male', syn: 'male', bratr: 'male', matka: 'female', dcera: 'female', sestra: 'female', partner: { male: 'female', female: 'male' }[k.gender] || 'other' }[druh], s = J.sloty(R, id), n = J.prazdnaOsoba({ gender: g }), o = { komu: id };
    if (druh === 'otec' || druh === 'matka') {
      const druhy = druh === 'otec' ? s.matka : s.otec; if (druh === 'otec') n.lastName = k.birthSurname || k.lastName;
      Object.assign(o, { nadpis: druh === 'otec' ? 'Nový otec' : 'Nová matka', vazba: druh === 'otec' ? 'Otec osoby' : 'Matka osoby', rodicKomu: id, partneri: druhy ? [{ id: druhy, date: '', place: '' }] : [] });
    } else if (druh === 'partner') Object.assign(o, { nadpis: 'Nový partner', vazba: 'Partner osoby', partneri: [{ id, date: '', place: '' }] });
    else if (druh === 'syn' || druh === 'dcera') {
      const par = R.partneriVse(id), q = par.length === 1 ? par[0] : null, jeOtec = k.gender !== 'female', otec = jeOtec ? id : q, matka = jeOtec ? q : id;
      const jmO = R.get(otec) || k; if (g === 'male' || jmO.gender !== 'male') n.lastName = jmO.lastName; else { const sestra = R.deti(id).map(R.get).find(x => x.gender === 'female'); n.lastName = sestra ? sestra.birthSurname || sestra.lastName : prechyl(jmO.lastName); }
      Object.assign(o, { nadpis: druh === 'syn' ? 'Nový syn' : 'Nová dcera', vazba: 'Dítě osoby', rodice: { otec, matka } });
    } else {
      const otec = R.get(s.otec); n.lastName = g === k.gender ? k.birthSurname || k.lastName : otec ? (g === 'female' ? prechyl(otec.lastName) : otec.lastName) : '';
      Object.assign(o, { nadpis: druh === 'bratr' ? 'Nový bratr' : 'Nová sestra', vazba: 'Sourozenec osoby', rodice: s });
    }
    otevriFormular(n, o);
  };
  // české příjmení dcery jako návrh, který jde přepsat; u nejistých tvarů nechat otcovo
  function prechyl(j) {
    if (!j || /\s/.test(j) || (window.I18N && I18N.jazyk && I18N.jazyk !== 'cs')) return j || '';
    if (/ý$/.test(j)) return j.slice(0, -1) + 'á'; if (/[íůáéó]$/.test(j)) return j;
    if (/[aeo]$/.test(j)) return j.slice(0, -1) + 'ová';
    if (/[bcdfghjklmnprstvzžščřďťňx]ek$/.test(j)) return j.slice(0, -2) + 'ková'; if (/[bcdfghjklmnprstvzžščř]ec$/.test(j)) return j.slice(0, -2) + 'cová';
    return /[bcčdďfghjklmnňprřsštťvxzž]$/.test(j) ? j + 'ová' : j;
  }
  A.prechyl = prechyl;

  let ukladam = false;
  async function ulozOsobu() {
    if (ukladam) return; const p = J.prazdnaOsoba({ ...(A.R.get(F.id) || { id: F.id }) }); let chyba = null;
    for (const n of TEXTY) p[n] = $('f_' + n).value.trim();
    for (const n of ['birthDate', 'deathDate']) { const d = overDatum($('f_' + n), $('ch_' + n)); if (d === null) chyba = chyba || $('f_' + n); else p[n] = d; }
    if (F.partneri.some(q => q.spatne)) chyba = chyba || $('f_partneri').querySelector('.chybne');
    if (!p.firstName && !p.lastName) { $('ch_firstName').hidden = false; $('ch_firstName').textContent = 'Vyplňte aspoň jméno nebo příjmení.'; chyba = $('f_firstName'); }
    if (chyba) { chyba.focus(); return; }
    p.gender = F.gender; p.deceased = $('f_deceased').checked;
    const otec = $('f_otec').value, matka = $('f_matka').value, rodice = [...new Set([otec, matka].filter(Boolean))];
    // nové rozdělení rodičů nesmí zahodit případné další zapsané rodiče (kontrola na ně upozorní)
    const st = J.sloty(A.R, F.id), dalsi = p.parents.filter(x => x !== st.otec && x !== st.matka); p.parents = [...rodice, ...dalsi.filter(x => !rodice.includes(x))];
    p.partners = F.partneri.map(q => q.id); p.marriages = {}; for (const q of F.partneri) if (q.date || q.place.trim()) p.marriages[q.id] = { date: q.date || '', place: q.place.trim() };
    const nove = A.lide.map(q => (q.id === p.id ? p : { ...q, parents: q.parents.slice(), partners: q.partners.slice(), marriages: { ...q.marriages } })); if (F.nova) nove.push(p);
    for (const q of nove) if (q.id !== p.id) {
      const ma = p.partners.includes(q.id);
      if (ma && !q.partners.includes(p.id)) q.partners.push(p.id); if (!ma) q.partners = q.partners.filter(x => x !== p.id);
      if (ma && p.marriages[q.id]) q.marriages[p.id] = { ...p.marriages[q.id] }; else delete q.marriages[p.id];
      if (q.id === F.rodicKomu && !q.parents.includes(p.id)) q.parents.push(p.id);
    }
    const vazne = l => J.kontrola(l).filter(n => n.v === 3 && n.osoby.includes(p.id)).map(n => n.text), pred = new Set(vazne(A.lide)), novy = vazne(nove).filter(t => !pred.has(t));
    ukladam = true;
    try { if (novy.length && !await Dialog.potvrd(T('Něco tu nesedí:') + '\n• ' + novy.map(T).join('\n• ') + '\n\n' + T('Uložit i tak?'), { ok: 'Uložit i tak', zrus: 'Zpět k úpravě' })) return; } finally { ukladam = false; }
    if (F.nova) Object.assign(p, mistoPro(p));
    const foto = F.foto, prvni = !A.lide.length, nova = F.nova; F = null; $('oOsoba').close();
    A.zmen(() => { A.lide = nove; if (foto) A.fotky[p.id] = foto; else delete A.fotky[p.id]; if (prvni) A.koren = p.id; });
    A.vyber(p.id, { ukaz: true });
    if (nova && !A.pos.has(p.id) && A.nast.rezim !== 'fan') Dialog.info('Osoba je uložená, jen ji současný výběr zobrazení neukazuje.');
  }
  // kde nová osoba přistane v ručním rozložení
  function mistoPro(p) {
    const W = K.W, r = p.parents.map(A.R.get).filter(Boolean), d = F.rodicKomu && A.R.get(F.rodicKomu), q = p.partners.map(A.R.get).filter(Boolean)[0];
    if (d) return A.volneMisto(d.x + (p.gender === 'female' ? 110 : -110), d.y - A.H - 80);
    if (r.length) return A.volneMisto(r.reduce((s, x) => s + x.x, 0) / r.length, Math.max(...r.map(x => x.y)) + A.H + 80);
    if (q) return A.volneMisto(q.x + W + 26, q.y); return A.lide.length ? A.stred() : { x: 0, y: 0 };
  }
  $('fOsoba').addEventListener('submit', e => { e.preventDefault(); ulozOsobu(); });
  $('fOsoba').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); document.activeElement.blur(); ulozOsobu(); } });
  $('oOsoba').addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); document.activeElement.blur(); ulozOsobu(); } });
  $('fSmazat').addEventListener('click', async () => { const id = F.id; if (await A.prikazy.smazat(id)) { F = null; $('oOsoba').close(); } });
  $('oOsoba').addEventListener('cancel', async e => {
    if (!F || ctiFormular() === F.puvodni) return; e.preventDefault();
    if (await Dialog.potvrd('Zahodit rozepsané změny?', { ok: 'Zahodit', zrus: 'Pokračovat v úpravě' })) { F = null; $('oOsoba').close(); }
  });
  // fotka se zmenší a ořízne na 4 : 5 (u obličeje je důležitější horní část)
  async function zmensi(soubor) {
    const url = URL.createObjectURL(soubor), i = new Image();
    try { i.src = url; await i.decode(); const w = i.naturalWidth, h = i.naturalHeight, sw = Math.min(w, h * 0.8), sh = Math.min(h, w * 1.25), c = document.createElement('canvas'); c.width = 320; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 320, 400); x.imageSmoothingQuality = 'high'; x.drawImage(i, (w - sw) / 2, (h - sh) * 0.3, sw, sh, 0, 0, 320, 400); return c.toDataURL('image/jpeg', 0.86); } finally { URL.revokeObjectURL(url); }
  }
  A.zmensi = zmensi;
  $('fotoSoubor').addEventListener('change', async e => { const s = e.target.files[0]; e.target.value = ''; if (!s) return; try { const f = await zmensi(s); if (F) { F.foto = f; ukazFoto(); } } catch (x) { Dialog.chyba('Tenhle obrázek nejde načíst. Zkuste JPG nebo PNG.'); } });

  /* ================= SOUBORY ================= */
  function stahni(obsah, typ, pripona, jmeno) {
    const b = obsah instanceof Blob ? obsah : new Blob([obsah], { type: typ }), a = el('a', { href: URL.createObjectURL(b), download: jmeno || nazevSouboru() + '.' + pripona }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  function nazevSouboru() { const p = A.R.get(A.koren), n = (p && (p.lastName || p.firstName) || 'rodina').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '').toLowerCase(); return `rodokmen_${n || 'rodina'}_${J.dnesIso()}`; }
  A.prikazy.zaloha = () => { stahni(J.zaloha(A.lide, A.koren, A.fotky), 'application/json', 'json'); Dialog.info('Záloha je stažená, jsou v ní osoby i fotky.'); };
  A.prikazy.gedcom = () => { stahni(J.gedcomText(A.lide).text, 'text/plain;charset=utf-8', 'ged'); Dialog.info('GEDCOM je stažený. Fotky a rozmístění karet v něm nejsou, ty jsou jen v záloze.'); };
  A.prikazy.csv = () => stahni(J.csv(A.lide), 'text/csv;charset=utf-8', 'csv');
  A.prikazy.otevrit = () => $('soubor').click();
  $('soubor').addEventListener('change', e => { const s = e.target.files[0]; e.target.value = ''; if (s) otevri(s); });
  let nacteno = null;
  async function otevri(soubor) {
    try { nacteno = { ...J.rozpoznej(await soubor.arrayBuffer()), jmeno: soubor.name }; } catch (e) { return Dialog.chyba(T(e.message)); }
    if (!nacteno.lide.length) return Dialog.chyba('V souboru nejsou žádné osoby.');
    if (!A.lide.length) return prevezmi(false);
    ukazImport();
  }
  A.otevri = otevri;
  function ukazImport() {
    const l = nacteno.lide, f = Object.keys(nacteno.fotky || {}).length, r = l.map(p => J.rok(p.birthDate)).filter(Boolean), vz = J.kontrola(l).filter(n => n.v === 3).length, dv = [T('Osob'), l.length], rad = (n, h, d) => [el('dt', { text: n }), el('dd', d ? { data: 1, text: h } : { text: h })];
    $('importTelo').replaceChildren(el('dl', { cls: 'udaje' }, rad('Soubor', nacteno.jmeno, 1), rad('Formát', nacteno.puvod, 1), rad(dv[0], String(dv[1])), r.length ? rad('Narození', r.reduce((a, b) => Math.min(a, b)) + '–' + r.reduce((a, b) => Math.max(a, b)), 1) : [], f ? rad('Fotek', String(f)) : [], vz ? rad('Závažných chyb', String(vz)) : []),
      el('p', { text: `Teď máte v rodokmenu ${A.lide.length} osob. Načtením se nahradí, nebo k nim nové přibudou. Obojí jde vrátit tlačítkem ↶.`, style: 'font-size:.88rem;line-height:1.5' }));
    okno('oImport');
  }
  function prevezmi(pridat) {
    let { lide, koren, fotky, puvod } = nacteno; $('oImport').open && $('oImport').close();
    const bezMist = puvod !== 'Heritage' || lide.length > 1 && new Set(lide.map(p => p.x + ',' + p.y)).size < lide.length * 0.7;
    if (bezMist) { const R = J.rejstrik(lide), v = J.rozlozStrom(R, new Set(R.mapa.keys()), R.get(koren) ? koren : lide[0].id, K.W, 70).pos; for (const p of lide) Object.assign(p, v.get(p.id)); }
    A.zmen(() => {
      if (pridat) {
        const n = J.precisluj(lide, fotky), pravy = Math.max(...A.lide.map(p => p.x)) + K.W + 120, levy = Math.min(...n.lide.map(p => p.x)); for (const p of n.lide) p.x += pravy - levy;
        A.lide = A.lide.concat(n.lide); A.fotky = { ...A.fotky, ...n.fotky };
      } else { A.lide = lide; A.fotky = { ...(fotky || {}) }; A.koren = lide.some(p => p.id === koren) ? koren : nejlepsiKoren(lide); A.vybrany = null; }
    });
    if (pridat && A.nast.rozsah !== 'vse') { A.nast.rozsah = 'vse'; A.ulozNast(); A.obnov(); }
    A.cely(); nacteno = null; const dv = pridat ? J.kontrola(A.lide).filter(n => n.sloucit).length : 0;
    Dialog.info(dv ? `Přidáno. Stejných osob může být ${dv} – sloučíte je v Kontrole.` : `Rodokmen je načtený, osob: ${A.lide.length}.`);
  }
  // bez určené výchozí osoby: nejmladší člověk s nejvíc známými předky
  function nejlepsiKoren(lide) { const R = J.rejstrik(lide); let v = lide[0], n = -1; for (const p of lide) { const k = R.predci(p.id).size; if (k > n) { n = k; v = p; } } return v.id; }
  $('impNahradit').addEventListener('click', () => prevezmi(false)); $('impPridat').addEventListener('click', () => prevezmi(true));
  A.prikazy.ukazka = async () => {
    if (A.lide.length && !await Dialog.potvrd(`Načíst ukázku? Nahradí současný rodokmen (osob: ${A.lide.length}); vrátit ho půjde tlačítkem ↶.`, { ok: 'Načíst ukázku' })) return;
    const u = window.HERITAGE_UKAZKA(J); nacteno = { lide: J.normalizuj(u.lide), koren: u.koren, puvod: 'ukázka' }; prevezmi(false);
  };
  let nadPlochou = 0; const obal = $('platnoObal'), jeSoubor = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', e => { if (jeSoubor(e)) { nadPlochou++; obal.classList.add('pusteni'); } });
  addEventListener('dragleave', e => { if (jeSoubor(e) && --nadPlochou <= 0) { nadPlochou = 0; obal.classList.remove('pusteni'); } });
  addEventListener('dragover', e => { if (jeSoubor(e)) e.preventDefault(); });
  addEventListener('drop', e => { if (!jeSoubor(e)) return; e.preventDefault(); nadPlochou = 0; obal.classList.remove('pusteni'); const s = e.dataTransfer.files[0]; if (!s) return; if ($('oOsoba').open && s.type.startsWith('image/')) { zmensi(s).then(f => { if (F) { F.foto = f; ukazFoto(); } }, () => Dialog.chyba('Tenhle obrázek nejde načíst. Zkuste JPG nebo PNG.')); return; } if (!document.querySelector('dialog[open]')) otevri(s); });

  /* ================= PŘÍBUZNOST ================= */
  A.prikazy.pribuznost = id => {
    if (!A.lide.length) return; const l = A.serazeni(), a = id || A.vybrany || A.koren, b = a === A.koren ? (l.find(p => p.id !== a) || l[0]).id : A.koren;
    for (const [s, v] of [['prA', a], ['prB', b]]) { $(s).replaceChildren(...l.map(p => el('option', { value: p.id, text: popisek(p) }))); $(s).value = v; }
    spoctiVztah(); okno('oPribuznost');
  };
  function spoctiVztah() {
    const a = $('prA').value, b = $('prB').value, v = J.vztah(A.R, a, b), z = J.vztah(A.R, b, a), jmena = x => el('b', { data: 1, text: jm(x) });
    $('prUkazat').disabled = !v || !v.text;
    if (!v || !v.text) { $('prVysledek').replaceChildren(el('div', { cls: 'vysl', text: 'Mezi těmito lidmi není v rodokmenu žádné spojení.' })); return; }
    const deti = [el('div', {}, jmena(a), ' ', el('span', { text: 'je pro osobu' }), ' ', jmena(b)), el('div', { cls: 'hl', text: v.text })];
    if (z && z.text && a !== b) deti.push(el('div', { style: 'font-size:.88rem' }, el('span', { text: 'A naopak:' }), ' ', jmena(b), ' – ', el('span', { text: z.text })));
    if (v.predci && v.predci.length) deti.push(el('div', { style: 'font-size:.88rem;margin-top:6px' }, el('span', { text: 'Nejbližší společní předci:' }), ' ', el('span', { data: 1, text: v.predci.map(jm).join(', ') })));
    if (v.cesta.length > 1) deti.push(el('div', { cls: 'cesta', data: 1 }, v.cesta.map((x, i) => [i ? el('span', { text: A.R.rodice(v.cesta[i - 1]).includes(x) ? '↑' : A.R.deti(v.cesta[i - 1]).includes(x) ? '↓' : '⚭' }) : null, el('span', { cls: 'cip', text: jm(x) })]).flat()));
    $('prVysledek').replaceChildren(el('div', { cls: 'vysl' }, deti));
  }
  $('prA').addEventListener('change', spoctiVztah); $('prB').addEventListener('change', spoctiVztah);
  $('prProhodit').addEventListener('click', () => { const a = $('prA').value; $('prA').value = $('prB').value; $('prB').value = a; spoctiVztah(); });
  $('prUkazat').addEventListener('click', () => { const a = $('prA').value; $('oPribuznost').close(); if (!A.pos.has(a) && A.nast.rezim !== 'manual') { A.nast.rezim = 'auto'; } if (!A.pos.has(a)) { A.nast.rozsah = 'vse'; A.ulozNast(); A.obnov(); } A.vyber(a); A.naOsobu(a); });

  /* ================= KONTROLA ================= */
  const VAHA = { 3: '⛔ Chyba', 2: '⚠️ Podezřelé', 1: 'ℹ️ Upozornění' };
  function ukazKontrolu() {
    const n = J.kontrola(A.lide), po = { 3: 0, 2: 0, 1: 0 }; n.forEach(x => po[x.v]++);
    const zobraz = n.slice(0, 300), t = [];
    if (!n.length) t.push(el('div', { cls: 'vysl', text: '✅ Všechno sedí, nic podezřelého jsem nenašel.' }));
    else t.push(el('div', { cls: 'dlazdice', style: 'margin-bottom:12px' }, [3, 2, 1].map(v => el('div', { cls: 'dl' }, el('b', { text: String(po[v]) }), el('span', { text: { 3: '⛔ Chyby', 2: '⚠️ Podezřelé', 1: 'ℹ️ Upozornění' }[v] })))));
    for (const x of zobraz) t.push(el('div', { cls: 'nalez v' + x.v }, el('b', { data: 1, text: jm(x.osoby[0]) }), el('small', { style: 'float:right;color:var(--text-muted)', text: VAHA[x.v] }), el('p', { text: x.text }), el('p', { cls: 'rada', text: x.rada }),
      el('div', { cls: 'akce' }, x.oprava ? el('button', { cls: 'btn mini primary', text: '🛠️ Opravit', on: { click: () => { A.zmen(() => { J.oprav(A.lide, x.oprava); }); ukazKontrolu(); } } }) : null,
        x.sloucit ? el('button', { cls: 'btn mini primary', text: 'Sloučit záznamy', on: { click: async () => { if (!await Dialog.potvrd('Sloučit oba záznamy do jednoho? Doplní se chybějící údaje a rodinné vazby se přepojí.', { ok: 'Sloučit' })) return; A.zmen(() => { const [a, b] = x.sloucit, v = J.sluc(A.lide, a, b); if (!v) return false; if (!A.fotky[a] && A.fotky[b]) A.fotky[a] = A.fotky[b]; delete A.fotky[b]; if (A.koren === b) A.koren = a; if (A.vybrany === b) A.vybrany = a; A.lide = v; }); ukazKontrolu(); } } }) : null,
        [...new Set(x.osoby)].filter(id => A.R.get(id)).slice(0, 3).map(id => el('button', { cls: 'btn mini', data: 1, text: '✏️ ' + jm(id), on: { click: () => { $('oKontrola').close(); A.vyber(id, { ukaz: true }); A.prikaz('upravit', id); } } })))));
    if (n.length > zobraz.length) t.push(el('p', { cls: 'napoveda', text: `Zobrazeno prvních ${zobraz.length} nálezů z ${n.length}.` }));
    $('kontrolaTelo').replaceChildren(...t); $('opravVse').disabled = !n.some(x => x.oprava && x.oprava.typ !== 'prohodData');
  }
  A.prikazy.kontrola = () => { ukazKontrolu(); okno('oKontrola'); $('kontrolaTelo').scrollTop = 0; };
  // prohození narození a úmrtí je jen odhad, to ať každý potvrdí sám
  $('opravVse').addEventListener('click', () => { const o = J.kontrola(A.lide).filter(x => x.oprava && x.oprava.typ !== 'prohodData'); if (!o.length) return; A.zmen(() => { for (const x of o) J.oprav(A.lide, x.oprava); }); ukazKontrolu(); Dialog.info(`Opraveno: ${o.length}. Vrátit to můžete tlačítkem ↶.`); });

  /* ================= STATISTIKY ================= */
  A.prikazy.statistiky = () => {
    const s = J.statistika(A.lide, A.koren), dl = (h, n, kdo) => (h === null || h === undefined ? null : el('div', { cls: 'dl' }, el('b', { text: Number.isInteger(h) ? String(h) : cislo(h) }), el('span', { text: n }), kdo ? el('span', { data: 1, style: 'display:block;color:var(--text)', text: jm(kdo) }) : null));
    const zeb = (nadpis, d) => { if (!d.length) return null; const m = d[0][1]; return el('div', {}, el('h3', { text: nadpis }), d.map(([n, k]) => el('div', { cls: 'pruh' }, el('span', { data: 1, text: n, title: n }), el('em', { text: String(k) }), el('div', { cls: 'dr' }, el('i', { style: `width:${k / m * 100}%` }))))); };
    const sloupce = d => { const m = Math.max(...d.map(x => x.n), 1), kr = Math.ceil(d.length / 9); return [el('div', { cls: 'graf' }, d.map(x => el('div', { cls: 'sl', title: `${x.dlouhy}: ${x.n}` }, x.n ? el('span', { text: String(x.n) }) : null, x.n ? el('i', { style: `height:${x.n / m * 82}%` }) : null))), el('div', { cls: 'osa', data: 1 }, d.map((x, i) => el('span', { text: i % kr ? '' : x.t })))]; };
    const MES = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'].map(T), v = J.vyroci(A.lide, undefined, 60), kdy = x => (x.za === 0 ? 'dnes' : x.za === 1 ? 'zítra' : `za ${x.za} dní`);
    const druh = { narozeni: '🎂 Narození', umrti: '🕯️ Úmrtí', svatba: '⚭ Svatba' };
    $('statTelo').replaceChildren(...[
      el('div', { cls: 'dlazdice' }, dl(s.celkem, 'osob celkem'), dl(s.generaci, 'generací'), dl(s.muzi, 'mužů'), dl(s.zeny, 'žen'), dl(s.zijici, 'nejspíš žijících'), dl(s.rodin, 'párů'), dl(s.detiNaRodinu, 'dětí na rodinu s dětmi'), dl(s.vekVse, 'průměrný věk při úmrtí'), dl(s.vekMuzi, 'z toho muži'), dl(s.vekZeny, 'z toho ženy'), dl(s.prvniMuzi, 'věk otce při prvním dítěti'), dl(s.prvniZeny, 'věk matky při prvním dítěti')),
      el('div', { cls: 'dlazdice', style: 'margin-top:8px;grid-template-columns:repeat(auto-fit,minmax(170px,1fr))' }, s.nejdele && dl(s.nejdele.let, 'nejvyšší dožitý věk', s.nejdele.id), s.nejstarsi && dl(s.nejstarsi.let, 'let, nejstarší žijící', s.nejstarsi.id), s.nejmladsi && dl(s.nejmladsi.let, 'let, nejmladší', s.nejmladsi.id), s.nejstarsiZaznam && dl(s.nejstarsiZaznam.rok, 'nejstarší narození', s.nejstarsiZaznam.id), s.nejvicDeti && dl(s.nejvicDeti.n, 'nejvíc dětí', s.nejvicDeti.id)),
      ...(v.length ? [el('h3', { text: 'Výročí v příštích 60 dnech' }), ...v.slice(0, 12).map(x => el('div', { cls: 'pruh' }, el('span', {}, el('span', { text: druh[x.druh] }), ' ', el('span', { data: 1, text: x.osoby.map(jm).join(' ⚭ ') + `, ${x.let}. (${x.den}. ${x.mesic}.)` })), el('em', { text: kdy(x) })))] : []),
      ...(s.narozeni.length ? [el('h3', { text: s.narozeni[0].do - s.narozeni[0].od > 9 ? `Narození po ${s.narozeni[0].do - s.narozeni[0].od + 1} letech` : 'Narození po desetiletích' }), ...sloupce(s.narozeni.map(x => ({ n: x.n, t: String(x.od), dlouhy: `${x.od}–${x.do}` })))] : []),
      ...(s.mesice.some(Boolean) ? [el('h3', { text: 'Narození podle měsíců' }), ...sloupce(s.mesice.map((n, i) => ({ n, t: MES[i], dlouhy: MES[i] })))] : []),
      ...(s.uplnost.length ? [el('h3', {}, el('span', { text: 'Kolik předků známe – výchozí osoba' }), ' ', el('span', { data: 1, text: jm(A.koren) })), ...s.uplnost.map(u => el('div', { cls: 'pruh' }, el('span', { text: ['Rodiče', 'Prarodiče', 'Praprarodiče'][u.generace - 1] && u.generace < 3 ? ['Rodiče', 'Prarodiče'][u.generace - 1] : `${u.generace}. generace zpět` }), el('em', { text: `${u.znamo} z ${u.z}` }), el('div', { cls: 'dr' }, el('i', { style: `width:${u.znamo / u.z * 100}%` }))))] : []),
      el('div', { cls: 'sloupce' }, zeb('Příjmení', s.prijmeni), zeb('Místa narození', s.mista), zeb('Mužská jména', s.jmenaMuzi), zeb('Ženská jména', s.jmenaZeny), zeb('Povolání', s.povolani))
    ].filter(Boolean));
    okno('oStatistiky'); $('statTelo').scrollTop = 0;
  };

  /* ================= VÝSTUPY ================= */
  const nadpisVychozi = () => { const m = new Map(); for (const p of A.lide) { const n = p.birthSurname || p.lastName; if (n) m.set(n, (m.get(n) || 0) + 1); } const p = A.R.get(A.koren); return `${T('Rodokmen')}: ${J.jmeno(p)}`; };
  const vystupy = { 'png': async () => {
    const s = A.vytvorScenu(K.BARVY_TISK, true), o = 30, w = s.meze.x1 - s.meze.x0 + 2 * o, h = s.meze.y1 - s.meze.y0 + 2 * o, k = Math.min(3, 14000 / w, 14000 / h, Math.sqrt(9e7 / (w * h)));
    await K.nactiObrazky(s.prvky.filter(e => e.t === 'o').map(e => e.src)); const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.setTransform(k, 0, 0, k, (o - s.meze.x0) * k, (o - s.meze.y0) * k);
    K.naPlatno(x, s.prvky, { meritko: 9 }); const b = await new Promise(ok => c.toBlob(ok, 'image/png')); if (!b) return Dialog.chyba('Obrázek je na prohlížeč moc velký. Zkuste SVG nebo PDF.'); stahni(b, '', 'png');
  }, 'svg': () => stahni(K.svg(A.vytvorScenu(K.BARVY_TISK, true), { barvy: K.BARVY_TISK }), 'image/svg+xml', 'svg') };
  Object.assign(A.prikazy, vystupy);
  const skript = src => new Promise((ok, ch) => { const s = el('script', { src, on: { load: ok, error: () => ch(new Error(src)) } }); document.head.append(s); });
  let pdfPripraveno = null;
  const pripravPdf = () => (pdfPripraveno = pdfPripraveno || Promise.all([skript('lib/jspdf.umd.min.js'), skript('stitky_panely/fonty/LiberationSans-Regular.ttf.js'), skript('fonty/js/LiberationSans-Bold.ttf.js')]).catch(e => { pdfPripraveno = null; throw e; }));
  const tiskBarvy = () => ($('tBarvy').value === 'cb' ? K.BARVY_CB : K.BARVY_TISK), tiskVolby = () => ({ format: $('tFormat').value, orientace: $('tOrient').value, listu: +$('tListu').value });
  let nahledUrl = null;
  function nahledTisku() {
    const s = A.vytvorScenu(tiskBarvy(), true), v = tiskVolby(), p = K.plan(s.meze, v), listu = K.listy(s, p).length, m = s.meze, i = el('img', { alt: 'Náhled' });
    // náhled celé plochy listů i s hranicemi, kde se budou slepovat
    const sw = (p.sl * p.uw - (p.sl - 1) * p.presah) / p.k, sh = (p.ra * p.uh - (p.ra - 1) * p.presah) / p.k, x0 = p.sl === 1 ? m.x0 - (sw - (m.x1 - m.x0)) / 2 : m.x0, y0 = p.ra === 1 ? m.y0 - (sh - (m.y1 - m.y0)) / 2 : m.y0; let t = K.svg({ ...s, meze: { x0, y0, x1: x0 + sw, y1: y0 + sh } }, { okraj: 0, barvy: tiskBarvy() }), c = '';
    for (let q = 1; q < p.sl; q++) { const x = x0 + q * (p.uw - p.presah) / p.k; c += `<path d="M${x} ${y0}V${y0 + sh}"/>`; } for (let q = 1; q < p.ra; q++) { const y = y0 + q * (p.uh - p.presah) / p.k; c += `<path d="M${x0} ${y}H${x0 + sw}"/>`; }
    if (c) t = t.replace(/<\/svg>$/, `<g stroke="#c2410c" stroke-width="${sw / 400}" stroke-dasharray="${sw / 90}">${c}</g></svg>`);
    if (nahledUrl) URL.revokeObjectURL(nahledUrl); nahledUrl = URL.createObjectURL(new Blob([t], { type: 'image/svg+xml' })); i.src = nahledUrl; $('tiskNahled').replaceChildren(i);
    const pismo = 13 * p.k / 0.3528, vel = Math.round(pismo * 10) / 10;
    $('tiskInfo').replaceChildren(el('span', { text: p.celkem > 1 ? `Listů: ${listu}, přesah na slepení 10 mm.` : 'Vše na jednom listu.' }), ' ', el('span', { text: `Jména budou mít písmo ${cislo(vel)} b.` }), ' ', pismo < 5 ? el('b', { style: 'color:var(--danger)', text: 'To je špatně čitelné – zvolte větší papír nebo víc listů.' }) : '');
  }
  A.prikazy.tisk = () => { if (!A.lide.length) return; $('tNadpis').value = nadpisVychozi(); nahledTisku(); okno('oTisk'); pripravPdf().catch(() => {}); };
  for (const i of ['tFormat', 'tOrient', 'tListu', 'tBarvy']) $(i).addEventListener('change', nahledTisku);
  A.vytvorPdf = async function (nadpis) {
    await pripravPdf(); const P = window.FONTY_JS || {};
    return K.pdf(window.jspdf.jsPDF, A.vytvorScenu(tiskBarvy(), true), { ...tiskVolby(), nadpis, pata: J.datumHezky(J.dnesIso()), pisma: { normal: P['LiberationSans-Regular.ttf'], bold: P['LiberationSans-Bold.ttf'] }, barvy: tiskBarvy() });
  };
  $('tPdf').addEventListener('click', async () => {
    const b = $('tPdf'); b.disabled = true;
    try { const { doc } = await A.vytvorPdf($('tNadpis').value.trim()); stahni(doc.output('blob'), '', 'pdf'); $('oTisk').close(); } catch (e) { console.error(e); Dialog.chyba('PDF se nepodařilo vytvořit.'); } finally { b.disabled = false; }
  });

  // rodinná kniha: samostatný soubor HTML se stromem a medailonem každé osoby
  A.kniha = function () {
    const R = A.R, e = K.esc, cis = new Map(), gen = new Map(), svg = K.svg(A.vytvorScenu(K.BARVY_TISK, true), { barvy: K.BARVY_TISK });
    // generace = nejdelší řada předků nad osobou
    const g = id => { if (gen.has(id)) return gen.get(id); gen.set(id, 0); const v = R.rodice(id).length ? 1 + Math.max(...R.rodice(id).map(g)) : 0; gen.set(id, v); return v; };
    for (const p of A.lide) g(p.id);
    for (let k = 0, z = true; z && k < 60; k++) { z = false; for (const p of A.lide) for (const q of R.partneri(p.id)) if (gen.get(p.id) < gen.get(q) && !R.rodice(p.id).length) { gen.set(p.id, gen.get(q)); z = true; } }
    const l = A.serazeni().sort((a, b) => gen.get(a.id) - gen.get(b.id) || (J.rok(a.birthDate) || 9999) - (J.rok(b.birthDate) || 9999)); l.forEach((p, i) => cis.set(p.id, i + 1));
    const od = id => `<a href="#o${cis.get(id)}">${e(jm(id))}</a>`, r = (n, h) => (h ? `<p><b>${e(T(n))}:</b> ${h}</p>` : ''), misto = (d, m) => e([J.datumHezky(d), m].filter(Boolean).join(', '));
    let t = '', posl = -1;
    for (const p of l) {
      const id = p.id, s = J.sloty(R, id), vz = A.vztahKeKoreni(id); if (gen.get(id) !== posl) { posl = gen.get(id); t += `<h2>${posl + 1}. ${e(T('generace'))}</h2>`; }
      t += `<article id="o${cis.get(id)}">${A.fotky[id] ? `<img src="${e(A.fotky[id])}" alt="">` : ''}<h3>${cis.get(id)}. ${e(J.jmeno(p))}${p.birthSurname && p.birthSurname !== p.lastName ? ` <small>${e(T('roz.'))} ${e(p.birthSurname)}</small>` : ''}</h3>` +
        (vz && vz !== 'žádná známá příbuznost' ? `<p class="v">${e(jm(A.koren))}: ${e(T(vz))}</p>` : '') + r('Narození', misto(p.birthDate, p.birthPlace)) + (J.zemrel(p) ? r('Úmrtí', misto(p.deathDate, p.deathPlace) || '†') : '') + r('Povolání', e(p.occupation)) + (J.zemrel(p) ? r('Bydliště', e(p.address)) : '') +
        r('Rodiče', [s.otec, s.matka].filter(Boolean).map(od).join(', ')) + r('Partneři', R.partneri(id).map(q => { const w = R.svatba(id, q); return od(q) + (w ? ` (⚭ ${misto(w.date, w.place)})` : ''); }).join(', ')) + r('Děti', R.deti(id).map(od).join(', ')) + (p.notes ? `<p class="pz">${e(p.notes)}</p>` : '') + (p.sources ? `<p class="z"><b>${e(T('Zdroje'))}:</b> ${e(p.sources)}</p>` : '') + '</article>';
    }
    const rej = A.serazeni().map(p => `<li><a href="#o${cis.get(p.id)}">${e(popisek(p))}</a></li>`).join('');
    return `<!DOCTYPE html><html lang="${window.I18N && I18N.jazyk || 'cs'}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(nadpisVychozi())}</title><style>body{font:16px/1.55 Georgia,serif;color:#222;background:#fbf8f1;max-width:900px;margin:0 auto;padding:24px 18px}h1{font-size:2rem;margin:.2em 0}h2{border-bottom:2px solid #a88;margin-top:1.6em;padding-bottom:4px}h3{margin:0 0 4px}small{font-weight:400;color:#555}a{color:#7a3b1e}article{background:#fff;border:1px solid #ddd2bd;border-radius:8px;padding:12px 16px;margin:10px 0;overflow:hidden;break-inside:avoid}article img{float:right;width:96px;border-radius:5px;margin-left:12px}p{margin:2px 0}.v{color:#555;font-style:italic}.pz{white-space:pre-wrap;margin-top:6px}.z{white-space:pre-wrap;font-size:.86rem;color:#555;margin-top:6px}.s{overflow:auto;background:#fff;border:1px solid #ddd2bd;border-radius:8px}.s svg{width:100%;height:auto;display:block}ul.r{columns:2;padding-left:18px;font-size:.92rem}@media(max-width:560px){ul.r{columns:1}}@media print{body{background:#fff;padding:0;max-width:none}}</style></head><body><h1>${e(nadpisVychozi())}</h1><p>${e(T('Osob'))}: ${A.lide.length} · ${J.datumHezky(J.dnesIso())}</p><div class="s">${svg}</div>${t}<h2>${e(T('Rejstřík'))}</h2><ul class="r">${rej}</ul></body></html>`;
  };
  A.prikazy.kniha = async () => {
    const zije = A.lide.filter(p => J.nejspisZije(p)).length;
    if (zije && !await Dialog.potvrd(`Kniha bude obsahovat i údaje žijících lidí (${zije}). Než ji někomu pošlete, zvažte to. Bydliště žijících se vynechá.`, { ok: 'Vytvořit knihu' })) return;
    stahni(A.kniha(), 'text/html', 'html', nazevSouboru().replace('rodokmen', 'rodinna_kniha') + '.html');
  };

  A.start();
})();
