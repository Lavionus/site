/* Z náčrtu do 3D – dílna kolem papíru: projekty, soubor .nacrt3d.json, podklad z fotky, kontrola kót, průmět modelu na list,
   ✨ učesání, hloubka a závit vybraného tvaru, čistý výkres PDF / SVG / DXF. */
(function (N) {
  'use strict';
  (N.poStartu = N.poStartu || []).push(app => {
    const $ = id => document.getElementById(id), { model, vykres, nast, papir } = app, P = app.PRIKAZY;
    const chybaUloziste = e => Dialog.chyba('Úložiště prohlížeče nefunguje: ' + (e && e.message || e));

    // ------------------------------------------------------------ projekty
    const novyId = () => 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    let podkladBlob = null;
    function nahledKresby() {
      const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 240; c.height = 160; x.fillStyle = '#fff'; x.fillRect(0, 0, 240, 160);
      const cary = vykres.prvky.filter(p => p.druh !== 'pozn'); if (!cary.length) return c.toDataURL('image/png');
      const o = N.obalkaPrvku(cary), s = Math.min(216 / Math.max(5, o[2] - o[0]), 136 / Math.max(5, o[3] - o[1])), ox = 120 - (o[0] + o[2]) / 2 * s, oy = 80 - (o[1] + o[3]) / 2 * s;
      for (const p of cary) { const st = N.STYL_PER[p.pero] || N.STYL_PER.obrys; x.strokeStyle = st.barva; x.lineWidth = p.pero === 'obrys' ? 1.8 : 1; x.setLineDash(st.carky ? st.carky.map(v => Math.max(1, v * s * 0.6)) : []); x.beginPath(); N.lomenaPrvku(p).forEach((b, i) => i ? x.lineTo(ox + b[0] * s, oy + b[1] * s) : x.moveTo(ox + b[0] * s, oy + b[1] * s)); x.stroke(); }
      return c.toDataURL('image/png');
    }
    const dataVykresu = () => JSON.parse(JSON.stringify(Object.assign({}, vykres, { projekt: undefined })));
    async function ulozProjekt() {
      if (!vykres.projekt) vykres.projekt = novyId();
      if (!vykres.nazev) { vykres.nazev = N.TYPY_LISTU[vykres.typ].nazev + ' ' + new Date().toLocaleDateString('cs-CZ'); obnovNazev(); }
      await N.DB.uloz({ id: vykres.projekt, nazev: vykres.nazev, zmeneno: Date.now(), vykres: dataVykresu(), nahled: nahledKresby(), foto: podkladBlob || null });
    }
    /** Před otevřením jiného výkresu: rozdělaná kresba se uloží mezi projekty, nic se neztratí. */
    app.ulozRozdelane = async () => { clearTimeout(casProjektu); if (vykres.prvky.length) try { await ulozProjekt(); } catch (e) { chybaUloziste(e); throw e; } };
    let casProjektu = 0;
    function planujProjekt() { if (!vykres.projekt) return; clearTimeout(casProjektu); casProjektu = setTimeout(() => ulozProjekt().catch(e => app.info('Projekt se nepodařilo uložit: ' + (e && e.message || e))), 1500); }
    const puvodniZmena = model.zmena; model.zmena = (...a) => { puvodniZmena(...a); planujProjekt(); };
    addEventListener('pagehide', () => { if (vykres.projekt) { clearTimeout(casProjektu); ulozProjekt().catch(() => {}); } });

    const pole = $('nazevVykresu');
    function obnovNazev() { pole.value = vykres.nazev || ''; document.title = (vykres.nazev ? vykres.nazev + ' – ' : '') + 'Z náčrtu do 3D'; }
    pole.addEventListener('change', () => { vykres.nazev = pole.value.trim().slice(0, 60); obnovNazev(); model.zmena(); papir.zmenaPozadi(); });
    pole.addEventListener('keydown', e => { if (e.key === 'Enter') { pole.blur(); app.zavriNabidky(); } });

    async function seznamProjektu() {
      const mist = $('projektySeznam'); let l = [];
      try { l = await N.DB.projekty(); } catch (e) { chybaUloziste(e); return; }
      $('projektyPrazdne').hidden = l.length > 0;
      mist.replaceChildren(...l.map(p => {
        const el = document.createElement('div'), o = document.createElement('button'), im = document.createElement('img'), n = document.createElement('b'), d = document.createElement('span'), k = document.createElement('button'), s = document.createElement('button');
        el.className = 'projekt' + (p.id === vykres.projekt ? ' otevreny' : ''); o.className = 'projekt-otevrit'; o.title = 'Otevřít výkres';
        if (/^data:image\/png;base64,/.test(p.nahled || '')) im.src = p.nahled; im.alt = ''; n.textContent = p.nazev; n.dataset.i18n = 'ne';
        d.textContent = new Date(p.zmeneno).toLocaleString('cs-CZ', { dateStyle: 'medium', timeStyle: 'short' }); o.append(im, n, d);
        o.onclick = async () => { if (p.id !== vykres.projekt) { try { await app.ulozRozdelane(); } catch (e) { return; } const cel = await N.DB.projekt(p.id); if (!cel) return; app.nactiVykres(Object.assign({}, cel.vykres, { projekt: p.id, nazev: cel.nazev })); await app.nastavPodklad(cel.foto || null, true); obnovNazev(); } $('projektyOkno').close(); };
        k.className = s.className = 'tl mini'; k.textContent = '⧉'; k.title = 'Vytvořit kopii'; s.textContent = '🗑'; s.title = 'Smazat projekt'; k.setAttribute('aria-label', k.title); s.setAttribute('aria-label', s.title);
        k.onclick = async () => { await N.DB.uloz(Object.assign({}, p, { id: novyId(), nazev: (p.nazev + ' – kopie').slice(0, 60), zmeneno: Date.now() })); seznamProjektu(); };
        s.onclick = async () => { if (!await Dialog.potvrd(`Smazat projekt „${p.nazev}“? Nejde to vrátit.`)) return; if (p.id === vykres.projekt) { clearTimeout(casProjektu); delete vykres.projekt; } await N.DB.smaz(p.id); seznamProjektu(); };
        const a = document.createElement('div'); a.className = 'projekt-akce'; a.append(k, s); el.append(o, a); return el;
      }));
    }
    P.projekty = async () => { $('projektyOkno').showModal(); if (vykres.projekt) await ulozProjekt().catch(() => {}); seznamProjektu(); };
    P.ulozitProjekt = async () => { if (!vykres.prvky.length) { app.info('Zatím není co uložit – výkres je prázdný.'); return; } try { await ulozProjekt(); model.zmena(); Dialog.info('Uloženo mezi projekty. Další změny se ukládají samy.'); } catch (e) { chybaUloziste(e); } };
    P.novyVykres = async () => {
      const bylo = vykres.prvky.length; try { await app.ulozRozdelane(); } catch (e) { return; }
      app.nactiVykres({ typ: vykres.typ, format: vykres.format }); await app.nastavPodklad(null); obnovNazev();
      if (bylo) Dialog.info('Předchozí výkres je uložený v 📁 Projekty.');
    };
    $('projektyZavrit').onclick = () => $('projektyOkno').close();

    // ------------------------------------------------------------ soubor .nacrt3d.json
    P.ulozitSoubor = () => app.stahni(JSON.stringify({ format: 'nacrt3d', verze: 1, nazev: vykres.nazev, vykres: dataVykresu() }), app.jmenoSouboru() + '.nacrt3d.json', 'application/json');
    P.otevritSoubor = () => $('souborVykresu').click();
    $('souborVykresu').addEventListener('change', async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try {
        if (f.size > 30e6) throw new Error('soubor je příliš velký');
        const j = JSON.parse(await f.text()); if (!j || j.format !== 'nacrt3d' || !j.vykres || !Array.isArray(j.vykres.prvky)) throw new Error('není to výkres z této stránky');
        if (j.verze > 1) throw new Error('soubor je z novější verze stránky');
        await app.ulozRozdelane(); app.nactiVykres(Object.assign({}, j.vykres, { nazev: j.nazev || j.vykres.nazev, projekt: undefined })); await app.nastavPodklad(null); obnovNazev();
      } catch (x) { Dialog.chyba('Soubor nejde otevřít: ' + x.message); }
    });

    // ------------------------------------------------------------ podklad z fotky
    app.nastavPodklad = async (blob, zProjektu) => {
      podkladBlob = blob || null; model.podklad = null;
      if (blob) try { model.podklad = await createImageBitmap(blob); } catch (e) { podkladBlob = null; }
      $('prepPodklad').hidden = !model.podklad; N.DB.zapis('podklad', podkladBlob).catch(() => {}); papir.prekresli();
      if (!zProjektu) planujProjekt();
    };
    N.DB.cti('podklad').then(b => { if (b && !podkladBlob && vykres.prvky.length) return createImageBitmap(b).then(i => { podkladBlob = b; model.podklad = i; $('prepPodklad').hidden = false; papir.prekresli(); }); }).catch(() => {});
    P.podklad = () => { nast.podklad = nast.podklad === false; app.ulozNast(); prepinace(); papir.prekresli(); };

    // ------------------------------------------------------------ kontrola kót a průmět modelu
    function doplnKoty() {
      const K = N.kontrolaKot(vykres, model.vysledek); if (!K.chybi.length) return;
      app.zmenaVyberem(() => { for (const c of K.chybi) vykres.prvky.push({ id: novyId(), druh: 'kota', pero: 'kota', a: c.kota.a, b: c.kota.b, hodnota: c.kota.hodnota, umistit: true }); });
      app.info(`Doplněné kóty: ${K.chybi.length}. Čísla jsou podle kresby – přepište je na správné rozměry (📏 Kóty).`);
    }
    P.doplnitKoty = () => { app.vyloz(); if (N.kontrolaKot(vykres, model.vysledek).chybi.length) doplnKoty(); else app.info('Žádná kóta nechybí.'); };
    let hlasKot = [], hlasPrumetu = [];
    const slozHlaseni = () => { model.dalsiHlaseni = hlasKot.concat(hlasPrumetu); };
    model.poVykladu = () => {
      hlasKot = [];
      try {
        const K = N.kontrolaKot(vykres, model.vysledek);
        if (K.chybi.length) hlasKot.push({ druh: 'info', text: `Chybí kóty (${K.chybi.length}): ${K.chybi.slice(0, 4).map(c => c.popis).join(', ')}${K.chybi.length > 4 ? '…' : ''}. Klepnutím je doplníte podle kresby.`, akce: doplnKoty });
        for (const id of K.nadbytecne) hlasKot.push({ druh: 'info', text: `Kóta navíc: ${model.popisKot.get(id)} – tenhle rozměr už určují jiné kóty.`, prvky: [id] });
      } catch (e) { console.error(e); }
      if (!nast.prumet) hlasPrumetu = [];
      slozHlaseni();
    };
    const nactiVykresy = () => MDL.hranyPohledu ? Promise.resolve() : app.nactiSkript('modelar/jadro/vykres.js');
    let beh = 0;
    model.poStavbe = async () => {
      const b = ++beh, t = model.teleso; hlasPrumetu = [];
      if (!nast.prumet || !t || t.chyba) { model.prumet = null; slozHlaseni(); papir.prekresli(); return; }
      try {
        await nactiVykresy(); if (b !== beh) return;
        model.prumet = N.prumetNaList(MDL, vykres, model.vysledek, t);
        for (const o of N.odchylkaPrumetu(model.vysledek, model.prumet)) if (o.odchylka > 0.8) hlasPrumetu.push({ druh: 'varovani', text: `Model se od kresby liší až o ${o.odchylka.toFixed(1).replace('.', ',')} mm (${N.rozvrh(vykres.typ, vykres.format).ramy.find(r => r.id === o.pohled).nazev}) – pohledy spolu nesouhlasí.`, body: [o.misto] });
      } catch (e) { console.error(e); model.prumet = null; }
      slozHlaseni(); app.obnovKontrolu(); papir.prekresli();
    };
    P.prumet = () => { nast.prumet = !nast.prumet; app.ulozNast(); prepinace(); if (nast.prumet) app.postav(); else { model.prumet = null; app.vyloz(); } };
    function prepinace() { $('prepPrumet').setAttribute('aria-pressed', String(!!nast.prumet)); $('prepPodklad').setAttribute('aria-pressed', String(nast.podklad !== false)); }

    // ------------------------------------------------------------ ✨ učesat
    let anim = 0;
    P.ucesat = () => {
      const pozn = vykres.prvky.filter(p => p.druh === 'pozn'), stare = new Map();
      for (const p of vykres.prvky) if (p.druh === 'pozn') stare.set(p.id, p.body); else if (p.druh !== 'kota' && Array.isArray(p.tah) && p.tah.length > 1) stare.set(p.id, p.tah);
      if (!stare.size) { app.info('Není co učesat – kresba nemá čáry kreslené rukou ani poznámky.'); return; }
      if (pozn.length) { const h = N.uhladRukopis(pozn.map(p => p.body)); papir.zapamatuj(); pozn.forEach((p, i) => { p.body = h[i]; }); model.zmena(); }
      if (nast.surove) { nast.surove = false; app.ulozNast(); app.obnovTlacitka(); }
      const hotovo = () => { model.animace = null; papir.prekresli(); app.info(pozn.length ? 'Učesáno: čáry na srovnaných tvarech, poznámky na účaří.' : 'Učesáno: čáry sedí na srovnaných tvarech.'); };
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { hotovo(); return; }
      cancelAnimationFrame(anim); const t0 = performance.now(), cile = new Map(vykres.prvky.filter(p => stare.has(p.id)).map(p => [p.id, N.lomenaPrvku(p)]));
      const krok = t => {
        const k = Math.min(1, (t - t0) / 900), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        if (k >= 1) { hotovo(); return; }
        model.animace = new Map([...cile].map(([id, c]) => [id, N.mezitah(stare.get(id), c, e)])); papir.prekresli(); anim = requestAnimationFrame(krok);
      };
      anim = requestAnimationFrame(krok);
    };

    // ------------------------------------------------------------ hloubka kapsy a závit vybraného tvaru
    const hl = $('hloubkaTvaru'), zav = $('zavitTvaru');
    for (const [z, d] of Object.entries(N.ZAVITY)) zav.add(new Option(z + ' (díra ' + String(d).replace('.', ',') + ')', z));
    const jeden = () => { const s = app.vybranePrvky(); return s.length === 1 && (s[0].druh === 'kruh' || (s[0].druh === 'cara' && s[0].zavrena)) && s[0].pero !== 'osa' ? s[0] : null; };
    model.poVyberu = () => {
      const p = jeden(); $('poleHloubka').hidden = !(p && vykres.typ === 'plochy'); $('poleZavit').hidden = !(p && p.druh === 'kruh' && p.pero === 'obrys');
      if (p && document.activeElement !== hl) hl.value = p.hloubka ? String(p.hloubka).replace('.', ',') : ''; if (p) zav.value = p.zavit || '';
    };
    hl.addEventListener('change', () => { const p = jeden(); if (!p) return; const v = parseFloat(hl.value.replace(',', '.')); hl.classList.toggle('spatne', hl.value.trim() !== '' && !(v > 0)); app.zmenaVyberem(() => { if (v > 0) p.hloubka = Math.round(v * 1000) / 1000; else delete p.hloubka; }); });
    hl.addEventListener('keydown', e => { if (e.key === 'Enter') hl.blur(); });
    zav.addEventListener('change', () => { const p = jeden(); if (p) app.zmenaVyberem(() => { if (zav.value) p.zavit = zav.value; else delete p.zavit; }); });

    // ------------------------------------------------------------ čistý výkres
    let list = null;
    async function obnovVykres() {
      const b = $('vykresNahled'); b.textContent = 'Připravuji výkres…'; list = null;
      try {
        await nactiVykresy(); app.vyloz(); const t = await app.postav(); if (!t || t.chyba) throw new Error(t ? t.chyba : 'model se nepostavil');
        const m = app.MATERIALY[nast.material];
        list = N.cistyVykres(MDL, vykres, model.vysledek, t, { papir: $('vykresPapir').value, nazev: vykres.nazev || 'Díl z náčrtu', autor: $('vykresAutor').value.trim() || undefined, datum: new Date().toLocaleDateString('cs-CZ'), material: m[0], hustota: m[1] });
        // popisky (šedé) v jazyce rozhraní; název, autor a kóty jsou data uživatele
        if (window.I18N) for (const p of list.primitiva) if (p.typ === 'text' && p.sedy) p.text = I18N.t(p.text);
        const im = new Image(); im.alt = 'Náhled výkresu'; im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(MDL.vykresSvg(list)); b.replaceChildren(im);
        if (list.zmenseno) b.append('Díl se na papír nevejde ani v nejmenším měřítku – zvolte větší formát.');
      } catch (e) { b.textContent = 'Výkres nejde vytvořit: ' + e.message; }
      for (const id of ['vykresPdf', 'vykresSvg', 'vykresDxf']) $(id).disabled = !list;
    }
    P.vykres = () => { $('vykresAutor').value = nast.autor || ''; $('vykresOkno').showModal(); obnovVykres(); };
    $('vykresPapir').onchange = obnovVykres; $('vykresAutor').onchange = () => { nast.autor = $('vykresAutor').value.trim().slice(0, 40); app.ulozNast(); obnovVykres(); };
    $('vykresZavrit').onclick = () => $('vykresOkno').close();
    const jm = () => app.jmenoSouboru() + '-vykres';
    $('vykresSvg').onclick = () => app.stahni(MDL.vykresSvg(list), jm() + '.svg', 'image/svg+xml');
    $('vykresDxf').onclick = () => app.stahni(MDL.vykresDxf(list), jm() + '.dxf', 'application/dxf');
    app.pdfVykresu = async v => {
      const doc = new window.jspdf.jsPDF({ unit: 'mm', format: [v.sirka, v.vyska], orientation: 'landscape', compress: true }); let pismo = false;
      try { doc.addFileToVFS('LS.ttf', await app.nactiPismo()); doc.addFont('LS.ttf', 'LS', 'normal'); doc.setFont('LS', 'normal'); pismo = true; } catch (e) { /* bez diakritiky */ }
      const txt = t => pismo ? String(t) : String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      for (const p of v.primitiva) {
        doc.setLineWidth(p.tl === 'silna' ? 0.5 : 0.25); doc.setLineDashPattern(p.carkovana ? [2, 1] : p.osa ? [6, 1, 1, 1] : [], 0); doc.setLineCap(p.osa ? 'butt' : 'round');
        if (p.typ === 'cara') doc.line(p.x1, p.y1, p.x2, p.y2);
        else if (p.typ === 'kruh') doc.circle(p.x, p.y, p.r, 'S');
        else if (p.typ === 'sipka') { doc.setFillColor(0); doc.triangle(...p.body[0], ...p.body[1], ...p.body[2], 'F'); }
        else if (p.typ === 'text') {
          doc.setFontSize(p.vel / 0.3528); doc.setTextColor(p.sedy ? 85 : 0); const t = txt(p.text), a = (p.otoceni || 0) * Math.PI / 180, w = doc.getTextWidth(t), d = p.zarovnani === 'middle' ? w / 2 : p.zarovnani === 'end' ? w : 0;
          doc.text(t, p.x - Math.cos(a) * d, p.y - Math.sin(a) * d, { angle: -(p.otoceni || 0) });
        }
      }
      doc.setProperties({ title: vykres.nazev || 'Výkres' }); return doc;
    };
    $('vykresPdf').onclick = async () => { try { (await app.pdfVykresu(list)).save(jm() + '.pdf'); } catch (e) { Dialog.chyba('PDF se nepodařilo vytvořit: ' + e.message); } };

    obnovNazev(); prepinace(); app.vyloz(); if (nast.prumet) app.postav();
    app.ulozProjekt = ulozProjekt; app.obnovNazev = obnovNazev; app.vykresNaList = () => list;
  });
})(N3D);
