/* ============================================================
   Heritage/ui.js – stav, ukládání, plátno, seznam a panel osoby.
   Okna (úprava osoby, import, tisk, statistiky…) jsou v okna.js.
   Sdílí se přes window.HERITAGE_APP (dále A).

   Úložiště: heritage_people_data (osoby), heritage_pivot (výchozí osoba),
   webapp_heritage_nast (zobrazení), IndexedDB webapp_heritage_fotky.
   Staré klíče heritage_layout_positions a heritage_view_* se jen čtou při převodu.
   ============================================================ */
(function () {
  'use strict';
  const J = window.HERITAGE, K = window.HERITAGE_KRESBA, W = K.W, $ = id => document.getElementById(id);
  const K_LIDE = 'heritage_people_data', K_KOREN = 'heritage_pivot', K_NAST = 'webapp_heritage_nast';
  const cti = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const ctiJson = k => { try { return JSON.parse(cti(k)); } catch (e) { return null; } };
  const REZIMY = ['auto', 'butterfly', 'fan', 'manual'];

  const A = window.HERITAGE_APP = {
    lide: [], R: J.rejstrik([]), koren: null, vybrany: null, fotky: {}, zpet: [], vpred: [],
    nast: { ...K.VYCHOZI, rezim: 'auto', rozsah: 'vse', zvyraznit: false, mapka: true, mrizka: true, seznam: true },
    pos: new Map(), kridla: null, H: 60, scena: null, pohled: { x: 0, y: 0, k: 1 }, prikazy: {}, filtr: 'vse'
  };
  // prvek se zadaným obsahem; text vždy přes textContent, takže jméno nemůže vložit HTML
  const el = A.el = (tag, o, ...deti) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(o || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'on') for (const [u, f] of Object.entries(v)) e.addEventListener(u, f);
      else if (k === 'data') e.setAttribute('data-i18n', 'ne');           // údaje uživatele se nepřekládají
      else if (k === 'text') e.textContent = v;
      else if (k === 'cls') e.className = v;
      else if (k in e && typeof v !== 'string') e[k] = v;
      else e.setAttribute(k, v);
    }
    e.append(...deti.flat().filter(d => d !== null && d !== undefined && d !== false));
    return e;
  };
  const jm = A.jm = id => J.jmeno(A.R.get(id));

  /* ================= FOTKY (IndexedDB) ================= */
  const db = () => new Promise((ok, chyba) => { const r = indexedDB.open('webapp_heritage_fotky', 1); r.onupgradeneeded = () => r.result.createObjectStore('fotky'); r.onsuccess = () => ok(r.result); r.onerror = () => chyba(r.error); });
  let ulozeneFotky = {};
  async function nactiFotky() {
    try {
      const d = await db(), s = d.transaction('fotky').objectStore('fotky');
      const [k, v] = await Promise.all([s.getAllKeys(), s.getAll()].map(r => new Promise((ok, ch) => { r.onsuccess = () => ok(r.result); r.onerror = () => ch(r.error); })));
      d.close(); const o = {}; k.forEach((x, i) => { o[x] = v[i]; }); return o;
    } catch (e) { return {}; }
  }
  async function ulozFotky() {
    const zmeny = [], n = A.fotky;
    for (const k of Object.keys(n)) if (ulozeneFotky[k] !== n[k]) zmeny.push([k, n[k]]);
    for (const k of Object.keys(ulozeneFotky)) if (!(k in n)) zmeny.push([k, null]);
    if (!zmeny.length) return;
    ulozeneFotky = { ...n };
    try {
      const d = await db(), t = d.transaction('fotky', 'readwrite'), s = t.objectStore('fotky');
      for (const [k, v] of zmeny) v ? s.put(v, k) : s.delete(k);
      await new Promise((ok, ch) => { t.oncomplete = ok; t.onerror = t.onabort = () => ch(t.error); }); d.close();
    } catch (e) { Dialog.chyba('Fotky se nepodařilo uložit – prohlížeč k nim nepustil úložiště.'); }
  }

  /* ================= ULOŽENÍ, ZPĚT A ZNOVU ================= */
  let hlasenoPlno = false;
  function uloz() {
    try {
      localStorage.setItem(K_LIDE, JSON.stringify(A.lide)); localStorage.setItem(K_KOREN, A.koren || ''); hlasenoPlno = false;
    } catch (e) { if (!hlasenoPlno) { hlasenoPlno = true; Dialog.chyba('Změny se neuložily, úložiště prohlížeče je plné. Uložte si zálohu do souboru.'); } }
    ulozFotky();
  }
  const ulozNast = A.ulozNast = () => { try { localStorage.setItem(K_NAST, JSON.stringify(A.nast)); } catch (e) { /* nastavení oželíme */ } };
  const otisk = () => ({ lide: JSON.stringify(A.lide), koren: A.koren, vybrany: A.vybrany, fotky: { ...A.fotky } });
  function zapamatuj(o) { A.zpet.push(o || otisk()); if (A.zpet.length > 80) A.zpet.shift(); A.vpred.length = 0; }
  // každá změna rodokmenu jde tudy: fn upraví A.lide / A.koren / A.fotky
  A.zmen = function (fn) {
    const o = otisk(); const v = fn(); if (v === false) return false;
    zapamatuj(o); A.obnov(); uloz(); return true;
  };
  function vrat(z, do_) {
    if (!z.length) return;
    do_.push(otisk()); const o = z.pop();
    A.lide = JSON.parse(o.lide); A.koren = o.koren; A.vybrany = o.vybrany; A.fotky = { ...o.fotky };
    A.obnov(); uloz();
  }

  /* ================= PŘEPOČET ================= */
  function barvy() {
    const c = getComputedStyle(document.documentElement), v = n => c.getPropertyValue(n).trim();
    return { pozadi: v('--bg-deep'), karta: v('--bg-elevated'), text: v('--text'), slaby: v('--text-muted'), cara: v('--text-faint'), okraj: v('--border-strong'), muz: v('--muz'), zena: v('--zena'), jine: v('--jine'), koren: v('--warn'), vyber: v('--accent'), svatba: v('--zena') };
  }
  function svetli() {
    const v = A.vybrany; if (!A.nast.zvyraznit || !v || !A.R.get(v)) return null;
    return new Set([...A.R.predci(v, true), ...A.R.potomci(v, true)]);
  }
  // scéna se současným rozložením; výstupy si ji vyžádají s barvami pro tisk
  A.vytvorScenu = function (b, bezVyberu) {
    const s = { R: A.R, koren: A.koren, vybrany: bezVyberu ? null : A.vybrany, barvy: b, nast: A.nast, fotky: A.nast.foto ? A.fotky : null, H: A.H, pos: A.pos, kridla: A.kridla, svetli: bezVyberu ? null : svetli() };
    return A.nast.rezim === 'fan' ? K.vejir(s) : K.scena(s);
  };
  function rozloz() {
    const n = A.nast, R = A.R;
    A.H = K.vyskaKarty(A.lide, n, A.fotky); A.kridla = null; A.pos = new Map();
    if (!A.lide.length) return;
    if (n.rezim === 'auto') A.pos = J.rozlozStrom(R, J.vyber(R, A.koren, n.rozsah), A.koren, W, A.H).pos;
    else if (n.rezim === 'butterfly') { const m = J.rozlozMotyl(R, A.koren, W, A.H); A.pos = m.pos; A.kridla = m.kridla; }
    else if (n.rezim === 'manual') for (const id of J.vyber(R, A.koren, n.rozsah)) { const p = R.get(id); A.pos.set(id, { x: p.x, y: p.y }); }
  }
  const prekresliScenu = () => { A.scena = A.lide.length ? A.vytvorScenu(barvy()) : null; kresli(); };
  const naObrazovce = id => { const q = A.pos.get(id); return q ? [q.x * A.pohled.k + A.pohled.x, q.y * A.pohled.k + A.pohled.y] : null; };
  // po změně dat: vybraná osoba zůstane na obrazovce tam, kde byla
  A.obnov = function (o) {
    const kotva = [A.vybrany, A.koren].find(x => x && naObrazovce(x)), pred = kotva && naObrazovce(kotva), bylo = A.pos.size || A.scena;
    A.R = J.rejstrik(A.lide);
    if (!A.R.get(A.koren)) A.koren = A.lide.length ? A.lide[0].id : null;
    if (A.vybrany && !A.R.get(A.vybrany)) A.vybrany = null;
    rozloz();
    const po = kotva && naObrazovce(kotva);
    if (pred && po && !(o && o.cely)) { A.pohled.x += pred[0] - po[0]; A.pohled.y += pred[1] - po[1]; }
    prekresliScenu();
    if (!bylo || (o && o.cely) || (kotva && !po)) A.cely();
    vykresliSeznam(); vykresliDetail(); stavLisy();
  };

  /* ================= PLÁTNO ================= */
  const platno = $('platno'), ctx = platno.getContext('2d'), mapka = $('mapka'), mctx = mapka.getContext('2d');
  let sirka = 0, vyska = 0, dpr = 1, cekaKresleni = false, animace = 0;
  function zmerPlatno() {
    const r = $('platnoObal').getBoundingClientRect(), nd = Math.min(3, window.devicePixelRatio || 1);
    if (!r.width || !r.height) return;
    if (r.width === sirka && r.height === vyska && nd === dpr) return;
    const prvni = !sirka; if (!prvni) { A.pohled.x += (r.width - sirka) / 2; A.pohled.y += (r.height - vyska) / 2; }
    sirka = r.width; vyska = r.height; dpr = nd;
    platno.width = Math.round(sirka * dpr); platno.height = Math.round(vyska * dpr); mapka.width = 170 * dpr; mapka.height = 110 * dpr;
    if (prvni) A.cely(); kresliHned();
  }
  function kresli() { if (!cekaKresleni) { cekaKresleni = true; requestAnimationFrame(() => { cekaKresleni = false; kresliHned(); }); } }
  function kresliHned() {
    const { x, y, k } = A.pohled; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, platno.width, platno.height);
    if (A.nast.rezim === 'manual' && A.nast.mrizka && k > 0.45) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--border');
      const g = MRIZKA * 2 * k; for (let i = ((x % g) + g) % g; i < sirka; i += g) for (let q = ((y % g) + g) % g; q < vyska; q += g) ctx.fillRect(i - 0.75, q - 0.75, 1.5, 1.5);
    }
    if (A.scena) {
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * x, dpr * y);
      K.naPlatno(ctx, A.scena.prvky, { vyrez: [-x / k, -y / k, (sirka - x) / k, (vyska - y) / k], meritko: k, hotovo: kresli });
    }
    kresliMapku();
  }
  // vybraný pohled mapky: měřítko a posun světa do rámečku 170 × 110
  function mapkaMeritko() { const m = A.scena.meze, w = m.x1 - m.x0 || 1, h = m.y1 - m.y0 || 1, k = Math.min(158 / w, 98 / h); return { k, x: 85 - (m.x0 + w / 2) * k, y: 55 - (m.y0 + h / 2) * k }; }
  function kresliMapku() {
    const s = A.scena, { x, y, k } = A.pohled; let videt = !!(s && A.nast.mapka && A.nast.rezim !== 'fan' && A.pos.size > 1);
    if (videt) { const m = s.meze; videt = m.x0 * k + x < -2 || m.y0 * k + y < -2 || m.x1 * k + x > sirka + 2 || m.y1 * k + y > vyska + 2; }
    mapka.hidden = !videt; if (!videt) return;
    const q = mapkaMeritko(), b = barvy(); mctx.setTransform(dpr, 0, 0, dpr, 0, 0); mctx.clearRect(0, 0, 170, 110);
    for (const [id, p] of A.pos) { const g = A.R.get(id).gender; mctx.fillStyle = id === A.vybrany ? b.vyber : id === A.koren ? b.koren : g === 'male' ? b.muz : g === 'female' ? b.zena : b.jine; mctx.fillRect(p.x * q.k + q.x, p.y * q.k + q.y, Math.max(2, W * q.k), Math.max(1.5, A.H * q.k)); }
    mctx.strokeStyle = b.text; mctx.lineWidth = 1.2; mctx.strokeRect(-x / k * q.k + q.x, -y / k * q.k + q.y, sirka / k * q.k, vyska / k * q.k);
  }
  const meze01 = (v, a, b) => Math.max(a, Math.min(b, v));
  function zoom(f, sx = sirka / 2, sy = vyska / 2) {
    cancelAnimationFrame(animace); const p = A.pohled, k = meze01(p.k * f, 0.04, 4), g = k / p.k; p.x = sx - (sx - p.x) * g; p.y = sy - (sy - p.y) * g; p.k = k; kresli();
  }
  function jedNa(c) {
    cancelAnimationFrame(animace);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) { Object.assign(A.pohled, c); return kresli(); }
    const z = { ...A.pohled }, t0 = performance.now(), krok = t => { const u = Math.min(1, Math.max(0, (t - t0) / 260)), e = 1 - (1 - u) ** 3; for (const i of ['x', 'y', 'k']) A.pohled[i] = z[i] + (c[i] - z[i]) * e; kresliHned(); if (u < 1) animace = requestAnimationFrame(krok); };
    animace = requestAnimationFrame(krok);
  }
  A.cely = function () {
    if (!A.scena || !sirka) return;
    const m = A.scena.meze, w = m.x1 - m.x0 || 1, h = m.y1 - m.y0 || 1, k = meze01(Math.min((sirka - 50) / w, (vyska - 60) / h), 0.04, 1.25);
    cancelAnimationFrame(animace); Object.assign(A.pohled, { k, x: sirka / 2 - (m.x0 + w / 2) * k, y: vyska / 2 - (m.y0 + h / 2) * k }); kresli();
  };
  A.naOsobu = function (id) {
    if (A.nast.rezim === 'fan') return A.cely();
    const q = A.pos.get(id); if (!q) return; const k = meze01(A.pohled.k, 0.8, 1.6), dole = matchMedia('(max-width:900px)').matches && !$('plocha').classList.contains('bez-detailu') ? 0.25 : 0.5;
    jedNa({ k, x: sirka / 2 - (q.x + W / 2) * k, y: vyska * dole - (q.y + A.H / 2) * k });
  };
  // posune plátno, jen když osoba není vidět
  function ukaz(id) {
    const s = naObrazovce(id); if (!s) return; const k = A.pohled.k, dole = matchMedia('(max-width:900px)').matches && A.vybrany ? vyska * 0.48 : vyska;
    if (s[0] < 4 || s[1] < 4 || s[0] + W * k > sirka - 4 || s[1] + A.H * k > dole - 4 || k < 0.35) A.naOsobu(id);
  }

  /* ================= MYŠ A PRSTY ================= */
  const MRIZKA = 20, prsty = new Map(); let tah = null, stisk = 0;
  const svet = (x, y) => [(x - A.pohled.x) / A.pohled.k, (y - A.pohled.y) / A.pohled.k];
  const bod = e => { const r = platno.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function osobaPod(sx, sy) {
    if (!A.scena) return null; const [x, y] = svet(sx, sy);
    if (A.nast.rezim === 'fan') return K.vejirPod(A.scena, x, y);
    let v = null; for (const [id, q] of A.pos) if (x >= q.x && x <= q.x + W && y >= q.y && y <= q.y + A.H) v = id; return v;
  }
  platno.addEventListener('pointerdown', e => {
    zavriNabidky(); cancelAnimationFrame(animace); const [x, y] = bod(e); platno.focus({ preventScroll: true });
    if (e.button !== 0) return;
    try { platno.setPointerCapture(e.pointerId); } catch (x2) { /* uměle vyvolaná událost */ }
    prsty.set(e.pointerId, [x, y]); clearTimeout(stisk);
    if (prsty.size === 2) { if (tah && tah.karty && tah.hnul) dokonciKarty(); const [a, b] = [...prsty.values()]; tah = { stipnuti: Math.hypot(a[0] - b[0], a[1] - b[1]), s: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; return; }
    if (prsty.size > 2) return;
    const id = osobaPod(x, y), dotyk = e.pointerType === 'touch';
    tah = { id, x0: x, y0: y, x, y, hnul: false, dotyk, prah: dotyk ? 9 : 4 };
    if (id && A.nast.rezim === 'manual' && (!dotyk || id === A.vybrany)) {
      const s = new Set([id]); if (e.shiftKey) A.R.predci(id).forEach(q => s.add(q)); if (e.altKey) A.R.potomci(id).forEach(q => s.add(q));
      tah.karty = [...s].filter(q => A.pos.has(q)).map(q => ({ p: A.R.get(q), x: A.R.get(q).x, y: A.R.get(q).y }));
    }
    if (dotyk && id) stisk = setTimeout(() => { if (tah && !tah.hnul) { tah = null; nabidkaOsoby(id, e.clientX, e.clientY); } }, 550);
  });
  platno.addEventListener('pointermove', e => {
    const [x, y] = bod(e);
    if (!prsty.has(e.pointerId)) { if (e.pointerType !== 'touch') platno.classList.toggle('nad', !!osobaPod(x, y)); return; }
    prsty.set(e.pointerId, [x, y]); if (!tah) return;
    if (tah.stipnuti) {
      if (prsty.size < 2) return; const [a, b] = [...prsty.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), s = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      A.pohled.x += s[0] - tah.s[0]; A.pohled.y += s[1] - tah.s[1]; if (d > 5) zoom(d / tah.stipnuti, s[0], s[1]); tah.stipnuti = Math.max(5, d); tah.s = s; return;
    }
    if (!tah.hnul) { if (Math.hypot(x - tah.x0, y - tah.y0) < tah.prah) return; tah.hnul = true; clearTimeout(stisk); platno.classList.add('tahne'); if (tah.karty) tah.otisk = otisk(); }
    if (tah.karty) {
      let dx = (x - tah.x0) / A.pohled.k, dy = (y - tah.y0) / A.pohled.k; const h = tah.karty[0];
      if (A.nast.mrizka) { dx = Math.round((h.x + dx) / MRIZKA) * MRIZKA - h.x; dy = Math.round((h.y + dy) / MRIZKA) * MRIZKA - h.y; }
      for (const q of tah.karty) { q.p.x = Math.round(q.x + dx); q.p.y = Math.round(q.y + dy); A.pos.set(q.p.id, { x: q.p.x, y: q.p.y }); }
      prekresliScenu();
    } else { A.pohled.x += x - tah.x; A.pohled.y += y - tah.y; kresli(); }
    tah.x = x; tah.y = y;
  });
  function dokonciKarty() { if (tah.karty.some(q => q.p.x !== q.x || q.p.y !== q.y)) { zapamatuj(tah.otisk); uloz(); stavLisy(); } }
  function konec(e) {
    if (!prsty.delete(e.pointerId)) return; clearTimeout(stisk); platno.classList.remove('tahne');
    if (!tah) return;
    if (tah.stipnuti) { tah = null; if (prsty.size === 1) { const [x, y] = [...prsty.values()][0]; tah = { id: null, x0: x, y0: y, x, y, hnul: true, prah: 0 }; } return; }
    if (tah.hnul) { if (tah.karty) dokonciKarty(); } else if (e.type === 'pointerup') A.vyber(tah.id);
    tah = null;
  }
  platno.addEventListener('pointerup', konec); platno.addEventListener('pointercancel', konec);
  platno.addEventListener('dblclick', e => { const id = osobaPod(...bod(e)); if (id) A.prikaz('upravit', id); });
  platno.addEventListener('contextmenu', e => { e.preventDefault(); clearTimeout(stisk); const id = osobaPod(...bod(e)); if (id && !(tah && tah.hnul)) { tah = null; prsty.clear(); nabidkaOsoby(id, e.clientX, e.clientY); } });
  platno.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = bod(e), d = e.deltaY * (e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 300 : 1); zoom(Math.exp(-meze01(d, -240, 240) * (e.ctrlKey ? 0.006 : 0.0016)), x, y); }, { passive: false });
  const mapkaSkok = e => { const r = mapka.getBoundingClientRect(), q = mapkaMeritko(), k = A.pohled.k; A.pohled.x = sirka / 2 - (e.clientX - r.left - q.x) / q.k * k; A.pohled.y = vyska / 2 - (e.clientY - r.top - q.y) / q.k * k; kresli(); };
  mapka.addEventListener('pointerdown', e => { cancelAnimationFrame(animace); try { mapka.setPointerCapture(e.pointerId); } catch (x) { /* umělá událost */ } mapka.tahne = true; mapkaSkok(e); });
  mapka.addEventListener('pointermove', e => { if (mapka.tahne) mapkaSkok(e); });
  for (const u of ['pointerup', 'pointercancel']) mapka.addEventListener(u, () => { mapka.tahne = false; });

  /* ================= VÝBĚR, SEZNAM ================= */
  A.vyber = function (id, o) {
    A.vybrany = id && A.R.get(id) ? id : null; prekresliScenu(); vykresliDetail(); oznacSeznam(o);
    zmerPlatno(); if (A.vybrany && (uzke.matches || (o && o.ukaz))) ukaz(A.vybrany);
  };
  // „Novák Jan“, ale „Blanka z Valois“ – přídomek s malým písmenem na začátek nepatří
  A.obracene = p => (/^\p{Ll}/u.test(p.lastName) ? J.jmeno(p) : [p.lastName, p.firstName].filter(Boolean).join(' ') || J.jmeno(p));
  const holy = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const radkySeznamu = new Map();
  const FILTRY = { vse: () => true, male: p => p.gender === 'male', female: p => p.gender === 'female', zijici: p => J.nejspisZije(p), bezrodicu: p => !A.R.rodice(p.id).length, bezdat: p => !J.parsujDatum(p.birthDate) };
  const poradiJmen = new Intl.Collator('cs');
  A.serazeni = () => A.lide.slice().sort((a, b) => poradiJmen.compare(a.lastName || '\uffff', b.lastName || '\uffff') || poradiJmen.compare(a.firstName, b.firstName) || (J.rok(a.birthDate) || 9999) - (J.rok(b.birthDate) || 9999));
  function vykresliSeznam() {
    const slova = holy($('hledat').value).split(/\s+/).filter(Boolean), v = A.serazeni().filter(FILTRY[A.filtr]).filter(p => {
      if (!slova.length) return true;
      const t = holy([p.firstName, p.lastName, p.birthSurname, p.birthDate, J.datumHezky(p.birthDate), p.birthPlace, p.deathDate, J.datumHezky(p.deathDate), p.deathPlace, p.occupation, p.address, p.notes, p.sources].join(' ')); return slova.every(s => t.includes(s));
    });
    radkySeznamu.clear(); const f = document.createDocumentFragment();
    for (const p of v) {
      const r = el('button', { cls: 'radek', data: 1, on: { click: () => { A.vyber(p.id, { ukaz: true }); if (uzke.matches) seznamVidet(false); }, dblclick: () => A.prikaz('upravit', p.id) } },
        el('span', { cls: 'tecka ' + p.gender }), el('span', { cls: 'jm', text: (p.id === A.koren ? '★ ' : '') + A.obracene(p) }), el('span', { cls: 'let', text: J.leta(p) }));
      radkySeznamu.set(p.id, r); f.append(r);
    }
    $('polozky').replaceChildren(f); A.nalezeni = v.map(p => p.id);
    $('pocet').textContent = v.length === A.lide.length ? `Osob: ${v.length}` : `Nalezeno ${v.length} z ${A.lide.length}`;
    oznacSeznam();
  }
  function oznacSeznam() {
    for (const [id, r] of radkySeznamu) r.classList.toggle('vybrany', id === A.vybrany);
    const r = radkySeznamu.get(A.vybrany); if (r && $('seznam').offsetParent) r.scrollIntoView({ block: 'nearest' });
  }
  $('hledat').addEventListener('input', vykresliSeznam);
  $('hledat').addEventListener('keydown', e => { if (e.key === 'Enter' && A.nalezeni.length) { const i = A.nalezeni.indexOf(A.vybrany); A.vyber(A.nalezeni[(i + 1) % A.nalezeni.length], { ukaz: true }); } if (e.key === 'Escape') { if ($('hledat').value) { $('hledat').value = ''; vykresliSeznam(); } else platno.focus(); e.stopPropagation(); } });
  $('filtry').addEventListener('click', e => { const b = e.target.closest('[data-filtr]'); if (!b) return; A.filtr = b.dataset.filtr; $('filtry').querySelectorAll('.cip').forEach(c => c.setAttribute('aria-pressed', c === b)); vykresliSeznam(); });
  const uzke = matchMedia('(max-width:900px)');
  function seznamVidet(ano) { $('plocha').classList.toggle('bez-seznamu', !ano); $('tlSeznam').setAttribute('aria-pressed', ano); if (!uzke.matches) { A.nast.seznam = ano; ulozNast(); } zmerPlatno(); }

  /* ================= PANEL OSOBY ================= */
  const odkazNa = (id, pozn) => el('button', { cls: 'odkaz', on: { click: () => A.vyber(id, { ukaz: true }) } }, el('span', { cls: 'tecka ' + A.R.get(id).gender }), el('span', { data: 1, text: jm(id) }), pozn ? el('small', { text: pozn }) : el('small', { data: 1, text: J.leta(A.R.get(id)) }));
  // text s klikacími odkazy http(s), ostatní zůstane obyčejným textem
  function sOdkazy(t) { return String(t).split(/(https?:\/\/[^\s<>"]+)/).map((c, i) => (i % 2 ? el('a', { href: c, target: '_blank', rel: 'noopener noreferrer', text: c }) : c)); }
  A.vztahKeKoreni = function (id) {
    if (!A.koren || id === A.koren) return null; const v = J.vztah(A.R, id, A.koren);
    return v && v.text ? v.text.replace('pro B', 'pro výchozí osobu').replace('osoby B', 'výchozí osoby') : 'žádná známá příbuznost';
  };
  function vykresliDetail() {
    const id = A.vybrany, p = A.R.get(id), d = $('detail'); $('plocha').classList.toggle('bez-detailu', !p);
    if (!p) { d.replaceChildren(); return; }
    const R = A.R, s = J.sloty(R, id), dalsi = R.rodice(id).filter(x => x !== s.otec && x !== s.matka), tl = (t, pr, x, cls) => el('button', { cls: 'btn mini ' + (cls || ''), text: t, on: { click: () => A.prikaz(pr, id, x) } });
    const v = J.vek(p.birthDate, J.zemrel(p) ? p.deathDate : J.nejspisZije(p) ? J.dnesIso() : ''), vekT = v && v.let >= 0 && v.let < 125 ? (J.zemrel(p) ? `Dožitý věk: ${v.presne ? '' : '~'}${v.let}` : `Věk: ${v.presne ? '' : '~'}${v.let}`) : '';
    const zivot = [[J.datumHezky(p.birthDate), p.birthPlace], J.zemrel(p) ? [J.datumHezky(p.deathDate), p.deathPlace] : null];
    const radek = (n, h) => (h ? [el('dt', { text: n }), el('dd', { data: 1, text: h })] : []);
    const kus = (n, ...x) => { x = x.flat().filter(Boolean); return x.length ? [el('h3', { text: n }), ...x] : []; };
    const vz = A.vztahKeKoreni(id), sour = R.sourozenci(id), det = el('div', { cls: 'det' },
      el('div', { cls: 'det-hlava' }, A.fotky[id] ? el('img', { src: A.fotky[id], alt: '' }) : null,
        el('div', {}, el('h2', { data: 1, text: J.jmeno(p) }), p.birthSurname && p.birthSurname !== p.lastName ? el('div', { cls: 'pod' }, el('span', { text: p.gender === 'male' ? 'rozený' : 'rozená' }), ' ', el('span', { data: 1, text: p.birthSurname })) : null,
          zivot.map((z, i) => (z && (z[0] || z[1] || i) ? el('div', { cls: 'pod', data: 1, text: (i ? '† ' : '* ') + [z[0], z[1]].filter(Boolean).join(', ') }) : null)), vekT ? el('div', { cls: 'pod', text: vekT }) : null),
        el('button', { cls: 'zavri', title: 'Zavřít panel (Esc)', 'aria-label': 'Zavřít panel', text: '✕', on: { click: () => A.vyber(null) } })),
      id === A.koren ? el('div', { cls: 'vztah', text: '★ Výchozí osoba rodokmenu' }) : el('div', { cls: 'vztah' }, el('span', { data: 1, text: '★ ' + jm(A.koren) + ' – ' }), el('b', { text: vz })),
      el('div', { cls: 'akce' }, tl('✏️ Upravit', 'upravit', 0, 'primary'), id !== A.koren ? tl('★ Výchozí', 'koren') : null, tl('🔗 Příbuznost', 'pribuznost'), tl('🗑️ Smazat', 'smazat', 0, 'danger')),
      kus('Rodiče', s.otec ? odkazNa(s.otec) : null, s.matka ? odkazNa(s.matka) : null, dalsi.map(x => odkazNa(x)), el('div', { cls: 'akce' }, !s.otec ? tl('➕ Otec', 'pridat', 'otec') : null, !s.matka ? tl('➕ Matka', 'pridat', 'matka') : null)),
      kus('Partneři', R.partneriVse(id).map(x => { const w = R.svatba(id, x), t = w && [J.datumHezky(w.date), w.place].filter(Boolean).join(', '); return [odkazNa(x), t ? el('div', { cls: 'pod', style: 'font-size:.78rem;color:var(--text-muted);padding:0 5px 4px 21px', data: 1, text: '⚭ ' + t }) : null]; }).flat(), el('div', { cls: 'akce' }, tl('➕ Partner', 'pridat', 'partner'))),
      kus('Děti', R.deti(id).map(x => odkazNa(x)), el('div', { cls: 'akce' }, tl('➕ Syn', 'pridat', 'syn'), tl('➕ Dcera', 'pridat', 'dcera'))),
      kus('Sourozenci', sour.map(x => odkazNa(x.id, x.vlastni || x.nejasne ? '' : 'nevlastní')), R.rodice(id).length ? el('div', { cls: 'akce' }, tl('➕ Bratr', 'pridat', 'bratr'), tl('➕ Sestra', 'pridat', 'sestra')) : null),
      p.occupation || p.address ? kus('Údaje', el('dl', { cls: 'udaje' }, radek('Povolání', p.occupation), radek('Bydliště', p.address))) : null,
      p.notes ? kus('Poznámky', el('div', { cls: 'pozn', data: 1 }, sOdkazy(p.notes))) : null,
      p.sources ? kus('Zdroje', el('div', { cls: 'pozn', data: 1 }, sOdkazy(p.sources))) : null);
    const byl = d.dataset.kdo === id ? d.scrollTop : 0; d.replaceChildren(det); d.dataset.kdo = id; d.scrollTop = byl;
  }

  /* ================= PŘÍKAZY, NABÍDKY, KLÁVESY ================= */
  function zavriNabidky() { document.querySelectorAll('.nabidka:not([hidden])').forEach(n => { n.hidden = true; }); document.querySelectorAll('[data-nabidka][aria-expanded="true"]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
  A.zavriNabidky = zavriNabidky;
  function umisti(n, x, y) { n.hidden = false; n.style.left = Math.max(6, Math.min(x, innerWidth - n.offsetWidth - 6)) + 'px'; n.style.top = Math.max(6, Math.min(y, innerHeight - n.offsetHeight - 6)) + 'px'; }
  A.prikaz = (id, ...a) => { zavriNabidky(); const p = A.prikazy[id]; if (p) return p(...a); };
  function nabidkaOsoby(id, x, y) {
    zavriNabidky(); A.vyber(id); const n = $('nabOsoba'), s = J.sloty(A.R, id), t = (tx, pr, a, cls) => el('button', { cls: 'tl ' + (cls || ''), text: tx, on: { click: e => { e.stopPropagation(); A.prikaz(pr, id, a); } } });
    n.replaceChildren(...[el('div', { cls: 'titulek', data: 1, text: jm(id) }), t('✏️ Upravit', 'upravit'), id !== A.koren ? t('★ Nastavit jako výchozí osobu', 'koren') : null, el('hr'), !s.otec ? t('➕ Otec', 'pridat', 'otec') : null, !s.matka ? t('➕ Matka', 'pridat', 'matka') : null, t('➕ Partner', 'pridat', 'partner'), t('➕ Syn', 'pridat', 'syn'), t('➕ Dcera', 'pridat', 'dcera'), el('hr'), t('🔗 Příbuznost…', 'pribuznost'), t('🗑️ Smazat osobu', 'smazat', 0, 'nebezpeci')].filter(Boolean));
    umisti(n, x, y);
  }
  document.querySelectorAll('[data-nabidka]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); const n = $(b.dataset.nabidka), bylo = !n.hidden; zavriNabidky(); if (bylo) return; b.setAttribute('aria-expanded', 'true'); const r = b.getBoundingClientRect(); umisti(n, r.left, r.bottom + 4); }));
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-prikaz],[data-rezim],[data-nast],[data-datumy],[data-zavri]');
    if (b && !b.disabled) {
      if (b.dataset.prikaz) return A.prikaz(b.dataset.prikaz);
      if (b.dataset.rezim) return A.nastavRezim(b.dataset.rezim);
      if ('zavri' in b.dataset) { const o = b.closest('dialog'); return o && o.dispatchEvent(new Event('cancel', { cancelable: true })) && o.close(); }
      if (b.dataset.nast) A.nast[b.dataset.nast] = !A.nast[b.dataset.nast]; else A.nast.datumy = b.dataset.datumy;
      ulozNast(); A.obnov(); return;                              // nabídka zůstane otevřená, ať jde zaškrtnout víc věcí
    }
    if (!e.target.closest('.nabidka')) zavriNabidky();
  });
  addEventListener('resize', zavriNabidky);
  A.nastavRezim = function (r) { if (!REZIMY.includes(r)) return; const jiny = A.nast.rezim !== r; A.nast.rezim = r; ulozNast(); A.obnov({ cely: jiny }); };
  $('rozsah').addEventListener('change', e => { A.nast.rozsah = e.target.value; ulozNast(); A.obnov({ cely: true }); });
  function stavLisy() {
    const n = A.nast, je = A.lide.length > 0;
    document.querySelectorAll('[data-rezim]').forEach(b => b.setAttribute('aria-pressed', b.dataset.rezim === n.rezim));
    document.querySelectorAll('[data-nast]').forEach(b => b.setAttribute('aria-pressed', !!n[b.dataset.nast]));
    document.querySelectorAll('[data-datumy]').forEach(b => b.setAttribute('aria-pressed', b.dataset.datumy === n.datumy));
    $('rozsah').value = n.rozsah; $('rozsah').disabled = !je || n.rezim === 'butterfly' || n.rezim === 'fan';
    $('tlZpet').disabled = !A.zpet.length; $('tlVpred').disabled = !A.vpred.length; $('prazdno').hidden = je;
    for (const p of ['zaloha', 'gedcom', 'csv', 'smazVse', 'tisk', 'png', 'svg', 'kniha', 'prevzit', 'pribuznost', 'kontrola', 'statistiky', 'cely', 'naKoren']) document.querySelectorAll(`[data-prikaz="${p}"]`).forEach(b => { b.disabled = !je; });
    const vid = n.rezim === 'fan' && A.scena ? A.scena.oblasti.length : A.pos.size; $('stitek').hidden = !je || vid >= A.lide.length; $('stitek').textContent = `Zobrazeno ${vid} z ${A.lide.length} osob`;
  }

  // volné místo pro novou osobu v ručním rozložení
  A.volneMisto = function (x, y, krome) {
    const kolize = () => A.lide.find(p => p.id !== krome && Math.abs(p.x - x) < W + 12 && Math.abs(p.y - y) < A.H + 10);
    for (let i = 0, k; i < 2000 && (k = kolize()); i++) x = k.x + W + 26; return { x: Math.round(x), y: Math.round(y) };
  };
  A.stred = () => { const [x, y] = svet(sirka / 2, vyska / 2); return A.volneMisto(x - W / 2, y - A.H / 2); };

  async function smaz(id) {
    const p = A.R.get(id); if (!p) return false;
    const vazeb = A.R.rodice(id).length + A.R.partneri(id).length + A.R.deti(id).length;
    if (!await Dialog.potvrd(`${T('Smazat osobu')} ${J.jmeno(p)}?` + (vazeb ? '\n' + T('Její příbuzní v rodokmenu zůstanou, jen ztratí tuto vazbu.') : ''), { ok: 'Smazat' })) return false;
    A.zmen(() => { A.lide = A.lide.filter(q => q.id !== id); for (const q of A.lide) { q.parents = q.parents.filter(x => x !== id); q.partners = q.partners.filter(x => x !== id); delete q.marriages[id]; } delete A.fotky[id]; if (A.vybrany === id) A.vybrany = null; });
    Dialog.info('Osoba je smazaná, zpět ji vrátí ↶.'); return true;
  }
  const T = A.T = s => (window.I18N && I18N.t ? I18N.t(s) : s);
  Object.assign(A.prikazy, {
    zpet: () => vrat(A.zpet, A.vpred), vpred: () => vrat(A.vpred, A.zpet),
    seznam: () => { seznamVidet($('plocha').classList.contains('bez-seznamu')); },
    hledat: () => { seznamVidet(true); $('hledat').focus(); $('hledat').select(); },
    priblizit: () => zoom(1.25), oddalit: () => zoom(0.8), cely: () => A.cely(),
    naKoren: () => { A.vyber(A.koren); A.naOsobu(A.koren); },
    koren: id => { A.zmen(() => { A.koren = id; }); if (A.nast.rezim === 'fan' || A.nast.rezim === 'butterfly' || A.nast.rozsah !== 'vse') A.cely(); },
    smazat: id => smaz(id || A.vybrany),
    prevzit: async () => {
      if (A.nast.rezim === 'manual' && !await Dialog.potvrd('Rozmístit karty podle stromu? Současné ruční rozmístění se nahradí, vrátit ho půjde tlačítkem ↶.', { ok: 'Rozmístit' })) return;
      A.zmen(() => { const r = J.rozlozStrom(A.R, new Set(A.R.mapa.keys()), A.koren, W, A.H).pos; for (const p of A.lide) { const q = r.get(p.id); if (q) { p.x = Math.round(q.x); p.y = Math.round(q.y); } } });
      A.nastavRezim('manual'); A.cely();
    },
    smazVse: async () => {
      if (!A.lide.length || !await Dialog.potvrd('Smazat celý rodokmen včetně fotek? Než okno zavřete, půjde to ještě vrátit tlačítkem ↶.', { ok: 'Smazat vše' })) return;
      A.zmen(() => { A.lide = []; A.koren = A.vybrany = null; A.fotky = {}; });
    }
  });

  function krokPoRodine(k) {
    const R = A.R, id = A.vybrany; if (!id) return A.koren;
    if (k === 'ArrowUp') { const s = J.sloty(R, id); return s.otec || s.matka; }
    if (k === 'ArrowDown') return R.deti(id)[0];
    const sm = k === 'ArrowLeft' ? -1 : 1, p = A.pos.get(id); if (!p) return null;
    let nej = null, d = Infinity; for (const [x, q] of A.pos) { const dx = (q.x - p.x) * sm; if (x !== id && dx > 0 && Math.abs(q.y - p.y) < A.H && dx < d) { d = dx; nej = x; } } return nej;
  }
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    const c = e.ctrlKey || e.metaKey, vPoli = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || e.target.isContentEditable, p = (n, ...a) => { e.preventDefault(); A.prikaz(n, ...a); };
    if (e.key === 'Escape') { if (document.querySelector('.nabidka:not([hidden])')) return zavriNabidky(); if (uzke.matches && !$('plocha').classList.contains('bez-seznamu')) return seznamVidet(false); return A.vyber(null); }
    if (c && !e.altKey) { const z = e.key.toLowerCase(); if (vPoli && 'zy'.includes(z)) return; const m = { z: e.shiftKey ? 'vpred' : 'zpet', y: 'vpred', s: 'zaloha', o: 'otevrit', f: 'hledat', p: 'tisk' }[z]; if (m && (A.lide.length || !['zaloha', 'tisk'].includes(m))) p(m); return; }
    if (vPoli || e.altKey) return;
    if (/^Arrow/.test(e.key)) { if (e.target.closest('.nabidka')) return; e.preventDefault(); const id = krokPoRodine(e.key); if (id) A.vyber(id, { ukaz: true }); return; }
    if (e.key === 'Enter' || e.key === ' ') { if (e.target === platno || e.target === document.body) { if (A.vybrany && e.key === 'Enter') p('upravit', A.vybrany); } return; }
    if (e.key === 'Delete' && A.vybrany) return p('smazat', A.vybrany);
    const m = { n: 'nova', f: 'cely', '/': 'hledat', '?': 'napoveda', '+': 'priblizit', '=': 'priblizit', '-': 'oddalit', Home: 'naKoren', F1: 'napoveda' }[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (m && (A.lide.length || m === 'nova' || m === 'napoveda')) p(m);
  });

  /* ================= START ================= */
  function nactiData() {
    const syrova = cti(K_LIDE); if (!syrova) return [];
    try { return J.normalizuj(JSON.parse(syrova)); } catch (e) {
      try { localStorage.setItem('webapp_heritage_poskozene', syrova); } catch (x) { /* není kam */ }
      setTimeout(() => Dialog.chyba('Uložený rodokmen je poškozený a nejde přečíst. Kopie zůstala v úložišti prohlížeče; načtěte poslední zálohu.'), 300); return [];
    }
  }
  // první spuštění nové verze: převzít nastavení a rozmístění karet z té staré
  function prevedStare() {
    const rez = cti('heritage_view_mode'), vz = ctiJson('heritage_view_settings'), poz = ctiJson('heritage_layout_positions') || {};
    if (A.lide.length) A.nast.rezim = REZIMY.includes(rez) ? rez : 'manual';
    if (vz && vz.showDates === false) A.nast.datumy = 'ne';
    if (cti('heritage_snap') === 'false') A.nast.mrizka = false;
    for (const p of A.lide) { const q = (poz.manual || {})[p.id] || (rez === 'auto' && (poz.auto || {})[p.id]); if (q && Number.isFinite(q.x) && Number.isFinite(q.y)) { p.x = q.x; p.y = q.y; } }
    // karty na jedné hromadě (např. po starém importu) ručně rozmístit nejdou – začít stromem
    if (A.nast.rezim === 'manual' && A.lide.length > 1 && new Set(A.lide.map(p => p.x + ',' + p.y)).size < A.lide.length * 0.7) A.nast.rezim = 'auto';
  }
  A.lide = nactiData(); A.koren = cti(K_KOREN) || null;
  const nast = ctiJson(K_NAST); if (nast && typeof nast === 'object') Object.assign(A.nast, nast); else { prevedStare(); ulozNast(); }
  if (!REZIMY.includes(A.nast.rezim)) A.nast.rezim = 'auto';
  if (uzke.matches || !A.nast.seznam) { $('plocha').classList.add('bez-seznamu'); $('tlSeznam').setAttribute('aria-pressed', 'false'); }
  // celý strom by byl na telefonu nečitelný, tam začít u výchozí osoby
  function prvniPohled() { const q = A.pos.get(A.koren); if (!q || A.pohled.k > 0.4 || A.nast.rezim === 'fan') return; const k = uzke.matches ? 0.8 : 0.6; Object.assign(A.pohled, { k, x: sirka / 2 - (q.x + W / 2) * k, y: vyska / 2 - (q.y + A.H / 2) * k }); kresli(); }
  A.start = async function () {
    zmerPlatno(); A.obnov({ cely: true }); prvniPohled();
    ulozeneFotky = await nactiFotky(); A.fotky = {};
    for (const [k, v] of Object.entries(ulozeneFotky)) if (A.R.get(k)) A.fotky[k] = v;
    if (Object.keys(A.fotky).length) { A.obnov({ cely: true }); prvniPohled(); }
    if (A.lide.length) ulozFotky();                              // fotky smazaných osob uklidit
  };
  new ResizeObserver(zmerPlatno).observe($('platnoObal'));
  addEventListener('resize', zmerPlatno);
  new MutationObserver(() => { prekresliScenu(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-paleta'] });
  // rodokmen změněný v jiném okně prohlížeče
  addEventListener('storage', async e => {
    if (e.key !== K_LIDE && e.key !== null) return;
    A.lide = nactiData(); A.koren = cti(K_KOREN) || null; A.zpet.length = A.vpred.length = 0; ulozeneFotky = await nactiFotky(); A.fotky = { ...ulozeneFotky }; A.obnov();
    if (!document.hidden) Dialog.info('Rodokmen se změnil v jiném okně, tady je teď nová podoba.');
  });
})();
