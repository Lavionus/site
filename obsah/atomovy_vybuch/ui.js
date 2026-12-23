// Simulátor atomového výbuchu – rozhraní (výpočty: jadro.js, spad ve větru a dešti: spad.js, pohled z boku: bok.js)
(function () {
  const $ = id => document.getElementById(id), $$ = s => [...document.querySelectorAll(s)], A = ATOM;
  const T = (s, p) => (window.I18N && I18N.t ? I18N.t(s, p) : p ? s.replace(/\{(\w+)\}/g, (_, k) => p[k]) : s);
  const jaz = () => document.documentElement.lang || 'cs';
  const cis = (x, d = 0) => x.toLocaleString(jaz(), { maximumFractionDigits: d });
  const cis2 = x => x >= 100 ? cis(+x.toPrecision(3)) : cis(+x.toPrecision(2), 6);
  const km = x => x <= 0 ? '–' : x < .995 ? cis(+(x * 1000).toPrecision(2)) + ' m' : cis(x, x < 20 ? 1 : 0) + ' km';
  const mocn = W => W >= 1000 ? cis2(W / 1000) + ' Mt' : W < 1 ? cis2(W * 1000) + ' t' : cis2(W) + ' kt';
  const cas = s => s < 1 ? cis(s, 2) + ' s' : s < 90 ? cis(s, s < 10 ? 1 : 0) + ' s' : cis(s / 60, s < 600 ? 1 : 0) + ' min';
  const hod = h => h < 1 ? Math.round(h * 60) + ' min' : cis(h, h < 10 ? 1 : 0) + ' h';
  const davka = g => g >= 100 ? T('přes 100 Gy') : g < 0.001 ? T('méně než 1 mGy') : g < 0.1 ? cis2(g * 1000) + ' mGy' : cis2(g) + ' Gy';
  const el = (tag, vl, ...deti) => { const e = Object.assign(document.createElement(tag), vl || {}); e.append(...deti.filter(x => x != null)); return e; };
  const procent = x => x > 0 && x < .01 ? T('méně než 1 %') : cis(x * 100) + ' %';
  const plocha = x => x < 1 ? cis2(x) + ' km²' : cis(+x.toPrecision(2)) + ' km²';
  const SMERY = ['severu', 'severovýchodu', 'východu', 'jihovýchodu', 'jihu', 'jihozápadu', 'západu', 'severozápadu'];

  const KLIC = 'webapp_atomovy_vybuch';
  let d;
  let t = 600, hod_ = 12, osa = 'vybuch', bezi = false, snimek = 0, posl = 0, zal = 'mapa';          // t = sekundy na ose výbuchu, hod_ = hodiny na ose spadu
  function zOdkazu() {
    const q = new URLSearchParams(location.hash.slice(1)); if (!q.has('w')) return null;
    const bod = s => { const [lat, lon] = (s || '').split(',').map(Number); return { lat, lon }; };
    return { W: +q.get('w'), typ: q.get('v'), nula: bod(q.get('n')), bod: q.has('b') ? bod(q.get('b')) : null, vitr: +(q.get('vitr') || 25), smer: +(q.get('smer') || 270),
      dest: q.has('dest') ? (([mm, od, trva]) => ({ mm, od, trva }))(q.get('dest').split(',').map(Number)) : null, poc: q.get('poc'), kdy: q.get('kdy') };
  }
  try { d = A.ocisti(zOdkazu() || JSON.parse(localStorage.getItem(KLIC))); } catch (e) { d = A.ocisti(null); }
  /* odkaz se použije jednou; dál platí uložené nastavení, jinak by obnovení stránky zahodilo změny */
  if (location.hash.includes('w=')) history.replaceState(null, '', location.pathname + location.search);
  addEventListener('hashchange', () => { if (zOdkazu()) location.reload(); });
  let ulozeni = 0;
  const uloz = () => { clearTimeout(ulozeni); ulozeni = setTimeout(() => { try { localStorage.setItem(KLIC, JSON.stringify(d)); } catch (e) { /* plné úložiště – nastavení se jen nezapamatuje */ } }, 200); };

  /* ---------- mapa ---------- */
  const mapa = L.map('mapa', { worldCopyJump: true, zoomSnap: 0.5 });
  const OSM = '© přispěvatelé <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  const zaloha = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Podklad © Esri a dodavatelé' });
  const zaklad = L.tileLayer('https://{s}.tile.openstreetmap.de/{z}/{x}/{y}.png', { maxZoom: 18, attribution: OSM + ', openstreetmap.de' });
  let chyb = 0, nacteno = 0;
  zaklad.on('tileload', () => nacteno++).on('tileerror', () => { if (++chyb >= 6 && !nacteno && mapa.hasLayer(zaklad)) { mapa.removeLayer(zaklad); zaloha.addTo(mapa); } });
  zaklad.addTo(mapa);
  L.control.layers({ [T('Základní mapa')]: zaklad, [T('Topografická mapa')]: zaloha, [T('Letecké snímky')]: L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 18, attribution: 'Snímky © Esri, Maxar, Earthstar Geographics' }) }).addTo(mapa);
  L.control.scale({ imperial: false }).addTo(mapa);
  const ll = b => [b.lat, b.lon], ikona = z => L.divIcon({ className: 'znacka', html: z, iconSize: [30, 30], iconAnchor: [15, 15] });
  mapa.setView(ll(d.nula), 12);
  const vrstva = L.layerGroup().addTo(mapa);
  const nula = L.marker(ll(d.nula), { draggable: true, icon: ikona('☢️'), title: T('Místo výbuchu – lze přetáhnout'), zIndexOffset: 500 }).addTo(mapa);
  let bod = null, vybiram = false;
  const vlna = L.circle(ll(d.nula), { radius: 1, color: '#fff', weight: 4, opacity: .9, fill: false, interactive: false });
  nula.on('drag', () => { const p = nula.getLatLng().wrap(); d.nula = { lat: p.lat, lon: p.lng }; prekresli(); }).on('dragend', () => { uloz(); hlidejPocasi(); });
  function nastavBod(b) {
    d.bod = b;
    if (!b) { if (bod) bod.remove(); bod = null; }
    else if (bod) bod.setLatLng(ll(b));
    else { bod = L.marker(ll(b), { draggable: true, icon: ikona('📍'), title: T('Sledované místo – lze přetáhnout'), zIndexOffset: 600 }).addTo(mapa); bod.on('drag', () => { const p = bod.getLatLng().wrap(); d.bod = { lat: p.lat, lon: p.lng }; kresliMisto(); }).on('dragend', uloz); }
    $('zrusBod').hidden = !b; kresliMisto(); uloz();
  }
  function rezimBod(z) { vybiram = z; $('zvolBod').setAttribute('aria-pressed', z); $('mapa').classList.toggle('vyber', z); if (z) { zalozka('mapa'); Dialog.info('Klepněte do mapy na místo, které vás zajímá.'); } }
  $('zvolBod').onclick = () => rezimBod(!vybiram);
  $('zrusBod').onclick = () => nastavBod(null);
  mapa.on('click', e => {
    const p = e.latlng.wrap(), b = { lat: p.lat, lon: p.lng };
    if (vybiram) { rezimBod(false); nastavBod(b); } else presun(b);
  });
  function presun(b, zoom) { d.nula = b; nula.setLatLng(ll(b)); prekresli(); uloz(); if (zoom) zabal(); hlidejPocasi(); }
  /* výřez podle největšího zapnutého kruhu, při sledování spadu i podle zasažené oblasti */
  function zabal() {
    if (!mapa.getSize().x) return;
    const r = Math.max(.3, ...A.KRUHY.filter(k => d.kruhy.includes(k.id)).map(k => k.r(d.W, d.typ, dohled()))), o = L.latLng(ll(d.nula)).toBounds(r * 2100);
    if (osa === 'spad') for (const m of SPAD.veVzduchu(simulace(), 8)) if (m.z > 1) o.extend([m.lat, m.lon]);     // i kam doletí mrak za 8 hodin
    if (osa === 'spad') for (const x of SPAD.rozsah(simulace(), 'ref', 0, [.03], 61)) if (x.box) o.extend([[x.box[0], x.box[1]], [x.box[2], x.box[3]]]);
    mapa.fitBounds(o, { animate: false });
  }

  /* ---------- počasí ---------- */
  const DESTE = [[0, 'neprší'], [.5, 'mrholení'], [2, 'slabý déšť'], [5, 'déšť'], [10, 'silný déšť'], [20, 'liják']];
  let ziva = null, stavPoc = '', dotazC = 0, sim = null, simKlic = '';                              // ziva = { klic, data, nula, kdy }
  const pocasi = () => d.poc === 'skutecne' && ziva ? ziva.data : SPAD.rucni(d.vitr, d.smer, d.dest);
  function simulace() {
    const k = JSON.stringify([d.W, d.typ, d.nula, d.poc === 'skutecne' && ziva ? ziva.klic : [d.vitr, d.smer, d.dest]]);
    if (k !== simKlic) { sim = SPAD.simuluj(d.W, d.typ, d.nula, pocasi()); simKlic = k; }
    return sim;
  }
  const kdy = () => d.kdy ? new Date(d.kdy) : new Date();
  const odkud = ([x, y]) => T(SMERY[Math.round(((Math.atan2(-x, -y) * 180 / Math.PI + 360) % 360) / 45) % 8]);
  async function nactiPocasi() {
    if (d.poc !== 'skutecne') return;
    const moje = ++dotazC, n = { ...d.nula }, k = kdy(), dny = (k - Date.now()) / 864e5;
    if (dny > 11 || dny < -60) { ziva = null; stavPoc = T('Počasí je k dispozici jen od 60 dnů zpátky do 11 dnů dopředu. Zatím se počítá s ručním nastavením.'); return prekresli(); }
    ziva = null; stavPoc = T('Načítám vítr a srážky…'); kresliPocasi();
    try {
      const q = SPAD.dotaz(n, k), o = await fetch(q.url); if (!o.ok) throw new Error(o.status);
      const data = SPAD.zOpenMeteo(await o.json(), q, k); if (moje !== dotazC) return;
      ziva = { klic: moje, data, nula: n, kdy: k }; stavPoc = '';
    } catch (er) { if (moje !== dotazC) return; ziva = null; stavPoc = T('Skutečné počasí se nepodařilo načíst. Zatím se počítá s ručním nastavením.'); }
    prekresli(); if (osa === 'spad') zabal();
  }
  /* po přesunu výbuchu dál od středu načtené oblasti se počasí stáhne znovu */
  function hlidejPocasi() { if (d.poc === 'skutecne' && (!ziva || L.latLng(ll(ziva.nula)).distanceTo(ll(d.nula)) > 25000)) nactiPocasi(); }
  const dohled = () => pocasi().dohled(d.nula.lat, d.nula.lon, 0);
  /* vítr unáší vzduch, kterým se tlaková vlna šíří: střed kruhu se posune o vítr × doba letu vlny */
  function stredVlny(s) { const [x, y] = pocasi().vitr(d.nula.lat, d.nula.lon, .3, 0); return [d.nula.lat + y * s / 3600 / 111.2, d.nula.lon + x * s / 3600 / (111.2 * Math.max(.05, Math.cos(d.nula.lat * Math.PI / 180)))]; }
  function kresliPocasi() {
    $$('#poc button').forEach(b => b.setAttribute('aria-pressed', b.dataset.poc === d.poc));
    $('pocRucni').hidden = d.poc !== 'rucni'; $('pocSkutecne').hidden = d.poc !== 'skutecne'; $('pocMapa').checked = d.pocMapa;
    $('vitr').value = d.vitr; $('vitrText').textContent = d.vitr + ' km/h'; $('smer').value = d.smer;
    const s = el('span', { className: 'sipka', textContent: '↓' }); s.style.transform = `rotate(${d.smer}deg)`; $('smerText').replaceChildren(T(SMERY[Math.round(d.smer / 45) % 8]), s);
    const i = DESTE.reduce((n, x, j) => (Math.abs(x[0] - d.dest.mm) < Math.abs(DESTE[n][0] - d.dest.mm) ? j : n), 0);
    $('dest').value = i; $('destText').textContent = T(DESTE[i][1]) + (d.dest.mm ? ', ' + cis(d.dest.mm, 1) + ' mm/h' : '');
    $('destCas').hidden = !d.dest.mm; $('destOd').value = d.dest.od; $('destOdText').textContent = d.dest.od + ' h'; $('destTrva').value = d.dest.trva; $('destTrvaText').textContent = d.dest.trva + ' h';
    const k = kdy(); $('kdy').value = new Date(k - k.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    if (d.poc !== 'skutecne') return;
    if (!ziva) { $('pocStav').textContent = stavPoc; return; }
    const v = z => { const w = ziva.data.vitr(d.nula.lat, d.nula.lon, z, 0); return [cis(Math.hypot(...w)), odkud(w)]; }, h = A.hrib(d.W), zh = Math.min(20, (h.spodek + h.vrch) / 2), a = v(.01), b = v(zh);
    let dest = null; for (let x = 0; x <= SPAD.MAX_H && dest === null; x++) if (ziva.data.dest(d.nula.lat, d.nula.lon, x) > 0) dest = x;
    $('pocStav').textContent = T('Při výbuchu vane u země {a} km/h od {b}, ve výšce mraku ({z}) {c} km/h od {e}.', { a: a[0], b: a[1], z: km(zh), c: b[0], e: b[1] }) + ' ' + (dest === null ? T('V místě výbuchu tři dny nezaprší.') : dest === 0 ? T('V místě výbuchu prší.') : T('V místě výbuchu začne pršet asi za {h} h.', { h: dest }));
  }

  /* ---------- spad v mapě: plátno pod kruhy ---------- */
  const BARVY = ['#f4d64e', '#f0a030', '#dc5a24', '#ab1c30', '#560d3a'];
  const PASY = {
    ref: [[10, 4, ''], [1, 3, ''], [.1, 2, '']],
    prikon: [[10, 4, 'Smrtelná dávka venku za necelou hodinu.'], [1, 3, 'Smrtelná dávka venku za několik hodin.'], [.1, 2, 'Nebezpečná oblast: ven jen kvůli záchraně života.'], [.01, 1, 'Zůstat v úkrytu, ven jen na chvíli.'], [.001, 0, 'Zvýšené záření, pobyt venku omezit.']],
    davka: [[8, 4, 'Téměř jistá smrt i s léčbou.'], [4, 3, 'Bez léčby zemře asi polovina lidí.'], [1, 2, 'Nemoc z ozáření: zvracení, slabost, méně krvinek.'], [.1, 1, 'Bez příznaků, vyšší riziko rakoviny.'], [.01, 0, 'Bez příznaků, srovnatelné s několika vyšetřeními na CT.']],
  };
  const vel = () => osa === 'spad' ? d.velicina : 'ref';
  mapa.createPane('spad').style.zIndex = 350;
  /* Vrstvy zdola: déšť, spad, mrak, šipky, štítek. Déšť, spad a mrak jsou malá plátna (buňka = BUN px) a zvětšuje je prohlížeč,
     při přehrávání se tak každý snímek přepočítá jen mrak; spad, déšť a šipky se mění pomalu a stačí jim to občas. */
  const BUN = 3, KD = 24, vr = {};
  for (const j of ['dest', 'spad', 'mrak', 'sipky']) vr[j] = L.DomUtil.create('canvas', 'v-' + j, mapa.getPane('spad'));
  const stitek = L.DomUtil.create('div', 'mrak-stitek', mapa.getPane('spad')); stitek.dataset.i18n = 'ne';
  let cena = 0, cenaSpad = 0, spadKdy = 0, pocKdy = 0, V = null;                                    // V = pohled: velikost, počátek a měřítko výřezu
  const barva = (h, a) => { const n = i => parseInt(h.slice(i, i + 2), 16); return (Math.round(a * 255) << 24 | n(5) << 16 | n(3) << 8 | n(1)) >>> 0; };      // pixel ImageData (ABGR)
  const SEDE = Array.from({ length: 64 }, (_, i) => barva('#343044', Math.min(.8, .38 + .42 * Math.sqrt(i / 63)))), LEM = barva('#ffffff', .9);
  const MODRE = Array.from({ length: 64 }, (_, i) => barva('#1e6eeb', Math.min(.4, .1 + .08 * Math.log2(1 + i / 2))));                                      // po 0,5 mm/h
  function rozmer(c, w, h, sirka, vyska) { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; c.style.width = sirka + 'px'; c.style.height = vyska + 'px'; } }
  function pixely(c, w, h, bun) {
    rozmer(c, w, h, w * bun, h * bun); const x = c.getContext('2d');
    if (!c.obr || c.obr.width !== w || c.obr.height !== h) { c.obr = x.createImageData(w, h); c.px = new Uint32Array(c.obr.data.buffer); }
    c.px.fill(0); return { px: c.px, hotovo: () => x.putImageData(c.obr, 0, 0) };
  }
  function pohled() {
    const v = mapa.getSize(); if (!v.x || !v.y) return V = null;
    const w = Math.ceil(v.x / BUN), n = Math.ceil(v.y / BUN), M = 256 * 2 ** mapa.getZoom(), o = mapa.project(mapa.containerPointToLatLng([0, 0])), RAD = Math.PI / 180;
    const px = (lat, lon) => [(lon + 180) / 360 * M - o.x, (.5 - Math.log(Math.tan(Math.PI / 4 + lat * RAD / 2)) / (2 * Math.PI)) * M - o.y], mer = lat => M / (40030 * Math.cos(lat * RAD));
    const nula0 = mapa.containerPointToLayerPoint([0, 0]);
    for (const j of ['spad', 'mrak', 'sipky']) L.DomUtil.setPosition(vr[j], nula0);
    L.DomUtil.setPosition(vr.dest, nula0.subtract([KD / 2, KD / 2]));
    return V = { v, w, n, px, mer, nula0, naMriz: (lat, lon) => { const p = px(lat, lon); return [p[0] / BUN - .5, p[1] / BUN - .5, mer(lat) / BUN]; } };
  }
  /* hned = všechno teď a s novým výřezem; jinak jen to, co je potřeba pro další snímek */
  function kresliSpad(hned = true) {
    if (zal !== 'mapa' || !(hned || !V ? pohled() : V)) return;
    const zac = performance.now(), S = simulace(), h = osa === 'spad' ? hod_ : 0;
    if (hned) mapa.getPane('spad').style.visibility = '';
    if (hned || d.pocMapa && zac - pocKdy > 250) { kresliVitrDest(h); pocKdy = performance.now(); }
    else if (zac - spadKdy > Math.max(45, 7 * cenaSpad)) { kresliPrach(S, h); spadKdy = performance.now(); cenaSpad = spadKdy - zac; }
    if (hned) { const t0 = performance.now(); kresliPrach(S, h); spadKdy = performance.now(); cenaSpad = spadKdy - t0; }
    kresliMrak(S, h);
    cena = performance.now() - zac;
  }
  function kresliPrach(S, h) {
    const { px, hotovo } = pixely(vr.spad, V.w, V.n, BUN), pasy = PASY[vel()], G = SPAD.rastrRychly(V.w, V.n, SPAD.skvrny(S, vel(), h), V.naMriz);
    const g = pasy.map(x => x[0]), b = pasy.map(x => barva(BARVY[x[1]], .6)), n = g.length, min = g[n - 1];
    for (let i = 0; i < G.length; i++) { const x = G[i]; if (x < min) continue; let j = 0; while (x < g[j]) j++; px[i] = b[j]; }
    hotovo();
  }
  function kresliMrak(S, h) {
    const m = osa === 'spad' ? SPAD.veVzduchu(S, h) : [], vrch = m.reduce((a, x) => Math.max(a, SPAD.hustota(m, x)), 0); vr.mrak.hidden = !(vrch > 0); popisMraku(m);
    if (!(vrch > 0)) return;
    /* síla mraku se měří k jeho nejhustšímu místu (i mimo výřez), okraj má světlý lem, ať je vidět na každém podkladu */
    const { px, hotovo } = pixely(vr.mrak, V.w, V.n, BUN), w = V.w, G = SPAD.rastrRychly(w, V.n, m, V.naMriz), kraj = vrch * .04;
    for (let i = 0; i < G.length; i++) { const x = G[i]; if (x >= kraj) px[i] = G[i - 1] < kraj || G[i + 1] < kraj || G[i - w] < kraj || G[i + w] < kraj ? LEM : SEDE[Math.min(63, x / vrch * 63 | 0)]; }
    hotovo();
  }
  function kresliVitrDest(h) {
    const P = pocasi(), v = V.v; vr.dest.hidden = vr.sipky.hidden = !d.pocMapa; if (!d.pocMapa) return;
    const w = Math.ceil(v.x / KD) + 1, n = Math.ceil(v.y / KD) + 1, { px, hotovo } = pixely(vr.dest, w, n, KD);
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < w; x++, i++) { const p = mapa.containerPointToLatLng([x * KD, y * KD]), R = P.zname(p.lat, p.lng) ? P.dest(p.lat, p.lng, h) : 0; if (R > 0) px[i] = MODRE[Math.min(63, Math.round(R * 2))]; }
    hotovo();
    const dpr = Math.min(2, window.devicePixelRatio || 1), c = vr.sipky.getContext('2d'); rozmer(vr.sipky, Math.round(v.x * dpr), Math.round(v.y * dpr), v.x, v.y);
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, v.x, v.y); sipky(c, v, P, h);
  }
  /* štítek nad těžištěm mraku; když je mimo výřez, ukazuje z okraje, kterým směrem a jak daleko je */
  function popisMraku(m) {
    let s = 0, lat = 0, lon = 0, sg = 0; for (const x of m) { s += x.v; lat += x.lat * x.v; lon += x.lon * x.v; sg += x.s * x.v; }
    stitek.hidden = !s; if (!s) return;
    lat /= s; lon /= s; const p = V.px(lat, lon); p[1] -= Math.min(90, 26 + 1.5 * sg / s * V.mer(lat));
    const x = Math.max(80, Math.min(V.v.x - 80, p[0])), y = Math.max(24, Math.min(V.v.y - 34, p[1])), venku = Math.hypot(p[0] - x, p[1] - y) > 40, dal = L.latLng(ll(d.nula)).distanceTo([lat, lon]) / 1000;
    const text = '☁️ ' + T('mrak {d}', { d: km(dal) }) + (venku ? ' ' + '→↘↓↙←↖↑↗'[(Math.round(Math.atan2(p[1] - y, p[0] - x) / (Math.PI / 4)) + 8) % 8] : '');
    if (stitek.textContent !== text) stitek.textContent = text;
    stitek.style.transform = `translate(${(V.nula0.x + x).toFixed(1)}px,${(V.nula0.y + y).toFixed(1)}px) translate(-50%,-50%)`;
  }
  function sipky(c, v, P, h) {
    const K = 95; c.lineCap = 'round';
    for (let y = K / 2; y < v.y; y += K) for (let x = K / 2; x < v.x; x += K) {
      const p = mapa.containerPointToLatLng([x, y]); if (!P.zname(p.lat, p.lng)) continue;
      const [vx, vy] = P.vitr(p.lat, p.lng, 1.5, h), r = Math.hypot(vx, vy); if (r < 1) continue;
      const l = Math.min(20, 7 + r / 5), a = vx / r, b = -vy / r, X = x + a * l, Y = y + b * l;
      for (const [s, t] of [['rgba(255,255,255,.85)', 4], ['#1d4f91', 1.8]]) { c.strokeStyle = s; c.lineWidth = t; c.beginPath(); c.moveTo(x - a * l, y - b * l); c.lineTo(X, Y); c.moveTo(X - 6 * a + 4 * b, Y - 6 * b - 4 * a); c.lineTo(X, Y); c.lineTo(X - 6 * a - 4 * b, Y - 6 * b + 4 * a); c.stroke(); }
    }
  }
  mapa.on('zoomstart', () => { mapa.getPane('spad').style.visibility = 'hidden'; V = null; }).on('moveend zoomend resize', () => kresliSpad());

  const radek = (barva, tvar, nazev, hodnota, popis) => { const s = el('span', { className: 'barva ' + tvar }); s.style.background = barva; return el('div', { className: 'dosah' }, s, el('span', { textContent: nazev }), el('b', { textContent: hodnota }), popis ? el('small', { textContent: popis }) : null); };
  const velText = (g, k) => (g < .1 ? cis(g * 1000) + ' mGy' : cis(g, 1) + ' Gy') + (k === 'davka' ? '' : '/h');
  let kartaPred = '';
  function kresliKartuSpadu(hotove) {                                                             // hotove = { h, r } spočítané po krocích při přehrávání
    const S = simulace(), k = vel(), h = hotove ? hotove.h : osa === 'spad' ? hod_ : 0, b = SPAD.bilance(S, SPAD.MAX_H), nic = b.suchy + b.mokry < .01;
    $$('#velicina button').forEach(x => x.setAttribute('aria-pressed', x.dataset.vel === d.velicina)); $('velicina').hidden = osa !== 'spad' || nic; $('spadSleduj').hidden = osa === 'spad' || nic;
    const prsi = S.otisky.some(o => o.mokry);
    $('spadUvod').textContent = nic ? (prsi || d.poc === 'rucni' && d.dest.mm ? T('Déšť na mrak skoro nedosáhne, místní spad je zanedbatelný.') : T('Výbuch ve vzduchu bez deště skoro nemá místní spad. Zkuste výbuch na zemi, nebo přidejte déšť.'))
      : osa !== 'spad' ? T('Zamořená oblast, jak silně by zářila hodinu po výbuchu.') : k === 'prikon' ? T('Kde a jak silně září spadlý prach {h} po výbuchu.', { h: hod(h) }) : T('Kolik záření by dostal člověk venku od výbuchu do {h} po něm.', { h: hod(h) });
    const radky = nic ? [] : (hotove ? hotove.r : SPAD.rozsah(S, k, h, PASY[k].map(x => x[0]), 81)).map((o, i) => { const [g, c, popis] = PASY[k][i]; return [BARVY[c], 'plny', T(k === 'ref' ? 'Spad: {n} hodinu po výbuchu' : 'nad {n}', { n: velText(g, k) }), o.dosah ? km(o.dosah) : '–', (popis ? T(popis) + ' ' : '') + (o.dosah ? T('Plocha {p}.', { p: plocha(o.plocha) }) : '')]; }), klic = JSON.stringify(radky);
    if (klic !== kartaPred) { kartaPred = klic; $('spadPasy').replaceChildren(...radky.map(x => radek(...x))); }
    const t = SPAD.bilance(S, h); $('spadBilance').textContent = osa !== 'spad' || nic ? '' : T('Radioaktivita z mraku: na zemi {a} (z toho déšť {b}), ve vzduchu {c}.', { a: procent(t.suchy + t.mokry), b: procent(t.mokry), c: procent(t.vzduch) });
  }

  function prekresli() {
    vrstva.clearLayers();
    A.KRUHY.filter(k => d.kruhy.includes(k.id)).map(k => ({ k, r: k.r(d.W, d.typ, dohled()) })).filter(x => x.r > 0).sort((a, b) => b.r - a.r)
      .forEach(({ k, r }) => L.circle(k.tlak ? stredVlny(A.prichod(d.W, d.typ, r)) : ll(d.nula), { radius: r * 1000, color: k.barva, weight: 2, fillColor: k.barva, fillOpacity: k.id === 'koule' ? .7 : .14, interactive: false }).addTo(vrstva));
    kresliPanel(); kresliPocasi(); kresliKartuSpadu(); kresliMisto(); kresliSpad(); kresliCas();
  }

  /* ---------- panel ---------- */
  function kresliPanel() {
    const { W, typ } = d;
    $('mocnost').value = A.naPosuvnik(W); $('mocnostText').textContent = mocn(W);
    const x = W / 15; $('srovnani').textContent = x >= .95 && x <= 1.05 ? T('Jako puma svržená na Hirošimu') : x > 1 ? T('{n}× silnější než hirošimská puma', { n: cis2(x) }) : T('{n}× slabší než hirošimská puma', { n: cis2(1 / x) });
    $$('#typ button').forEach(b => b.setAttribute('aria-pressed', b.dataset.typ === typ));
    const kr = A.krater(W, typ);
    $('typPopis').textContent = typ === 'vzduch' ? T('Výbuch ve výšce {v}. Tlaková vlna dosáhne dál, místního spadu je málo.', { v: km(A.vyska(W, typ)) }) : T('Vznikne kráter o průměru asi {a} a hloubce {b}. Zvířený prach se vrací jako radioaktivní spad.', { a: km(kr.r * 2), b: km(kr.h) });
    const kruhy = A.KRUHY.filter(k => d.kruhy.includes(k.id)).map(k => ({ k, r: k.r(W, typ, dohled()) })).sort((a, b) => a.r - b.r)
      .map(({ k, r }) => radek(k.barva, '', k.nazev, km(r), r > 0 ? k.popis : 'Na zem v této výšce nedosáhne.'));
    const V = dohled(), zmenaT = 1 - A.polomerTepla(W, typ, 3, V) / (A.polomerTepla(W, typ, 3) || 1), w = Math.hypot(...pocasi().vitr(d.nula.lat, d.nula.lon, .3, 0)) * A.prichod(W, typ, A.polomerTlaku(W, typ, A.PSI)) / 3600;
    $('dosahPocasi').textContent = T('Dohled {v}', { v: km(V) }) + (Math.abs(zmenaT) < .02 ? T(' – žár dosáhne stejně daleko jako za jasna.') : zmenaT > 0 ? T(': žár má o {p} kratší dosah než za jasna.', { p: procent(zmenaT) }) : T(': žár má o {p} delší dosah než obvykle.', { p: procent(-zmenaT) })) + ' ' + T('Vítr posune kruh rozbitých oken o {w}, protože tlaková vlna je mnohem rychlejší než on.', { w: km(w) });
    $('dosahy').replaceChildren(...(kruhy.length ? kruhy : [el('p', { className: 'tlumeny', textContent: 'Žádný účinek není zapnutý – vyberte je v nabídce Účinky.' })]));
  }

  const VERDIKT = ['Mimo dosah vážného poškození', 'Rozbitá okna, zranění střepy', 'Těžce poškozené domy, mnoho zraněných', 'Většina domů se zřítí, mnoho obětí', 'Téměř úplné zničení, přežije málokdo', 'Uvnitř ohnivé koule – nezůstane nic'];
  function kresliMisto() {
    const kam = $('mistoText'); if (!d.bod) { kam.replaceChildren(el('p', { className: 'tlumeny', textContent: 'Vyberte v mapě třeba svůj dům a uvidíte, co by tam kdy nastalo.' })); return; }
    const r = L.latLng(ll(d.nula)).distanceTo(ll(d.bod)) / 1000, v = A.misto(d.W, d.typ, r, dohled(), L.latLng(stredVlny(A.prichod(d.W, d.typ, r))).distanceTo(ll(d.bod)) / 1000), S = SPAD.misto(simulace(), d.bod, osa === 'spad' ? hod_ : undefined);
    const u = [], dej = (kdy, text, h = 0) => u.push({ h, li: el('li', {}, el('b', { textContent: kdy }), el('span', { textContent: text })) });
    if (!v.vKouli) {
      dej('0 s', v.popaleni === 3 ? T('Záblesk. Venku popáleniny 3. stupně, hoří látky i papír ({q} cal/cm²).', { q: cis2(v.cal) }) : v.popaleni === 2 ? T('Záblesk. Venku popáleniny 2. stupně s puchýři ({q} cal/cm²).', { q: cis2(v.cal) }) : v.popaleni === 1 ? T('Záblesk. Venku popáleniny 1. stupně ({q} cal/cm²).', { q: cis2(v.cal) }) : T('Záblesk, kůži ale nepopálí. Pohled do něj může dočasně oslepit.'));
      if (v.Gy >= .01) dej('0–60 s', v.Gy >= 8 ? T('Pronikavé záření {g}: téměř jistá smrt.', { g: davka(v.Gy) }) : v.Gy >= 2 ? T('Pronikavé záření {g}: těžká nemoc z ozáření, ohrožení života.', { g: davka(v.Gy) }) : v.Gy >= .5 ? T('Pronikavé záření {g}: lehčí nemoc z ozáření.', { g: davka(v.Gy) }) : T('Pronikavé záření {g}: bez okamžitých příznaků.', { g: davka(v.Gy) }));
      dej(cas(v.prichod), v.kPa >= 1.5 ? T('Přijde tlaková vlna, přetlak {p} kPa ({q} psi).', { p: cis2(v.kPa), q: cis2(v.psi) }) : T('Dorazí zeslábla tlaková vlna, spíš jako hlasitá rána.'));
    }
    if (S) {
      dej(hod(S.od), S.dest > .5 ? T('Začne padat radioaktivní déšť.') : T('Začne padat radioaktivní prach.'), S.od);
      dej(hod(S.maxT), T('Záření venku je nejsilnější: {p}.', { p: davka(S.max) + '/h' }), S.maxT);
      if (S.ted) dej(hod(hod_), T('Na časové ose teď: {p}, venku zatím celkem {q}.', { p: davka(S.ted.prikon) + '/h', q: davka(S.ted.davka) }), hod_);
      if (S.klid) dej(S.klid > 96 ? cis(S.klid / 24) + ' ' + T('dní') : hod(S.klid), T('Záření venku klesne pod 10 mGy/h.'), S.klid);
    } else if (d.typ === 'zem' && !v.vKouli) dej('–', T('Spad sem při tomto počasí nedojde.'));
    const nasl = !S || v.vKouli ? null : el('div', { className: 'nasledky' }, el('p', { className: 'tlumeny', textContent: 'Následky spadu, když tu zůstanete tři dny:' }),
      ...[['Venku', S.venku], ['V domě', S.dum], ['Ve sklepě', S.sklep]].map(([n, g]) => { const p = PASY.davka.find(x => g >= x[0]); return radek(p ? BARVY[p[1]] : '#4caf6d', 'plny', n, davka(g), p ? p[2] : 'Bez zdravotních následků.'); }));
    /* domy tu stojí, ale lidi může zabít žár, záření nebo spad → nesmí svítit zelená */
    const jine = v.trida > 1 ? '' : v.popaleni === 3 || v.Gy >= 2 ? 'Domy většinou vydrží, lidem ale hrozí těžké popáleniny nebo ozáření' : S && S.venku >= 1 ? 'Domy většinou vydrží, hrozí ale nebezpečný radioaktivní spad' : '';
    kam.replaceChildren(el('div', { className: 'verdikt v' + (jine ? 3 : v.trida), textContent: jine || VERDIKT[v.trida] }), el('p', { className: 'tlumeny', textContent: T('Vzdálenost od výbuchu: {r}', { r: km(r) }) }), el('ul', { className: 'udalosti' }, ...u.sort((a, b) => a.h - b.h).map(x => x.li)), ...(nasl ? [nasl] : []));
  }

  /* ---------- čas a přehrávání ---------- */
  const hodZ = p => SPAD.MAX_H * (p / 1000) ** 2, hodNa = h => 1000 * Math.sqrt(h / SPAD.MAX_H);
  const denCas = new Intl.DateTimeFormat(jaz(), { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  function kresliCas() {
    const spad = osa === 'spad';
    if (!bezi) { $$('#osa button').forEach(b => b.setAttribute('aria-pressed', b.dataset.osa === osa)); $('osa').hidden = zal === 'bok'; $('skutecny').parentNode.hidden = spad; $('casText').classList.toggle('siroky', spad && d.poc === 'skutecne'); }
    $('cas').value = spad ? hodNa(hod_) : A.casNa(t);
    $('casText').textContent = !spad ? cas(t) : d.poc === 'skutecne' && ziva ? denCas.format(+ziva.kdy + hod_ * 36e5) + ' · ' + hod(hod_) : hod(hod_);
    const r = A.vlnaNaZemi(d.W, d.typ, t), kPa = A.tlak(d.W, d.typ, r);
    if (!spad && t > 0 && r > 0 && kPa > 1.4 && (bezi || t < 600)) { vlna.setLatLng(stredVlny(t)).setRadius(r * 1000).setStyle({ opacity: Math.min(.95, .35 + kPa / 40) }); if (!mapa.hasLayer(vlna)) vlna.addTo(mapa); } else vlna.remove();
    if (zal === 'bok') ATOM_BOK.kresli($('bok'), d, t);
  }
  /* spad je na výpočet dražší: při přehrávání se kreslí jen tak často, aby zbyl čas na ovládání */
  let panelKdy = 0, kroky = null, krokyH = 0, mistoDalsi = false;
  function kresliHodinu(hned) {
    kresliSpad(!!hned);
    if (hned) { kroky = null; kresliKartuSpadu(); kresliMisto(); panelKdy = performance.now(); }
    else if (mistoDalsi) { mistoDalsi = false; kresliMisto(); }
    else if (kroky) { const k = kroky.next(); if (k.done) { kroky = null; kresliKartuSpadu({ h: krokyH, r: k.value }); mistoDalsi = !!d.bod; panelKdy = performance.now(); } }
    else if (performance.now() - panelKdy > 350) { krokyH = hod_; kroky = SPAD.rozsahKroky(simulace(), vel(), hod_, PASY[vel()].map(x => x[0]), 81); }
    kresliCas();
  }
  function nastavOsu(o, hraj) {
    stuj(); const zm = o !== osa; osa = o; if (hraj) hod_ = 0; kresliHodinu(true); if (zm) zabal();
    if (hraj) $('spust').click();
  }
  function krok(ted) {
    if (!bezi) return;
    const dt = Math.min(.1, (ted - posl) / 1000); posl = ted;
    if (osa === 'spad') { hod_ = hodZ(Math.min(1000, hodNa(hod_) + dt * 1000 / 24)); if (hod_ >= SPAD.MAX_H - 1e-6) { hod_ = SPAD.MAX_H; stuj(); } kresliHodinu(!bezi); }
    else { t = $('skutecny').checked ? t + dt : A.casZ(A.casNa(t) + dt * 1000 / 18); if (t >= 600) { t = 600; stuj(); } kresliCas(); }
    if (bezi) snimek = requestAnimationFrame(krok);
  }
  function popisSpust() { $('spust').firstChild.data = bezi ? '⏸ ' : '▶ '; $('spust').lastElementChild.textContent = bezi ? 'Pozastavit' : 'Spustit'; $('spust').setAttribute('aria-label', bezi ? T('Pozastavit') : T('Spustit')); }
  function stuj() { const hral = bezi; bezi = false; cancelAnimationFrame(snimek); popisSpust(); if (hral && osa === 'spad') kresliHodinu(true); }
  $('spust').onclick = () => { if (bezi) return stuj(); if (osa === 'spad') { if (hod_ >= SPAD.MAX_H) hod_ = 0; } else if (t >= 600) t = 0; bezi = true; posl = performance.now(); popisSpust(); snimek = requestAnimationFrame(krok); };
  $('cas').oninput = e => { stuj(); if (osa === 'spad') { hod_ = hodZ(+e.target.value); kresliHodinu(); clearTimeout(panelKdy2); panelKdy2 = setTimeout(() => kresliHodinu(true), 120); } else { t = A.casZ(+e.target.value); kresliCas(); } };
  let panelKdy2 = 0;
  $('osa').onclick = e => { const b = e.target.closest('button'); if (b) nastavOsu(b.dataset.osa); };
  $('spadSleduj').onclick = () => nastavOsu('spad', true);

  /* ---------- ovládání ---------- */
  function zalozka(z) {
    zal = z; if (z === 'bok' && osa === 'spad') { stuj(); osa = 'vybuch'; kresliKartuSpadu(); kresliMisto(); }
    const scena = z === 'mapa' || z === 'bok';
    $('plocha').hidden = !scena; $('ochrana').hidden = z !== 'ochrana'; $('vyklad').hidden = z !== 'vyklad'; $('mapa').hidden = z !== 'mapa'; $('bok').hidden = z !== 'bok';
    $$('#zalozky button').forEach(b => b.setAttribute('aria-pressed', b.dataset.zal === z));
    if (!scena) stuj(); if (z === 'mapa') { mapa.invalidateSize(); kresliSpad(); } if (scena) kresliCas();
  }
  $('zalozky').onclick = e => { const b = e.target.closest('button'); if (b) zalozka(b.dataset.zal); };
  const zmena = zoom => { prekresli(); uloz(); if (zoom) zabal(); };
  $('mocnost').oninput = e => { d.W = A.zPosuvniku(+e.target.value); zmena(); };
  $('mocnost').onchange = zabal;
  $('typ').onclick = e => { const b = e.target.closest('button'); if (b) { d.typ = b.dataset.typ; zmena(); } };
  $('vitr').oninput = e => { d.vitr = +e.target.value; zmena(); };
  $('smer').oninput = e => { d.smer = +e.target.value; zmena(); };
  $('dest').oninput = e => { d.dest.mm = DESTE[+e.target.value][0]; zmena(); };
  $('destOd').oninput = e => { d.dest.od = +e.target.value; zmena(); };
  $('destTrva').oninput = e => { d.dest.trva = +e.target.value; zmena(); };
  $('poc').onclick = e => { const b = e.target.closest('button'); if (!b || b.dataset.poc === d.poc) return; d.poc = b.dataset.poc; dotazC++; ziva = null; zmena(osa === 'spad'); nactiPocasi(); };
  $('kdy').onchange = e => { const x = new Date(e.target.value); if (isFinite(x)) { d.kdy = x.toISOString(); uloz(); nactiPocasi(); } };
  $('kdyTed').onclick = () => { d.kdy = null; uloz(); nactiPocasi(); };
  $('pocMapa').onchange = e => { d.pocMapa = e.target.checked; uloz(); kresliSpad(); };
  $('velicina').onclick = e => { const b = e.target.closest('button'); if (b) { d.velicina = b.dataset.vel; uloz(); kresliHodinu(true); } };

  const zavriNab = () => { $$('.nabidka').forEach(n => { n.hidden = true; }); $$('[data-nab]').forEach(b => b.setAttribute('aria-expanded', 'false')); };
  function otevriNab(n, u) { zavriNab(); n.hidden = false; const r = u.getBoundingClientRect(); n.style.top = r.bottom + 4 + 'px'; n.style.left = Math.max(6, Math.min(r.left, innerWidth - n.offsetWidth - 6)) + 'px'; }
  $$('[data-nab]').forEach(b => { b.onclick = () => { const n = $(b.dataset.nab); if (!n.hidden) return zavriNab(); otevriNab(n, b); b.setAttribute('aria-expanded', 'true'); n.querySelector('button,input').focus(); }; });
  document.addEventListener('pointerdown', e => { if (!e.target.closest('.nabidka,[data-nab],#hledej')) zavriNab(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { zavriNab(); if (vybiram) rezimBod(false); } });

  function pouzij(z) { d.W = z.W; d.typ = z.typ; if (z.lat !== undefined) { d.nula = { lat: z.lat, lon: z.lon }; nula.setLatLng(ll(d.nula)); } zavriNab(); if (zal !== 'bok') zalozka('mapa'); zmena(true); hlidejPocasi(); if (zal === 'bok') kresliCas(); }
  $('nabZbrane').replaceChildren(...A.ZBRANE.map(z => { const b = el('button', { className: 'pol', type: 'button' }, el('span', { textContent: z.nazev }), el('b', { textContent: mocn(z.W) }), el('small', { textContent: z.kde })); b.onclick = () => pouzij(z); return b; }));
  $('nabKruhy').replaceChildren(...A.KRUHY.map(k => {
    const i = el('input', { type: 'checkbox', checked: d.kruhy.includes(k.id) }), s = el('span', { className: 'barva' }); s.style.background = k.barva;
    i.onchange = () => { d.kruhy = d.kruhy.filter(x => x !== k.id); if (i.checked) d.kruhy.push(k.id); zmena(); };
    return el('label', {}, i, s, el('span', { textContent: k.nazev }));
  }));

  $('hledej').onsubmit = async e => {
    e.preventDefault(); const q = $('hledat').value.trim(); if (!q) return;
    const n = $('nabHledat'), pozn = s => { n.replaceChildren(el('p', { className: 'tlumeny', textContent: s })); otevriNab(n, $('hledat')); };
    pozn('Hledám…');
    try {
      const o = await fetch('https://nominatim.openstreetmap.org/search?limit=6&format=jsonv2&accept-language=' + jaz() + '&q=' + encodeURIComponent(q));
      if (!o.ok) throw new Error(o.status);
      const r = await o.json(); if (!r.length) return pozn('Nic takového jsem nenašel.');
      n.replaceChildren(...r.map(x => { const b = el('button', { className: 'pol', type: 'button', textContent: x.display_name }); b.dataset.i18n = 'ne'; b.onclick = () => { zavriNab(); zalozka('mapa'); presun({ lat: +x.lat, lon: +x.lon }, true); }; return b; }));
      otevriNab(n, $('hledat'));
    } catch (er) { pozn('Hledání teď nefunguje. Zkontrolujte připojení, nebo klepněte přímo do mapy.'); }
  };
  $('odkaz').onclick = async () => {
    const b = x => x.lat.toFixed(5) + ',' + x.lon.toFixed(5), q = new URLSearchParams({ w: d.W, v: d.typ, n: b(d.nula), vitr: d.vitr, smer: d.smer, dest: [d.dest.mm, d.dest.od, d.dest.trva].join(',') }); if (d.poc === 'skutecne') { q.set('poc', d.poc); q.set('kdy', kdy().toISOString().slice(0, 16) + 'Z'); } if (d.bod) q.set('b', b(d.bod));
    const url = location.href.split('#')[0] + '#' + q;
    try { await navigator.clipboard.writeText(url); Dialog.info('Odkaz je ve schránce.'); } catch (e) { await Dialog.zeptej('Odkaz na toto nastavení:', url); }
  };

  $('tabDeset').replaceChildren(...[[1, '1 hodina', '100 %'], [7, '7 hodin', '10 %'], [49, '2 dny', '1 %'], [343, '2 týdny', '0,1 %']].map(([, a, b]) => el('tr', {}, el('td', { textContent: a }), el('td', { textContent: b }))));
  $('tabZbrane').tBodies[0].replaceChildren(...A.ZBRANE.map(z => {
    const b = el('button', { className: 'tl', type: 'button', textContent: 'Ukázat' }); b.onclick = () => pouzij(z);
    return el('tr', {}, el('td', { textContent: z.nazev }), el('td', { textContent: z.rok }), el('td', { textContent: mocn(z.W) }), el('td', { textContent: km(A.polomerTlaku(z.W, z.typ, 5 * A.PSI)) }), el('td', { textContent: km(A.polomerTepla(z.W, z.typ, 3)) }), el('td', { textContent: km(A.hrib(z.W).vrch) }), el('td', {}, b));
  }));

  new ResizeObserver(() => { if (zal === 'mapa') mapa.invalidateSize(); else kresliCas(); }).observe(document.querySelector('.scena'));
  document.addEventListener('visibilitychange', () => { if (document.hidden) stuj(); });
  popisSpust(); if (d.bod) nastavBod(d.bod); prekresli(); zalozka('mapa'); zabal(); nactiPocasi(); uloz();
  window.ATOM_UI = { d: () => d, cas: x => { stuj(); t = x; kresliCas(); }, t: () => t, mapa, hodina: x => { stuj(); if (x !== undefined) { hod_ = x; kresliHodinu(true); } return hod_; }, sim: simulace, ziva: () => ziva, cena: () => cena };
})();
