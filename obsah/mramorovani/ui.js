/* ============================================================
   mramorovani/ui.js – plátno, nástroje, barvy, postup, arch
   Plátno je obyčejné 2D (žádné WebGL). Přesný obraz počítají dělníci po stupních od hrubého
   k jemnému; při tažení se jen pokřiví poslední snímek stejným vzorcem, jaký pak spočítá výsledek.
   window.MRAMOR_UI
   ============================================================ */
(function () {
  'use strict';
  const M = window.MRAMOR, R = window.MRAMOR_RECEPTY, K = window.MRAMOR_KRESLENI, S = window.MRAMOR_SUSENI, SKLAD = window.MRAMOR_SKLAD, POK = window.MRAMOR_POKRIV;
  const $ = id => document.getElementById(id), mez = M.mez, KLIC = SKLAD.KLIC;
  const T = (z, o) => (window.I18N ? I18N.t(z, o) : String(z).replace(/\{(\w+)\}/g, (c, k) => (o && o[k] !== undefined ? o[k] : c)));
  const cis = (x, m) => x.toLocaleString(window.I18N ? I18N.locale : 'cs-CZ', { maximumFractionDigits: m === undefined ? 1 : m });
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const zaok = (x, k) => Math.round(x * (k || 10)) / (k || 10), nahodne = () => Math.floor(Math.random() * 1e6);

  /* ---------- stav ---------- */
  let p, kur = null;                             // kur = kolik kroků je vidět (null = všechny)
  const hist = []; let hi = -1;
  const nast = { nastroj: 'kapka', barva: 1, par: {
    kapka: { r: 9 }, hod: { r: 3, oblast: 24, pokryti: 0.6, rozptyl: 0.5 }, linka: { r: 1.5 }, stylus: { r: 3 },
    hreben: { roztec: 10, ostrost: 0.3, ruka: 0.3, profil: 'jazyky', rady: 1, zpet: false, vlnaA: 0, vlnaL: 80, uhel: 0, tah: 30, mezery: null, jednou: false },
    vir: { r: 28, otacky: 1, profil: 'spirala' }, prstence: { r: 4.5, pomer: 1.6, b2: 0 }, vlneni: { sila: 10, velikost: 120, zmeny: 3 } }, hrebeny: [] };

  /* nastavení z úložiště: jen známé klíče se správným druhem hodnoty, čísla a mezery hřebenu v mezích */
  const mezeryZ = g => { const v = (Array.isArray(g) ? g : []).slice(0, M.NEJ_MEZER).map(Number).filter(x => x > 0 && Number.isFinite(x)).map(x => zaok(mez(x, 0.8, 300), 100)); return v.length ? v : null; };
  const hrebenyZ = n => (n && Array.isArray(n.hrebeny) ? n.hrebeny.filter(h => h && mezeryZ(h.mezery)).slice(0, 30).map(h => ({ nazev: String(h.nazev || '?').slice(0, 40), mezery: mezeryZ(h.mezery), jednou: !!h.jednou })) : null);
  function nactiNast(d) {
    if (Object.prototype.hasOwnProperty.call(NASTROJE, d.nastroj)) nast.nastroj = d.nastroj; nast.barva = Math.floor(+d.barva) || 0; nast.hrebeny = hrebenyZ(d) || [];
    for (const n in nast.par) { const z = d.par && d.par[n], c = nast.par[n]; if (!z || typeof z !== 'object') continue; for (const k in c) { const h = z[k], f = (POLE[n] || []).find(q => q[0] === k); if (k === 'mezery') c[k] = mezeryZ(h); else if (k === 'profil') { if (f && f[2].some(q => q[0] === h)) c[k] = h; } else if (typeof h === typeof c[k] && (typeof h !== 'number' || Number.isFinite(h))) c[k] = typeof h !== 'number' ? h : f && typeof f[2] === 'number' ? mez(h, f[2], f[3]) : k === 'b2' ? mez(Math.floor(h), 0, 23) : k === 'rady' ? (h === 2 ? 2 : 1) : mez(h, -1000, 1000); } }
  }

  const pocetKroku = () => (kur === null ? p.kroky.length : Math.min(kur, p.kroky.length));
  function osad(q) { q = M.oprav(q); q.kroky.forEach((k, i) => { if (k.seed === undefined) k.seed = 1000 + i * 7; }); return M.oprav(q); }   // seed kroku natrvalo: smazání jiného kroku ho nezmění; podruhé kvůli stejnému pořadí polí, záznamy se porovnávají jako text
  const podpis = q => { const o = osad(q); o.nazev = ''; return JSON.stringify(o); };      // co papír opravdu určuje: kroky, barvy, papír, maska i rozměr
  const cisty = q => R.seznam.some(z => z.id === q.recept) && podpis(R.projekt(q.recept, { sirka: q.sirka, vyska: q.vyska, seed: q.seed, dlazdice: q.dlazdice })) === podpis(q), cistyRecept = () => cisty(p);
  let casUloz = 0, nevejde = 0;
  /* druhé okno mezitím uložilo jiný papír: jeho verze se odloží do Mých papírů, ať ji zápis odsud nesmaže */
  let hlasenoOkno = false;
  async function odlozCizi(c) {
    const q = M.oprav(c.p); if (!q.kroky.length || podpis(q) === podpis(p) || cisty(q)) return;
    q.nazev = `${T(q.nazev || 'Můj papír')} (${T('druhé okno')})`.slice(0, 80); await SKLAD.zapis(Object.assign(await U.zaznam(q), { id: 'okno_' + c.okno }));
    if (!hlasenoOkno) { hlasenoOkno = true; Dialog.info(T('Mramorování máte otevřené ve dvou oknech. Papír z druhého okna je odložený v Mých papírech.')); }
  }
  const ulozHned = () => SKLAD.ulozRoz({ p, nast }, c => { if (c && c.p) odlozCizi(c).catch(e => console.warn(e)); });
  addEventListener('storage', e => { if (e.key !== KLIC || !e.newValue) return; try { const h = hrebenyZ(JSON.parse(e.newValue).nast); if (h) nast.hrebeny = h; } catch (x) { /* vadný zápis */ } });      // uložené hřebeny jsou společné všem oknům
  const dopis = () => { if (casUloz && p) { clearTimeout(casUloz); casUloz = 0; ulozHned(); } }; addEventListener('pagehide', dopis); document.addEventListener('visibilitychange', () => { if (document.hidden) dopis(); });      // poslední změna se neztratí ani při zavření hned po tahu
  function uloz() { clearTimeout(casUloz); casUloz = setTimeout(async () => { casUloz = 0; if (await ulozHned() || Date.now() - nevejde < 120000) return; nevejde = Date.now();
    const ohlas = () => { if (document.querySelector('dialog[open]')) setTimeout(ohlas, 400); /* oznámení v okně by zmizelo s ním */ else Dialog.chyba(T('Úložiště prohlížeče je plné nebo zakázané. Rozdělaný papír se po zavření stránky ztratí, uložte ho do souboru.')); }; ohlas(); }, 400); }
  function zapis(neuklada) { hist.splice(hi + 1); hist.push(JSON.stringify(p)); let b = 0, k = hist.length; while (k > 0 && hist.length - k < 100 && (b += hist[k - 1].length) < 6e7) k--; hist.splice(0, Math.min(k, Math.max(0, hist.length - 2))); hi = hist.length - 1; if (!neuklada) uloz(); }     // nejvýš 100 kroků a 60 MB, u papíru se stovkami tahů by jinak došla paměť
  function historie(d) { if (hi + d < 0 || hi + d >= hist.length) return; if (tah) zrusTah(); U.stop(); const w = p.sirka, h = p.vyska; hi += d; p = JSON.parse(hist[hi]); if (kur !== null && kur >= p.kroky.length) kur = null; if (p.sirka !== w || p.vyska !== h) celyArch(); uloz(); obnov(); prekresli(); }
  function nacti(q, bezZapisu, neuklada) { if (tah) zrusTah(); U.stop(); const rozmer = !p || p.sirka !== q.sirka || p.vyska !== q.vyska; p = osad(q); kur = null; if (!bezZapisu) zapis(neuklada); if (rozmer) celyArch(); obnov(); prekresli(); }
  function zmena(o) { zapis(); obnov(o); prekresli(); }
  /* nový krok na místo posuvníku */
  function pridej(kroky, zivy) { const i = pocetKroku(); p.kroky.splice(i, 0, ...kroky); if (p.kroky.length > 1500) { p.kroky.splice(i, kroky.length); Dialog.chyba(T('Papír má nejvýš 1 500 kroků.')); ziva = null; prekresli(); return; } if (kur !== null) kur = i + kroky.length; if (kur !== null && kur >= p.kroky.length) kur = null; zapis(); obnov(); prekresli(zivy); }
  const jeRecept = () => { if (!R.seznam.some(r => r.id === p.recept)) return false; const a = osad(R.projekt(p.recept, { sirka: p.sirka, vyska: p.vyska, seed: p.seed, dlazdice: p.dlazdice })); return JSON.stringify(a.kroky) === JSON.stringify(p.kroky); };
  /* jiný rozměr: nedotčený recept se připraví znovu, vlastní papír se přeškáluje */
  function rozmer(w, h) {
    w = mez(+w || 210, 20, 1000); h = mez(+h || 297, 20, 1000); if (w === p.sirka && h === p.vyska) return;
    if (jeRecept()) p.kroky = osad(R.projekt(p.recept, { sirka: w, vyska: h, seed: p.seed })).kroky;
    else { const a = w / p.sirka, b = h / p.vyska, u = o => { o.x = zaok(o.x * a); o.y = zaok(o.y * b); }; for (const k of p.kroky) { if (k.x !== undefined) u(k); if (k.oblast) u(k.oblast); if (k.body) k.body = k.body.map(q => [zaok(q[0] * a), zaok(q[1] * b)]); } }
    for (const m of window.MRAMOR_MASKA.masky(p)) { const a = w / p.sirka, b = h / p.vyska, c = Math.min(a, b); m.x = zaok(m.x * a); m.y = zaok(m.y * b); m.sirka = zaok(m.sirka * c); m.vyska = zaok(m.vyska * c); m.velikost = zaok(m.velikost * c); }
    p.sirka = w; p.vyska = h; if (kur !== null && kur > p.kroky.length) kur = null; celyArch(); zmena();
  }
  function seed(s) { const cist = jeRecept(); p.seed = (+s || 0) >>> 0; if (cist) p.kroky = osad(R.projekt(p.recept, { sirka: p.sirka, vyska: p.vyska, seed: p.seed })).kroky; zmena(); }

  /* ============================================================  pohled a skládání obrazu  ============================================================ */
  const vana = $('vana'), nad = $('nad'), cv = vana.getContext('2d'), cn = nad.getContext('2d'), plocha = $('platno');
  let dpr = 1, PW = 0, PH = 0, mmd = 0.3, vx = 0, vy = 0;       // mmd = mm na bod displeje; vx, vy = mm v levém horním rohu
  let nahled = null, ostre = null, ziva = null, prehrava = null, opakovat = false, celyPohled = true;
  const platno = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
  function velikost() {
    const r = plocha.getBoundingClientRect(); dpr = window.devicePixelRatio || 1; const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr); if (!w || !h || (w === PW && h === PH)) return;
    const sx = vx + PW * mmd / 2, sy = vy + PH * mmd / 2; PW = w; PH = h; vana.width = w; vana.height = h; nad.width = Math.round(w / dpr); nad.height = Math.round(h / dpr);
    if (celyPohled) celyArch(); else { vx = sx - PW * mmd / 2; vy = sy - PH * mmd / 2; } sloz(); jemne();
  }
  function celyArch() { celyPohled = true; if (!PW) return; const n = opakovat && p.dlazdice ? 3 : 1, o = Math.min(22 * dpr, PW * 0.04); mmd = Math.max(p.sirka * n / (PW - 2 * o), p.vyska * n / (PH - 2 * o)); vx = p.sirka / 2 - PW * mmd / 2; vy = p.vyska / 2 - PH * mmd / 2; }
  function priblizit(k, x, y) { celyPohled = false; x = x === undefined ? PW / 2 : x; y = y === undefined ? PH / 2 : y; const nm = mez(mmd / k, 0.012, Math.max(p.sirka, p.vyska) / 60), mx = vx + x * mmd, my = vy + y * mmd; mmd = nm; vx = mx - x * mmd; vy = my - y * mmd; sloz(); jemne(); }
  function posun(dx, dy) { celyPohled = false; vx -= dx * mmd; vy -= dy * mmd; const o = 0.9; vx = mez(vx, -PW * mmd * o, p.sirka - PW * mmd * (1 - o)); vy = mez(vy, -PH * mmd * o, p.vyska - PH * mmd * (1 - o)); sloz(); jemne(); }

  let rafS = 0; const sloz = () => { if (!rafS) rafS = requestAnimationFrame(() => { rafS = 0; slozHned(); }); };
  let barvyStolu = null;
  function slozHned() {
    if (!PW || !p) return;
    if (!barvyStolu) { const s = getComputedStyle(document.documentElement); barvyStolu = { okraj: s.getPropertyValue('--border-strong').trim() || '#888' }; }
    ziveDom(); cv.setTransform(1, 0, 0, 1, 0, 0); cv.clearRect(0, 0, PW, PH); kresliObraz(cv, vx, vy, mmd, true);
  }
  /* živý snímek leží nad vanou jako vlastní malé plátno a zvětšuje ho až skládání stránky:
     při tažení se velké plátno (4K) vůbec nepřekresluje */
  const zive = $('zive');
  function ziveDom() {
    const z = ziva && !(opakovat && p.dlazdice) && !prehrava ? ziva : null; zive.hidden = !z; if (!z) return; if (zive.firstChild !== z.c) zive.replaceChildren(z.c);
    const k = 1 / (mmd * dpr), x0 = Math.max(z.x0, 0), y0 = Math.max(z.y0, 0), x1 = Math.min(p.sirka, z.x0 + z.w * z.mm), y1 = Math.min(p.vyska, z.y0 + z.h * z.mm), s = zive.style, c = z.c.style;
    s.left = (x0 - vx) * k + 'px'; s.top = (y0 - vy) * k + 'px'; s.width = (x1 - x0) * k + 'px'; s.height = (y1 - y0) * k + 'px'; c.left = (z.x0 - x0) * k + 'px'; c.top = (z.y0 - y0) * k + 'px'; c.width = z.w * z.mm * k + 'px'; c.height = z.h * z.mm * k + 'px';
  }
  const kryje = (ox, oy, m, c) => { const o = ostre; return !!o && o.x0 <= Math.max(0, ox) + m && o.y0 <= Math.max(0, oy) + m && o.x0 + o.w * o.mm >= Math.min(p.sirka, ox + c.width * m) - m && o.y0 + o.h * o.mm >= Math.min(p.vyska, oy + c.height * m) - m; };     // ostrý výřez zakrývá celou viditelnou část
  function kresliObraz(c, ox, oy, m, stul) {     // vrstvy: hrubý náhled, ostrý výřez, živé tažení
    const px = x => (x - ox) / m, py = y => (y - oy) / m, W = p.sirka / m, H = p.vyska / m;
    const vrstva = (v, dx, dy) => { if (!v) return; const w = v.w * v.mm / m, h = v.h * v.mm / m; c.imageSmoothingEnabled = Math.abs(v.mm / m - 1) > 1e-6; c.imageSmoothingQuality = v.mm / m < 0.7 ? 'high' : 'low'; let X = px(v.x0) + dx, Y = py(v.y0) + dy; if (!c.imageSmoothingEnabled) { X = Math.round(X); Y = Math.round(Y); } c.drawImage(v.c, X, Y, w, h); };
    const n = stul && opakovat && p.dlazdice ? 1 : 0;
    if (stul && !n) { c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(px(0) + 3 * dpr, py(0) + 4 * dpr, W, H); }
    c.save(); c.beginPath(); c.rect(px(0) - n * W, py(0) - n * H, W * (2 * n + 1), H * (2 * n + 1)); c.clip(); c.fillStyle = p.papir.barva; c.fillRect(px(0) - n * W, py(0) - n * H, W * (2 * n + 1), H * (2 * n + 1));
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const dx = i * W, dy = j * H; if (prehrava && prehrava.vrstva) { vrstva(prehrava.vrstva, dx, dy); continue; } if (n || !kryje(ox, oy, m, c.canvas)) vrstva(nahled, dx, dy); if (!n) vrstva(ostre, dx, dy); if (ziva && (n || !stul)) vrstva(ziva, dx, dy); }
    c.restore();
    if (stul && n) { c.strokeStyle = barvyStolu.okraj; c.setLineDash([5 * dpr, 5 * dpr]); c.strokeRect(px(0), py(0), W, H); c.setLineDash([]); }
  }

  /* ---------- přesný výpočet po stupních ---------- */
  /* vrstvy nebo maska: při tažení se smí hýbat jen horní hladina, papír pod ní a maska stojí → tři obrazy zvlášť */
  const slozity = () => { const n = pocetKroku(), o = p.kroky.findIndex((k, i) => i >= n && k.t === 'otisk' && !k.skryty); return p.kroky.slice(0, n).some(k => k.t === 'otisk' && !k.skryty) || !!(o < 0 ? p.maska : p.kroky[o].maska); };
  let dily = null;
  async function udelejDily(v) {
    const mm = nahled.mm, w = nahled.w, h = nahled.h, D = {}, mme = p.dlazdice ? p.sirka / w : mm;
    await Promise.all(['hladina', 'pod', 'maska', 'pero'].map(r => { const c = platno(w, h), x = c.getContext('2d'); D[r] = c; return K.vykresli(sc, { x0: 0, y0: 0, mm: mme, w, h, ss: 1, rezim: r }, (d, y, hh) => x.putImageData(new ImageData(d, w, hh), 0, y), { bezPisma }).slib; }));
    if (v !== verze) return; const x = D.maska.getContext('2d'); x.globalCompositeOperation = 'source-in'; x.drawImage(D.pod, 0, 0); x.globalCompositeOperation = 'source-over'; x.drawImage(D.pero, 0, 0);
    const a = D.hladina.getContext('2d').getImageData(0, 0, w, h).data; let s = 0; for (let i = 3; i < a.length; i += 4) s += a[i] ? 1 : 0;
    dily = Object.assign(D, { v, mm: mme, w, h, kryto: s / (w * h) }); if (U.poDilech) U.poDilech(); if (U.poMasce) U.poMasce();
  }
  let sc = null, verze = 0, presne = -1, bezi = null, znovu = false, casJemne = 0, praceJ = null; const mereni = { hruby: 0, jemny: 0 };
  function prekresli(ziveNech) {
    verze++; if (!ziveNech) ziva = null; else ziva = Object.assign({}, ziveNech, { trvale: true });
    zrusJemne(); sc = K.scena(p, pocetKroku()); if (bezi) { znovu = true; return; } hruby();
  }
  function zrusJemne() { clearTimeout(casJemne); if (praceJ) { praceJ.zrus(); praceJ = null; } }
  let pismoCas = -1e9; const bezPisma = e => { console.warn(e); if (performance.now() - pismoCas > 60000) { pismoCas = performance.now(); Dialog.chyba(T('Písmo nápisu se nenačetlo. Zkontrolujte připojení a zkuste to znovu.')); } };
  function hruby() {                              // celý arch hrubě – hned něco vidět
    znovu = false; const v = verze, mm = Math.sqrt(p.sirka * p.vyska / (opakovat && p.dlazdice ? 6e5 : 2.4e5)), w = Math.ceil(p.sirka / mm), h = Math.ceil(p.vyska / mm), c = platno(w, h), x = c.getContext('2d'), t = performance.now();
    const mmx = p.dlazdice ? p.sirka / w : mm; bezi = K.vykresli(sc, { x0: 0, y0: 0, mm: mmx, w, h, ss: opakovat && p.dlazdice ? 2 : 1 }, (d, y, hh) => x.putImageData(new ImageData(d, w, hh), 0, y), { bezPisma });
    $('uStav').hidden = false;
    bezi.slib.catch(e => { console.error(e); return false; }).then(() => {
      bezi = null; mereni.hruby = performance.now() - t;
      if (v === verze || znovu) { nahled = { c, mm: mmx, x0: 0, y0: 0, w, h }; if (!ziva || !ziva.trvale) ostre = null; sloz(); }
      if (znovu) return hruby(); if (slozity() && v === verze) udelejDily(v).catch(e => console.error(e)); jemne(30);
    });
  }
  function jemne(za) {                            // viditelný výřez v bodech displeje, nejdřív polovičně, pak naplno
    zrusJemne(); if (!sc || !PW || prehrava) return; if (opakovat && p.dlazdice) { $('uStav').hidden = true; ziva = null; return; } $('uStav').hidden = false;
    casJemne = setTimeout(() => {
      if (bezi) return; const v = verze, ix = Math.max(0, Math.floor(-vx / mmd)), iy = Math.max(0, Math.floor(-vy / mmd)), jx = Math.min(PW, Math.ceil((p.sirka - vx) / mmd)), jy = Math.min(PH, Math.ceil((p.vyska - vy) / mmd)); if (jx <= ix || jy <= iy) { $('uStav').hidden = true; return; }
      const w = jx - ix, h = jy - iy, x0 = vx + ix * mmd, y0 = vy + iy * mmd, t = performance.now();
      const stupen = (d, ss, dal) => {
        const W = Math.ceil(w / d), H = Math.ceil(h / d), c = platno(W, H), x = c.getContext('2d');
        const cil = { c, mm: mmd * d, x0, y0, w: W, h: H };
        kresliObraz(x, x0, y0, mmd * d, false);   // podklad z předchozího stupně, pásy ho postupně ostří
        const pr = praceJ = K.vykresli(sc, { x0, y0, mm: mmd * d, w: W, h: H, ss }, (dd, y, hh) => { if (praceJ !== pr) return; x.putImageData(new ImageData(dd, W, hh), 0, y); if (d === 1) { ostre = cil; sloz(); } }, { bezPisma });
        pr.slib.catch(e => { console.error(e); return false; }).then(ok => { if (ok === false || praceJ !== pr || v !== verze) return; ostre = cil; ziva = null; presne = v; sloz(); dal(); });
      };
      const konec = () => { praceJ = null; mereni.jemny = performance.now() - t; mereni.vzorek = mereni.jemny / (w * h * ssPlne * ssPlne); $('uStav').hidden = true; };
      const mpx = w * h / 1e6, ssPlne = mpx > 9 ? 1 : mmd > 0.2 && mpx < 1.4 ? 3 : 2, plny = () => stupen(1, ssPlne, konec);
      if (mpx > 0.25) stupen(mpx > 3 ? 3 : 2, 1, plny); else plny();
    }, za === undefined ? 140 : za);
  }

  /* ============================================================  živé tažení na snímku  ============================================================ */
  /* Stálé nástroje (hřeben, vír, kapka…) počítají dělníci: hlavní vlákno jen vloží hotový snímek, a když nestíhají,
     snímky se vynechají a rozlišení klesne. Jehla běží tady, protože mění jen malé okolí hrotu. */
  const NEJ = 9e5, kval = { stylus: NEJ }, kvalita = () => kval[nast.nastroj] || (kval[nast.nastroj] = 3e5), casy = [], casyH = [];
  let ceka = 0;
  const lehky = kroky => ({ sirka: p.sirka, vyska: p.vyska, dlazdice: p.dlazdice, seed: p.seed, paleta: [], papir: {}, kroky });
  const srovnej = kroky => M.oprav(Object.assign({}, p, { maska: null, kroky })).kroky;
  const opsKroku = kroky => M.sestav(lehky(srovnej(kroky))).ops;
  /* podklad = {pod, maska} plátna, na kterých se nic nehýbe; pruhledne = kde se nic nehnulo, zůstane vidět ostrý obraz pod snímkem */
  function Snimek(w, h, x0, y0, mm, data, pruhledne, podklad) {
    const c = platno(w, h), x = c.getContext('2d'), mezi = podklad ? platno(w, h) : c, xm = podklad ? mezi.getContext('2d') : x, W = p.sirka, H = p.vyska, vrch = podklad ? 255 * (podklad.kryti === undefined ? 1 : podklad.kryti) : 255;
    const z = { Z: data, w, h, x0, y0, mm, W, H, cele: p.dlazdice && Math.abs(w * mm - W) < mm && Math.abs(h * mm - H) < mm, pal: p.paleta.map(b => (b.prisada === 'cira' ? S.rgb(p.papir.barva).concat(podklad ? 0 : 255) : S.rgb(b.barva).concat(vrch))), pruhledne: !!pruhledne && !podklad }, zdroj = K.snimek(z), vrstva = { c, mm, x0, y0, w, h };
    const slozit = () => { if (podklad) { x.globalAlpha = 1; x.drawImage(podklad.pod, 0, 0); x.drawImage(mezi, 0, 0); if (podklad.maska) x.drawImage(podklad.maska, 0, 0); } return vrstva; };
    let jehla = null, venJ = null;
    return {
      vrstva, konec: zdroj.konec,
      async pouzij(kroky) { const v = await zdroj.pozaduj(lehky(kroky)); if (!v) return null; const t = performance.now(); xm.putImageData(new ImageData(v, w, h), 0, 0); slozit(); casyH.push(performance.now() - t); if (casyH.length > 200) casyH.shift(); return vrstva; },     // celé kroky na výchozí snímek
      jehla(ops, okraj) {                         // navázat další kousek tahu
        if (!jehla) { venJ = new ImageData(w, h); for (let i = 0, d = venJ.data, n = w * h * 4; i < n; i++) d[i] = data[i]; if (z.pruhledne) for (let i = 3; i < venJ.data.length; i += 4) venJ.data[i] = 0; jehla = POK.Jehla(z, venJ.data); if (!z.pruhledne) xm.putImageData(venJ, 0, 0); }
        const r = jehla.pridej(ops, okraj); if (r) xm.putImageData(venJ, 0, 0, ...r); return slozit();
      },
    };
  }
  function vyfot(puvodni) {                       // snímek toho, co je právě vidět (jen část archu na obrazovce)
    const x0 = Math.max(0, vx), y0 = Math.max(0, vy), x1 = Math.min(p.sirka, vx + PW * mmd), y1 = Math.min(p.vyska, vy + PH * mmd), sl = slozity(); if (x1 <= x0 || y1 <= y0 || (sl && (!dily || dily.v !== verze))) return null;
    const mm = Math.max(mmd, Math.sqrt((x1 - x0) * (y1 - y0) / kvalita())), w = Math.max(2, Math.ceil((x1 - x0) / mm)), h = Math.max(2, Math.ceil((y1 - y0) / mm)), c = platno(w, h), x = c.getContext('2d', { willReadFrequently: true });
    if (sl) { const dej = (q, cil) => { const y = cil.getContext('2d'), k = dily.mm / mm; y.imageSmoothingQuality = 'high'; y.drawImage(q, -x0 / mm, -y0 / mm, dily.w * k, dily.h * k); return cil; }; dej(dily.hladina, c); const o = p.kroky.slice(0, pocetKroku()).filter(k => k.t === 'otisk' && !k.skryty).pop(); return Snimek(w, h, x0, y0, mm, x.getImageData(0, 0, w, h).data, false, { pod: dej(dily.pod, platno(w, h)), maska: dej(dily.maska, platno(w, h)), kryti: o ? o.kryti : 1 }); }
    const z = ziva; if (puvodni !== undefined) ziva = puvodni; kresliObraz(x, x0, y0, mm, false); ziva = z;
    return Snimek(w, h, x0, y0, mm, x.getImageData(0, 0, w, h).data, !(puvodni === undefined ? ziva : puvodni) && !!ostre);
  }
  function meritZive(ms) { casy.push(ms); if (casy.length > 200) casy.shift(); const n = nast.nastroj; kvalita(); if (ms > 45) kval[n] = Math.max(6e4, kval[n] * 0.7); else if (ms < 18) kval[n] = Math.min(NEJ, kval[n] * 1.08); }

  /* ============================================================  nástroje  ============================================================ */
  const NASTROJE = {
    kapka: { n: 'Kapka', i: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>', pozn: 'Klepnutí ukápne, podržení kapku zvětšuje, tažení klade kapky za sebou.', stred: 'Kápnout doprostřed' },
    hod: { n: 'Cákání', i: '<circle cx="7" cy="8" r="3"/><circle cx="16" cy="6" r="2"/><circle cx="17" cy="15" r="3.5"/><circle cx="8" cy="17" r="2"/><circle cx="12" cy="11.5" r="1"/>', pozn: 'Štětec stříkne spršku kapek do okolí.', stred: 'Nastříkat po celé vaně' },
    linka: { n: 'Pramínek', i: '<path d="M4 18c3-9 6 3 9-5s4-8 7-8"/><circle cx="20" cy="5" r="1.6"/>', pozn: 'Tenký proužek barvy podél tahu.' },
    stylus: { n: 'Jehla', i: '<path d="M20 4 9 15M9 15l-3 4 4-3"/><path d="M3 9c4 0 5 3 5 6"/>', pozn: 'Hrot táhne barvy za sebou. Čím širší, tím větší oblast strhne.' },
    hreben: { n: 'Hřeben', i: '<path d="M3 6h18M5 6v11M9 6v11M13 6v11M17 6v11M20.5 6v11"/>', pozn: 'Táhněte po archu: směr a délka tahu platí pro všechny hroty.', stred: 'Učesat celý arch' },
    vir: { n: 'Vír', i: '<path d="M12 12c0-2 3-2 3 0 0 3-6 3-6-1 0-5 9-5 9 1 0 7-12 7-12-1 0-6 6-8 10-6"/>', pozn: 'Podržte střed a kružte kolem něj. Krátké klepnutí otočí o nastavený počet otáček.', stred: 'Zatočit uprostřed' },
    prstence: { n: 'Prstence', i: '<circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="9.3"/>', pozn: 'Držte: střídavě kápne barva a čirá voda a kruhy přibývají.', stred: 'Prstence uprostřed' },
    vlneni: { n: 'Dech', i: '<path d="M3 8c3-3 6 3 9 0s6 3 9 0M3 13c3-3 6 3 9 0s6 3 9 0M3 18c3-3 6 3 9 0s6 3 9 0"/>', pozn: 'Hladinu rozvlní dech nebo proud. Delší tah vlní víc.', stred: 'Rozvlnit hladinu' },
    ruka: { n: 'Posun', i: '<path d="M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/>', pozn: 'Posouvá arch. Totéž umí dva prsty nebo prostřední tlačítko myši.' },
  };
  const PROFILY = [['jazyky', 'oblé jazýčky'], ['brazda', 'úzké brázdy'], ['jaffer', 'měkký přechod']], VIRY = [['spirala', 'spirála'], ['kotouc', 'kotouč']];
  /* pole: klíč, popisek, od, do, krok, jednotka | výběr | zaškrtnutí */
  const POLE = {
    kapka: [['r', 'Poloměr (mm)', 0.5, 40, 0.5]],
    hod: [['r', 'Velikost kapek (mm)', 0.3, 18, 0.1], ['oblast', 'Dosah spršky (mm)', 4, 120, 1], ['pokryti', 'Množství barvy', 0.05, 2, 0.05], ['rozptyl', 'Různost velikostí', 0, 1.2, 0.05]],
    linka: [['r', 'Šířka proužku (mm)', 0.3, 8, 0.1]], stylus: [['r', 'Šířka hrotu (mm)', 0.5, 20, 0.1]],
    hreben: [['roztec', 'Rozteč hrotů (mm)', 1.5, 100, 0.1, q => !q.mezery], ['ostrost', 'Ostrost', 0, 1, 0.05], ['ruka', 'Nepravidelnost ruky', 0, 1, 0.05], ['vlnaA', 'Vlnění tahu (mm)', 0, 60, 1], ['vlnaL', 'Délka vlny (mm)', 10, 300, 5], ['profil', 'Stopa hrotů', PROFILY], ['zpet', 'Tam a zpět, druhý tah mezi hroty', 'ano'], ['rady2', 'Dvě řady hrotů proti sobě (paví)', 'ano']],
    vir: [['r', 'Poloměr (mm)', 4, 150, 1], ['otacky', 'Otáčky', -4, 4, 0.1], ['profil', 'Druh', VIRY]],
    prstence: [['r', 'Přírůstek (mm)', 0.5, 15, 0.1], ['pomer', 'Podíl druhé barvy', 0.1, 5, 0.1], ['b2', 'Druhá barva', 'barva']],
    vlneni: [['sila', 'Síla (mm)', 0, 60, 1], ['velikost', 'Velikost vln (mm)', 10, 400, 5], ['zmeny', 'Drobné zvlnění', 1, 6, 1]], ruka: [],
  };
  const POLE_KROKU = {
    podklad: [['b', 'Barva', 'barva']], kapka: [['b', 'Barva', 'barva'], ['r', 'Poloměr (mm)', 0.2, 60, 0.1]],
    hod: [['b', 'Barva', 'barva'], ['r', 'Velikost kapek (mm)', 0.15, 20, 0.1], ['pokryti', 'Množství barvy', 0, 3, 0.05], ['rozptyl', 'Různost velikostí', 0, 1.2, 0.05], ['rovnomernost', 'Rovnoměrnost', 0, 1, 0.05], ['protazeni', 'Protažení kapek', 0, 1.5, 0.05]],
    prstence: [['b', 'Barva', 'barva'], ['b2', 'Druhá barva', 'barva'], ['r', 'Přírůstek (mm)', 0.3, 20, 0.1], ['pocet', 'Počet kruhů', 1, 80, 1], ['pomer', 'Podíl druhé barvy', 0.05, 8, 0.05]],
    linka: [['b', 'Barva', 'barva'], ['r', 'Šířka proužku (mm)', 0.2, 10, 0.1]], stylus: [['r', 'Šířka hrotu (mm)', 0.5, 20, 0.1]],
    hreben: [['uhel', 'Směr (°)', -180, 180, 1], ['tah', 'Délka tahu (mm)', -300, 300, 0.5], ['roztec', 'Rozteč hrotů (mm)', 0.8, 120, 0.1, q => !q.mezery], ['faze', 'Posun hrotů', -1, 1, 0.05, q => !q.mezery], ['kde', 'Poloha prvního hrotu (mm)', -700, 700, 0.5, q => !!q.mezery], ['ostrost', 'Ostrost', 0, 1, 0.05], ['ruka', 'Nepravidelnost ruky', 0, 1, 0.05], ['vlnaA', 'Vlnění tahu (mm)', 0, 80, 1], ['vlnaL', 'Délka vlny (mm)', 10, 400, 5], ['profil', 'Stopa hrotů', PROFILY], ['zpet', 'Tam a zpět, druhý tah mezi hroty', 'ano'], ['rady2', 'Dvě řady hrotů proti sobě (paví)', 'ano']],
    vir: [['r', 'Poloměr (mm)', 2, 200, 1], ['otacky', 'Otáčky', -6, 6, 0.05], ['profil', 'Druh', VIRY]],
    vlneni: [['sila', 'Síla (mm)', 0, 80, 1], ['velikost', 'Velikost vln (mm)', 6, 500, 2], ['zmeny', 'Drobné zvlnění', 1, 6, 1]],
    otisk: [['kryti', 'Krycí síla nových barev', 0.2, 1, 0.02]],
  };
  const cti = (k, kl) => (kl === 'vlnaA' ? (k.vlna ? k.vlna.a : k.vlnaA || 0) : kl === 'vlnaL' ? (k.vlna ? k.vlna.l : k.vlnaL || 80) : kl === 'rady2' ? k.rady === 2 : k[kl]);
  function dej(k, kl, h) { if (kl === 'rady2') k.rady = h ? 2 : 1; else if ((kl === 'vlnaA' || kl === 'vlnaL') && k.t) { const v = k.vlna || { a: 0, l: 80, f: 0 }; v[kl === 'vlnaA' ? 'a' : 'l'] = h; if (v.a) k.vlna = v; else delete k.vlna; if (!v.a && kl === 'vlnaL') k.vlnaL = h; } else k[kl] = h; }
  const nazevBarvy = i => (i === 0 ? 'čirá voda se žlučí' : (p.paleta[i] || {}).nazev || '');

  /* sestaví pole podle popisu; zmena(klíč, hodnota, hotovo) */
  let cisloPole = 0;
  function pole(kam, def, zdroj, zmen) {
    for (const d of def) {
      if (d[5] && !d[5](zdroj)) continue; const [kl, popis, a, b, kr] = d, id = 'f' + ++cisloPole, h = cti(zdroj, kl);
      if (a === 'ano') { const l = document.createElement('label'); l.className = 'chk'; l.innerHTML = `<input type="checkbox" id="${id}"${h ? ' checked' : ''}> <span></span>`; l.lastChild.textContent = popis; l.firstChild.onchange = e => zmen(kl, e.target.checked, true); kam.append(l); continue; }
      if (a === 'barva' || Array.isArray(a)) {
        const l = document.createElement('label'), s = document.createElement('select'); l.htmlFor = s.id = id; l.textContent = popis;
        (Array.isArray(a) ? a : p.paleta.map((q, i) => [i, nazevBarvy(i)])).forEach(([v, n]) => { const o = document.createElement('option'); o.value = v; o.textContent = n; s.append(o); });
        s.value = h; s.onchange = () => zmen(kl, a === 'barva' ? +s.value : s.value, true); kam.append(l, s); continue;
      }
      const w = document.createElement('div'); w.className = 'posuv'; w.innerHTML = `<label for="${id}"></label><input type="range" min="${a}" max="${b}" step="${kr}"><input type="number" id="${id}" min="${a}" max="${b}" step="${kr}">`;
      const [l, r, n] = w.children; l.textContent = popis; r.setAttribute('aria-label', popis); r.value = n.value = zaok(h, 100);
      r.oninput = () => { n.value = r.value; zmen(kl, +r.value, false); }; r.onchange = () => zmen(kl, +r.value, true); n.oninput = () => { if (n.value === '') return; r.value = n.value; zmen(kl, +n.value, false); }; n.onchange = () => { if (n.value !== '') zmen(kl, +n.value, true); };
      kam.append(w);
    }
  }

  const popisMezer = g => (g.length > 12 ? g.slice(0, 12).map(x => cis(x)).join(' · ') + ' …' : g.map(x => cis(x)).join(' · '));
  const tl = (text, fn, tr) => { const b = document.createElement('button'); b.className = 'tl ' + (tr || ''); b.textContent = text; b.onclick = fn; return b; };
  function kresliNastroje() {
    $('nastroje').innerHTML = Object.entries(NASTROJE).map(([k, n], i) => `<button class="nastroj" data-n="${k}" aria-pressed="${k === nast.nastroj}" title="${n.n} (${i + 1})"><svg viewBox="0 0 24 24" aria-hidden="true">${n.i}</svg><span>${n.n}</span></button>`).join('');
    const kam = $('parametry'), n = NASTROJE[nast.nastroj], q = nast.par[nast.nastroj]; kam.textContent = '';
    const po = document.createElement('p'); po.className = 'pozn'; po.textContent = n.pozn; kam.append(po);
    if (nast.nastroj === 'hreben') { const d = document.createElement('div'); d.className = 'tlacitka'; for (const [t, o] of [['Řídký', { roztec: 24, ostrost: 0.55, profil: 'brazda' }], ['Střední', { roztec: 10, ostrost: 0.3, profil: 'jazyky' }], ['Jemný', { roztec: 3.4, ostrost: 0.35, profil: 'jazyky' }]]) d.append(tl(t, () => { Object.assign(q, o, { mezery: null }); kresliNastroje(); uloz(); })); const vl = tl('Vlastní…', () => U.hreben()); vl.id = 'tlHreben'; vl.setAttribute('aria-pressed', !!q.mezery); d.append(vl); kam.append(d); if (q.mezery) { const l = document.createElement('p'); l.className = 'pozn'; l.id = 'mujHreben'; l.textContent = T('Vlastní hřeben: {mezery} mm', { mezery: popisMezer(q.mezery) }); kam.append(l); } }
    pole(kam, POLE[nast.nastroj], q || {}, (kl, h) => { dej(q, kl, h); uloz(); kresliNad(); });
    if (n.stred) { const d = document.createElement('div'); d.className = 'tlacitka'; if (nast.nastroj === 'hreben') for (const [z, u, t] of [['→', 0, 'Doprava'], ['←', 180, 'Doleva'], ['↓', 90, 'Dolů'], ['↑', -90, 'Nahoru']]) { const b = tl(z, () => { q.uhel = u; q.tah = q.tah || 30; ztredu(); }); b.title = b.ariaLabel = t; d.append(b); } else d.append(tl(n.stred, ztredu)); if (nast.nastroj === 'hreben') { const m = document.createElement('div'); pole(m, [['tah', 'Délka tahu (mm)', 1, 250, 1]], q, (kl, h) => { q.tah = h; uloz(); }); const l = document.createElement('p'); l.className = 'pozn'; l.textContent = 'Učesat celý arch bez kreslení:'; kam.append(l, m); } kam.append(d); }
    nad.classList.toggle('ruka', nast.nastroj === 'ruka');
  }
  function vyberNastroj(k) { nast.nastroj = k; kresliNastroje(); kresliNad(); uloz(); }
  $('nastroje').onclick = e => { const b = e.target.closest('[data-n]'); if (b) { vyberNastroj(b.dataset.n); $('nastroje').querySelector(`[data-n="${b.dataset.n}"]`).focus({ preventScroll: true }); } };
  function ztredu(m) {                            // totéž bez myši: doprostřed, nebo na místo m = [x, y]
    U.stop(); const naMiste = Array.isArray(m); m = naMiste ? m : [p.sirka / 2, p.vyska / 2]; const n = nast.nastroj, q = nast.par[n], x = zaok(m[0]), y = zaok(m[1]), s = nahodne(), b = nast.barva; let k;
    if (n === 'kapka') k = { t: n, x, y, r: q.r, b }; else if (n === 'hod') k = { t: n, b, r: q.r, pokryti: q.pokryti, rozptyl: q.rozptyl, rovnomernost: 0.6, protazeni: 0.3, smer: 25, ...(naMiste ? { oblast: { x, y, r: q.oblast } } : {}) }; else if (n === 'hreben') k = krokHreben(x, y, q.uhel, q.tah); else if (n === 'vir') k = { t: n, x, y, r: q.r, otacky: q.otacky, profil: q.profil }; else if (n === 'prstence') k = { t: n, x, y, r: q.r, pocet: 12, b, b2: q.b2, pomer: q.pomer }; else if (n === 'vlneni') k = Object.assign({ t: n }, q);
    if (k) { k.seed = s; pridej([k]); }
  }
  function krokHreben(x, y, uhel, tah) { const q = nast.par.hreben, a = uhel * Math.PI / 180, d = -x * Math.sin(a) + y * Math.cos(a), k = { t: 'hreben', uhel: zaok(uhel), roztec: q.roztec, tah: zaok(tah), faze: zaok((d / q.roztec) % 1, 1000), profil: q.profil, ostrost: q.ostrost, ruka: q.ruka, rady: q.rady, zpet: q.zpet }; if (q.mezery) { k.mezery = q.mezery.slice(); k.roztec = zaok(q.mezery.reduce((s, x) => s + x, 0) / q.mezery.length, 100); if (q.jednou) k.jednou = true; k.kde = zaok(q.jednou ? d - q.mezery.reduce((s, x) => s + x, 0) / 2 : d); } if (q.vlnaA) k.vlna = { a: q.vlnaA, l: q.vlnaL, f: 0 }; return k; }

  /* ---------- tah myší, prstem, perem ---------- */
  const prsty = new Map(); let tah = null, stipnuti = null, kurzor = null, mezernik = false;
  const bod = e => { const r = nad.getBoundingClientRect(); return [(e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr]; }, naArch = q => [vx + q[0] * mmd, vy + q[1] * mmd], tlakPera = e => (e.pointerType === 'pen' && e.pressure ? 0.35 + 1.3 * e.pressure : 1);
  nad.onpointerdown = e => {
    e.preventDefault(); nad.focus({ preventScroll: true }); try { nad.setPointerCapture(e.pointerId); } catch (x) { /* umělá událost */ } U.zavriNabidku(); prsty.set(e.pointerId, bod(e));
    if (prsty.size === 2) { if (tah) zrusTah(); const [a, b] = [...prsty.values()]; stipnuti = { d: Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; return; } if (prsty.size > 2) return;
    if (nast.nastroj === 'ruka' || e.button === 1 || mezernik) { stipnuti = { ruka: true, q: bod(e) }; nad.classList.add('drzi'); return; } if (e.button) return;
    if (U.mysMasky && U.mysMasky('dolu', naArch(bod(e)))) return; U.stop(); zacni(e);
  };
  nad.onpointermove = e => {
    const q = bod(e); if (prsty.has(e.pointerId)) prsty.set(e.pointerId, q); klavesy = false; kurzor = e.pointerType === 'touch' ? null : naArch(q);
    if (stipnuti) { if (!prsty.size) return; if (stipnuti.ruka) { posun(q[0] - stipnuti.q[0], q[1] - stipnuti.q[1]); stipnuti.q = q; } else if (prsty.size === 2) { const [a, b] = [...prsty.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; posun(x - stipnuti.x, y - stipnuti.y); priblizit(d / stipnuti.d, x, y); stipnuti = { d, x, y }; } return; }
    if (U.mysMasky && U.mysMasky('tah', naArch(q))) return;
    if (tah && tah.id === e.pointerId) { const v = (e.getCoalescedEvents ? e.getCoalescedEvents() : []); for (const c of v.length ? v : [e]) tah.body.push(naArch(bod(c))); tah.tlak = tlakPera(e); tah.zmena = true; naplanuj(); } kresliNad();
  };
  const konecPrstu = e => { prsty.delete(e.pointerId); if (U.mysMasky && U.mysMasky('nahoru')) return; if (stipnuti) { if (stipnuti.ruka || !prsty.size) { stipnuti = null; nad.classList.remove('drzi'); } return; } if (tah && tah.id === e.pointerId) { if (e.type === 'pointercancel') zrusTah(); else dokonci(); } };
  nad.onpointerup = konecPrstu; nad.onpointercancel = konecPrstu; nad.onpointerleave = () => { kurzor = null; kresliNad(); }; nad.oncontextmenu = e => e.preventDefault();
  nad.addEventListener('wheel', e => { e.preventDefault(); const q = bod(e); priblizit(Math.exp(-mez(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) / 420), q[0], q[1]); }, { passive: false });

  /* ---------- klávesnice: šipky vedou nástroj po archu, Enter kápne nebo tah začne a ukončí ---------- */
  let klavesy = false;
  nad.addEventListener('keydown', e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const n = nast.nastroj, s = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (s) {
      e.preventDefault(); if (n === 'ruka') return posun(-s[0] * 40 * dpr, -s[1] * 40 * dpr); if (tah && tah.id !== 'klavesy') return; const k = e.shiftKey ? 10 : 2, z = klavesy && kurzor ? kurzor : [p.sirka / 2, p.vyska / 2]; klavesy = true;
      kurzor = [mez(z[0] + s[0] * k, 0, p.sirka), mez(z[1] + s[1] * k, 0, p.vyska)]; if (tah) { tah.body.push(kurzor.slice()); tah.zmena = true; naplanuj(); } return kresliNad();
    }
    if (e.key === 'Escape' && tah && tah.id === 'klavesy') { e.stopPropagation(); return zrusTah(); }
    if (e.key !== 'Enter' || n === 'ruka') return; e.preventDefault(); if (e.repeat) return; if (!klavesy || !kurzor) { kurzor = [p.sirka / 2, p.vyska / 2]; klavesy = true; }
    if (['kapka', 'hod', 'vir', 'prstence'].includes(n)) { ztredu(kurzor); return kresliNad(); }
    if (tah) { if (tah.id === 'klavesy') dokonci(); return; } U.stop(); zacniV(kurzor.slice(), 'klavesy', 1); kresliNad();
  });
  nad.addEventListener('blur', () => { if (tah && tah.id === 'klavesy') zrusTah(); if (klavesy) { klavesy = false; kurzor = null; kresliNad(); } });

  const zacni = e => { klavesy = false; zacniV(naArch(bod(e)), e.pointerId, tlakPera(e)); };
  function zacniV(q, id, tlak) { zrusJemne(); tah = { id, n: nast.nastroj, b: nast.barva, body: [q], hotovo: 0, od: performance.now(), tlak, seed: nahodne(), kroky: [], otoc: 0, uhel: null, zmena: true, ziva0: ziva, s: vyfot() }; naplanuj(); }
  function zrusTah() { if (tah && tah.s) tah.s.konec(); tah = null; ziva = null; sloz(); kresliNad(); jemne(); }
  let rafT = 0; const naplanuj = () => { if (!rafT) rafT = requestAnimationFrame(() => { rafT = 0; if (tah) { snimekTahu(); if (tah && (tah.n === 'kapka' || tah.n === 'prstence')) naplanuj(); } }); };
  function kapkaTed(t) { const dr = (performance.now() - t.od) / 1000, r0 = nast.par.kapka.r; let r = r0 * (t.tlak < 1 ? t.tlak : 1); if (dr > 0.22) r = Math.sqrt(r * r + (dr - 0.22) * 260 * t.tlak); return zaok(Math.min(r, 90)); }
  function snimekTahu() {
    const t = tah, q = nast.par[t.n], [x0, y0] = t.body[0], [x, y] = t.body[t.body.length - 1], t0 = performance.now(); let nove = false, prir = null;
    if (t.n === 'kapka') {
      const mista = t.kroky; if (!mista.length) { mista.push({ t: 'kapka', x: zaok(x0), y: zaok(y0), r: 1, b: t.b }); t.posl = [x0, y0]; }
      if (!t.tazeno) mista[0].r = kapkaTed(t);
      const kr = Math.max(1.5, nast.par.kapka.r * 2.15); for (; t.hotovo < t.body.length; t.hotovo++) { const b = t.body[t.hotovo]; let d = Math.hypot(b[0] - t.posl[0], b[1] - t.posl[1]); while (d >= kr && mista.length < 200) { t.tazeno = true; const f = kr / d; t.posl = [t.posl[0] + (b[0] - t.posl[0]) * f, t.posl[1] + (b[1] - t.posl[1]) * f]; mista.push({ t: 'kapka', x: zaok(t.posl[0]), y: zaok(t.posl[1]), r: zaok(nast.par.kapka.r * Math.min(1.6, t.tlak)), b: t.b }); d = Math.hypot(b[0] - t.posl[0], b[1] - t.posl[1]); } }
      if (t.tazeno && !t.zmena) return; nove = true;
    } else if (t.n === 'hod') {
      if (!t.kroky.length || Math.hypot(x - t.posl[0], y - t.posl[1]) > q.oblast * 1.1) { t.posl = [x, y]; t.kroky.push({ t: 'hod', b: t.b, r: q.r, pokryti: q.pokryti, rozptyl: q.rozptyl, rovnomernost: 0.6, protazeni: 0.3, smer: 25, seed: t.seed + t.kroky.length, oblast: { x: zaok(x), y: zaok(y), r: q.oblast } }); nove = true; }
    } else if (t.n === 'linka') { t.zmena = false; kresliNad(); return;
    } else if (t.n === 'stylus') {
      const mn = Math.max(0.6, q.r * 0.3); const nove = [t.konec || [x0, y0]]; for (; t.hotovo < t.body.length; t.hotovo++) { const b = t.body[t.hotovo], a = nove[nove.length - 1]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= mn) nove.push([zaok(b[0], 100), zaok(b[1], 100)]); }
      if (nove.length < 2) return; if (!t.cara) t.cara = [nove[0]]; t.cara.push(...nove.slice(1)); t.konec = nove[nove.length - 1]; const o = 4.3 * q.r, xs = nove.map(b => b[0]), ys = nove.map(b => b[1]); prir = [opsKroku([{ t: 'stylus', r: q.r, body: nove }]), { x: Math.min(...xs) - o, y: Math.min(...ys) - o, X: Math.max(...xs) + o, Y: Math.max(...ys) + o }]; if (!t.s) t.odlozeno = (t.odlozeno || []).concat([prir]);
    } else if (t.n === 'hreben') {
      const dx = x - x0, dy = y - y0, d = Math.hypot(dx, dy); if (d < 1.5) { ziva = null; t.kroky = []; sloz(); return; } let u = Math.atan2(dy, dx) * 180 / Math.PI; const k = Math.round(u / 90) * 90; if (p.dlazdice || Math.abs(u - k) < 7) u = k; t.kroky = [Object.assign(krokHreben(x0, y0, u, d), { seed: t.seed })]; nove = true;
    } else if (t.n === 'vir') {
      for (; t.hotovo < t.body.length; t.hotovo++) { const b = t.body[t.hotovo], dx = b[0] - x0, dy = b[1] - y0; if (Math.hypot(dx, dy) < Math.max(1, 5 * mmd * dpr)) continue; const u = Math.atan2(dy, dx); if (t.uhel !== null) { let r = u - t.uhel; r -= 2 * Math.PI * Math.round(r / (2 * Math.PI)); t.otoc += r / (2 * Math.PI); } t.uhel = u; }
      if (Math.abs(t.otoc) < 0.004) return; t.kroky = [{ t: 'vir', x: zaok(x0), y: zaok(y0), r: q.r, otacky: zaok(mez(t.otoc, -6, 6), 100), profil: q.profil }]; nove = true;
    } else if (t.n === 'prstence') {
      const n = Math.min(60, 1 + Math.floor((performance.now() - t.od) / 230)); if (t.kroky.length && t.kroky[0].pocet === n) return; t.kroky = [{ t: 'prstence', x: zaok(x0), y: zaok(y0), r: q.r, pocet: n, b: t.b, b2: Math.min(q.b2, p.paleta.length - 1), pomer: q.pomer, seed: t.seed }]; nove = true;
    } else if (t.n === 'vlneni') { const d = Math.hypot(x - x0, y - y0); if (d < 1) return; t.kroky = [{ t: 'vlneni', sila: zaok(mez(d * 0.4, 0.5, 60)), velikost: q.velikost, zmeny: q.zmeny, seed: t.seed }]; nove = true; }
    t.zmena = false; if (!t.s) { t.s = vyfot(); if (!t.s) return; if (t.odlozeno) { for (const o of t.odlozeno) ziva = t.s.jehla(...o); t.odlozeno = null; ukazZive(); return; } }
    if (prir) { ziva = t.s.jehla(...prir); meritZive(performance.now() - t0); ukazZive(); } else if (nove) pozadej(t);
  }
  const ukazZive = () => { if (opakovat && p.dlazdice) slozHned(); else ziveDom(); kresliNad(); };
  /* stálý nástroj: další snímek se žádá, až když je předchozí hotový */
  function pozadej(t) {
    if (t.ceka) { t.dalsi = true; return; } t.ceka = true; t.dalsi = false; ceka++; const t0 = performance.now(), s = t.s;
    s.pouzij(srovnej(t.kroky)).catch(e => { console.error(e); return null; }).then(v => {
      ceka--; t.ceka = false; const dobiha = tah !== t && t.verze === verze && presne !== verze; if (!v || (tah !== t && !dobiha)) return; const ms = performance.now() - t0; meritZive(ms); if (tah === t) ziva = v; else if (!t.dokoncit) ziva = Object.assign({}, v, { trvale: true }); if (t.s === s) ukazZive();
      if (tah === t && ms > 70 && (t.pomale = (t.pomale || 0) + 1) >= 2 && s.vrstva.w * s.vrstva.h > 8e4) { t.pomale = 0; s.konec(); t.s = vyfot(t.ziva0) || s; t.dalsi = true; }      // slabý stroj: týž tah v menším rozlišení
      if (t.dalsi || t.dokoncit) { t.dokoncit = false; pozadej(t); }
    });
  }
  function dokonci() {
    snimekTahu(); const t = tah; tah = null; if (!t) return; const q = nast.par[t.n], [x, y] = t.body[0]; let k = t.kroky;
    if (t.n === 'stylus') { if (!t.cara) { if (t.s) t.s.konec(); kresliNad(); jemne(); return; } k = []; for (let i = 0; i < t.cara.length - 1; i += 1999) k.push({ t: 'stylus', r: q.r, body: t.cara.slice(i, i + 2000) }); }
    if (t.n === 'linka') { const b = [t.body[0]]; for (const c of t.body) { const a = b[b.length - 1]; if (Math.hypot(c[0] - a[0], c[1] - a[1]) > 0.8) b.push(c); } const d = M.rozdelLinku(b.map(c => [zaok(c[0], 100), zaok(c[1], 100)]), q.r, 5); k = d.dily.filter((c, i) => !i || c.length > 1).map(c => ({ t: 'linka', b: t.b, r: q.r, body: c })); if (d.zbytek) Dialog.info(T('Tak dlouhý pramínek se nevešel celý. Pokračujte dalším tahem.')); }
    if (!k.length) { if (t.n === 'hreben') k = [krokHreben(x, y, q.uhel, q.tah)]; else if (t.n === 'vir') k = [{ t: 'vir', x: zaok(x), y: zaok(y), r: q.r, otacky: q.otacky, profil: q.profil }]; else if (t.n === 'vlneni') k = [Object.assign({ t: 'vlneni' }, q)]; else { jemne(); return; } for (const j of k) j.seed = t.seed; }
    k.forEach((j, i) => { if (j.seed === undefined) j.seed = (t.seed + i) >>> 0; }); t.kroky = k; pridej(k, t.s ? ziva : null); t.verze = verze; if (t.s && t.n !== 'stylus') { if (t.ceka) t.dokoncit = true; else pozadej(t); } slozHned(); kresliNad();
  }

  /* ---------- vrstva nad hladinou: obrys nástroje ---------- */
  /* polohy hrotů vlastního hřebenu (mm od ukazatele) v okruhu L */
  function hrotyOd(q, L) { const g = q.mezery; if (!g) return null; const c = g.reduce((a, b) => a + b, 0), v = []; if (q.jednou) { let s = -c / 2; v.push(s); for (const x of g) v.push(s += x); return v; } for (let o = -Math.ceil(L / c); o * c <= L && v.length < 1200; o++) { let s = o * c; for (const x of g) { if (Math.abs(s) <= L) v.push(s); s += x; } } return v; }
  function kresliNad() {
    cn.setTransform(1, 0, 0, 1, 0, 0); cn.clearRect(0, 0, nad.width, nad.height); cn.setTransform(1 / dpr, 0, 0, 1 / dpr, 0, 0); const n = nast.nastroj, q = nast.par[n], m = tah ? tah.body[tah.body.length - 1] : kurzor; if (U.obrysMasky) U.obrysMasky(cn, x => (x - vx) / mmd, y => (y - vy) / mmd, dpr); if (prehrava || !m || n === 'ruka' || U.obrysMasky) return;
    const X = x => (x - vx) / mmd, Y = y => (y - vy) / mmd, dvoji = f => { cn.lineWidth = 3 * dpr; cn.strokeStyle = 'rgba(0,0,0,.45)'; f(); cn.stroke(); cn.lineWidth = 1.3 * dpr; cn.strokeStyle = 'rgba(255,255,255,.95)'; f(); cn.stroke(); }, kruh = (x, y, r) => dvoji(() => { cn.beginPath(); cn.arc(X(x), Y(y), Math.max(1.5, r / mmd), 0, 7); });
    if (klavesy) dvoji(() => { const x = X(m[0]), y = Y(m[1]), d = 9 * dpr, o = 3 * dpr; cn.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { cn.moveTo(x + a * o, y + b * o); cn.lineTo(x + a * d, y + b * d); } });
    if (tah && n === 'linka') { cn.beginPath(); tah.body.forEach((b, i) => (i ? cn.lineTo(X(b[0]), Y(b[1])) : cn.moveTo(X(b[0]), Y(b[1])))); cn.lineCap = cn.lineJoin = 'round'; cn.lineWidth = Math.max(1, 2 * q.r / mmd); cn.strokeStyle = (p.paleta[tah.b] || {}).prisada === 'cira' ? p.papir.barva : (p.paleta[tah.b] || {}).barva || '#888'; cn.stroke(); return; }
    if (n === 'kapka') { if (!tah) kruh(m[0], m[1], q.r); } else if (n === 'hod') kruh(m[0], m[1], q.oblast); else if (n === 'linka' || n === 'stylus') kruh(m[0], m[1], q.r); else if (n === 'vir') { const c = tah ? tah.body[0] : m; kruh(c[0], c[1], q.r); if (tah) dvoji(() => { cn.beginPath(); cn.moveTo(X(c[0]), Y(c[1])); cn.lineTo(X(m[0]), Y(m[1])); }); } else if (n === 'prstence') { if (!tah) kruh(m[0], m[1], q.r); }
    else if (n === 'hreben') { let u = q.uhel; const c = tah ? tah.body[0] : m; if (tah && tah.kroky.length) u = tah.kroky[0].uhel; const a = u * Math.PI / 180, nx = -Math.sin(a), ny = Math.cos(a), L = Math.hypot(p.sirka, p.vyska), pos = tah && tah.kroky.length ? tah.kroky[0].tah : 0, N = Math.min(400, Math.ceil(L / q.roztec)), hroty = hrotyOd(q, L); cn.save(); cn.beginPath(); cn.rect(X(0), Y(0), p.sirka / mmd, p.vyska / mmd); cn.clip(); dvoji(() => { cn.beginPath(); for (let i = hroty ? 0 : -N; i <= (hroty ? hroty.length - 1 : N); i++) { const r = hroty ? hroty[i] : i * q.roztec, x = c[0] + nx * r + Math.cos(a) * pos, y = c[1] + ny * r + Math.sin(a) * pos; cn.moveTo(X(x), Y(y)); cn.lineTo(X(x - Math.cos(a) * 1.6), Y(y - Math.sin(a) * 1.6)); } }); cn.restore(); }
    else if (n === 'vlneni' && tah) dvoji(() => { cn.beginPath(); cn.moveTo(X(tah.body[0][0]), Y(tah.body[0][1])); cn.lineTo(X(m[0]), Y(m[1])); });
  }

  /* ============================================================  barvy  ============================================================ */
  function kresliBarvy() {
    $('barvy').innerHTML = p.paleta.map((b, i) => `<button class="barva${b.prisada === 'cira' ? ' cira' : b.prisada ? ' prisada' : ''}" data-b="${i}" aria-pressed="${i === nast.barva}" style="--b:${b.barva}"></button>`).join('') + '<button class="tl" id="bPlus" title="Přidat barvu" aria-label="Přidat barvu" style="padding:0">+</button>';
    $('barvy').querySelectorAll('[data-b]').forEach(e => { e.title = e.ariaLabel = T(nazevBarvy(+e.dataset.b)); });
    $('barvy').onclick = e => { const b = e.target.closest('[data-b]'); if (b) { nast.barva = +b.dataset.b; kresliBarvy(); uloz(); } };
    $('bPlus').onclick = () => { if (p.paleta.length >= 24) return Dialog.info(T('Paleta má nejvýš 24 barev.')); p.paleta.push({ nazev: 'nová barva', barva: '#3b6f8f', prisada: '' }); nast.barva = p.paleta.length - 1; zmena(); };
    const kam = $('barvaDetail'), b = p.paleta[nast.barva] || p.paleta[0], i = nast.barva; kam.textContent = '';
    if (b.prisada === 'cira') { const q = document.createElement('p'); q.className = 'pozn'; q.textContent = 'Čirá voda se žlučí nemá barvu. Otevírá na hladině prázdná místa, kterými je vidět papír.'; kam.append(q); return; }
    const d = document.createElement('div'); d.innerHTML = `<div class="m2"><div><label for="bBarva">Odstín</label><input type="color" id="bBarva" value="${b.barva}"></div><div><label for="bNazev">Název</label><input id="bNazev" maxlength="40" data-i18n="ne"></div></div><label for="bPris">Přísada</label><select id="bPris"><option value="">bez přísady</option><option value="terpentyn">terpentýn – krajková oka</option><option value="olej">olej – světlý lem</option><option value="louh">louh a kamenec – tygří oko</option></select>`; kam.append(d);
    $('bNazev').value = T(b.nazev); $('bPris').value = b.prisada;
    $('bBarva').oninput = e => { b.barva = e.target.value; prekresli(); }; $('bBarva').onchange = () => zmena(); $('bNazev').onchange = e => { b.nazev = e.target.value.trim() || T('barva'); zmena(); }; $('bPris').onchange = e => { b.prisada = e.target.value; zmena(); };
    if (p.paleta.length > 2) { const t = document.createElement('div'); t.className = 'tlacitka'; t.append(tl('Odebrat barvu', async () => { const uz = p.kroky.filter(k => k.b === i || k.b2 === i).length; if (uz && !await Dialog.potvrd(T('Barvu používá {n} kroků. Místo ní nastoupí čirá voda. Odebrat?', { n: uz }))) return; p.paleta.splice(i, 1); for (const k of p.kroky) for (const kl of ['b', 'b2']) if (k[kl] === i) k[kl] = 0; else if (k[kl] > i) k[kl]--; nast.barva = Math.max(1, i - 1); zmena(); })); kam.append(t); }
  }
  function paletaZ(id) { const n = R.paleta(id); p.papir.barva = R.PALETY[id].papir; n.forEach((b, i) => { if (!i) return; const st = p.paleta[i]; p.paleta[i] = Object.assign(b, { prisada: st ? st.prisada : '' }); }); $('paletaZdroj').textContent = T('Barvy odměřené podle: {zdroj}', { zdroj: T(R.PALETY[id].zdroj) }); zmena(); }

  /* ============================================================  postup  ============================================================ */
  const NAZVY = { podklad: 'Podklad', kapka: 'Kapka', hod: 'Cákání štětcem', prstence: 'Prstence', linka: 'Pramínek barvy', hreben: 'Hřeben', stylus: 'Tah jehlou', vir: 'Vír', vlneni: 'Dech po hladině', otisk: 'Druhé mramorování' };
  let otevreny = -1;
  function skupiny(q) {                           // po sobě jdoucí stejné kroky pohromadě
    const v = []; (q || p).kroky.forEach((k, i) => { const s = v[v.length - 1]; if (s && s.t === k.t && s.popis === k.popis && s.skryty === !!k.skryty && (k.popis || s.b === k.b) && !(k.mezery) && ['kapka', 'stylus', 'vir', 'prstence', 'linka', 'hod'].includes(k.t) && (k.t !== 'hod' || k.oblast)) s.do = i + 1; else v.push({ od: i, do: i + 1, t: k.t, popis: k.popis, skryty: !!k.skryty, b: k.b }); }); return v;
  }
  function kresliPostup() {
    const kam = $('postup'), sk = skupiny(), n = pocetKroku(); kam.textContent = ''; $('podPostupem').textContent = '';
    if (!sk.length) { const q = document.createElement('p'); q.className = 'pozn'; q.textContent = 'Hladina je prázdná. Kápněte na ni barvu, nebo začněte od některého receptu.'; kam.append(q); }
    sk.forEach((s, g) => {
      const k = p.kroky[s.od], d = document.createElement('div'); d.className = 'krok' + (s.skryty ? ' skryty' : '') + (s.od >= n ? ' za' : '') + (kur !== null && s.do === n ? ' tady' : '');
      const maB = k.b !== undefined && k.t !== 'hreben', b = maB ? p.paleta[k.b] : null;
      d.innerHTML = `<div class="r"><button class="jm" aria-expanded="${otevreny === g}"><span class="te${maB ? '' : ' nic'}"${b ? ` style="--b:${b.prisada === 'cira' ? '#fff' : b.barva}"` : ''}>${maB ? '' : { hreben: '⫼', stylus: '╱', vir: '◉', vlneni: '≈', otisk: '⧉' }[k.t] || ''}</span><span class="n"></span></button><button class="oko" data-a="oko" title="${s.skryty ? 'Zapnout krok' : 'Vynechat krok'}" aria-label="${s.skryty ? 'Zapnout krok' : 'Vynechat krok'}">${s.skryty ? '◌' : '◉'}</button><button class="oko" data-a="pryc" title="Smazat krok" aria-label="Smazat krok">✕</button></div>`;
      const jm = d.querySelector('.n'); jm.append(document.createTextNode(T(NAZVY[k.t]))); if (maB && k.b >= 0) { jm.append(document.createTextNode(': ' + T(nazevBarvy(k.b)))); } if (s.do - s.od > 1 || k.t === 'hreben') { const m = document.createElement('small'); m.textContent = s.do - s.od > 1 ? ` × ${s.do - s.od}` : k.mezery ? ' ' + T('vlastní') : ` ${cis(k.roztec)} mm`; jm.append(m); }
      d.querySelector('.jm').onclick = () => { otevreny = otevreny === g ? -1 : g; kresliPostup(); };
      d.querySelector('[data-a=oko]').onclick = () => { for (let i = s.od; i < s.do; i++) { if (s.skryty) delete p.kroky[i].skryty; else p.kroky[i].skryty = true; } zmena(); };
      d.querySelector('[data-a=pryc]').onclick = () => { if (k.t === 'otisk') { if (k.maska && !p.maska) p.maska = k.maska; if (k.prenos !== 'zadny' && p.papir.prenos === 'zadny') Object.assign(p.papir, { prenos: k.prenos, sila: k.sila, uhel: k.uhel, krok: k.krok }); } p.kroky.splice(s.od, s.do - s.od); if (kur !== null) { kur = kur >= s.do ? kur - (s.do - s.od) : Math.min(kur, s.od); if (kur >= p.kroky.length) kur = null; } otevreny = -1; zmena(); };
      if (otevreny === g) {
        const e = document.createElement('div'); e.className = 'detail'; if (k.popis) { const q = document.createElement('p'); q.textContent = k.popis; e.append(q); }
        const def = POLE_KROKU[k.t].filter(f => !(s.do - s.od > 1 && f[0] === 'b' && p.kroky.slice(s.od, s.do).some(z => z.b !== k.b)) && !(s.do - s.od > 1 && f[0] === 'r' && p.kroky.slice(s.od, s.do).some(z => z.r !== k.r)));
        pole(e, def, k, (kl, h, hotovo) => { for (let i = s.od; i < s.do; i++) dej(p.kroky[i], kl, h); if (hotovo) { zapis(); if (kl === 'b' || kl === 'b2') obnov(); else kresliOsu(); } prekresli(); });
        if (U.detailKroku) U.detailKroku(e, k, () => zmena());
        const t = document.createElement('div'); t.className = 'tlacitka';
        const nahoru = tl('↑ Dřív', () => presun(g, -1)), dolu = tl('↓ Později', () => presun(g, 1)); nahoru.disabled = g === 0; dolu.disabled = g === sk.length - 1; t.append(nahoru, dolu, k.t === 'otisk' ? '' : tl('Zdvojit', () => { const kop = JSON.parse(JSON.stringify(p.kroky.slice(s.od, s.do))); kop.forEach(z => { z.seed = nahodne(); }); p.kroky.splice(s.do, 0, ...kop); if (kur !== null) kur = null; zmena(); }), tl('Stav po tomto kroku', () => naKrok(s.do))); if (s.do - s.od > 1) t.append(tl('Smazat poslední', () => { p.kroky.splice(s.do - 1, 1); kur = null; zmena(); })); e.append(t); d.append(e);
      }
      kam.append(d);
    });
    if (sk.length && U.podPostupem) U.podPostupem($('podPostupem'));
  }
  function presun(g, o) { const s = skupiny(), a = s[g], b = s[g + o]; if (!b) return; const kr = p.kroky.splice(a.od, a.do - a.od); p.kroky.splice(o < 0 ? b.od : b.do - kr.length, 0, ...kr); otevreny = g + o; kur = null; zmena(); }
  function naKrok(n) { U.stop(); kur = n >= p.kroky.length ? null : Math.max(0, n); kresliPostup(); kresliOsu(); prekresli(); }
  function kresliOsu() { const s = skupiny(), n = pocetKroku(), o = $('osa'); o.max = s.length; o.disabled = !s.length; let g = 0; while (g < s.length && s[g].do <= n) g++; o.value = g; $('osaText').textContent = T('krok {a} z {b}', { a: g, b: s.length }); $('tlPrehrat').disabled = !s.length; }
  $('osa').oninput = e => { const s = skupiny(), g = +e.target.value; naKrok(g ? s[g - 1].do : 0); };

  /* ============================================================  arch  ============================================================ */
  const ARCHY = [['a5', 'A5', 148, 210], ['a4', 'A4', 210, 297], ['a3', 'A3', 297, 420], ['a2', 'A2', 420, 594], ['p35', '35 × 50 cm', 350, 500], ['p50', '50 × 70 cm', 500, 700], ['ctv', '20 × 20 cm', 200, 200]];
  $('archVyber').innerHTML = ARCHY.map(a => `<option value="${a[0]}">${a[1]}</option>` + (a[2] === a[3] ? '' : `<option value="${a[0]}l">${a[1]} na šířku</option>`)).join('') + '<option value="">vlastní</option>';
  function kresliArch() {
    $('sirka').value = p.sirka; $('vyska').value = p.vyska; $('seed').value = p.seed; $('dlazdice').checked = p.dlazdice; $('papirBarva').value = p.papir.barva; $('prenos').value = p.papir.prenos;
    const a = ARCHY.find(q => q[2] === p.sirka && q[3] === p.vyska), l = ARCHY.find(q => q[3] === p.sirka && q[2] === p.vyska); $('archVyber').value = a ? a[0] : l ? l[0] + 'l' : '';
    const kam = $('papirPole'); if (!kam.contains(document.activeElement)) { kam.textContent = ''; pole(kam, [['zrno', 'Zrnitost papíru', 0, 1, 0.05]].concat(p.papir.prenos === 'zadny' ? [] : [['sila', 'Výraznost vln', 0, 1, 0.05], ['uhel', 'Směr vln (°)', -90, 90, 1], ['krok', 'Rozteč vln (mm)', 3, 40, 0.5]]), p.papir, (kl, h, hotovo) => { p.papir[kl] = h; if (hotovo) zapis(); prekresli(); }); }
    $('zOpak').hidden = !p.dlazdice; $('zOpak').setAttribute('aria-pressed', opakovat && p.dlazdice);
    if (U.poArchu) U.poArchu(); $('uNazev').textContent = T(p.nazev || 'Můj papír'); $('uRozmer').textContent = `${cis(p.sirka)} × ${cis(p.vyska)} mm`;
  }
  $('archVyber').onchange = e => { const v = e.target.value, a = ARCHY.find(q => q[0] === v), l = ARCHY.find(q => q[0] + 'l' === v); if (a) rozmer(a[2], a[3]); else if (l) rozmer(l[3], l[2]); };
  $('sirka').onchange = $('vyska').onchange = () => rozmer($('sirka').value, $('vyska').value); $('seed').onchange = e => seed(e.target.value); $('tlKostka').onclick = () => seed(nahodne());
  $('dlazdice').onchange = e => { p.dlazdice = e.target.checked; if (!p.dlazdice) opakovat = false; celyArch(); zmena(); if (p.dlazdice) Dialog.info(T('Hřebeny se srovnaly na celé rozteče a vodorovný nebo svislý směr, aby kraje navazovaly.')); };
  $('papirBarva').oninput = e => { p.papir.barva = e.target.value; prekresli(); }; $('papirBarva').onchange = () => zmena(); $('prenos').onchange = e => { p.papir.prenos = e.target.value; zmena(); };
  $('zOpak').onclick = () => { opakovat = !opakovat; celyArch(); kresliArch(); prekresli(); };
  $('zPlus').onclick = () => priblizit(1.4); $('zMinus').onclick = () => priblizit(1 / 1.4); $('zVse').onclick = () => { celyArch(); sloz(); jemne(); };

  function obnov() {
    const b2 = Math.min(nast.par.prstence.b2, p.paleta.length - 1); nast.par.prstence.b2 = b2; nast.barva = mez(nast.barva, 0, p.paleta.length - 1);      // paleta se mohla zkrátit
    if (nast.nastroj === 'prstence' && !$('parametry').contains(document.activeElement)) kresliNastroje(); kresliBarvy(); kresliPostup(); kresliOsu(); kresliArch(); $('tlZpet').disabled = hi <= 0; $('tlZnovu').disabled = hi >= hist.length - 1; kresliNad();
  }
  $('tlZpet').onclick = () => historie(-1); $('tlZnovu').onclick = () => historie(1);
  $('zalozky').onclick = e => { const b = e.target.closest('[data-z]'); if (b) zalozka(b.dataset.z); };
  function zalozka(z) { $('zalozky').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.z === z)); document.querySelectorAll('.panel section').forEach(s => s.classList.toggle('ukaz', s.dataset.zal === z)); document.querySelectorAll('.panel').forEach(x => x.classList.toggle('ukaz', !!x.querySelector('section.ukaz'))); }

  const naplnPalety = (s, prvni) => { s.innerHTML = (prvni ? `<option value="">${prvni}</option>` : '') + Object.entries(R.PALETY).map(([k, q]) => `<option value="${k}">${q.nazev}</option>`).join(''); };
  naplnPalety($('paletaVyber'), 'vyberte…'); $('paletaVyber').onchange = e => { if (e.target.value) paletaZ(e.target.value); e.target.value = ''; };

  const U = window.MRAMOR_UI = {
    $, T, cis, esc, zaok, nahodne, NAZVY, KLIC, platno, naplnPalety, skupiny, Snimek, opsKroku, osad, jeRecept, cistyRecept, podpis, slozity, tl, pole, zmena, uloz, popisMezer, kresliNastroje, naArch, zahodDily() { dily = null; }, nacti, naKrok, sloz, kresliNad, prekresli, jemne, zrusJemne, historie, seed, rozmer, zalozka, mereni, casy, casyH, celyArch, priblizit,
    get p() { return p; }, get kur() { return kur; }, set kur(k) { kur = k; }, get nast() { return nast; }, get pohled() { return { vx, vy, mmd, PW, PH, dpr }; }, get prehrava() { return prehrava; }, set prehrava(x) { prehrava = x; }, get dily() { return dily && dily.v === verze ? dily : null; }, get klid() { return !!sc && !bezi && !rafS && !ceka && $('uStav').hidden && !tah && (!slozity() || prehrava || !!(dily && dily.v === verze)); }, get kvalita() { return kvalita(); }, get tah() { return tah; }, get ostre() { return ostre; }, get nahled() { return nahled; },
    pocetKroku, obnov, zapis, vyberNastroj, get hist() { return hist; }, stop() {}, zavriNabidku() {}, set mezernik(x) { mezernik = x; },
    async start() {
      const roz = SKLAD.nactiRoz(); let d = roz.d; if (roz.dal) { const v = await roz.dal; if (v) d = v; }
      if (d && d.nast) nactiNast(d.nast);
      p = osad(d && d.p && Array.isArray(d.p.kroky) ? d.p : R.projekt('kytice', { sirka: 210, vyska: 297, seed: 7 })); nast.barva = mez(nast.barva, 0, p.paleta.length - 1); zapis(true);
      kresliNastroje(); new ResizeObserver(() => { velikost(); kresliNad(); }).observe(plocha); velikost(); celyArch(); obnov(); prekresli();
      new MutationObserver(() => { barvyStolu = null; sloz(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    },
  };
})();
