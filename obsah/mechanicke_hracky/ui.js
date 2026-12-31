/* mechanicke_hracky/ui.js – stránka nad papir2d/stranka.js. Výpočty jsou v jadro.js, šablony v listy.js, 3D v scena.js. */
/* global PAPIR_STRANKA, MECHHRA, MECHHRA_PREDVOLBY, HRACKY_LISTY, HRACKY_FIGURY, HRACKY_SCENA, Dialog, G3D */
(function () {
  'use strict';
  const J = MECHHRA, L = HRACKY_LISTY, F = HRACKY_FIGURY, $ = id => document.getElementById(id), cz = J.cz; let sc = null, th = 0.6, krok = 0, KROKY = [];
  const tr = s => (window.I18N && I18N.preloz ? I18N.preloz(s) : s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const jeV = q => J.POHYBY[q.pohyb].vacka, jeOt = q => q.pohyb === 'otaceni' || q.pohyb === 'oboji';
  const stanice = i => { const k = 's' + i, s = f => p => f(p[k]); return { id: k, nazev: `Figurka ${i}`, zavreny: i > 1, kdyz: p => p.pocet >= i, souhrn: p => J.POHYBY[p[k].pohyb].nazev.toLowerCase(), pole: [
    { p: k + '.figura', popis: 'Silueta', typ: 'vyber', moznosti: [...F.seznam, ['vlastni', '📷 Vlastní silueta']] }, { p: k + '.barva', popis: 'Barva', typ: 'barva' },
    { p: k + '.vel', popis: 'Výška figurky', krok: 5 }, { p: k + '.zrcadlo', popis: 'Otočit na druhou stranu', typ: 'zaskrt' },
    { p: k + '.pohyb', popis: 'Co dělá', typ: 'vyber', cele: true, moznosti: Object.entries(J.POHYBY).map(([h, q]) => [h, q.ikona + ' ' + q.nazev]) },
    { p: k + '.zakon', popis: 'Průběh pohybu', typ: 'vyber', cele: true, kdyz: s(jeV), moznosti: Object.entries(J.ZAKONY).map(([h, q]) => [h, `${q.nazev} – ${q.kratce}`]) },
    { p: k + '.zdvih', popis: 'Zdvih', krok: 1, kdyz: s(jeV) }, { p: k + '.faze', popis: 'Zpoždění', jedn: '°', krok: 15, title: 'O kolik stupňů kliky začne pohyb později', kdyz: s(q => q.pohyb !== 'otaceni' || q.pohon !== 'treni') },
    { p: k + '.prevod', popis: 'Otáček figurky na 1 otáčku kliky', jedn: '×', krok: 0.05, kdyz: s(q => q.pohyb === 'otaceni') },
    { p: k + '.pohon', popis: 'Jak se otáčí', typ: 'vyber', cele: true, kdyz: s(q => q.pohyb === 'otaceni'), moznosti: Object.entries(J.POHONY) }, { p: k + '.zuby', popis: 'Kolíků ve vodorovném kole', jedn: 'ks', krok: 1, kdyz: s(q => q.pohyb === 'otaceni' && q.pohon !== 'treni') },
    { p: k + '.kridloTvar', popis: 'Křídla', typ: 'vyber', moznosti: Object.entries(F.KRIDLA).map(([h, q]) => [h, q[0]]), kdyz: s(q => q.pohyb === 'kridla') }, { p: k + '.kridlo', popis: 'Délka křídla', krok: 5, kdyz: s(q => q.pohyb === 'kridla') }, { p: k + '.vykyv', popis: 'Náklon na každou stranu', jedn: '°', krok: 1, kdyz: s(q => q.pohyb === 'kolebka' || q.pohyb === 'houpani' || q.pohyb === 'kridla') },
    { p: k + '.talir', popis: 'Talíř – průměr (0 = bez)', krok: 10, title: 'Na talíř se vejde víc figurek dokola, vznikne kolotoč', kdyz: s(jeOt) }, { p: k + '.kusu', popis: 'Figurek na talíři', jedn: 'ks', krok: 1, kdyz: s(q => jeOt(q) && q.talir > 0) }],
    html: `<div class="tlacitka"><button type="button" class="tl" data-nahraj="${i}" title="Obrázek, fotka nebo SVG s jednou postavou">📷 Vlastní silueta…</button></div>` }; };
  /** Jedna 3D scéna pro dva pohledy: přestěhuje ji do toho, který je vidět. */
  function scena(el, r) {
    if (!r.dily) return false; el.classList.add('pohled3d');
    if (!sc) { sc = S.scena = HRACKY_SCENA(el, { vidno: h => !h.hidden && !document.hidden, poZmene: t => { th = t; } }); sc.th = th; if (!matchMedia('(prefers-reduced-motion: reduce)').matches) sc.hraj(true); }
    sc.presun(el); if (S.posl !== r) { S.posl = r; const bok = r.stanice.every(q => q.pohyb === 'houpani'); if (S.bok !== undefined && S.bok !== bok) sc.zBoku(bok); S.bok = bok; sc.nastav(r); } return true;
  }
  const uzky = () => $('canvas-container').clientWidth < 560;   // na telefonu užší graf, ať jdou číst popisky
  /** Časová osa: posun křivky = zpoždění, body a kreslení = vlastní průběh, červená čára = klika. */
  function casovaOsa(el) {
    let t = null, fok = null; const G = L.GR, bod = e => S.bod('graf', e), st = i => 's' + (i + 1), mod = x => ((x % 360) + 360) % 360;
    const vyska = (i, y) => Math.max(0, Math.min(100, Math.round(100 * (1 - (y - G.y0 - i * (G.h + G.mez)) / G.h))));
    const vzorky = (s, n) => { const f = J.zakon(s); return Array.from({ length: n }, (_, k) => Math.round(100 * f(2 * Math.PI * k / n))); };
    const klika = x => { const a = Math.max(0, Math.min(1, (x - G.x0) / G.w)) * 2 * Math.PI; th = Math.min(a, 2 * Math.PI - 1e-4); if (sc) { sc.hraj(false); sc.jdi(th); } };
    function kresliDo(i, x, y) {
      const k = Math.round(mod((x - G.x0) / G.w * 360 - S.app.p[st(i)].faze) / 10) % 36, v = vyska(i, y), od = t.posl;
      S.app.zmen(q => { const s = q[st(i)]; if (s.body.length !== 36) s.body = vzorky(s, 36); if (od) { let d = ((k - od[0]) % 36 + 36) % 36; if (d > 18) d -= 36; for (let m = 1; m <= Math.abs(d); m++) s.body[((od[0] + Math.sign(d) * m) % 36 + 36) % 36] = Math.round(od[1] + (v - od[1]) * m / Math.abs(d)); } s.body[k] = v; }, 'kresba:' + i); t.posl = [k, v];
    }
    const AKCE = {
      vlastni: i => S.app.zmen(q => { const s = q[st(i)]; s.body = vzorky(s, 12); s.zakon = 'vlastni'; }),
      uhlad: i => S.app.zmen(q => { const b = q[st(i)].body, n = b.length; q[st(i)].body = b.map((v, k) => Math.round((b[(k + n - 1) % n] + 2 * v + b[(k + 1) % n]) / 4)); }),
      vlna: () => S.app.zmen(q => { for (let i = 0; i < q.pocet; i++) q[st(i)].faze = Math.round(360 * i / q.pocet); }), naraz: () => S.app.zmen(q => { for (let i = 0; i < q.pocet; i++) q[st(i)].faze = 0; }),
    };
    el.addEventListener('pointerdown', e => {
      const c = e.target.closest && e.target.closest('[data-k],[data-akce],[data-faze],[data-kresli],[data-klika]'); if (!c) return; e.preventDefault(); e.stopImmediatePropagation(); const d = c.dataset, [x, y] = bod(e);
      fok = null; if (d.akce) { AKCE[d.akce](+d.i); S.app.naplnFormular(); return; }
      if (d.k !== undefined) t = { druh: 'bod', i: +d.st, k: +d.k, x }; else if (d.faze !== undefined) t = { druh: 'faze', i: +d.faze, x, f: S.app.p[st(+d.faze)].faze }; else if (d.kresli !== undefined) { t = { druh: 'kresba', i: +d.kresli }; kresliDo(t.i, x, y); } else { t = { druh: 'klika' }; klika(x); }
      try { el.setPointerCapture(e.pointerId); } catch (x1) { /* syntetická událost */ }
    }, true);
    el.addEventListener('pointermove', e => {
      if (!t) return; e.stopImmediatePropagation(); const [x, y] = bod(e);
      if (t.druh === 'bod' && Math.abs(x - t.x) > Math.max(12, 0.6 * G.w / S.app.p[st(t.i)].body.length)) t = { druh: 'kresba', i: t.i };   // tah do strany od bodu = kreslení
      if (t.druh === 'bod') { const v = vyska(t.i, y); S.app.zmen(q => { q[st(t.i)].body[t.k] = v; }, 'graf:' + t.i + ':' + t.k); } else if (t.druh === 'kresba') kresliDo(t.i, x, y); else if (t.druh === 'klika') klika(x);
      else { const f = Math.round(mod(t.f + (x - t.x) / G.w * 360) / 5) * 5 % 360; S.app.zmen(q => { q[st(t.i)].faze = f; }, 'faze:' + t.i); }
    }, true);
    /* klávesnice: šipky na křivce = zpoždění, na bodu nahoru a dolů = hodnota, do stran = další bod; graf se překreslí, zaměření se vrátí */
    const vyber = d => (d.k !== undefined ? `[data-st="${d.st}"][data-k="${d.k}"]` : d.faze !== undefined ? `[data-faze="${d.faze}"]` : d.klika ? '[data-klika]' : `[data-akce="${d.akce}"][data-i="${d.i}"]`);
    new MutationObserver(() => { if (!fok || (document.activeElement && document.activeElement !== document.body && !el.contains(document.activeElement))) return; const q = el.querySelector(vyber(fok)); if (q) q.focus(); }).observe(el, { childList: true });
    el.addEventListener('focusout', () => setTimeout(() => { if (document.activeElement && document.activeElement !== document.body && !el.contains(document.activeElement)) fok = null; }, 0));
    el.addEventListener('keydown', e => {
      const c = e.target.closest && e.target.closest('[data-k],[data-akce],[data-faze],[data-klika]'); if (!c || e.ctrlKey || e.metaKey || e.altKey) return; const d = c.dataset, sm = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key], kr = e.shiftKey ? 1 : 5;
      if (d.akce ? !(e.key === 'Enter' || e.key === ' ') : !sm) return; e.preventDefault(); e.stopPropagation(); fok = Object.assign({}, d);
      if (d.akce) { AKCE[d.akce](+d.i); S.app.naplnFormular(); } else if (d.klika) klika(G.x0 + G.w * mod(th * 180 / Math.PI + sm * kr) / 360);
      else if (d.faze !== undefined) { S.app.zmen(q => { q[st(+d.faze)].faze = mod(Math.round(q[st(+d.faze)].faze + sm * kr)); }, 'faze:' + d.faze); S.app.naplnFormular(); }
      else if (/Up|Down/.test(e.key)) S.app.zmen(q => { const b = q[st(+d.st)].body; b[+d.k] = Math.max(0, Math.min(100, b[+d.k] + sm * kr)); }, 'graf:' + d.st + ':' + d.k);
      else { const n = S.app.p[st(+d.st)].body.length; fok = { st: d.st, k: String((+d.k + sm + n) % n) }; const q = el.querySelector(vyber(fok)); if (q) q.focus(); }
    });
    let byl = uzky(); addEventListener('resize', () => { if (byl !== uzky()) { byl = uzky(); if (!el.hidden) S.kresli(); } });
    const pus = () => { if (t && t.druh !== 'klika') S.app.naplnFormular(); t = null; }; el.addEventListener('pointerup', pus); el.addEventListener('pointercancel', pus);
  }
  /* ---------- stavba po krocích ---------- */
  let panel = null;
  function ukazKrok(o = 0) {
    krok = Math.max(0, Math.min(KROKY.length - 1, krok + o)); const k = KROKY[krok]; if (!k) return;
    if (!panel) {
      panel = document.createElement('div'); panel.className = 'krok-stavby'; panel.innerHTML = '<button type="button" class="tl" id="krokZpet" aria-label="Předchozí krok" title="Předchozí krok (←)">◀</button><div class="krok-text"><b id="krokCislo"></b><p id="krokText" aria-live="polite"></p></div><button type="button" class="tl" id="krokDal" aria-label="Další krok" title="Další krok (→)">▶</button>';
      $('pohled_postup').appendChild(panel); $('krokZpet').addEventListener('click', () => ukazKrok(-1)); $('krokDal').addEventListener('click', () => ukazKrok(1));
    }
    $('krokCislo').textContent = `${krok + 1} / ${KROKY.length}`; $('krokText').textContent = tr(k.text); $('krokZpet').disabled = !krok; $('krokDal').disabled = krok === KROKY.length - 1;
    const v = k.vidno && k.vidno.length ? k : KROKY.slice(0, krok + 1).reverse().find(q => q.vidno && q.vidno.length && !q.jen) || KROKY[KROKY.length - 1]; sc.ukazKrok({ vidno: v.vidno, nove: v === k ? k.nove : [] });
  }
  document.addEventListener('keydown', e => { if (!panel || $('pohled_postup').hidden || e.ctrlKey || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) return; if (e.key === 'ArrowRight') { e.preventDefault(); ukazKrok(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); ukazKrok(-1); } });
  /** Tisk návodu: obrázky kroků, seznam dílů a tyček. */
  function navod() {
    if (!S.r || !S.r.dily) return; if (!sc || S.posl !== S.r) S.ukaz('chod'); const r = S.r, K = L.postup(r), O = sc.obrazky(K, 720, 540), jm = S.app.p.nazev || tr('Mechanická hračka na kliku');
    const f = document.createElement('iframe'); f.setAttribute('aria-hidden', 'true'); f.id = 'ramNavod'; f.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px';
    f.srcdoc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(jm)}</title><style>@page{size:A4;margin:14mm}body{font:11pt/1.4 "Liberation Sans",Arial,sans-serif;color:#222;margin:0}h1{font-size:18pt;margin:0 0 4mm}h2{font-size:13pt;margin:7mm 0 2mm}table{border-collapse:collapse;width:100%;font-size:9.5pt}th,td{border-bottom:.2mm solid #bbb;padding:1mm 2mm;text-align:left}.c{text-align:right;white-space:nowrap}.k{display:grid;grid-template-columns:1fr 1fr;gap:5mm}.k .s{grid-column:1/-1;display:flex;gap:3mm}.k section{break-inside:avoid;border:.2mm solid #ccc;border-radius:2mm;padding:3mm}.k img{width:100%;display:block}.k p{margin:0}.k b{font-size:13pt}h3{font-size:11pt;margin:4mm 0 1mm}</style></head><body><h1>${esc(jm)}</h1><div class="k">${K.map((k, i) => `<section${O[i] ? '' : ' class="s"'}><b>${i + 1}.</b>${O[i] ? `<img alt="" src="${O[i]}">` : ''}<p>${esc(tr(k.text))}</p></section>`).join('')}</div>${tabulky(r, x => tr(x))}</body></html>`;
    f.onload = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 60000); }; const st = $('ramNavod'); if (st) st.remove(); document.body.appendChild(f); return { K, O };
  }
  /* ---------- GIF a video ---------- */
  let zrus = false;
  async function film(druh) {
    if (!S.r || !S.r.dily || $('prubehFilmu')) return null;
    // modální okno: během záznamu nejde měnit návrh ani přepnout pohled, Esc = zrušit
    const box = document.createElement('dialog'), nadech = (ms = 0) => new Promise(ok => setTimeout(ok, ms)); box.className = 'prubeh-filmu'; box.id = 'prubehFilmu'; box.innerHTML = '<span role="status">Připravuji…</span><button type="button" class="tl">Zrušit</button>'; document.body.appendChild(box); zrus = false;
    box.lastChild.addEventListener('click', () => { zrus = true; }); box.addEventListener('cancel', e => { e.preventDefault(); zrus = true; }); box.showModal(); const pis = t => { box.firstChild.textContent = t; };
    await nadech(150); if (!S.r.dily) { box.remove(); return null; } S.ukaz('chod'); const r = S.r, gif = druh === 'gif', w = gif ? 480 : 1280, h = gif ? 400 : 960, fps = gif ? 20 : 30, naOt = 60 / sc.ot, sm = J.smycka(r) || 1, ot = gif ? (sm * naOt * fps > 160 ? 1 : sm) : Math.max(sm, Math.ceil(6 / naOt / sm) * sm), N = Math.max(12, Math.min(gif ? 160 : 1800, Math.round(ot * naOt * fps)));
    const bezi = sc.bezi, th0 = sc.th, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: gif }); c.width = w; c.height = h;
    sc.hraj(false); const kresli = k => { g.drawImage(sc.snimek(2 * Math.PI * ot * k / N, w, h), 0, 0, w, h); };
    try {
      let blob, pr;
      if (gif) {
        if (!window.ANIMACE_GIF) await G3D.nactiSkript('animace_gif/jadro.js'); const V = [];
        for (let k = 0; k < N; k++) { if (zrus) return null; kresli(k); V.push({ obr: { sirka: w, vyska: h, data: g.getImageData(0, 0, w, h).data }, delka: 1000 / fps }); if (k % 5 === 0) { pis(tr(`Snímek ${k + 1} z ${N}`)); await nadech(); } }
        pis(tr('Skládám GIF…')); await nadech(30); if (zrus) return null; blob = new Blob([ANIMACE_GIF.kodujGif(V, { barev: 128 })], { type: 'image/gif' }); await nadech(); if (zrus) return null; pr = '.gif';
      } else {
        if (!window.Mediabunny) await G3D.nactiSkript('lib/mediabunny.min.js'); const MB = window.Mediabunny, roz = { width: w, height: h }; let mp4 = true, kodek = await MB.getFirstEncodableVideoCodec(['avc'], roz); if (!kodek) { mp4 = false; kodek = await MB.getFirstEncodableVideoCodec(['vp9', 'vp8', 'av1'], roz); }
        if (!kodek) { Dialog.chyba('Tento prohlížeč neumí ukládat video. Zkuste GIF.'); return null; }
        const v = new MB.Output({ format: mp4 ? new MB.Mp4OutputFormat({ fastStart: 'in-memory' }) : new MB.WebMOutputFormat(), target: new MB.BufferTarget() }), z = new MB.CanvasSource(c, { codec: kodek, bitrate: MB.QUALITY_HIGH }); v.addVideoTrack(z, { frameRate: fps }); await v.start();
        for (let k = 0; k < N; k++) { if (zrus) { await v.cancel(); return null; } kresli(k); await z.add(k / fps, 1 / fps); if (k % 10 === 0) { pis(tr(`Snímek ${k + 1} z ${N}`)); await nadech(); } }
        z.close(); await v.finalize(); if (zrus) return null; blob = new Blob([v.target.buffer], { type: mp4 ? 'video/mp4' : 'video/webm' }); pr = mp4 ? '.mp4' : '.webm';
      }
      S.app.stahni(blob, S.app.jmeno(pr), blob.type); return { blob, N, ot, pr };
    } catch (e) { console.error(e); Dialog.chyba('Záznam se nepodařilo uložit: ' + (e && e.message || e)); return null; } finally { box.remove(); sc.konecSnimku(); sc.jdi(th0); sc.hraj(bezi); }
  }
  /* ---------- vlastní silueta z obrázku nebo SVG ---------- */
  let dlg = null, zdroj = null, cil = 1, tvarV = null;
  async function nactiObrazek(f) {
    let b = f; if (/svg/.test(f.type) || /\.svg$/i.test(f.name)) {   // SVG bez rozměrů by Firefox na plátno nenakreslil
      const d = new DOMParser().parseFromString(await f.text(), 'image/svg+xml'), s = d.documentElement; if (s.nodeName.toLowerCase() !== 'svg' || d.querySelector('parsererror')) throw new Error('svg'); const vb = (s.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number), W = vb[2] || parseFloat(s.getAttribute('width')) || 600, H = vb[3] || parseFloat(s.getAttribute('height')) || 600, k = 800 / Math.max(W, H);
      if (!s.getAttribute('viewBox')) s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('width', String(W * k)); s.setAttribute('height', String(H * k)); b = new Blob([new XMLSerializer().serializeToString(d)], { type: 'image/svg+xml' });
    }
    const u = URL.createObjectURL(b); try { const i = new Image(); i.src = u; await i.decode(); const k = Math.min(1, 800 / Math.max(i.naturalWidth, i.naturalHeight)), w = Math.max(8, Math.round(i.naturalWidth * k)), h = Math.max(8, Math.round(i.naturalHeight * k)), c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(i, 0, 0, w, h); return { w, h, g: STENCIL.sedotisk(g.getImageData(0, 0, w, h).data, w, h) }; } finally { URL.revokeObjectURL(u); }
  }
  /** šedý obrázek → práh → největší souvislý kus → obrysy v tisícinách výšky (y nahoru) */
  function obkresli(z, prah, inv, hlad, diryAno) {
    const ST = STENCIL, { w, h, g } = z; let m = new Uint8Array(w * h); for (let i = 0; i < m.length; i++) m[i] = (g[i] < prah) !== inv ? 1 : 0; m = ST.vyhladMasku(m, w, h, hlad); const k = ST.komponenty(m, w, h, 1, true); if (!k.pocet) return null;
    let n = 0; for (let i = 1; i < k.pocet; i++) if (k.plochy[i] > k.plochy[n]) n = i; if (k.plochy[n] < 100) return null; for (let i = 0; i < m.length; i++) m[i] = k.stitky[i] === n ? 1 : 0;
    const ob = ST.obal(m, w, h, 2), Q = PLOCHY; let O; for (let eps = 0.8, q = 0; q < 6; q++, eps *= 1.5) { O = ST.vektorizuj(ob.maska, ob.w, ob.h, { eps, vyhlazeni: 1 }).obrysy.filter(o => o.length > 2); if (O.reduce((s, o) => s + o.length, 0) < 700) break; }
    if (!O.length) return null; O.sort((a, b) => Math.abs(Q.obsah(b)) - Math.abs(Q.obsah(a))); const b = Q.obal([O[0]]), H = b[3] - b[1] || 1, N = o => o.flatMap(([x, y]) => [Math.round((x - (b[0] + b[2]) / 2) / H * 1000), Math.round((b[3] - y) / H * 1000)]);
    const v = F.overVlastni([N(O[0]), ...(diryAno ? O.slice(1).filter(o => Math.abs(Q.obsah(o)) > (0.03 * H) ** 2).slice(0, 25).map(N) : [])]); return v.length ? v : null;
  }
  function nahledV() {
    tvarV = zdroj && obkresli(zdroj, +$('vsPrah').value, $('vsInv').checked, +$('vsHlad').value, $('vsDiry').checked); $('vsPouzit').disabled = !tvarV;
    const n = $('vsNahled'); if (!tvarV) { n.innerHTML = ''; $('vsZprava').textContent = zdroj ? tr('V obrázku není vidět žádný tvar. Posuňte práh nebo zaškrtněte prohození barev.') : ''; return; }
    const O = F.tvar('vlastni', 100, tvarV), b = PLOCHY.obal(O), kr = [-1, 0, 1].every(k => PLOCHY.uvnitr(O, k * 4, 3)); $('vsZprava').textContent = kr ? tr('Hotovo. Spodek siluety se zasadí do tyčky.') : tr('Dole uprostřed je silueta úzká nebo prázdná. K tyčce ji spojí jazýček, zkontrolujte ho v náhledu.');
    n.innerHTML = `<svg viewBox="${b[0] - 4} -104 ${b[2] - b[0] + 8} 108" data-i18n="ne"><path d="${O.map(r => 'M' + r.map(q => q[0].toFixed(1) + ' ' + (-q[1]).toFixed(1)).join('L') + 'Z').join('')}" fill="${S.app.p['s' + cil].barva}" fill-rule="evenodd" stroke="currentColor" stroke-width="0.6"/></svg>`;
  }
  async function vyberObrazek(f) {
    if (!f) return; try { if (!window.STENCIL) await G3D.nactiSkript('stencil/jadro.js'); zdroj = await nactiObrazek(f); const ST = STENCIL, { g, w, h } = zdroj, prah = Math.max(10, Math.min(245, Math.round(ST.otsu(ST.histogram(g))))); let tm = 0, vs = 0; for (let i = 0; i < w; i++) { vs += 2; tm += (g[i] < prah) + (g[(h - 1) * w + i] < prah); } for (let j = 0; j < h; j++) { vs += 2; tm += (g[j * w] < prah) + (g[j * w + w - 1] < prah); } $('vsPrah').value = prah; $('vsInv').checked = tm > vs * 0.6; } catch (e) { console.warn(e); zdroj = null; Dialog.chyba('Obrázek se nepodařilo načíst. Zkuste PNG, JPG nebo SVG.'); } nahledV();
  }
  function otevriSiluetu(i) {
    cil = i; if (!dlg) {
      dlg = document.createElement('dialog'); dlg.className = 'napoveda-dlg'; dlg.id = 'dlgSilueta'; dlg.innerHTML = `<div class="hlava"><h2>Vlastní silueta</h2><button class="tl" id="vsZavrit" aria-label="Zavřít">✕</button></div><div class="telo"><p>Nejlépe funguje tmavá postava na světlém pozadí. Vezme se největší souvislý kus, obrázek neopustí počítač.</p><div class="tlacitka"><button type="button" class="tl hlavni" id="vsVybrat">📂 Vybrat obrázek nebo SVG…</button><input type="file" id="vsSoubor" class="skryty" accept="image/*,.svg"></div><div id="vsNahled"></div><p id="vsZprava" role="status"></p><label for="vsPrah">Práh mezi světlým a tmavým</label><input type="range" id="vsPrah" min="5" max="250" value="128"><label for="vsHlad">Vyhlazení obrysu</label><input type="range" id="vsHlad" min="0" max="6" value="1"><label class="zaskrt"><input type="checkbox" id="vsInv"> <span>Prohodit světlé a tmavé</span></label><label class="zaskrt"><input type="checkbox" id="vsDiry" checked> <span>Vyřezat i otvory uvnitř</span></label><div class="tlacitka"><button type="button" class="tl hlavni" id="vsPouzit" disabled>Použít siluetu</button></div></div>`;
      document.body.appendChild(dlg); $('vsZavrit').addEventListener('click', () => dlg.close()); $('vsVybrat').addEventListener('click', () => $('vsSoubor').click()); $('vsSoubor').addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; vyberObrazek(f); });
      for (const id of ['vsPrah', 'vsHlad', 'vsInv', 'vsDiry']) $(id).addEventListener('input', () => { if (zdroj) nahledV(); }); dlg.addEventListener('dragover', e => e.preventDefault()); dlg.addEventListener('drop', e => { e.preventDefault(); vyberObrazek(e.dataTransfer.files[0]); });
      $('vsPouzit').addEventListener('click', () => { const v = tvarV; if (!v) return; S.app.zmen(q => { q['s' + cil].vlastni = v; q['s' + cil].figura = 'vlastni'; }); S.app.naplnFormular(); dlg.close(); });
    }
    nahledV(); dlg.showModal();
  }
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-nahraj]'); if (b) otevriSiluetu(+b.dataset.nahraj); });
  window.addEventListener('change', e => { const m = /^s(\d)\.figura$/.exec((e.target.dataset || {}).p || ''); if (m && e.target.value === 'vlastni' && !S.app.p['s' + m[1]].vlastni.length) { e.stopImmediatePropagation(); e.target.value = S.app.p['s' + m[1]].figura; otevriSiluetu(+m[1]); } }, true);
  const S = PAPIR_STRANKA({
    typ: 'mechanicke_hracky', nazev: 'Mechanické hračky na kliku', ikona: '🎠', klic: 'webapp_mechanicke_hracky', soubor: 'hracka', vychozi: Object.assign({}, J.VYCHOZI, G3D.kopie(MECHHRA_PREDVOLBY[0].z)), meze: J.MEZE, uprav: J.uprav, rucniStart: true, zpozdeni: 90,
    dlazdice: { p: 'pocet', nazev: 'Počet figurek', moznosti: [[1, '①', 'jedna'], [2, '②', 'dvě'], [3, '③', 'tři'], [4, '④', 'čtyři']] },
    levy: { nazev: 'Figurky a pohyb', kratce: 'Figurky', ikona: '🎭', oddily: [1, 2, 3, 4].map(stanice) },
    pravy: { nazev: 'Krabička a materiál', kratce: 'Krabička', ikona: '🪵', oddily: [
      { id: 'kulisa', nazev: 'Kulisa vpředu', souhrn: p => J.KULISY[p.kulisa], pole: [{ p: 'kulisa', popis: 'Tvar', typ: 'vyber', moznosti: Object.entries(J.KULISY) }, { p: 'kulisaVyska', popis: 'Výška', krok: 2, kdyz: p => p.kulisa !== 'zadna' }, { p: 'kulisaBarva', popis: 'Barva', typ: 'barva', kdyz: p => p.kulisa !== 'zadna' }] },
      { id: 'desky', nazev: 'Tloušťky desek', souhrn: p => `${cz(p.tk, 1)} / ${cz(p.tv, 1)} / ${cz(p.tf, 1)} mm`, pole: [{ p: 'tk', popis: 'Krabička', krok: 1 }, { p: 'tv', popis: 'Vačky a klika', krok: 1 }, { p: 'tf', popis: 'Figurky', krok: 1 }, { p: 'barvaRam', popis: 'Barva dřeva', typ: 'barva' }], html: '<p class="napoveda">Změřte skutečnou tloušťku posuvkou. Překližka „4 mm“ mívá 3,6–4,1 mm a zářezy se počítají přesně.</p>' },
      { id: 'tyce', nazev: 'Hřídel a tyčky', souhrn: p => `${cz(p.hridel, 1)} / ${cz(p.tyc, 1)} mm`, pole: [{ p: 'hridelTvar', popis: 'Hřídel', typ: 'vyber', cele: true, moznosti: [['ctverec', 'čtvercový hranolek (vačky se natočí samy)'], ['kruh', 'kulatina (natočit podle rysek)']] }, { p: 'hridel', popis: 'Hřídel – síla', krok: 1 }, { p: 'tyc', popis: 'Tyčky – síla', krok: 1 }, { p: 'kolik', popis: 'Kolíky – síla', krok: 1, kdyz: p => ['s1', 's2', 's3', 's4'].slice(0, p.pocet).some(k => p[k].pohyb === 'otaceni' && p[k].pohon !== 'treni') }] },
      { id: 'vule', nazev: 'Vůle a lícování', zavreny: true, pole: [{ p: 'vule', popis: 'Pohyblivé díly', krok: 0.1, title: 'O kolik je otvor větší než tyčka' }, { p: 'lepeni', popis: 'Lepené spoje', krok: 0.05 }, { p: 'rezka', popis: 'Šířka řezu laseru', krok: 0.05, title: 'Obrysy se zvětší o polovinu řezu; pro lupínkovou pilku nechte 0' }], html: '<p class="napoveda">Nejdřív vyřízněte jedno vodítko a zkuste, jestli v něm tyčka volně padá vlastní vahou.</p>' },
      { id: 'rozmery', nazev: 'Rozměry krabičky', zavreny: true, pole: [{ p: 'rozestup', popis: 'Rozestup (0 = sám)', krok: 5 }, { p: 'hloubka', popis: 'Hloubka (0 = sama)', krok: 5 }] },
      { id: 'sablony', nazev: 'Šablony', souhrn: p => ({ A4: 'A4', A3: 'A3', L400: '400 × 300', L600: '600 × 400' }[p.format]), pole: [{ p: 'format', popis: 'List', typ: 'vyber', moznosti: [['A4', 'papír A4'], ['A3', 'papír A3'], ['L400', 'deska 400 × 300 mm'], ['L600', 'deska 600 × 400 mm']] }, { p: 'popisky', popis: 'Čísla dílů a rysky', typ: 'zaskrt' }] }] },
    predvolby: MECHHRA_PREDVOLBY,
    popis: p => `${p.pocet}× – ` + ['s1', 's2', 's3', 's4'].slice(0, p.pocet).map(k => J.POHYBY[p[k].pohyb].nazev.toLowerCase()).join(', '),
    sestav: p => { const r = J.sestav(p); r.archy = L.archy(r); const n = r.archy.length; r.vysledky.push(['Šablony', n + (n === 1 ? ' list' : n < 5 ? ' listy' : ' listů'), 'v měřítku 1 : 1']); return r; },
    pohledy: [
      { id: 'chod', nazev: 'V chodu', cely: () => sc && sc.cely(), kresli: (el, p, r) => { if (!scena(el, r)) return; sc.ukazKrok(null); } },
      { id: 'graf', nazev: 'Časová osa', tip: 'Křivku táhněte do stran, vlastní průběh nakreslete myší', svg: (p, r) => { L.GR.w = uzky() ? 340 : 720; return r.stanice ? L.graf(r, th, true) : { w: 100, h: 60, svg: '' }; }, pripoj: casovaOsa },
      { id: 'postup', nazev: 'Stavba', cely: () => sc && sc.cely(), kresli: (el, p, r) => { if (!scena(el, r)) return; KROKY = L.postup(r); krok = Math.max(0, Math.min(KROKY.length - 1, krok)); ukazKrok(); } },
      { id: 'vykres', nazev: 'Výkres', svg: (p, r) => (r.dily ? L.vykres(r) : { w: 100, h: 60, svg: '' }) },
    ],
    poPrepoctu: (p, r) => { $('navic2d').innerHTML = r.dily ? kusovnik(p, r) : ''; },
    exporty: [{ id: 'btnNavod', text: '🖨 Návod s obrázky', pozn: 'kroky stavby, díly a tyčky', f: navod }, { id: 'btnGif', text: '🎞 GIF v chodu', pozn: 'jedna smyčka', f: () => film('gif') }, { id: 'btnVideo', text: '🎬 Video v chodu', pozn: 'MP4 nebo WebM', f: () => film('video') }, { id: 'btnStl', text: '⬇ STL dílů pro 3D tisk', pozn: 'naplocho, podložka 210 × 210', f: stl }, { id: 'btnObrazek', text: '🖼 Obrázek hračky', pozn: 'PNG', f: () => { S.ukaz('chod'); setTimeout(() => { const u = sc.png(); S.app.stahni(G3D_blob(u), S.app.jmeno('.png'), 'image/png'); }, 150); } }],
    nahodny: q => { const R = Math.random, v = a => a[Math.floor(R() * a.length)]; for (const k of ['s1', 's2', 's3', 's4']) { const poh = v(['zdvih', 'zdvih', 'oboji', 'kolebka', 'otaceni', 'houpani']); Object.assign(q[k], { pohyb: poh, zakon: v(['excentr', 'dva', 'vydrz', 'kyvnuti', 'uder']), zdvih: 8 + Math.round(R() * 8), faze: 30 * Math.floor(R() * 12), figura: v(F.seznam)[0], vel: 40 + 5 * Math.round(R() * 8), vykyv: 8 + Math.round(R() * 8), talir: 0, zrcadlo: R() < 0.5, barva: v(['#d95f3b', '#c98b52', '#4d7fb8', '#6f9a4d', '#8a63b8', '#e8b93a', '#2f3b4a', '#c62f3b']) }); } q.kulisa = v(Object.keys(J.KULISY)); return q; },
    napoveda: '<p>Otáčíte klikou, vačky na hřídeli zvedají tyčky a figurky nad víkem ožijí. Vyberte siluetu a pohyb, stránka dopočítá vačky, vodítka, krabičku i délky tyček.</p><p><b>Co je potřeba:</b> překližka 3–6 mm, hranolek nebo kulatina na hřídel, tyčky, lepidlo na dřevo, lupínková pilka nebo laser. Na kolébání ještě hřebík nebo drát Ø 3 mm.</p><p><b>Časová osa:</b> ukazuje pohyb všech figurek během jedné otáčky. Tažením křivky do stran figurku zpozdíte. Tlačítkem <b>Nakreslit vlastní</b> dostanete kolečka, za která se dá táhnout, a tažením v ploše průběh rovnou nakreslíte.</p><p><b>Přesné otáčení:</b> třecí kolo je jednoduché, ale prokluzuje. Kolíky drží přesný převod, po krocích se figurka vždy kousek pootočí a počká.</p><p><b>Točí se po směru hodin</b> při pohledu od kliky. Šneková vačka jinak nejde.</p><p><b>Kdyby se něco zadrhávalo:</b> tyčky přebruste, potřete svíčkou a zkontrolujte, že vodítka sedí přesně nad sebou. Lehké figurce pomůže matička nalepená zezadu na její spodek.</p><p>Hračka má malé díly a výstupky – není pro děti do 3 let.</p>',
  });
  function G3D_blob(u) { const b = atob(u.split(',')[1]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: 'image/png' }); }
  async function stl() {
    let w; try { w = await S.app.manifold(); } catch (e) { console.error(e); Dialog.chyba('Modul pro 3D síť se nepodařilo načíst. Zkuste to znovu.'); return null; }
    const R = L.stl(S.r, w); R.soubory.forEach(f => S.app.stahni(new Blob([f.data], { type: 'model/stl' }), S.app.jmeno('_' + f.nazev + '.stl'), 'model/stl'));
    if (R.nevejde.length) Dialog.info(`Na podložku 210 × 210 mm se nevejde: ${R.nevejde.join(', ')}. Vyřízněte je z překližky.`); return R;
  }
  Object.assign(S, { stl, film, navod, obkresli, nactiObrazek });
  function tabulky(r, t = x => x) {
    const cisla = Object.fromEntries(L.desky(r).map(q => [q.d.id, q.cislo])), h = (n, S) => `<h3 class="podnadpis2">${t(n)}</h3><div class="tabulka-obal"><table class="tabulka"><thead><tr>${S.map(([x, c]) => `<th${c ? ' class="c"' : ''}>${t(x)}</th>`).join('')}</tr></thead><tbody>`, k = '</tbody></table></div>';
    return h('Díly z desky', [['Číslo', 1], ['Díl'], ['Kusů', 1], ['Rozměr v mm', 1]]) + L.desky(r).map(q => `<tr><td class="c">${q.cislo}</td><td>${esc(t(q.d.nazev))}</td><td class="c">${q.d.kusu}×</td><td class="c">${cz(q.w)} × ${cz(q.h)} × ${cz(q.d.t, 1)}</td></tr>`).join('') + k
      + h('Hranolky a kulatina', [['Díl'], ['Kusů', 1], ['Průřez', 1], ['Délka', 1], ['Poznámka']]) + r.tyce.map(q => `<tr><td>${esc(t(q.nazev))}</td><td class="c">${q.kusu}×</td><td class="c">${q.prurez === 'kruh' ? 'Ø ' + cz(q.d, 1) : cz(q.d, 1) + ' × ' + cz(q.d, 1)}</td><td class="c">${cz(q.L, 1)} mm</td><td>${esc(t(q.pozn || ''))}</td></tr>`).join('') + k
      + h('Díly na hřídeli', [['Číslo', 1], ['Díl'], ['Od levého konce hřídele', 1]]) + r.naHrideli.map(q => `<tr><td class="c">${cisla[q.vzor]}</td><td>${esc(t(q.nazev))}</td><td class="c">${cz(q.od, 1)} mm</td></tr>`).join('') + k;
  }
  const kusovnik = (p, r) => tabulky(r) + `<h3 class="podnadpis2">Postup</h3><ol class="postup-hracky">${L.postup(r).map(k => `<li>${esc(k.text)}</li>`).join('')}</ol>`;
  document.addEventListener('keydown', e => { if (e.key === ' ' && sc && !document.querySelector('dialog[open]') && !($('pohled_chod').hidden && $('pohled_graf').hidden) && !/INPUT|TEXTAREA|SELECT|BUTTON/.test((document.activeElement || {}).tagName || '')) { e.preventDefault(); sc.hraj(); } });
  // svislá čára v grafu jde s klikou
  setInterval(() => { const c = $('grafTed'); if (c && !$('pohled_graf').hidden) c.setAttribute('transform', `translate(${L.grafX(th)} 0)`); }, 60);
  S.start();
})();
