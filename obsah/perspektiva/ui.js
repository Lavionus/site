/* Perspektiva – stránka nad papir2d/stranka.js: mřížka, kreslení s přichytáváním k úběžníkům, fotka jako podklad. */
/* global PAPIR_STRANKA, PERSPEKTIVA, PAPIR, PAPIR_OBRAZEK */
(function () {
  'use strict';
  const J = PERSPEKTIVA, P = PAPIR, $ = id => document.getElementById(id), kam = p => p.zadani === 'kamera', ruc = p => p.zadani === 'rucne';
  let nastroj = 'cara', tah = null, rozdel = null;
  const NAST = [['cara', '📏', 'Čára k úběžníku', 'Přichytí se k nejbližšímu směru perspektivy'], ['kvadr', '📦', 'Kvádr', 'Táhněte od spodního předního rohu nahoru a do strany'], ['volne', '✏️', 'Volná ruka', 'Kreslí bez přichytávání'], ['guma', '🧽', 'Guma', 'Smaže čáry, přes které přejedete'], ['bod', '🎯', 'Úběžníky', 'Táhněte úběžník nebo obzor'], ['posun', '✋', 'Posun listu', 'Posouvá náhled, kolečko zvětšuje']];
  const S = PAPIR_STRANKA({
    typ: 'perspektiva', nazev: 'Perspektiva', ikona: '📐', klic: 'webapp_perspektiva', soubor: 'perspektiva', vychozi: J.VYCHOZI, uprav: J.uprav, rucniStart: true, bezRezu: true,
    vycty: { pocet: [1, 2, 3], zadani: ['kamera', 'rucne'] }, meze: { obzor: [-100, 200], natoceni: [5, 85], zorny: [15, 110], sklon: [-60, 60], posun: [-60, 60], x1: [-5000, 5000], x2: [-5000, 5000], x3: [-5000, 5000], y3: [-9000, 9000], hustota: [4, 60, true], dlazdice: [3, 120], sytost: [5, 100], sila: [0.05, 1], tloustka: [0.1, 4] },
    popis: p => `${p.pocet} úběž., ${p.cary.length} čar`,
    dlazdice: { p: 'pocet', nazev: 'Počet úběžníků', tri: true, moznosti: [[1, '①', 'Jeden', 'Pohled rovně: ulice, chodba, pokoj'], [2, '②', 'Dva', 'Pohled na roh: domy, krabice'], [3, '③', 'Tři', 'Pohled shora nebo zdola: věže']] },
    levy: { nazev: 'Pohled', ikona: '👁️', oddily: [
      { id: 'pohled', nazev: 'Odkud se díváte', pole: [{ p: 'zadani', popis: 'Zadat', typ: 'vyber', cele: true, moznosti: [['kamera', 'jako pohled očí'], ['rucne', 'úběžníky ručně']] }, { p: 'obzor', popis: 'Výška obzoru', jedn: '%', krok: 2, title: '0 = spodní okraj listu, 100 = horní' }, { p: 'natoceni', popis: 'Natočení', jedn: '°', krok: 5, kdyz: p => kam(p) && p.pocet > 1 }, { p: 'zorny', popis: 'Zorný úhel', jedn: '°', krok: 5, kdyz: kam, title: 'Široký úhel = větší zkreslení u krajů' }, { p: 'sklon', popis: 'Sklon hlavy', jedn: '°', krok: 5, kdyz: p => kam(p) && p.pocet > 2, title: 'Kladný = díváte se dolů, záporný = nahoru' }, { p: 'posun', popis: 'Úběžník od středu', jedn: '%', krok: 5, kdyz: p => kam(p) && p.pocet === 1 },
        { p: 'x1', popis: '1. zleva', krok: 5, kdyz: ruc }, { p: 'x2', popis: '2. zleva', krok: 5, kdyz: p => ruc(p) && p.pocet > 1 }, { p: 'x3', popis: '3. zleva', krok: 5, kdyz: p => ruc(p) && p.pocet > 2 }, { p: 'y3', popis: '3. shora', krok: 5, kdyz: p => ruc(p) && p.pocet > 2 }] },
      { id: 'mrizka', nazev: 'Mřížka', pole: [{ p: 'paprsky', popis: 'Čáry do úběžníků', typ: 'zaskrt' }, { p: 'svislice', popis: 'Svislice', typ: 'zaskrt', kdyz: p => p.pocet < 3 }, { p: 'hustota', popis: 'Hustota', jedn: '', krok: 2 }, { p: 'podlaha', popis: 'Čtvercové dlaždice na zemi', typ: 'zaskrt' }, { p: 'dlazdice', popis: 'Dlaždice', krok: 5, kdyz: p => p.podlaha, title: 'Strana dlaždice u okraje listu' }] },
      { id: 'foto', nazev: 'Fotka jako podklad', zavreny: true, html: '<div class="tlacitka"><button type="button" class="tl" id="btnFoto">🖼 Vybrat fotku…</button><button type="button" class="tl" id="btnFotoPryc">Odebrat</button></div><p class="napoveda">Zvolte Úběžníky a tažením je položte tam, kde se sbíhají hrany na fotce. Fotka zůstává ve vašem prohlížeči.</p>', pole: [{ p: 'fotoTisk', popis: 'Ukázat a tisknout fotku', typ: 'zaskrt' }, { p: 'fotoVyplnit', popis: 'Vyplnit celý list', typ: 'zaskrt' }] }] },
    pravy: { nazev: 'Kresba a tisk', kratce: 'Tisk', ikona: '✏️', oddily: [
      { id: 'tuzka', nazev: 'Tužka', souhrn: p => `${p.cary.length} čar`, pole: [{ p: 'tuzka', popis: 'Barva', typ: 'barva' }, { p: 'tloustka', popis: 'Tloušťka', krok: 0.1 }, { p: 'kresba', popis: 'Tisknout i kresbu', typ: 'zaskrt' }], html: '<div class="tlacitka"><button type="button" class="tl" id="btnSmazKresbu">🗑 Smazat kresbu</button><a class="tl" id="btnObkreslit" href="obkreslovani.html" hidden>📷 Obkreslit kamerou</a></div>' },
      { id: 'papir', nazev: 'List', souhrn: p => p.format, pole: [{ p: 'format', popis: 'Papír', typ: 'vyber', moznosti: [['A4', 'A4'], ['A3', 'A3'], ['A5', 'A5'], ['A6', 'A6'], ['Letter', 'Letter']] }, { p: 'naSirku', popis: 'Na šířku', typ: 'zaskrt' }, { p: 'tiskMrizky', popis: 'Mřížka', typ: 'zaskrt' }, { p: 'carObzoru', popis: 'Čára obzoru', typ: 'zaskrt' }, { p: 'ram', popis: 'Rámeček', typ: 'zaskrt' }, { p: 'barevne', popis: 'Každý úběžník jinou barvou', typ: 'zaskrt' }, { p: 'sytost', popis: 'Sytost', jedn: '%', krok: 5 }, { p: 'sila', popis: 'Tloušťka čar', krok: 0.05 }], html: '<p class="napoveda">Slabou mřížku (20–30 %) vytiskněte a kreslete rovnou na ni. Sytou podložte pod čistý papír a prosviťte oknem nebo podsvícenou deskou.</p>' }] },
    predvolby: [
      { nazev: 'Ulice nebo chodba', popis: '1 úběžník', z: { pocet: 1, zadani: 'kamera', obzor: 50, posun: 0, zorny: 60, naSirku: true, podlaha: false, paprsky: true, svislice: true } }, { nazev: 'Pokoj s dlažbou', popis: '1 úběžník a dlaždice', z: { pocet: 1, zadani: 'kamera', obzor: 55, posun: 10, zorny: 65, podlaha: true, dlazdice: 30, paprsky: false, svislice: true } },
      { nazev: 'Roh domu', popis: '2 úběžníky', z: { pocet: 2, zadani: 'kamera', obzor: 40, natoceni: 35, zorny: 50, podlaha: false } }, { nazev: 'Krabice na stole', popis: 'pohled shora', z: { pocet: 2, zadani: 'kamera', obzor: 105, natoceni: 40, zorny: 45, podlaha: true, dlazdice: 20, paprsky: false } },
      { nazev: 'Mrakodrap zdola', popis: '3 úběžníky', z: { pocet: 3, zadani: 'kamera', obzor: 12, natoceni: 40, sklon: -30, zorny: 65, naSirku: false } }, { nazev: 'Město z ptačí perspektivy', popis: '3 úběžníky shora', z: { pocet: 3, zadani: 'kamera', obzor: 110, natoceni: 30, sklon: 35, zorny: 60, podlaha: true, dlazdice: 25, paprsky: true } }],
    sestav: (p, s) => J.sestav(p, s),
    poPrepoctu: () => { const b = $('btnObkreslit'); if (b) b.hidden = false; },
    pohledy: [{ id: 'kresleni', nazev: 'Kreslení', svg: (p, r) => {
      if (!r.U) return { w: 100, h: 60, svg: '' }; const { W, H, u, hor } = r.U, m = 8, a = Object.assign({}, r.archy[0], { prvky: S.app.p.kresba ? r.archy[0].prvky : r.archy[0].prvky.concat(p.cary.map(c => P.tisk(P.lomena(c.b), { barva: c.c, sila: c.s }))) });
      if (S.obr && S.obr.data && !p.fotoTisk) a.prvky = a.prvky.slice();
      const body = nastroj === 'bod' ? `<line x1="-9999" x2="9999" y1="${hor + m}" y2="${hor + m}" stroke="#c0392b" stroke-dasharray="3 2" stroke-width="0.6"/>` + u.map((q, i) => `<circle cx="${q[0] + m}" cy="${q[1] + m}" r="5" fill="${J.BARVY[i]}55" stroke="${J.BARVY[i]}" stroke-width="1"/><text x="${q[0] + m}" y="${q[1] + m + 1.6}" font-size="4.6" text-anchor="middle" fill="currentColor">${i + 1}</text>`).join('') : '';
      return { w: W + 2 * m, h: H + 2 * m, svg: `<g transform="translate(${m} ${m})"><rect width="${W}" height="${H}" fill="#fff"/><svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" overflow="hidden">${P.vnitrekSvg(a)}</svg></g>${body}<path id="tahP" fill="none" stroke="${p.tuzka}" stroke-width="${p.tloustka}" stroke-linecap="round"/>` }; },
      pripoj: el => {
        const m = 8, bod = e => { const [x, y] = S.bod('kresleni', e); return [x - m, y - m]; }, cara = V => { const c = el.querySelector('#tahP'); if (c) c.setAttribute('d', V.map(s => 'M' + s.map(b => `${b[0] + m} ${b[1] + m}`).join('L')).join('')); };
        const dvojice = K => K.map(c => [[c[0], c[1]], [c[2], c[3]]]);
        const maz = (x, y) => { const r = 2.2, c = S.app.p.cary, z = c.filter(q => !q.b.some((b, i) => { if (!i) return false; const a = q.b[i - 1], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) < r; })); if (z.length < c.length) { rozdel = z; S.app.zmen(q => { q.cary = z; }); } };
        el.addEventListener('pointerdown', e => {
          if (nastroj === 'posun' || e.button || !e.isPrimary && !tah) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* syntetická událost */ }
          const [x, y] = bod(e); if (nastroj === 'bod') { const u = S.r.U.u, i = u.findIndex(q => Math.hypot(q[0] - x, q[1] - y) < 9), i2 = i < 0 && Math.abs(y - S.r.U.hor) < 6 ? 9 : i; if (i2 < 0) return; tah = { i: i2, b: [[x, y]] }; return; }
          tah = { b: [[x, y]] }; if (nastroj === 'guma') maz(x, y);
        });
        el.addEventListener('pointermove', e => {
          if (!tah) return; const [x, y] = bod(e), a = tah.b[0]; if (nastroj === 'guma') return maz(x, y);
          if (nastroj === 'bod') { S.app.zmen(q => { const U = S.r.U; if (q.zadani !== 'rucne') { q.zadani = 'rucne'; U.u.forEach((b, i) => { q['x' + (i + 1)] = Math.round(b[0]); }); if (U.u[2]) q.y3 = Math.round(U.u[2][1]); } const ob = Math.round((1 - y / U.H) * 1000) / 10; if (tah.i < 2) { q['x' + (tah.i + 1)] = Math.round(x * 2) / 2; q.obzor = ob; } else if (tah.i === 9) q.obzor = ob; else { q.x3 = Math.round(x * 2) / 2; q.y3 = Math.round(y * 2) / 2; } }); return; }
          if (nastroj === 'volne') { const l = tah.b[tah.b.length - 1]; if (Math.hypot(x - l[0], y - l[1]) > 0.5) tah.b.push([x, y]); cara([tah.b]); return; }
          if (nastroj === 'cara') { const q = J.prichyt(S.r.U, a[0], a[1], x, y); tah.k = [q.x, q.y]; cara([[a, tah.k]]); return; }
          tah.v = J.kvadr(S.r.U, a[0], a[1], x, y); cara(dvojice(tah.v));
        });
        const konec = () => { if (!tah) return; const T = tah; tah = null; const p = S.app.p, o = b => ({ b, c: p.tuzka, s: p.tloustka }); let N = []; if (nastroj === 'volne' && T.b.length > 1) N = [o(T.b)]; if (nastroj === 'cara' && T.k && Math.hypot(T.k[0] - T.b[0][0], T.k[1] - T.b[0][1]) > 1) N = [o([T.b[0], T.k])]; if (nastroj === 'kvadr' && T.v) N = dvojice(T.v).map(o); if (N.length) S.app.zmen(q => { q.cary.push(...N); }); else S.kresli(); if (nastroj === 'bod') S.app.naplnFormular(); };
        el.addEventListener('pointerup', konec); el.addEventListener('pointercancel', () => { tah = null; S.kresli(); });
      } }],
    napoveda: '<p><b>Obzor</b> je výška vašich očí. Všechny vodorovné hrany předmětů se sbíhají do bodů na něm – to jsou úběžníky.</p><p>V pohledu <b>Kreslení</b> vyberte nástroj. <b>Čára</b> se sama přichytí k úběžníku nebo svislici, <b>Kvádr</b> nakreslí celou krabici jedním tahem.</p><p>K fotce posuňte úběžníky na místa, kde se sbíhají hrany domů nebo stolu, a dokreslete do ní vlastní předměty.</p>',
  });
  const lista = document.createElement('div'); lista.className = 'nastroje2d'; lista.setAttribute('role', 'group'); lista.setAttribute('aria-label', 'Nástroje');
  lista.innerHTML = NAST.map(([k, i, n, t]) => `<button type="button" class="tl" data-nastroj="${k}" title="${n} – ${t}" aria-label="${n}">${i}</button>`).join(''); $('canvas-container').appendChild(lista);
  function zvol(k) { nastroj = k; lista.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.nastroj === k))); $('pohled_kresleni').style.cursor = k === 'posun' ? 'grab' : 'crosshair'; S.kresli(); }
  lista.addEventListener('click', e => { const b = e.target.closest('[data-nastroj]'); if (b) { S.ukaz('kresleni'); zvol(b.dataset.nastroj); } });
  $('btnSmazKresbu').addEventListener('click', () => S.app.zmen(q => { q.cary = []; }));
  $('btnObkreslit').addEventListener('click', () => { try { localStorage.setItem('webapp_obkreslovani_predloha', JSON.stringify({ nazev: 'Perspektivní mřížka', svg: P.svg(S.r.archy[0], { papir: '#ffffff' }), w: S.r.archy[0].w, h: S.r.archy[0].h })); } catch (e) { console.warn(e); } });
  const obr = PAPIR_OBRAZEK({ klic: 'perspektiva', max: 1800, zmena: c => { S.obr = c ? { data: obr.data, w: c.width, h: c.height } : null; S.prepocitej(); } });
  $('btnFoto').addEventListener('click', obr.otevri); $('btnFotoPryc').addEventListener('click', obr.smaz); S.obrazek = obr;
  S.start(); zvol('cara'); obr.obnov();
})();
