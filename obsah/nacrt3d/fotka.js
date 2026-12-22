/* Z náčrtu do 3D – 📷 fotka vyplněného listu: výběr, narovnání ve workeru, ruční rohy, náhled, zadání čísel, vložení a podklad. */
(function (N) {
  'use strict';
  const MAX_STRANA = 4200;
  (N.poStartu = N.poStartu || []).push(app => {
    const $ = id => document.getElementById(id), { model, vykres } = app, okno = $('fotoOkno');
    let obr = null, zdroj = null, vysl = null, worker = null, rohy = null, cinnost = 0;

    function stav(krok) { for (const e of okno.querySelectorAll('[data-krok-fotky]')) e.hidden = e.dataset.krokFotky !== krok; }
    function hlaska(t, chyba) { const e = $('fotoHlaska'); e.textContent = t || ''; e.classList.toggle('chyba', !!chyba); }
    const ukonci = () => { if (worker) { worker.terminate(); worker = null; } };

    async function nacti(soubor) {
      const c = ++cinnost; ukonci(); vysl = null; rohy = null; hlaska(''); stav('prace'); $('fotoPostup').textContent = 'Otevírám fotku…';
      try {
        const b = await createImageBitmap(soubor, { imageOrientation: 'from-image' }), k = Math.min(1, MAX_STRANA / Math.max(b.width, b.height));
        const p = document.createElement('canvas'); p.width = Math.round(b.width * k); p.height = Math.round(b.height * k);
        const x = p.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, p.width, p.height); b.close();
        if (c !== cinnost) return;
        zdroj = p; obr = x.getImageData(0, 0, p.width, p.height);
      } catch (e) { stav('vyber'); hlaska('Obrázek se nepodařilo otevřít. Použijte JPG, PNG nebo WebP (fotky HEIC nejdřív převeďte).', true); return; }
      zpracuj();
    }
    async function zpracuj() {
      const c = ++cinnost; ukonci(); stav('prace'); $('fotoPostup').textContent = 'Hledám rohové značky…';
      await N.vzoryNacteny;
      if (c !== cinnost) return;
      const volby = { citlivost: +$('fotoCitlivost').value }; if (rohy) Object.assign(volby, { rohy: rohy.map(p => p.slice()), typ: $('fotoTyp').value, format: $('fotoFormat').value });
      worker = new Worker('nacrt3d/foto_worker.js');
      worker.onmessage = e => {
        if (c !== cinnost) return;
        const m = e.data;
        if (m.postup) { $('fotoPostup').textContent = m.postup; return; }
        ukonci();
        if (m.chyba) { hlaska(m.chyba, true); rucne(); return; }
        vysl = m.hotovo; nahled();
      };
      worker.onerror = () => { if (c !== cinnost) return; ukonci(); stav('vyber'); hlaska('Zpracování fotky se nespustilo. Obnovte stránku a zkuste to znovu.', true); };
      worker.postMessage({ obr: { data: obr.data, w: obr.width, h: obr.height }, volby, naucene: N.vzory });
    }

    // ------------------------------------------------------------ ruční rohy
    const rp = $('fotoRohy'); let tazeny = -1;
    function rucne() {
      stav('rohy');
      if (!rohy) { const w = obr.width, h = obr.height; rohy = [[0.12, 0.1], [0.88, 0.1], [0.88, 0.9], [0.12, 0.9]].map(([x, y]) => [x * w, y * h]); }
      $('fotoTyp').value = vykres.typ; $('fotoFormat').value = vykres.format; kresliRohy();
    }
    const mer = () => rp.width / obr.width;
    function kresliRohy() {
      const sir = Math.min(900, rp.parentNode.clientWidth || 600), d = devicePixelRatio || 1, k = Math.min(sir / obr.width, innerHeight * 0.52 / obr.height);
      rp.width = Math.round(obr.width * k * d); rp.height = Math.round(obr.height * k * d); rp.style.width = Math.round(obr.width * k) + 'px'; rp.style.height = Math.round(obr.height * k) + 'px';
      const x = rp.getContext('2d'), m = mer(); x.drawImage(zdroj, 0, 0, rp.width, rp.height);
      x.strokeStyle = '#ff7a00'; x.lineWidth = 2 * d; x.beginPath(); rohy.forEach((p, i) => i ? x.lineTo(p[0] * m, p[1] * m) : x.moveTo(p[0] * m, p[1] * m)); x.closePath(); x.stroke();
      rohy.forEach((p, i) => { x.beginPath(); x.arc(p[0] * m, p[1] * m, 11 * d, 0, 7); x.fillStyle = 'rgba(255,122,0,.25)'; x.fill(); x.stroke(); x.fillStyle = '#b04a00'; x.font = `700 ${12 * d}px sans-serif`; x.textAlign = 'center'; x.fillText(i + 1, p[0] * m, p[1] * m - 15 * d); });
      if (tazeny >= 0) {                                  // lupa u taženého rohu
        const p = rohy[tazeny], R = 60 * d, z = 3 * m, cx = p[0] * m < rp.width / 2 ? rp.width - R - 6 : R + 6, cy = R + 6;
        x.save(); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.clip(); x.fillStyle = '#000'; x.fill(); x.drawImage(zdroj, cx - p[0] * z, cy - p[1] * z, obr.width * z, obr.height * z); x.strokeStyle = '#ff7a00'; x.lineWidth = d; x.beginPath(); x.moveTo(cx - R, cy); x.lineTo(cx + R, cy); x.moveTo(cx, cy - R); x.lineTo(cx, cy + R); x.stroke(); x.restore();
      }
    }
    const naFotku = e => { const r = rp.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * obr.width, (e.clientY - r.top) / r.height * obr.height]; };
    rp.style.touchAction = 'none';
    rp.addEventListener('pointerdown', e => { const p = naFotku(e); let dn = Infinity; rohy.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < dn) { dn = d; tazeny = i; } }); rp.setPointerCapture(e.pointerId); rohy[tazeny] = p; kresliRohy(); });
    rp.addEventListener('pointermove', e => { if (tazeny < 0) return; const p = naFotku(e); rohy[tazeny] = [Math.max(0, Math.min(obr.width, p[0])), Math.max(0, Math.min(obr.height, p[1]))]; kresliRohy(); });
    for (const u of ['pointerup', 'pointercancel']) rp.addEventListener(u, () => { tazeny = -1; kresliRohy(); });

    // ------------------------------------------------------------ náhled a čísla
    let list = null;                                      // plátno s narovnaným listem
    function nahled() {
      const V = vysl; stav('nahled');
      list = document.createElement('canvas'); list.width = V.obraz.w; list.height = V.obraz.h;
      list.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(V.obraz.data.buffer), V.obraz.w, V.obraz.h), 0, 0);
      const p = $('fotoNahled'), k = Math.min(1, 900 / V.obraz.w), x = p.getContext('2d'); p.width = V.obraz.w * k; p.height = V.obraz.h * k;
      x.drawImage(list, 0, 0, p.width, p.height); x.fillStyle = 'rgba(255,255,255,.45)'; x.fillRect(0, 0, p.width, p.height);
      const s = V.px * k; x.lineWidth = Math.max(2, 0.45 * s); x.lineCap = 'round';
      const BARVY = { obrys: '#1f6fd1', skryta: '#0f8c5a', osa: '#8a5bd0', kota: '#d0302a' };
      for (const q of V.prvky) { x.strokeStyle = BARVY[q.pero] || '#1f6fd1'; x.setLineDash(q.pero === 'skryta' ? [2 * s, s] : q.pero === 'osa' ? [4 * s, s, 0.6 * s, s] : []); x.beginPath(); N.lomenaPrvku(q).forEach((b, i) => i ? x.lineTo(b[0] * s, b[1] * s) : x.moveTo(b[0] * s, b[1] * s)); x.stroke(); }
      const n = d => V.prvky.filter(d).length, koty = n(q => q.druh === 'kota');
      const casti = [N.TYPY_LISTU[V.typ].nazev + ' ' + V.format, 'čáry: ' + n(q => q.druh !== 'kota'), 'kóty: ' + koty, 'poznámky: ' + V.texty.length];
      $('fotoSouhrn').replaceChildren(...casti.map(t => { const e = document.createElement('span'); e.textContent = t; return e; }));
      const varov = V.hlaseni.filter(h => h.druh === 'varovani').map(h => h.text); hlaska(varov.join(' '), varov.length > 0);
      $('fotoPridat').hidden = !(vykres.prvky.length && vykres.typ === V.typ && vykres.format === V.format);
      // čísla kót: výřez z fotky + políčko
      const mist = $('fotoCisla'); mist.replaceChildren(); $('fotoCislaNadpis').hidden = !koty;
      for (const q of V.prvky) if (q.druh === 'kota') {
        const c = V.cisla[q.id], r = c && c.ramec || [Math.min(q.a[0], q.b[0]) - 4, Math.min(q.a[1], q.b[1]) - 5, Math.max(q.a[0], q.b[0]) + 4, Math.max(q.a[1], q.b[1]) + 5], ok = 2;
        const el = document.createElement('label'); el.className = 'foto-cislo';
        const v = document.createElement('canvas'), w = (r[2] - r[0] + 2 * ok) * V.px, h = (r[3] - r[1] + 2 * ok) * V.px, svis = c && c.svisle && c.ramec && (!c.cteni || c.cteni.otoceno), f = Math.min(150 / (svis ? h : w), 62 / (svis ? w : h));
        v.width = Math.max(20, (svis ? h : w) * f); v.height = Math.max(16, (svis ? w : h) * f);
        const g = v.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, v.width, v.height);
        if (svis) { g.translate(v.width, 0); g.rotate(Math.PI / 2); }
        g.drawImage(list, (r[0] - ok) * V.px, (r[1] - ok) * V.px, w, h, 0, 0, w * f, h * f);
        const i = document.createElement('input'); i.type = 'text'; i.inputMode = 'decimal'; i.placeholder = 'mm'; i.dataset.id = q.id; i.setAttribute('aria-label', 'Rozměr kóty v mm');
        const ct = c && c.cteni; if (ct && ct.platne && ct.jistota > 0.4) { i.value = ct.text.replace(/^[⌀R]/, ''); i.classList.add('navrh'); i.title = 'Přečteno z fotky – zkontrolujte'; }
        i.addEventListener('input', () => i.classList.remove('navrh'));
        i.addEventListener('focus', () => i.select());
        i.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); i.classList.remove('navrh'); const l = [...mist.querySelectorAll('input')], d = l[l.indexOf(i) + 1]; if (d) d.focus(); else $('fotoVlozit').focus(); });
        el.append(v, i); mist.append(el);
      }
      const prvni = mist.querySelector('input'); if (prvni) prvni.focus();
    }
    async function vloz(pridat) {
      const V = vysl, spatne = [...$('fotoCisla').querySelectorAll('input')].filter(i => i.value.trim() && !(N.hodnotaCisla(i.value) && N.hodnotaCisla(i.value).hodnota > 0));
      $('fotoCisla').querySelectorAll('input').forEach(i => i.classList.toggle('spatne', spatne.includes(i)));
      if (spatne.length) { spatne[0].focus(); hlaska('Opravte označená čísla (nebo je smažte).', true); return; }
      let uceni = 0; const hod = new Map();
      for (const i of $('fotoCisla').querySelectorAll('input')) {
        const h = N.hodnotaCisla(i.value); if (!h) continue; hod.set(i.dataset.id, h.hodnota);
        const c = V.cisla[i.dataset.id]; if (c && c.cteni) uceni += N.naucCislo(c.cteni, i.value, N.vzory);
      }
      if (uceni) N.ulozVzory();
      const pre = 'f' + Date.now().toString(36), prvky = V.prvky.map((p, i) => Object.assign({}, p, { id: pre + i }, p.druh === 'kota' ? { hodnota: hod.get(p.id) || null } : {}))
        .concat(V.texty.flatMap((t, j) => t.tahy.filter(l => l.length > 1).map((l, i) => ({ id: pre + 'n' + j + '_' + i, druh: 'pozn', pero: 'poznamka', body: l }))));
      if (pridat) { app.papir.zapamatuj(); vykres.prvky.push(...N.ocistiPrvky(prvky)); model.zmena(); }
      else { await app.ulozRozdelane(); app.nactiVykres({ typ: V.typ, format: V.format, tloustka: vykres.typ === 'plochy' && V.typ === 'plochy' ? vykres.tloustka : null, prvky }); }
      await app.nastavPodklad(await new Promise(ok => { const m = document.createElement('canvas'), k = 0.75; m.width = list.width * k; m.height = list.height * k; m.getContext('2d').drawImage(list, 0, 0, m.width, m.height); m.toBlob(ok, 'image/webp', 0.8); }));
      okno.close(); app.nastroj('vyber');
      const bez = prvky.filter(p => p.druh === 'kota' && p.hodnota == null).length;
      app.info(bez ? `Fotka je převedená. Kóty bez čísla: ${bez} – doplňte je v 📏 Kóty.` : 'Fotka je převedená. Zkontrolujte čáry proti podkladu (👁 Zobrazit → fotka pod kresbou).');
    }

    for (const id of ['fotoSoubor', 'fotoAparat']) $(id).addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) nacti(f); });
    okno.addEventListener('dragover', e => e.preventDefault());
    okno.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) nacti(f); });
    addEventListener('paste', e => { if (!okno.open) return; const f = [...e.clipboardData.files].find(q => q.type.startsWith('image/')); if (f) nacti(f); });
    for (const [k, t] of Object.entries(N.TYPY_LISTU)) $('fotoTyp').add(new Option(t.nazev, k));
    $('fotoZnovu').onclick = () => { cinnost++; ukonci(); rohy = null; hlaska(''); stav('vyber'); };
    $('fotoZrusit').onclick = () => { cinnost++; ukonci(); stav('vyber'); };
    $('fotoRohyOk').onclick = () => { hlaska(''); zpracuj(); }; $('fotoRohyUprav').onclick = () => { hlaska(''); rucne(); };
    $('fotoCitlivost').onchange = () => zpracuj();
    $('fotoVlozit').onclick = () => vloz(false); $('fotoPridat').onclick = () => vloz(true);
    $('fotoZavrit').onclick = () => okno.close();
    okno.addEventListener('close', () => { cinnost++; ukonci(); obr = zdroj = vysl = list = null; $('fotoCisla').replaceChildren(); });
    app.PRIKAZY.fotka = () => { rohy = null; hlaska(''); stav('vyber'); okno.showModal(); };
    app.fotka = { nacti, stavFotky: () => ({ vysl, rohy }), vloz };
  });
})(N3D);
