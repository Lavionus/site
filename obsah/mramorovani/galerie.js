/* ============================================================
   mramorovani/galerie.js – Moje papíry: hledání, řazení, hvězdičky, sady, výběr, sbírka do souboru
   Záznam {id, nazev, cas, projekt, nahled, oblibeny?, sada?} v IndexedDB (sklad.js); starší záznamy bez posledních polí platí dál.
   ============================================================ */
(function () {
  'use strict';
  const U = window.MRAMOR_UI, S = window.MRAMOR_SKLAD, R = window.MRAMOR_RECEPTY, { $, T, esc } = U;
  let vse = [], vybrane = new Set(), ukazat = 60;
  const holy = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(), noveId = i => 'm' + Date.now().toString(36) + (i || 0).toString(36) + Math.random().toString(36).slice(2, 5);

  /* chyba ukládání: plné úložiště nabídne soubor, ať se práce neztratí */
  async function nejde(e, papiry) {
    console.warn(e); const plne = S.plno(e);
    if (await Dialog.potvrd((plne ? T('Úložiště prohlížeče je plné, papír se neuložil. Pomůže smazat starší papíry.') : T('Úložiště prohlížeče není dostupné, papír se neuložil.')) + '\n\n' + T('Uložit ho místo toho do souboru?'))) doSouboru(papiry);
  }
  const doSouboru = papiry => { const p = papiry || [U.p]; U.stahni(new Blob([JSON.stringify(p.length === 1 ? p[0] : { format: 'mramorovani_sbirka', verze: 1, papiry: p })], { type: 'application/json' }), p.length === 1 ? U.jmeno('json') : 'mramorovani-sbirka.json'); };

  async function zaznam(p, dal) {
    const w = 210, m = p.sirka / w, c = await U.platnoZ(p, { x0: 0, y0: 0, mm: m, w, h: Math.max(20, Math.min(280, Math.round(p.vyska / m))), ss: 2 });
    return Object.assign({ id: noveId(), nazev: p.nazev, cas: Date.now(), projekt: JSON.parse(JSON.stringify(p)), nahled: c ? c.toDataURL('image/jpeg', 0.85) : '' }, dal);
  }
  async function ulozit() {
    const p = U.p, n = await Dialog.zeptej(T('Název papíru'), T(p.nazev || 'Můj papír')); if (n === null) return; p.nazev = n.trim().slice(0, 80) || T('Můj papír'); U.zapis();
    try { const st = (await S.vse()).find(z => z.nazev === p.nazev); if (st && !await Dialog.potvrd(T('Papír „{nazev}“ už máte uložený. Přepsat?', { nazev: p.nazev }))) return;
      const z = await zaznam(p, st ? { id: st.id } : {}); if (st) for (const k of ['oblibeny', 'sada']) if (st[k]) z[k] = st[k]; await S.zapis(z); U.obnov(); Dialog.info(T('Uloženo do Mých papírů.')); U.jemne(); } catch (e) { nejde(e); }
  }

  const slova = z => holy([z.nazev, z.sada, T(z.nazev), (R.seznam.find(r => r.id === z.projekt.recept) || {}).nazev, T((R.seznam.find(r => r.id === z.projekt.recept) || {}).nazev || ''), (z.projekt.paleta || []).map(b => b.nazev + ' ' + T(b.nazev)).join(' ')].join(' '));
  function vyber() {
    const q = holy($('mjHledat').value).split(/\s+/).filter(Boolean), f = $('mjFiltr').value; let v = vse.filter(z => (!q.length || (z._s || (z._s = slova(z)), q.every(s => z._s.includes(s)))) && (f === '' || (f === '*' ? z.oblibeny : z.sada === f.slice(1))));
    const r = $('mjRadit').value; v = v.slice().sort(r === 'nazev' ? (a, b) => T(a.nazev).localeCompare(T(b.nazev), 'cs', { numeric: true }) : r === 'stare' ? (a, b) => a.cas - b.cas : (a, b) => b.cas - a.cas); return v;
  }
  function kresli() {
    const kam = $('kartyM'), v = vyber(); kam.textContent = '';
    if (!vse.length) { const q = document.createElement('p'); q.textContent = 'Zatím tu nic není. Papír uložíte v nabídce Projekt.'; q.style.gridColumn = '1/-1'; kam.append(q); }
    else if (!v.length) { const q = document.createElement('p'); q.textContent = 'Nic takového jsem nenašel.'; q.style.gridColumn = '1/-1'; kam.append(q); }
    for (const z of v.slice(0, ukazat)) {
      const d = document.createElement('div'); d.className = 'karta'; d.dataset.id = z.id; d.setAttribute('aria-pressed', vybrane.has(z.id));
      d.innerHTML = `<img alt="" loading="lazy" src="${/^data:image\//.test(z.nahled) ? esc(z.nahled) : ''}"><b data-i18n="ne">${esc(z.nazev)}</b><small data-i18n="ne">${new Date(z.cas).toLocaleDateString(window.I18N ? I18N.locale : 'cs-CZ')}</small><div class="tlacitka"><button class="tl" data-a="o">Otevřít</button><button class="tl" data-a="h" title="Oblíbený" aria-label="Oblíbený" aria-pressed="${!!z.oblibeny}">${z.oblibeny ? '★' : '☆'}</button><button class="tl" data-a="v" title="Vybrat" aria-label="Vybrat" aria-pressed="${vybrane.has(z.id)}">${vybrane.has(z.id) ? '☑' : '☐'}</button><button class="tl" data-a="p" title="Přejmenovat" aria-label="Přejmenovat">✎</button><button class="tl" data-a="s" title="Smazat" aria-label="Smazat">🗑️</button></div>`;
      const na = (a, f) => { d.querySelector(`[data-a=${a}]`).onclick = f; }, otevri = () => { U.nacti(z.projekt); $('dMoje').close(); }; na('o', otevri); d.querySelector('img').onclick = otevri;
      na('h', () => zapis(z, () => { if (z.oblibeny) delete z.oblibeny; else z.oblibeny = true; })); na('v', () => { if (!vybrane.delete(z.id)) vybrane.add(z.id); kresli(); });
      na('p', async () => { const n = await Dialog.zeptej(T('Název papíru'), T(z.nazev)); if (n && n.trim()) zapis(z, () => { z.nazev = z.projekt.nazev = n.trim().slice(0, 80); }); });
      na('s', async () => { if (!await Dialog.potvrd(T('Smazat papír „{nazev}“?', { nazev: z.nazev }))) return; await pryc([z.id]); });
      kam.append(d);
    }
    $('mjDalsi').hidden = v.length <= ukazat; $('mjPocet').textContent = vse.length ? (v.length === vse.length ? T('Papírů: {n}', { n: vse.length }) : T('Nalezeno {a} z {b}', { a: v.length, b: vse.length })) : '';
    $('mjHromadne').hidden = !vse.length; const n = vybrane.size; $('mjSoubor').textContent = n ? T('⬇️ Vybrané do souboru ({n})', { n }) : '⬇️ Všechny do souboru'; $('mjSmazat').hidden = !n; $('mjSmazat').textContent = T('🗑️ Smazat vybrané ({n})', { n });
  }
  const cisty = z => { const q = Object.assign({}, z); delete q._s; return q; };
  async function zapis(z, zmen) { const st = JSON.stringify(cisty(z)); zmen(); delete z._s; try { await S.zapis(cisty(z)); } catch (e) { const s = JSON.parse(st); for (const k of Object.keys(z)) delete z[k]; Object.assign(z, s); nejde(e, [z.projekt]); } filtry(); kresli(); }
  async function pryc(ids) { try { await S.smaz(ids); vse = vse.filter(z => !ids.includes(z.id)); for (const i of ids) vybrane.delete(i); } catch (e) { console.warn(e); Dialog.chyba(T('Smazání se nepovedlo.')); } filtry(); kresli(); }
  function filtry() { const s = [...new Set(vse.map(z => z.sada).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'cs')), f = $('mjFiltr'), h = f.value; f.innerHTML = '<option value="">všechny</option><option value="*">★ oblíbené</option>'; for (const x of s) { const o = document.createElement('option'); o.value = '=' + x; o.textContent = x; o.dataset.i18n = 'ne'; f.append(o); } f.value = [...f.options].some(o => o.value === h) ? h : ''; }
  async function moje() {
    try { vse = await S.vse(); } catch (e) { return nejde(e); } vybrane = new Set([...vybrane].filter(i => vse.some(z => z.id === i))); ukazat = 60; $('mjHledat').value = ''; filtry(); kresli(); U.otevri('dMoje');
    const m = await S.misto(); $('mjMisto').textContent = m && m.celkem && m.pouzito / m.celkem > 0.8 ? T('Úložiště prohlížeče je z {n} % plné.', { n: Math.round(100 * m.pouzito / m.celkem) }) : '';
  }
  $('mjHledat').oninput = () => { ukazat = 60; kresli(); }; $('mjFiltr').onchange = $('mjRadit').onchange = kresli; $('mjDalsi').onclick = () => { ukazat += 120; kresli(); };
  $('mjSoubor').onclick = () => { const v = vybrane.size ? vse.filter(z => vybrane.has(z.id)) : vse; U.stahni(new Blob([JSON.stringify({ format: 'mramorovani_sbirka', verze: 1, papiry: v.map(z => Object.assign({}, z.projekt, { nazev: z.nazev }, z.sada ? { sada: z.sada } : {}, z.oblibeny ? { oblibeny: true } : {})) })], { type: 'application/json' }), 'mramorovani-sbirka.json'); };
  $('mjSmazat').onclick = async () => { const ids = [...vybrane]; if (ids.length && await Dialog.potvrd(T('Smazat vybrané papíry ({n})?', { n: ids.length }))) pryc(ids); };
  $('mjNacist').onclick = () => $('soubor').click();

  /* sbírka ze souboru: papíry se přidají k uloženým, shodné se přeskočí */
  async function nactiSbirku(d) {
    try {
      const st = new Set((await S.vse()).map(z => U.podpis(z.projekt) + z.nazev)), v = []; let shod = 0; if (d.papiry.length > 20) Dialog.info(T('Načítám sbírku…'));
      for (const q of d.papiry.slice(0, 500)) { if (!q || !Array.isArray(q.kroky)) continue; const p = U.osad(q); if (!p.nazev) p.nazev = T('Můj papír'); const klic = U.podpis(p) + p.nazev; if (st.has(klic)) { shod++; continue; } st.add(klic); v.push(await zaznam(p, Object.assign({}, typeof q.sada === 'string' && q.sada ? { sada: q.sada.slice(0, 90) } : {}, q.oblibeny ? { oblibeny: true } : {}))); }
      if (v.length) await S.zapisVse(v); if ($('dMoje').open) $('dMoje').close(); await moje(); Dialog.info(T('Přidáno papírů: {n}, už uložených: {m}.', { n: v.length, m: shod }) + (d.papiry.length > 500 ? ' ' + T('Najednou se načte nejvýš 500 papírů.') : ''));
    } catch (e) { console.warn(e); Dialog.chyba(S.plno(e) ? T('Úložiště prohlížeče je plné, sbírka se nenačetla.') : T('Sbírku se nepodařilo načíst.')); }
  }
  Object.assign(U, { ulozit, moje, zaznam, nejde, nactiSbirku });
})();
