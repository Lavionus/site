/* ============================================================
   Hadí komando (dříve Křečci v palbě) – vykreslování, ovládání, obrazovky.
   Svět: obrázek mapy (1536×1024) zvětšený 1,5× + okraj 200 px
   po stranách → 2704×1536 px. Terén se kreslí z plátna `teren`,
   do kterého se vyřezávají krátery podle událostí z jádra.
   ============================================================ */
(function () {
  'use strict';
  const K = window.KRECCI, AI = window.KRECCI_AI, MAPY = window.KRECCI_MAPY, ATLAS = window.KRECCI_ATLAS, Z = window.KRECCI_ZVUK;
  const T = (s, p) => (window.I18N && I18N.t ? I18N.t(s, p) : (p ? s.replace(/\{(\w+)\}/g, (m, k) => (p[k] != null ? p[k] : m)) : s));
  const MERITKO = 1.5, OKRAJ = 200, SVET_W = Math.round(1536 * MERITKO) + 2 * OKRAJ, SVET_H = Math.round(1024 * MERITKO);
  const VYSKA_KRECKA = 40;
  const ATLAS_REF = () => ATLAS.krecek[0][3];   // výška snímku „stoj“ v atlase
  const KLIC_NAST = 'webapp_hra_krecci_nastaveni';

  const $ = id => document.getElementById(id);
  const cv = $('cv');
  let g = cv.getContext('2d');
  // retro vykreslování: svět do malého plátna, pak zvětšit „nejbližším sousedem“ (pixely jako v 90. letech)
  let nizke = null, nctx = null, rastr = null;
  let dpr = 1, cw = 0, ch = 0;

  // ---------- obrázky ----------
  function obrazek(src) {
    return new Promise((ok, chyba) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => chyba(new Error('Nelze načíst ' + src)); i.src = src; });
  }
  const IMG = {};
  const pripravene = Promise.all([obrazek('krecci/img/krecek.webp'), obrazek('krecci/img/ikony.webp'), obrazek('krecci/img/ikony2.webp')])
    .then(([k, i, i2]) => { IMG.krecek = k; IMG.ikony = i; IMG.ikony2 = i2; });
  // ikona 0–15 = arch ikony, 16–31 = arch ikony2
  function ikonaZdroj(i) { return i >= 16 ? [IMG.ikony2, ATLAS.ikony2[i - 16]] : [IMG.ikony, ATLAS.ikony[i]]; }
  const obrysy = {};
  function obrys(barva) {
    if (!obrysy[barva]) {
      const c = document.createElement('canvas'); c.width = IMG.krecek.width; c.height = IMG.krecek.height;
      const x = c.getContext('2d'); x.drawImage(IMG.krecek, 0, 0);
      x.globalCompositeOperation = 'source-in'; x.fillStyle = barva; x.fillRect(0, 0, c.width, c.height);
      obrysy[barva] = c;
    }
    return obrysy[barva];
  }

  function ikonaUrl(index, vel) {
    const c = document.createElement('canvas'); c.width = c.height = vel;
    const [im, b] = ikonaZdroj(index), s = Math.min(vel / b[2], vel / b[3]) * 0.92;
    c.getContext('2d').drawImage(im, b[0], b[1], b[2], b[3], (vel - b[2] * s) / 2, (vel - b[3] * s) / 2, b[2] * s, b[3] * s);
    return c.toDataURL();
  }

  // ---------- stav UI ----------
  let st = null, mapa = null, nastaveni = null;
  let teren = null, tctx = null, barvyTerenu = null, pozadi = null;
  let mini = null, miniStara = true;
  const kam = { x: SVET_W / 2, y: SVET_H / 2, z: 1, cilZ: 1, rucne: false, otres: 0, drzet: 0, celkem: false };
  let castice = [], texty = [], hlasky = [], bubliny = [], vitrCastice = [];
  let turnaj = null, aktSeed = 0, prak = null, pulsStrel = 0, krokPrachu = 0;
  // ovládání myší: mysMiri = kurzor řídí míření (vypne ho šipka ↑↓), chuzeCil = „dojdi sem“ (pravé tl.)
  let zonyTahu = new Set();
  let mysMiri = false, chuzeCil = null, lanoTiky = 0, levaDrzi = false, tahOd = 0, hotbarZobrazen = false;
  let pauza = false, zrychleni = false, banner = null, konecZa = -1;
  const mys = { x: 0, y: 0, wx: 0, wy: 0, uvnitr: false };
  const klavesy = {};
  const hpZobr = {};
  const zranenT = {};
  let posledniTik = -1;

  // ---------- nastavení ----------
  const VYCHOZI = {
    mapa: 'zakopy', retro: 0, vzhledVerze: 4, seznam: 1, hp: 100, casTahu: 45, nahlaSmrt: 24, bedny: true, zbraneVse: false, lahve: 4, draha: 1, vitezstvi: 1,
    tymy: [
      { nazev: 'Kobří komando', barva: K.BARVY_TYMU[0], ai: 0, pocet: 4 },
      { nazev: 'Mambí mafie', barva: K.BARVY_TYMU[1], ai: 2, pocet: 4 },
    ],
  };
  function nactiNastaveni() {
    try {
      const n = JSON.parse(localStorage.getItem(KLIC_NAST));
      if (n && n.tymy && n.tymy.length >= 2) {
        const v = Object.assign({}, VYCHOZI, n);
        // převod ze staré „dětské“ verze: mapy a názvy týmů
        if (!MAPY.some(m => m.id === v.mapa)) v.mapa = 'zakopy';
        if (v.vzhledVerze !== 4) { v.retro = 0; v.vzhledVerze = 4; }   // jemný detailní obraz je výchozí
        v.tymy.forEach(t => { const j = Math.max(STARA_JMENA.indexOf(t.nazev), STARA_JMENA2.indexOf(t.nazev)); if (j >= 0) t.nazev = NAVRHY_JMEN[j]; });
        return v;
      }
    } catch (e) { /* výchozí */ }
    return JSON.parse(JSON.stringify(VYCHOZI));
  }
  function ulozNastaveni() { try { localStorage.setItem(KLIC_NAST, JSON.stringify(nastaveni)); } catch (e) { /* nevadí */ } }

  // ---------- úvodní obrazovka ----------
  const OVLADANI = [['0', '👤', 'Člověk'], ['1', '🤖', 'Počítač – lehký'], ['2', '🤖', 'Počítač – střední'], ['3', '🤖', 'Počítač – těžký']];
  const NAVRHY_JMEN = ['Kobří komando', 'Mambí mafie', 'Chřestýši z pekla', 'Krajtí legie', 'Zmijí brigáda', 'Anakondy z bažin'];
  // názvy z dřívějších verzí (křečci, drsná verze) se převedou na nové
  const STARA_JMENA = ['Oříškáři', 'Semínkáři', 'Lupínci', 'Chlupáči', 'Sýroví baroni', 'Drobečkáři'];
  const STARA_JMENA2 = ['Rudá rota', 'Modrý prapor', 'Zelení ďáblové', 'Žlutí šakali', 'Krysí legie', 'Železná pěst'];

  function vykresliUvod() {
    const m = $('mapy'); m.innerHTML = '';
    MAPY.forEach(d => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'mapa'; b.setAttribute('aria-pressed', d.id === nastaveni.mapa);
      const nah = d.stridat ? `<div class="nahled" style="background:linear-gradient(135deg,#3a3e42,#1d181c 35%,#2a3a2a 60%,#3e0e0a)">🔀</div>`
        : d.nahodna ? `<div class="nahled" style="background:linear-gradient(#3a3e42,#46341f)">🎲</div>`
        : `<div class="nahled" style="background-image:url(krecci/img/mapa_${d.id}.webp),url(krecci/img/pozadi_${d.id}.webp)"></div>`;
      b.innerHTML = nah + `<div class="jm">${T(d.nazev)}</div><div class="po">${T(d.popis)}</div>`;
      b.onclick = () => { nastaveni.mapa = d.id; vykresliUvod(); };
      m.appendChild(b);
    });
    const t = $('tymy'); t.innerHTML = '';
    nastaveni.tymy.forEach((tm, i) => {
      const r = document.createElement('div'); r.className = 'tym';
      const barva = document.createElement('button'); barva.type = 'button'; barva.className = 'barva'; barva.style.background = tm.barva;
      barva.title = T('Změnit barvu'); barva.setAttribute('aria-label', T('Změnit barvu'));
      barva.onclick = () => {
        const pouzite = nastaveni.tymy.map(x => x.barva);
        const volne = K.BARVY_TYMU.concat(['#9b59d0', '#e07a2a', '#2ab3b0', '#d04f9a']).filter(b => b === tm.barva || !pouzite.includes(b));
        tm.barva = volne[(volne.indexOf(tm.barva) + 1) % volne.length]; vykresliUvod();
      };
      const jm = document.createElement('input'); jm.value = tm.nazev; jm.maxLength = 18; jm.setAttribute('aria-label', T('Název týmu'));
      jm.oninput = () => { tm.nazev = jm.value; };
      const ov = document.createElement('select'); ov.setAttribute('aria-label', T('Kdo hraje'));
      OVLADANI.forEach(([v, e, n]) => { const o = document.createElement('option'); o.value = v; o.textContent = e + ' ' + T(n); ov.appendChild(o); });
      ov.value = String(tm.ai); ov.onchange = () => { tm.ai = Number(ov.value); };
      const po = document.createElement('select'); po.setAttribute('aria-label', T('Počet hadů'));
      for (let n = 1; n <= 6; n++) { const o = document.createElement('option'); o.value = n; o.textContent = T('{n} 🐍', { n }); po.appendChild(o); }
      po.value = String(tm.pocet); po.onchange = () => { tm.pocet = Number(po.value); };
      const pr = document.createElement('button'); pr.type = 'button'; pr.className = 'pryc'; pr.textContent = '✕'; pr.title = T('Odebrat tým');
      pr.disabled = nastaveni.tymy.length <= 2;
      pr.onclick = () => { nastaveni.tymy.splice(i, 1); vykresliUvod(); };
      r.append(barva, jm, ov, po, pr);
      t.appendChild(r);
    });
    $('pridatTym').disabled = nastaveni.tymy.length >= 4;
    $('vHp').value = String(nastaveni.hp); $('vCas').value = String(nastaveni.casTahu);
    $('vSmrt').value = String(nastaveni.nahlaSmrt); $('vBedny').value = nastaveni.bedny ? '1' : '0';
    $('vArzenal').value = nastaveni.zbraneVse ? '1' : '0';
    $('vLahve').value = String(nastaveni.lahve); $('vDraha').value = String(nastaveni.draha);
    $('vTurnaj').value = String(nastaveni.vitezstvi);
    $('vRetro').value = String(nastaveni.retro != null ? nastaveni.retro : 1);
    ukazUlozenou();
  }
  $('pridatTym').onclick = () => {
    if (nastaveni.tymy.length >= 4) return;
    const pouzite = nastaveni.tymy.map(x => x.barva);
    const barva = K.BARVY_TYMU.find(b => !pouzite.includes(b)) || '#9b59d0';
    const nazev = NAVRHY_JMEN.find(n => !nastaveni.tymy.some(t => t.nazev === n)) || T('Tým {n}', { n: nastaveni.tymy.length + 1 });
    nastaveni.tymy.push({ nazev, barva, ai: 2, pocet: nastaveni.tymy[0].pocet });
    vykresliUvod();
  };
  function prectiVolby() {
    nastaveni.hp = Number($('vHp').value); nastaveni.casTahu = Number($('vCas').value);
    nastaveni.nahlaSmrt = Number($('vSmrt').value); nastaveni.bedny = $('vBedny').value === '1';
    nastaveni.zbraneVse = $('vArzenal').value === '1';
    nastaveni.lahve = Number($('vLahve').value); nastaveni.draha = Number($('vDraha').value);
    nastaveni.vitezstvi = Number($('vTurnaj').value);
    nastaveni.retro = Number($('vRetro').value);
    nastaveni.tymy.forEach((t, i) => { if (!t.nazev.trim()) t.nazev = T('Tým {n}', { n: i + 1 }); });
  }

  // ---------- příprava mapy ----------
  // ulozena = maska z uložené hry (krátery) – obrázek se jí ořízne
  async function pripravMapu(def, seed, ulozena) {
    teren = document.createElement('canvas'); teren.width = SVET_W; teren.height = SVET_H;
    tctx = teren.getContext('2d', { willReadFrequently: false });
    let maska;
    if (def.nahodna) {
      const temata = MAPY.filter(m => !m.nahodna && !m.stridat);
      const tema = temata[seed % temata.length];
      pozadi = await obrazek('krecci/img/pozadi_' + tema.id + '.webp').catch(() => null);
      maska = ulozena || K.generujTeren(SVET_W, SVET_H, seed, SVET_H - 34);
      namalujNahodny(maska, seed);
    } else {
      const [img, poz] = await Promise.all([obrazek('krecci/img/mapa_' + def.id + '.webp'), obrazek('krecci/img/pozadi_' + def.id + '.webp').catch(() => null)]);
      pozadi = poz;
      // obrázek mapy (2304×1536 po zvětšení Real-ESRGAN) se kreslí přesně na velikost světa
      tctx.imageSmoothingQuality = 'high';
      tctx.drawImage(img, OKRAJ, 0, SVET_W - 2 * OKRAJ, SVET_H);
      if (ulozena) {
        maska = ulozena;
        const m = document.createElement('canvas'); m.width = SVET_W; m.height = SVET_H;
        const mc = m.getContext('2d'), im = mc.createImageData(SVET_W, SVET_H);
        for (let i = 0, j = 3; i < maska.length; i++, j += 4) im.data[j] = maska[i] ? 255 : 0;
        mc.putImageData(im, 0, 0);
        tctx.globalCompositeOperation = 'destination-in'; tctx.drawImage(m, 0, 0); tctx.globalCompositeOperation = 'source-over';
      } else {
        const d = tctx.getImageData(0, 0, SVET_W, SVET_H).data;
        maska = new Uint8Array(SVET_W * SVET_H);
        for (let i = 0, j = 3; i < maska.length; i++, j += 4) maska[i] = d[j] > 128 ? 1 : 0;
      }
    }
    barvyTerenu = tctx.getImageData(0, 0, SVET_W, SVET_H).data;
    mini = document.createElement('canvas'); mini.width = 220; mini.height = Math.round(220 * SVET_H / SVET_W);
    miniStara = true;
    return maska;
  }

  function namalujNahodny(maska, seed) {
    const W = SVET_W, H = SVET_H;
    const im = tctx.createImageData(W, H), d = im.data;
    const rng = K.rngNovy(seed * 7 + 3);
    const hl = new Int16Array(W).fill(-1);
    for (let x = 0; x < W; x++) {
      let hloubka = 999;
      for (let y = 0; y < H; y++) {
        const i = y * W + x;
        if (!maska[i]) { hloubka = 999; continue; }
        if (hloubka === 999) hloubka = 0; else hloubka++;
        const sum = ((x * 73856093 ^ y * 19349663) >>> 0) % 23;
        let r, gg, b;
        if (hloubka < 4) { r = 74 + sum; gg = 86 + sum; b = 44; }
        else if (hloubka < 8) { r = 60; gg = 54 + sum; b = 34; }
        else { const t = Math.min(1, hloubka / 300); r = 112 - t * 50 + sum; gg = 82 - t * 36 + sum * 0.6; b = 52 - t * 22 + sum * 0.3; }
        const p = i * 4; d[p] = r; d[p + 1] = gg; d[p + 2] = b; d[p + 3] = 255;
      }
      hl[x] = 0;
    }
    tctx.putImageData(im, 0, 0);
    // kamínky
    tctx.save();
    for (let i = 0; i < 900; i++) {
      const x = rng() * W, y = rng() * H;
      if (!maska[(y | 0) * W + (x | 0)]) continue;
      tctx.globalCompositeOperation = 'source-atop';
      tctx.fillStyle = rng() < 0.5 ? 'rgba(60,40,25,.45)' : 'rgba(200,170,120,.35)';
      tctx.beginPath(); tctx.ellipse(x, y, 3 + rng() * 9, 2 + rng() * 6, rng() * 3, 0, 7); tctx.fill();
    }
    tctx.restore();
  }

  // ---------- nová hra ----------
  function vyberMapu() {
    const def = MAPY.find(m => m.id === nastaveni.mapa) || MAPY[0];
    if (!def.stridat) return def;
    const skutecne = MAPY.filter(m => !m.stridat && !m.nahodna);
    let volne = skutecne.filter(m => !turnaj.odehrane.includes(m.id));
    if (!volne.length) { turnaj.odehrane = []; volne = skutecne; }
    const m = volne[Math.floor(Math.random() * volne.length)];
    turnaj.odehrane.push(m.id);
    return m;
  }

  async function novaHra(dalsiKolo) {
    prectiVolby(); ulozNastaveni();
    $('uvod').hidden = true; $('konec').hidden = true; $('pauza').hidden = true; pauza = false; $('btnPauza').textContent = '⏸ ' + T('Pauza');
    $('nacitani').hidden = false;
    if (!dalsiKolo || !turnaj) turnaj = { cil: nastaveni.vitezstvi, skore: nastaveni.tymy.map(() => 0), kolo: 1, odehrane: [] };
    else turnaj.kolo++;
    try {
      await pripravene;
      mapa = vyberMapu();
      const seed = (Math.random() * 1e9) | 0;
      aktSeed = seed;
      const maska = await pripravMapu(mapa, seed);
      st = K.novaHra({ W: SVET_W, H: SVET_H, maska, voda: SVET_H - 34, seed, hp: nastaveni.hp, casTahu: nastaveni.casTahu,
        nahlaSmrt: nastaveni.nahlaSmrt, bedny: nastaveni.bedny, zbraneVse: nastaveni.zbraneVse, lahve: nastaveni.lahve,
        tymy: nastaveni.tymy.map(t => ({ nazev: t.nazev, barva: t.barva, ai: t.ai, pocet: t.pocet })) });
      spustUI();
    } catch (e) {
      console.error(e);
      $('uvod').hidden = false;
    } finally {
      $('nacitani').hidden = true;
    }
  }

  function spustUI() {
    castice = []; texty = []; hlasky = []; bubliny = []; vitrCastice = []; banner = null; konecZa = -1; posledniTik = -1; prak = null;
    for (const k of st.krecci) hpZobr[k.id] = k.zobrHp;
    kam.rucne = false; kam.celkem = false;
    zakladniZoom(); kam.z = kam.cilZ;
    const k = K.aktivniKrecek(st);
    kam.x = k ? k.x : SVET_W / 2; kam.y = k ? k.y - 40 : SVET_H * 0.5;
    Z.hudba.nalada(Math.max(0, MAPY.indexOf(mapa)));
    vykresliZbrane();
  }

  // ---------- uložená rozehraná hra (IndexedDB) ----------
  const DB_JMENO = 'webapp_hra_krecci', DB_UL = 'hry';
  function db() {
    return new Promise((ok, chyba) => {
      if (!window.indexedDB) return chyba(new Error('bez IndexedDB'));
      const r = indexedDB.open(DB_JMENO, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(DB_UL);
      r.onsuccess = () => ok(r.result); r.onerror = () => chyba(r.error);
    });
  }
  async function dbOp(rezim, fn) {
    const d = await db();
    return new Promise((ok, chyba) => {
      const tx = d.transaction(DB_UL, rezim), r = fn(tx.objectStore(DB_UL));
      tx.oncomplete = () => { ok(r && r.result); d.close(); }; tx.onerror = () => { chyba(tx.error); d.close(); };
    });
  }
  function rle(m) {
    const runs = []; let cur = 0, n = 0;
    for (let i = 0; i < m.length; i++) { if (m[i] === cur) n++; else { runs.push(n); cur = m[i]; n = 1; } }
    runs.push(n);
    return Uint32Array.from(runs);
  }
  function unrle(r, len) {
    const m = new Uint8Array(len); let i = 0, v = 0;
    for (const n of r) { if (v) m.fill(1, i, i + n); i += n; v ^= 1; }
    return m;
  }
  let ukladam = false;
  async function ulozHru() {
    if (!st || st.faze === 'konec' || ukladam) return;
    ukladam = true;
    try {
      const zaznam = { verze: 4, kdy: Date.now(), mapaId: mapa.id, mapaSeed: aktSeed, nastaveni: JSON.parse(JSON.stringify(nastaveni)),
        turnaj: JSON.parse(JSON.stringify(turnaj)), json: K.serializuj(st), maska: rle(st.maska), tahu: st.tahu };
      await dbOp('readwrite', s2 => s2.put(zaznam, 'rozehrana'));
    } catch (e) { /* uložení není nutné */ }
    ukladam = false;
  }
  async function smazUlozenou() { try { await dbOp('readwrite', s2 => s2.delete('rozehrana')); } catch (e) { /* nic */ } }
  async function ukazUlozenou() {
    const box = $('ulozenaBox');
    let z = null;
    try { z = await dbOp('readonly', s2 => s2.get('rozehrana')); } catch (e) { /* nic */ }
    if (!z || z.verze !== 4) { box.hidden = true; return; }
    const m = MAPY.find(x => x.id === z.mapaId);
    const kdy = new Date(z.kdy);
    $('ulozenaPopis').textContent = T('{mapa}, tah {n} – {kdy}', { mapa: m ? T(m.nazev) : z.mapaId, n: z.tahu,
      kdy: kdy.toLocaleDateString(undefined, { day: 'numeric', month: 'numeric' }) + ' ' + kdy.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) });
    box.hidden = false;
  }
  async function pokracujHru() {
    let z = null;
    try { z = await dbOp('readonly', s2 => s2.get('rozehrana')); } catch (e) { /* nic */ }
    if (!z) return;
    $('uvod').hidden = true; $('nacitani').hidden = false;
    try {
      await pripravene;
      nastaveni = Object.assign({}, VYCHOZI, z.nastaveni); turnaj = z.turnaj;
      mapa = MAPY.find(m => m.id === z.mapaId) || MAPY[0];
      aktSeed = z.mapaSeed;
      const maska = unrle(z.maska, SVET_W * SVET_H);
      await pripravMapu(mapa, aktSeed, maska);
      st = K.obnov(JSON.parse(z.json), maska);
      for (const p2 of st.prkna || []) nakresliPrkno(tctx, p2.x, p2.y, p2.uhel, K.PRKNO_D, K.PRKNO_S);
      barvyTerenu = tctx.getImageData(0, 0, SVET_W, SVET_H).data;
      spustUI();
      const k = K.aktivniKrecek(st), t = st.tymy[st.tymNaTahu];
      if (k) banner = { text: T('Na tahu: {jmeno}', { jmeno: k.jmeno }), pod: t.nazev + (t.ai ? ' · 🤖' : ''), barva: t.barva, t: 0 };
    } catch (e) {
      console.error(e); $('uvod').hidden = false;
    } finally { $('nacitani').hidden = true; }
  }

  // ---------- rozměry ----------
  function velikost() {
    const r = cv.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cw = Math.max(1, Math.round(r.width * dpr)); ch = Math.max(1, Math.round(r.height * dpr));
    cv.width = cw; cv.height = ch;
    hotbarZobrazen = getComputedStyle($('hotbar')).display !== 'none';
    zakladniZoom();
  }
  function zakladniZoom() {
    const css = Math.min(cw / dpr / 820, ch / dpr / 500);
    kam.cilZ = dpr * Math.max(cw / dpr < 700 ? 0.68 : 0.5, Math.min(1.8, css));
  }
  const minZ = () => Math.min(cw / (SVET_W + 100), ch / (SVET_H + 200));
  const sx = x => (x - kam.x) * kam.z + cw / 2;
  const sy = y => (y - kam.y) * kam.z + ch / 2;
  const wx = x => (x - cw / 2) / kam.z + kam.x;
  const wy = y => (y - ch / 2) / kam.z + kam.y;

  // ---------- vstup ----------
  function lidskyTah() {
    if (!st || st.faze === 'konec') return false;
    const k = K.aktivniKrecek(st);
    return k && !st.tymy[k.tym].ai;
  }
  function vstupZKlaves() {
    if (!st) return;
    const v = st.vstup;
    if (!lidskyTah()) return;
    v.vlevo = !!(klavesy.ArrowLeft || klavesy.dVlevo);
    v.vpravo = !!(klavesy.ArrowRight || klavesy.dVpravo);
    v.nahoru = !!(klavesy.ArrowUp || klavesy.dNahoru);
    v.dolu = !!(klavesy.ArrowDown || klavesy.dDolu);
    v.strilet = !!(klavesy.Space || klavesy.dStrel) || pulsStrel > 0;
    if (pulsStrel > 0) pulsStrel--;
    v.mys = mys.uvnitr ? { x: mys.wx, y: mys.wy } : null;
    const k = K.aktivniKrecek(st);
    if (!k || !k.zivy) return;
    // dojdi sem
    if (chuzeCil) {
      const dx = chuzeCil.x - k.x;
      if (Math.abs(dx) < 3 || !(st.faze === 'tah' || st.faze === 'ustup') || k.stav === 'lano' || k.stav === 'vrtule' || k.stav === 'vrta') chuzeCil = null;
      else {
        if (dx < 0) v.vlevo = true; else v.vpravo = true;
        if (k.naZemi) {
          if (Math.abs(k.x - chuzeCil.posX) < 0.4) chuzeCil.stoji += K.DT; else { chuzeCil.stoji = 0; chuzeCil.posX = k.x; }
          if (chuzeCil.stoji > 0.3) {
            if (chuzeCil.skoku < 2) { v.skok = true; chuzeCil.skoku++; chuzeCil.stoji = 0; }
            else { chuzeCil = null; pridejHlasku(T('Tudy to nejde'), '#ffb4a8'); }
          }
        }
      }
    }
    if (!mysMiri || !mys.uvnitr || prak) return;
    const dx = mys.wx - k.x, dy = mys.wy - (k.y - K.HLAVEN_Y);
    const cssX = dx * kam.z / dpr, cssY = dy * kam.z / dpr;
    if (k.stav === 'lano') {
      if (cssX < -45) v.vlevo = true; else if (cssX > 45) v.vpravo = true;
      if (lanoTiky > 0) { v.nahoru = true; lanoTiky--; } else if (lanoTiky < 0) { v.dolu = true; lanoTiky++; }
    } else if (k.stav === 'vrtule') {
      if (levaDrzi) {
        if (cssY < -20) v.nahoru = true;
        if (cssX < -20) v.vlevo = true; else if (cssX > 20) v.vpravo = true;
      }
    } else if (st.faze === 'tah' && k.naZemi && !chuzeCil && !v.vlevo && !v.vpravo && !st.nabiji && mireniMysi()) {
      if (Math.abs(dx) > 2) k.smer = dx > 0 ? 1 : -1;
      k.uhel = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, Math.atan2(-dy, Math.abs(dx))));
    }
  }

  // zbraně, které se míří kurzorem
  function mireniMysi() {
    const zb = K.ZBRAN[st.zbran];
    return ['strela', 'hod', 'primo', 'davka', 'blizko'].includes(zb.druh) || zb.id === 'lano';
  }
  // síla podle vzdálenosti kurzoru od křečka (v px obrazovky)
  function silaMysi() {
    const k = K.aktivniKrecek(st);
    const d = Math.hypot(mys.wx - k.x, mys.wy - (k.y - K.HLAVEN_Y)) * kam.z / dpr;
    return Math.max(0.05, Math.min(1, (d - 22) / 260));
  }
  function mysAktivni() {
    if (!st || !mysMiri || !mys.uvnitr || !lidskyTah() || st.faze !== 'tah' || chuzeCil || prak) return false;
    const k = K.aktivniKrecek(st);
    return k && k.naZemi && k.stav !== 'lano' && k.stav !== 'vrtule' && (!st.poStrele || st.strelZbyva > 0);
  }

  // levý klik do mapy = akce zvolené zbraně
  function klikMysi() {
    if (!st || !lidskyTah()) return;
    const k = K.aktivniKrecek(st);
    if (!k || !k.zivy) return;
    if (k.stav === 'lano') { pulsStrel = 2; return; }
    if (k.stav === 'vrtule' || k.stav === 'vrta' || st.faze !== 'tah') return;
    if (performance.now() - tahOd < 400) return;   // klik těsně po začátku tahu nebrat
    if (st.poStrele && !(st.strelZbyva > 0)) return;
    const zb = K.ZBRAN[st.zbran];
    if (zb.id === 'vlajka' || zb.id === 'preskok') { pridejHlasku(T('Potvrď tlačítkem v liště nebo mezerníkem'), '#ffb4a8'); return; }
    if (K.NABIJENA(zb)) {
      if (zb.navadena && !st.cil) return;
      if (!k.naZemi) return;
      st.sila = silaMysi(); st.nabiji = true;
    } else pulsStrel = 2;
  }
  // pravý klik = dojdi sem
  function jdiNa(x, y) {
    if (!st || !lidskyTah() || !(st.faze === 'tah' || st.faze === 'ustup')) return;
    const k = K.aktivniKrecek(st);
    if (!k || !k.zivy || k.stav === 'lano' || k.stav === 'vrtule') return;
    chuzeCil = { x, y, stoji: 0, posX: k.x, skoku: 0, t: 0 };
    kam.rucne = false;
  }

  const OVL_KLAVESY = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Enter', 'Backspace', 'Tab'];
  window.addEventListener('keydown', e => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    Z.odemkni();
    const c = e.code;
    if (OVL_KLAVESY.includes(c)) e.preventDefault();
    if (c === 'KeyP' || (c === 'Escape' && st && $('zbrane').hidden && $('uvod').hidden)) { prepniPauzu(); return; }
    if (c === 'Escape') { $('zbrane').hidden = true; zavriNabidky(); return; }
    if (c === 'KeyM') { prepniZvuk(); return; }
    if (c === 'KeyN') { prepniHudbu(); return; }
    if (c === 'KeyZ') { prepniCelek(); return; }
    if (c === 'KeyL') { prepniSeznam(); return; }
    if (!st || pauza) return;
    if (c === 'Tab' || c === 'KeyQ') { prepniZbrane(); return; }
    if (!lidskyTah()) return;
    if (!klavesy[c]) {
      if (c === 'Enter') st.vstup.skok = true;
      if (c === 'Backspace') st.vstup.zpet = true;
      const cis = /^(Digit|Numpad)([1-5])$/.exec(c);
      if (cis) nastavCasovac(Number(cis[2]));
    }
    klavesy[c] = true;
    if (['ArrowLeft', 'ArrowRight'].includes(c)) { kam.rucne = false; chuzeCil = null; }
    if (['ArrowUp', 'ArrowDown'].includes(c)) mysMiri = false;
  });
  window.addEventListener('keyup', e => { klavesy[e.code] = false; });
  window.addEventListener('blur', () => { for (const k in klavesy) klavesy[k] = false; });

  // myš a dotyk na plátně
  const ukazatele = new Map();
  let tazeni = null, stipnuti = null;
  function aktualizujMys(e) {
    const r = cv.getBoundingClientRect();
    mys.x = (e.clientX - r.left) * dpr; mys.y = (e.clientY - r.top) * dpr;
    mys.wx = wx(mys.x); mys.wy = wy(mys.y); mys.uvnitr = true;
  }
  function zbranNaCil() {
    if (!st) return false;
    const zb = K.ZBRAN[st.zbran];
    return lidskyTah() && st.faze === 'tah' && (zb.druh === 'cil' || (zb.navadena && !st.cil));
  }
  cv.addEventListener('contextmenu', e => { e.preventDefault(); });
  cv.addEventListener('pointerdown', e => {
    Z.odemkni(); zavriNabidky();
    try { cv.setPointerCapture(e.pointerId); } catch (er) { /* syntetická událost */ }
    aktualizujMys(e);
    ukazatele.set(e.pointerId, { x: mys.x, y: mys.y });
    const mysJe = e.pointerType === 'mouse';
    if (mysJe) mysMiri = true;
    if (e.button === 2 || e.button === 1) { tazeni = { x: mys.x, y: mys.y, kx: kam.x, ky: kam.y, pohnul: false, prave: e.button === 2 }; return; }
    if (mysJe) levaDrzi = true;
    if (ukazatele.size === 2) {
      const [a, b] = [...ukazatele.values()];
      stipnuti = { d: Math.hypot(a.x - b.x, a.y - b.y), z: kam.z }; tazeni = null; return;
    }
    if (minimapaKlik(mys.x, mys.y)) return;
    if (!$('zbrane').hidden) $('zbrane').hidden = true;
    if (!mysJe && prakMuze() && blizkoKrecka(mys.wx, mys.wy)) { prak = { id: e.pointerId, sila: 0, x: mys.wx, y: mys.wy }; return; }
    if (zbranNaCil()) {
      st.vstup.cil = { x: mys.wx, y: mys.wy }; st.vstup.klik = true;
      // naváděná raketa myší: klik = cíl i výstřel (směrem ke kurzoru, síla aspoň 60 %)
      const zbN = K.ZBRAN[st.zbran], kN = K.aktivniKrecek(st);
      if (mysJe && zbN.navadena && kN && kN.naZemi && performance.now() - tahOd > 400) {
        const dx = mys.wx - kN.x, dy = mys.wy - (kN.y - K.HLAVEN_Y);
        if (Math.abs(dx) > 2) kN.smer = dx > 0 ? 1 : -1;
        // strmě vzhůru na stranu cíle – raketa pak přiletí shora a nenarazí do kopce mezi námi
        const vrchol = K.vrcholMezi(st, kN.x, mys.wx);
        const zakl = vrchol < kN.y - 140 ? 1.35 : 1.0;   // vysoký terén mezi → strmější start
        kN.uhel = Math.max(zakl, Math.min(Math.PI / 2, Math.atan2(-dy, Math.abs(dx))));
        st.sila = 0.7; st.nabiji = true;
      }
      return;
    }
    tazeni = { x: mys.x, y: mys.y, kx: kam.x, ky: kam.y, pohnul: false, klik: mysJe };
  });
  cv.addEventListener('pointermove', e => {
    aktualizujMys(e);
    if (e.pointerType === 'mouse') mysMiri = true;
    if (ukazatele.has(e.pointerId)) ukazatele.set(e.pointerId, { x: mys.x, y: mys.y });
    if (stipnuti && ukazatele.size === 2) {
      const [a, b] = [...ukazatele.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      kam.z = Math.max(minZ(), Math.min(3 * dpr, stipnuti.z * d / stipnuti.d)); kam.rucne = true;
      return;
    }
    if (prak && e.pointerId === prak.id) { natahniPrak(); return; }
    if (tazeni) {
      const dx = mys.x - tazeni.x, dy = mys.y - tazeni.y;
      if (Math.abs(dx) + Math.abs(dy) > 6 * dpr) tazeni.pohnul = true;
      if (tazeni.pohnul) { kam.x = tazeni.kx - dx / kam.z; kam.y = tazeni.ky - dy / kam.z; kam.rucne = true; omezKameru(); cv.style.cursor = 'grabbing'; }
    }
  });
  // ---------- prak: táhni od křečka, směr = úhel, délka = síla ----------
  function prakMuze() {
    if (!st || !lidskyTah() || st.faze !== 'tah') return false;
    const k = K.aktivniKrecek(st), zb = K.ZBRAN[st.zbran];
    if (!k || !k.naZemi || k.stav === 'lano' || k.stav === 'vrtule' || k.stav === 'vrta') return false;
    if (st.poStrele && !(st.strelZbyva > 0)) return false;
    return ['strela', 'hod', 'primo', 'davka', 'blizko'].includes(zb.druh);
  }
  function blizkoKrecka(x, y) {
    const k = K.aktivniKrecek(st);
    return Math.hypot(x - k.x, y - (k.y - K.STRED_Y)) < Math.max(28, 44 * dpr / kam.z);
  }
  function natahniPrak() {
    const k = K.aktivniKrecek(st);
    prak.x = mys.wx; prak.y = mys.wy;
    const dx = k.x - mys.wx, dy = (k.y - K.HLAVEN_Y) - mys.wy;
    const css = Math.hypot(dx, dy) * kam.z / dpr;
    if (css < 14) { prak.sila = 0; return; }
    if (Math.abs(dx) > 1) k.smer = dx > 0 ? 1 : -1;
    k.uhel = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, Math.atan2(-dy, Math.abs(dx))));
    prak.sila = Math.max(0.03, Math.min(1, (css - 14) / 150));
  }
  function pustPrak() {
    const p2 = prak; prak = null;
    if (!p2 || p2.sila < 0.03 || !prakMuze()) return;
    const zb = K.ZBRAN[st.zbran];
    if (K.NABIJENA(zb)) {
      if (zb.navadena && !st.cil) { pridejHlasku(T('Nejdřív klikni na cíl'), '#ffb4a8'); return; }
      st.sila = p2.sila; st.nabiji = true;
    } else pulsStrel = 2;
  }

  function konecUkazatele(e) {
    if (prak && e.pointerId === prak.id) pustPrak();
    if (e.type === 'pointerup' && tazeni && !tazeni.pohnul) {
      if (tazeni.prave) jdiNa(mys.wx, mys.wy);
      else if (tazeni.klik) klikMysi();
    }
    if (e.button === 0 || e.type === 'pointercancel') levaDrzi = false;
    cv.style.cursor = '';
    ukazatele.delete(e.pointerId);
    if (ukazatele.size < 2) stipnuti = null;
    tazeni = null;
  }
  cv.addEventListener('pointerup', konecUkazatele);
  cv.addEventListener('pointercancel', konecUkazatele);
  cv.addEventListener('pointerleave', () => { mys.uvnitr = false; });
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    aktualizujMys(e);
    if (st && st.zbran === 'prkno' && lidskyTah()) { st.prknoUhel += Math.sign(e.deltaY) * 0.13; return; }
    const ak = st && lidskyTah() ? K.aktivniKrecek(st) : null;
    if (ak && ak.stav === 'lano') { lanoTiky = Math.max(-30, Math.min(30, lanoTiky + (e.deltaY < 0 ? 7 : -7))); return; }
    const z0 = kam.z;
    kam.z = Math.max(minZ(), Math.min(3 * dpr, kam.z * Math.pow(1.0015, -e.deltaY)));
    // přiblížit k ukazateli
    kam.x = mys.wx - (mys.x - cw / 2) / kam.z; kam.y = mys.wy - (mys.y - ch / 2) / kam.z;
    if (kam.z !== z0) kam.rucne = true;
    omezKameru();
  }, { passive: false });

  // dotyková tlačítka
  function jeDotykove() { document.body.classList.add('dotykove'); hotbarZobrazen = getComputedStyle($('hotbar')).display !== 'none'; }
  window.addEventListener('touchstart', jeDotykove, { once: true, passive: true });
  if (matchMedia('(pointer: coarse)').matches) jeDotykove();
  document.addEventListener('visibilitychange', () => { if (document.hidden && st && !pauza && st.faze !== 'konec' && $('uvod').hidden) prepniPauzu(); });
  for (const id of ['dVlevo', 'dVpravo', 'dNahoru', 'dDolu', 'dStrel']) {
    const b = $(id);
    b.addEventListener('pointerdown', e => { e.preventDefault(); Z.odemkni(); klavesy[id] = true; b.classList.add('drzi'); if (id === 'dVlevo' || id === 'dVpravo') kam.rucne = false; });
    const pust = () => { klavesy[id] = false; b.classList.remove('drzi'); };
    b.addEventListener('pointerup', pust); b.addEventListener('pointercancel', pust); b.addEventListener('pointerleave', pust);
  }
  $('dSkok').addEventListener('pointerdown', e => { e.preventDefault(); if (lidskyTah()) st.vstup.skok = true; });
  $('dZpet').addEventListener('pointerdown', e => { e.preventDefault(); if (lidskyTah()) st.vstup.zpet = true; });
  $('dZbrane').addEventListener('pointerdown', e => { e.preventDefault(); prepniZbrane(); });
  $('dCas').addEventListener('pointerdown', e => {
    e.preventDefault(); if (!st) return;
    nastavCasovac(st.casovac % 5 + 1);
  });

  // ---------- nabídky lišty ----------
  function otevriNabidku(btn, nab) {
    const bylo = !nab.hidden;
    zavriNabidky();
    if (bylo) return;
    const r = btn.getBoundingClientRect();
    nab.hidden = false;
    nab.style.left = Math.max(4, Math.min(r.left, innerWidth - nab.offsetWidth - 4)) + 'px';
    nab.style.top = (r.bottom + 4) + 'px';
  }
  function zavriNabidky() { $('nabHra').hidden = true; $('nabPomoc').hidden = true; }
  $('btnHra').onclick = e => { e.stopPropagation(); otevriNabidku($('btnHra'), $('nabHra')); };
  $('btnPomoc').onclick = e => { e.stopPropagation(); otevriNabidku($('btnPomoc'), $('nabPomoc')); };
  document.addEventListener('click', e => { if (!e.target.closest('.nabidka')) zavriNabidky(); });
  $('nabHra').addEventListener('click', e => {
    const b = e.target.closest('[data-akce]'); if (!b) return;
    zavriNabidky();
    const a = b.dataset.akce;
    if (a === 'nova') ukazUvod();
    else if (a === 'odveta') { if (st) novaHra(); else ukazUvod(); }
    else if (a === 'pauza') prepniPauzu();
    else if (a === 'celkem') prepniCelek();
    else if (a === 'seznam') prepniSeznam();
    else if (a === 'zrychleni') { zrychleni = !zrychleni; b.textContent = zrychleni ? '⏩ ' + T('Rychlé tahy počítače: zapnuto') : '⏩ ' + T('Rychlé tahy počítače'); }
  });
  $('btnZbrane').onclick = () => prepniZbrane();
  // tlačítka lišty po kliknutí pustit fokus, jinak by mezerník (výstřel) mačkal i je
  document.querySelectorAll('.lista .tl, .nabidka .tl').forEach(b => b.addEventListener('click', () => b.blur()));
  $('btnZvuk').onclick = () => prepniZvuk();
  function prepniZvuk() { const z = Z.prepni(); $('btnZvuk').textContent = z ? '🔊' : '🔇'; }
  $('btnZvuk').textContent = Z.zapnuto() ? '🔊' : '🔇';
  function prepniPauzu() {
    if (!st || st.faze === 'konec' || !$('uvod').hidden) return;
    pauza = !pauza; $('pauza').hidden = !pauza;
    $('btnPauza').textContent = pauza ? '▶ ' + T('Pokračovat') : '⏸ ' + T('Pauza');
  }
  $('btnPauza').onclick = () => prepniPauzu();
  function prepniSeznam() { nastaveni.seznam = nastaveni.seznam === 0 ? 1 : 0; ulozNastaveni(); }
  function prepniCelek() {
    kam.celkem = !kam.celkem;
    if (kam.celkem) { kam.rucne = true; kam.z = minZ(); kam.x = SVET_W / 2; kam.y = SVET_H / 2; }
    else { kam.rucne = false; zakladniZoom(); kam.z = kam.cilZ; }
  }
  $('pokracovat').onclick = () => prepniPauzu();
  $('pauzaNova').onclick = () => { pauza = false; $('pauza').hidden = true; $('btnPauza').textContent = '⏸ ' + T('Pauza'); ukazUvod(); };
  $('start').onclick = () => novaHra();
  $('odveta').onclick = () => novaHra();
  $('dalsiKolo').onclick = () => novaHra(true);
  $('pokracovatUlozenou').onclick = () => pokracujHru();
  $('btnHudba').onclick = () => prepniHudbu();
  function prepniHudbu() { const z = Z.hudba.prepni(); $('btnHudba').classList.toggle('vyp', !z); $('btnHudba').title = z ? T('Hudba (N)') : T('Hudba vypnuta (N)'); }
  $('btnHudba').classList.toggle('vyp', !Z.hudba.zapnuto());
  $('noveNastaveni').onclick = () => ukazUvod();
  function ukazUvod() { $('konec').hidden = true; $('pauza').hidden = true; vykresliUvod(); $('uvod').hidden = false; }

  // ---------- panel zbraní ----------
  let ikonyUrl = [];
  function vykresliZbrane() {
    const m = $('zbraneMrizka');
    if (!ikonyUrl.length) ikonyUrl = K.ZBRANE.map(z => ikonaUrl(z.ikona, 96));
    const hb = $('hotbarZbrane'); hb.innerHTML = '';
    K.ZBRANE.forEach((z, i) => {
      if (z.id === 'vlajka' || z.id === 'preskok') return;
      const b = document.createElement('button'); b.type = 'button'; b.dataset.id = z.id;
      b.title = T(z.nazev) + ' – ' + T(z.popis); b.setAttribute('aria-label', T(z.nazev));
      b.innerHTML = `<img src="${ikonyUrl[i]}" alt=""><span class="n"></span>`;
      b.onclick = () => { if (st) K.zvolZbran(st, z.id); aktualizujZbrane(); b.blur(); };
      hb.appendChild(b);
    });
    m.innerHTML = '';
    K.ZBRANE.forEach((z, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.id = z.id;
      b.title = T(z.nazev); b.setAttribute('aria-label', T(z.nazev));
      b.innerHTML = `<img src="${ikonyUrl[i]}" alt=""><span class="n"></span>`;
      b.onclick = () => { if (st && K.zvolZbran(st, z.id)) { $('zbrane').hidden = true; } };
      b.onmouseenter = () => popisZbrane(z);
      b.onfocus = () => popisZbrane(z);
      m.appendChild(b);
    });
    aktualizujZbrane();
  }
  function popisZbrane(z) {
    const n = st ? st.tymy[st.tymNaTahu >= 0 ? st.tymNaTahu : 0].zbrane[z.id] : -1;
    $('zbranePopis').innerHTML = `<b>${T(z.nazev)}</b> ${n < 0 ? '(∞)' : '(' + n + '×)'}<br>${T(z.popis)}`;
  }
  function aktualizujZbrane() {
    if (!st) return;
    const t = st.tymy[st.tymNaTahu >= 0 ? st.tymNaTahu : 0];
    const muze = lidskyTah() && st.faze === 'tah';
    for (const b of document.querySelectorAll('#zbraneMrizka button, #hotbarZbrane button')) {
      const n = t.zbrane[b.dataset.id];
      b.querySelector('.n').textContent = n < 0 ? '∞' : n;
      b.disabled = !muze || n === 0;
      b.setAttribute('aria-pressed', st.zbran === b.dataset.id);
    }
    popisZbrane(K.ZBRAN[st.zbran]);
    const zb = K.ZBRAN[st.zbran];
    $('hbCas').textContent = '⏱ ' + st.casovac + ' s';
    $('hbCas').classList.toggle('slabe', !zb.casovac);
    for (const id of ['hbSkok', 'hbZpet', 'hbPreskok', 'hbVlajka', 'hbCas']) $(id).disabled = !muze;
  }
  function nastavCasovac(n) {
    if (!st) return;
    st.casovac = Math.max(1, Math.min(5, n));
    pridejHlasku(T('Časovač: {n} s', { n: st.casovac }));
    aktualizujZbrane();
  }
  $('hbSkok').onclick = () => { if (lidskyTah()) { st.vstup.skok = true; chuzeCil = null; } };
  $('hbZpet').onclick = () => { if (lidskyTah()) { st.vstup.zpet = true; chuzeCil = null; } };
  $('hbCas').onclick = () => nastavCasovac(st ? st.casovac % 5 + 1 : 3);
  $('hbCas').addEventListener('wheel', e => { e.preventDefault(); if (st) nastavCasovac(st.casovac + (e.deltaY < 0 ? 1 : -1)); }, { passive: false });
  $('hbPreskok').onclick = () => { if (lidskyTah() && K.zvolZbran(st, 'preskok')) pulsStrel = 2; };
  $('hbVlajka').onclick = async () => {
    if (!lidskyTah()) return;
    const t = st.tymy[st.tymNaTahu];
    if (await Dialog.potvrd(T('Opravdu se tým {t} vzdává?', { t: t.nazev }))) { if (K.zvolZbran(st, 'vlajka')) pulsStrel = 2; }
  };
  for (const b of document.querySelectorAll('#hotbar button')) b.addEventListener('click', () => b.blur());
  function prepniZbrane() {
    if (!st) return;
    const p = $('zbrane');
    p.hidden = !p.hidden;
    if (!p.hidden) aktualizujZbrane();
  }

  // ---------- hlášky, částice ----------
  function pridejHlasku(text, barva) { hlasky.push({ text, barva: barva || '#fff', t: 0 }); if (hlasky.length > 4) hlasky.shift(); }
  function castice1(o) { castice.push(Object.assign({ t: 0, zivot: 1, vx: 0, vy: 0, g: 0, r: 3, barva: '#fff', typ: 'kruh' }, o)); }
  function barvaTerenu(x, y) {
    x = x | 0; y = y | 0;
    if (!barvyTerenu || x < 0 || y < 0 || x >= SVET_W || y >= SVET_H) return '#7a5a3a';
    const p = (y * SVET_W + x) * 4;
    if (barvyTerenu[p + 3] < 100) return '#7a5a3a';
    return `rgb(${barvyTerenu[p]},${barvyTerenu[p + 1]},${barvyTerenu[p + 2]})`;
  }
  function jmenoKrecka(k) { return k.jmeno; }
  function tymOf(k) { return st.tymy[k.tym]; }

  // Terén se přepíše po pixelech přesně podle masky jádra: díra má ostrou hranu,
  // kolem ní tvrdý ohořelý lem (dvě pásma, bez přechodu).
  function vyrizniTeren(x, y, r, ohoreni) {
    const lem = ohoreni ? 6 : 2;
    const x0 = Math.max(0, Math.floor(x - r - lem - 1)), y0 = Math.max(0, Math.floor(y - r - lem - 1));
    const x1 = Math.min(SVET_W, Math.ceil(x + r + lem + 1)), y1 = Math.min(SVET_H, Math.ceil(y + r + lem + 1));
    const w = x1 - x0, h = y1 - y0;
    if (w <= 0 || h <= 0) return;
    const im = tctx.getImageData(x0, y0, w, h), d = im.data, m = st.maska;
    const r1 = (r + lem * 0.4) ** 2, r2 = (r + lem) ** 2;
    for (let yy = 0; yy < h; yy++) {
      const wy2 = y0 + yy, dy = wy2 - y;
      for (let xx = 0; xx < w; xx++) {
        const wx2 = x0 + xx, p = (yy * w + xx) * 4;
        if (!m[wy2 * SVET_W + wx2]) { d[p + 3] = 0; continue; }
        if (!d[p + 3]) continue;
        d[p + 3] = 255;   // žádné poloprůhledné okraje
        const dd = (wx2 - x) ** 2 + dy * dy;
        if (dd < r1) { d[p] *= 0.32; d[p + 1] *= 0.28; d[p + 2] *= 0.26; }
        else if (dd < r2) { d[p] *= 0.6; d[p + 1] *= 0.55; d[p + 2] *= 0.5; }
      }
    }
    tctx.putImageData(im, x0, y0);
    miniStara = true;
  }

  function zpracujUdalosti() {
    for (const u of st.udalosti) {
      switch (u.typ) {
        case 'vyrez': vyrizniTeren(u.x, u.y, u.r, false); break;
        case 'vybuch': {
          for (let i = 0; i < Math.min(30, 8 + u.r / 2); i++) {
            const a = Math.random() * Math.PI * 2, sp = 80 + Math.random() * 260 * (u.r / 40);
            castice1({ x: u.x, y: u.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, g: 600, r: 1.5 + Math.random() * 3, barva: barvaTerenu(u.x + Math.cos(a) * u.r * 0.7, u.y + Math.sin(a) * u.r * 0.7), zivot: 0.9 + Math.random() * 0.8, typ: 'drobek' });
          }
          for (let i = 0; i < 6 + u.r / 6; i++) {
            const a = Math.random() * Math.PI * 2, d = Math.random() * u.r * 0.6;
            castice1({ x: u.x + Math.cos(a) * d, y: u.y + Math.sin(a) * d, vx: Math.cos(a) * 30, vy: -20 - Math.random() * 40, r: u.r * (0.25 + Math.random() * 0.3), zivot: 0.9 + Math.random() * 0.9, typ: 'dym' });
          }
          castice1({ x: u.x, y: u.y, r: u.r * 1.25, zivot: 0.28, typ: 'zablesk' });
          castice1({ x: u.x, y: u.y, r: u.r, zivot: 0.35, typ: 'vlna' });
          for (let i = 0; i < 3 + u.r / 14; i++) {
            const a = Math.random() * Math.PI * 2, x = u.x + Math.cos(a) * u.r, y = u.y + Math.sin(a) * u.r * 0.9;
            if (st.maska[(y | 0) * SVET_W + (x | 0)] || Math.random() < 0.3) castice1({ x, y, r: 3 + Math.random() * 4, zivot: 2 + Math.random() * 3, typ: 'plamen' });
          }
          vyrizniTeren(u.x, u.y, u.r, true);
          kam.otres = Math.min(14, kam.otres + u.r / 5);
          kam.drzet = 0.7;
          Z.vybuch(u.r);
          break;
        }
        case 'zraneni': {
          const k = st.krecci[u.id];
          texty.push({ x: k.x, y: k.y - 40, text: '−' + u.z, barva: tymOf(k).barva, t: 0, velky: u.z >= 40 });
          zranenT[u.id] = 1.2; Z.au();
          chlupy(k.x, k.y - K.STRED_Y, Math.min(18, 3 + u.z / 4));
          if (u.z >= 20 && Math.random() < 0.55 && k.hp > 0) rekni(u.id, 'boli');
          break;
        }
        case 'utonul': {
          const k = st.krecci[u.id];
          splouchni(u.x, u.y, 18);
          for (let i = 0; i < 10; i++) castice1({ x: u.x + (Math.random() - 0.5) * 20, y: u.y + 10 + Math.random() * 20, vx: (Math.random() - 0.5) * 10, vy: -25 - Math.random() * 25, r: 2 + Math.random() * 3, zivot: 1.2 + Math.random(), typ: 'bublinka' });
          pridejHlasku(hlaska('utonul', { jmeno: jmenoKrecka(k), kde: T(mapa.vKapaline) }) + (mapa.utonuti ? ' ' + T(nahodne(mapa.utonuti)) : ''), tymOf(k).barva);
          Z.splouchnuti();
          break;
        }
        case 'splouchnuti': splouchni(u.x, u.y, 8); Z.splouchnuti(); break;
        case 'smrt': {
          const k = st.krecci[u.id];
          const ut = K.aktivniKrecek(st);
          if (ut && ut.zivy && ut.tym !== k.tym && Math.random() < 0.75) rekni(ut.id, 'zabil');
          komentuj('smrt', { jmeno: jmenoKrecka(k) }, tymOf(k).barva); Z.smrt();
          chlupy(k.x, k.y - K.STRED_Y, 30, true);
          break;
        }
        case 'tah': {
          const k = st.krecci[u.id], t = st.tymy[u.tym];
          banner = { text: T('Na tahu: {jmeno}', { jmeno: k.jmeno }), pod: t.nazev + (t.ai ? ' · 🤖' : ''), barva: t.barva, t: 0 };
          kam.rucne = false; kam.celkem = false; zakladniZoom(); kam.drzet = 0;
          $('zbrane').hidden = true;
          Z.tah(); aktualizujZbrane(); tahOd = performance.now(); chuzeCil = null; zonyTahu = new Set();
          if (Math.random() < 0.5) rekni(u.id, 'tah');
          if (st.tahu > 1) ulozHru();
          break;
        }
        case 'zona': {
          const k = st.krecci[u.id]; if (!k) break;
          if (u.zona === 'hlava') for (let i = 0; i < 6; i++) castice1({ x: k.x, y: k.y - K.VYSKA_ZASAHU + 4, vx: (Math.random() - 0.5) * 120, vy: -40 - Math.random() * 60, r: 2.5, barva: '#ffe36a', zivot: 0.7, typ: 'jiskra' });
          if (zonyTahu.has(u.zona)) break;
          zonyTahu.add(u.zona);
          const p2 = { jmeno: k.jmeno };
          if (u.zona === 'hlava') { komentuj('hlava', p2, '#ffb4a8'); if (Math.random() < 0.6) setTimeout(() => { if (st && k.zivy && k.hp > 0) rekni(k.id, 'hlavaBoli'); }, 350); }
          else if (u.zona === 'ocas' && Math.random() < 0.65) komentuj('ocas', p2, '#d0d0d0');
          else if (u.zona === 'telo' && Math.random() < 0.3) komentuj('telo', p2, '#d0d0d0');
          break;
        }
        case 'pad': if (u.z >= 12) komentuj('pad', { jmeno: st.krecci[u.id].jmeno }, tymOf(st.krecci[u.id]).barva); break;
        case 'konecTahu': {
          const k = st.krecci[u.id]; if (!k) break;
          const p2 = { jmeno: k.jmeno, n: u.skoda };
          if (u.zabiti >= 3) komentuj('masakr', { n: u.zabiti }, '#ffb4a8');
          else if (u.zabiti === 2) komentuj('dvoj', p2, '#ffb4a8');
          else if (u.skoda >= 80) komentuj('velka', p2, '#ffd080');
          else if (u.vlastni > 0 && u.skoda === 0) komentuj('sam', p2, '#ffb4a8');
          else if (u.zbran && u.skoda === 0 && u.vlastni === 0 && u.zbran !== 'preskok') komentuj('minul', p2, '#d0d0d0');
          else if (!u.zbran && u.casVyprsel && k.zivy) komentuj('cas', p2, '#d0d0d0');
          break;
        }
        case 'vystrel':
          if (u.zb === 'preskok') komentuj('preskok', { jmeno: K.aktivniKrecek(st).jmeno }, '#d0d0d0');
          if (u.zb === 'petarda' && Math.random() < 0.7) rekni(st.aktivni, 'petarda');
          else if (u.zb === 'cap' && Math.random() < 0.75) rekni(st.aktivni, 'nalet');
          else if (u.zb === 'samopal' && Math.random() < 0.6) rekni(st.aktivni, 'davka');
          else if (['mrkev', 'orisek', 'siska', 'meloun', 'vcela', 'pistole'].includes(u.zb) && Math.random() < 0.25) rekni(st.aktivni, 'strelba');
          if (u.zb === 'hrach' || u.zb === 'pistole' || u.zb === 'samopal') { /* zvuk až s ranou */ } else if (u.zb === 'cap') Z.cap(); else if (u.zb === 'teleport') Z.teleport();
          else if (u.zb === 'vrtak') Z.vrtak(); else if (u.zb !== 'preskok' && u.zb !== 'vlajka' && u.zb !== 'prkno') Z.vystrel();
          kam.rucne = false;
          aktualizujZbrane();
          break;
        case 'paprsek':
          castice1({ x: u.x1, y: u.y1, x2: u.x2, y2: u.y2, zivot: u.zb === 'samopal' ? 0.08 : 0.16, typ: 'paprsek' });
          castice1({ x: u.x1, y: u.y1, r: u.zb === 'hrach' ? 9 : 6, zivot: 0.07, typ: 'zablesk' });
          if (u.zb === 'pistole') Z.pistole(); else if (u.zb === 'samopal') Z.samopal(); else Z.hrach();
          break;
        case 'odraz': Z.odraz(); break;
        case 'skok': Z.skok(); break;
        case 'dopad': if (u.v > 260) { for (let i = 0; i < 6; i++) castice1({ x: u.x, y: u.y, vx: (Math.random() - 0.5) * 80, vy: -Math.random() * 40, r: 5, zivot: 0.5, typ: 'dym' }); Z.dopad(); } break;
        case 'drobky': castice1({ x: u.x + (Math.random() - 0.5) * 14, y: u.y, vx: (Math.random() - 0.5) * 120, vy: -60 - Math.random() * 80, g: 500, r: 2, barva: barvaTerenu(u.x, u.y + 6), zivot: 0.7, typ: 'drobek' }); if (st.tik % 12 === 0) Z.vrtak(); break;
        case 'bedna': komentuj(u.zbran ? 'zbran' : 'zdravi', { zbran: u.zbran ? T(K.ZBRAN[u.zbran].nazev) : '' }, '#ffe066'); texty.push({ x: u.x, y: u.y - 30, text: u.zbran ? '+1 ' + T(K.ZBRAN[u.zbran].nazev) : u.text, barva: '#ffe066', t: 0 }); Z.bedna(); break;
        case 'bednaPada': komentuj('bednaPada'); break;
        case 'past': Z.past(); break;
        case 'nelze': pridejHlasku(T(u.text), '#ffb4a8'); Z.nelze(); break;
        case 'teleport':
          if (Math.random() < 0.6) setTimeout(() => { if (st) rekni(st.aktivni, 'teleport'); }, 250);
          for (let i = 0; i < 24; i++) {
            const [x, y] = i % 2 ? [u.x, u.y - 10] : [u.x2, u.y2 - 10];
            const a = Math.random() * 7;
            castice1({ x, y, vx: Math.cos(a) * 60, vy: Math.sin(a) * 60, r: 2.5, barva: '#ffe36a', zivot: 0.8, typ: 'jiskra' });
          }
          break;
        case 'prkno': nakresliPrkno(tctx, u.x, u.y, u.uhel, u.d, u.s); miniStara = true; Z.prkno(); break;
        case 'uder': Z.uder(); for (let i = 0; i < 5; i++) castice1({ x: u.x, y: u.y, vx: (Math.random() - 0.5) * 160, vy: -Math.random() * 120, r: 3, barva: '#ffe36a', zivot: 0.6, typ: 'jiskra' }); break;
        case 'vodaStoupa': komentuj('voda', null, '#a8d8ff'); break;
        case 'vzdal': komentuj('vzdal', { t: st.tymy[u.tym].nazev }, st.tymy[u.tym].barva); break;
        case 'konec':
          konecZa = 2.2; Z.konec(); smazUlozenou();
          if (u.vitez >= 0) komentuj('vyhra', { t: st.tymy[u.vitez].nazev }, st.tymy[u.vitez].barva); else komentuj('remiza');
          for (const k of st.krecci) if (k.zivy && k.tym === u.vitez) { rekni(k.id, 'vitez'); break; }
          break;
        case 'lano': Z.lano(); if (Math.random() < 0.4) rekni(st.aktivni, 'lano'); break;
        case 'lahev':
          Z.lahev();
          if (Math.random() < 0.6) komentuj('barel', null, '#ffd080');
          for (let i = 0; i < 16; i++) {
            const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 200;
            castice1({ x: u.x, y: u.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 100, g: 500, r: 1.5 + Math.random() * 2.5, barva: i % 3 ? '#ffe45c' : '#e8fbff', zivot: 0.8 + Math.random() * 0.5, typ: 'kapka' });
          }
          break;
      }
    }
    st.udalosti.length = 0;
  }

  function splouchni(x, y, n) {
    const c = mapa.voda[1];
    for (let i = 0; i < n; i++) castice1({ x: x + (Math.random() - 0.5) * 16, y, vx: (Math.random() - 0.5) * 140, vy: -120 - Math.random() * 220, g: 700, r: 2 + Math.random() * 3, barva: c, zivot: 1, typ: 'kapka' });
  }

  // šupiny (a při smrti i pár kapek) – brutalita v kreslené podobě
  function chlupy(x, y, n, smrt) {
    const barvy = ['#3f8a2e', '#6cbf3a', '#2d5e22', '#a8e070'];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * (smrt ? 320 : 200);
      castice1({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120, g: 380, r: 2 + Math.random() * 2.5, barva: barvy[i % 4], zivot: 1 + Math.random() * 1.2, typ: 'chlup', rot: Math.random() * 6 });
    }
    if (smrt) for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2, sp = 80 + Math.random() * 220;
      castice1({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 140, g: 600, r: 1.5 + Math.random() * 2, barva: '#a01818', zivot: 0.9 + Math.random() * 0.6, typ: 'kapka' });
    }
  }

  function nakresliPrkno(c, x, y, uhel, d, s) {
    c.save(); c.translate(x, y); c.rotate(uhel);
    const gr = c.createLinearGradient(0, -s / 2, 0, s / 2);
    gr.addColorStop(0, '#9aa0a6'); gr.addColorStop(0.5, '#5c6268'); gr.addColorStop(1, '#3a3e42');
    c.fillStyle = gr; c.fillRect(-d / 2, -s / 2, d, s);
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(-d / 2, -s / 2, d, 1);
    c.fillStyle = '#2a2d30'; c.fillRect(-d / 2, -0.5, d, 1);
    c.fillStyle = '#8a4a22'; for (let i = -d / 2 + 6; i < d / 2 - 3; i += 11) { c.beginPath(); c.arc(i, -s / 2 + 1.6, 0.9, 0, 7); c.arc(i, s / 2 - 1.6, 0.9, 0, 7); c.fill(); }
    c.restore();
  }

  // ---------- kamera ----------
  function omezKameru() {
    const pulW = cw / 2 / kam.z, pulH = ch / 2 / kam.z;
    kam.x = Math.max(Math.min(pulW - 100, SVET_W / 2), Math.min(Math.max(SVET_W - pulW + 100, SVET_W / 2), kam.x));
    const horni = -300 + pulH, dolni = SVET_H + 40 - pulH;
    kam.y = dolni < horni ? (horni + dolni) / 2 : Math.max(horni, Math.min(dolni, kam.y));
  }
  function krokKamery(dt) {
    if (!st) return;
    kam.otres = Math.max(0, kam.otres - dt * 30);
    kam.drzet = Math.max(0, kam.drzet - dt);
    if (kam.rucne) { omezKameru(); return; }
    let cil = null;
    const strela = st.strely.find(s => s.typ !== 'cap') || st.strely[0];
    if (strela && strela.typ === 'cap') cil = { x: Math.max(strela.cilX - 400, Math.min(strela.cilX + 400, strela.x)), y: strela.cilY - 120 };
    else if (strela) cil = { x: strela.x, y: strela.y };
    else if (kam.drzet > 0) cil = null;
    else {
      const k = K.aktivniKrecek(st);
      const letici = st.krecci.find(x => x.zivy && !x.naZemi && x.id !== st.aktivni);
      if (k && k.zivy && (st.faze === 'tah' || st.faze === 'ustup' || !letici)) cil = { x: k.x, y: k.y - 40 };
      else if (letici) cil = { x: letici.x, y: letici.y };
    }
    const f = 1 - Math.exp(-dt * (strela ? 6 : 3.5));
    kam.z += (kam.cilZ - kam.z) * (1 - Math.exp(-dt * 3));
    if (cil) { kam.x += (cil.x - kam.x) * f; kam.y += (cil.y - kam.y) * f; }
    omezKameru();
  }

  // ---------- kreslení ----------
  function kresliPozadi() {
    g.fillStyle = mapa.nebe; g.fillRect(0, 0, cw, ch);
    if (!pozadi) return;
    const s = Math.max(cw / pozadi.width, ch / pozadi.height) * 1.12;
    const w = pozadi.width * s, h = pozadi.height * s;
    const px = (kam.x / SVET_W - 0.5), py = (kam.y / SVET_H - 0.5);
    g.drawImage(pozadi, (cw - w) / 2 - px * (w - cw) * 0.9, (ch - h) / 2 - py * (h - ch) * 0.6, w, h);
  }

  function kresliTeren() {
    const x0 = wx(0), y0 = wy(0), x1 = wx(cw), y1 = wy(ch);
    const ax = Math.max(0, Math.floor(x0)), ay = Math.max(0, Math.floor(y0));
    const bx = Math.min(SVET_W, Math.ceil(x1)), by = Math.min(SVET_H, Math.ceil(y1));
    if (bx <= ax || by <= ay) return;
    g.imageSmoothingQuality = 'high';
    g.drawImage(teren, ax, ay, bx - ax, by - ay, sx(ax), sy(ay), (bx - ax) * kam.z, (by - ay) * kam.z);
  }

  function kresliVodu(cas, predni) {
    const y = sy(st.voda);
    if (y > ch + 20) return;
    const [c1, c2] = mapa.voda;
    g.save();
    g.globalAlpha = predni ? 0.55 : 1;
    g.beginPath();
    const krok = 16 * dpr;
    const faze = cas * (predni ? 2.2 : 1.4);
    g.moveTo(0, ch);
    for (let x = 0; x <= cw + krok; x += krok) {
      const w = wx(x);
      g.lineTo(x, y + (Math.sin(w * 0.03 + faze) * 3 + Math.sin(w * 0.011 - faze * 0.7) * 2 + (predni ? 6 : 0)) * kam.z);
    }
    g.lineTo(cw, ch); g.closePath();
    const gr = g.createLinearGradient(0, y, 0, y + 200 * kam.z);
    gr.addColorStop(0, c2); gr.addColorStop(0.15, c1); gr.addColorStop(1, c1);
    g.fillStyle = gr; g.fill();
    if (mapa.zhava && !predni) { g.globalAlpha = 0.25 + 0.1 * Math.sin(cas * 3); g.fillStyle = mapa.zhava; g.fill(); }
    g.restore();
    if (mapa.bubliny && predni) {
      g.fillStyle = 'rgba(255,255,255,.7)';
      for (let i = 0; i < 14; i++) {
        const bx = ((i * 197 + cas * 20) % (SVET_W + 200)) - 100;
        const by = st.voda + 4 + Math.sin(cas * 2 + i) * 3;
        g.beginPath(); g.arc(sx(bx), sy(by), (4 + (i % 3) * 2) * kam.z, 0, 7); g.fill();
      }
    }
  }

  function sprite(img, b, x, y, vyska, otocit, uhel, alfa, ref, stred) {
    const s = vyska / (ref || b[3]);
    const w = b[2] * s * kam.z, h = b[3] * s * kam.z;
    g.save();
    if (alfa != null) g.globalAlpha = alfa;
    g.translate(sx(x), sy(y));
    if (uhel) g.rotate(uhel);
    if (otocit) g.scale(-1, 1);
    g.drawImage(img, b[0], b[1], b[2], b[3], -w / 2, stred ? -h / 2 : -h, w, h);
    g.restore();
  }
  function ikona(i, x, y, vel, uhel, otocit, stred) {
    const [im, b] = ikonaZdroj(i);
    const s = vel / Math.max(b[2], b[3]) * kam.z;
    const w = b[2] * s, h = b[3] * s;
    g.save(); g.translate(sx(x), sy(y)); if (uhel) g.rotate(uhel); if (otocit) g.scale(-1, 1);
    g.drawImage(im, b[0], b[1], b[2], b[3], -w / 2, stred === false ? -h : -h / 2, w, h);
    g.restore();
  }

  function snimekKrecka(k, cas) {
    if (st.faze === 'konec' && st.vitez === k.tym) return 7;
    if (k.stav === 'lano') return k.vy < 0 ? 3 : 4;
    if (k.stav === 'vrtule') return 9;
    if (zranenT[k.id] > 0) return 5;
    if (!k.naZemi || k.stav === 'leti') return k.vy < 0 ? 3 : 4;
    if (k.stav === 'jde') return 1 + (Math.floor(k.x / 5) & 1);
    if (k.id === st.aktivni && st.faze === 'tah' && lidskyNeboAI()) return 6;
    if (k.id !== st.aktivni && st.faze === 'tah' && st.nastaveni.casTahu - st.tahCas > 12 && (k.id + st.tahu) % 3 === 0) return 8;
    return 0;
  }
  function lidskyNeboAI() { return true; }

  // úhel natočení ikony vzhledem k jejímu kresbě (mrkev míří vpravo nahoru)
  const ZAKL_UHEL = {};   // ikony zbraní míří doprava

  function kresliLana() {
    for (const k of st.krecci) {
      if (!k.zivy || !k.lano) continue;
      const x1 = sx(k.x + k.smer * 3), y1 = sy(k.y - 16), x2 = sx(k.lano.x), y2 = sy(k.lano.y);
      g.lineCap = 'round';
      g.strokeStyle = '#4a3018'; g.lineWidth = 3.2 * kam.z; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
      g.strokeStyle = '#c99a5a'; g.lineWidth = 1.6 * kam.z; g.setLineDash([3 * kam.z, 2 * kam.z]); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#8a8f98'; g.beginPath(); g.arc(x2, y2, 3 * kam.z, 0, 7); g.fill();
    }
  }

  const HL = window.KRECCI_HLASKY;
  // komentátor: náhodná hláška z kategorie, s dosazením a překladem
  const naposled = {};
  function hlaska(druh, p) {
    const a = HL[druh];
    if (!Array.isArray(a)) return T(a, p);
    // neopakovat posledních pár hlášek z téže kategorie
    const nedavno = naposled[druh] || (naposled[druh] = []);
    let i, pokus = 0;
    do { i = Math.floor(Math.random() * a.length); } while (nedavno.includes(i) && ++pokus < 25);
    nedavno.push(i); if (nedavno.length > Math.min(6, a.length - 1)) nedavno.shift();
    return T(a[i], p);
  }
  function komentuj(druh, p, barva) { pridejHlasku(hlaska(druh, p), barva || '#fff'); }
  const nahodne = a => a[Math.floor(Math.random() * a.length)];
  function rekni(id, druh) {
    bubliny = bubliny.filter(b => b.id !== id);
    bubliny.push({ id, text: hlaska(druh), t: 0 });
  }
  function kresliBubliny(dt) {
    const fs = Math.max(10, 12 * Math.min(1.3, kam.z / dpr)) * dpr;
    g.font = `700 ${fs}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const b of bubliny) {
      b.t += dt;
      const k = st.krecci[b.id];
      if (!k || !k.zivy) { b.t = 99; continue; }
      const a = b.t < 0.15 ? b.t / 0.15 : b.t > 2.1 ? Math.max(0, 1 - (b.t - 2.1) / 0.3) : 1;
      const w = g.measureText(b.text).width + 14 * dpr, h = fs + 10 * dpr;
      const x = sx(k.x), y = sy(k.y - VYSKA_KRECKA - 6) - 2 * fs - 22 * dpr;
      g.globalAlpha = a;
      g.fillStyle = '#fff'; g.strokeStyle = '#333'; g.lineWidth = 1.5 * dpr;
      g.beginPath(); g.roundRect ? g.roundRect(x - w / 2, y - h / 2, w, h, 8 * dpr) : g.rect(x - w / 2, y - h / 2, w, h); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(x - 5 * dpr, y + h / 2 - 1); g.lineTo(x, y + h / 2 + 7 * dpr); g.lineTo(x + 5 * dpr, y + h / 2 - 1); g.fill();
      g.beginPath(); g.moveTo(x - 5 * dpr, y + h / 2); g.lineTo(x, y + h / 2 + 7 * dpr); g.lineTo(x + 5 * dpr, y + h / 2); g.stroke();
      g.fillStyle = '#222'; g.fillText(b.text, x, y + 1);
      g.globalAlpha = 1;
    }
    bubliny = bubliny.filter(b => b.t < 2.4);
  }

  // částice unášené větrem (podle mapy)
  const DRUH_CASTIC = { popel: 24, jiskra: 25, kapka: 26, bublina: 27 };
  function kresliVitr(dt) {
    if (!mapa.castice) return;
    if (mapa.castice === 'dest') return kresliDest(dt);
    const ik = DRUH_CASTIC[mapa.castice], stoupa = mapa.castice === 'jiskra' || mapa.castice === 'bublina';
    const x0 = wx(0), x1 = wx(cw), y0 = wy(0), y1 = wy(ch), sir = x1 - x0, vys = y1 - y0;
    while (vitrCastice.length < 24) vitrCastice.push({ x: x0 + Math.random() * sir, y: y0 + Math.random() * vys, f: Math.random() * 7, v: 0.6 + Math.random() * 0.8, r: Math.random() * 7 });
    for (const c of vitrCastice) {
      c.f += dt;
      c.x += (st.vitr * 170 * c.v + Math.sin(c.f * 1.3) * 14) * dt;
      c.y += ((stoupa ? -20 : 24) * c.v + Math.cos(c.f) * 8) * dt;
      c.r += dt * (st.vitr * 2.5 + 0.4);
      if (c.x < x0 - 30) c.x += sir + 60; else if (c.x > x1 + 30) c.x -= sir + 60;
      if (c.y < y0 - 30) c.y += vys + 60; else if (c.y > y1 + 30) c.y -= vys + 60;
      if (c.y > st.voda) continue;
      g.globalAlpha = mapa.castice === 'bublina' ? 0.6 : 0.85;
      ikona(ik, c.x, c.y, 6 + c.v * 5, c.r);
    }
    g.globalAlpha = 1;
  }

  // déšť: šikmé čárky, vítr je ohýbá
  function kresliDest(dt) {
    const x0 = wx(0), x1 = wx(cw), y0 = wy(0), y1 = wy(ch), sir = x1 - x0, vys = y1 - y0;
    while (vitrCastice.length < 90) vitrCastice.push({ x: x0 + Math.random() * sir, y: y0 + Math.random() * vys, v: 0.8 + Math.random() * 0.4 });
    const vx = st.vitr * 220, vy = 520;
    g.strokeStyle = 'rgba(170,185,200,.45)'; g.lineWidth = Math.max(1, 1.2 * dpr);
    g.beginPath();
    for (const c of vitrCastice) {
      c.x += vx * c.v * dt; c.y += vy * c.v * dt;
      if (c.y > Math.min(y1, st.voda)) { c.y = y0 - Math.random() * 40; c.x = x0 + Math.random() * sir; }
      if (c.x < x0 - 30) c.x += sir + 60; else if (c.x > x1 + 30) c.x -= sir + 60;
      g.moveTo(sx(c.x), sy(c.y)); g.lineTo(sx(c.x - vx * 0.025), sy(c.y - vy * 0.025));
    }
    g.stroke();
  }

  function kresliKrecky(cas) {
    const akt = K.aktivniKrecek(st);
    for (const k of st.krecci) {
      if (!k.zivy) continue;
      const snimek = snimekKrecka(k, cas);
      const b = ATLAS.krecek[snimek];
      const otocit = k.smer < 0;
      let vys = VYSKA_KRECKA * b[3] / ATLAS_REF();
      if (snimek === 0 || snimek === 6) vys *= 1 + Math.sin(cas * 3 + k.id) * 0.018;
      const ob = obrys(st.tymy[k.tym].barva), o = 1.4 * dpr / kam.z;
      if (!(!k.naZemi && k.stav === 'leti' && Math.hypot(k.vx, k.vy) > 330))
        for (const [dx, dy] of [[o, 0], [-o, 0], [0, o], [0, -o]]) sprite(ob, b, k.x + dx, k.y + 2 + dy, vys, otocit, 0, 0.95, b[3]);
      const toci = !k.naZemi && k.stav === 'leti' && Math.hypot(k.vx, k.vy) > 330;
      if (toci) { sprite(IMG.krecek, b, k.x, k.y - vys / 2, vys, otocit, k.animCas * 13 * (k.vx >= 0 ? 1 : -1), null, b[3], true); }
      else sprite(IMG.krecek, b, k.x, k.y + 2, vys, otocit, 0, null, b[3]);
      // zbraň v tlapkách
      if (k === akt && st.faze === 'tah' && k.naZemi && k.stav !== 'jde' && k.stav !== 'vrta') {
        const zb = K.ZBRAN[st.zbran];
        if (zb.druh === 'strela' || zb.druh === 'primo' || zb.druh === 'davka') {
          const zak = ZAKL_UHEL[zb.ikona] || 0;
          const h = K.hlaven(k), a = Math.atan2(h.dy, h.dx);
          // vlevo se ikona zrcadlí: zrcadlená míří na π − zak, proto natočit o a − π + zak
          if (k.smer > 0) ikona(zb.ikona, k.x + 8, k.y - K.HLAVEN_Y, 20, a - zak, false);
          else ikona(zb.ikona, k.x - 8, k.y - K.HLAVEN_Y, 20, a - Math.PI + zak, true);
        } else if (zb.druh !== 'nastroj' || zb.id === 'vrtak' || zb.id === 'vrtule') {
          ikona(zb.ikona, k.x + k.smer * 10, k.y - K.HLAVEN_Y, 15, 0, k.smer < 0);
        }
      }
      // jmenovka
      const t = st.tymy[k.tym];
      const hp = Math.max(0, Math.round(hpZobr[k.id] != null ? hpZobr[k.id] : k.hp));
      const ty = sy(k.y - VYSKA_KRECKA - 6);
      const fs = Math.max(10, 11 * Math.min(1.3, kam.z / dpr)) * dpr;
      g.font = `600 ${fs}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'bottom';
      const jm = k.jmeno, hpT = String(hp);
      const wj = g.measureText(jm).width, wh = g.measureText(hpT).width;
      const x = sx(k.x);
      g.fillStyle = 'rgba(0,0,0,.55)';
      zaoblene(x - wh / 2 - 4 * dpr, ty - fs - 2 * dpr, wh + 8 * dpr, fs + 3 * dpr, 4 * dpr);
      if (k === akt || kam.z / dpr > 0.7) zaoblene(x - wj / 2 - 4 * dpr, ty - 2 * fs - 5 * dpr, wj + 8 * dpr, fs + 3 * dpr, 4 * dpr);
      g.fillStyle = t.barva;
      g.fillText(hpT, x, ty);
      if (k === akt || kam.z / dpr > 0.7) g.fillText(jm, x, ty - fs - 3 * dpr);
      // šipka nad aktivním
      if (k === akt && (st.faze === 'tah') && st.nastaveni.casTahu - st.tahCas < 2.5) {
        const yy = ty - 2 * fs - 14 * dpr + Math.sin(cas * 8) * 4 * dpr;
        g.fillStyle = t.barva; g.beginPath(); g.moveTo(x - 8 * dpr, yy - 10 * dpr); g.lineTo(x + 8 * dpr, yy - 10 * dpr); g.lineTo(x, yy); g.fill();
      }
    }
  }
  function zaoblene(x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); g.fill(); }

  function kresliMireni(cas) {
    const k = K.aktivniKrecek(st);
    if (chuzeCil && k && k.zivy) {
      const x = sx(chuzeCil.x), y = sy(chuzeCil.y) - Math.abs(Math.sin(cas * 6)) * 6 * dpr;
      g.fillStyle = st.tymy[k.tym].barva; g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 1.5 * dpr;
      g.beginPath(); g.moveTo(x - 7 * dpr, y - 12 * dpr); g.lineTo(x + 7 * dpr, y - 12 * dpr); g.lineTo(x, y); g.closePath(); g.fill(); g.stroke();
    }
    if (!k || !k.zivy || st.faze !== 'tah' || !k.naZemi) return;
    const zb = K.ZBRAN[st.zbran];
    const t = st.tymy[k.tym];
    const h = K.hlaven(k, st);
    if (zb.druh === 'strela' || zb.druh === 'hod' || zb.druh === 'primo' || zb.druh === 'davka' || zb.druh === 'blizko') {
      const d = zb.druh === 'blizko' ? 26 : 52;
      const x = h.x + h.dx * d, y = h.y + h.dy * d;
      g.strokeStyle = t.barva; g.lineWidth = 2.5 * dpr;
      g.beginPath(); g.arc(sx(x), sy(y), 7 * kam.z, 0, 7); g.stroke();
      g.beginPath(); g.moveTo(sx(x) - 11 * kam.z, sy(y)); g.lineTo(sx(x) - 4 * kam.z, sy(y)); g.moveTo(sx(x) + 4 * kam.z, sy(y)); g.lineTo(sx(x) + 11 * kam.z, sy(y));
      g.moveTo(sx(x), sy(y) - 11 * kam.z); g.lineTo(sx(x), sy(y) - 4 * kam.z); g.moveTo(sx(x), sy(y) + 4 * kam.z); g.lineTo(sx(x), sy(y) + 11 * kam.z); g.stroke();
    }
    const mysSila = !st.nabiji && !prak && mysAktivni() && K.NABIJENA(zb) && !(zb.navadena && !st.cil);
    const silaZobr = prak ? prak.sila : (st.nabiji ? st.sila : mysSila ? silaMysi() : 0);
    if (mysSila) popisekSily = Math.round(silaZobr * 100) + ' %';
    if (prak) {
      g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 2 * dpr; g.setLineDash([5 * dpr, 4 * dpr]);
      g.beginPath(); g.moveTo(sx(k.x), sy(k.y - K.HLAVEN_Y)); g.lineTo(sx(prak.x), sy(prak.y)); g.stroke(); g.setLineDash([]);
    }
    if (nastaveni.draha > 0 && silaZobr > 0 && K.NABIJENA(zb) && lidskyTah()) kresliDrahu(k, zb, h, silaZobr);
    if (silaZobr > 0) {
      // klínek síly
      const n = 14, delka = 70 * silaZobr;
      for (let i = 0; i < n * silaZobr; i++) {
        const f = i / n;
        const x = h.x + h.dx * (14 + f * 70), y = h.y + h.dy * (14 + f * 70);
        g.fillStyle = `hsl(${55 - f * 55}, 95%, 55%)`;
        g.beginPath(); g.arc(sx(x), sy(y), (2 + f * 6) * kam.z, 0, 7); g.fill();
      }
      if (delka > 0 && st.tik % 6 === 0 && !mysSila) Z.nabijeni(silaZobr);
    }
    // cíl / prkno podle myši
    const cil = st.cil || (mys.uvnitr && lidskyTah() ? { x: mys.wx, y: mys.wy } : null);
    if (zb.id === 'prkno' && cil && lidskyTah()) {
      const ok = Math.hypot(cil.x - k.x, cil.y - (k.y - K.STRED_Y)) <= 190;
      g.save(); g.globalAlpha = 0.6;
      g.translate(sx(cil.x), sy(cil.y)); g.scale(kam.z, kam.z); g.translate(-cil.x, -cil.y);
      nakresliPrkno(g, cil.x, cil.y, st.prknoUhel, K.PRKNO_D, K.PRKNO_S);
      g.restore();
      g.strokeStyle = ok ? 'rgba(120,255,120,.8)' : 'rgba(255,90,90,.9)'; g.lineWidth = 2 * dpr;
      g.beginPath(); g.arc(sx(k.x), sy(k.y - K.STRED_Y), 190 * kam.z, 0, 7); g.setLineDash([6 * dpr, 6 * dpr]); g.stroke(); g.setLineDash([]);
    } else if ((zb.druh === 'cil' || zb.navadena) && cil) {
      const x = sx(cil.x), y = sy(cil.y), r = (12 + Math.sin(cas * 6) * 2) * kam.z;
      g.strokeStyle = st.cil ? t.barva : 'rgba(255,255,255,.75)'; g.lineWidth = 2.5 * dpr;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.moveTo(x - r * 1.6, y); g.lineTo(x + r * 1.6, y); g.moveTo(x, y - r * 1.6); g.lineTo(x, y + r * 1.6); g.stroke();
    }
  }

  function kresliDrahu(k, zb, h, sila) {
    const sp = K.STRELA_MAX * (0.12 + 0.88 * sila);
    const s = { x: h.x, y: h.y, vx: h.dx * sp, vy: h.dy * sp, t: 0, vitr: zb.vitr || 0, odraz: zb.odraz || 0,
      timer: zb.casovac ? st.casovac : 0, vlastnik: k.id, navadena: !!zb.navadena, cil: st.cil, tize: zb.id === 'meloun' ? 1.15 : 1,
      vrchol: zb.navadena && st.cil ? K.vrcholMezi(st, k.x, st.cil.x) : null };
    const limit = nastaveni.draha === 1 ? 0.45 : 7;
    for (let i = 0; i * K.DT < limit; i++) {
      const v = K.krokStrely(st, s, K.DT, true);
      if (i % 3 === 0) {
        const f = 1 - i * K.DT / limit;
        g.fillStyle = `rgba(255,255,255,${0.35 + 0.5 * f})`;
        g.beginPath(); g.arc(sx(s.x), sy(s.y), (1.5 + 1.5 * f) * dpr, 0, 7); g.fill();
      }
      if (v) {
        if (v !== 'pryc') { g.strokeStyle = '#fff'; g.lineWidth = 2 * dpr; const x = sx(v.x), y = sy(v.y), r = 5 * dpr; g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); }
        break;
      }
    }
  }

  function kresliStrely(cas) {
    for (const s of st.strely) {
      if (s.typ === 'cap') { ikona(K.ZBRAN.cap.ikona, s.x, s.y, 60, Math.sin(cas * 10) * 0.05, s.vx < 0); continue; }
      if (s.vejce) { ikona(23, s.x, s.y, 16, Math.atan2(s.vy, s.vx) - Math.PI / 2); continue; }
      if (s.frag) {
        const hori = s.zb.startsWith('meloun');
        g.fillStyle = hori ? (st.tik % 4 < 2 ? '#ffb030' : '#ff6a10') : '#3a3a3a';
        g.beginPath(); g.ellipse(sx(s.x), sy(s.y), 3 * kam.z, 3.5 * kam.z, Math.atan2(s.vy, s.vx), 0, 7); g.fill();
        if (hori && st.tik % 3 === 0) castice1({ x: s.x, y: s.y, vx: 0, vy: -10, r: 3, zivot: 0.5, typ: 'dym' });
        continue;
      }
      const zb = K.ZBRAN[s.zb];
      if (!zb) continue;
      if (zb.id === 'mrkev') {
        ikona(zb.strelaIkona, s.x, s.y, 22, s.uhel);
        if (st.tik % 2 === 0) castice1({ x: s.x - Math.cos(s.uhel) * 8, y: s.y - Math.sin(s.uhel) * 8, vx: (Math.random() - 0.5) * 20, vy: -10, r: 3 + Math.random() * 3, zivot: 0.6, typ: 'dym' });
      } else if (zb.id === 'vcela') {
        if (s.cil) {
          const x = sx(s.cil.x), y = sy(s.cil.y), r = (11 + Math.sin(cas * 12) * 2) * kam.z;
          g.strokeStyle = 'rgba(255,60,40,.9)'; g.lineWidth = 2 * dpr;
          g.beginPath(); g.arc(x, y, r, 0, 7); g.moveTo(x - r * 1.5, y); g.lineTo(x - r * 0.5, y); g.moveTo(x + r * 0.5, y); g.lineTo(x + r * 1.5, y);
          g.moveTo(x, y - r * 1.5); g.lineTo(x, y - r * 0.5); g.moveTo(x, y + r * 0.5); g.lineTo(x, y + r * 1.5); g.stroke();
        }
        ikona(K.ZBRAN.vcela.strelaIkona, s.x, s.y, 22, s.vx < 0 ? Math.atan2(s.vy, s.vx) - Math.PI : Math.atan2(s.vy, s.vx), s.vx < 0);
      } else {
        const vel = zb.id === 'meloun' ? 22 : 14;
        ikona(zb.ikona, s.x, s.y, vel, s.uhel);
        if (s.timer) {
          const zbyva = Math.max(0, Math.ceil(s.timer - s.t));
          textSvet(String(zbyva), s.x, s.y - 16, '#fff', 11);
        }
      }
    }
  }

  function kresliPredmety(cas) {
    for (const o of st.predmety) {
      if (o.typ === 'bedna') {
        const i = o.druh === 'zdravi' ? 12 : o.druh === 'zbran' ? 13 : 14;
        if (o.padak) {
          const b = ATLAS.krecek[10];
          // list nad bednou: horní třetina snímku padáku
          const s = 34 / b[2] * kam.z;
          g.save(); g.translate(sx(o.x), sy(o.y - 16)); g.rotate(Math.sin(cas * 2 + o.x) * 0.12);
          g.drawImage(IMG.krecek, b[0], b[1], b[2], b[3] * 0.42, -b[2] * s / 2, -b[3] * 0.42 * s - 4 * kam.z, b[2] * s, b[3] * 0.42 * s);
          g.restore();
        }
        sprite(IMG.krecek, ATLAS.krecek[i], o.x, o.y + 1, 18, false);
      } else if (o.typ === 'past') {
        ikona(K.ZBRAN.past.ikona, o.x, o.y + 1, 18, 0, false, false);
        if (o.t > 2 && o.spusteno == null && Math.floor(cas * 2) % 2 === 0) { g.fillStyle = '#ff3b30'; g.beginPath(); g.arc(sx(o.x + 6), sy(o.y - 9), 2 * kam.z, 0, 7); g.fill(); }
        if (o.spusteno != null) textSvet('!', o.x, o.y - 18, '#ff5040', 14);
      } else if (o.typ === 'petarda') {
        ikona(K.ZBRAN.petarda.ikona, o.x, o.y + 1, 18, 0, false, false);
        textSvet(String(Math.max(0, Math.ceil(5 - o.t))), o.x, o.y - 22, '#fff', 12);
        if (st.tik % 3 === 0) castice1({ x: o.x + 5, y: o.y - 18, vx: (Math.random() - 0.5) * 60, vy: -40 - Math.random() * 40, g: 200, r: 1.5, barva: '#ffd34d', zivot: 0.4, typ: 'jiskra' });
      } else if (o.typ === 'lahev') {
        ikona(20, o.x, o.y + 1, 20, 0, false, false);
      } else if (o.typ === 'hrob') {
        sprite(IMG.krecek, ATLAS.krecek[11], o.x, o.y + 1, 18, false);
        g.fillStyle = st.tymy[o.tym].barva; g.beginPath(); g.arc(sx(o.x), sy(o.y - 9), 2.2 * kam.z, 0, 7); g.fill();
      }
    }
  }

  function textSvet(t, x, y, barva, vel) {
    const fs = Math.max(9 * dpr, vel * kam.z);
    g.font = `700 ${fs}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(t, sx(x), sy(y));
    g.fillStyle = barva; g.fillText(t, sx(x), sy(y));
  }

  function kresliCastice(dt) {
    for (const c of castice) {
      c.t += dt;
      c.vy += c.g * dt; c.x += c.vx * dt; c.y += c.vy * dt;
      const f = 1 - c.t / c.zivot;
      if (f <= 0) continue;
      if (c.typ === 'chlup') {
        g.save(); g.globalAlpha = Math.min(1, f * 1.6);
        g.translate(sx(c.x), sy(c.y)); g.rotate(c.rot + c.t * 6);
        g.strokeStyle = c.barva; g.lineWidth = Math.max(1, 1.4 * kam.z); g.lineCap = 'round';
        g.beginPath(); g.moveTo(-c.r * kam.z, 0); g.quadraticCurveTo(0, -c.r * 0.8 * kam.z, c.r * kam.z, 0); g.stroke();
        g.restore();
        continue;
      }
      if (c.typ === 'plamen') {
        const bl = Math.sin(c.t * 25 + c.x) * 0.3 + 0.7;
        g.fillStyle = `rgba(255,${120 + 80 * bl | 0},20,${0.85 * Math.min(1, f * 3)})`;
        const v = c.r * (0.6 + bl * 0.6) * kam.z;
        g.fillRect(sx(c.x) - v / 2, sy(c.y) - v * 1.4, v, v * 1.4);
        if (Math.random() < 0.08) castice1({ x: c.x, y: c.y - c.r, vx: (Math.random() - 0.5) * 10, vy: -30, r: 3, zivot: 1.2, typ: 'dym' });
        continue;
      }
      if (c.typ === 'dym') {
        g.fillStyle = `rgba(28,26,24,${0.55 * f})`;
        g.beginPath(); g.arc(sx(c.x), sy(c.y), c.r * (1.6 - f * 0.6) * kam.z, 0, 7); g.fill();
      } else if (c.typ === 'zablesk') {
        const r = c.r * kam.z * (1.1 - f * 0.3);
        const gr = g.createRadialGradient(sx(c.x), sy(c.y), 0, sx(c.x), sy(c.y), r);
        gr.addColorStop(0, `rgba(255,250,210,${f})`); gr.addColorStop(0.4, `rgba(255,190,60,${f * 0.9})`); gr.addColorStop(1, 'rgba(255,90,20,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(sx(c.x), sy(c.y), r, 0, 7); g.fill();
      } else if (c.typ === 'vlna') {
        g.strokeStyle = `rgba(255,255,255,${0.6 * f})`; g.lineWidth = 3 * dpr * f + 0.5;
        g.beginPath(); g.arc(sx(c.x), sy(c.y), c.r * (1 + (1 - f) * 1.3) * kam.z, 0, 7); g.stroke();
      } else if (c.typ === 'bublinka') {
        g.strokeStyle = `rgba(255,255,255,${0.8 * f})`; g.lineWidth = 1.2 * dpr;
        g.beginPath(); g.arc(sx(c.x + Math.sin(c.t * 6) * 3), sy(c.y), c.r * kam.z, 0, 7); g.stroke();
      } else if (c.typ === 'paprsek') {
        g.strokeStyle = `rgba(255,226,140,${f})`; g.lineWidth = 1.6 * dpr;
        g.beginPath(); g.moveTo(sx(c.x), sy(c.y)); g.lineTo(sx(c.x2), sy(c.y2)); g.stroke();
      } else {
        g.globalAlpha = Math.min(1, f * 1.5);
        g.fillStyle = c.barva;
        g.beginPath(); g.arc(sx(c.x), sy(c.y), c.r * kam.z, 0, 7); g.fill();
        g.globalAlpha = 1;
      }
    }
    castice = castice.filter(c => c.t < c.zivot && c.y < SVET_H + 200);
    if (castice.length > 700) castice.splice(0, castice.length - 700);
  }

  function kresliTexty(dt) {
    for (const t of texty) {
      t.t += dt;
      textSvet(t.text, t.x, t.y - t.t * 30, t.barva, t.velky ? 22 : 15);
    }
    texty = texty.filter(t => t.t < 1.6);
  }

  // ---------- HUD ----------
  // rozvržení: široký displej = týmy dole uprostřed, vítr vpravo dole;
  // úzký / dotykový = vše nahoře (dole jsou tlačítka): zbraň vlevo, minimapa vpravo,
  // pod ní vítr, pod zbraní týmy
  function rozvrzeni() {
    const p = 10 * dpr, uzky = cw / dpr < 700, dotyk = document.body.classList.contains('dotykove');
    const miniS = dpr * (uzky ? Math.min(0.6, (cw / dpr * 0.36) / 220) : 0.85);
    const miniW = 220 * miniS, miniH = Math.round(220 * SVET_H / SVET_W) * miniS;
    const L = { p, uzky, dotyk, mini: { x: cw - miniW - p, y: p, w: miniW, h: miniH } };
    L.zbran = { x: p, y: p, w: Math.min(210 * dpr, cw - miniW - 3 * p), h: 44 * dpr };
    const sirkaTymu = uzky ? Math.min(180 * dpr, L.zbran.w) : Math.min(220 * dpr, cw * 0.36);
    if (uzky || dotyk || hotbarZobrazen) {
      L.vitr = { x: cw - p - Math.min(150 * dpr, miniW), y: p + miniH + 24 * dpr, w: Math.min(150 * dpr, miniW) };
      L.tymy = { x: p, y: p + L.zbran.h + 8 * dpr, w: sirkaTymu };
      L.cas = { x: p + 22 * dpr, y: L.tymy.y + st.tymy.length * 15 * dpr + 30 * dpr };
      if (hotbarZobrazen && !uzky && !dotyk) {
        L.tymy = { x: (cw - sirkaTymu) / 2, y: p, w: sirkaTymu };
        L.cas = { x: p + 22 * dpr, y: ch - p - 22 * dpr };
      }
    } else {
      L.vitr = { x: cw - p - 150 * dpr, y: ch - p - 14 * dpr, w: 150 * dpr };
      L.tymy = { x: (cw - sirkaTymu) / 2, y: ch - p - st.tymy.length * 15 * dpr, w: sirkaTymu };
      L.cas = { x: p + 22 * dpr, y: ch - p - 22 * dpr };
    }
    return L;
  }

  let popisekSily = null;
  function kresliHud(dt, cas) {
    const L = rozvrzeni();
    if (popisekSily && mys.uvnitr) {
      g.font = `700 ${13 * dpr}px system-ui, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.lineWidth = 3 * dpr; g.strokeStyle = '#000'; g.strokeText(popisekSily, mys.x + 14 * dpr, mys.y - 14 * dpr);
      g.fillStyle = '#ffcc33'; g.fillText(popisekSily, mys.x + 14 * dpr, mys.y - 14 * dpr);
    }
    const k = K.aktivniKrecek(st);
    const t = k ? st.tymy[k.tym] : null;
    const p = 10 * dpr;
    g.textBaseline = 'middle';
    // časovač tahu
    if (t) {
      const r = 22 * dpr, x = L.cas.x, y = L.cas.y;
      g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      g.strokeStyle = st.faze === 'ustup' ? '#ffd34d' : t.barva; g.lineWidth = 3 * dpr; g.beginPath(); g.arc(x, y, r - 2 * dpr, 0, 7); g.stroke();
      const sek = st.faze === 'ustup' ? Math.ceil(st.ustupCas) : st.faze === 'tah' ? Math.ceil(Math.max(0, st.tahCas)) : '…';
      g.fillStyle = sek !== '…' && sek <= 5 && st.faze === 'tah' ? '#ff6b5a' : '#fff';
      g.font = `700 ${18 * dpr}px system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(String(sek), x, y + 1);
      if (st.faze === 'tah' && sek <= 5 && sek !== posledniTik) { posledniTik = sek; Z.tik(); }
    }
    // vítr
    {
      const w = L.vitr.w, h = 14 * dpr, x = L.vitr.x, y2 = L.vitr.y;
      g.fillStyle = 'rgba(0,0,0,.55)'; zaoblene(x - 4 * dpr, y2 - 4 * dpr, w + 8 * dpr, h + 8 * dpr, 6 * dpr);
      const sila = st.vitr * w / 2;
      const gr = g.createLinearGradient(x + w / 2, 0, x + w / 2 + sila, 0);
      gr.addColorStop(0, 'rgba(120,200,255,.3)'); gr.addColorStop(1, 'rgba(120,200,255,1)');
      g.fillStyle = gr;
      g.fillRect(Math.min(x + w / 2, x + w / 2 + sila), y2, Math.abs(sila), h);
      g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(x + w / 2 - 1, y2 - 2 * dpr, 2, h + 4 * dpr);
      g.fillStyle = '#fff'; g.font = `600 ${10 * dpr}px system-ui, sans-serif`; g.textAlign = 'center';
      const sipky = st.vitr === 0 ? T('bezvětří') : (st.vitr > 0 ? '» ' : '« ') + Math.round(Math.abs(st.vitr) * 100) + ' %';
      g.fillText(T('Vítr') + ' ' + sipky, x + w / 2, y2 - 12 * dpr);
    }
    // týmy
    {
      const tymy = st.tymy.map(tm => ({ tm, hp: tm.krecci.reduce((a, id) => a + Math.max(0, st.krecci[id].zivy ? Math.round(hpZobr[id]) : 0), 0) }));
      const max = Math.max(1, ...st.tymy.map(tm => tm.krecci.length * st.nastaveni.hp));
      const sirka = L.tymy.w;
      let y = L.tymy.y;
      const x = L.tymy.x;
      g.font = `600 ${10 * dpr}px system-ui, sans-serif`;
      for (const { tm, hp } of tymy) {
        g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(x - 2 * dpr, y - 1 * dpr, sirka + 4 * dpr, 13 * dpr);
        g.fillStyle = tm.barva; g.fillRect(x, y + 1 * dpr, sirka * Math.min(1, hp / max), 9 * dpr);
        g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(tm.nazev + (st.tymNaTahu === tm.id ? ' ◀' : ''), x + 4 * dpr, y + 6 * dpr);
        g.textAlign = 'right'; g.fillText(String(hp), x + sirka - 3 * dpr, y + 6 * dpr);
        y += 15 * dpr;
      }
    }
    // zbraň
    if (k && st.faze !== 'konec') {
      const zb = K.ZBRAN[st.zbran];
      const n = t.zbrane[zb.id];
      const x = L.zbran.x, y = L.zbran.y;
      const w = L.zbran.w, h = L.zbran.h;
      g.fillStyle = 'rgba(0,0,0,.5)'; zaoblene(x, y, w, h, 8 * dpr);
      const [im, b] = ikonaZdroj(zb.ikona), s = 34 * dpr / Math.max(b[2], b[3]);
      g.drawImage(im, b[0], b[1], b[2], b[3], x + 5 * dpr + (34 * dpr - b[2] * s) / 2, y + 5 * dpr + (34 * dpr - b[3] * s) / 2, b[2] * s, b[3] * s);
      g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = `700 ${13 * dpr}px system-ui, sans-serif`;
      g.save(); g.beginPath(); g.rect(x, y, w - 4 * dpr, h); g.clip();
      g.fillText(T(zb.nazev) + (n >= 0 ? ` (${n})` : ''), x + 46 * dpr, y + 15 * dpr);
      g.font = `500 ${11 * dpr}px system-ui, sans-serif`; g.fillStyle = 'rgba(255,255,255,.8)';
      let pod = '';
      if (zb.casovac) pod = T('Časovač {n} s (klávesy 1–5)', { n: st.casovac });
      else if (zb.druh === 'cil') pod = T('Klikni do mapy');
      else if (zb.navadena) pod = st.cil ? T('Cíl zvolen – nabij a vystřel') : T('Klikni na nepřítele – raketa si ho najde');
      else if (zb.druh === 'primo' && st.strelZbyva > 0) pod = T('Zbývá ran: {n}', { n: st.strelZbyva });
      else if (st.davka) pod = T('Pálí dávka – miř!');
      else if (k.stav === 'lano') pod = T('↑↓ délka, ←→ houpání, mezerník pustí');
      else if (k.stav === 'vrtule') pod = T('Palivo {n} s', { n: k.palivo.toFixed(1) });
      else if (st.faze === 'ustup') pod = T('Uteč do bezpečí!');
      g.fillText(pod, x + 46 * dpr, y + 31 * dpr);
      g.restore();
    }
    // seznam hadů se zdravím
    kresliSeznam(L);
    // minimapa
    kresliMinimapu(L.mini);
    // banner tahu
    if (banner) {
      banner.t += dt;
      const a = banner.t < 0.25 ? banner.t / 0.25 : banner.t > 1.8 ? Math.max(0, 1 - (banner.t - 1.8) / 0.4) : 1;
      if (a > 0) {
        g.globalAlpha = a;
        g.textAlign = 'center';
        g.font = `800 ${24 * dpr}px system-ui, sans-serif`;
        const y = ch * 0.2;
        g.lineWidth = 5 * dpr; g.strokeStyle = 'rgba(0,0,0,.6)'; g.strokeText(banner.text, cw / 2, y);
        g.fillStyle = banner.barva; g.fillText(banner.text, cw / 2, y);
        g.font = `600 ${14 * dpr}px system-ui, sans-serif`;
        g.strokeText(banner.pod, cw / 2, y + 26 * dpr); g.fillStyle = '#fff'; g.fillText(banner.pod, cw / 2, y + 26 * dpr);
        g.globalAlpha = 1;
      } else banner = null;
    }
    // hlášky
    let hy = ch * 0.2 + 56 * dpr;
    g.textAlign = 'center'; g.font = `700 ${14 * dpr}px system-ui, sans-serif`;
    for (const h of hlasky) {
      h.t += dt;
      const a = h.t > 3 ? Math.max(0, 1 - (h.t - 3)) : 1;
      g.globalAlpha = a;
      g.lineWidth = 4 * dpr; g.strokeStyle = 'rgba(0,0,0,.65)'; g.strokeText(h.text, cw / 2, hy);
      g.fillStyle = h.barva; g.fillText(h.text, cw / 2, hy);
      hy += 22 * dpr;
    }
    g.globalAlpha = 1;
    hlasky = hlasky.filter(h => h.t < 4);
  }

  // poloprůhledný seznam hadů: tým, jméno, pruh zdraví; mrtví přeškrtnutí
  function kresliSeznam(L) {
    if (nastaveni.seznam === 0 || L.uzky || !st) return;
    const rad = 15 * dpr, sir = 215 * dpr, x = L.p;
    let y = L.zbran.y + L.zbran.h + 8 * dpr;
    if (!(L.uzky || L.dotyk || hotbarZobrazen)) { /* týmy jsou dole uprostřed – seznam může nahoru */ }
    else if (L.tymy.x === L.p) y = L.tymy.y + st.tymy.length * 15 * dpr + 8 * dpr;
    const radku = st.tymy.reduce((a, t) => a + 1 + t.krecci.length, 0);
    const h = radku * rad + 8 * dpr;
    if (y + h > ch - 70 * dpr) return;   // nevejde se – radši nic
    g.fillStyle = 'rgba(10,12,16,.42)'; zaoblene(x, y, sir, h, 8 * dpr);
    let yy = y + 4 * dpr + rad / 2;
    const maxHp = st.nastaveni.hp;
    g.textBaseline = 'middle';
    for (const t of st.tymy) {
      g.font = `700 ${11 * dpr}px system-ui, sans-serif`; g.textAlign = 'left';
      g.fillStyle = t.barva; g.fillRect(x + 6 * dpr, yy - 4 * dpr, 8 * dpr, 8 * dpr);
      g.fillText(t.nazev + (t.vzdal ? ' 🏳️' : ''), x + 19 * dpr, yy);
      yy += rad;
      g.font = `500 ${11 * dpr}px system-ui, sans-serif`;
      for (const id of t.krecci) {
        const k = st.krecci[id];
        const hp = Math.max(0, Math.round(hpZobr[id] != null ? hpZobr[id] : k.hp));
        const zivy = k.zivy && hp > 0;
        const akt = id === st.aktivni && zivy;
        g.textAlign = 'left';
        g.fillStyle = zivy ? (akt ? '#fff' : 'rgba(255,255,255,.82)') : 'rgba(255,255,255,.35)';
        const jm = (akt ? '▶ ' : '') + k.jmeno;
        g.fillText(jm, x + 19 * dpr, yy);
        if (!zivy) {
          const w = g.measureText(jm).width;
          g.fillRect(x + 19 * dpr, yy, w, Math.max(1, dpr));
        }
        const bx = x + sir - 70 * dpr, bw = 40 * dpr;
        g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(bx, yy - 3 * dpr, bw, 6 * dpr);
        if (zivy) { g.fillStyle = t.barva; g.fillRect(bx, yy - 3 * dpr, bw * Math.min(1, hp / maxHp), 6 * dpr); }
        g.textAlign = 'right'; g.fillStyle = zivy ? '#fff' : 'rgba(255,255,255,.35)';
        g.fillText(zivy ? String(hp) : '✝', x + sir - 6 * dpr, yy);
        yy += rad;
      }
    }
  }

  let miniRect = null;
  function kresliMinimapu(R) {
    if (!mini) return;
    if (miniStara) {
      const m = mini.getContext('2d');
      m.clearRect(0, 0, mini.width, mini.height);
      m.fillStyle = 'rgba(0,0,0,.35)'; m.fillRect(0, 0, mini.width, mini.height);
      m.drawImage(teren, 0, 0, mini.width, mini.height);
      miniStara = false;
    }
    const { x, y, w, h } = R;
    miniRect = { x, y, w, h };
    g.drawImage(mini, x, y, w, h);
    const f = w / SVET_W;
    // hladina
    g.fillStyle = mapa.voda[0]; g.fillRect(x, y + st.voda * f, w, h - st.voda * f);
    for (const k of st.krecci) {
      if (!k.zivy) continue;
      g.fillStyle = st.tymy[k.tym].barva;
      g.beginPath(); g.arc(x + k.x * f, y + (k.y - K.STRED_Y) * f, (k.id === st.aktivni ? 3.2 : 2.2) * dpr, 0, 7); g.fill();
    }
    g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 1 * dpr;
    g.strokeRect(x + wx(0) * f, y + wy(0) * f, (cw / kam.z) * f, (ch / kam.z) * f);
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.strokeRect(x, y, w, h);
  }
  function minimapaKlik(px, py) {
    if (!miniRect || !st) return false;
    const r = miniRect;
    if (px < r.x || px > r.x + r.w || py < r.y || py > r.y + r.h) return false;
    kam.x = (px - r.x) / r.w * SVET_W; kam.y = (py - r.y) / r.h * SVET_H; kam.rucne = true; omezKameru();
    return true;
  }

  // ---------- konec hry ----------
  function ukazKonec() {
    const v = st.vitez;
    const t = v >= 0 ? st.tymy[v] : null;
    if (!st._zapsano && turnaj) { st._zapsano = true; if (v >= 0) turnaj.skore[v] = (turnaj.skore[v] || 0) + 1; }
    const vitezTurnaje = turnaj && turnaj.cil > 1 ? turnaj.skore.findIndex(x => x >= turnaj.cil) : -1;
    const konecTurnaje = !turnaj || turnaj.cil <= 1 || vitezTurnaje >= 0;
    let nadpis = t ? T('Vítězí {t}!', { t: t.nazev }) : T('Remíza – nikdo nepřežil');
    if (turnaj && turnaj.cil > 1) nadpis = T('Kolo {n}', { n: turnaj.kolo }) + ': ' + nadpis;
    $('konecNadpis').textContent = nadpis;
    const pohar = $('konecPohar');
    pohar.src = ikonaUrl(t ? 21 : 28, 96); pohar.hidden = false;
    // turnaj
    const sk = $('konecSkore'); sk.innerHTML = '';
    if (turnaj && turnaj.cil > 1) {
      const h = document.createElement('div'); h.className = 'turnaj-titul';
      h.textContent = vitezTurnaje >= 0 ? '🏆 ' + T('Vítěz turnaje: {t}!', { t: st.tymy[vitezTurnaje].nazev }) : T('Turnaj na {n} vítězství', { n: turnaj.cil });
      sk.appendChild(h);
      st.tymy.forEach((tm, i) => {
        const r = document.createElement('div'); r.className = 'r';
        r.innerHTML = `<span class="b" style="background:${tm.barva}"></span><b></b><span class="hvezdy"></span>`;
        r.children[1].textContent = tm.nazev;
        r.children[2].textContent = '★'.repeat(turnaj.skore[i] || 0) + '☆'.repeat(Math.max(0, turnaj.cil - (turnaj.skore[i] || 0)));
        sk.appendChild(r);
      });
    }
    // statistiky
    const tab = $('vysledky'); tab.innerHTML = '';
    const hl = document.createElement('tr');
    for (const n of ['Tým', 'Přežili', 'Škoda', 'Zabití', 'Vlastní']) { const th = document.createElement('th'); th.textContent = T(n); hl.appendChild(th); }
    tab.appendChild(hl);
    st.tymy.slice().sort((a, b) => zivychHp(b) - zivychHp(a) || st.stat.tymy[b.id].skoda - st.stat.tymy[a.id].skoda).forEach(tm => {
      const s2 = st.stat.tymy[tm.id];
      const zivi = tm.krecci.filter(id => st.krecci[id].zivy).length;
      const r = document.createElement('tr');
      const td = (x) => { const e = document.createElement('td'); e.textContent = x; r.appendChild(e); return e; };
      const prvni = td(''); prvni.innerHTML = `<span class="b" style="background:${tm.barva}"></span>`; prvni.append(tm.nazev);
      td(tm.vzdal ? T('vzdal se') : `${zivi}/${tm.krecci.length}`); td(s2.skoda); td(s2.zabiti); td(s2.vlastni);
      tab.appendChild(r);
    });
    // ocenění
    const oc = $('konecOcen'); oc.innerHTML = '';
    const nr = st.stat.nejRana;
    if (nr) {
      const k = st.krecci[nr.krecek];
      pridejOceneni(oc, 28, T('Nejlepší rána: {jmeno} ({t}) – {n} zdraví', { jmeno: k.jmeno, t: st.tymy[k.tym].nazev, n: nr.skoda }) + (nr.zbran ? ' · ' + T(K.ZBRAN[nr.zbran].nazev) : ''));
    }
    let mvp = -1;
    st.stat.krecci.forEach((x, i) => { if (x.skoda > 0 && (mvp < 0 || x.skoda + x.zabiti * 40 > st.stat.krecci[mvp].skoda + st.stat.krecci[mvp].zabiti * 40)) mvp = i; });
    if (mvp >= 0) {
      const k = st.krecci[mvp], x = st.stat.krecci[mvp];
      pridejOceneni(oc, 22, T('Řezník bitvy: {jmeno} ({t}) – škoda {s}, zabití {z}', { jmeno: k.jmeno, t: st.tymy[k.tym].nazev, s: x.skoda, z: x.zabiti }));
    }
    $('dalsiKolo').hidden = konecTurnaje;
    $('odveta').hidden = !konecTurnaje;
    $('odveta').textContent = turnaj && turnaj.cil > 1 ? '🔁 ' + T('Nový turnaj') : '🔁 ' + T('Odveta');
    $('konec').hidden = false;
  }
  function pridejOceneni(kam2, ikonaI, text) {
    const r = document.createElement('div'); r.className = 'oceneni';
    const im = document.createElement('img'); im.src = ikonaUrl(ikonaI, 48); im.alt = '';
    const sp = document.createElement('span'); sp.textContent = text;
    r.append(im, sp); kam2.appendChild(r);
  }
  function zivychHp(tm) { return tm.krecci.reduce((a, id) => a + (st.krecci[id].zivy ? Math.max(0, st.krecci[id].hp) : 0), 0); }

  // ---------- hlavní smyčka ----------
  let posledni = performance.now(), akum = 0, casAnimace = 0;
  function smycka(ted) {
    requestAnimationFrame(smycka);
    const dt = Math.min(0.1, (ted - posledni) / 1000); posledni = ted;
    if (!st || !teren) { g.fillStyle = '#1b2230'; g.fillRect(0, 0, cw, ch); return; }
    if (!pauza) {
      casAnimace += dt;
      let kroku = 0;
      const aiTah = !lidskyTah() && st.faze !== 'konec';
      akum += dt * (zrychleni && aiTah ? 2.5 : 1);
      while (akum >= K.DT && kroku < 12) {
        vstupZKlaves();
        AI.ovladej(st, K.DT);
        K.krok(st, K.DT);
        zpracujUdalosti();
        akum -= K.DT; kroku++;
      }
      if (kroku >= 12) akum = 0;
      for (const id in zranenT) zranenT[id] -= dt;
      // animace HP na konci tahu
      for (const k of st.krecci) {
        const cil = Math.max(0, k.zobrHp);
        const h = hpZobr[k.id] != null ? hpZobr[k.id] : cil;
        hpZobr[k.id] = Math.abs(h - cil) < 0.5 ? cil : h + Math.sign(cil - h) * Math.max(0.5, Math.abs(cil - h) * 4 * dt);
      }
      const ak = K.aktivniKrecek(st);
      if (ak && ak.zivy && ak.stav === 'jde' && (krokPrachu += dt) > 0.22) { krokPrachu = 0; castice1({ x: ak.x - ak.smer * 4, y: ak.y - 1, vx: -ak.smer * 18, vy: -12, r: 2.5, zivot: 0.45, typ: 'dym' }); }
      if (konecZa > 0) { konecZa -= dt; if (konecZa <= 0) ukazKonec(); }
      krokKamery(dt);
    }
    // stavová lišta
    aktualizujStav();
    // kreslení
    popisekSily = null;
    const retro = nastaveni.retro !== 0;
    let f = 1;
    const G0 = g, cw0 = cw, ch0 = ch, d0 = dpr, z0 = kam.z;
    if (retro) {
      f = Math.max(2, Math.round(ch / 380));
      const lw = Math.ceil(cw / f), lh = Math.ceil(ch / f);
      if (!nizke || nizke.width !== lw || nizke.height !== lh) { nizke = document.createElement('canvas'); nizke.width = lw; nizke.height = lh; nctx = nizke.getContext('2d'); }
      g = nctx; cw = lw; ch = lh; dpr = d0 / f; kam.z = z0 / f;
    }
    const ox = kam.otres ? Math.round((Math.random() - 0.5) * kam.otres * dpr) : 0, oy = kam.otres ? Math.round((Math.random() - 0.5) * kam.otres * dpr) : 0;
    kresliPozadi();
    g.save(); g.translate(ox, oy);
    kresliVodu(casAnimace, false);
    kresliTeren();
    kresliPredmety(casAnimace);
    kresliLana();
    kresliKrecky(casAnimace);
    kresliStrely(casAnimace);
    kresliMireni(casAnimace);
    kresliCastice(pauza ? 0 : dt);
    kresliTexty(pauza ? 0 : dt);
    kresliVitr(pauza ? 0 : dt);
    kresliBubliny(pauza ? 0 : dt);
    kresliVodu(casAnimace, true);
    g.restore();
    if (retro) {
      g = G0; cw = cw0; ch = ch0; dpr = d0; kam.z = z0;
      g.imageSmoothingEnabled = false;
      g.filter = 'contrast(1.12) saturate(0.82)';
      g.drawImage(nizke, 0, 0, nizke.width, nizke.height, 0, 0, nizke.width * f, nizke.height * f);
      g.filter = 'none';
      g.imageSmoothingEnabled = true;
      kresliRastr(f);
    }
    kresliHud(pauza ? 0 : dt, casAnimace);
  }
  // řádkování obrazovky a ztmavené rohy
  function kresliRastr(f) {
    if (!rastr || rastr.f !== f) {
      const c = document.createElement('canvas'); c.width = 4; c.height = f * 2;
      const x = c.getContext('2d'); x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(0, f, 4, Math.max(1, f / 2));
      rastr = { f, vzor: g.createPattern(c, 'repeat') };
    }
    g.fillStyle = rastr.vzor; g.fillRect(0, 0, cw, ch);
    const gr = g.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * 0.35, cw / 2, ch / 2, Math.max(cw, ch) * 0.75);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.5)');
    g.fillStyle = gr; g.fillRect(0, 0, cw, ch);
  }

  let stavText = '';
  function aktualizujStav() {
    const k = K.aktivniKrecek(st);
    let s = '';
    if (st.faze === 'konec') s = T('Konec boje');
    else if (k) { const t = st.tymy[k.tym]; s = T('Tah {n}: {jmeno} ({t})', { n: st.tahu, jmeno: k.jmeno, t: t.nazev }) + (t.ai ? ' 🤖' : ''); }
    if (turnaj && turnaj.cil > 1) s = T('Kolo {n}', { n: turnaj.kolo }) + ' · ' + s;
    if (s !== stavText) { stavText = s; $('stavTahu').textContent = s; }
  }

  // ---------- start ----------
  window.addEventListener('resize', velikost);
  velikost();
  nastaveni = nactiNastaveni();
  vykresliUvod();
  pripravene.then(() => {
    const c = document.createElement('canvas'); c.width = c.height = 152;
    const b = ATLAS.krecek[7], s = 140 / Math.max(b[2], b[3]);
    c.getContext('2d').drawImage(IMG.krecek, b[0], b[1], b[2], b[3], (152 - b[2] * s) / 2, (152 - b[3] * s) / 2, b[2] * s, b[3] * s);
    $('uvodKrecek').src = c.toDataURL();
  }).catch(e => console.error(e));
  requestAnimationFrame(smycka);

  // pro testy
  window.KRECCI_UI = { get st() { return st; }, kam, novaHra, get nastaveni() { return nastaveni; }, set nastaveni(n) { nastaveni = n; vykresliUvod(); }, ukazKonec };
})();
