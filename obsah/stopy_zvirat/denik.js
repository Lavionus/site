/* ============================================================
   stopy_zvirat/denik.js – deník nálezů s fotkami a polohou, vývoz GPX / GeoJSON / CSV / JSON
   ============================================================ */
(function () {
  'use strict';
  const { S, $, esc, optDruhy, cisloZ, prepni, prekresli, stahni, PRIKAZY, KRESLI, najdi, stopa, vnitrek, ramec } = window.STOPY, J = window.STOPY_JADRO, U = window.STOPY_ULOZISTE;
  let Z = [], uprava = null, puvodni = '', formular = '', fotky = [], gpsFoto = null;
  // druhé okno se stejnou stránkou se po každé změně deníku překreslí samo
  const kanal = typeof BroadcastChannel === 'function' ? new BroadcastChannel('webapp_stopy_zvirat_denik') : null, ozvi = () => { if (kanal) kanal.postMessage(1); };
  const nyni = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  const noveId = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const dat = s => { const d = new Date(s); return isNaN(d) ? '' : d.toLocaleString(window.I18N && I18N.locale || 'cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
  const sPolohou = z => typeof z.lat === 'number' && typeof z.lon === 'number';

  /** U chráněných druhů ven jen okolí (asi 1 km), bez značky na přesném místě. */
  const odkazMapa = z => { const [a, o] = J.misto(z, false), ch = J.chraneny(z); return `<a href="https://mapy.com/zakladni?x=${o}&y=${a}&z=${ch ? 13 : 15}${ch ? '' : `&source=coor&id=${o},${a}`}" target="_blank" rel="noopener">${ch ? 'Otevřít okolí v mapě' : 'Otevřít v mapě'}</a>`; };
  async function nacti() { try { Z = (await U.vse()).map(z => J.cistyZaznam(z)).filter(z => z && z.id).sort((a, b) => a.kdy < b.kdy ? 1 : -1); } catch (e) { Dialog.chyba('Deník se nepodařilo načíst. Prohlížeč možná blokuje ukládání dat.'); } }
  function kresli() {
    const druhu = new Set(Z.map(z => z.druh).filter(Boolean)).size; $('dSouhrn').textContent = Z.length ? `Nálezů: ${Z.length}, druhů: ${druhu}, s polohou: ${Z.filter(sPolohou).length}` : '';
    $('dSeznam').innerHTML = Z.length ? `<div class="nalezy">${Z.map(z => {
      const d = najdi(z.druh), st = d && stopa(d); return `<article class="nalez" data-nalez="${z.id}">${z.fotky.length ? `<div class="obr" role="img" aria-label="Fotka nálezu" style="background-image:url('${z.fotky[0]}')"></div>` : `<div class="obr pod" style="border-radius:0">${st ? `<svg viewBox="${ramec(st.obal, st.obal.h * 0.05)}">${vnitrek(st)}</svg>` : '🐾'}</div>`}
<div class="t"><h4>${esc(J.nazev(z))}</h4><div class="p" data-i18n="ne">${esc(dat(z.kdy))}</div><div><span>${esc(J.JISTOTA[z.jistota])}</span>${z.delka ? ` · <span>${J.cislo(z.delka)}${z.sirka ? ' × ' + J.cislo(z.sirka) : ''} cm</span>` : ''}${z.krok ? ` · <span>krok ${J.cislo(z.krok)} cm</span>` : ''}${z.fotky.length > 1 ? ` · <span>fotek: ${z.fotky.length}</span>` : ''}</div>${z.misto ? `<div class="p" data-i18n="ne">${esc(z.misto)}</div>` : ''}${sPolohou(z) ? `${odkazMapa(z)}` : ''}${z.pozn ? `<div class="p" data-i18n="ne">${esc(z.pozn)}</div>` : ''}</div>
<div class="tlacitka"><button class="tl" data-uprav="${z.id}">Upravit</button><button class="tl nebezpeci" data-smaz="${z.id}">Smazat</button></div></article>`;
    }).join('')}</div>` : '<div class="prazdno"><p>Deník je zatím prázdný.</p><p>Zapište první nález i s fotkou a polohou. Všechno zůstává v tomto prohlížeči.</p></div>';
  }
  function kresliFotky() { $('nFotky').innerHTML = fotky.map((f, i) => `<span><img src="${f}" alt="Fotka nálezu"><button data-fotopryc="${i}" aria-label="Odebrat fotku">✕</button></span>`).join(''); $('nGpsFoto').hidden = !gpsFoto; }
  function otevri(z) {
    uprava = z.id || null; puvodni = uprava ? JSON.stringify(z) : ''; fotky = (z.fotky || []).slice(); gpsFoto = z.gpsFoto || null; const c = x => x ? J.cislo(x, 2) : '';
    $('nKdy').value = z.kdy || nyni(); $('nJistota').value = z.jistota || 'asi'; $('nDruh').value = z.druh || ''; $('nMisto').value = z.misto || ''; $('nPoloha').value = sPolohou(z) ? `${z.lat}, ${z.lon}` : ''; $('nDelka').value = c(z.delka); $('nSirka').value = c(z.sirka); $('nKrok').value = c(z.krok); $('nPozn').value = z.pozn || '';
    $('nalezNadpis').textContent = uprava ? 'Upravit nález' : 'Nový nález'; kresliFotky(); $('nalezDlg').showModal(); formular = stavFormulare();
  }
  const stavFormulare = () => JSON.stringify(['nKdy', 'nJistota', 'nDruh', 'nMisto', 'nPoloha', 'nDelka', 'nSirka', 'nKrok', 'nPozn'].map(id => $(id).value).concat(fotky));
  $('nalezDlg').zavri = async () => { if (stavFormulare() === formular || await Dialog.potvrd('Zavřít bez uložení? Zadané údaje se ztratí.', { ok: 'Zavřít', zrus: 'Zpět k nálezu' })) $('nalezDlg').close(); };
  $('nalezDlg').addEventListener('cancel', e => { if (e.target !== $('nalezDlg')) return; e.preventDefault(); $('nalezDlg').zavri(); });
  async function uloz() {
    const p = $('nPoloha').value.trim(), g = p ? J.polohaZTextu(p) : null; if (p && !g) { Dialog.chyba('Poloze nerozumím. Napište ji třeba jako 49.1234, 16.5678.'); $('nPoloha').focus(); return; }
    for (const id of ['nDelka', 'nSirka', 'nKrok']) if ($(id).value.trim() && cisloZ($(id).value) == null) { Dialog.chyba('Míře nerozumím. Napište jedno číslo v centimetrech, třeba 4,5.'); $(id).focus(); return; }
    if (uprava) {   // co je v deníku teď? jiné okno mohlo nález změnit nebo smazat
      await nacti(); const ted = Z.find(q => q.id === uprava);
      if (!ted && !await Dialog.potvrd('Tento nález jste mezitím v jiném okně smazali. Uložit ho znovu?')) return; if (ted && JSON.stringify(ted) !== puvodni && !await Dialog.potvrd('Nález se mezitím změnil v jiném okně. Přepsat ho touto verzí?')) return;
    }
    const z = J.cistyZaznam({ id: uprava || noveId(), kdy: $('nKdy').value || nyni(), druh: $('nDruh').value, jistota: $('nJistota').value, misto: $('nMisto').value.trim(), lat: g ? g[0] : null, lon: g ? g[1] : null, delka: cisloZ($('nDelka').value), sirka: cisloZ($('nSirka').value), krok: cisloZ($('nKrok').value), pozn: $('nPozn').value.trim(), fotky });
    try { await U.pis(z); } catch (e) { Dialog.chyba('Nález se nevešel do úložiště prohlížeče. Uberte fotky nebo uložte zálohu a smažte starší nálezy.'); return; }
    $('nalezDlg').close(); await nacti(); ozvi(); prepni('denik'); Dialog.info('Nález je uložený.');
  }
  async function pridejFotky(F) { for (const s of F) { if (fotky.length >= 12) { Dialog.info('K nálezu jde uložit nejvýš 12 fotek.'); break; } try { const o = await window.STOPY.zmensi(s, 1600); fotky.push(o.data); gpsFoto = gpsFoto || await window.STOPY.gpsZ(s); } catch (e) { Dialog.chyba('Fotku se nepodařilo otevřít. Zkuste JPEG nebo PNG.'); } } kresliFotky(); }
  function vyvoz(co) {
    if (!Z.length) return Dialog.info('Deník je zatím prázdný.'); const d = nyni().slice(0, 10);
    if ((co === 'gpx' || co === 'geojson') && !Z.some(sPolohou)) return Dialog.info('Žádný nález nemá polohu.');
    if (co === 'gpx') stahni(J.gpx(Z, S.hrube), `stopy_${d}.gpx`, 'application/gpx+xml'); if (co === 'geojson') stahni(J.geojson(Z, S.hrube), `stopy_${d}.geojson`, 'application/geo+json');
    const CH = Z.filter(J.chraneny);
    if (co === 'json') { if (CH.some(sPolohou)) Dialog.info('Záloha obsahuje přesné polohy chráněných druhů. Nechte si ji pro sebe, nikomu ji neposílejte.'); else if (Z.some(sPolohou)) Dialog.info('Záloha obsahuje přesné polohy nálezů, fotky i poznámky. Nechte si ji pro sebe.'); }
    else {
      const V = co === 'csv' ? Z : Z.filter(sPolohou);
      if (V.some(z => sPolohou(z) && J.chraneny(z))) Dialog.info('Poloha chráněných druhů je v souboru zaokrouhlená asi na kilometr. Přesně zůstává jen v deníku.'); if (!S.hrube && V.some(z => sPolohou(z) && !J.chraneny(z))) Dialog.info('Ostatní nálezy mají v souboru přesnou polohu. Zaokrouhlení zapnete v nabídce Vývoz a záloha.');
      if (V.some(z => J.chraneny(z) && (z.misto || z.pozn))) Dialog.info('Názvy míst a poznámky jsou v souboru tak, jak jste je napsali. Zkontrolujte, jestli neprozrazují místo chráněného druhu.');
    }
    if (co === 'csv') stahni(J.csv(Z, S.hrube), `stopy_${d}.csv`, 'text/csv'); if (co === 'json') stahni(JSON.stringify({ format: 'stopy-zvirat', verze: 1, nalezy: Z }), `stopy_zaloha_${d}.json`, 'application/json');
  }
  async function obnov(s) {
    if (!s) return; let N; try { const o = JSON.parse(await s.text()); N = (Array.isArray(o) ? o : o.nalezy).map(J.cistyZaznam).filter(Boolean); } catch (e) { N = null; }
    if (!N || !N.length) return Dialog.chyba('V souboru není záloha deníku stop.');
    await nacti(); const mam = new Map(Z.map(z => [z.id, JSON.stringify(z)])), jine = N.filter(z => mam.has(z.id) && mam.get(z.id) !== JSON.stringify(z)).length;
    if (jine && !await Dialog.potvrd(`Nálezy, které se v deníku a v záloze liší: ${jine}. Přepsat je verzí ze zálohy? Když ne, doplní se jen nálezy, které v deníku chybí.`, { ok: 'Přepsat', zrus: 'Jen doplnit' })) N = N.filter(z => !mam.has(z.id));
    N = N.filter(z => mam.get(z.id) !== JSON.stringify(z)); let n = 0; try { for (const z of N) { await U.pis(Object.assign(z, { id: z.id || noveId(), kdy: z.kdy || nyni() })); n++; } } catch (e) { Dialog.chyba('Do úložiště prohlížeče se nevešly všechny nálezy.'); }
    await nacti(); ozvi(); KRESLI.denik(); Dialog.info(n ? `Obnoveno nálezů: ${n}` : 'V deníku už je ze zálohy všechno.');
  }
  Object.assign(PRIKAZY, {
    novyNalez: () => otevri({}), ulozNalez: uloz, pridejFoto: () => $('nSoubor').click(), obnovit: () => $('dZaloha').click(), gpsFoto: () => { if (gpsFoto) $('nPoloha').value = gpsFoto.join(', '); },
    urceniDenik: () => { const o = S.urceni, v = S.vstup, a = o.kandidati[0]; otevri({ druh: o.zaver === 'pravdepodobne' ? a.id : '', jistota: o.zaver === 'pravdepodobne' ? 'asi' : 'nevim', delka: v.delka, sirka: v.sirka, krok: v.krokTyp === 'sousedni' && v.krok ? v.krok * 2 : v.krok }); },
    gps: b => { if (!navigator.geolocation) return Dialog.chyba('Zařízení polohu neposkytuje.'); b.disabled = true; navigator.geolocation.getCurrentPosition(p => { b.disabled = false; $('nPoloha').value = `${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`; }, () => { b.disabled = false; Dialog.chyba('Polohu se nepodařilo zjistit. Povolte ji v prohlížeči nebo ji napište ručně.'); }, { enableHighAccuracy: true, timeout: 20000 }); },
  });
  document.addEventListener('click', async e => {
    let b; if ((b = e.target.closest('[data-uprav]'))) { await nacti(); const z = Z.find(q => q.id === b.dataset.uprav); if (z) otevri(z); else { Dialog.info('Tento nález už v deníku není.'); KRESLI.denik(); } } else if ((b = e.target.closest('[data-vyvoz]'))) vyvoz(b.dataset.vyvoz); else if ((b = e.target.closest('[data-fotopryc]'))) { fotky.splice(+b.dataset.fotopryc, 1); kresliFotky(); }
    else if ((b = e.target.closest('[data-smaz]')) && await Dialog.potvrd('Smazat tento nález i s fotkami?')) { try { await U.smaz(b.dataset.smaz); } catch (x) { Dialog.chyba('Nález se nepodařilo smazat.'); } await nacti(); ozvi(); KRESLI.denik(); }
  });
  $('nDruh').innerHTML = optDruhy('neurčeno'); $('nSoubor').addEventListener('change', e => { const F = [...e.target.files]; e.target.value = ''; pridejFotky(F); }); $('dZaloha').addEventListener('change', e => { const s = e.target.files[0]; e.target.value = ''; obnov(s); });
  KRESLI.denik = () => { kresli(); if (window.STOPY.poDeniku) window.STOPY.poDeniku(); }; window.STOPY.novyNalez = otevri; window.STOPY.denik = () => Z;
  if (kanal) kanal.onmessage = async () => { await nacti(); if (S.pohled === 'denik') KRESLI.denik(); };
  nacti().then(() => { if (S.pohled === 'denik') prekresli(); });
})();
